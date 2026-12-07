// Result Management: Pending Results, Verified Results, Released Reports, Amended Reports and Digital Signature.
// The pages read the same lab and radiology orders as the Investigation / Radiology Workflow desks and use the same step functions
// (verifyResult, finalizeReport, dispatchReport, buildReportPdf). They add: critical values and the critical-call log, delta checks,
// auto-verification of all-normal lab results, PIN-protected e-signatures, a SHA-256 seal of each signed report, and versioned amendments.
// The desks are not changed: a report finalized and dispatched there simply has no e-signature or seal.
import { create, update, remove, getDb, nextCode, transaction, DbError, type Db, type Row } from './db';
import { buildReportPdf, dispatchReport, finalizeReport, isAbnormal, rowsFor, stageOf, verifyResult, type ResultRow } from './labFlow';

const nowIso = () => new Date().toISOString();
const blank = (v: unknown) => String(v ?? '').trim() === '';
const num = (v: unknown) => { const s = String(v ?? '').trim().replace(',', '.'); return s === '' || !/^-?\d+(\.\d+)?$/.test(s) ? NaN : Number(s); };
const orderOf = (id: string) => { const o = getDb().diagnosticOrders.find((x) => x.id === id); if (!o) throw new DbError('This request no longer exists'); return o; };

export async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// ---------------------------------------------------------------- where a result is
export type ResultStage = 'Awaiting Entry' | 'Awaiting Verification' | 'Awaiting Signature' | 'Awaiting Release' | 'Released';
export function resultStage(o: Row): ResultStage | '' {
  const s = stageOf(o);
  return ({ 'In Process': 'Awaiting Entry', 'Result Entered': 'Awaiting Verification', Verified: 'Awaiting Signature', 'Final Report': 'Awaiting Release', Dispatched: 'Released' } as Record<string, ResultStage>)[s] || '';
}
export const TAT_MIN: Record<string, number> = { STAT: 60, Urgent: 240, Routine: 1440 };
export const isOverdue = (o: Row) => !o.reportDispatchedAt && (Date.now() - Date.parse(String(o.orderedAt || o.createdAt))) / 60000 > (TAT_MIN[String(o.priority)] || 1440);

