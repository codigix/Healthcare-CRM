/**
 * In-Patient Management (IPD) on the browser JSON database.
 *
 * Reuses the existing collections: patients (registration), admissions, beds / rooms / wards / floors (hospital
 * set-up), transfers, dischargeRegs. Adds only `ipdEvents`, an audit trail. Every write that allocates or frees
 * a bed re-reads the saved data first and runs as one transaction, so a bed is never given to two patients.
 */
import { getDb, reloadFromStorage, transaction, DbError, type Db, type Row } from './db';
import { activeAdmission, admissionNoOf, fullName, nextAdmissionNo, patientOf, staffName } from './receptionActions';
import { nowTime, todayStr } from './slots';

export { admissionNoOf, nextAdmissionNo };

// ---------------------------------------------------------------- lists
export const ADMISSION_TYPES = ['Planned', 'Emergency', 'Day care', 'Maternity', 'Transfer from another hospital'];
export const PAYER_CATEGORIES = ['Private Cash', 'Insurance', 'Corporate', 'Government scheme'];
export const BED_STATES = ['Available', 'Occupied', 'Reserved', 'Cleaning', 'Maintenance'] as const;
export const CONDITIONS = ['Recovered', 'Improved', 'Stable', 'Critical', 'Deceased'];
export const DISCHARGE_KINDS = ['Normal discharge', 'Discharge against medical advice (LAMA)', 'Referred to another hospital', 'Absconded', 'Death'];
export const BILL_STATES = ['Cleared', 'Pending', 'Insurance approval pending'];
export const CLEARANCES = [
  { key: 'doctor', label: 'Doctor approval', who: 'a doctor' },
  { key: 'nursing', label: 'Nursing clearance', who: 'nursing staff' },
  { key: 'pharmacy', label: 'Pharmacy clearance', who: 'pharmacy staff' },
  { key: 'billing', label: 'Billing clearance', who: 'billing / front office staff' },
] as const;
export type ClearanceKey = (typeof CLEARANCES)[number]['key'];

/** Billing categories come from the tariff master (payer types), so the bill uses the same names. */
export const billingCategories = (db: Db) => { const s = [...new Set(db.tariffs.map((t) => String(t.payerType || '')).filter(Boolean))]; return s.length ? s : ['General', 'Insurance / TPA', 'Corporate']; };

// ---------------------------------------------------------------- who may do what
export type IpdUser = { name?: string; role?: string; department?: string } | null | undefined;
const roleText = (u: IpdUser) => `${u?.role || ''} ${u?.department || ''}`.toLowerCase();
const isAdmin = (u: IpdUser) => /admin|superadmin|super admin|administrator/.test(roleText(u));
export const can = {
  /** admit, edit, transfer, change bed status, final discharge */
  operate: (u: IpdUser) => isAdmin(u) || /recept|front|nurs|doctor|clinical|records/.test(roleText(u)),
  clear: (u: IpdUser, k: ClearanceKey) => isAdmin(u) || ({ doctor: /doctor|clinical/, nursing: /nurs/, pharmacy: /pharm/, billing: /financ|account|billing|recept|front/ } as Record<ClearanceKey, RegExp>)[k].test(roleText(u)),
  /** discharge cancellation is an administrative correction */
  cancelDischarge: (u: IpdUser) => isAdmin(u) || /records|medical records|quality/.test(roleText(u)),
};
const byName = (u: IpdUser) => String(u?.name || 'Staff');
const need = (ok: boolean, msg: string) => { if (!ok) throw new DbError(msg); };

