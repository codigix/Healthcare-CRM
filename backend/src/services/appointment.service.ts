import { randomUUID } from 'crypto';
import { insert, one, rows, run, transaction, type Db } from '../config/database';
import { isDoctor } from '../middleware/auth';
import { toDate } from '../utils/dates';
import { forUpdate, requireFields, type Fields } from '../utils/fields';
import { badRequest, forbidden, notFound, paging, type AuthUser, type Query } from '../utils/http';
import { Where } from '../utils/where';

const FIELDS: Fields = {
  doctorId: { keepOnEmpty: true }, patientId: { keepOnEmpty: true }, date: { type: 'date', keepOnEmpty: true }, time: { keepOnEmpty: true },
  roomId: { emptyAsNull: true }, tokenNumber: { emptyAsNull: true }, status: { keepOnEmpty: true }, notes: {}, department: { emptyAsNull: true },
  visitType: { emptyAsNull: true },
};
const JOINS = 'FROM appointments a LEFT JOIN doctors d ON d.id = a.doctorId LEFT JOIN patients p ON p.id = a.patientId';

const plain = (id: string) => one('SELECT * FROM appointments WHERE id = ?', [id]);

/** Doctors may only touch their own appointments. */
async function findOwn(id: string, user: AuthUser | undefined, denied: string) {
  const appointment = await plain(id);
  if (!appointment) throw notFound('Appointment not found');
  if (isDoctor(user) && appointment.doctorId !== user?.doctorId) throw forbidden(denied);
  return appointment;
}

export async function list(query: Query, user?: AuthUser) {
  const { page, limit, offset } = paging(query);
  const where = new Where().equals('a.status', query.status).equals('a.patientId', query.patientId);
  if (isDoctor(user)) where.add('a.doctorId = ?', user?.doctorId ?? null);
  else where.equals('a.doctorId', query.doctorId);
  const from = toDate(query.startDate, 'startDate');
  const to = toDate(query.endDate, 'endDate');
  if (from) where.add('a.date >= ?', from);
  if (to) where.add('a.date <= ?', to);
  const [appointments, count] = await Promise.all([
    rows(`SELECT a.*, d.name doctorName, p.name patientName, p.email patientEmail, p.phone patientPhone,
      NULL labTestStatus, NULL admissionStatus, NULL prescriptionStatus ${JOINS} ${where} ORDER BY a.date DESC LIMIT ? OFFSET ?`, [...where.params, limit, offset]),
    one(`SELECT COUNT(*) total FROM appointments a ${where}`, where.params),
  ]);
  return {
    appointments: appointments.map((a) => ({
      ...a,
      patient: { id: a.patientId, name: a.patientName || 'Unknown', email: a.patientEmail || null, phone: a.patientPhone || null },
      doctor: { id: a.doctorId, name: a.doctorName || 'Unassigned' },
    })),
    total: count.total, page, limit,
  };
}

export async function get(id: string, user?: AuthUser) {
  await findOwn(id, user, 'Access denied: You are not authorized to view this appointment.');
  return one(`SELECT a.*, d.name doctorName, d.specialization, p.name patientName, NULL prescriptionStatus ${JOINS} WHERE a.id = ?`, [id]);
}

/** Token shown in the queue, e.g. CARD-003: one more than the highest of that doctor on that day. The doctor is locked, so no number is given twice. */
async function nextToken(doctorId: string, date: Date, db: Db) {
  const doctor = await one('SELECT specialization FROM doctors WHERE id = ? FOR UPDATE', [doctorId], db);
  if (!doctor) throw badRequest('The selected doctor does not exist');
  const last = await one(`SELECT MAX(CAST(SUBSTRING_INDEX(tokenNumber, '-', -1) AS UNSIGNED)) number FROM appointments
    WHERE doctorId = ? AND DATE(date) = DATE(?) AND tokenNumber REGEXP '-[0-9]+$'`, [doctorId, date], db);
  const code = (doctor.specialization || 'GEN').trim().split(' ')[0].slice(0, 4).toUpperCase();
  return `${code}-${String(Number(last.number ?? 0) + 1).padStart(3, '0')}`;
}

