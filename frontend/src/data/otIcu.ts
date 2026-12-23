/**
 * OT and ICU, linked to the existing IPD admission (same admission id, same patient, no new admission).
 *
 * OT:  doctor raises a request from Patient Details -> Reception (OT Management) schedules the OT room, surgeon,
 *      anaesthetist, date, time and duration after the availability check, or rejects it -> OT team completes the
 *      pre-operative checklist and consent -> surgery In Progress -> Completed with the procedure details and post-op notes.
 *      Requested -> Scheduled -> Pre-op Pending -> Ready for Surgery -> In Progress -> Completed; Rejected; Cancelled.
 * ICU: doctor recommends a transfer to ICU (type + reason) -> the patient is moved to a free ICU bed with the existing
 *      Bed Transfer (bedTransfer in ipd.ts: same admission, history kept, no double allocation) -> nurses chart vitals /
 *      observations / nursing care, doctors chart rounds -> doctor recommends transfer back -> Bed Transfer to a ward bed.
 * Billing: the IPD bill (finance chargeSuggestions) picks up completed billable OT procedures (ref ot:<id>) and ICU service
 *      charges (ref icu:<id>); ICU bed days are already in the bed charges (bedStays). A ref is billed only once; cancelled
 *      procedures and removed charges are never billed.
 * Every step is written to the IPD activity log (ipdEvents) of the admission, so the history is date-wise and complete.
 */
import { getDb, transaction, DbError, type Db, type Row } from './db';
import { admissionNoOf, doctorsOf, fullName, patientOf, staffName } from './receptionActions';
import { allBeds, bedInfo, bedStays, bedText, bedTransfer, billingCategories, can as ipdCan, occupantOf, type IpdUser } from './ipd';
import { getFin } from './finance/store';

// ---------------------------------------------------------------- lists
/** Requested -> Scheduled -> Pre-op Pending -> Ready for Surgery -> In Progress -> Completed; also Rejected and Cancelled. */
export const OT_STATUSES = ['Requested', 'Scheduled', 'Pre-op Pending', 'Ready for Surgery', 'In Progress', 'Completed', 'Rejected', 'Cancelled'] as const;
/** waiting for Reception ('Approved' only exists on requests saved before scheduling moved to Reception) */
export const OT_PENDING = ['Requested', 'Approved'];
/** booked by Reception: room and team reserved, pre-operative work going on */
export const OT_BOOKED = ['Scheduled', 'Pre-op Pending', 'Ready for Surgery'];
/** these hold their OT room, surgeon and anaesthetist for the booked time */
export const OT_HOLDS_SLOT = [...OT_BOOKED, 'In Progress'];
export const OT_PRIORITIES = ['Routine', 'Urgent', 'Emergency'];
/** older requests used 'Elective' for a routine case */
export const otPriority = (p: unknown) => (String(p || '') === 'Elective' || !p ? 'Routine' : String(p));
export const CONSENT_STATES = ['Pending', 'Obtained', 'Refused'];
export const ANAESTHESIA_TYPES = ['General', 'Spinal', 'Epidural', 'Regional block', 'Local', 'Sedation'];
export const PREOP_ITEMS = [
  { key: 'npo', label: 'Nil by mouth (NPO) confirmed' },
  { key: 'site', label: 'Surgical site marked' },
  { key: 'investigations', label: 'Investigations / reports reviewed' },
  { key: 'pac', label: 'Pre-anaesthesia check-up (PAC) done' },
  { key: 'blood', label: 'Blood arranged / not required' },
  { key: 'prep', label: 'Part preparation, jewellery & dentures removed' },
  { key: 'iv', label: 'IV line secured, pre-medication given' },
] as const;
export const ICU_TYPES = ['ICU', 'CCU', 'MICU', 'SICU', 'NICU', 'PICU', 'HDU'];
export const ICU_NOTE_KINDS = ['Vitals', 'Observation', 'Nursing care', 'Doctor round'] as const;

// ---------------------------------------------------------------- who may do what
const roleText = (u: IpdUser) => `${u?.role || ''} ${u?.department || ''}`.toLowerCase();
const isAdmin = (u: IpdUser) => /admin|superadmin|super admin|administrator/.test(roleText(u));
const isDoctor = (u: IpdUser) => /doctor|clinical/.test(roleText(u));
const isNurse = (u: IpdUser) => /nurs/.test(roleText(u));
const isOtTeam = (u: IpdUser) => /(^|\s)ot(\s|$)|ot &|theatre|theater|critical care|surg|anaesth|anesth/.test(roleText(u));
const isReception = (u: IpdUser) => /recept|front/.test(roleText(u));
export const otIcuCan = {
  /** raise an OT request / recommend an ICU transfer: the doctor */
  request: (u: IpdUser) => isAdmin(u) || isDoctor(u),
  /** schedule, reschedule, reject, cancel OT and set OT room status: Reception */
  schedule: (u: IpdUser) => isAdmin(u) || isReception(u),
  /** pre-operative checklist, start and complete the surgery, surgery records: the OT clinical team */
  manageOt: (u: IpdUser) => isAdmin(u) || isOtTeam(u),
  /** ICU vitals, observations, nursing care */
  nurseIcu: (u: IpdUser) => isAdmin(u) || isNurse(u) || isOtTeam(u),
  /** ICU rounds and treatment updates */
  doctorIcu: (u: IpdUser) => isAdmin(u) || isDoctor(u),
  /** ICU service charges */
  chargeIcu: (u: IpdUser) => isAdmin(u) || isNurse(u) || isDoctor(u) || isOtTeam(u) || /financ|billing|account/.test(roleText(u)),
  /** the bed move itself: the existing Bed Transfer permission */
  transfer: (u: IpdUser) => ipdCan.operate(u) && (isAdmin(u) || isNurse(u) || !isDoctor(u)),
};
const byName = (u: IpdUser) => String(u?.name || 'Staff');
const need = (ok: unknown, msg: string) => { if (!ok) throw new DbError(msg); };
const nowIso = () => new Date().toISOString();
const blank = (v: unknown) => !String(v ?? '').trim();
type Tx = Parameters<Parameters<typeof transaction>[0]>[0];
const log = (tx: Tx, a: Row, type: string, text: string, user: IpdUser, reason = '') =>
  tx.create('ipdEvents', { type, admissionId: a.id, patientId: a.patientId, bedId: a.bedId, text, by: byName(user), reason, at: nowIso() });