// ---------------------------------------------------------------- bed facts
export interface BedInfo { bed: Row; room?: Row; ward?: Row; floor?: Row; building?: Row; category: string; price: number }
export function bedInfo(db: Db, bedId?: string): BedInfo | undefined {
  const bed = db.beds.find((b) => b.id === bedId); if (!bed) return undefined;
  const room = db.rooms.find((r) => r.id === bed.roomId); const ward = db.wards.find((w) => w.id === room?.wardId);
  const floor = db.floors.find((f) => f.id === ward?.floorId); const building = db.buildings.find((b) => b.id === floor?.buildingId);
  return { bed, room, ward, floor, building, category: String(room?.roomType || bed.bedType || ''), price: Number(room?.pricePerDay) || 0 };
}
export const bedText = (db: Db, bedId?: string) => { const i = bedInfo(db, bedId); return i ? `${i.bed.bedNumber}${i.ward ? ` · ${i.ward.name}` : ''}${i.floor ? ` · ${i.floor.name}` : ''}` : ''; };
export const allBeds = (db: Db) => db.beds.map((b) => bedInfo(db, b.id)!).filter(Boolean);
/** The admission occupying a bed now. */
export const occupantOf = (db: Db, bedId: string) => db.admissions.find((a) => a.status === 'Admitted' && a.bedId === bedId);

// ---------------------------------------------------------------- stays and charges
const dt = (date: string, time?: string) => new Date(`${date}T${time || '00:00'}:00`).toISOString();
/** Local calendar date (YYYY-MM-DD) of a time, so a stay is counted by the dates on the hospital's clock, not UTC. */
const localDay = (iso: string) => new Date(iso).toLocaleDateString('en-CA');
/** Whole calendar days from one date to another (23 Dec -> 24 Dec = 1). */
const dateGap = (from: string, to: string) => Math.max(0, Math.round((new Date(`${localDay(to)}T00:00:00`).getTime() - new Date(`${localDay(from)}T00:00:00`).getTime()) / 86400000));
/** Calendar-day stay: every date the patient is in the hospital counts as one day (23 Dec + 24 Dec = 2 days), minimum 1. */
const daysBetween = (from: string, to: string) => dateGap(from, to) + 1;
/** Bed-by-bed stay of an admission, built from the bed transfers. Used for the bill estimate and the reports. */
export function bedStays(db: Db, adm: Row): { bedId: string; from: string; to: string; days: number; price: number; amount: number }[] {
  const moves = db.transfers.filter((t) => t.admissionId === adm.id && t.transferType === 'Bed transfer' && t.toBedId).sort((a, b) => String(a.at || a.createdAt).localeCompare(String(b.at || b.createdAt)));
  const end = adm.status === 'Admitted' ? new Date().toISOString() : String(adm.dischargedAt || new Date().toISOString());
  const out: { bedId: string; from: string; to: string; days: number; price: number; amount: number }[] = [];
  let bed = String(moves[0]?.fromBedId || adm.initialBedId || adm.bedId); let from = String(adm.admittedAt);
  for (const m of moves) { const at = String(m.at || m.createdAt); out.push({ bedId: bed, from, to: at, days: 0, price: 0, amount: 0 }); bed = String(m.toBedId); from = at; }
  out.push({ bedId: bed, from, to: end, days: 0, price: 0, amount: 0 });
  // Calendar days per bed. The day of a bed transfer is charged once, to the bed the patient moved into, so the beds
  // together always add up to the calendar days of the whole stay (a bed left on the same day it was taken counts 0).
  const last = out.length - 1;
  return out.map((s, i) => { const days = i === last ? daysBetween(s.from, s.to) : dateGap(s.from, s.to); const price = bedInfo(db, s.bedId)?.price || 0; return { ...s, days, price, amount: days * price }; });
}
export const billEstimate = (db: Db, adm: Row) => bedStays(db, adm).reduce((n, s) => n + s.amount, 0);
export const losDays = (adm: Row) => daysBetween(String(adm.admittedAt), adm.status === 'Admitted' ? new Date().toISOString() : String(adm.dischargedAt || new Date().toISOString()));

