// Equipment Management: one register of the diagnostic machines, with preventive maintenance (plans -> work orders),
// AMC / warranty contracts, calibration (with the reports affected by a failed calibration) and the downtime log
// (breakdown -> repair -> resolved, with the radiology bookings that must move). The status of a machine is never typed:
// it follows from these records (equipmentStatus.ts). Radiology rooms linked to a machine stop taking patients while it is unusable.
import { create, update, remove, getDb, transaction, DbError, type Db, type Row } from './db';
import { BLOCKING, addDays, calState, equipStatus, lastCalibration, openDowntime, todayStr } from './equipmentStatus';
import { modStatus, nextFreeSlot, scheduleStudy } from './radModality';

const nowIso = () => new Date().toISOString();
const blank = (v: unknown) => String(v ?? '').trim() === '';
const s = (v: unknown) => String(v ?? '').trim();
const get = (c: 'equipment' | 'eqPlans' | 'eqWorkOrders' | 'eqContracts' | 'eqCalibrations' | 'eqDowntimes', id: string, what: string) => { const r = getDb()[c].find((x) => x.id === id); if (!r) throw new DbError(`This ${what} no longer exists`); return r; };
const nextNo = (rows: Row[], field: string, prefix: string, pad = 4) => { const y = new Date().getFullYear(); const re = new RegExp(`^${prefix}-${y}-(\\d+)$`); let m = 0; for (const r of rows) { const x = String(r[field] || '').match(re); if (x) m = Math.max(m, Number(x[1])); } return `${prefix}-${y}-${String(m + 1).padStart(pad, '0')}`; };
const localDay = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const audit = (e: Row, action: string, by: string, note = '') => [...((e.auditLog as Row[]) || []), { at: nowIso(), by, action, note }];

export const CATEGORIES = ['Analyzer', 'Imaging', 'Cardiac', 'Centrifuge', 'Microscope', 'Incubator', 'Refrigerator / Freezer', 'Blood bank', 'Other'];
export const DEPARTMENTS = ['Biochemistry', 'Haematology', 'Microbiology', 'Pathology', 'Serology', 'Blood Bank', 'Radiology', 'Cardiology', 'General'];
export const CRITICALITY = ['Critical', 'Major', 'Minor'];
export const FREQUENCIES = ['Daily', 'Weekly', 'Monthly', 'Quarterly', 'Half-yearly', 'Yearly'];
export const CONTRACT_TYPES = ['Warranty', 'AMC', 'CMC'];
export const SEVERITIES = ['Critical - stopped', 'Partial - degraded', 'Minor'];
export const DT_STEPS = ['Reported', 'Assigned', 'Under repair', 'Waiting for parts'];
export const ROOT_CAUSES = ['Hardware failure', 'Software / firmware', 'Power / electrical', 'Operator error', 'Consumable / reagent', 'Environmental (AC, humidity)', 'Network / interface', 'Unknown'];
export const IMPACT_DECISIONS = ['No clinical impact', 'Reports to be reviewed / amended', 'Patients recalled for repeat test'];
export const nextByFrequency = (day: string, f: string) => {
  if (f === 'Daily') return addDays(day, 1); if (f === 'Weekly') return addDays(day, 7);
  const months = ({ Monthly: 1, Quarterly: 3, 'Half-yearly': 6, Yearly: 12 } as Record<string, number>)[f] || 1;
  const d = new Date(`${day}T00:00:00`); d.setMonth(d.getMonth() + months); return localDay(d.toISOString());
};
const okDay = (v: unknown) => /^\d{4}-\d{2}-\d{2}$/.test(s(v));
const money = (v: unknown, what: string) => { if (blank(v)) return 0; const n = Number(s(v).replace(/,/g, '')); if (!(n >= 0)) throw new DbError(`${what} must be a number`); return n; };
const usable = (id: string) => { const e = get('equipment', id, 'machine'); if (e.retired) throw new DbError(`${e.name} is retired`); return e; };

