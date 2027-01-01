import { isAdmin, isDoctor } from '../middleware/auth';
import { badRequest, forbidden, HttpError, type AuthUser } from '../utils/http';
import { STAFF_PREFIX } from './auth.service';
import { checkDoctorOps, lastNumbers, ownRecords } from './doctorAccess';
import type { Document, Op } from './store.service';
import { withFiles, withoutFiles } from './storeFiles';

/**
 * Who may see and change which module of /api/store. The groups follow the menus in frontend/src/config/navigation.
 * A login that is in no group gets only the hospital structure (departments, wards, staff names), never patients.
 */
type Data = Record<string, any>;
type Group = 'admin' | 'clinical' | 'pharmacy' | 'inventory' | 'finance' | 'hr' | 'other';
type Level = 'read' | 'write';

const GROUPS: Partial<Record<Group, string[]>> = {
  clinical: ['doctor', 'clinical', 'clinical services', 'nurse', 'nursing', 'nursing & patient care', 'receptionist', 'reception',
    'reception & front office', 'front office', 'laboratory', 'diagnostics', 'ot', 'ot & critical care'],
  pharmacy: ['pharmacy', 'pharmacist'],
  inventory: ['inventory', 'inventory & procurement'],
  finance: ['finance', 'accountant', 'finance & accounts'],
  hr: ['hr', 'human resources'],
};
const ACCESS: Record<Exclude<Group, 'admin'>, Record<string, Level>> = {
  clinical: { 'hospital-admin': 'write', inventory: 'read', pharmacy: 'read', finance: 'read' },
  pharmacy: { 'hospital-admin': 'write', inventory: 'write', pharmacy: 'write', finance: 'read' },
  inventory: { 'hospital-admin': 'read', inventory: 'write' },
  finance: { 'hospital-admin': 'read', pharmacy: 'read', finance: 'write' },
  hr: { 'hospital-admin': 'write', hr: 'write' },
  other: { 'hospital-admin': 'read' },
};
const SEES_PATIENTS: Group[] = ['admin', 'clinical', 'pharmacy', 'finance'];
const PATIENT_LISTS = ['patients', 'enquiries', 'appointments', 'admissions', 'patientDocuments', 'transfers', 'dischargeRegs', 'feedback',
  'prescriptions', 'diagnosticOrders', 'encounters', 'vitals', 'pharmacyOrders', 'stockLedger', 'samples', 'homeCollections', 'reportDownloads',
  'ipdEvents', 'ipdAdmissionRequests', 'ipdDischargeRequests', 'ipdRounds', 'otRequests', 'icuRequests', 'icuNotes', 'icuCharges'];
const ADMIN_LISTS = ['hospitalProfile', 'branches', 'costCentres', 'buildings', 'floors', 'wards', 'rooms', 'policies', 'approvalRules', 'approvalRequests'];
const HR_LISTS = ['departments', 'staff'];

const LOGIN_FIELDS = ['loginEmail', 'loginEnabled', 'passwordSalt', 'passwordHash', 'passwordSetAt'];
/** Stands for a password that is set; the real value never leaves the server. */
const HIDDEN = '***';

export function groupOf(user: AuthUser): Group {
  if (isAdmin(user)) return 'admin';
  const name = (user.department || user.role || '').trim().toLowerCase();
  return (Object.keys(GROUPS) as Group[]).find((group) => GROUPS[group]!.includes(name)) ?? 'other';
}

export function levelOf(user: AuthUser, module: string): Level | undefined {
  const group = groupOf(user);
  return group === 'admin' ? 'write' : ACCESS[group][module];
}

export function requireLevel(user: AuthUser, module: string, wanted: Level) {
  const level = levelOf(user, module);
  if (!level || (wanted === 'write' && level === 'read')) throw forbidden(`Your login may not ${wanted === 'read' ? 'see' : 'change'} this data`);
}

/** One particular doctor, who sees only the own patients. The shared department logins and administrators are not. */
export const isOneDoctor = (user: AuthUser) => isDoctor(user) && !isAdmin(user);

export const isStaffLogin = (user: AuthUser) => user.id.startsWith(STAFF_PREFIX);