/** Work other departments still have open for this admission: shown on the discharge screen. */
export function pendingWork(db: Db, adm: Row) {
  const since = String(adm.admittedAt);
  const pharmacy = db.pharmacyOrders.filter((o) => o.patientId === adm.patientId && String(o.createdAt) >= since && !o.closed && !['Dispensed', 'Cancelled'].includes(String(o.status)));
  const tests = db.diagnosticOrders.filter((o) => o.patientId === adm.patientId && String(o.orderedAt || o.createdAt) >= since && !['Completed', 'Cancelled'].includes(String(o.status)));
  return { pharmacy, lab: tests.filter((t) => t.category !== 'Radiology'), radiology: tests.filter((t) => t.category === 'Radiology') };
}

// ---------------------------------------------------------------- audit
type Tx = Parameters<Parameters<typeof transaction>[0]>[0];
const log = (tx: Tx, e: { type: string; admissionId?: string; patientId?: string; bedId?: string; text: string; by: string; reason?: string; data?: any }) =>
  tx.create('ipdEvents', { ...e, at: new Date().toISOString() });
export const eventsOf = (db: Db, admissionId: string) => db.ipdEvents.filter((e) => e.admissionId === admissionId).sort((a, b) => String(b.at).localeCompare(String(a.at)));

// ---------------------------------------------------------------- admission
export interface AdmitInput {
  patientId: string; admissionDate: string; admissionTime: string; admissionType: string; bedId: string; departmentId: string; doctorId: string;
  billingCategory: string; payer: string; diagnosis: string;
  kinName: string; kinRelation: string; kinMobile: string; kinAddress: string; kinSuburb: string; kinPostalCode: string; kinCity: string; notes?: string;
}
const mobileOk = (v: string) => /^[6-9]\d{9}$/.test(v.trim());
function checkKin(i: Pick<AdmitInput, 'kinName' | 'kinMobile' | 'kinPostalCode'>) {
  need(i.kinName.trim().length >= 2, 'Enter the name of the next of kin');
  need(mobileOk(i.kinMobile), 'Kin mobile must be a 10-digit mobile number starting with 6-9');
  need(!i.kinPostalCode.trim() || /^\d{6}$/.test(i.kinPostalCode.trim()), 'Postal code must be 6 digits');
}

export function admitIpd(i: AdmitInput, user: IpdUser): Row {
  need(can.operate(user), 'Your login cannot admit patients');
  reloadFromStorage(); // another tab may have taken the bed a moment ago
  let out: Row | undefined;
  transaction((tx) => {
    const db = getDb();
    const p = patientOf(db, i.patientId); need(!!p, 'Choose a registered patient (search by name, UHID or mobile)');
    need(String(p!.status || 'Active') !== 'Inactive', `${fullName(p)} is marked Inactive in registration. Make the patient Active first.`);
    const open = activeAdmission(db, p!.id); need(!open, `${fullName(p)} is already admitted (${admissionNoOf(open)}). Use Bed Transfer to move the patient.`);
    need(/^\d{4}-\d{2}-\d{2}$/.test(i.admissionDate) && /^\d{2}:\d{2}$/.test(i.admissionTime), 'Enter the admission date and time');
    const at = dt(i.admissionDate, i.admissionTime); need(new Date(at).getTime() <= Date.now() + 60000, 'The admission date and time cannot be in the future');
    need(ADMISSION_TYPES.includes(i.admissionType), 'Choose the admission type');
    const b = bedInfo(db, i.bedId); need(!!b, 'Choose a bed');
    need(['Available', 'Reserved'].includes(String(b!.bed.status)), `Bed ${b!.bed.bedNumber} is ${String(b!.bed.status).toLowerCase()}. Choose an available bed.`);
    need(!occupantOf(db, b!.bed.id), `Bed ${b!.bed.bedNumber} is already allocated`);
    const doc = db.staff.find((s) => s.id === i.doctorId && s.staffType === 'Doctor'); need(!!doc, 'Choose the admitting doctor');
    const dept = db.departments.find((d) => d.id === i.departmentId); need(!!dept, 'Choose the clinic / department');
    need(!!i.billingCategory, 'Choose the billing category'); need(PAYER_CATEGORIES.includes(i.payer), 'Choose the payer category');
    need(i.diagnosis.trim().length >= 3, 'Enter the reason for admission / provisional diagnosis');
    // Next of kin is no longer asked or validated on the admission form; it is only copied from registration.
    const no =nextAdmissionNo(db, Number(i.admissionDate.slice(0, 4)));
    tx.update('beds', b!.bed.id, { status: 'Occupied', reservedFor: '' });
    tx.update('patients', p!.id, { patientType: 'IPD' });
    out = tx.create('admissions', {
      admissionNo: no, patientId: p!.id, bedId: b!.bed.id, initialBedId: b!.bed.id, bedNumber: b!.bed.bedNumber, wardName: b!.ward?.name || '', bedCategory: b!.category,
      doctorId: doc!.id, departmentId: dept!.id, admissionType: i.admissionType, diagnosis: i.diagnosis.trim(), admittedAt: at, status: 'Admitted', dischargedAt: '',
      billingCategory: i.billingCategory, payer: i.payer, activeStatus: 'Active',
      kinName: i.kinName.trim(), kinRelation: i.kinRelation, kinMobile: i.kinMobile.trim(), kinAddress: i.kinAddress.trim(), kinSuburb: i.kinSuburb.trim(), kinPostalCode: i.kinPostalCode.trim(), kinCity: i.kinCity.trim(),
      notes: (i.notes || '').trim(), admittedBy: byName(user),
    });
    // the doctor's request for this patient is fulfilled: link it so the request list shows it as Admitted
    for (const rq of db.ipdAdmissionRequests.filter((x) => x.patientId === p!.id && (x.status === 'Accepted' || x.status === 'Pending') && !x.admissionId)) tx.update('ipdAdmissionRequests', rq.id, { admissionId: out.id, admittedAt: at });
    log(tx, { type: 'Admission', admissionId: out.id, patientId: p!.id, bedId: b!.bed.id, by: byName(user), text: `${no}: ${fullName(p)} admitted to bed ${b!.bed.bedNumber} (${b!.ward?.name || ''}) under ${doc!.name}` });
  });
  return out!;
}