// ---------------------------------------------------------------- 1. register
export interface EquipmentInput { name: string; category: string; department: string; modality: string; make: string; model: string; serialNo: string; site: string; location: string; installDate: string; warrantyUntil: string; vendor: string; vendorContact: string; cost: string; criticality: string; calIntervalDays: string; calMethod: string; notes: string }
export function saveEquipment(id: string | null, x: EquipmentInput, by: string): Row {
  const db = getDb();
  if (blank(x.name)) throw new DbError('Enter the machine name');
  if (!CATEGORIES.includes(x.category)) throw new DbError('Choose the category');
  if (blank(x.department)) throw new DbError('Enter the department');
  if (blank(x.make) || blank(x.model)) throw new DbError('Enter the make and model');
  if (blank(x.serialNo)) throw new DbError('Enter the serial number');
  if (db.equipment.some((e) => e.id !== id && s(e.serialNo).toLowerCase() === s(x.serialNo).toLowerCase() && s(e.make).toLowerCase() === s(x.make).toLowerCase())) throw new DbError(`A ${x.make} machine with serial number ${x.serialNo} is already registered`);
  if (!CRITICALITY.includes(x.criticality)) throw new DbError('Choose the criticality');
  if (x.installDate && (!okDay(x.installDate) || x.installDate > todayStr())) throw new DbError('The installation date cannot be in the future');
  if (x.warrantyUntil && x.installDate && x.warrantyUntil < x.installDate) throw new DbError('The warranty cannot end before installation');
  const cal = blank(x.calIntervalDays) ? 0 : Number(x.calIntervalDays);
  if (!Number.isInteger(cal) || cal < 0 || cal > 1095) throw new DbError('Calibration interval must be 0 (not required) to 1095 days');
  if (cal && blank(x.calMethod)) throw new DbError('Enter how the machine is calibrated (e.g. calibrator lot, phantom, external agency)');
  const d = { name: s(x.name), category: x.category, department: s(x.department), modality: s(x.modality), make: s(x.make), model: s(x.model), serialNo: s(x.serialNo).toUpperCase(), site: s(x.site) || 'Main Hospital', location: s(x.location),
    installDate: x.installDate || '', warrantyUntil: x.warrantyUntil || '', vendor: s(x.vendor), vendorContact: s(x.vendorContact), cost: money(x.cost, 'Cost'), criticality: x.criticality, calIntervalDays: cal, calMethod: s(x.calMethod), notes: s(x.notes) };
  if (id) { const old = get('equipment', id, 'machine'); return update('equipment', id, { ...d, auditLog: audit(old, 'Edited', by) }); }
  return create('equipment', { ...d, assetNo: nextNo(db.equipment, 'assetNo', 'EQ'), retired: false, auditLog: [{ at: nowIso(), by, action: 'Registered', note: '' }] });
}
const linkedRooms = (db: Db, equipmentId: string) => db.radRooms.filter((r) => r.equipmentId === equipmentId);
/** Radiology bookings in rooms of this machine that are not scanned yet. */
export const bookingsOn = (db: Db, equipmentId: string) => { const rooms = linkedRooms(db, equipmentId).map((r) => r.id);
  return db.diagnosticOrders.filter((o) => rooms.includes(o.roomId) && ['Scheduled', 'Arrived', 'Ready for Scan'].includes(modStatus(o))).sort((a, b) => String(a.scheduledAt).localeCompare(String(b.scheduledAt))); };
export function retireEquipment(id: string, reason: string, by: string): Row {
  const e = get('equipment', id, 'machine'); const db = getDb();
  if (e.retired) throw new DbError('Already retired');
  if (s(reason).length < 5) throw new DbError('Enter the reason for retiring (condemned, replaced, transferred...)');
  const b = bookingsOn(db, id); if (b.length) throw new DbError(`${b.length} radiology booking(s) are on this machine's room. Move them first (Downtime Log → Move bookings) or unlink the room.`);
  let out = e;
  transaction(() => {
    db.eqWorkOrders.filter((w) => w.equipmentId === id && ['Open', 'In progress'].includes(String(w.status))).forEach((w) => update('eqWorkOrders', w.id, { status: 'Cancelled', cancelReason: 'Machine retired', cancelledAt: nowIso(), cancelledBy: by }));
    db.eqPlans.filter((p) => p.equipmentId === id && p.active).forEach((p) => update('eqPlans', p.id, { active: false }));
    out = update('equipment', id, { retired: true, retiredAt: nowIso(), retiredBy: by, retireReason: s(reason), auditLog: audit(e, 'Retired', by, s(reason)) });
  });
  return out;
}
export function reactivateEquipment(id: string, by: string): Row { const e = get('equipment', id, 'machine'); if (!e.retired) throw new DbError('The machine is in service'); return update('equipment', id, { retired: false, retiredAt: '', retireReason: '', auditLog: audit(e, 'Returned to service', by) }); }
export function deleteEquipment(id: string): void {
  const db = getDb(); const has = [db.eqWorkOrders, db.eqCalibrations, db.eqDowntimes, db.eqContracts, db.eqPlans].some((c) => c.some((r) => r.equipmentId === id)) || linkedRooms(db, id).length;
  if (has) throw new DbError('This machine has maintenance, calibration, downtime, contract or room records. Retire it instead so the history is kept.');
  remove('equipment', id);
}

