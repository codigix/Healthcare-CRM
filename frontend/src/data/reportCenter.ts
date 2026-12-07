// Patient Reports: Cardiology Reports, Blood Bank Reports and Download Reports.
// Cardiology studies (ECG, TMT, Holter in the lab workflow; 2D Echo and Doppler in the radiology workflow) and blood bank tests
// (grouping, cross-match, Coombs, antibody screen in the lab workflow) are ordinary orders: they are processed in the existing desks.
// These pages add the department view of them, ECG/echo tracings, the blood-group safety check and card, and audited bulk downloads.
import { create, update, getDb, DbError, type Db, type Row } from './db';
import { stageOf, type ResultRow } from './labFlow';
import { ageOf, fullName, staffName } from './receptionActions';

const nowIso = () => new Date().toISOString();
const blank = (v: unknown) => String(v ?? '').trim() === '';
const orderOf = (id: string) => { const o = getDb().diagnosticOrders.find((x) => x.id === id); if (!o) throw new DbError('This request no longer exists'); return o; };
const rowsOf = (o: Row) => (Array.isArray(o.resultRows) ? o.resultRows : []) as ResultRow[];
const val = (o: Row, name: string) => String(rowsOf(o).find((r) => r.name === name)?.result || '').trim();

// ---------------------------------------------------------------- what each report is
export type CardioType = 'ECG' | 'Echo / Doppler' | 'TMT' | 'Holter';
export function cardioType(o: Row): CardioType | '' {
  const t = String(o.testName || '').toLowerCase();
  if (/\b(ecg|ekg)\b/.test(t)) return 'ECG'; if (/echo|doppler/.test(t)) return 'Echo / Doppler'; if (/tmt|treadmill|stress test/.test(t)) return 'TMT'; if (/holter/.test(t)) return 'Holter';
  return '';
}
export const BB_TESTS = ['Blood group and Rh', 'Cross-match (compatibility)', 'Direct Coombs test (DAT)', 'Indirect Coombs test (ICT)', 'Antibody screening'];
export const isBloodBank = (o: Row) => BB_TESTS.includes(String(o.testName));
export type ReportState = 'Ordered' | 'In progress' | 'Awaiting verification' | 'Verified' | 'Final report' | 'Released' | 'Cancelled';
export function reportState(o: Row): ReportState {
  const s = stageOf(o);
  if (s === 'Cancelled') return 'Cancelled'; if (s === 'Dispatched') return 'Released'; if (s === 'Final Report') return o.status === 'Completed' ? 'Released' : 'Final report';
  if (s === 'Verified') return 'Verified'; if (s === 'Result Entered') return 'Awaiting verification'; if (s === 'In Process' || s === 'Sample Collected' || s === 'At Lab') return 'In progress';
  return 'Ordered';
}
/** Where to continue the work on this report in the existing workflow desk. */
export function nextDeskStep(o: Row): { label: string; href: string } | null {
  const rad = o.category === 'Radiology'; const base = `/diagnostics/investigation/${rad ? 'radiology' : 'laboratory'}?q=${encodeURIComponent(String(o.requestNo))}&stage=`;
  const s = stageOf(o);
  const m: Partial<Record<string, [string, string]>> = rad
    ? { 'New Order': ['Acknowledge', 'acknowledge'], Acknowledged: ['Record Scan', 'scan'], 'In Process': ['Enter Report', 'entry'], 'Result Entered': ['Verify', 'verify'], Verified: ['Finalize', 'finalize'], 'Final Report': ['Dispatch', 'print'] }
    : { 'New Order': ['Acknowledge', 'acknowledge'], Acknowledged: [o.specimen === 'Procedure (no sample)' ? 'Record Procedure' : 'Collect Sample', 'sample'], 'Sample Collected': ['Dispatch To Lab', 'dispatch'], 'At Lab': ['Start Processing', 'processing'], 'In Process': ['Enter Result', 'entry'], 'Result Entered': ['Verify', 'verify'], Verified: ['Finalize', 'finalize'], 'Final Report': ['Dispatch', 'print'] };
  const x = s === 'Final Report' && o.status === 'Completed' ? undefined : m[s];
  return x ? { label: x[0], href: base + x[1] } : null;
}
export const pdfOf = (o: Row) => String(o.finalFileData || o.fileData || '');
export const pdfNameOf = (o: Row) => String(o.finalFileName || o.fileName || `${o.requestNo}-${String(o.testName).replace(/[^A-Za-z0-9]+/g, '-')}.pdf`);

