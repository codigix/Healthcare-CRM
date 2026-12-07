// Radiology Modalities: the department screens for X-Ray, Ultrasound, CT, MRI, Mammography, DEXA and Fluoroscopy.
// They work on the same radiology orders (diagnosticOrders) as the Radiology Workflow desk and only add steps before the scan:
//   New Order -> Schedule (room + slot) -> Check-in -> Preparation checklist -> Perform Scan -> (desk) Report -> Verify -> Finalize -> Dispatch
// Scheduling uses the desk's "acknowledge" step and the scan uses the desk's "start" step (labFlow.applyStep), so both screens always agree.
// The desk itself is not changed: a scan recorded there without check-in or preparation is still accepted.
import { create, update, remove, getDb, transaction, DbError, type Db, type Row } from './db';
import { applyStep, modalityOf, stageOf, IONISING } from './labFlow';
import { ageOf } from './receptionActions';
import { roomBlockReason } from './equipmentStatus';

export const MODALITY_PAGES: Record<string, { modality: string; title: string; short: string }> = {
  xray: { modality: 'X-Ray', title: 'X-Ray', short: 'XR' },
  ultrasound: { modality: 'Ultrasound', title: 'Ultrasound', short: 'US' },
  ctscan: { modality: 'CT Scan', title: 'CT Scan', short: 'CT' },
  mri: { modality: 'MRI', title: 'MRI', short: 'MR' },
  mammography: { modality: 'Mammography', title: 'Mammography', short: 'MG' },
  dexa: { modality: 'DEXA', title: 'DEXA (Bone Densitometry)', short: 'DX' },
  fluoroscopy: { modality: 'Fluoroscopy', title: 'Fluoroscopy', short: 'RF' },
};
export const ROOM_STATUSES = ['Available', 'Under maintenance', 'Out of order'];
export const CONTRAST_USE = ['No', 'Optional', 'Required'];

const nowIso = () => new Date().toISOString();
const blank = (v: unknown) => String(v ?? '').trim() === '';
const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const timeOf = (iso: string) => hhmm(new Date(iso));
const orderOf = (id: string) => { const o = getDb().diagnosticOrders.find((x) => x.id === id); if (!o) throw new DbError('This request no longer exists'); return o; };
const isoOfLocal = (v: string) => { const d = new Date(v); if (!v || Number.isNaN(d.getTime())) throw new DbError('Enter a valid date and time'); return d.toISOString(); };

/** The radiology orders of one modality (read from the study name, or from the modality recorded at the scan). */
export const ordersOf = (db: Db, modality: string) => db.diagnosticOrders.filter((o) => o.category === 'Radiology' && (o.modality || modalityOf(String(o.testName))) === modality);

// ---------------------------------------------------------------- the status on the modality screen
export type ModStatus = 'New Order' | 'To Schedule' | 'Scheduled' | 'No Show' | 'Arrived' | 'Ready for Scan' | 'Scan Done' | 'Report Entered' | 'Verified' | 'Final Report' | 'Dispatched' | 'Cancelled';
export const MOD_FLOW: ModStatus[] = ['New Order', 'To Schedule', 'Scheduled', 'Arrived', 'Ready for Scan', 'Scan Done', 'Report Entered', 'Verified', 'Final Report', 'Dispatched'];
export function modStatus(o: Row): ModStatus {
  const s = stageOf(o);
  if (s === 'Cancelled') return 'Cancelled';
  if (s === 'New Order') return 'New Order';
  if (s === 'Acknowledged' || s === 'Sample Collected' || s === 'At Lab') {
    if (o.noShowAt) return 'No Show';
    if (!o.scheduledAt) return 'To Schedule';
    if (!o.arrivedAt) return 'Scheduled';
    return o.prepDoneAt ? 'Ready for Scan' : 'Arrived';
  }
  if (s === 'In Process') return 'Scan Done';
  if (s === 'Result Entered') return 'Report Entered';
  return s as ModStatus; // Verified, Final Report, Dispatched
}