/** Fields that can be corrected on an open admission. The bed changes only through Bed Transfer. */
export const EDITABLE = ['admissionType', 'doctorId', 'departmentId', 'billingCategory', 'payer', 'diagnosis', 'kinName', 'kinRelation', 'kinMobile', 'kinAddress', 'kinSuburb', 'kinPostalCode', 'kinCity', 'notes'] as const;
export function editAdmission(id: string, patch: Partial<Record<(typeof EDITABLE)[number], string>>, user: IpdUser): Row {
  need(can.operate(user), 'Your login cannot change admissions');
  let out: Row | undefined;
  transaction((tx) => {
    const db = getDb(); const a = db.admissions.find((x) => x.id === id); need(!!a, 'This admission no longer exists');
    need(a!.status === 'Admitted', 'Only an open admission can be edited. Cancel the discharge first to correct it.');
    const next: Record<string, string> = {}; for (const k of EDITABLE) if (patch[k] !== undefined) next[k] = String(patch[k]).trim();
    const m = { ...a!, ...next };
    need(ADMISSION_TYPES.includes(m.admissionType), 'Choose the admission type');
    need(db.staff.some((s) => s.id === m.doctorId && s.staffType === 'Doctor'), 'Choose the treating doctor');
    need(db.departments.some((d) => d.id === m.departmentId), 'Choose the clinic / department');
    need(PAYER_CATEGORIES.includes(m.payer), 'Choose the payer category');
    need(String(m.diagnosis || '').length >= 3, 'Enter the reason for admission / provisional diagnosis');
    checkKin({ kinName: String(m.kinName || ''), kinMobile: String(m.kinMobile || ''), kinPostalCode: String(m.kinPostalCode || '') });
    const changed = Object.keys(next).filter((k) => String(a![k] ?? '') !== next[k]);
    need(changed.length > 0, 'Nothing was changed');
    out = tx.update('admissions', id, next);
    log(tx, { type: 'Admission edited', admissionId: id, patientId: a!.patientId, by: byName(user), text: `Changed: ${changed.map((k) => (k === 'doctorId' ? `doctor ${staffName(db, a!.doctorId)} -> ${staffName(db, next[k])}` : k)).join(', ')}` });
  });
  return out!;
}

