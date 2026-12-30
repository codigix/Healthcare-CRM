import { one, pool, rows } from '../config/database';
import { startOfDay } from '../utils/dates';
import { isDoctor } from '../middleware/auth';
import type { AuthUser } from '../utils/http';
import { Where } from '../utils/where';
import { OWN_PATIENTS, ownPatientParams } from './patient.service';

/** Doctors get the figures of their own patients and appointments; everybody else gets the hospital's. */
function scope(user?: AuthUser) {
  const [patients, appointments, invoices] = [new Where(), new Where(), new Where()];
  if (user && isDoctor(user)) {
    patients.add(OWN_PATIENTS, ...ownPatientParams(user));
    appointments.add('a.doctorId = ?', user.doctorId ?? null);
    invoices.add('i.patientId IN (SELECT patientId FROM appointments WHERE doctorId = ?)', user.doctorId ?? null);
  }
  return { patients, appointments, invoices };
}

export async function stats(user?: AuthUser) {
  const { patients, appointments, invoices } = scope(user);
  const [d, p, a, i] = await Promise.all([
    one('SELECT COUNT(*) total FROM doctors'),
    one(`SELECT COUNT(*) total FROM patients p ${patients}`, patients.params),
    one(`SELECT COUNT(*) total, COALESCE(SUM(a.status = 'pending'), 0) pending FROM appointments a ${appointments}`, appointments.params),
    one(`SELECT COALESCE(SUM(i.amount), 0) total FROM invoices i ${invoices} AND i.status = 'paid'`, invoices.params),
  ]);
  return { totalDoctors: d.total, totalPatients: p.total, totalAppointments: a.total, pendingAppointments: Number(a.pending), totalRevenue: i.total };
}

export async function recentAppointments(user?: AuthUser) {
  const { appointments: where } = scope(user);
  const found = await rows(`SELECT a.id, a.date, a.status, a.notes, d.name doctorName, p.name patientName FROM appointments a
    LEFT JOIN doctors d ON d.id = a.doctorId LEFT JOIN patients p ON p.id = a.patientId ${where} ORDER BY a.date DESC LIMIT 10`, where.params);
  return found.map(({ doctorName, patientName, ...a }) => ({ ...a, doctor: { name: doctorName }, patient: { name: patientName } }));
}

const byMonth = (column: string) => `DATE_FORMAT(${column}, '%Y-%m'), DATE_FORMAT(${column}, '%b') ORDER BY DATE_FORMAT(${column}, '%Y-%m')`;

export async function revenueChart(user?: AuthUser) {
  const { invoices: where } = scope(user);
  const months = await rows(`SELECT DATE_FORMAT(i.createdAt, '%b') name, SUM(i.amount) value FROM invoices i ${where} GROUP BY ${byMonth('i.createdAt')}`, where.params);
  return months.map((m) => ({ name: m.name, value: Number(m.value) }));
}

export async function patientGrowth(user?: AuthUser) {
  const { patients: where } = scope(user);
  const months = await rows(`SELECT DATE_FORMAT(p.createdAt, '%b') name, COUNT(*) added FROM patients p ${where} GROUP BY ${byMonth('p.createdAt')}`, where.params);
  let total = 0;
  return months.map((m) => ({ name: m.name, value: (total += m.added) }));
}

