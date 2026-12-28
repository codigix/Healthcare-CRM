import { randomUUID } from 'crypto';
import { insert, one, rows, run, transaction, type Db } from '../config/database';
import { startOfDay } from '../utils/dates';
import { forUpdate, type Fields } from '../utils/fields';
import { badRequest, notFound, paging, type Query } from '../utils/http';
import { lockUnused } from '../utils/inUse';
import { Where } from '../utils/where';

const FIELDS: Fields = { name: { keepOnEmpty: true }, head: {}, status: { keepOnEmpty: true }, description: {} };

const duplicateName = (error: any): never => {
  throw error?.code === 'ER_DUP_ENTRY' ? badRequest('Department name already exists') : error;
};
const plain = async (id: string) => {
  const department = await one('SELECT * FROM departments WHERE id = ?', [id]);
  if (!department) throw notFound('Department not found');
  return department;
};
const assign = async (id: string, doctorIds: string[], db: Db) => {
  if (doctorIds.length) await run('UPDATE doctors SET departmentId = ? WHERE id IN (?)', [id, doctorIds], db);
};
const unassign = (id: string, db: Db) => run('UPDATE doctors SET departmentId = NULL WHERE departmentId = ?', [id], db);

export async function list(query: Query) {
  const { page, limit, offset } = paging(query);
  const where = new Where().equals('d.status', query.status).search(['d.name', 'd.head'], query.search);
  const [departments, count] = await Promise.all([
    rows(`SELECT d.*, (SELECT COUNT(*) FROM doctors WHERE departmentId = d.id) doctorsCount,
      (SELECT COUNT(*) FROM appointments a JOIN doctors x ON x.id = a.doctorId WHERE x.departmentId = d.id AND a.date >= ? AND a.date < ?) appointmentsToday
      FROM departments d ${where} ORDER BY d.createdAt DESC LIMIT ? OFFSET ?`, [startOfDay(), startOfDay(1), ...where.params, limit, offset]),
    one(`SELECT COUNT(*) total FROM departments d ${where}`, where.params),
  ]);
  return { departments, total: count.total, page, limit };
}

export async function get(id: string) {
  const department = await plain(id);
  const doctors = await rows('SELECT id FROM doctors WHERE departmentId = ?', [id]);
  return { ...department, assignedDoctors: doctors.map((d) => d.id) };
}

export async function create(body: any = {}) {
  if (!body.name) throw badRequest('Missing required field: name');
  const doctorIds: string[] = body.assignedDoctors ?? [];
  const id = randomUUID();
  const now = new Date();
  await transaction(async (db) => {
    await insert('departments', {
      id, name: body.name, head: body.head || '', staffCount: doctorIds.length, services: 0, status: body.status || 'Active',
      description: body.description || null, createdAt: now, updatedAt: now,
    }, db);
    await assign(id, doctorIds, db);
  }).catch(duplicateName);
  return plain(id);
}

export async function update(id: string, body: any = {}) {
  await plain(id);
  const changes = forUpdate(FIELDS, body);
  const doctorIds: string[] | undefined = body.assignedDoctors;
  if (doctorIds) changes.staffCount = doctorIds.length;
  if (!Object.keys(changes).length) return plain(id);
  await transaction(async (db) => {
    await run('UPDATE departments SET ? WHERE id = ?', [{ ...changes, updatedAt: new Date() }, id], db);
    if (doctorIds) {
      await unassign(id, db);
      await assign(id, doctorIds, db);
    }
  }).catch(duplicateName);
  return plain(id);
}

export async function remove(id: string) {
  await transaction(async (db) => {
    await lockUnused('departments', id, 'Department', [['services', 'departmentId', 'service'], ['department_heads', 'departmentId', 'department head'],
      ['department_units', 'departmentId', 'unit'], ['cost_centers', 'departmentId', 'cost centre']], 'Move or delete them first.', db);
    await unassign(id, db);
    await run('DELETE FROM departments WHERE id = ?', [id], db);
  });
  return { message: 'Department deleted successfully' };
}

export function doctorsList(query: Query) {
  const where = new Where().equals('departmentId', query.departmentId);
  return rows(`SELECT id, name, specialization, email, departmentId FROM doctors ${where} ORDER BY name`, where.params);
}

export const statistics = () => one(`SELECT COUNT(*) totalDepartments, CAST(COALESCE(SUM(status = 'Active'), 0) AS SIGNED) activeDepartments,
  COALESCE(SUM(staffCount), 0) totalStaff, COALESCE(SUM(services), 0) totalServices FROM departments`);