// ---------------------------------------------------------------- bed transfer
export interface TransferIn { admissionId: string; toBedId: string; transferDate: string; transferTime: string; billingCategory: string; reason: string }
export function bedTransfer(i: TransferIn, user: IpdUser): Row {
  need(can.operate(user), 'Your login cannot transfer patients');
  reloadFromStorage();
  let out: Row | undefined;
  transaction((tx) => {
    const db = getDb();
    const a = db.admissions.find((x) => x.id === i.admissionId); need(!!a && a.status === 'Admitted', 'Choose an admission that is currently open');
    const to = bedInfo(db, i.toBedId); need(!!to, 'Choose the new bed');
    need(to!.bed.id !== a!.bedId, 'The patient is already in this bed');
    need(['Available', 'Reserved'].includes(String(to!.bed.status)), `Bed ${to!.bed.bedNumber} is ${String(to!.bed.status).toLowerCase()}. Choose an available bed.`);
    need(!occupantOf(db, to!.bed.id), `Bed ${to!.bed.bedNumber} is already allocated`);
    need(/^\d{4}-\d{2}-\d{2}$/.test(i.transferDate) && /^\d{2}:\d{2}$/.test(i.transferTime), 'Enter the transfer date and time');
    const at = dt(i.transferDate, i.transferTime);
    need(new Date(at).getTime() <= Date.now() + 60000, 'The transfer date and time cannot be in the future');
    need(at >= String(a!.admittedAt), 'The transfer cannot be before the admission');
    const last = db.transfers.filter((t) => t.admissionId === a!.id && t.at).map((t) => String(t.at)).sort().pop();
    need(!last || at >= last, 'The transfer cannot be before the previous transfer of this admission');
    need(!!i.billingCategory, 'Choose the billing category');
    need(i.reason.trim().length >= 3, 'Enter the reason for the transfer');
    const from = bedInfo(db, a!.bedId);
    tx.update('beds', a!.bedId, { status: 'Cleaning' }); // the old bed is freed and goes to housekeeping
    tx.update('beds', to!.bed.id, { status: 'Occupied', reservedFor: '' });
    tx.update('admissions', a!.id, { bedId: to!.bed.id, bedNumber: to!.bed.bedNumber, wardName: to!.ward?.name || '', bedCategory: to!.category, billingCategory: i.billingCategory, initialBedId: a!.initialBedId || a!.bedId });
    out = tx.create('transfers', {
      patientId: a!.patientId, admissionId: a!.id, transferType: 'Bed transfer', fromText: bedText(db, a!.bedId), toText: bedText(db, to!.bed.id), reason: i.reason.trim(),
      transferDate: i.transferDate, transferTime: i.transferTime, at, fromBedId: a!.bedId, toBedId: to!.bed.id, fromWard: from?.ward?.name || '', toWard: to!.ward?.name || '',
      fromCategory: from?.category || '', toCategory: to!.category, billingFrom: a!.billingCategory || '', billingTo: i.billingCategory, by: byName(user),
    });
    log(tx, { type: 'Bed transfer', admissionId: a!.id, patientId: a!.patientId, bedId: to!.bed.id, by: byName(user), reason: i.reason.trim(), text: `${bedText(db, a!.bedId)} -> ${bedText(db, to!.bed.id)}` });
  });
  return out!;
}