const openAdmission = (db: Db, id: string) => { const a = db.admissions.find((x) => x.id === id); need(a, 'This admission no longer exists'); need(a!.status === 'Admitted', `${admissionNoOf(a)} is not admitted any more`); return a!; };
const doctorOk = (db: Db, id: string) => db.staff.some((s) => s.id === id && s.staffType === 'Doctor');
const nextNo = (rows: Row[], field: string, prefix: string) => {
  const y = new Date().getFullYear(); const re = new RegExp(`^${prefix}-${y}-(\\d+)$`); let m = 0;
  for (const r of rows) { const x = String(r[field] || '').match(re); if (x) m = Math.max(m, Number(x[1])); }
  return `${prefix}-${y}-${String(m + 1).padStart(4, '0')}`;
};
/** The IPD bill already contains this reference (a non-cancelled bill line), so it must not change any more. */
export const isBilled = (ref: string) => { try { return getFin().bills.some((b: any) => b.status !== 'Cancelled' && (b.lines || []).some((l: any) => String(l.ref || '') === ref)); } catch { return false; } };

// ---------------------------------------------------------------- OT rooms (from the Rooms Master)
export const OT_ROOM_TYPE = 'Operation Theatre';
export interface OtRoom { id: string; name: string; status: string; ward: string; notes: string }
/** OT rooms come from the Rooms Master (Admin > Hospital Admin > Wards & Rooms), room type "Operation Theatre".
 *  Only a room with status Available in an active ward can be booked; there is no built-in default list. */
