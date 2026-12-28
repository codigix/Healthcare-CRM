import { randomUUID } from 'crypto';
import { insert, one, rows, run, transaction } from '../config/database';
import { forCreate, forUpdate, type Fields } from '../utils/fields';
import { badRequest, notFound, paging, text, type Query } from '../utils/http';
import { lockUnused } from '../utils/inUse';
import { Where } from '../utils/where';
import { hashPassword } from './auth.service';

const required = { keepOnEmpty: true };
const FIELDS: Fields = {
  name: required, email: required, phone: required, specialization: required, experience: { type: 'number', ...required, default: 0 },
  schedule: required, avatar: required, departmentId: { emptyAsNull: true },
};
const SEARCHED = ['d.name', 'd.email', 'd.specialization'];
const WITH_VISITS = 'SELECT d.*, COUNT(a.id) patients FROM doctors d LEFT JOIN appointments a ON a.doctorId = d.id';

const duplicateEmail = (error: any): never => {
  throw error?.code === 'ER_DUP_ENTRY' ? badRequest('A doctor with this email already exists') : error;
};

export async function list(query: Query) {
  const { page, limit, offset } = paging(query);
  const where = new Where().search(SEARCHED, query.search);
  const [doctors, count] = await Promise.all([
    rows(`${WITH_VISITS} ${where} GROUP BY d.id ORDER BY d.createdAt DESC LIMIT ? OFFSET ?`, [...where.params, limit, offset]),
    one(`SELECT COUNT(*) total FROM doctors d ${where}`, where.params),
  ]);
  return { doctors, total: count.total, page, limit };
}

export async function search(query: Query) {
  if (!text(query.search)) throw Object.assign(badRequest('Doctor search term is required'), { extra: { doctors: [] } });
  const where = new Where().search(SEARCHED, query.search);
  const doctors = await rows(`${WITH_VISITS} ${where} GROUP BY d.id ORDER BY d.createdAt DESC LIMIT 20`, where.params);
  return doctors.length
    ? { success: true, doctors }
    : { success: false, error: `No doctors found matching "${query.search}"`, doctors };
}

export async function available(query: Query) {
  const where = new Where().equals('specialization', query.specialization);
  const doctors = await rows(`SELECT * FROM doctors ${where} ORDER BY createdAt DESC LIMIT 20`, where.params);
  return doctors.length
    ? { success: true, doctors }
    : { success: false, error: `No doctors available for ${query.specialization || 'this'} specialization`, doctors };
}

export async function get(id: string) {
  const doctor = await one('SELECT * FROM doctors WHERE id = ?', [id]);
  if (!doctor) throw notFound('Doctor not found');
  return doctor;
}

/** A doctor also gets a login with the same email, unless that email already has one. */
export async function create(body: any = {}) {
  if (typeof body.password !== 'string' || body.password.length < 6) throw badRequest('Password is required and must be at least 6 characters');
  const id = randomUUID();
  const now = new Date();
  const doctor = { id, ...forCreate(FIELDS, body), createdAt: now, updatedAt: now };
  const password = await hashPassword(body.password);
  await transaction(async (db) => {
    await insert('doctors', doctor, db);
    if (await one('SELECT id FROM users WHERE email = ?', [body.email], db)) return;
    await insert('users', { id: randomUUID(), name: body.name, email: body.email, password, role: 'doctor', department: 'Doctor', createdAt: now, updatedAt: now }, db);
  }).catch(duplicateEmail);
  return get(id);
}

export async function update(id: string, body: any = {}) {
  const changes = forUpdate(FIELDS, body);
  if (!Object.keys(changes).length && !body.password) throw badRequest('No fields to update');
  const { email: oldEmail } = await get(id);
  const now = new Date();
  const login: Record<string, unknown> = { updatedAt: now };
  if (changes.name) login.name = changes.name;
  if (changes.email) login.email = changes.email;
  if (body.password) login.password = await hashPassword(String(body.password));
  await transaction(async (db) => {
    await run('UPDATE doctors SET ? WHERE id = ?', [{ ...changes, updatedAt: now }, id], db);
    await run("UPDATE users SET ? WHERE email = ? AND role = 'doctor'", [login, oldEmail], db);
  }).catch(duplicateEmail);
  return get(id);
}

export async function remove(id: string) {
  await transaction(async (db) => {
    const { email } = await lockUnused('doctors', id, 'Doctor', [['appointments', 'doctorId', 'appointment'], ['prescriptions', 'doctorId', 'prescription']],
      'They would be lost, so the doctor cannot be deleted.', db);
    await run('DELETE FROM doctors WHERE id = ?', [id], db);
    await run("DELETE FROM users WHERE email = ? AND role = 'doctor'", [email], db);
  });
  return { message: 'Doctor deleted successfully' };
}