// ---------------------------------------------------------------- rooms and machines
export interface RoomInput { modality: string; name: string; machine: string; aeTitle: string; status: string; slotMinutes: string | number; openFrom: string; openTo: string; notes: string; equipmentId?: string }
export const upcomingBookings =(db: Db, roomId: string) => db.diagnosticOrders.filter((o) => o.roomId === roomId && ['To Schedule', 'Scheduled', 'Arrived', 'Ready for Scan', 'No Show'].includes(modStatus(o)) && o.scheduledAt);
function checkRoom(x: RoomInput, id: string | null): Record<string, string | number> {
  const name = String(x.name || '').trim();
  if (!Object.values(MODALITY_PAGES).some((m) => m.modality === x.modality)) throw new DbError('Choose the modality');
  if (!name) throw new DbError('Enter the room name');
  if (blank(x.machine)) throw new DbError('Enter the machine (make and model)');
  if (!ROOM_STATUSES.includes(x.status)) throw new DbError('Choose the room status');
  const m = Number(x.slotMinutes);
  if (!Number.isInteger(m) || m < 5 || m > 240) throw new DbError('Slot length must be a whole number of minutes between 5 and 240');
  if (!/^\d{2}:\d{2}$/.test(x.openFrom) || !/^\d{2}:\d{2}$/.test(x.openTo)) throw new DbError('Enter the working hours');
  if (x.openFrom >= x.openTo) throw new DbError('The closing time must be after the opening time');
  if (getDb().radRooms.some((r) => r.id !== id && r.modality === x.modality && String(r.name).trim().toLowerCase() === name.toLowerCase())) throw new DbError(`A room named ${name} already exists for ${x.modality}`);
  const ae = String(x.aeTitle || '').trim().toUpperCase();
  if (ae && !/^[A-Z0-9_\-]{1,16}$/.test(ae)) throw new DbError('The DICOM AE title can have up to 16 letters, digits, - or _');
  const eq = x.equipmentId ? getDb().equipment.find((e) => e.id === x.equipmentId) : undefined;
  if (x.equipmentId && !eq) throw new DbError('The linked machine no longer exists in the register');
  if (eq?.retired) throw new DbError(`${eq.name} is retired; link an active machine`);
  if (eq && getDb().radRooms.some((r) => r.id !== id && r.equipmentId === eq.id)) throw new DbError(`${eq.name} is already linked to another room`);
  return { modality: x.modality, name, machine: String(x.machine).trim(), aeTitle: ae, status: x.status, slotMinutes: m, openFrom: x.openFrom, openTo: x.openTo, notes: String(x.notes || '').trim(), equipmentId: eq?.id || '' };
}
export function saveRoom(id: string | null, x: RoomInput, by: string): Row {
  const d = checkRoom(x, id);
  if (id) { const old = getDb().radRooms.find((r) => r.id === id); if (old && old.modality !== d.modality && upcomingBookings(getDb(), id).length) throw new DbError('This room has bookings; it cannot move to another modality'); }
  return id ? update('radRooms', id, { ...d, updatedBy: by }) : create('radRooms', { ...d, createdBy: by });
}
export function deleteRoom(id: string): void {
  const n = upcomingBookings(getDb(), id).length;
  if (n) throw new DbError(`This room has ${n} booking${n === 1 ? '' : 's'} not yet scanned. Reschedule them to another room first.`);
  if (getDb().diagnosticOrders.some((o) => o.roomId === id)) throw new DbError('Scans were done in this room, so it is kept for the records. Set it to "Out of order" instead.');
  remove('radRooms', id);
}