/** A ward / room that is clearly an operation theatre by its name ("OT Ward", "OT-78", "Operation Theatre", "Surgical Theatre"). */
const OT_NAME = /(^|[^a-z])ot([^a-z]|$)|operation|theat/i;
export const otRoomList = (db: Db): OtRoom[] => {
  const out: OtRoom[] = [];
  for (const r of db.rooms) {
    const ward = db.wards.find((w) => w.id === r.wardId);
    const wardOff = !!ward && String(ward.status || 'Active') !== 'Active';
    const wardName = String(ward?.name || '');
    if (String(r.roomType || '') === OT_ROOM_TYPE) {
      out.push({ id: r.id, name: String(r.roomNumber), status: wardOff ? 'Inactive' : String(r.status || 'Available'), ward: wardName, notes: String(r.description || '') });
      continue;
    }
    // A room in an OT ward (or named as an OT) kept as an ordinary room with beds: each bed is one OT table (e.g. OT-78-B1, -B2, -B3).
    if (!OT_NAME.test(wardName) && !OT_NAME.test(String(r.roomNumber || '')) && !OT_NAME.test(String(r.roomType || ''))) continue;
    const beds = db.beds.filter((b) => b.roomId === r.id);
    const roomOff = String(r.status || 'Available') !== 'Available';
    if (!beds.length) { out.push({ id: r.id, name: String(r.roomNumber), status: wardOff ? 'Inactive' : String(r.status || 'Available'), ward: wardName, notes: String(r.description || '') }); continue; }
    for (const b of beds) out.push({ id: b.id, name: String(b.bedNumber), status: wardOff ? 'Inactive' : roomOff ? String(r.status) : String(b.status || 'Available'), ward: `${wardName}${wardName ? ' · ' : ''}Room ${r.roomNumber}`, notes: String(r.description || '') });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
};
/** Names of the OT rooms that can be booked now. */
export const otRooms = (db: Db) => otRoomList(db).filter((r) => r.status === 'Available').map((r) => r.name);
// ================================================================ OT
export interface OtRequestIn { admissionId: string; doctorId: string; procedure: string; reason: string; priority: string; plannedDate: string; instructions: string }
export function createOtRequest(i: OtRequestIn, user: IpdUser): Row {
  need(otIcuCan.request(user), 'Only a doctor can raise an OT request');
  let out: Row | undefined;
  transaction((tx) => {
    const db = getDb(); const a = openAdmission(db, i.admissionId);
    need(doctorOk(db, i.doctorId), 'Choose the requesting doctor');
    need(i.procedure.trim().length >= 3, 'Enter the procedure name');
    need(i.reason.trim().length >= 3, 'Enter the reason / indication');
    need(OT_PRIORITIES.includes(i.priority), 'Choose the priority');
    need(/^\d{4}-\d{2}-\d{2}$/.test(i.plannedDate), 'Enter the planned date');
    need(i.plannedDate >= localDay(nowIso()) || i.priority === 'Emergency', 'The planned date cannot be in the past');
    const dup = db.otRequests.find((r) => r.admissionId === a.id && !['Completed', 'Cancelled', 'Rejected'].includes(String(r.status)) && String(r.procedure).trim().toLowerCase() === i.procedure.trim().toLowerCase());
    need(!dup, `An open OT request for "${i.procedure.trim()}" already exists (${dup?.otNo}).`);
    out = tx.create('otRequests', {
      otNo: nextNo(db.otRequests, 'otNo', 'OTR'), admissionId: a.id, admissionNo: admissionNoOf(a), patientId: a.patientId, doctorId: i.doctorId,
      procedure: i.procedure.trim(), reason: i.reason.trim(), priority: i.priority, plannedDate: i.plannedDate, instructions: i.instructions.trim(),
      status: 'Requested', requestedAt: nowIso(), requestedBy: byName(user), checklist: {}, consentStatus: 'Pending', history: [{ at: nowIso(), status: 'Requested', by: byName(user) }],
    });
    log(tx, a, 'OT requested', `${out.otNo}: ${i.procedure.trim()} (${i.priority}) planned ${i.plannedDate}, by ${staffName(db, i.doctorId)}`, user);
  });
  return out!;
}

const otOf = (db: Db, id: string) => { const r = db.otRequests.find((x) => x.id === id); need(r, 'This OT request no longer exists'); return r!; };
const step = (r: Row, status: string, user: IpdUser, note = '') => [...(r.history || []), { at: nowIso(), status, by: byName(user), note }];

/** yyyy-mm-dd of a time in the browser's time zone */
export const localDay = (iso: string) => { const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const hm = (ms: number) => new Date(ms).toTimeString().slice(0, 5);
/** Expected end of a booking: start + expected duration. */
export const otEnd = (r: Row) => (r.scheduledAt ? new Date(new Date(r.scheduledAt).getTime() + (Number(r.durationMin) || 60) * 60000).toISOString() : '');
export const otDay = (r: Row) => (r.scheduledAt ? localDay(r.scheduledAt) : '');

export interface OtScheduleIn { otRoom: string; surgeonId: string; anaesthetistId: string; date: string; time: string; durationMin: string | number; remarks?: string }
/**
 * Check Availability: problems with the entries (room not available, doctor missing, time in the past...) and clashes with
 * other bookings of the same OT room, surgeon, anaesthetist or patient. Used by the form and again when saving.
 */
export function checkOtSlot(db: Db, id: string, i: OtScheduleIn): { problems: string[]; clashes: string[]; start?: Date; end?: Date } {
  const problems: string[] = []; const clashes: string[] = [];
  const r = db.otRequests.find((x) => x.id === id);
  const room = otRoomList(db).find((x) => x.name === i.otRoom);
  if (!i.otRoom) problems.push('Choose the OT room');
  else if (!room) problems.push(`${i.otRoom} is not an Operation Theatre in the Rooms Master`);
  else if (room.status !== 'Available') problems.push(`${i.otRoom} is ${room.status.toLowerCase()} and cannot be booked`);
  const active = (sid: string) => doctorsOf(db).some((d) => d.id === sid);
  if (!active(i.surgeonId)) problems.push('Choose the surgeon (an active doctor)');
  if (!active(i.anaesthetistId)) problems.push('Choose the anaesthetist (an active doctor)');
  if (i.surgeonId && i.surgeonId === i.anaesthetistId) problems.push('The surgeon and the anaesthetist must be different doctors');
  const dur = Number(i.durationMin);
  const durOk = Number.isInteger(dur) && dur >= 15 && dur <= 720;
  if (!durOk) problems.push('Expected duration: 15 minutes to 12 hours');
  let start: Date | undefined; let end: Date | undefined;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(i.date) || !/^\d{2}:\d{2}$/.test(i.time)) problems.push('Enter the OT date and start time');
  else {
    start = new Date(`${i.date}T${i.time}:00`);
    if (isNaN(start.getTime())) { problems.push('Enter a valid OT date and time'); start = undefined; }
    else {
      if (start.getTime() < Date.now() - 10 * 60000) problems.push('The OT time cannot be in the past');
      if (durOk) end = new Date(start.getTime() + dur * 60000);
    }
  }
  if (start && end) {
    for (const o of db.otRequests.filter((x) => x.id !== id && OT_HOLDS_SLOT.includes(String(x.status)) && x.scheduledAt)) {
      const s = new Date(o.scheduledAt).getTime(); const e = s + (Number(o.durationMin) || 60) * 60000;
      if (!(s < end.getTime() && start.getTime() < e)) continue;
      const when = `${hm(s)}-${hm(e)}`;
      if (o.otRoom === i.otRoom) clashes.push(`${i.otRoom} is booked ${when} for ${o.otNo} (${o.procedure})`);
      if (i.surgeonId && [o.surgeonId, o.anaesthetistId].includes(i.surgeonId)) clashes.push(`Surgeon ${staffName(db, i.surgeonId)} is in ${o.otNo} ${when}`);
      if (i.anaesthetistId && [o.surgeonId, o.anaesthetistId].includes(i.anaesthetistId)) clashes.push(`Anaesthetist ${staffName(db, i.anaesthetistId)} is in ${o.otNo} ${when}`);
      if (r && o.patientId === r.patientId) clashes.push(`This patient already has ${o.otNo} ${when}`);
    }
  }
  return { problems, clashes, start, end };
}

/** Reception: book (Requested -> Scheduled) or reschedule a booking. The previous schedule is kept in scheduleHistory. */
export function scheduleOt(id: string, i: OtScheduleIn, user: IpdUser): Row {
  need(otIcuCan.schedule(user), 'Only Reception can schedule or reschedule OT');
  let out: Row | undefined;
  transaction((tx) => {
    const db = getDb(); const r = otOf(db, id); const s = String(r.status);
    const re = OT_BOOKED.includes(s);
    need(re || OT_PENDING.includes(s), `A ${s.toLowerCase()} request cannot be scheduled`);
    const a = openAdmission(db, r.admissionId);
    const c = checkOtSlot(db, id, i);
    need(!c.problems.length, c.problems[0]);
    need(!c.clashes.length, `Not available: ${c.clashes[0]}. Choose another room, team or time.`);
    const remarks = String(i.remarks || '').trim(); const dur = Number(i.durationMin);
    const scheduleHistory = re
      ? [...(r.scheduleHistory || []), { otRoom: r.otRoom, surgeonId: r.surgeonId, anaesthetistId: r.anaesthetistId, scheduledAt: r.scheduledAt, durationMin: r.durationMin, remarks: r.scheduleRemarks || '', bookedBy: r.scheduledBy || '', changedAt: nowIso(), changedBy: byName(user) }]
      : (r.scheduleHistory || []);
    const was = re ? ` (was ${r.otRoom} ${localDay(r.scheduledAt)} ${hm(new Date(r.scheduledAt).getTime())})` : '';
    out = tx.update('otRequests', id, {
      status: re ? s : 'Scheduled', otRoom: i.otRoom, surgeonId: i.surgeonId, anaesthetistId: i.anaesthetistId, scheduledAt: c.start!.toISOString(), durationMin: dur,
      scheduleRemarks: remarks, scheduledBy: byName(user), scheduledOn: nowIso(), scheduleHistory,
      history: step(r, re ? 'Rescheduled' : 'Scheduled', user, `${i.otRoom} ${i.date} ${i.time}, ${dur} min${was}${remarks ? ` · ${remarks}` : ''}`),
    });
    log(tx, a, re ? 'OT rescheduled' : 'OT scheduled', `${r.otNo}: ${r.procedure} in ${i.otRoom} on ${i.date} ${i.time} (${dur} min)${was}; surgeon ${staffName(db, i.surgeonId)}, anaesthetist ${staffName(db, i.anaesthetistId)}`, user, remarks);
  });
  return out!;
}

/** Reception: reject a request that is not scheduled yet (reason required). */
export function rejectOt(id: string, reason: string, user: IpdUser): Row {
  need(otIcuCan.schedule(user), 'Only Reception can reject OT requests');
  need(reason.trim().length >= 3, 'Enter the reason for rejecting');
  let out: Row | undefined;
  transaction((tx) => {
    const db = getDb(); const r = otOf(db, id);
    need(OT_PENDING.includes(String(r.status)), `Only a pending request can be rejected (this one is ${String(r.status).toLowerCase()})`);
    const a = db.admissions.find((x) => x.id === r.admissionId); need(a, 'This admission no longer exists');
    out = tx.update('otRequests', id, { status: 'Rejected', rejectedAt: nowIso(), rejectedBy: byName(user), rejectReason: reason.trim(), billable: false, chargeAmount: 0, history: step(r, 'Rejected', user, reason.trim()) });
    log(tx, a!, 'OT rejected', `${r.otNo}: ${r.procedure} request rejected`, user, reason.trim());
  });
  return out!;
}

/** OT team / nursing: pre-operative checklist and consent. Scheduled -> Pre-op Pending -> Ready for Surgery (all done, consent obtained). */
export function saveOtChecklist(id: string, checklist: Record<string, boolean>, consentStatus: string, consentNote: string, user: IpdUser): Row {
  need(otIcuCan.manageOt(user) || isNurse(user), 'Only the OT team or nursing can update the pre-operative checklist');
  let out: Row | undefined;
  transaction((tx) => {
    const db = getDb(); const r = otOf(db, id);
    need(OT_BOOKED.includes(String(r.status)), r.status && OT_PENDING.includes(String(r.status)) ? 'Reception must schedule the OT first' : `The checklist of a ${String(r.status).toLowerCase()} procedure cannot be changed`);
    const a = openAdmission(db, r.admissionId);
    need(CONSENT_STATES.includes(consentStatus), 'Choose the consent status');
    need(consentStatus !== 'Refused' || consentNote.trim().length >= 3, 'Enter a note on the consent refusal');
    const cl: Record<string, boolean> = {}; for (const it of PREOP_ITEMS) cl[it.key] = !!checklist[it.key];
    const done = PREOP_ITEMS.filter((it) => cl[it.key]).length;
    const status = done === PREOP_ITEMS.length && consentStatus === 'Obtained' ? 'Ready for Surgery' : 'Pre-op Pending';
    out = tx.update('otRequests', id, {
      checklist: cl, consentStatus, consentNote: consentNote.trim(), checklistAt: nowIso(), checklistBy: byName(user), status,
      history: status !== r.status ? step(r, status, user, `checklist ${done}/${PREOP_ITEMS.length}, consent ${consentStatus}`) : r.history,
    });
    log(tx, a, status === 'Ready for Surgery' && r.status !== status ? 'OT ready for surgery' : 'OT checklist', `${r.otNo}: pre-op checklist ${done}/${PREOP_ITEMS.length}, consent ${consentStatus}`, user, consentNote.trim());
  });
  return out!;
}
export const checklistDone = (r: Row) => PREOP_ITEMS.every((it) => r.checklist?.[it.key]);

export function startOt(id: string, user: IpdUser): Row {
  need(otIcuCan.manageOt(user), 'Only the OT team can start a surgery');
  let out: Row | undefined;
  transaction((tx) => {
    const db = getDb(); const r = otOf(db, id); need(OT_BOOKED.includes(String(r.status)), 'Only a scheduled surgery can be started');
    const a = openAdmission(db, r.admissionId);
    need(r.consentStatus === 'Obtained', 'Consent must be Obtained before the surgery starts');
    need(checklistDone(r), 'Complete every item of the pre-operative checklist first');
    const busy = db.otRequests.find((x) => x.id !== id && x.status === 'In Progress' && x.otRoom === r.otRoom);
    need(!busy, `${r.otRoom} is in use by ${busy?.otNo}. Complete it first.`);
    out = tx.update('otRequests', id, { status: 'In Progress', startedAt: nowIso(), history: step(r, 'In Progress', user) });
    log(tx, a, 'OT started', `${r.otNo}: ${r.procedure} started in ${r.otRoom}`, user);
  });
  return out!;
}

export interface OtCompleteIn { procedureDone: string; anaesthesiaType: string; findings: string; complications: string; postOpNotes: string; endDate: string; endTime: string; billable: boolean; serviceId: string; chargeAmount: string }
/** Saved in a bill (not cancelled) already? Then its charge can no longer be changed here. */
export const otBilled = (id: string) => { try { return getFin().bills.some((b: any) => b.status !== 'Cancelled' && (b.lines || []).some((l: any) => l.ref === `ot:${id}`)); } catch { return false; } };

/** OT team / admin: correct the notes and the charge of a completed surgery (all optional). The charge is locked once it is in a saved bill. */
export function editCompletedOt(id: string, i: Omit<OtCompleteIn, 'endDate' | 'endTime'>, user: IpdUser): Row {
  need(otIcuCan.manageOt(user), 'Only the OT team can edit a completed surgery');
  let out: Row | undefined;
  transaction((tx) => {
    const db = getDb(); const r = otOf(db, id); need(r.status === 'Completed', 'Only a completed surgery can be edited here');
    const a = db.admissions.find((x) => x.id === r.admissionId);
    const amt = Number(i.chargeAmount);
    need(String(i.chargeAmount ?? '').trim() === '' || (Number.isFinite(amt) && amt >= 0), 'The charge must be a number');
    const billable = !!i.billable && amt > 0;
    const billed = otBilled(id);
    if (billed) need(billable === !!r.billable && (!billable || amt === Number(r.chargeAmount)), 'This OT charge is already in a saved IPD bill, so the charge cannot be changed here. Change it in IPD Billing.');
    need(!i.serviceId || db.services.some((s) => s.id === i.serviceId), 'The selected service is not in the service master');
    out = tx.update('otRequests', id, {
      procedureDone: i.procedureDone.trim() || String(r.procedure || ''), anaesthesiaType: String(i.anaesthesiaType || '').trim(),
      findings: String(i.findings || '').trim(), complications: String(i.complications || '').trim(), postOpNotes: String(i.postOpNotes || '').trim(),
      billable, serviceId: billable ? i.serviceId : '', chargeAmount: billable ? amt : 0, editedAt: new Date().toISOString(), editedBy: byName(user), history: step(r, 'Completed', user, 'Completion details edited'),
    });
    if (a) log(tx, a, 'OT edited', `${r.otNo}: completion details edited${billable ? `; charge Rs. ${amt}` : '; not billable'}`, user);
  });
  return out!;
}

export function completeOt(id: string, i: OtCompleteIn, user: IpdUser): Row {
  need(otIcuCan.manageOt(user), 'Only the OT team can complete a surgery');
  let out: Row | undefined;
  transaction((tx) => {
    const db = getDb(); const r = otOf(db, id); need(r.status === 'In Progress', 'Only a surgery in progress can be completed');
    const a = db.admissions.find((x) => x.id === r.admissionId); need(a, 'This admission no longer exists');
    // Every completion field is optional: an empty procedure keeps the requested one; no charge = nothing goes to the bill.
    i = { ...i, procedureDone: i.procedureDone.trim() || String(r.procedure || ''), anaesthesiaType: String(i.anaesthesiaType || '').trim(), postOpNotes: String(i.postOpNotes || '') };
    // End time: recorded when Complete is clicked (no entry, no check). A time passed in is kept only if it is
    // between the start and now; anything else falls back to now.
    const given = i.endDate && i.endTime ? new Date(`${i.endDate}T${i.endTime}:00`) : null;
    const end = given && !isNaN(given.getTime()) && given.toISOString() >= String(r.startedAt) && given.getTime() <= Date.now() ? given : new Date();
    const amt = Number(i.chargeAmount);
    need(String(i.chargeAmount ?? '').trim() === '' || (Number.isFinite(amt) && amt >= 0), 'The charge must be a number');
    if (!(amt > 0)) i = { ...i, billable: false }; // no charge entered: completed without a bill line (can be added in IPD Billing)
    need(!i.serviceId || db.services.some((s) => s.id === i.serviceId), 'The selected service is not in the service master');
    out = tx.update('otRequests', id, {
      status: 'Completed', endedAt: end.toISOString(), completedBy: byName(user), procedureDone: i.procedureDone.trim(), anaesthesiaType: i.anaesthesiaType,
      findings: i.findings.trim(), complications: i.complications.trim(), postOpNotes: i.postOpNotes.trim(),
      billable: !!i.billable, serviceId: i.billable ? i.serviceId : '', chargeAmount: i.billable ? amt : 0, history: step(r, 'Completed', user),
    });
    log(tx, a!, 'OT completed', `${r.otNo}: ${i.procedureDone.trim()} completed${i.anaesthesiaType ? ` (${i.anaesthesiaType} anaesthesia)` : ''}${i.billable ? `; charge Rs. ${amt} to the IPD bill` : '; not billable'}`, user);
  });
  return out!;
}

/** Reception: cancel a pending request or a booking that has not started (reason required). Never billed. */
export function cancelOt(id: string, reason: string, user: IpdUser): Row {
  need(otIcuCan.schedule(user), 'Only Reception can cancel an OT booking');
  need(reason.trim().length >= 3, 'Enter the reason for cancelling');
  let out: Row | undefined;
  transaction((tx) => {
    const db = getDb(); const r = otOf(db, id); const s = String(r.status);
    need(OT_PENDING.includes(s) || OT_BOOKED.includes(s), `A ${s.toLowerCase()} procedure cannot be cancelled`);
    const a = db.admissions.find((x) => x.id === r.admissionId); need(a, 'This admission no longer exists');
    out = tx.update('otRequests', id, { status: 'Cancelled', cancelledAt: nowIso(), cancelledBy: byName(user), cancelReason: reason.trim(), billable: false, chargeAmount: 0, history: step(r, 'Cancelled', user, reason.trim()) });
    log(tx, a!, 'OT cancelled', `${r.otNo}: ${r.procedure} cancelled${r.otRoom && OT_BOOKED.includes(s) ? ` (${r.otRoom} released)` : ''}`, user, reason.trim());
  });
  return out!;
}

export const otOfAdmission = (db: Db, admissionId: string) => db.otRequests.filter((r) => r.admissionId === admissionId).sort((a, b) => String(b.requestedAt).localeCompare(String(a.requestedAt)));
export const otOfPatient = (db: Db, patientId: string) => db.otRequests.filter((r) => r.patientId === patientId).sort((a, b) => String(b.requestedAt).localeCompare(String(a.requestedAt)));

// ================================================================ ICU
/** An ICU bed: the ward is of type ICU, or the room / bed / ward is named ICU, CCU, HDU, critical or intensive care. */
export function isIcuBed(db: Db, bedId?: string) {
  const i = bedInfo(db, bedId); if (!i) return false;
  return String(i.ward?.wardType || '') === 'ICU' || /icu|ccu|hdu|intensive|critical/i.test(`${i.category} ${i.bed.bedType || ''} ${i.ward?.name || ''}`);
}
export const inIcu = (db: Db, a: Row) => a.status === 'Admitted' && isIcuBed(db, a.bedId);
export const icuPatients = (db: Db) => db.admissions.filter((a) => inIcu(db, a));
/** Free ICU / ward beds (Available or Reserved, nobody in them). */
export const freeBeds = (db: Db, icu: boolean) => allBeds(db).filter((i) => ['Available', 'Reserved'].includes(String(i.bed.status)) && !occupantOf(db, i.bed.id) && isIcuBed(db, i.bed.id) === icu);
/** ICU stays of an admission, built from the same bed-by-bed history the bill uses. */
export const icuStays = (db: Db, a: Row) => bedStays(db, a).filter((s) => isIcuBed(db, s.bedId));
/** When the current ICU stay began (last move into an ICU bed, or the admission itself). */
export const icuSince = (db: Db, a: Row) => icuStays(db, a).pop()?.from || '';
/** The ICU type of the current stay: from the transfer request that moved the patient in, else the ward name. */
export const icuTypeOf = (db: Db, a: Row) => db.icuRequests.filter((r) => r.admissionId === a.id && r.direction === 'To ICU' && r.status === 'Transferred').sort((x, y) => String(y.doneAt).localeCompare(String(x.doneAt)))[0]?.icuType
  || (/ccu|cardiac/i.test(String(a.wardName)) ? 'CCU' : 'ICU');

export interface IcuRecommendIn { admissionId: string; direction: 'To ICU' | 'To Ward'; icuType: string; reason: string; priority: string; doctorId: string }
export function recommendIcu(i: IcuRecommendIn, user: IpdUser): Row {
  need(otIcuCan.request(user), 'Only a doctor can recommend an ICU transfer');
  let out: Row | undefined;
  transaction((tx) => {
    const db = getDb(); const a = openAdmission(db, i.admissionId);
    need(doctorOk(db, i.doctorId), 'Choose the doctor');
    if (i.direction === 'To ICU') { need(!inIcu(db, a), `${admissionNoOf(a)} is already in an ICU bed (${a.bedNumber})`); need(ICU_TYPES.includes(i.icuType), 'Choose the ICU type'); }
    else need(inIcu(db, a), `${admissionNoOf(a)} is not in an ICU bed`);
    need(['Routine', 'Urgent', 'Emergency'].includes(i.priority), 'Choose the priority');
    need(i.reason.trim().length >= 3, 'Enter the reason for the transfer');
    const open = db.icuRequests.find((r) => r.admissionId === a.id && r.status === 'Recommended');
    need(!open, `A transfer recommendation is already open (${open?.direction}, ${open?.reqNo}). Complete or cancel it first.`);
    out = tx.create('icuRequests', {
      reqNo: nextNo(db.icuRequests, 'reqNo', 'ICT'), admissionId: a.id, admissionNo: admissionNoOf(a), patientId: a.patientId, direction: i.direction,
      icuType: i.direction === 'To ICU' ? i.icuType : icuTypeOf(db, a), reason: i.reason.trim(), priority: i.priority, doctorId: i.doctorId,
      fromBedId: a.bedId, fromText: bedText(db, a.bedId), status: 'Recommended', requestedAt: nowIso(), requestedBy: byName(user),
    });
    log(tx, a, i.direction === 'To ICU' ? 'ICU transfer recommended' : 'Ward transfer recommended',
      `${out.reqNo}: ${i.direction === 'To ICU' ? `to ${i.icuType}` : 'from ICU to a ward'} (${i.priority}) by ${staffName(db, i.doctorId)}`, user, i.reason.trim());
  });
  return out!;
}

/** Moves the patient with the existing Bed Transfer, then closes the recommendation. Same admission, history kept. */
export function executeIcuTransfer(reqId: string, toBedId: string, date: string, time: string, user: IpdUser): Row {
  need(otIcuCan.transfer(user), 'Your login cannot allocate beds. The ICU bed is allocated by Reception.');
  const db = getDb(); const r = db.icuRequests.find((x) => x.id === reqId); need(r, 'This transfer recommendation no longer exists');
  need(r!.status === 'Recommended', `This recommendation is already ${String(r!.status).toLowerCase()}`);
  const a = openAdmission(db, r!.admissionId);
  need(toBedId, 'Choose the bed');
  if (r!.direction === 'To ICU') need(isIcuBed(db, toBedId), 'Choose an ICU bed'); else need(!isIcuBed(db, toBedId), 'Choose a ward (non-ICU) bed');
  const billing = String(a.billingCategory || billingCategories(db)[0] || 'General');
  const t = bedTransfer({ admissionId: a.id, toBedId, transferDate: date, transferTime: time, billingCategory: billing,
    reason: `${r!.direction === 'To ICU' ? `Transfer to ${r!.icuType}` : 'Transfer from ICU to ward'} (${r!.reqNo}): ${r!.reason}` }, user);
  let out: Row | undefined;
  transaction((tx) => {
    const cur = getDb(); const a2 = cur.admissions.find((x) => x.id === a.id)!;
    out = tx.update('icuRequests', reqId, { status: 'Transferred', transferId: t.id, toBedId, toText: bedText(cur, toBedId), doneAt: t.at || nowIso(), doneBy: byName(user) });
    log(tx, a2, r!.direction === 'To ICU' ? 'ICU admission' : 'ICU discharge to ward', `${r!.reqNo}: ${t.fromText} -> ${t.toText}`, user);
  });
  return out!;
}

/** One form: the doctor's recommendation and the bed allocation together (existing Bed Transfer, same admission).
 *  The bed is checked first; if the move still fails, the recommendation is cancelled so nothing is left half done. */
export function moveIcuNow(i: IcuRecommendIn, toBedId: string, date: string, time: string, user: IpdUser): Row {
  need(otIcuCan.transfer(user), 'Your login cannot allocate beds. The ICU bed is allocated by Reception.');
  const db = getDb(); const toIcu = i.direction === 'To ICU';
  need(toBedId, toIcu ? 'Choose the ICU bed' : 'Choose the ward bed');
  need(freeBeds(db, toIcu).some((x) => x.bed.id === toBedId), 'This bed is no longer free. Choose another bed.');
  need(date && time, 'Enter the transfer date and time');
  const r = recommendIcu(i, user);
  try { return executeIcuTransfer(r.id, toBedId, date, time, user); }
  catch (e) { try { cancelIcuRequest(r.id, `Bed allocation failed: ${(e as Error)?.message || 'error'}`, user); } catch { /* keep the original error */ } throw e; }
}

export function cancelIcuRequest(reqId: string, reason: string, user: IpdUser): Row {
  need(otIcuCan.request(user) || otIcuCan.transfer(user) || otIcuCan.manageOt(user), 'Your login cannot cancel transfer recommendations');
  need(reason.trim().length >= 3, 'Enter the reason for cancelling');
  let out: Row | undefined;
  transaction((tx) => {
    const db = getDb(); const r = db.icuRequests.find((x) => x.id === reqId); need(r, 'This recommendation no longer exists');
    need(r!.status === 'Recommended', `This recommendation is already ${String(r!.status).toLowerCase()}`);
    const a = db.admissions.find((x) => x.id === r!.admissionId)!;
    out = tx.update('icuRequests', reqId, { status: 'Cancelled', cancelReason: reason.trim(), doneAt: nowIso(), doneBy: byName(user) });
    log(tx, a, 'ICU transfer cancelled', `${r!.reqNo}: ${r!.direction} recommendation cancelled`, user, reason.trim());
  });
  return out!;
}

// ---------------------------------------------------------------- ICU chart: vitals, observations, nursing care, doctor rounds
export interface IcuVitals { hr: string; sbp: string; dbp: string; rr: string; spo2: string; temp: string; gcs: string; support: string }
export const emptyVitals = (): IcuVitals => ({ hr: '', sbp: '', dbp: '', rr: '', spo2: '', temp: '', gcs: '', support: '' });
const RANGES: [keyof IcuVitals, string, number, number][] = [['hr', 'Heart rate', 20, 250], ['sbp', 'Systolic BP', 40, 260], ['dbp', 'Diastolic BP', 20, 180], ['rr', 'Respiratory rate', 4, 70], ['spo2', 'SpO2', 40, 100], ['temp', 'Temperature (°C)', 30, 45], ['gcs', 'GCS', 3, 15]];
export interface IcuNoteIn { admissionId: string; kind: string; at: string; vitals?: IcuVitals; text: string; treatment?: string; doctorId?: string }
export function addIcuNote(i: IcuNoteIn, user: IpdUser): Row {
  const doctorKind = i.kind === 'Doctor round';
  need((ICU_NOTE_KINDS as readonly string[]).includes(i.kind), 'Choose what you are recording');
  need(doctorKind ? otIcuCan.doctorIcu(user) : otIcuCan.nurseIcu(user), doctorKind ? 'Only a doctor can record an ICU round' : 'Only nursing / ICU staff can record vitals and nursing care');
  let out: Row | undefined;
  transaction((tx) => {
    const db = getDb(); const a = openAdmission(db, i.admissionId);
    need(inIcu(db, a), `${admissionNoOf(a)} is not in an ICU bed`);
    const at = i.at ? new Date(i.at) : new Date(); need(!isNaN(at.getTime()), 'Enter a valid date and time');
    need(at.getTime() <= Date.now() + 60000, 'The time cannot be in the future');
    need(at.toISOString() >= String(icuSince(db, a) || a.admittedAt), 'The time cannot be before the patient came to the ICU');
    let vitals: Record<string, string> | undefined;
    if (i.kind === 'Vitals') {
      const v = i.vitals || emptyVitals();
      need(RANGES.some(([k]) => !blank(v[k])), 'Enter at least one vital sign');
      for (const [k, label, lo, hi] of RANGES) if (!blank(v[k])) { const n = Number(v[k]); need(Number.isFinite(n) && n >= lo && n <= hi, `${label}: ${lo} to ${hi}`); }
      if (!blank(v.sbp) && !blank(v.dbp)) need(Number(v.sbp) > Number(v.dbp), 'Systolic BP must be above diastolic BP');
      vitals = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, String(x ?? '').trim()]));
    } else need(i.text.trim().length >= 3, doctorKind ? 'Enter the round notes / assessment' : 'Enter the note');
    if (doctorKind) need(doctorOk(db, String(i.doctorId || '')), 'Choose the doctor');
    out = tx.create('icuNotes', {
      admissionId: a.id, admissionNo: admissionNoOf(a), patientId: a.patientId, bedId: a.bedId, kind: i.kind, at: at.toISOString(), vitals: vitals || null,
      text: i.text.trim(), treatment: String(i.treatment || '').trim(), doctorId: doctorKind ? i.doctorId : '', by: byName(user), role: String(user?.role || ''),
    });
    log(tx, a, `ICU ${i.kind.toLowerCase()}`, doctorKind ? `Round by ${staffName(db, String(i.doctorId))}` : i.kind === 'Vitals' ? vitalsText(vitals!) : i.text.trim().slice(0, 120), user);
  });
  return out!;
}
export const vitalsText = (v?: Record<string, string> | null) => !v ? '' : [v.hr && `HR ${v.hr}`, (v.sbp || v.dbp) && `BP ${v.sbp || '-'}/${v.dbp || '-'}`, v.rr && `RR ${v.rr}`, v.spo2 && `SpO2 ${v.spo2}%`, v.temp && `T ${v.temp}°C`, v.gcs && `GCS ${v.gcs}`, v.support && v.support].filter(Boolean).join(' · ');
export const icuNotesOf = (db: Db, admissionId: string) => db.icuNotes.filter((n) => n.admissionId === admissionId).sort((a, b) => String(b.at).localeCompare(String(a.at)));