// ---------------------------------------------------------------- bed status (housekeeping, reservation, maintenance)
export function setBedStatus(bedId: string, status: string, note: string, user: IpdUser): Row {
  need(can.operate(user), 'Your login cannot change bed status');
  reloadFromStorage();
  let out: Row | undefined;
  transaction((tx) => {
    const db = getDb(); const b = bedInfo(db, bedId); need(!!b, 'This bed no longer exists');
    const cur = String(b!.bed.status);
    need(status !== 'Occupied', 'A bed becomes Occupied only by admitting or transferring a patient');
    need(cur !== 'Occupied' && !occupantOf(db, bedId), `Bed ${b!.bed.bedNumber} is occupied. Discharge or transfer the patient first.`);
    need((BED_STATES as readonly string[]).includes(status), 'Choose a bed status');
    need(status !== cur, `The bed is already ${cur}`);
    need(status !== 'Reserved' || note.trim().length >= 3, 'Enter whom the bed is reserved for');
    need(status !== 'Maintenance' || note.trim().length >= 3, 'Enter the maintenance reason');
    out = tx.update('beds', bedId, { status, reservedFor: status === 'Reserved' ? note.trim() : '', statusNote: note.trim(), statusAt: new Date().toISOString() });
    log(tx, { type: 'Bed status', bedId, by: byName(user), reason: note.trim(), text: `Bed ${b!.bed.bedNumber}: ${cur} -> ${status}` });
  });
  return out!;
}

// ---------------------------------------------------------------- discharge: draft, clearances, final discharge
export interface DischargeDraft { dischargeType: string; condition: string; diagnosis: string; treatmentSummary: string; summary: string; instructions: string; followUpDate: string; finalBill: string; billStatus: string; billNote: string }
export const emptyDraft = (a?: Row): DischargeDraft => ({ dischargeType: 'Normal discharge', condition: 'Improved', diagnosis: String(a?.diagnosis || ''), treatmentSummary: '', summary: '', instructions: '', followUpDate: '', finalBill: '', billStatus: 'Pending', billNote: '', ...(a?.dischargeDraft || {}) });
const CLINICAL_FIELDS: (keyof DischargeDraft)[] = ['dischargeType', 'condition', 'diagnosis', 'treatmentSummary', 'summary', 'instructions', 'followUpDate'];
const BILL_FIELDS: (keyof DischargeDraft)[] = ['finalBill', 'billStatus'];

/** Saves the discharge draft. Changing what an approval was given for withdraws that approval. */
export function saveDischargeDraft(admissionId: string, d: DischargeDraft, user: IpdUser): { revoked: string[] } {
  need(can.operate(user) || CLEARANCES.some((c) => can.clear(user, c.key)), 'Your login cannot prepare discharges');
  const revoked: string[] = [];
  transaction((tx) => {
    const db = getDb(); const a = db.admissions.find((x) => x.id === admissionId); need(!!a && a.status === 'Admitted', 'Choose an admission that is currently open');
    need(!d.finalBill.trim() || Number(d.finalBill) >= 0, 'The final bill cannot be negative');
    const old = emptyDraft(a); const cl = { ...(a!.clearances || {}) };
    if (cl.doctor && CLINICAL_FIELDS.some((k) => String(old[k]) !== String(d[k]))) { delete cl.doctor; revoked.push('Doctor approval'); }
    if (cl.billing && BILL_FIELDS.some((k) => String(old[k]) !== String(d[k]))) { delete cl.billing; revoked.push('Billing clearance'); }
    tx.update('admissions', admissionId, { dischargeDraft: { ...d }, clearances: cl });
    if (revoked.length) log(tx, { type: 'Clearance withdrawn', admissionId, patientId: a!.patientId, by: byName(user), text: `${revoked.join(', ')} withdrawn because the discharge details changed` });
  });
  return { revoked };
}