// ---------------------------------------------------------------- cardiology: key findings, tracings
/** The one-line summary of a cardiology report for the list. */
export function cardioSummary(o: Row): string {
  const t = cardioType(o); if (!rowsOf(o).length) return '';
  if (t === 'ECG') return [val(o, 'Rhythm'), val(o, 'Heart rate') && `HR ${val(o, 'Heart rate')}`, val(o, 'QTc') && `QTc ${val(o, 'QTc')}`, val(o, 'Interpretation')].filter(Boolean).join(' · ');
  if (t === 'TMT') return [val(o, 'Result'), val(o, 'METs achieved') && `${val(o, 'METs achieved')} METs`, val(o, 'Target heart rate achieved') && `${val(o, 'Target heart rate achieved')}% THR`].filter(Boolean).join(' · ');
  if (t === 'Holter') return [val(o, 'Mean heart rate') && `mean HR ${val(o, 'Mean heart rate')}`, val(o, 'Pauses over 2 s') && `pauses: ${val(o, 'Pauses over 2 s')}`, val(o, 'Interpretation')].filter(Boolean).join(' · ');
  return val(o, 'Impression');
}
export const TRACING_TYPES = ['ECG tracing', 'Echo images', 'TMT strips', 'Holter summary', 'Other'];
const MAX_FILE = 600 * 1024;
export function addTracing(id: string, x: { kind: string; name: string; type: string; size: number; data: string; note: string }, by: string): Row {
  const o = orderOf(id);
  if (!cardioType(o)) throw new DbError('Tracings can only be added to cardiology studies');
  if (o.status === 'Cancelled') throw new DbError('This request was cancelled');
  if (!TRACING_TYPES.includes(x.kind)) throw new DbError('Choose what the file is');
  if (!['application/pdf', 'image/png', 'image/jpeg'].includes(x.type)) throw new DbError('Only PDF, PNG or JPG files can be attached');
  if (x.size > MAX_FILE) throw new DbError('The file is larger than 600 KB. Browser storage is limited; scan at a lower resolution.');
  const list = (o.tracings as Row[]) || [];
  if (list.length >= 5) throw new DbError('A study can have at most 5 files');
  return update('diagnosticOrders', id, { tracings: [...list, { id: `trc-${Date.now().toString(36)}`, kind: x.kind, name: x.name, type: x.type, size: x.size, data: x.data, note: String(x.note || '').trim(), at: nowIso(), by }] });
}
export function removeTracing(id: string, tracingId: string, by: string, reason: string): Row {
  const o = orderOf(id);
  if (reportState(o) === 'Released') throw new DbError('The report is released; its files are part of the record and cannot be removed');
  if (blank(reason)) throw new DbError('Enter why the file is removed');
  const list = (o.tracings as Row[]) || []; const t = list.find((x) => x.id === tracingId); if (!t) throw new DbError('This file no longer exists');
  return update('diagnosticOrders', id, { tracings: list.filter((x) => x.id !== tracingId), tracingLog: [...((o.tracingLog as Row[]) || []), { action: 'Removed', name: t.name, at: nowIso(), by, reason: reason.trim() }] });
}

// ---------------------------------------------------------------- blood bank: group, safety checks, card
const normGroup = (g: string) => { const m = String(g || '').toUpperCase().replace(/\s+/g, '').match(/^(AB|A|B|O)/); return m ? m[1] : ''; };
const normRh = (r: string) => (/neg|-|−/i.test(String(r || '')) ? 'Negative' : /pos|\+/i.test(String(r || '')) ? 'Positive' : '');
/** "B Positive", or '' if the grouping is not entered or not readable. */
export function groupOf(o: Row): string { const g = normGroup(val(o, 'Blood group')); const r = normRh(val(o, 'Rh factor')); return g && r ? `${g} ${r}` : ''; }
/** The blood-bank result in a few words, and whether it needs attention. */
export function bbResult(o: Row): { text: string; alert: boolean } {
  const t = String(o.testName);
  if (t === 'Blood group and Rh') return { text: groupOf(o) || [val(o, 'Blood group'), val(o, 'Rh factor')].filter(Boolean).join(' '), alert: false };
  if (t.startsWith('Cross-match')) { const maj = val(o, 'Major cross-match'); const min = val(o, 'Minor cross-match'); const bad = /incompat/i.test(`${maj} ${min}`);
    return { text: [maj && `Major ${maj}`, min && `Minor ${min}`, val(o, 'Donor unit number') && `unit ${val(o, 'Donor unit number')}`].filter(Boolean).join(' · '), alert: bad }; }
  const r = val(o, 'DAT result') || val(o, 'ICT result') || val(o, 'Screen result'); const extra = val(o, 'Grade') || val(o, 'Titre') || (val(o, 'Antibody identified') !== 'None' ? val(o, 'Antibody identified') : '');
  return { text: [r, extra].filter(Boolean).join(' · '), alert: /pos/i.test(r) };
}
/** Every verified grouping of a patient, oldest first. */
export const groupingsOf = (db: Db, patientId: string) => db.diagnosticOrders
  .filter((o) => o.patientId === patientId && o.testName === 'Blood group and Rh' && o.verifiedAt && groupOf(o))
  .sort((a, b) => String(a.verifiedAt).localeCompare(String(b.verifiedAt)));
