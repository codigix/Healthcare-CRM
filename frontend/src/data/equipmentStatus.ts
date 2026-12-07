// The live status of a machine, worked out from its downtime, maintenance and calibration records.
// Kept apart from equipment.ts so that the Radiology Modalities rooms can use it without a circular import.
import type { Db, Row } from './db';

export type EqStatus = 'Online' | 'Maintenance overdue' | 'Under maintenance' | 'Calibration due' | 'Down' | 'Retired';
/** A machine in these states must not be used for patients. */
export const BLOCKING: EqStatus[] = ['Down', 'Under maintenance', 'Calibration due', 'Retired'];
export const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const addDays = (day: string, n: number) => { const d = new Date(`${day}T00:00:00`); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export const openDowntime = (db: Db, equipmentId: string) => (db.eqDowntimes || []).find((d) => d.equipmentId === equipmentId && d.status !== 'Resolved');
export const lastCalibration = (db: Db, equipmentId: string) => (db.eqCalibrations || []).filter((c) => c.equipmentId === equipmentId)
  .sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.createdAt).localeCompare(String(a.createdAt)))[0];

export type CalState = 'Not required' | 'Never calibrated' | 'Failed' | 'Overdue' | 'Due soon' | 'Valid';
export function calState(db: Db, e: Row): { state: CalState; nextDue: string; last?: Row } {
  if (!Number(e.calIntervalDays || 0)) return { state: 'Not required', nextDue: '' };
  const last = lastCalibration(db, String(e.id));
  if (!last) return { state: 'Never calibrated', nextDue: '' };
  if (last.result === 'Fail') return { state: 'Failed', nextDue: '', last };
  const due = String(last.nextDue || ''); const t = todayStr();
  return { state: due < t ? 'Overdue' : due <= addDays(t, 30) ? 'Due soon' : 'Valid', nextDue: due, last };
}
export function equipStatus(db: Db, e: Row): EqStatus {
  if (e.retired) return 'Retired';
  if (openDowntime(db, String(e.id))) return 'Down';
  if ((db.eqWorkOrders || []).some((w) => w.equipmentId === e.id && w.status === 'In progress')) return 'Under maintenance';
  if (['Never calibrated', 'Failed', 'Overdue'].includes(calState(db, e).state)) return 'Calibration due';
  if ((db.eqWorkOrders || []).some((w) => w.equipmentId === e.id && w.status === 'Open' && String(w.dueDate) < todayStr())) return 'Maintenance overdue';
  return 'Online';
}
/** Why a radiology room cannot be used now ('' if it can): its linked machine is down, in maintenance, uncalibrated or retired. */
export function roomBlockReason(db: Db, room: Row | undefined): string {
  if (!room?.equipmentId) return '';
  const e = (db.equipment || []).find((x) => x.id === room.equipmentId); if (!e) return '';
  const s = equipStatus(db, e); if (!BLOCKING.includes(s)) return '';
  const dt = openDowntime(db, String(e.id));
  return `${room.name}: machine ${e.name} is ${s.toLowerCase()}${dt ? ` (${dt.dtNo}: ${dt.problem})` : ''}`;
}
