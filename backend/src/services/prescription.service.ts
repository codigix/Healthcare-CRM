import { randomUUID } from 'crypto';
import { insert, one, rows, run } from '../config/database';
import { isDoctor } from '../middleware/auth';
import { badRequest, forbidden, notFound, paging, type AuthUser, type Query } from '../utils/http';
import { Where } from '../utils/where';
import { get as getPatient } from './patient.service';

const SELECT = `SELECT pr.*, p.name patientName, p.gender patientGender, p.dob patientDob, d.name doctorName
  FROM prescriptions pr LEFT JOIN patients p ON p.id = pr.patientId LEFT JOIN doctors d ON d.id = pr.doctorId`;

const shape = ({ patientName, patientGender, patientDob, doctorName, ...prescription }: any) => ({
  ...prescription,
  patient: { id: prescription.patientId, name: patientName, gender: patientGender, dob: patientDob },
  doctor: { id: prescription.doctorId, name: doctorName },
});
const asText = (medications: unknown) => (typeof medications === 'object' ? JSON.stringify(medications) : medications);

async function find(id: string, user: AuthUser | undefined, denied: string) {
  const prescription = await one(`${SELECT} WHERE pr.id = ?`, [id]);
  if (!prescription) throw notFound('Prescription not found');
  if (isDoctor(user) && prescription.doctorId !== user!.doctorId) throw forbidden(denied);
  return prescription;
}

export async function list(query: Query, user?: AuthUser) {
  const { page, limit, offset } = paging(query);
  const where = new Where().equals('pr.patientId', query.patientId).search(['pr.medications', 'pr.diagnosis', 'pr.status'], query.search);
  if (isDoctor(user)) where.add('pr.doctorId = ?', user!.doctorId ?? null);
  const [prescriptions, count] = await Promise.all([
    rows(`${SELECT} ${where} ORDER BY pr.createdAt DESC LIMIT ? OFFSET ?`, [...where.params, limit, offset]),
    one(`SELECT COUNT(*) total FROM prescriptions pr ${where}`, where.params),
  ]);
  return { prescriptions: prescriptions.map(shape), total: count.total, page, limit };
}

export const get = async (id: string, user?: AuthUser) =>
  shape(await find(id, user, 'Access denied: You are not authorized to view this prescription.'));

export async function create(body: any = {}, user?: AuthUser) {
  if (isDoctor(user)) await getPatient(String(body.patientId ?? ''), user); // refuses another doctor's patient
  const id = randomUUID();
  const now = new Date();
  await insert('prescriptions', {
    id, patientId: body.patientId ?? null, doctorId: (isDoctor(user) ? user!.doctorId : body.doctorId) ?? null,
    prescriptionType: body.prescriptionType || 'Standard', diagnosis: body.diagnosis ?? null, medications: asText(body.medications) ?? null,
    notesForPharmacist: body.notesForPharmacist ?? null, prescriptionDate: now, status: 'Active', createdAt: now, updatedAt: now,
  });
  return get(id);
}

export async function update(id: string, body: any = {}, user?: AuthUser) {
  await find(id, user, "Access denied: You cannot edit another doctor's prescription.");
  const changes: Record<string, unknown> = {};
  for (const name of ['medications', 'diagnosis', 'notesForPharmacist', 'status']) if (body[name]) changes[name] = asText(body[name]);
  if (!Object.keys(changes).length) throw badRequest('No fields to update');
  await run('UPDATE prescriptions SET ? WHERE id = ?', [{ ...changes, updatedAt: new Date() }, id]);
  return get(id);
}

export async function remove(id: string, user?: AuthUser) {
  await find(id, user, "Access denied: You cannot delete another doctor's prescription.");
  await run('DELETE FROM prescriptions WHERE id = ?', [id]);
  return { message: 'Prescription deleted' };
}