/** Two verified groupings that disagree: a wrong-blood-in-tube or typing error until proved otherwise. */
export function groupDiscrepancy(db: Db, patientId: string): string[] { const set = [...new Set(groupingsOf(db, patientId).map(groupOf))]; return set.length > 1 ? set : []; }
/** Cross-match patient group typed in the cross-match that differs from the patient's verified group. */
export function crossMatchMismatch(db: Db, o: Row): string {
  if (!String(o.testName).startsWith('Cross-match')) return '';
  const typed = normGroup(val(o, 'Patient blood group')); const known = groupingsOf(db, String(o.patientId)).map(groupOf).pop();
  return typed && known && !known.startsWith(typed) ? `Cross-match says patient group ${val(o, 'Patient blood group')}, verified grouping is ${known}` : '';
}
/** Wallet card (85 x 54 mm) with the verified blood group. Only from a released, verified grouping without discrepancy. */
export async function buildGroupCard(db: Db, o: Row): Promise<{ dataUrl: string; fileName: string }> {
  if (o.testName !== 'Blood group and Rh') throw new DbError('A blood group card is made from a blood grouping report');
  if (reportState(o) !== 'Released') throw new DbError('Release the grouping report first');
  const g = groupOf(o); if (!g) throw new DbError('The blood group or Rh factor in this report cannot be read');
  const d = groupDiscrepancy(db, String(o.patientId)); if (d.length) throw new DbError(`This patient has conflicting groupings (${d.join(' / ')}). Resolve with a fresh sample before issuing a card.`);
  const p = db.patients.find((x) => x.id === o.patientId); const h: Row = (db.hospitalProfile?.[0] as Row) || ({} as Row);
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: [85, 54], orientation: 'landscape' });
  doc.setFillColor(198, 40, 40); doc.rect(0, 0, 85, 10, 'F'); doc.setTextColor(255); doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5);
  doc.text(String(h.name || h.hospitalName || 'MedixPro Hospital').slice(0, 40), 4, 4.5); doc.setFontSize(6.5); doc.text('BLOOD GROUP CARD', 4, 8.3); doc.setTextColor(0);
  doc.setFontSize(8.5); doc.text(p ? fullName(p).slice(0, 34) : '', 4, 16); doc.setFont('helvetica', 'normal'); doc.setFontSize(7);
  doc.text(`UHID: ${p?.uhid || ''}`, 4, 21); doc.text(`Age/Sex: ${p ? `${ageOf(p.dob)} / ${String(p.gender || '')}` : ''}`, 4, 25.5); doc.text(`Lab No.: ${o.requestNo}`, 4, 30);
  doc.text(`Verified: ${String(o.verifiedBy || '')}`, 4, 34.5); doc.text(`Date: ${String(o.verifiedAt || '').slice(0, 10).split('-').reverse().join('/')}`, 4, 39);
  doc.setDrawColor(198, 40, 40); doc.setLineWidth(0.8); doc.roundedRect(52, 13, 29, 27, 2, 2);
  const [grp, rh] = g.split(' '); doc.setFont('helvetica', 'bold'); doc.setTextColor(198, 40, 40); doc.setFontSize(24); doc.text(grp, 66.5, 27, { align: 'center' });
  doc.setFontSize(8); doc.text(`Rh ${rh.toUpperCase()}`, 66.5, 35, { align: 'center' }); doc.setTextColor(0);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(5.5); doc.text('Always cross-match before transfusion. This card does not replace a cross-match.', 42.5, 49.5, { align: 'center' });
  return { dataUrl: doc.output('datauristring'), fileName: `${p?.uhid || 'patient'}-blood-group-card.pdf` };
}