export async function create(body: any = {}) {
  requireFields(body, ['doctorId', 'patientId', 'date', 'time']);
  const date = toDate(body.date)!;
  const id = randomUUID();
  const now = new Date();
  await transaction(async (db) => insert('appointments', {
    id, doctorId: body.doctorId, patientId: body.patientId, date, time: body.time, roomId: body.roomId || null,
    tokenNumber: await nextToken(body.doctorId, date, db), status: 'Scheduled', notes: body.notes || null,
    department: body.department || null, visitType: body.visitType || null, createdAt: now, updatedAt: now,
  }, db));
  return plain(id);
}

/** Used by the assistant: same booking, wrapped with the names for its summary. */
export async function createWithNames(body: any) {
  const { id } = await create(body);
  const appointment = await one(`SELECT a.*, d.name doctorName, d.specialization, p.name patientName ${JOINS} WHERE a.id = ?`, [id]);
  return { success: true, appointment, message: 'Appointment created successfully' };
}

export async function update(id: string, body: any, user?: AuthUser) {
  await findOwn(id, user, "Access denied: You cannot edit another doctor's appointment.");
  const changes = forUpdate(FIELDS, body ?? {});
  if (!Object.keys(changes).length) throw badRequest('No fields to update');
  await run('UPDATE appointments SET ? WHERE id = ?', [{ ...changes, updatedAt: new Date() }, id]);
  return plain(id);
}

export async function remove(id: string, user?: AuthUser) {
  await findOwn(id, user, "Access denied: You cannot delete another doctor's appointment.");
  await run('DELETE FROM appointments WHERE id = ?', [id]);
  return { message: 'Appointment deleted successfully' };
}

/** Locks the doctor's own appointment, so a double click cannot save a consultation or a request twice. */
async function lockForDoctor(id: string, user: AuthUser | undefined, action: string, db: Db) {
  if (!user?.doctorId) throw forbidden(`Access denied: Only doctors can ${action}.`);
  const appointment = await one(`SELECT a.*, d.name doctorName, p.name patientName ${JOINS} WHERE a.id = ? FOR UPDATE`, [id], db);
  if (!appointment) throw notFound('Appointment not found');
  if (appointment.doctorId !== user.doctorId) throw forbidden(`Access denied: You are not authorized to ${action} for this appointment.`);
  return appointment;
}

export const complete = (id: string, body: any, user?: AuthUser) => transaction(async (db) => {
  const appointment = await lockForDoctor(id, user, 'complete a consultation', db);
  if (appointment.status?.toLowerCase() === 'completed') throw badRequest('This appointment has already been completed.');
  const b = body ?? {};
  const now = new Date();
  // shortcut: appointments.notes and prescriptions.medications are VARCHAR(191), so longer consultations are refused; change both to TEXT to lift this
  const notes = JSON.stringify({
    symptoms: b.symptoms || '', diagnosis: b.diagnosis || '', observations: b.observations || '', advice: b.advice || '',
    followUpDate: b.followUpDate || null, labTestsActive: Boolean(b.labTestsActive), labTests: b.labTests || [], otherLabTests: b.otherLabTests || '',
    labRequestSent: false, admissionRecommended: Boolean(b.admissionRecommended), admissionNotes: b.admissionNotes || '', admissionRequestSent: false,
    priority: b.priority || 'Routine', requestedDepartment: b.requestedDepartment || '', recommendedRoomType: b.recommendedRoomType || 'General',
    admissionReason: b.admissionReason || '', clinicalNotes: b.clinicalNotes || b.admissionNotes || '',
  });
  await run('UPDATE appointments SET ? WHERE id = ?', [{ status: 'Completed', notes, updatedAt: now }, id], db);
  if (Array.isArray(b.prescriptions) && b.prescriptions.length) {
    await insert('prescriptions', {
      id: randomUUID(), patientId: appointment.patientId, doctorId: appointment.doctorId, prescriptionType: b.admissionRecommended ? 'IPD' : 'OPD',
      diagnosis: b.diagnosis || 'Consultation Summary', medications: JSON.stringify(b.prescriptions), notesForPharmacist: b.advice || '',
      prescriptionDate: now, status: 'Active', createdAt: now, updatedAt: now,
    }, db);
  }
  return { success: true, message: 'Consultation completed successfully, and appointment marked as Completed.', appointmentId: id };
});