// ---------------------------------------------------------------- ICU service charges (ventilator, monitoring, procedures ...) -> same IPD bill
export function addIcuCharge(i: { admissionId: string; serviceId: string; name: string; qty: string; rate: string; date: string; notes: string }, user: IpdUser): Row {
  need(otIcuCan.chargeIcu(user), 'Your login cannot add ICU charges');
  let out: Row | undefined;
  transaction((tx) => {
    const db = getDb(); const a = openAdmission(db, i.admissionId);
    need(inIcu(db, a) || icuStays(db, a).length > 0, `${admissionNoOf(a)} has no ICU stay`);
    const svc = i.serviceId ? db.services.find((s) => s.id === i.serviceId) : undefined;
    need(!i.serviceId || svc, 'The selected service is not in the service master');
    const name = String(svc?.name || i.name).trim(); need(name.length >= 3, 'Choose the service or enter the charge name');
    const qty = Number(i.qty); need(Number.isInteger(qty) && qty >= 1 && qty <= 365, 'Quantity: whole number 1 to 365');
    const rate = Number(i.rate); need(Number.isFinite(rate) && rate > 0, 'Enter the rate');
    need(/^\d{4}-\d{2}-\d{2}$/.test(i.date) && i.date >= String(a.admittedAt).slice(0, 10) && i.date <= new Date().toISOString().slice(0, 10), 'The date must be within this admission and not in the future');
    const dup = db.icuCharges.find((c) => c.admissionId === a.id && c.status !== 'Removed' && c.date === i.date && String(c.name).toLowerCase() === name.toLowerCase());
    need(!dup, `${name} is already charged for ${i.date}. Change its quantity instead of adding it twice.`);
    out = tx.create('icuCharges', { admissionId: a.id, admissionNo: admissionNoOf(a), patientId: a.patientId, serviceId: svc?.id || '', name, category: String(svc?.category || 'Procedure'), qty, rate, amount: qty * rate, date: i.date, notes: i.notes.trim(), status: 'Active', by: byName(user) });
    log(tx, a, 'ICU charge', `${name} x${qty} @ Rs. ${rate} (${i.date}) added to the IPD bill`, user);
  });
  return out!;
}
export function removeIcuCharge(id: string, reason: string, user: IpdUser): Row {
  need(otIcuCan.chargeIcu(user), 'Your login cannot change ICU charges');
  need(reason.trim().length >= 3, 'Enter the reason for removing the charge');
  need(!isBilled(`icu:${id}`), 'This charge is already on an IPD bill. Correct it in IPD Billing.');
  let out: Row | undefined;
  transaction((tx) => {
    const db = getDb(); const c = db.icuCharges.find((x) => x.id === id); need(c && c.status !== 'Removed', 'This charge no longer exists');
    const a = db.admissions.find((x) => x.id === c!.admissionId)!;
    out = tx.update('icuCharges', id, { status: 'Removed', removedBy: byName(user), removeReason: reason.trim(), removedAt: nowIso() });
    log(tx, a, 'ICU charge removed', `${c!.name} x${c!.qty} (${c!.date}) removed`, user, reason.trim());
  });
  return out!;
}
export const icuChargesOf = (db: Db, admissionId: string) => db.icuCharges.filter((c) => c.admissionId === admissionId && c.status !== 'Removed').sort((a, b) => String(b.date).localeCompare(String(a.date)));

// ---------------------------------------------------------------- history for Patient Details
const OT_ICU_EVENT = /^(OT |ICU |Ward transfer|Bed transfer)/;
/** OT, ICU and bed-move activity of an admission, newest first (from the IPD activity log). */
export const otIcuActivity = (db: Db, admissionId: string) => db.ipdEvents.filter((e) => e.admissionId === admissionId && OT_ICU_EVENT.test(String(e.type))).sort((a, b) => String(b.at).localeCompare(String(a.at)));
export const patientLabelOf = (db: Db, a: Row) => { const p = patientOf(db, a.patientId); return `${fullName(p) || '-'}${p?.uhid ? ` · ${p.uhid}` : ''}`; };
