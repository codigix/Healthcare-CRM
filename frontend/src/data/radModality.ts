// Radiology Modalities: the department screens for X-Ray, Ultrasound, CT, MRI, Mammography, DEXA and Fluoroscopy.
// They work on the same radiology orders (diagnosticOrders) as the Radiology Workflow desk and only add steps before the scan:
//   New Order -> Schedule (room + slot) -> Check-in -> Preparation checklist -> Perform Scan -> (desk) Report -> Verify -> Finalize -> Dispatch
// Scheduling uses the desk's "acknowledge" step and the scan uses the desk's "start" step (labFlow.applyStep), so both screens always agree.
// The desk itself is not changed: a scan recorded there without check-in or preparation is still accepted.
import { update, getDb, transaction, DbError, type Db, type Row } from './db';
import { applyStep, modalityOf, stageOf } from './labFlow';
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

const nowIso = () => new Date().toISOString();
const blank = (v: unknown) => String(v ?? '').trim() === '';
const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const timeOf = (iso: string) => hhmm(new Date(iso));
const orderOf = (id: string) => { const o = getDb().diagnosticOrders.find((x) => x.id === id); if (!o) throw new DbError('This request no longer exists'); return o; };
const isoOfLocal = (v: string) => { const d = new Date(v); if (!v || Number.isNaN(d.getTime())) throw new DbError('Enter a valid date and time'); return d.toISOString(); };


// ---------------------------------------------------------------- the status on the modality screen
export type ModStatus = 'New Order' | 'To Schedule' | 'Scheduled' | 'No Show' | 'Arrived' | 'Ready for Scan' | 'Scan Done' | 'Report Entered' | 'Verified' | 'Final Report' | 'Dispatched' | 'Cancelled';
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

// ---------------------------------------------------------------- protocols (the exam master of the modality)

// ---------------------------------------------------------------- starter rooms and protocols (added once per modality)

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

// ---------------------------------------------------------------- preparation checklist (before the scan)

// ---------------------------------------------------------------- scan (the desk's "start" step, with the room and the dose register)

