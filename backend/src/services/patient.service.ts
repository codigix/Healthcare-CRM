import { randomUUID } from 'crypto';
import { insert, one, rows, run, transaction } from '../config/database';
import { isDoctor } from '../middleware/auth';
import { ageOn, shortDate, startOfDay } from '../utils/dates';
import { forCreate, forUpdate, type Fields } from '../utils/fields';
import { badRequest, forbidden, HttpError, notFound, paging, text, type AuthUser, type Query } from '../utils/http';
import { lockUnused } from '../utils/inUse';
import { Where } from '../utils/where';

const TEXT_COLUMNS = ['address', 'history', 'bloodGroup', 'firstName', 'middleName', 'lastName', 'title', 'maritalStatus', 'nationality', 'religion',
  'language', 'photoUrl', 'alternateMobile', 'landline', 'city', 'state', 'pincode', 'country', 'idProofType', 'idProofNumber', 'idProofUrl',
  'emergencyContactName', 'emergencyContactRel', 'emergencyContactMobile', 'emergencyContactAltMobile', 'emergencyContactAddress', 'occupation',
  'employerName', 'annualIncome', 'registrationType', 'referredBy', 'referralDoctor', 'notes', 'insuranceProvider', 'policyNumber', 'tpaName',
  'policyRelation', 'policyDocumentUrl', 'mrn', 'abhaId', 'birthPlace', 'education', 'primaryLanguage', 'secondaryLanguage', 'motherTongue',
  'district', 'preferredContact', 'permanentAddress', 'permanentCity', 'permanentDistrict', 'permanentState', 'permanentCountry', 'permanentPincode'];

const CREATE_FIELDS: Fields = {
  ...Object.fromEntries(TEXT_COLUMNS.map((name) => [name, {}])),
  name: {}, email: { default: () => `temp${Date.now()}@medixpro.com` }, phone: { default: '0000000000' },
  dob: { type: 'date', default: () => new Date() }, gender: { default: 'Unknown' }, status: { default: 'Active' }, patientType: { default: 'OPD' },
  isVip: { type: 'flag' }, hasInsurance: { type: 'flag' }, sameAsCurrentAddress: { type: 'flag' }, policyValidTill: { type: 'date' },
};
const UPDATE_FIELDS: Fields = {
  name: { keepOnEmpty: true }, email: { keepOnEmpty: true }, phone: { keepOnEmpty: true }, dob: { type: 'date', keepOnEmpty: true },
  gender: { keepOnEmpty: true }, address: { keepOnEmpty: true }, history: {}, bloodGroup: {}, status: { keepOnEmpty: true },
};

const lastVisit = (column: string) =>
  `(SELECT ${column} FROM appointments a JOIN doctors d ON d.id = a.doctorId WHERE a.patientId = p.id ORDER BY a.date DESC, a.time DESC LIMIT 1)`;
const WITH_LAST_VISIT = `SELECT p.*,
  (SELECT a.date FROM appointments a WHERE a.patientId = p.id ORDER BY a.date DESC, a.time DESC LIMIT 1) lastVisitDate,
  ${lastVisit('d.name')} lastVisitedDoctor, ${lastVisit('d.specialization')} lastVisitedDepartment
  FROM patients p`;

/** A doctor only sees patients assigned to them, or with one of their appointments or prescriptions. */
export const OWN_PATIENTS = `(p.doctorId = ? OR p.id IN (SELECT patientId FROM appointments WHERE doctorId = ?)
  OR p.id IN (SELECT patientId FROM prescriptions WHERE doctorId = ?))`;
export const ownPatientParams = (user?: AuthUser) => Array(3).fill(user?.doctorId ?? null);
const visibleTo = (user: AuthUser | undefined, where: Where) => (isDoctor(user) ? where.add(OWN_PATIENTS, ...ownPatientParams(user)) : where);

const withVisitInfo = (patient: any) => ({
  ...patient,
  age: ageOn(patient.dob),
  lastVisit: patient.lastVisitDate ? shortDate(patient.lastVisitDate) : null,
  doctor: patient.lastVisitedDoctor || null,
  doctorSpecialty: patient.lastVisitedDepartment || null,
});

export async function list(query: Query, user?: AuthUser) {
  const { page, limit, offset } = paging(query);
  const where = visibleTo(user, new Where().search(['p.name', 'p.email', 'p.phone'], query.search));
  const [patients, count] = await Promise.all([
    rows(`${WITH_LAST_VISIT} ${where} ORDER BY p.createdAt DESC LIMIT ? OFFSET ?`, [...where.params, limit, offset]),
    one(`SELECT COUNT(*) total FROM patients p ${where}`, where.params),
  ]);
  return {
    patients: patients.map((p) => ({ ...withVisitInfo(p), status: p.status || 'Active', condition: p.history || null })),
    total: count.total, page, limit,
  };
}