export function setClearance(admissionId: string, key: ClearanceKey, on: boolean, user: IpdUser, note = ''): Row {
  const c = CLEARANCES.find((x) => x.key === key)!;
  need(can.clear(user, key), `${c.label} can be given only by ${c.who} (or an administrator)`);
  let out: Row | undefined;
  transaction((tx) => {
    const db = getDb(); const a = db.admissions.find((x) => x.id === admissionId); need(!!a && a.status === 'Admitted', 'Choose an admission that is currently open');
    const d = emptyDraft(a); const pend = pendingWork(db, a!);
    if (on) {
      if (key === 'doctor') { need(d.diagnosis.trim().length >= 3, 'Enter and save the discharge diagnosis before the doctor approves'); need(d.treatmentSummary.trim().length >= 10, 'Enter and save the treatment summary before the doctor approves'); }
      if (key === 'pharmacy') need(!pend.pharmacy.length, `${pend.pharmacy.length} pharmacy order(s) of this stay are not dispensed yet. Dispense or cancel them first.`);
      if (key === 'billing') { need(d.finalBill.trim() !== '' && Number(d.finalBill) >= 0, 'Enter and save the final bill amount first (final bill verification)'); need(d.billStatus === 'Cleared', 'Set the bill status to Cleared and save, after the payment is settled'); }
    }
    const cl = { ...(a!.clearances || {}) };
    if (on) cl[key] = { by: byName(user), at: new Date().toISOString(), note: note.trim() }; else delete cl[key];
    out = tx.update('admissions', admissionId, { clearances: cl });
    log(tx, { type: on ? 'Clearance given' : 'Clearance withdrawn', admissionId, patientId: a!.patientId, by: byName(user), reason: note.trim(), text: c.label });
  });
  return out!;
}

/** What still blocks the final discharge (empty list = ready). */
export function dischargeBlockers(db: Db, a: Row, d: DischargeDraft): string[] {
  const cl = a.clearances || {}; const out: string[] = [];
  if (!cl.doctor) out.push('Doctor approval');
  if (d.dischargeType === 'Normal discharge') {
    for (const k of ['nursing', 'pharmacy', 'billing'] as const) if (!cl[k]) out.push(CLEARANCES.find((c) => c.key === k)!.label);
    if (d.summary.trim().length < 10) out.push('Discharge summary');
    if (d.instructions.trim().length < 5) out.push('Discharge instructions');
  }
  return out;
}

export function dischargeIpd(admissionId: string, when: { date: string; time: string }, user: IpdUser): Row {
  need(can.operate(user), 'Your login cannot discharge patients');
  reloadFromStorage();
  let out: Row | undefined;
  transaction((tx) => {
    const db = getDb(); const a = db.admissions.find((x) => x.id === admissionId); need(!!a && a.status === 'Admitted', 'Choose an admission that is currently open');
    const d = emptyDraft(a);
    need(DISCHARGE_KINDS.includes(d.dischargeType), 'Choose the type of discharge'); need(CONDITIONS.includes(d.condition), 'Choose the condition at discharge');
    need(d.dischargeType !== 'Death' || d.condition === 'Deceased', 'Choose "Deceased" as the condition for a death discharge');
    need(d.dischargeType === 'Death' || d.condition !== 'Deceased', 'The condition "Deceased" needs the discharge type "Death"');
    const block = dischargeBlockers(db, a!, d); need(!block.length, `Still needed before discharge: ${block.join(', ')}`);
    need(/^\d{4}-\d{2}-\d{2}$/.test(when.date) && /^\d{2}:\d{2}$/.test(when.time), 'Enter the discharge date and time');
    const at = dt(when.date, when.time);
    need(new Date(at).getTime() <= Date.now() + 60000, 'The discharge date and time cannot be in the future');
    need(at >= String(a!.admittedAt), 'The discharge cannot be before the admission');
    need(!d.followUpDate || d.followUpDate > when.date, 'The follow-up date must be after the discharge date');
    const p = patientOf(db, a!.patientId);
    tx.update('admissions', a!.id, { status: 'Discharged', dischargedAt: at, dischargedBy: byName(user) });
    tx.update('beds', a!.bedId, { status: 'Cleaning' }); // bed release: housekeeping marks it ready on Bed Status
    tx.update('patients', a!.patientId, { patientType: 'OPD', ...(d.dischargeType === 'Death' ? { status: 'Inactive' } : {}) });
    const stays = bedStays({ ...db }, { ...a!, status: 'Discharged', dischargedAt: at });
    out = tx.create('dischargeRegs', {
      admissionId: a!.id, patientId: a!.patientId, dischargeType: d.dischargeType, dischargeDate: when.date, dischargeTime: when.time, condition: d.condition,
      billStatus: d.billStatus, summaryNote: d.summary.trim(), followUpDate: d.followUpDate, bedNumber: a!.bedNumber,
      admissionNo: admissionNoOf(a), diagnosis: d.diagnosis.trim(), treatmentSummary: d.treatmentSummary.trim(), instructions: d.instructions.trim(),
      finalBill: d.finalBill === '' ? '' : Number(d.finalBill), billNote: d.billNote, roomCharges: stays.reduce((n, s) => n + s.amount, 0), stayDays: stays.reduce((n, s) => n + s.days, 0),
      clearances: a!.clearances || {}, wardName: a!.wardName, doctorId: a!.doctorId, by: byName(user),
    });
    log(tx, { type: 'Discharge', admissionId: a!.id, patientId: a!.patientId, bedId: a!.bedId, by: byName(user), text: `${admissionNoOf(a)}: ${fullName(p)} discharged (${d.dischargeType}); bed ${a!.bedNumber} released for cleaning` });
  });
  return out!;
}