// ---------------------------------------------------------------- protocols (the exam master of the modality)
export interface ProtocolInput { modality: string; name: string; bodyPart: string; views: string; contrast: string; minutes: string | number; drl: string; drlUnit: string; prep: string; active: boolean }
export function saveProtocol(id: string | null, x: ProtocolInput, by: string): Row {
  const name = String(x.name || '').trim();
  if (!name) throw new DbError('Enter the protocol name');
  if (blank(x.views)) throw new DbError('Enter the views or sequences');
  if (!CONTRAST_USE.includes(x.contrast)) throw new DbError('Choose whether contrast is used');
  const m = Number(x.minutes); if (!Number.isInteger(m) || m < 5 || m > 240) throw new DbError('Duration must be a whole number of minutes between 5 and 240');
  const ion = IONISING.includes(x.modality);
  if (ion && !blank(x.drl) && !(Number(x.drl) > 0)) throw new DbError('The reference dose (DRL) must be a number');
  if (ion && !blank(x.drl) && blank(x.drlUnit)) throw new DbError('Enter the unit of the reference dose');
  if (getDb().radProtocols.some((p) => p.id !== id && p.modality === x.modality && String(p.name).trim().toLowerCase() === name.toLowerCase())) throw new DbError(`The protocol ${name} already exists`);
  const d = { modality: x.modality, name, bodyPart: String(x.bodyPart || '').trim(), views: String(x.views).trim(), contrast: x.contrast, minutes: m, drl: ion ? String(x.drl || '').trim() : '', drlUnit: ion ? String(x.drlUnit || '').trim() : '', prep: String(x.prep || '').trim(), active: !!x.active };
  return id ? update('radProtocols', id, { ...d, updatedBy: by }) : create('radProtocols', { ...d, createdBy: by });
}
export function deleteProtocol(id: string): void {
  const n = getDb().diagnosticOrders.filter((o) => o.protocolId === id).length;
  if (n) throw new DbError(`This protocol was used for ${n} stud${n === 1 ? 'y' : 'ies'}. Mark it inactive instead.`);
  remove('radProtocols', id);
}
/** The protocol that best fits a study name, among the active protocols of its modality. */
export function protocolFor(db: Db, o: Row): Row | undefined {
  const mod = o.modality || modalityOf(String(o.testName)); const list = db.radProtocols.filter((p) => p.modality === mod && p.active !== false);
  if (o.protocolId) { const p = db.radProtocols.find((x) => x.id === o.protocolId); if (p) return p; }
  const t = `${o.testName} ${o.bodyPart}`.toLowerCase();
  return list.map((p) => ({ p, n: String(p.bodyPart || p.name).toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2 && t.includes(w)).length })).sort((a, b) => b.n - a.n)[0]?.p;
}