/** A staff login works only while the administrator leaves it switched on, also when the token is still valid. */
export function requireActiveStaff(user: AuthUser, hospital: Data | null) {
  if (!isStaffLogin(user)) return;
  const staff = hospital?.staff?.find((s: Data) => `${STAFF_PREFIX}${s.id}` === user.id);
  if (!staff?.passwordHash || staff.loginEnabled !== 'Yes' || staff.status === 'Inactive') throw new HttpError(401, 'This login has been switched off');
}

/**
 * The part of a module's data this user may see. Hidden lists are empty, not missing: the browser fills missing ones with samples.
 * `hospital` is the hospital-admin data: it says which patients belong to a doctor.
 */
export function visible(user: AuthUser, module: string, data: Data, hospital: Data | null = null): Data {
  const result = visibleToGroup(user, module, data);
  if (!isOneDoctor(user)) return result;
  if (module === 'hospital-admin') {
    const own = ownRecords(data, user.doctorId);
    for (const name of PATIENT_LISTS) if (name in result) result[name] = (result[name] ?? []).filter((row: Data) => own(name, row));
    return { ...result, lastNumbers: lastNumbers(data) };
  }
  if (module !== 'finance' && module !== 'pharmacy') return result;
  const own = ownRecords(hospital ?? {}, user.doctorId);
  const bills = (result.bills ?? []).filter((bill: Data) => bill.patientId && own('bills', bill));
  const ids = new Set(bills.map((bill: Data) => bill.id));
  return { ...result, bills, ...(module === 'finance' ? { claims: (result.claims ?? []).filter((c: Data) => ids.has(c.billId)) } : {}) };
}

function visibleToGroup(user: AuthUser, module: string, data: Data): Data {
  const group = groupOf(user);
  if (module === 'hospital-admin') {
    const result: Data = { ...data, staff: (data.staff ?? []).map((s: Data) => (s.passwordHash ? { ...s, passwordHash: HIDDEN, passwordSalt: HIDDEN } : s)) };
    if (!SEES_PATIENTS.includes(group)) for (const name of PATIENT_LISTS) if (name in result) result[name] = [];
    return result;
  }
  const empty = Object.fromEntries(Object.entries(data).map(([name, v]) => [name, Array.isArray(v) ? [] : {}]));
  // The pharmacy only asks which of its own bills are on a hospital bill, and whether that bill is paid.
  if (group === 'pharmacy' && module === 'finance') {
    return { ...empty, bills: (data.bills ?? []).map((b: Data) => ({ id: b.id, no: b.no, type: b.type, status: b.status,
      lines: (b.lines ?? []).filter((l: Data) => String(l.ref ?? '').startsWith('phb:')).map((l: Data) => ({ ref: l.ref })) })).filter((b: Data) => b.lines.length) };
  }
  if (group !== 'clinical' || module === 'inventory') return data;
  // Medicines of a stay that still have to go on the hospital bill: the discharge page must not call that bill settled without them.
  if (module === 'pharmacy') return { ...empty, links: data.links, meta: data.meta, bills: (data.bills ?? []).filter((b: Data) => b.status === 'Posted to IPD Bill' || b.admissionId)
    .map((b: Data) => ({ id: b.id, no: b.no, status: b.status, patientId: b.patientId, admissionId: b.admissionId, net: b.net, postedAmount: b.postedAmount, balance: b.balance })) };
  // Clinical pages ask whether an operation or ICU charge is already billed; the discharge page lists the OPD and IPD charges and whether they are paid.
  return { ...empty, claims: (data.claims ?? []).map((c: Data) => ({ id: c.id, billId: c.billId, status: c.status, toPatient: c.toPatient })), bills: (data.bills ?? []).map((b: Data) => ({
    id: b.id, no: b.no, type: b.type, date: b.date, patientId: b.patientId, admissionId: b.admissionId, payerType: b.payerType, status: b.status, net: b.net, balance: b.balance,
    lines: (b.lines ?? []).map((l: Data) => ({ ref: l.ref ?? '', name: l.name, qty: l.qty, amount: l.amount })) })) };
}