// ---------------------------------------------------------------- discharge cancellation
export function cancelDischarge(admissionId: string, reason: string, user: IpdUser, otherBedId = ''): Row {
  need(can.cancelDischarge(user), 'Only an administrator or medical records may cancel a discharge');
  need(reason.trim().length >= 10, 'Enter the reason for the cancellation (at least 10 characters)');
  reloadFromStorage();
  let out: Row | undefined;
  transaction((tx) => {
    const db = getDb(); const a = db.admissions.find((x) => x.id === admissionId);
    need(!!a && a.status === 'Discharged', 'Choose a discharged admission');
    const reg = db.dischargeRegs.find((r) => r.admissionId === admissionId); need(!!reg, 'The discharge record of this admission was not found');
    const p = patientOf(db, a!.patientId); need(!!p, 'The patient record no longer exists');
    const open = activeAdmission(db, a!.patientId); need(!open, `${fullName(p)} has been admitted again (${admissionNoOf(open)}). That admission must be closed first.`);
    const bedId = otherBedId || a!.bedId; const b = bedInfo(db, bedId); need(!!b, 'The bed no longer exists. Choose another bed.');
    const ok = ['Available', 'Cleaning'].includes(String(b!.bed.status)) && !occupantOf(db, bedId);
    need(ok, `Bed ${b!.bed.bedNumber} is now ${String(b!.bed.status).toLowerCase()}${occupantOf(db, bedId) ? ` by ${admissionNoOf(occupantOf(db, bedId))}` : ''}. Choose another free bed to restore the admission.`);
    tx.update('beds', bedId, { status: 'Occupied', reservedFor: '' });
    // clearances are given again for the next discharge; the discharge draft is kept for correction
    tx.update('admissions', a!.id, { status: 'Admitted', dischargedAt: '', dischargedBy: '', clearances: {}, bedId, bedNumber: b!.bed.bedNumber, wardName: b!.ward?.name || '', bedCategory: b!.category });
    tx.update('patients', a!.patientId, { patientType: 'IPD', ...(reg!.dischargeType === 'Death' ? { status: 'Active' } : {}) });
    tx.remove('dischargeRegs', reg!.id); // the register keeps only valid discharges; the full record is kept in the audit trail
    out = log(tx, { type: 'Discharge cancelled', admissionId: a!.id, patientId: a!.patientId, bedId, by: byName(user), reason: reason.trim(), data: { discharge: reg, bedChanged: bedId !== a!.bedId ? { from: a!.bedNumber, to: b!.bed.bedNumber } : null },
      text: `${admissionNoOf(a)}: discharge of ${reg!.dischargeDate} cancelled; admission restored in bed ${b!.bed.bedNumber}` });
  });
  return out!;
}

export const nowParts = () => ({ date: todayStr(), time: nowTime() });
export const patientName = (db: Db, a?: Row) => fullName(patientOf(db, a?.patientId));