// ---------------------------------------------------------------- starter rooms and protocols (added once per modality)
const R = (modality: string, name: string, machine: string, aeTitle: string, slotMinutes: number, openFrom = '08:00', openTo = '20:00') => ({ modality, name, machine, aeTitle, status: 'Available', slotMinutes, openFrom, openTo, notes: '' });
const STARTER_ROOMS = [
  R('X-Ray', 'X-Ray Room 1', 'Digital radiography (DR) 500 mA', 'XR1', 10), R('X-Ray', 'X-Ray Room 2', 'Computed radiography (CR) 300 mA', 'XR2', 10),
  R('Ultrasound', 'USG Room 1', 'Colour Doppler ultrasound', 'US1', 20), R('Ultrasound', 'USG Room 2', 'Ultrasound (portable)', 'US2', 20),
  R('CT Scan', 'CT-1', '128-slice CT scanner', 'CT1', 20, '07:00', '22:00'),
  R('MRI', 'MRI-1', '1.5 Tesla MRI', 'MR1', 45, '07:00', '22:00'),
  R('Mammography', 'Mammography Room', 'Digital mammography with tomosynthesis', 'MG1', 20, '09:00', '17:00'),
  R('DEXA', 'DEXA Room', 'Dual-energy X-ray absorptiometry scanner', 'DX1', 20, '09:00', '17:00'),
  R('Fluoroscopy', 'Fluoroscopy Suite', 'Digital fluoroscopy (C-arm / table)', 'RF1', 40, '09:00', '17:00'),
];
const PR = (modality: string, name: string, bodyPart: string, views: string, contrast: string, minutes: number, drl = '', drlUnit = '', prep = '') => ({ modality, name, bodyPart, views, contrast, minutes, drl, drlUnit, prep, active: true });
const STARTER_PROTOCOLS = [
  PR('X-Ray', 'Chest PA', 'Chest', 'PA erect', 'No', 10, '0.3', 'mGy (ESD)', 'Remove jewellery and metal above the waist.'),
  PR('X-Ray', 'Spine AP + Lateral', 'Spine', 'AP, Lateral', 'No', 15, '10', 'mGy (ESD)', 'Remove metal objects.'),
  PR('X-Ray', 'Knee AP + Lateral', 'Knee', 'AP, Lateral (weight-bearing if asked)', 'No', 10, '0.5', 'mGy (ESD)', ''),
  PR('X-Ray', 'X-ray (other region)', 'Other', 'As requested', 'No', 10, '', '', ''),
  PR('Ultrasound', 'Abdomen and pelvis', 'Abdomen pelvis', 'Liver, GB, pancreas, spleen, kidneys, bladder, uterus/prostate', 'No', 20, '', '', 'Fasting 6 hours. Drink 1 litre of water one hour before; do not pass urine.'),
  PR('Ultrasound', 'Abdomen', 'Abdomen', 'Liver, GB, CBD, pancreas, spleen, kidneys', 'No', 20, '', '', 'Fasting 6 hours.'),
  PR('Ultrasound', 'KUB', 'KUB kidney bladder', 'Kidneys, ureters, bladder, pre/post-void volume', 'No', 15, '', '', 'Full bladder.'),
  PR('Ultrasound', 'Doppler study', 'Doppler', 'Colour and spectral Doppler of the vessels asked for', 'No', 30, '', '', ''),
  PR('CT Scan', 'CT brain plain', 'Brain head', 'Axial 5 mm, bone and brain windows', 'No', 15, '60', 'mGy (CTDIvol)', ''),
  PR('CT Scan', 'CT chest (HRCT)', 'Chest', 'Axial 1 mm, lung and mediastinal windows', 'Optional', 20, '10', 'mGy (CTDIvol)', 'Fasting 4 hours if contrast.'),
  PR('CT Scan', 'CT abdomen contrast', 'Abdomen', 'Arterial + portal venous phases', 'Required', 30, '15', 'mGy (CTDIvol)', 'Fasting 4 hours; serum creatinine within 30 days; oral contrast 1 hour before.'),
  PR('MRI', 'MRI brain', 'Brain head', 'T1, T2, FLAIR, DWI, SWI', 'Optional', 45, '', '', 'Remove all metal; change into a gown.'),
  PR('MRI', 'MRI spine', 'Spine', 'Sagittal T1, T2, STIR; axial T2', 'No', 45, '', '', 'Remove all metal; change into a gown.'),
  PR('MRI', 'MRI knee', 'Knee', 'PD fat-sat in 3 planes, T1 coronal', 'No', 40, '', '', 'Remove all metal.'),
  PR('Mammography', 'Bilateral screening mammography', 'Breast', 'CC and MLO, both sides', 'No', 20, '2.5', 'mGy (MGD per view)', 'No deodorant, powder or lotion on the day. Bring earlier mammograms.'),
  PR('DEXA', 'DEXA spine and hip', 'Spine hip bone density', 'L1-L4 AP spine, left proximal femur', 'No', 20, '0.01', 'mGy', 'No calcium tablets for 24 hours. No barium or contrast study in the last 7 days.'),
  PR('Fluoroscopy', 'Barium swallow', 'Oesophagus swallow', 'Dynamic swallow, AP and oblique spot films', 'Required', 30, '25', 'Gy·cm² (DAP)', 'Nothing by mouth for 6 hours.'),
  PR('Fluoroscopy', 'Barium meal follow-through', 'Stomach small bowel meal', 'Stomach and small bowel series to the caecum', 'Required', 60, '25', 'Gy·cm² (DAP)', 'Nothing by mouth for 8 hours.'),
  PR('Fluoroscopy', 'Fluoroscopy (other)', 'Other', 'As requested', 'Optional', 40, '', '', ''),
];
/** Adds the starter rooms and protocols of a modality the first time its screen is opened (nothing is added once the modality has any). */
export function ensureModalitySetup(modality: string, by: string): void {
  const db = getDb();
  const rooms = db.radRooms.some((r) => r.modality === modality) ? [] : STARTER_ROOMS.filter((r) => r.modality === modality);
  const prots = db.radProtocols.some((r) => r.modality === modality) ? [] : STARTER_PROTOCOLS.filter((r) => r.modality === modality);
  if (!rooms.length && !prots.length) return;
  transaction((tx) => { rooms.forEach((r) => tx.create('radRooms', { ...r, createdBy: by })); prots.forEach((p) => tx.create('radProtocols', { ...p, createdBy: by })); });
}