/** What is sent to the browser: the data this user may see, with references in place of the PDFs and images. */
export const forBrowser = (user: AuthUser, module: string, data: Data, hospital: Data | null = null): Data => (
  module === 'hospital-admin' ? withoutFiles(visible(user, module, data, hospital)) : visible(user, module, data, hospital));

export const present = (user: AuthUser, module: string, document: Document, hospital: Data | null = null) => ({
  ...document, data: document.data && forBrowser(user, module, document.data, hospital), ...(levelOf(user, module) === 'read' ? { access: 'read' } : {}),
});

/** A lab report needs a collected sample, and a test is collected once. Checked here too: another browser may show an older state. */
function checkLabOps(ops: Op[], now: Data) {
  const stored = new Map<string, Data>((now.diagnosticOrders ?? []).map((o: Data) => [String(o.id), o]));
  for (const row of ops.flatMap((op) => (op.k === 'diagnosticOrders' && op.t === 'rows' ? op.up : []))) {
    const old = stored.get(String(row.id));
    if (old?.category !== 'Laboratory') continue;
    if (old.status === 'Ordered' && ['In process', 'Completed'].includes(row.status) && !row.sampleId) throw badRequest('Collect the sample first, then upload the report');
    const rejected = (row.sampleRejections?.length ?? 0) > (old.sampleRejections?.length ?? 0);
    if (old.sampleId && row.sampleId && row.sampleId !== old.sampleId && !rejected) throw badRequest(`This sample was already collected as ${old.sampleId}`);
  }
}

/** A nurse prepares a visit's prescription; only the doctor's login may sign it. Ward prescriptions (no visit) are entered under a chosen doctor. */
function checkNurseOps(ops: Op[], now: Data) {
  const stored = new Map<string, Data>((now.prescriptions ?? []).map((r: Data) => [String(r.id), r]));
  const signed = (row?: Data) => Boolean(row) && !['Draft', 'Cancelled'].includes(row!.status);
  for (const row of ops.flatMap((op) => (op.k === 'prescriptions' && op.t === 'rows' ? op.up : []))) {
    const old = stored.get(String(row.id));
    if (row.encounterId && signed(row) && !signed(old)) throw forbidden('Only the doctor can approve a prescription');
    if (signed(old) && row.status === 'Draft') throw badRequest('The doctor has already approved this prescription');
  }
}

/** Checks a patch against the user's rights and puts back the passwords and files the browser never received. */
export function allowedOps(user: AuthUser, module: string, ops: Op[], now: Data): Op[] {
  if (module !== 'hospital-admin') return ops;
  checkLabOps(ops, now);
  if (isOneDoctor(user)) checkDoctorOps(user.doctorId, ops, now, PATIENT_LISTS);
  const group = groupOf(user);
  if (group !== 'admin' && /nurs/i.test(`${user.role} ${user.department}`)) checkNurseOps(ops, now);
  const stored = new Map<string, Data>((now.staff ?? []).map((s: Data) => [String(s.id), s]));
  const keepLogin = (row: Data): Data => {
    const old = stored.get(String(row?.id)) ?? {};
    const fields = group === 'admin' ? LOGIN_FIELDS.filter((f) => row[f] === HIDDEN) : LOGIN_FIELDS;
    const result = { ...row };
    for (const f of fields) if (f in old) result[f] = old[f]; else delete result[f];
    return result;
  };
  const checked = ops.map((op): Op => {
    const refused = group !== 'admin' && (ADMIN_LISTS.includes(op.k) || (group === 'hr' && !HR_LISTS.includes(op.k)) || (op.k === 'staff' && (op.t !== 'rows' || op.del.length > 0)));
    if (refused) throw forbidden(`Your login may not change "${op.k}"`);
    if (op.k !== 'staff') return op;
    if (op.t === 'rows') return { ...op, up: op.up.map(keepLogin) };
    return op.t === 'set' && Array.isArray(op.v) ? { ...op, v: op.v.map(keepLogin) } : op;
  });
  return withFiles(checked, () => visible(user, module, now));
}
