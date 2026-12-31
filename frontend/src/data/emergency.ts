import type { Db, Row } from './db';
import { isActive } from './consultation';
import { patientOf } from './receptionActions';
import { todayStr } from './slots';

export const arrivedAt = (a: Row) => String(a.checkedInAt || a.bookedAt || `${a.date}T${a.time || '00:00'}:00`);

/** Today's Emergency visits, waiting first (longest wait on top), then in consultation, then seen. */
export function emergencyVisits(db: Db) {
  const t = todayStr();
  const rank = (a: Row, e?: Row) => (!e && a.status === 'Booked' ? 1 : !e ? 0 : isActive(e) ? 2 : 3);
  return db.appointments
    .filter((a) => a.visitType === 'Emergency' && a.date === t && !['Cancelled', 'No-show'].includes(String(a.status)))
    .map((a) => { const e = db.encounters.find((x) => x.appointmentId === a.id); return { a, e, p: patientOf(db, a.patientId), r: rank(a, e) }; })
    .sort((x, y) => x.r - y.r || arrivedAt(x.a).localeCompare(arrivedAt(y.a)));
}