// ---------------------------------------------------------------- scheduling
const slotOf = (db: Db, o: Row) => Number(o.slotMinutes || db.radRooms.find((r) => r.id === o.roomId)?.slotMinutes || 15);
/** The bookings of a room on a date (yyyy-mm-dd, local), not cancelled, in time order. */
export const roomDay = (db: Db, roomId: string, day: string) => db.diagnosticOrders
  .filter((o) => o.roomId === roomId && o.scheduledAt && !['Cancelled', 'No Show'].includes(modStatus(o)) && localDay(String(o.scheduledAt)) === day)
  .sort((a, b) => String(a.scheduledAt).localeCompare(String(b.scheduledAt)));
export const localDay = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
/** The first free slot of a room on a day, at or after "from" (local yyyy-mm-ddThh:mm), or '' if the day is full. */
export function nextFreeSlot(db: Db, roomId: string, minutes: number, from: string, skipId = ''): string {
  const room = db.radRooms.find((r) => r.id === roomId); if (!room) return '';
  const day = from.slice(0, 10); const step = Number(room.slotMinutes) || 15;
  const open = new Date(`${day}T${room.openFrom}`); const close = new Date(`${day}T${room.openTo}`);
  let t = new Date(Math.max(open.getTime(), new Date(from).getTime(), Date.now()));
  const off = (t.getTime() - open.getTime()) % (step * 60000); if (off) t = new Date(t.getTime() + step * 60000 - off); // on the room's slot grid
  const busy = roomDay(db, roomId, day).filter((o) => o.id !== skipId && !['Scan Done', 'Report Entered', 'Verified', 'Final Report', 'Dispatched'].includes(modStatus(o)));
  for (; t.getTime() + minutes * 60000 <= close.getTime(); t = new Date(t.getTime() + step * 60000)) {
    const a = t.getTime(), b = a + minutes * 60000;
    if (!busy.some((o) => { const s = Date.parse(String(o.scheduledAt)); return a < s + slotOf(db, o) * 60000 && s < b; })) {
      return `${day}T${hhmm(t)}`;
    }
  }
  return '';
}
export interface ScheduleInput { roomId: string; at: string; protocolId: string; by: string; remarks: string; reason?: string }
/** Books (or moves) the scan of one study: a room of its modality, a time inside the room's hours that does not overlap another booking.
 *  A new order is acknowledged at the same time, with the same step the desk uses. */