// ---------------------------------------------------------------- critical values (adult panic limits) and delta checks
/** Values outside these limits are life-threatening and must be phoned to the doctor at once. */
export const CRITICAL: Record<string, [number, number]> = {
  Haemoglobin: [7, 20], 'Total WBC count': [2, 30], 'Platelet count': [20, 1000], Haematocrit: [20, 60],
  'Fasting plasma glucose': [40, 450], 'Post-prandial glucose': [40, 450], Sodium: [120, 160], Potassium: [2.8, 6.2], Chloride: [80, 120],
  'Serum creatinine': [-Infinity, 7], 'Blood urea': [-Infinity, 200], 'Troponin I': [-Infinity, 0.4], INR: [-Infinity, 5], 'Prothrombin time': [-Infinity, 40],
  'Total bilirubin': [-Infinity, 15], 'C-reactive protein': [-Infinity, 300],
};
/** How much a value may change from the patient's last result before it is questioned (fraction). */
const DELTA: Record<string, number> = { Haemoglobin: 0.2, Potassium: 0.2, Sodium: 0.06, 'Serum creatinine': 0.5, 'Platelet count': 0.5, 'Total WBC count': 0.5, HbA1c: 0.2 };
export function criticalRows(o: Row): { name: string; value: string; limit: string }[] {
  if (o.category === 'Radiology') return o.criticalFinding ? [{ name: 'Impression', value: 'Critical finding', limit: 'radiologist' }] : [];
  const rows = (Array.isArray(o.resultRows) ? o.resultRows : []) as ResultRow[];
  return rows.flatMap((r) => { const c = CRITICAL[r.name]; const v = num(r.result); if (!c || Number.isNaN(v) || (v >= c[0] && v <= c[1])) return [];
    return [{ name: r.name, value: `${r.result} ${r.unit || ''}`.trim(), limit: v < c[0] ? `< ${c[0]}` : `> ${c[1]}` }]; });
}
export const isCritical = (o: Row) => criticalRows(o).length > 0;
export const criticalCallDue = (o: Row) => isCritical(o) && !((o.criticalCalls as Row[]) || []).some((c) => Number(c.version || 1) >= Number(o.amendVersion || 1));
export interface Delta { name: string; prev: string; cur: string; pct: number; prevAt: string; flag: boolean }
/** Each numeric parameter compared with the same parameter in the patient's previous finished report of the same test. */
export function deltaFor(db: Db, o: Row): Delta[] {
  if (o.category !== 'Laboratory') return [];
  const rows = (Array.isArray(o.resultRows) ? o.resultRows : []) as ResultRow[]; if (!rows.length) return [];
  const before = String(o.resultEnteredAt || o.orderedAt || '');
  const prev = db.diagnosticOrders.filter((x) => x.id !== o.id && x.patientId === o.patientId && x.testName === o.testName && x.status === 'Completed' && Array.isArray(x.resultRows) && String(x.resultEnteredAt || x.completedAt) < before)
    .sort((a, b) => String(b.resultEnteredAt || b.completedAt).localeCompare(String(a.resultEnteredAt || a.completedAt)))[0];
  if (!prev) return [];
  return rows.flatMap((r) => { const p = (prev.resultRows as ResultRow[]).find((x) => x.name === r.name); const a = num(p?.result); const b = num(r.result);
    if (!p || Number.isNaN(a) || Number.isNaN(b) || a === 0) return [];
    const pct = (b - a) / Math.abs(a); return [{ name: r.name, prev: String(p.result), cur: String(r.result), pct, prevAt: String(prev.resultEnteredAt || prev.completedAt), flag: Math.abs(pct) > (DELTA[r.name] ?? 0.5) }]; });
}
/** An entered lab result that a rule may verify: every parameter filled, all inside the normal range, nothing critical, no delta flag. */
export function autoVerifyEligible(db: Db, o: Row): boolean {
  if (o.category !== 'Laboratory' || resultStage(o) !== 'Awaiting Verification') return false;
  const rows = (Array.isArray(o.resultRows) ? o.resultRows : []) as ResultRow[];
  if (!rows.length || rows.some((r) => blank(r.result) || r.abnormal || isAbnormal(r.result, r.range))) return false;
  return !isCritical(o) && !deltaFor(db, o).some((d) => d.flag);
}
/** Ranking for the work list: critical first, then STAT, overdue, Urgent, then the oldest. */
export const smartScore = (o: Row) => (isCritical(o) ? 10000 : 0) + (o.priority === 'STAT' ? 3000 : o.priority === 'Urgent' ? 1000 : 0) + (isOverdue(o) ? 2000 : 0) + Math.min(999, (Date.now() - Date.parse(String(o.orderedAt || o.createdAt))) / 60000 / 10);

export const CALL_MODES = ['Phone', 'In person', 'Hospital messaging', 'SMS'];
export function logCriticalCall(id: string, x: { to: string; mode: string; readBack: boolean; note: string; by: string }): Row {
  const o = orderOf(id);
  if (!isCritical(o)) throw new DbError('This result has no critical value');
  if (blank(x.to)) throw new DbError('Enter whom the critical value was given to');
  if (!CALL_MODES.includes(x.mode)) throw new DbError('Choose how it was communicated');
  if (!x.readBack) throw new DbError('The receiver must read the value back; tick "Read-back confirmed"');
  return update('diagnosticOrders', id, { criticalCalls: [...((o.criticalCalls as Row[]) || []), { at: nowIso(), version: Number(o.amendVersion || 1), by: x.by, to: x.to.trim(), mode: x.mode, readBack: true, note: String(x.note || '').trim(), values: criticalRows(o).map((c) => `${c.name} ${c.value}`).join('; ') }] });
}