export async function search(query: Query, user?: AuthUser) {
  if (!text(query.name)) throw badRequest('Patient name is required');
  const where = visibleTo(user, new Where().search(['p.name'], query.name));
  const patients = await rows(`${WITH_LAST_VISIT} ${where} ORDER BY p.createdAt DESC LIMIT 10`, where.params);
  if (!patients.length) throw new HttpError(404, 'Patient not found', { patients: [] });
  return { success: true, patients: patients.map((p) => ({ ...withVisitInfo(p), medicalHistory: p.history || null })) };
}

export async function get(id: string, user?: AuthUser) {
  const patient = await one('SELECT * FROM patients WHERE id = ?', [id]);
  if (!patient) throw notFound('Patient not found');
  if (isDoctor(user) && !(await one(`SELECT p.id FROM patients p WHERE p.id = ? AND ${OWN_PATIENTS}`, [id, ...ownPatientParams(user)]))) {
    throw forbidden("Access denied: You are not authorized to view this patient's clinical record.");
  }
  return patient;
}

export async function create(body: any = {}) {
  const name = body.name || [body.title, body.firstName, body.lastName].filter(Boolean).join(' ');
  if (typeof name !== 'string' || !name.trim()) throw badRequest('Patient name (or first/last name) is required');
  const id = randomUUID();
  const now = new Date();
  try {
    await insert('patients', { id, ...forCreate(CREATE_FIELDS, { ...body, name: name.trim() }), createdAt: now, updatedAt: now });
  } catch (error: any) {
    throw error?.code === 'ER_DUP_ENTRY' ? badRequest('A patient with this email already exists') : error;
  }
  return one('SELECT * FROM patients WHERE id = ?', [id]);
}

export async function update(id: string, body: any = {}) {
  const changes = forUpdate(UPDATE_FIELDS, body);
  if (!Object.keys(changes).length) throw badRequest('No fields to update');
  if (!(await run('UPDATE patients SET ? WHERE id = ?', [{ ...changes, updatedAt: new Date() }, id]))) throw notFound('Patient not found');
  return one('SELECT * FROM patients WHERE id = ?', [id]);
}

export async function remove(id: string) {
  await transaction(async (db) => {
    await lockUnused('patients', id, 'Patient', [['appointments', 'patientId', 'appointment'], ['prescriptions', 'patientId', 'prescription'],
      ['invoices', 'patientId', 'invoice'], ['insurance_claims', 'patientId', 'insurance claim'], ['patient_documents', 'patientId', 'document'],
      ['consent_forms', 'patientId', 'consent form'], ['room_allotments', 'patientId', 'room allotment']], 'They would be lost, so the patient cannot be deleted.', db);
    await run('DELETE FROM patients WHERE id = ?', [id], db);
  });
  return { message: 'Patient deleted successfully' };
}

export async function demographicsStats() {
  const stats = await one(`SELECT COUNT(*) totalRegistered, COALESCE(SUM(createdAt >= ?), 0) newToday,
    COALESCE(SUM(maritalStatus IS NULL OR bloodGroup IS NULL OR emergencyContactName IS NULL), 0) incompleteProfiles FROM patients`, [startOfDay()]);
  return { success: true, stats: { totalRegistered: stats.totalRegistered, newToday: Number(stats.newToday), incompleteProfiles: Number(stats.incompleteProfiles) } };
}

export async function registrationMeta() {
  const today = [startOfDay(), startOfDay(1)];
  const [recentRegistrations, registered, admitted, returned] = await Promise.all([
    rows('SELECT id, name, patientType, createdAt FROM patients ORDER BY createdAt DESC LIMIT 4'),
    one(`SELECT COUNT(*) total, COALESCE(SUM(patientType = 'OPD'), 0) opd, COALESCE(SUM(patientType = 'Emergency'), 0) emergency
      FROM patients WHERE createdAt >= ? AND createdAt < ?`, today),
    one('SELECT COUNT(*) total FROM room_allotments WHERE allotmentDate >= ? AND allotmentDate < ?', today),
    one(`SELECT COUNT(DISTINCT a.patientId) total FROM appointments a JOIN patients p ON p.id = a.patientId
      WHERE a.date >= ? AND a.date < ? AND p.createdAt < ?`, [...today, today[0]]),
  ]);
  const seen = registered.total + returned.total;
  const share = (count: number) => ({ count, percent: seen ? ((count / seen) * 100).toFixed(1) : 0 });
  return {
    recentRegistrations,
    footerStats: {
      today: registered.total, opd: Number(registered.opd), ipd: admitted.total, emergency: Number(registered.emergency),
      returning: share(returned.total), new: share(registered.total),
    },
  };
}