export function scheduleStudy(id: string, x: ScheduleInput): Row {
  const o = orderOf(id); const st = modStatus(o); const db = getDb();
  if (!['New Order', 'To Schedule', 'Scheduled', 'No Show'].includes(st)) throw new DbError(st === 'Arrived' || st === 'Ready for Scan' ? 'The patient has already arrived; do the scan or cancel the check-in first' : `This study is already at "${st}"`);
  if (blank(x.by)) throw new DbError('Your login has no name; sign in again');
  const mod = o.modality || modalityOf(String(o.testName));
  const room = db.radRooms.find((r) => r.id === x.roomId);
  if (!room) throw new DbError('Choose the room');
  if (room.modality !== mod) throw new DbError(`${room.name} is not a ${mod} room`);
  if (room.status !== 'Available') throw new DbError(`${room.name} is ${String(room.status).toLowerCase()}; choose another room`);
  const blocked = roomBlockReason(db, room); if (blocked) throw new DbError(`${blocked}. Choose another room.`);
  const prot = x.protocolId ? db.radProtocols.find((p) => p.id === x.protocolId) : undefined;
  if (x.protocolId && !prot) throw new DbError('This protocol no longer exists');
  const at = isoOfLocal(x.at);
  if (Date.parse(at) < Date.now() - 5 * 60000) throw new DbError('The scan time cannot be in the past');
  const minutes = Number(prot?.minutes || room.slotMinutes || 15);
  const s = new Date(at); const e = new Date(s.getTime() + minutes * 60000);
  if (hhmm(s) < room.openFrom || hhmm(e) > room.openTo || localDay(at) !== localDay(e.toISOString())) throw new DbError(`${room.name} works ${room.openFrom} to ${room.openTo}; a ${minutes}-minute scan does not fit at ${hhmm(s)}`);
  const clash = roomDay(db, room.id, localDay(at)).find((b) => b.id !== id && !['Scan Done', 'Report Entered', 'Verified', 'Final Report', 'Dispatched'].includes(modStatus(b))
    && s.getTime() < Date.parse(String(b.scheduledAt)) + slotOf(db, b) * 60000 && Date.parse(String(b.scheduledAt)) < e.getTime());
  if (clash) throw new DbError(`${room.name} is booked from ${timeOf(String(clash.scheduledAt))} for ${clash.requestNo} (${clash.testName}). Choose another time.`);
  const moving = !!o.scheduledAt;
  if (moving && blank(x.reason)) throw new DbError('Enter the reason for rescheduling');
  const log = [...((o.scheduleLog as Row[]) || []), { action: o.noShowAt ? 'Rebooked after no-show' : moving ? 'Rescheduled' : 'Booked', at: nowIso(), by: x.by.trim(), slot: at, room: room.name, reason: String(x.reason || x.remarks || '').trim() }];
  let out: Row = o;
  transaction(() => {
    if (st === 'New Order') applyStep('ack', [id], { by: x.by, at: '', remarks: x.remarks, scheduledAt: x.at });
    out = update('diagnosticOrders', id, { scheduledAt: at, roomId: room.id, roomName: room.name, protocolId: prot?.id || '', protocolName: prot?.name || '', slotMinutes: minutes, scheduledBy: x.by.trim(), scheduleLog: log, noShowAt: '', noShowBy: '' });
  });
  return out;
}
export function checkInPatient(id: string, by: string): Row {
  const o = orderOf(id); const st = modStatus(o);
  if (st !== 'Scheduled') throw new DbError(st === 'To Schedule' || st === 'New Order' ? 'Schedule the scan first' : st === 'No Show' ? 'The patient was marked as no-show; book a new slot first' : 'The patient has already arrived');
  return update('diagnosticOrders', id, { arrivedAt: nowIso(), arrivedBy: by });
}
/** Undo a check-in (patient left before the scan): the booking stays. */
export function cancelCheckIn(id: string, by: string): Row {
  const o = orderOf(id); const st = modStatus(o);
  if (st !== 'Arrived' && st !== 'Ready for Scan') throw new DbError('The patient is not checked in');
  return update('diagnosticOrders', id, { arrivedAt: '', arrivedBy: '', prepDoneAt: '', prepBy: '', scheduleLog: [...((o.scheduleLog as Row[]) || []), { action: 'Check-in cancelled', at: nowIso(), by, slot: o.scheduledAt, room: o.roomName, reason: '' }] });
}
export function markNoShow(id: string, by: string, remarks: string): Row {
  const o = orderOf(id);
  if (modStatus(o) !== 'Scheduled') throw new DbError('Only a booked patient who has not arrived can be marked as no-show');
  if (Date.parse(String(o.scheduledAt)) > Date.now()) throw new DbError('The booked time has not come yet');
  return update('diagnosticOrders', id, { noShowAt: nowIso(), noShowBy: by, scheduleLog: [...((o.scheduleLog as Row[]) || []), { action: 'No-show', at: nowIso(), by, slot: o.scheduledAt, room: o.roomName, reason: String(remarks || '').trim() }] });
}