// ---------------------------------------------------------------- digital signatures (add, edit, revoke, delete)
export const DESIGNATIONS = ['Pathologist', 'Microbiologist', 'Biochemist', 'Radiologist', 'Consultant', 'Lab In-charge'];
export const SIGN_DEPTS = ['Laboratory', 'Radiology', 'Both'];
export interface SignatureInput { staffId: string; displayName: string; designation: string; qualification: string; regNo: string; department: string; image: string; validUntil: string; status: string }
/** Manually add a new staff member (a signing doctor) from the Digital Signature form. */
export function addSignerStaff(x: { name: string; designation: string; phone?: string; department: string }, by: string): Row {
  const db = getDb(); const name = String(x.name || '').trim();
  if (name.length < 3) throw new DbError('Enter the full name of the new staff member');
  if (!DESIGNATIONS.includes(x.designation)) throw new DbError('Choose the designation of the new staff member');
  if (x.phone && !/^[6-9]\d{9}$/.test(String(x.phone).trim())) throw new DbError('Enter a valid 10-digit mobile number for the new staff member');
  if (db.staff.some((s) => String(s.name).trim().toLowerCase() === name.toLowerCase())) throw new DbError('A staff member with this name already exists. Pick them from the list.');
  const want = x.department === 'Radiology' ? 'radiolog' : 'patholog|laborator|diagnos';
  const dept = db.departments.find((d) => new RegExp(want, 'i').test(String(d.name))) || db.departments[0];
  if (!dept) throw new DbError('Add a department first (Hospital Admin → Departments)');
  return create('staff', { employeeId: nextCode('staff', 'employeeId', 'EMP-'), name, registrationNo: '', staffType: 'Doctor', departmentId: dept.id, designation: x.designation, role: 'Doctor', status: 'Active', phone: String(x.phone || '').trim(), joiningDate: nowIso().slice(0, 10), createdBy: by });
}export async function saveSignature(id: string | null, x: SignatureInput, pin: string, by: string): Promise<Row> {
  const db = getDb();
  if (!db.staff.some((s) => s.id === x.staffId)) throw new DbError('Choose the staff member');
  if (blank(x.displayName)) throw new DbError('Enter the name printed on reports');
  if (!DESIGNATIONS.includes(x.designation)) throw new DbError('Choose the designation');
  if (!/^[A-Za-z0-9/\-. ]{4,30}$/.test(String(x.regNo || '').trim())) throw new DbError('Enter the medical council registration number');
  if (!SIGN_DEPTS.includes(x.department)) throw new DbError('Choose the department');
  if (!/^data:image\/(png|jpe?g);base64,/.test(String(x.image || ''))) throw new DbError('Draw the signature or upload a PNG/JPG image');
  if (String(x.image).length > 300000) throw new DbError('The signature image is too large; use an image under 200 KB');
  if (x.validUntil && x.validUntil < nowIso().slice(0, 10)) throw new DbError('The validity date is already past');
  if (!['Active', 'Revoked'].includes(x.status)) throw new DbError('Choose the status');
  if (x.status === 'Active' && db.reportSignatures.some((s) => s.id !== id && s.staffId === x.staffId && s.status === 'Active')) throw new DbError('This staff member already has an active signature; revoke it first');
  if (!id && !/^\d{4,6}$/.test(pin)) throw new DbError('Set a 4 to 6 digit PIN');
  if (id && pin && !/^\d{4,6}$/.test(pin)) throw new DbError('The new PIN must have 4 to 6 digits');
  const d: Record<string, unknown> = { staffId: x.staffId, displayName: x.displayName.trim(), designation: x.designation, qualification: String(x.qualification || '').trim(), regNo: x.regNo.trim().toUpperCase(), department: x.department, image: x.image, validUntil: x.validUntil || '', status: x.status };
  if (pin) { const salt = crypto.getRandomValues(new Uint32Array(2)).join('-'); d.pinSalt = salt; d.pinHash = await sha256(`${salt}:${pin}`); }
  if (id) { const old = db.reportSignatures.find((s) => s.id === id); if (old?.status === 'Active' && x.status === 'Revoked') { d.revokedAt = nowIso(); d.revokedBy = by; } return update('reportSignatures', id, { ...d, updatedBy: by }); }
  return create('reportSignatures', { ...d, createdBy: by });
}
export const signatureUses = (db: Db, id: string) => db.diagnosticOrders.filter((o) => o.signatureId === id || o.verifiedSignatureId === id || ((o.amendments as Row[]) || []).some((a) => a.signatureId === id)).length;
export function deleteSignature(id: string): void {
  const n = signatureUses(getDb(), id);
  if (n) throw new DbError(`This signature is on ${n} report${n === 1 ? '' : 's'}, so it is kept for the records. Revoke it instead.`);
  remove('reportSignatures', id);
}
const usable = (s: Row | undefined, category: string): Row => {
  if (!s) throw new DbError('Choose the signature');
  if (s.status !== 'Active') throw new DbError(`The signature of ${s.displayName} is revoked`);
  if (s.validUntil && String(s.validUntil) < nowIso().slice(0, 10)) throw new DbError(`The signature of ${s.displayName} expired on ${s.validUntil}`);
  if (s.department !== 'Both' && s.department !== category) throw new DbError(`${s.displayName} signs ${String(s.department).toLowerCase()} reports only`);
  return s;
};
async function checkPin(s: Row, pin: string): Promise<void> {
  if (!/^\d{4,6}$/.test(String(pin || ''))) throw new DbError('Enter your signing PIN');
  if ((await sha256(`${s.pinSalt}:${pin}`)) !== s.pinHash) throw new DbError('Wrong PIN');
}
export const signaturesFor = (db: Db, category: string) => db.reportSignatures.filter((s) => s.status === 'Active' && (!s.validUntil || String(s.validUntil) >= nowIso().slice(0, 10)) && (s.department === 'Both' || s.department === category));