export async function searchMeta() {
  const counts = await one(`SELECT COUNT(*) total, COALESCE(SUM(createdAt >= ?), 0) today, COALESCE(SUM(isVip), 0) vip,
    COALESCE(SUM(hasInsurance), 0) insured, COALESCE(SUM(registrationType = 'Corporate'), 0) corporate,
    COALESCE(SUM(id IN (SELECT patientId FROM appointments GROUP BY patientId HAVING COUNT(*) > 1)), 0) returning_ FROM patients`, [startOfDay()]);
  const card = (title: string, value: unknown, color: string) => ({ title, value: Number(value), data: [], color });
  return {
    cards: [
      card('Total Patients', counts.total, 'blue'), card("Today's Registrations", counts.today, 'emerald'),
      card('Returning Patients', counts.returning_, 'amber'), card('VIP Patients', counts.vip, 'rose'),
      card('Insurance Patients', counts.insured, 'purple'), card('Corporate Patients', counts.corporate, 'slate'),
    ],
  };
}

const pick = (source: any, names: string[]) => Object.fromEntries(names.map((name) => [name, source[name]]));

export async function dashboard(query: Query, user?: AuthUser) {
  let id = text(query.patientId);
  if (!id) {
    const where = visibleTo(user, new Where());
    id = (await one(`SELECT p.id FROM patients p ${where} ORDER BY p.id LIMIT 1`, where.params))?.id;
    if (!id) return { success: true, data: null };
  }
  const patient = await get(id, user);
  const now = new Date();
  const [medicalProfile, timeline, visitHistory, visits, admissions, bills, lastPaid] = await Promise.all([
    one('SELECT * FROM medical_profiles WHERE patientId = ?', [id]),
    rows(`SELECT 'Registration' type, createdAt date, 'By Receptionist' details FROM patients WHERE id = ?
      UNION ALL SELECT 'OPD Visit', a.date, CONCAT('Dr. ', d.name) FROM appointments a JOIN doctors d ON d.id = a.doctorId WHERE a.patientId = ?
      ORDER BY date`, [id, id]),
    rows(`SELECT a.id, a.date visitDate, d.specialization department, d.name doctor, a.visitType, a.notes diagnosis, 'Paid' billingStatus, a.status visitStatus
      FROM appointments a JOIN doctors d ON d.id = a.doctorId WHERE a.patientId = ? ORDER BY a.date DESC LIMIT 5`, [id]),
    one(`SELECT COUNT(*) total, COALESCE(SUM(visitType = 'Emergency'), 0) emergency, MAX(IF(date <= ?, date, NULL)) last, MIN(IF(date > ?, date, NULL)) next
      FROM appointments WHERE patientId = ?`, [now, now, id]),
    one('SELECT COUNT(*) total FROM room_allotments WHERE patientId = ?', [id]),
    one("SELECT COALESCE(SUM(amount), 0) due FROM invoices WHERE patientId = ? AND LOWER(status) <> 'paid'", [id]),
    one("SELECT amount FROM invoices WHERE patientId = ? AND LOWER(status) = 'paid' ORDER BY date DESC LIMIT 1", [id]),
  ]);
  const emergencyVisits = Number(visits.emergency);
  return {
    success: true,
    data: {
      personal: patient,
      contact: pick(patient, ['phone', 'alternateMobile', 'email', 'landline', 'preferredContact', 'emergencyContactName', 'emergencyContactRel',
        'emergencyContactMobile', 'emergencyContactAltMobile', 'emergencyContactAddress']),
      address: pick(patient, ['address', 'city', 'district', 'state', 'country', 'pincode', 'sameAsCurrentAddress', 'permanentAddress', 'permanentCity',
        'permanentDistrict', 'permanentState', 'permanentCountry', 'permanentPincode']),
      insurance: pick(patient, ['hasInsurance', 'insuranceProvider', 'policyNumber', 'tpaName', 'policyValidTill']),
      medicalProfile: medicalProfile ?? {},
      summaryStats: {
        totalVisits: visits.total + admissions.total, opdVisits: visits.total - emergencyVisits, ipdAdmissions: admissions.total, emergencyVisits,
        lastVisit: visits.last, nextAppointment: visits.next, outstandingAmount: Number(bills.due), lastPayment: Number(lastPaid?.amount ?? 0),
      },
      timeline,
      visitHistory,
    },
  };
}
