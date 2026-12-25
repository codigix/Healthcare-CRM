import { one, rows } from '../config/database';
import { paging, text, type Query } from '../utils/http';
import { Where } from '../utils/where';
import { createCrud } from './crud.service';

const crud = createCrud({
  table: 'attendance', label: 'Attendance record', listKey: 'attendance',
  fields: {
    staffId: { createOnly: true }, date: { type: 'date', createOnly: true, default: () => new Date() }, status: { keepOnEmpty: true, default: 'Present' },
    checkIn: { type: 'date', keepOnEmpty: true }, checkOut: { type: 'date', keepOnEmpty: true }, hours: { type: 'number', default: 0 },
  },
  deleteIsForgiving: true,
});
export const { get, create, update, remove } = crud;

export async function list(query: Query) {
  const { page, limit, offset } = paging(query);
  const where = new Where().equals('a.staffId', query.staffId).equals('a.status', query.status);
  if (text(query.date)) where.add('DATE(a.date) = ?', text(query.date));
  const [attendance, count] = await Promise.all([
    rows(`SELECT a.*, s.firstName, s.lastName, s.email, s.department FROM attendance a LEFT JOIN staff s ON s.id = a.staffId
      ${where} ORDER BY a.date DESC LIMIT ? OFFSET ?`, [...where.params, limit, offset]),
    one(`SELECT COUNT(*) total FROM attendance a ${where}`, where.params),
  ]);
  return {
    attendance: attendance.map((a) => ({
      ...a, staff: { id: a.staffId, firstName: a.firstName, lastName: a.lastName, email: a.email, department: a.department },
    })),
    total: count.total, page, limit,
  };
}