// ---------------------------------------------------------------- verify / sign / release
/** Auto-verification of all-normal lab results, authorised by one signature + PIN. Returns how many were verified. */
export async function autoVerify(ids: string[], sigId: string, pin: string): Promise<number> {
  if (!ids.length) throw new DbError('Select results first');
  const db = getDb(); const s = usable(db.reportSignatures.find((x) => x.id === sigId), 'Laboratory'); await checkPin(s, pin);
  const bad = ids.map(orderOf).filter((o) => !autoVerifyEligible(getDb(), o));
  if (bad.length) throw new DbError(`${bad.map((o) => `${o.requestNo} ${o.testName}`).join(', ')}: not eligible for auto-verification (abnormal, critical, delta or missing values). Verify ${bad.length === 1 ? 'it' : 'them'} in the workflow.`);
  transaction(() => { for (const id of ids) { verifyResult(id, String(s.displayName)); update('diagnosticOrders', id, { autoVerified: true, verifiedSignatureId: s.id }); } });
  return ids.length;
}
/** Sign & finalize: the PDF is made with the signer's signature, then sealed with its SHA-256. */
export async function signAndFinalize(ids: string[], sigId: string, pin: string, by: string): Promise<number> {
  if (!ids.length) throw new DbError('Select reports first');
  const orders = ids.map(orderOf); const db = getDb();
  for (const o of orders) { if (resultStage(o) !== 'Awaiting Signature') throw new DbError(`${o.requestNo} ${o.testName} is not waiting for a signature`); usable(db.reportSignatures.find((x) => x.id === sigId), String(o.category)); }
  const s = db.reportSignatures.find((x) => x.id === sigId)!; await checkPin(s, pin);
  let done = 0;
  for (const o of orders) {
    update('diagnosticOrders', o.id, { signatureId: s.id });
    try { await finalizeReport(o.id, by); } catch (e) { update('diagnosticOrders', o.id, { signatureId: '' }); throw e; }
    const f = orderOf(o.id);
    update('diagnosticOrders', o.id, { signedBy: s.displayName, signedAt: nowIso(), signHash: await sha256(String(f.finalFileData || '')) });
    done++;
  }
  return done;
}
/** Release to the doctor (the workflow's Dispatch Report). A critical result needs its call documented first. */
export function releaseReports(ids: string[], by: string): number {
  if (!ids.length) throw new DbError('Select reports first');
  const orders = ids.map(orderOf);
  const due = orders.filter(criticalCallDue);
  if (due.length) throw new DbError(`${due.map((o) => o.requestNo).join(', ')}: critical value not yet communicated. Record the call first.`);
  const notFinal = orders.filter((o) => resultStage(o) !== 'Awaiting Release');
  if (notFinal.length) throw new DbError(`${notFinal.map((o) => `${o.requestNo} ${o.testName}`).join(', ')}: sign and finalize first`);
  transaction(() => { orders.forEach((o) => dispatchReport(o.id, by)); });
  return orders.length;
}
/** Has the released PDF changed since it was signed? */
export async function integrityOf(o: Row): Promise<'Intact' | 'Modified' | 'Not sealed'> {
  if (!o.signHash) return 'Not sealed';
  return (await sha256(String(o.finalFileData || ''))) === o.signHash ? 'Intact' : 'Modified';
}