const BED_TYPES = ['general', 'private', 'deluxe', 'nicu', 'icu'] as const;
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export async function reception() {
  const [yesterday, today, tomorrow] = [startOfDay(-1), startOfDay(), startOfDay(1)];
  const daysSinceMonday = (today.getDay() + 6) % 7;
  const monday = startOfDay(-daysSinceMonday);

  /** Today's and yesterday's value of one figure. */
  const compare = async (value: string, table: string, column: string, condition = '1=1') => {
    const r = await one(`SELECT COALESCE(SUM(IF(${column} >= ?, ${value}, 0)), 0) today, COALESCE(SUM(IF(${column} < ?, ${value}, 0)), 0) yesterday
      FROM ${table} WHERE ${column} >= ? AND ${column} < ? AND ${condition}`, [today, today, yesterday, tomorrow]);
    const [now, before] = [Number(r.today), Number(r.yesterday)];
    return { value: now, percent: before ? Number((((now - before) / before) * 100).toFixed(1)) : now > 0 ? 100 : 0 };
  };
  const nested = async (sql: string, params: unknown[]) => (await pool.query({ sql, nestTables: true }, params))[0] as any[];

  const [opd, ipd, booked, walkins, discharges, revenue, queue, billing, rooms, week, opdByDepartment, recentRegistrations, paidToday, people, staff] = await Promise.all([
    compare('1', 'patients', 'createdAt'),
    compare('1', 'room_allotments', 'allotmentDate'),
    compare('1', 'appointments', 'date'),
    compare('1', 'appointments', 'date', "visitType = 'walk-in'"),
    compare('1', 'room_allotments', 'updatedAt', "status = 'Discharged'"),
    compare('amount', 'invoices', 'date', "status = 'paid'"),
    nested(`SELECT * FROM appointments a LEFT JOIN patients p ON p.id = a.patientId LEFT JOIN doctors d ON d.id = a.doctorId
      WHERE a.date >= ? AND a.date < ? ORDER BY a.time LIMIT 10`, [today, tomorrow]),
    nested(`SELECT * FROM invoices i LEFT JOIN patients p ON p.id = i.patientId WHERE i.status = 'pending' AND i.date >= ? AND i.date < ? LIMIT 10`, [today, tomorrow]),
    rows('SELECT roomType, status, capacity FROM rooms'),
    rows('SELECT date, visitType FROM appointments WHERE date >= ? AND date < ?', [monday, startOfDay(7 - daysSinceMonday)]),
    rows("SELECT COALESCE(NULLIF(department, ''), 'General') name, COUNT(*) value FROM appointments WHERE date >= ? GROUP BY name", [monday]),
    rows('SELECT * FROM patients ORDER BY createdAt DESC LIMIT 5'),
    rows("SELECT amount, notes FROM invoices WHERE status = 'paid' AND date >= ? AND date < ?", [today, tomorrow]),
    one("SELECT COUNT(*) total, COALESCE(SUM(gender = 'Male'), 0) male, COALESCE(SUM(gender = 'Female'), 0) female FROM patients"),
    one("SELECT COUNT(*) total FROM staff WHERE status = 'Active'"),
  ]);

  const bedAvailability = Object.fromEntries(BED_TYPES.map((type) => [type, { total: 0, available: 0 }]));
  for (const room of rooms) {
    const type = BED_TYPES.find((t) => room.roomType.toLowerCase().includes(t));
    if (!type) continue;
    bedAvailability[type].total += room.capacity;
    if (room.status.toLowerCase() === 'available') bedAvailability[type].available += room.capacity;
  }

  const collected = { opd: 0, ipd: 0, pharmacy: 0, other: 0 };
  for (const invoice of paidToday) {
    const notes = (invoice.notes || '').toLowerCase();
    collected[(['opd', 'ipd', 'pharmacy'] as const).find((k) => notes.includes(k)) ?? 'other'] += Number(invoice.amount);
  }

  const appointments = queue.map(({ a, p, d }) => ({ ...a, patient: p, doctor: d }));
  const asCount = ({ value, percent }: { value: number; percent: number }) => ({ count: value, percent });
  const share = (count: unknown) => ({ count: Number(count), percent: people.total ? ((Number(count) / people.total) * 100).toFixed(1) : '0.0' });
  const onDay = (index: number, walkIn: boolean) =>
    week.filter((a) => (a.date.getDay() + 6) % 7 === index && a.visitType && (a.visitType === 'walk-in') === walkIn).length;

  return {
    stats: {
      opd: asCount(opd), ipd: asCount(ipd), appointments: asCount(booked), walkins: asCount(walkins), discharges: asCount(discharges),
      revenue: { amount: revenue.value, percent: revenue.percent },
    },
    queue: { opd: appointments, billing: billing.map(({ i, p }) => ({ ...i, patient: p })) },
    appointmentsList: appointments.slice(0, 5),
    bedAvailability,
    walkInVsAppointments: WEEKDAYS.map((day, index) => ({ day, walkIn: onDay(index, true), appointments: onDay(index, false) })),
    opdByDepartment,
    recentRegistrations,
    paymentCollection: { total: revenue.value, ...collected },
    // Waiting time is not recorded anywhere yet, so there is no figure to show.
    footerStats: { totalPatients: people.total, male: share(people.male), female: share(people.female), activeStaff: staff.total, avgWaitTime: null },
  };
}