// ---------------------------------------------------------------- preparation checklist (before the scan)
export interface PrepItem { k: string; label: string; when?: 'contrast' | 'childbearing' | 'implants' }
const ID: PrepItem = { k: 'id', label: 'Patient identity checked with two identifiers (name + UHID / date of birth)' };
const REQ: PrepItem = { k: 'request', label: 'Request, region and side match the order' };
export const PREP: Record<string, PrepItem[]> = {
  'X-Ray': [ID, REQ, { k: 'metal', label: 'Jewellery and metal removed from the area' }, { k: 'preg', label: 'Pregnancy status confirmed (LMP asked)', when: 'childbearing' }, { k: 'shield', label: 'Lead shielding / collimation planned' }],
  Ultrasound: [ID, REQ, { k: 'fast', label: 'Fasting / full bladder as the protocol asks' }, { k: 'chaperone', label: 'Chaperone present for intimate examinations' }],
  'CT Scan': [ID, REQ, { k: 'metal', label: 'Metal removed / gown' }, { k: 'preg', label: 'Pregnancy status confirmed', when: 'childbearing' },
    { k: 'allergy', label: 'Contrast allergy screened', when: 'contrast' }, { k: 'renal', label: 'Serum creatinine / eGFR checked', when: 'contrast' }, { k: 'consent', label: 'Contrast consent signed', when: 'contrast' }, { k: 'cannula', label: 'IV cannula in place', when: 'contrast' }, { k: 'npo', label: 'Fasting 4 hours', when: 'contrast' }],
  MRI: [ID, REQ, { k: 'screen', label: 'MRI safety questionnaire completed (pacemaker, implants, metal fragments)' }, { k: 'metal', label: 'All metal removed, changed into an MRI gown' }, { k: 'device', label: 'Implant/device confirmed MR-conditional by the radiologist', when: 'implants' },
    { k: 'claustro', label: 'Claustrophobia asked; sedation plan if needed' }, { k: 'ears', label: 'Ear protection given' }, { k: 'renal', label: 'Serum creatinine / eGFR checked', when: 'contrast' }, { k: 'consent', label: 'Gadolinium consent signed', when: 'contrast' }],
  Mammography: [ID, REQ, { k: 'deo', label: 'No deodorant, powder or lotion on breasts/axillae' }, { k: 'preg', label: 'Pregnancy / breastfeeding asked', when: 'childbearing' }, { k: 'prior', label: 'Previous mammograms asked for comparison' }, { k: 'implant', label: 'Breast implants asked (implant-displaced views if present)' }],
  DEXA: [ID, REQ, { k: 'calcium', label: 'No calcium supplements in the last 24 hours' }, { k: 'barium', label: 'No barium / contrast / nuclear study in the last 7 days' }, { k: 'metal', label: 'Metal removed from spine and hip area' }, { k: 'preg', label: 'Pregnancy status confirmed', when: 'childbearing' }],
  Fluoroscopy: [ID, REQ, { k: 'npo', label: 'Nothing by mouth as the protocol asks' }, { k: 'preg', label: 'Pregnancy status confirmed', when: 'childbearing' }, { k: 'allergy', label: 'Contrast / barium allergy screened' }, { k: 'consent', label: 'Procedure consent signed' }],
};
const childbearing = (db: Db, o: Row) => { const p = db.patients.find((x) => x.id === o.patientId); const a = parseInt(ageOf(p?.dob)) || 0; return String(p?.gender || '').toLowerCase().startsWith('f') && a >= 12 && a <= 55; };
const hasImplants = (o: Row) => !blank(o.implants) && !/^(none|no|nil|na|n\/a)$/i.test(String(o.implants).trim());
export const contrastPlanned = (db: Db, o: Row) => /yes/i.test(String(o.contrast || '')) || db.radProtocols.find((p) => p.id === o.protocolId)?.contrast === 'Required';
/** The checklist items that apply to this patient and study. */
export function prepItemsFor(db: Db, o: Row): PrepItem[] {
  const mod = o.modality || modalityOf(String(o.testName));
  return (PREP[mod] || [ID, REQ]).filter((i) => !i.when || (i.when === 'contrast' && contrastPlanned(db, o)) || (i.when === 'childbearing' && childbearing(db, o)) || (i.when === 'implants' && hasImplants(o)));
}
export interface PrepInput { checks: Record<string, boolean>; egfr?: string; creatinine?: string; weight?: string; height?: string; lmp?: string; notes: string }
export function savePreparation(id: string, x: PrepInput, by: string): Row {
  const o = orderOf(id); const st = modStatus(o); const db = getDb(); const mod = o.modality || modalityOf(String(o.testName));
  if (st !== 'Arrived' && st !== 'Ready for Scan') throw new DbError(st === 'Scheduled' ? 'Check the patient in first' : 'The scan is already done');
  const missing = prepItemsFor(db, o).filter((i) => !x.checks[i.k]);
  if (missing.length) throw new DbError(`Complete the checklist: ${missing.map((i) => i.label.split(/[(,;]/)[0].trim()).join('; ')}`);
  const num = (v: unknown) => Number(String(v ?? '').replace(',', '.'));
  if (contrastPlanned(db, o) && ['CT Scan', 'MRI'].includes(mod)) {
    if (blank(x.egfr) || !(num(x.egfr) > 0)) throw new DbError('Enter the eGFR (mL/min/1.73m²) before a contrast study');
    if (num(x.egfr) < 30) throw new DbError(`eGFR ${x.egfr} is below 30: contrast is not safe. Ask the radiologist to change the protocol to a plain study or cancel.`);
  }
  if (mod === 'DEXA') {
    if (!(num(x.weight) > 0 && num(x.weight) < 300)) throw new DbError('Enter the weight in kg (needed for the DEXA report)');
    if (!(num(x.height) > 50 && num(x.height) < 250)) throw new DbError('Enter the height in cm (needed for the DEXA report)');
  }
  const values = { egfr: String(x.egfr || '').trim(), creatinine: String(x.creatinine || '').trim(), weight: String(x.weight || '').trim(), height: String(x.height || '').trim(), lmp: String(x.lmp || '').trim() };
  return update('diagnosticOrders', id, { prepChecks: x.checks, prepValues: values, prepNotes: String(x.notes || '').trim(), prepDoneAt: nowIso(), prepBy: by });
}