// ---------------------------------------------------------------- downloads: ZIP bundle with an index, and the audit log
export const DOWNLOAD_PURPOSES = ['Patient copy', 'Discharge file', 'Referral to another hospital', 'Insurance claim', 'Medico-legal', 'Doctor request', 'Other'];
export type ReportDept = 'Laboratory' | 'Radiology' | 'Cardiology' | 'Blood Bank';
export const deptOf = (o: Row): ReportDept => (cardioType(o) ? 'Cardiology' : isBloodBank(o) ? 'Blood Bank' : o.category === 'Radiology' ? 'Radiology' : 'Laboratory');
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (b: Uint8Array) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
export function dataUrlBytes(dataUrl: string): Uint8Array { const b = atob(String(dataUrl).split(',')[1] || ''); const out = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i); return out; }
/** A plain ZIP archive (stored, no compression: PDFs are already compressed). */
export function makeZip(files: { name: string; data: Uint8Array }[]): Blob {
  const enc = new TextEncoder(); const parts: Uint8Array[] = []; const central: Uint8Array[] = []; let offset = 0;
  const d = new Date(); const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1); const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  for (const f of files) {
    const name = enc.encode(f.name); const crc = crc32(f.data); const size = f.data.length;
    const h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true); h.setUint16(10, time, true); h.setUint16(12, date, true);
    h.setUint32(14, crc, true); h.setUint32(18, size, true); h.setUint32(22, size, true); h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
    parts.push(new Uint8Array(h.buffer), name, f.data);
    const c = new DataView(new ArrayBuffer(46)); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true); c.setUint16(12, time, true); c.setUint16(14, date, true);
    c.setUint32(16, crc, true); c.setUint32(20, size, true); c.setUint32(24, size, true); c.setUint16(28, name.length, true); c.setUint32(42, offset, true);
    central.push(new Uint8Array(c.buffer), name); offset += 30 + name.length + size;
  }
  const cdSize = central.reduce((s, x) => s + x.length, 0);
  const e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cdSize, true); e.setUint32(16, offset, true);
  return new Blob([...parts, ...central, new Uint8Array(e.buffer)] as BlobPart[], { type: 'application/zip' });
}
const safe = (s: unknown) => String(s || '').replace(/[^A-Za-z0-9._-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
export const bundleFileName = (db: Db, o: Row) => `${safe(db.patients.find((p) => p.id === o.patientId)?.uhid)}_${safe(o.requestNo)}_${safe(o.testName)}${Number(o.amendVersion || 1) > 1 ? `_v${o.amendVersion}` : ''}.pdf`;
/** The index page of a bundle: who it is for, why, and every report in it. */
export async function buildIndexPdf(db: Db, orders: Row[], purpose: string, note: string, by: string): Promise<Uint8Array> {
  const { jsPDF } = await import('jspdf'); const doc = new jsPDF({ unit: 'mm', format: 'a4' }); const h: Row = (db.hospitalProfile?.[0] as Row) || ({} as Row);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(14); doc.text(String(h.name || h.hospitalName || 'MedixPro Hospital'), 105, 15, { align: 'center' });
  doc.setFontSize(11); doc.text('REPORT BUNDLE - INDEX', 105, 23, { align: 'center' }); doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
  doc.text(`Prepared by ${by} on ${nowIso().slice(0, 16).replace('T', ' ')} · Purpose: ${purpose}${note ? ` (${note})` : ''}`, 12, 31);
  let y = 40;
  const byPatient = [...new Set(orders.map((o) => String(o.patientId)))];
  for (const pid of byPatient) {
    const p = db.patients.find((x) => x.id === pid);
    if (y > 260) { doc.addPage(); y = 20; }
    doc.setFont('helvetica', 'bold'); doc.text(`${p ? fullName(p) : ''} · ${p?.uhid || ''} · ${p ? `${ageOf(p.dob)} / ${String(p.gender || '')}` : ''}`, 12, y); y += 6; doc.setFont('helvetica', 'normal');
    for (const o of orders.filter((x) => x.patientId === pid)) {
      if (y > 275) { doc.addPage(); y = 20; }
      doc.text(`${String(o.reportDispatchedAt || o.completedAt || '').slice(0, 10)}  ${o.requestNo}  ${deptOf(o)}  ${String(o.testName).slice(0, 40)}${Number(o.amendVersion || 1) > 1 ? ` (amended v${o.amendVersion})` : ''}  · ref. ${staffName(db, o.doctorId)}`, 16, y); y += 5;
    }
    y += 3;
  }
  doc.setFontSize(7.5); doc.text('Confidential medical information. Released only for the purpose stated above.', 105, 290, { align: 'center' });
  return new Uint8Array(doc.output('arraybuffer'));
}
/** Every download is recorded: who, when, why, which reports. */
export function logDownload(x: { orderIds: string[]; purpose: string; note: string; fileName: string; kind: 'ZIP bundle' | 'Single report' | 'Blood group card' | 'Print'; by: string }): Row {
  if (!x.orderIds.length) throw new DbError('Select reports first');
  if (!DOWNLOAD_PURPOSES.includes(x.purpose)) throw new DbError('Choose the purpose of the download');
  if (x.purpose === 'Other' && String(x.note || '').trim().length < 4) throw new DbError('Describe the purpose');
  const db = getDb(); const orders = x.orderIds.map((id) => db.diagnosticOrders.find((o) => o.id === id)).filter(Boolean) as Row[];
  return create('reportDownloads', { at: nowIso(), by: x.by, purpose: x.purpose, note: String(x.note || '').trim(), kind: x.kind, fileName: x.fileName, count: orders.length, orderIds: orders.map((o) => o.id),
    requestNos: [...new Set(orders.map((o) => o.requestNo))].join(', '), patientIds: [...new Set(orders.map((o) => o.patientId))] });
}