// ---------------------------------------------------------------- amendments
export const AMEND_REASONS = ['Result correction', 'Transcription / typing error', 'Additional findings', 'Wrong unit or range', 'Patient details corrected', 'Addendum'];
const summary = (rows: ResultRow[]) => rows.some((r) => r.name === 'Impression' && String(r.result).trim()) && rows.some((r) => r.name === 'Findings')
  ? `Impression: ${rows.find((r) => r.name === 'Impression')!.result}${rows.some((r) => r.abnormal) ? ' (abnormal)' : ''}`
  : rows.filter((r) => String(r.result).trim()).map((r) => `${r.name}: ${r.result}${r.unit ? ` ${r.unit}` : ''}${r.abnormal ? ' (abnormal)' : ''}`).join('; ');
export interface AmendInput { rows: ResultRow[]; reasonType: string; reason: string; sigId: string; pin: string; by: string; critical?: boolean; abnormal?: boolean }
/** A released report is corrected: the old version is kept, the new PDF is signed and sealed and replaces the doctor's copy (marked unread). */
export async function amendReport(id: string, x: AmendInput): Promise<Row> {
  const o = orderOf(id); const db = getDb(); const rad = o.category === 'Radiology';
  if (resultStage(o) !== 'Released') throw new DbError('Only a released report can be amended');
  if (!AMEND_REASONS.includes(x.reasonType)) throw new DbError('Choose the reason for the amendment');
  if (String(x.reason || '').trim().length < 10) throw new DbError('Explain the amendment (at least 10 characters)');
  const s = usable(db.reportSignatures.find((q) => q.id === x.sigId), String(o.category)); await checkPin(s, x.pin);
  const old = rowsFor(o);
  const rows: ResultRow[] = x.rows.map((r) => ({ ...r, result: String(r.result).trim(), abnormal: rad ? (r.name === 'Impression' ? !!x.abnormal : false) : isAbnormal(r.result, r.range) }));
  if (rad && (!rows.find((r) => r.name === 'Findings')?.result || !rows.find((r) => r.name === 'Impression')?.result)) throw new DbError('Findings and Impression cannot be empty');
  const changes = rows.flatMap((r) => { const p = old.find((q) => q.name === r.name); return String(p?.result ?? '') !== r.result ? [{ name: r.name, from: String(p?.result ?? ''), to: r.result }] : []; });
  if (!changes.length && !(rad && !!x.critical !== !!o.criticalFinding) && !(rad && !!x.abnormal !== !!o.radAbnormal)) throw new DbError('Nothing was changed');
  const version = Number(o.amendVersion || 1) + 1;
  const entry = { version, at: nowIso(), by: x.by, signedBy: s.displayName, signatureId: s.id, reasonType: x.reasonType, reason: x.reason.trim(), changes,
    prevRows: old, prevResult: o.result, prevAbnormal: !!o.abnormal, prevFileName: o.finalFileName || o.fileName, prevFileData: o.finalFileData || o.fileData, prevHash: o.signHash || '', prevSignedBy: o.signedBy || o.verifiedBy || '' };
  const next = { ...o, resultRows: rows, amendVersion: version, amendReason: `${x.reasonType}: ${x.reason.trim()}`, amendedAt: entry.at, signatureId: s.id, verifiedBy: s.displayName, verifiedAt: entry.at, ...(rad ? { criticalFinding: !!x.critical, radAbnormal: !!x.abnormal } : {}) };
  const pdf = await buildReportPdf(getDb(), next);
  const hash = await sha256(pdf.dataUrl);
  const abnormal = rows.some((r) => r.abnormal);
  return update('diagnosticOrders', id, {
    resultRows: rows, amendVersion: version, amendReason: next.amendReason, amendedAt: entry.at, amendedBy: x.by, amendments: [...((o.amendments as Row[]) || []), entry],
    verifiedBy: s.displayName, verifiedAt: entry.at, signatureId: s.id, signedBy: s.displayName, signedAt: entry.at, signHash: hash,
    ...(rad ? { criticalFinding: !!x.critical, radAbnormal: !!x.abnormal } : {}),
    finalFileName: pdf.fileName.replace(/\.pdf$/, `-v${version}.pdf`), finalFileSize: pdf.size, finalFileData: pdf.dataUrl,
    // the doctor's Test Results copy: replaced and marked unread
    result: `AMENDED v${version}: ${summary(rows) || 'See the attached report'}`, abnormal, fileName: pdf.fileName.replace(/\.pdf$/, `-v${version}.pdf`), fileSize: pdf.size, fileData: pdf.dataUrl, reviewedAt: '', reviewedBy: '',
  });
}