interface RequestKind {
  sentFlag: 'labRequestSent' | 'admissionRequestSent';
  action: string;
  alreadySent: string;
  recordType: string;
  recordStatus: string;
  details: (notes: any, appointment: any) => string;
  notification: (patient: string, doctor: string) => Record<string, string>;
  done: string;
}

const LAB: RequestKind = {
  sentFlag: 'labRequestSent', action: 'send test requests', alreadySent: 'Laboratory request has already been sent.',
  recordType: 'Lab Test', recordStatus: 'Pending',
  details: (notes) => `Recommended Laboratory Tests: ${[...(notes.labTests || []), (notes.otherLabTests || '').trim()].filter(Boolean).join(', ')}`,
  notification: (patient, doctor) => ({
    title: 'New Laboratory Request', type: 'info', department: 'laboratory',
    message: `A new laboratory test request has been submitted for patient ${patient} by Dr. ${doctor}.`,
  }),
  done: 'Laboratory test request successfully sent to Laboratory department.',
};

const ADMISSION: RequestKind = {
  sentFlag: 'admissionRequestSent', action: 'send admission requests', alreadySent: 'Admission request has already been sent.',
  recordType: 'Admission Request', recordStatus: 'Pending Review',
  details: (notes, a) => JSON.stringify({
    priority: notes.priority || 'Routine', requestedDepartment: notes.requestedDepartment || '', recommendedRoomType: notes.recommendedRoomType || 'General',
    admissionReason: notes.admissionReason || '', clinicalNotes: notes.clinicalNotes || notes.admissionNotes || '',
    attendingDoctorName: a.doctorName, attendingDoctorId: a.doctorId, patientId: a.patientId, appointmentId: a.id,
  }),
  notification: (patient, doctor) => ({
    title: 'Emergency Admission Request', type: 'warning', department: 'receptionist',
    message: `Emergency Admission Request submitted for patient ${patient} by Dr. ${doctor}.`,
  }),
  done: 'Emergency Admission Request successfully sent to Receptionist.',
};

const sendRequest = (kind: RequestKind) => (id: string, user?: AuthUser) => transaction(async (db) => {
  const appointment = await lockForDoctor(id, user, kind.action, db);
  let notes: any;
  try { notes = JSON.parse(appointment.notes); } catch { /* free text: handled below */ }
  if (!notes || typeof notes !== 'object') throw badRequest('No structured consultation notes found for this appointment.');
  if (notes[kind.sentFlag]) throw badRequest(kind.alreadySent);

  const patientName = appointment.patientName || 'Unknown Patient';
  const doctorName = appointment.doctorName || 'Attending Doctor';
  const now = new Date();
  await insert('records', {
    id: randomUUID(), type: kind.recordType, patientName, date: now, details: kind.details(notes, appointment),
    status: kind.recordStatus, createdAt: now, updatedAt: now,
  }, db);
  await insert('notifications', {
    id: randomUUID(), ...kind.notification(patientName, doctorName), senderId: user!.id, senderName: `Dr. ${doctorName}`,
    isRead: false, createdAt: now, updatedAt: now,
  }, db);
  await run('UPDATE appointments SET ? WHERE id = ?', [{ notes: JSON.stringify({ ...notes, [kind.sentFlag]: true }), updatedAt: now }, id], db);
  return { success: true, message: kind.done };
});
export const sendLabRequest = sendRequest(LAB);
export const sendAdmissionRequest = sendRequest(ADMISSION);