// ---------------------------------------------------------------- scan (the desk's "start" step, with the room and the dose register)
export interface ScanInput { by: string; at: string; roomId: string; views: string; contrastGiven: string; contrastAgent: string; imagesCount: string; pregnancyCheck: string; dose: string; doseUnit: string; safetyChecked: boolean; remarks: string }
export function performScan(id: string, x: ScanInput): Row {
  const o = orderOf(id); const db = getDb(); const mod = o.modality || modalityOf(String(o.testName));
  if (modStatus(o) !== 'Ready for Scan') throw new DbError(modStatus(o) === 'Arrived' ? 'Complete the preparation checklist first' : 'Check the patient in and complete the preparation first');
  const room = db.radRooms.find((r) => r.id === x.roomId);
  if (!room) throw new DbError('Choose the room / machine');
  if (room.status !== 'Available') throw new DbError(`${room.name} is ${String(room.status).toLowerCase()}`);
  const blocked = roomBlockReason(db, room); if (blocked) throw new DbError(`${blocked}. Do not scan on it; use another room.`);
  if (blank(x.imagesCount)) throw new DbError(mod === 'Ultrasound' ? 'Enter the number of images saved' : 'Enter the number of images');
  const ion = IONISING.includes(mod);
  if (ion && (blank(x.dose) || !(Number(String(x.dose).replace(',', '.')) >= 0))) throw new DbError('Enter the radiation dose as a number (it goes to the dose register)');
  if (ion && blank(x.doseUnit)) throw new DbError('Enter the unit of the dose');
  const prot = db.radProtocols.find((p) => p.id === o.protocolId);
  const doseNum = Number(String(x.dose).replace(',', '.')); const drl = Number(prot?.drl || 0);
  const sameUnit = !!prot && String(prot.drlUnit || '').trim() === String(x.doseUnit || '').trim();
  let out: Row = o;
  transaction(() => {
    applyStep('start', [id], { by: x.by, at: x.at, remarks: x.remarks, modality: mod, instrument: `${room.name} (${room.machine})`, contrastGiven: x.contrastGiven, contrastAgent: x.contrastAgent, imagesCount: x.imagesCount, pregnancyCheck: x.pregnancyCheck, radiationDose: ion ? `${String(x.dose).trim()} ${String(x.doseUnit).trim()}` : '', safetyChecked: x.safetyChecked });
    out = update('diagnosticOrders', id, { roomId: room.id, roomName: room.name, aeTitle: room.aeTitle || '', views: String(x.views || '').trim(), doseValue: ion ? doseNum : '', doseUnit: ion ? String(x.doseUnit).trim() : '', doseAboveDrl: ion && sameUnit && drl > 0 && doseNum > drl });
  });
  return out;
}

/** Ionising scans of a modality with their dose, newest first, and each patient's total for the last 12 months in the same unit. */
export function doseRegister(db: Db, modality: string): (Row & { cumulative: number })[] {
  const done = ordersOf(db, modality).filter((o) => o.processingAt && o.doseUnit !== undefined && o.doseUnit !== '' && o.doseValue !== '');
  const year = Date.now() - 365 * 86400000;
  return done.sort((a, b) => String(b.processingAt).localeCompare(String(a.processingAt))).map((o) => ({
    ...o, cumulative: done.filter((x) => x.patientId === o.patientId && x.doseUnit === o.doseUnit && Date.parse(String(x.processingAt)) >= year).reduce((s, x) => s + Number(x.doseValue || 0), 0),
  }));
}