// ---------------------------------------------------------------- 2. preventive maintenance
export interface PlanInput { equipmentId: string; title: string; frequency: string; checklist: string; assignedTo: string; nextDue: string; active: boolean }
export function savePlan(id: string | null, x: PlanInput, by: string): Row {
  usable(x.equipmentId);
  if (blank(x.title)) throw new DbError('Enter the task name (e.g. Daily start-up maintenance)');
  if (!FREQUENCIES.includes(x.frequency)) throw new DbError('Choose how often');
  const list = String(x.checklist || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!list.length) throw new DbError('Enter the checklist, one step per line');
  if (list.length > 25) throw new DbError('A checklist can have at most 25 steps');
  if (!okDay(x.nextDue)) throw new DbError('Enter the first / next due date');
  const d = { equipmentId: x.equipmentId, title: s(x.title), frequency: x.frequency, checklist: list, assignedTo: s(x.assignedTo), nextDue: x.nextDue, active: !!x.active };
  const out = id ? update('eqPlans', id, { ...d, updatedBy: by }) : create('eqPlans', { ...d, createdBy: by });
  // an open task of this plan follows the new due date and steps
  getDb().eqWorkOrders.filter((w) => w.planId === out.id && w.status === 'Open').forEach((w) => (d.active ? update('eqWorkOrders', w.id, { dueDate: d.nextDue, checklist: list, title: d.title, assignedTo: d.assignedTo }) : update('eqWorkOrders', w.id, { status: 'Cancelled', cancelReason: 'Plan made inactive', cancelledAt: nowIso(), cancelledBy: by })));
  ensureWorkOrders(by);
  return out;
}
export function deletePlan(id: string): void {
  const db = getDb();
  if (db.eqWorkOrders.some((w) => w.planId === id && w.status === 'Done')) throw new DbError('Tasks of this plan were already done. Make it inactive instead so the history is kept.');
  transaction(() => { db.eqWorkOrders.filter((w) => w.planId === id).forEach((w) => remove('eqWorkOrders', w.id)); remove('eqPlans', id); });
}
/** A work order is raised for every active plan due within 7 days that has no open task. */
export function ensureWorkOrders(by: string): number {
  const db = getDb(); const limit = addDays(todayStr(), 7); let n = 0;
  const due = db.eqPlans.filter((p) => p.active && String(p.nextDue) <= limit && !db.equipment.find((e) => e.id === p.equipmentId)?.retired && !db.eqWorkOrders.some((w) => w.planId === p.id && ['Open', 'In progress'].includes(String(w.status))));
  if (!due.length) return 0;
  transaction(() => { for (const p of due) { create('eqWorkOrders', { woNo: nextNo(getDb().eqWorkOrders, 'woNo', 'WO'), type: 'Preventive', planId: p.id, equipmentId: p.equipmentId, title: p.title, dueDate: p.nextDue, checklist: p.checklist, assignedTo: p.assignedTo, status: 'Open', createdBy: by }); n++; } });
  return n;
}
export function createWorkOrder(x: { equipmentId: string; title: string; dueDate: string; checklist: string; assignedTo: string }, by: string): Row {
  usable(x.equipmentId);
  if (blank(x.title)) throw new DbError('Enter what is to be done');
  if (!okDay(x.dueDate)) throw new DbError('Enter the due date');
  const list = String(x.checklist || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  return create('eqWorkOrders', { woNo: nextNo(getDb().eqWorkOrders, 'woNo', 'WO'), type: 'Ad-hoc', planId: '', equipmentId: x.equipmentId, title: s(x.title), dueDate: x.dueDate, checklist: list.length ? list : [s(x.title)], assignedTo: s(x.assignedTo), status: 'Open', createdBy: by });
}
export function startWorkOrder(id: string, by: string): Row {
  const w = get('eqWorkOrders', id, 'task'); if (w.status !== 'Open') throw new DbError(`This task is ${String(w.status).toLowerCase()}`);
  return update('eqWorkOrders', id, { status: 'In progress', startedAt: nowIso(), startedBy: by });
}
export function completeWorkOrder(id: string, x: { checks: Record<string, boolean>; remarks: string; parts: string; cost: string; doneAt: string }, by: string): Row {
  const w = get('eqWorkOrders', id, 'task'); if (!['Open', 'In progress'].includes(String(w.status))) throw new DbError(`This task is ${String(w.status).toLowerCase()}`);
  const list = (w.checklist as string[]) || []; const missed = list.filter((c) => !x.checks[c]);
  if (missed.length && s(x.remarks).length < 5) throw new DbError(`${missed.length} step(s) not ticked: write in the remarks why`);
  const at = x.doneAt ? new Date(x.doneAt).toISOString() : nowIso();
  if (Number.isNaN(Date.parse(at)) || Date.parse(at) > Date.now() + 60000) throw new DbError('The completion time cannot be in the future');
  const cost = money(x.cost, 'Cost');
  let out = w;
  transaction(() => {
    out = update('eqWorkOrders', id, { status: 'Done', doneAt: at, doneBy: by, results: x.checks, missed, remarks: s(x.remarks), parts: s(x.parts), cost, startedAt: w.startedAt || at, onTime: localDay(at) <= String(w.dueDate) });
    if (w.planId) { const p = getDb().eqPlans.find((q) => q.id === w.planId); if (p) update('eqPlans', p.id, { nextDue: nextByFrequency(localDay(at), String(p.frequency)), lastDoneAt: at }); }
  });
  ensureWorkOrders(by);
  return out;
}
export function cancelWorkOrder(id: string, reason: string, by: string): Row {
  const w = get('eqWorkOrders', id, 'task'); if (!['Open', 'In progress'].includes(String(w.status))) throw new DbError(`This task is ${String(w.status).toLowerCase()}`);
  if (s(reason).length < 5) throw new DbError('Enter the reason for skipping this task');
  let out = w;
  transaction(() => {
    out = update('eqWorkOrders', id, { status: 'Cancelled', cancelReason: s(reason), cancelledAt: nowIso(), cancelledBy: by });
    if (w.planId) { const p = getDb().eqPlans.find((q) => q.id === w.planId); if (p) update('eqPlans', p.id, { nextDue: nextByFrequency(String(w.dueDate), String(p.frequency)) }); }
  });
  ensureWorkOrders(by);
  return out;
}

// ---------------------------------------------------------------- contracts (warranty / AMC / CMC)
export interface ContractInput { equipmentId: string; type: string; vendor: string; contractNo: string; from: string; to: string; cost: string; visitsPerYear: string; responseHours: string; contact: string; notes: string }
export function saveContract(id: string | null, x: ContractInput, by: string): Row {
  get('equipment', x.equipmentId, 'machine');
  if (!CONTRACT_TYPES.includes(x.type)) throw new DbError('Choose the contract type');
  if (blank(x.vendor)) throw new DbError('Enter the vendor / service company');
  if (!okDay(x.from) || !okDay(x.to)) throw new DbError('Enter the start and end dates');
  if (x.to <= x.from) throw new DbError('The end date must be after the start date');
  const visits = blank(x.visitsPerYear) ? 0 : Number(x.visitsPerYear); if (!Number.isInteger(visits) || visits < 0 || visits > 52) throw new DbError('Preventive visits per year must be 0 to 52');
  const resp = blank(x.responseHours) ? 0 : Number(x.responseHours); if (!(resp >= 0 && resp <= 720)) throw new DbError('Response time must be in hours');
  const overlap = getDb().eqContracts.find((c) => c.id !== id && c.equipmentId === x.equipmentId && c.type === x.type && !(String(c.to) < x.from || String(c.from) > x.to));
  if (overlap) throw new DbError(`This machine already has a ${x.type} from ${overlap.from} to ${overlap.to}`);
  const d = { equipmentId: x.equipmentId, type: x.type, vendor: s(x.vendor), contractNo: s(x.contractNo), from: x.from, to: x.to, cost: money(x.cost, 'Contract value'), visitsPerYear: visits, responseHours: resp, contact: s(x.contact), notes: s(x.notes) };
  return id ? update('eqContracts', id, { ...d, updatedBy: by }) : create('eqContracts', { ...d, createdBy: by });
}
export function deleteContract(id: string): void { get('eqContracts', id, 'contract'); remove('eqContracts', id); }
export function contractState(c: Row): 'Upcoming' | 'Active' | 'Expiring' | 'Expired' {
  const t = todayStr(); if (String(c.from) > t) return 'Upcoming'; if (String(c.to) < t) return 'Expired'; return String(c.to) <= addDays(t, 60) ? 'Expiring' : 'Active';
}
export const coverOf = (db: Db, equipmentId: string) => db.eqContracts.filter((c) => c.equipmentId === equipmentId && ['Active', 'Expiring'].includes(contractState(c))).sort((a, b) => String(b.to).localeCompare(String(a.to)))[0];

// ---------------------------------------------------------------- 3. calibration
export interface CalibrationInput { equipmentId: string; date: string; doneBy: string; agency: string; certificateNo: string; standardUsed: string; result: string; nextDue: string; remarks: string; fileName: string; fileType: string; fileSize: number; fileData: string }
export function saveCalibration(id: string | null, x: CalibrationInput, by: string): Row {
  const e = id ? get('equipment', x.equipmentId, 'machine') : usable(x.equipmentId);
  if (!Number(e.calIntervalDays)) throw new DbError(`${e.name} has no calibration interval. Set it in Diagnostic Machines first.`);
  if (!okDay(x.date) || x.date > todayStr()) throw new DbError('Enter the calibration date (not in the future)');
  if (blank(x.doneBy)) throw new DbError('Enter who calibrated it');
  if (blank(x.certificateNo)) throw new DbError('Enter the certificate / report number');
  if (blank(x.standardUsed)) throw new DbError('Enter the calibrator or reference standard used (lot / traceability)');
  if (!['Pass', 'Fail'].includes(x.result)) throw new DbError('Choose Pass or Fail');
  if (x.result === 'Pass' && (!okDay(x.nextDue) || x.nextDue <= x.date)) throw new DbError('Enter the next due date (after the calibration date)');
  if (x.result === 'Fail' && s(x.remarks).length < 5) throw new DbError('Describe the failure in the remarks');
  if (x.fileData && !['application/pdf', 'image/png', 'image/jpeg'].includes(x.fileType)) throw new DbError('The certificate must be a PDF, PNG or JPG');
  if (x.fileSize > 600 * 1024) throw new DbError('The certificate file is larger than 600 KB');
  const db = getDb();
  if (db.eqCalibrations.some((c) => c.id !== id && c.equipmentId === x.equipmentId && s(c.certificateNo).toLowerCase() === s(x.certificateNo).toLowerCase())) throw new DbError('This certificate number is already recorded for this machine');
  const d = { equipmentId: x.equipmentId, date: x.date, doneBy: s(x.doneBy), agency: s(x.agency), certificateNo: s(x.certificateNo), standardUsed: s(x.standardUsed), result: x.result, nextDue: x.result === 'Pass' ? x.nextDue : '', remarks: s(x.remarks),
    ...(x.fileData ? { fileName: x.fileName, fileType: x.fileType, fileSize: x.fileSize, fileData: x.fileData } : {}) };
  if (id) { const old = get('eqCalibrations', id, 'calibration'); return update('eqCalibrations', id, { ...d, editLog: [...((old.editLog as Row[]) || []), { at: nowIso(), by, before: { date: old.date, result: old.result, certificateNo: old.certificateNo, nextDue: old.nextDue } }] }); }
  return create('eqCalibrations', { ...d, recordedBy: by, impactReview: null });
}
/** Only the latest record of a machine can be deleted (entered by mistake); the reason stays in the machine's audit log. */
export function deleteCalibration(id: string, reason: string, by: string): void {
  const c = get('eqCalibrations', id, 'calibration'); const last = lastCalibration(getDb(), String(c.equipmentId));
  if (last?.id !== id) throw new DbError('Only the latest calibration of a machine can be deleted. Older records are part of the history.');
  if (s(reason).length < 5) throw new DbError('Enter why this record is deleted');
  const e = get('equipment', String(c.equipmentId), 'machine');
  transaction(() => { remove('eqCalibrations', id); update('equipment', e.id, { auditLog: audit(e, 'Calibration record deleted', by, `${c.certificateNo} (${c.date}, ${c.result}): ${s(reason)}`) }); });
}
const usedOn = (db: Db, e: Row, o: Row) => {
  if (o.roomId && linkedRooms(db, String(e.id)).some((r) => r.id === o.roomId)) return true;
  const ins = s(o.instrument).toLowerCase(); return !!ins && [e.name, e.serialNo, e.assetNo, e.model].some((k) => s(k).length > 2 && ins.includes(s(k).toLowerCase()));
};
/** Tests run on a machine between its last passed calibration and a failed one: their results may be wrong. */
export function affectedReports(db: Db, cal: Row): Row[] {
  if (cal.result !== 'Fail') return [];
  const e = db.equipment.find((x) => x.id === cal.equipmentId); if (!e) return [];
  const prevPass = db.eqCalibrations.filter((c) => c.equipmentId === e.id && c.result === 'Pass' && String(c.date) <= String(cal.date) && c.id !== cal.id).sort((a, b) => String(b.date).localeCompare(String(a.date)))[0];
  const from = String(prevPass?.date || addDays(String(cal.date), -90)); const to = `${cal.date}T23:59:59`;
  return db.diagnosticOrders.filter((o) => o.processingAt && localDay(String(o.processingAt)) >= from && String(o.processingAt) <= new Date(to).toISOString() && usedOn(db, e, o))
    .sort((a, b) => String(a.processingAt).localeCompare(String(b.processingAt)));
}
export function reviewImpact(calId: string, x: { decision: string; note: string }, by: string): Row {
  const c = get('eqCalibrations', calId, 'calibration'); if (c.result !== 'Fail') throw new DbError('Only a failed calibration needs an impact review');
  if (!IMPACT_DECISIONS.includes(x.decision)) throw new DbError('Choose the decision');
  if (s(x.note).length < 10) throw new DbError('Explain the decision (at least 10 characters)');
  return update('eqCalibrations', calId, { impactReview: { decision: x.decision, note: s(x.note), by, at: nowIso(), reports: affectedReports(getDb(), c).map((o) => o.requestNo) } });
}

// ---------------------------------------------------------------- 4. downtime
export function reportDowntime(x: { equipmentId: string; startedAt: string; severity: string; problem: string }, by: string): Row {
  const e = usable(x.equipmentId); const db = getDb();
  const open = openDowntime(db, e.id); if (open) throw new DbError(`${e.name} is already reported down (${open.dtNo})`);
  if (!SEVERITIES.includes(x.severity)) throw new DbError('Choose the severity');
  if (s(x.problem).length < 5) throw new DbError('Describe the problem (error code, symptom)');
  const at = x.startedAt ? new Date(x.startedAt).toISOString() : nowIso();
  if (Number.isNaN(Date.parse(at)) || Date.parse(at) > Date.now() + 60000) throw new DbError('The breakdown time cannot be in the future');
  return create('eqDowntimes', { dtNo: nextNo(db.eqDowntimes, 'dtNo', 'DT'), equipmentId: e.id, startedAt: at, severity: x.severity, problem: s(x.problem), status: 'Reported', reportedBy: by, assignedTo: '', vendorTicket: '', steps: [{ status: 'Reported', at: nowIso(), by, note: s(x.problem) }] });
}
export function updateDowntime(id: string, x: { status: string; assignedTo: string; vendorTicket: string; note: string }, by: string): Row {
  const d = get('eqDowntimes', id, 'downtime'); if (d.status === 'Resolved') throw new DbError('This breakdown is already resolved');
  if (!DT_STEPS.slice(1).includes(x.status)) throw new DbError('Choose the new status');
  if (x.status !== 'Reported' && blank(x.assignedTo || d.assignedTo)) throw new DbError('Enter who is handling it (engineer / vendor)');
  if (blank(x.note)) throw new DbError('Add a note for this update');
  return update('eqDowntimes', id, { status: x.status, assignedTo: s(x.assignedTo) || d.assignedTo, vendorTicket: s(x.vendorTicket) || d.vendorTicket, steps: [...((d.steps as Row[]) || []), { status: x.status, at: nowIso(), by, note: s(x.note) }] });
}
export function editDowntime(id: string, x: { severity: string; problem: string; startedAt: string }, by: string): Row {
  const d = get('eqDowntimes', id, 'downtime'); if (d.status === 'Resolved') throw new DbError('A resolved breakdown cannot be edited');
  if (!SEVERITIES.includes(x.severity)) throw new DbError('Choose the severity'); if (s(x.problem).length < 5) throw new DbError('Describe the problem');
  const at = new Date(x.startedAt).toISOString(); if (Date.parse(at) > Date.now() + 60000) throw new DbError('The breakdown time cannot be in the future');
  return update('eqDowntimes', id, { severity: x.severity, problem: s(x.problem), startedAt: at, steps: [...((d.steps as Row[]) || []), { status: 'Edited', at: nowIso(), by, note: 'Details corrected' }] });
}
export function resolveDowntime(id: string, x: { resolvedAt: string; rootCause: string; action: string; cost: string; postCheck: boolean }, by: string): Row {
  const d = get('eqDowntimes', id, 'downtime'); if (d.status === 'Resolved') throw new DbError('Already resolved');
  const e = get('equipment', String(d.equipmentId), 'machine');
  const at = x.resolvedAt ? new Date(x.resolvedAt).toISOString() : nowIso();
  if (Number.isNaN(Date.parse(at)) || Date.parse(at) > Date.now() + 60000) throw new DbError('The repair time cannot be in the future');
  if (Date.parse(at) < Date.parse(String(d.startedAt))) throw new DbError('The repair time cannot be before the breakdown');
  if (!ROOT_CAUSES.includes(x.rootCause)) throw new DbError('Choose the root cause');
  if (s(x.action).length < 5) throw new DbError('Describe what was done to fix it');
  if (e.criticality === 'Critical' && !x.postCheck) throw new DbError(`${e.name} is a critical machine: run QC / a test scan and tick the check before returning it to service`);
  const minutes = Math.round((Date.parse(at) - Date.parse(String(d.startedAt))) / 60000);
  return update('eqDowntimes', id, { status: 'Resolved', resolvedAt: at, resolvedBy: by, rootCause: x.rootCause, action: s(x.action), cost: money(x.cost, 'Repair cost'), postCheck: !!x.postCheck, minutes, steps: [...((d.steps as Row[]) || []), { status: 'Resolved', at: nowIso(), by, note: s(x.action) }] });
}
export function deleteDowntime(id: string, reason: string, by: string): void {
  const d = get('eqDowntimes', id, 'downtime');
  if (d.status !== 'Reported') throw new DbError('Work has started on this breakdown; resolve it instead of deleting');
  if (s(reason).length < 5) throw new DbError('Enter why this entry is deleted (e.g. reported by mistake)');
  const e = get('equipment', String(d.equipmentId), 'machine');
  transaction(() => { remove('eqDowntimes', id); update('equipment', e.id, { auditLog: audit(e, 'Downtime entry deleted', by, `${d.dtNo}: ${s(reason)}`) }); });
}
/** Moves every radiology booking of a down machine to the first free slot in another usable room of the same modality. */
export function moveBookings(equipmentId: string, by: string): { moved: string[]; failed: string[] } {
  const db = getDb(); const e = get('equipment', equipmentId, 'machine'); const moved: string[] = []; const failed: string[] = [];
  for (const o of bookingsOn(db, equipmentId)) {
    if (modStatus(o) !== 'Scheduled') { failed.push(`${o.requestNo} (patient already checked in)`); continue; }
    const cur = getDb(); const room = cur.radRooms.find((r) => r.id === o.roomId);
    const others = cur.radRooms.filter((r) => r.id !== o.roomId && r.modality === room?.modality && r.status === 'Available' && !(r.equipmentId && BLOCKING.includes(equipStatus(cur, cur.equipment.find((q) => q.id === r.equipmentId) || ({} as Row)))));
    let done = false;
    for (let day = 0; day < 7 && !done; day++) {
      const from = day === 0 ? new Date(Math.max(Date.now(), Date.parse(String(o.scheduledAt)))) : new Date(`${addDays(todayStr(), day)}T00:00`);
      const fromLocal = new Date(from.getTime() - from.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
      for (const r of others) {
        const slot = nextFreeSlot(getDb(), r.id, Number(o.slotMinutes || r.slotMinutes || 15), fromLocal, o.id);
        if (slot) { try { scheduleStudy(o.id, { roomId: r.id, at: slot, protocolId: String(o.protocolId || ''), by, remarks: '', reason: `Machine down: ${e.name}` }); moved.push(`${o.requestNo} → ${r.name} ${slot.replace('T', ' ')}`); done = true; break; } catch { /* try the next room */ } }
      }
    }
    if (!done) failed.push(`${o.requestNo} (no free slot in another ${room?.modality || ''} room within 7 days)`);
  }
  return { moved, failed };
}

// ---------------------------------------------------------------- reliability figures, health score, alerts
export function metrics(db: Db, equipmentId: string, days: number) {
  const end = Date.now(); const start = end - days * 86400000; const win = days * 1440;
  const dts = db.eqDowntimes.filter((d) => d.equipmentId === equipmentId && Date.parse(String(d.resolvedAt || nowIso())) >= start && Date.parse(String(d.startedAt)) <= end);
  const down = dts.reduce((a, d) => a + Math.max(0, Math.min(end, Date.parse(String(d.resolvedAt || nowIso()))) - Math.max(start, Date.parse(String(d.startedAt)))) / 60000, 0);
  const failures = dts.filter((d) => Date.parse(String(d.startedAt)) >= start).length;
  const resolved = dts.filter((d) => d.status === 'Resolved'); const mttr = resolved.length ? resolved.reduce((a, d) => a + Number(d.minutes || 0), 0) / resolved.length : 0;
  const wos = db.eqWorkOrders.filter((w) => w.equipmentId === equipmentId && w.status === 'Done' && Date.parse(String(w.doneAt)) >= start);
  const cost = wos.reduce((a, w) => a + Number(w.cost || 0), 0) + resolved.reduce((a, d) => a + Number(d.cost || 0), 0);
  return { uptime: Math.max(0, 100 - (down / win) * 100), downMinutes: Math.round(down), failures, mttr: Math.round(mttr), mtbf: failures ? Math.round((win - down) / failures) : 0, pmDone: wos.length, pmOnTime: wos.filter((w) => w.onTime).length, cost };
}
/** 0-100: uptime, overdue work, calibration, repeated failures and age. Below 60 suggests a repair-or-replace review. */
export function healthScore(db: Db, e: Row): number {
  if (e.retired) return 0;
  const m = metrics(db, String(e.id), 90); let h = 100;
  if (m.uptime < 99) h -= Math.min(40, (99 - m.uptime) * 4);
  h -= Math.min(30, m.failures * 6);
  h -= db.eqWorkOrders.filter((w) => w.equipmentId === e.id && w.status === 'Open' && String(w.dueDate) < todayStr()).length * 8;
  const c = calState(db, e).state; if (['Overdue', 'Failed', 'Never calibrated'].includes(c)) h -= 20; else if (c === 'Due soon') h -= 5;
  if (e.installDate) { const yrs = (Date.now() - Date.parse(String(e.installDate))) / (365 * 86400000); if (yrs > 10) h -= 15; else if (yrs > 7) h -= 8; }
  return Math.max(0, Math.round(h));
}
export interface Alert { level: 'red' | 'amber'; text: string; equipmentId: string; kind: string }
export function alertsFor(db: Db, site = ''): Alert[] {
  const t = todayStr(); const out: Alert[] = [];
  for (const e of db.equipment.filter((x) => !x.retired && (!site || x.site === site))) {
    const dt = openDowntime(db, String(e.id)); if (dt) out.push({ level: 'red', kind: 'down', equipmentId: e.id, text: `${e.name} is DOWN since ${String(dt.startedAt).slice(0, 16).replace('T', ' ')} (${dt.dtNo}, ${dt.status})` });
    const c = calState(db, e);
    if (c.state === 'Failed') out.push({ level: 'red', kind: 'cal', equipmentId: e.id, text: `${e.name}: calibration FAILED${c.last?.impactReview ? '' : ' - impact review pending'}` });
    else if (c.state === 'Overdue' || c.state === 'Never calibrated') out.push({ level: 'red', kind: 'cal', equipmentId: e.id, text: `${e.name}: calibration ${c.state === 'Overdue' ? `overdue since ${c.nextDue}` : 'never recorded'}` });
    else if (c.state === 'Due soon') out.push({ level: 'amber', kind: 'cal', equipmentId: e.id, text: `${e.name}: calibration due ${c.nextDue}` });
    const od = db.eqWorkOrders.filter((w) => w.equipmentId === e.id && w.status === 'Open' && String(w.dueDate) < t);
    if (od.length) out.push({ level: 'amber', kind: 'pm', equipmentId: e.id, text: `${e.name}: ${od.length} maintenance task${od.length === 1 ? '' : 's'} overdue` });
    const f = metrics(db, String(e.id), 90).failures; if (f >= 3) out.push({ level: 'amber', kind: 'repeat', equipmentId: e.id, text: `${e.name}: ${f} breakdowns in 90 days - repeat failure` });
    const cv = db.eqContracts.filter((k) => k.equipmentId === e.id);
    const exp = cv.filter((k) => contractState(k) === 'Expiring'); exp.forEach((k) => out.push({ level: 'amber', kind: 'contract', equipmentId: e.id, text: `${e.name}: ${k.type} with ${k.vendor} ends ${k.to}` }));
    if (cv.length && !coverOf(db, String(e.id)) && !cv.some((k) => contractState(k) === 'Upcoming')) out.push({ level: 'amber', kind: 'contract', equipmentId: e.id, text: `${e.name}: no active warranty / AMC (last ended ${cv.map((k) => String(k.to)).sort().pop()})` });
  }
  return out.sort((a, b) => (a.level === b.level ? 0 : a.level === 'red' ? -1 : 1));
}

// ---------------------------------------------------------------- starter register (first visit only)
export function ensureEquipmentSetup(by: string): void {
  const db = getDb(); if (db.equipment.length) return;
  const t = todayStr(); const ago = (n: number) => addDays(t, -n);
  const E = (name: string, category: string, department: string, make: string, model: string, serialNo: string, location: string, criticality: string, calIntervalDays: number, calMethod: string, modality = '') =>
    ({ name, category, department, modality, make, model, serialNo, site: 'Main Hospital', location, installDate: ago(900), warrantyUntil: ago(170), vendor: make, vendorContact: '', cost: 0, criticality, calIntervalDays, calMethod, notes: '', retired: false });
  const list = [
    E('Cobas c311', 'Analyzer', 'Biochemistry', 'Roche', 'cobas c 311', 'C311-48213', 'Biochemistry lab', 'Critical', 180, 'Roche calibrator (C.f.a.s.) + 2-level QC'),
    E('Sysmex XN-550', 'Analyzer', 'Haematology', 'Sysmex', 'XN-550', 'XN-77120', 'Haematology lab', 'Critical', 180, 'XN CAL calibrator + e-Check XS QC'),
    E('Centrifuge R-8C', 'Centrifuge', 'Pathology', 'Remi', 'R-8C', 'R8C-2291', 'Sample reception', 'Minor', 365, 'Tachometer speed check (external agency)'),
    E('Blood bank refrigerator', 'Refrigerator / Freezer', 'Blood Bank', 'Haier', 'HXC-608', 'HXC-60881', 'Blood bank', 'Critical', 365, 'Temperature mapping with NABL-traceable probes'),
    E('ECG machine', 'Cardiac', 'Cardiology', 'BPL', 'Cardiart 9108', 'BPL-9108-554', 'Cardiology OPD', 'Major', 365, 'ECG simulator check'),
  ];
  transaction(() => {
    const made: Row[] = list.map((x) => create('equipment', { ...x, assetNo: nextNo(getDb().equipment, 'assetNo', 'EQ'), auditLog: [{ at: nowIso(), by, action: 'Registered (starter data)', note: '' }] }));
    // every radiology room's machine becomes a register entry, linked to its room
    for (const r of getDb().radRooms.filter((x) => !x.equipmentId)) {
      const e = create('equipment', { ...E(String(r.machine || r.name), 'Imaging', 'Radiology', 'As installed', String(r.machine || ''), `${String(r.aeTitle || r.name).replace(/\W/g, '')}-SN`, String(r.name), ['CT Scan', 'MRI'].includes(String(r.modality)) ? 'Critical' : 'Major', 365, 'Vendor QA phantom + radiation survey (AERB)', String(r.modality)), name: `${r.name} (${r.modality})`, assetNo: nextNo(getDb().equipment, 'assetNo', 'EQ'), auditLog: [{ at: nowIso(), by, action: 'Registered from radiology room', note: String(r.name) }] });
      made.push(e); update('radRooms', r.id, { equipmentId: e.id });
    }
    made.forEach((e, i) => {
      create('eqCalibrations', { equipmentId: e.id, date: ago(40), doneBy: 'Service engineer', agency: e.make, certificateNo: `CAL-${e.assetNo}-01`, standardUsed: e.calMethod, result: 'Pass', nextDue: addDays(ago(40), Number(e.calIntervalDays)), remarks: 'Starter record', recordedBy: by, impactReview: null });
      if (e.category === 'Analyzer') create('eqPlans', { equipmentId: e.id, title: 'Daily start-up maintenance', frequency: 'Daily', checklist: ['Check reagent and waste levels', 'Run daily cleaning / probe wash', 'Run 2-level QC and accept', 'Record temperature and errors'], assignedTo: 'Lab technician', nextDue: t, active: true, createdBy: by });
      create('eqPlans', { equipmentId: e.id, title: 'Monthly preventive maintenance', frequency: 'Monthly', checklist: ['Clean filters and fans', 'Inspect cables and earthing', 'Check alarms and safety interlocks', 'Back up settings / logs'], assignedTo: 'Biomedical engineer', nextDue: addDays(t, 5 + (i % 20)), active: true, createdBy: by });
      if (e.criticality === 'Critical') create('eqContracts', { equipmentId: e.id, type: 'AMC', vendor: e.make === 'As installed' ? 'Vendor service' : e.make, contractNo: `AMC-${e.assetNo}`, from: ago(300), to: addDays(t, 65 + i * 10), cost: 0, visitsPerYear: 4, responseHours: 24, contact: '', notes: '', createdBy: by });
    });
  });
  ensureWorkOrders(by);
}
