import { randomUUID } from 'crypto';
import { insert, one, rows, run } from '../config/database';
import { toDate } from '../utils/dates';
import { forUpdate, requireFields, type Fields } from '../utils/fields';
import { notFound, paging, text, type Query } from '../utils/http';
import { Where } from '../utils/where';

const FIELDS: Fields = {
  status: { keepOnEmpty: true }, fromDepartment: { keepOnEmpty: true }, fromRoom: {}, fromBed: {}, toDepartment: { keepOnEmpty: true },
  toRoom: {}, toBed: {}, reason: {}, transferBy: {}, notes: {}, transferDate: { type: 'date', keepOnEmpty: true },
};
const FIRST_NUMBER = 2405200;

/** The screens send labels such as "All Status" when no filter is chosen. */
const chosen = (value: unknown, all: string) => (text(value) === all ? '' : text(value));

export async function list(query: Query) {
  const { page, limit, offset } = paging(query);
  const where = new Where()
    .search(['patientName', 'patientUhid', 'ipdNo', 'transferId'], query.search)
    .equals('status', chosen(query.status, 'All Status'))
    .equals('fromDepartment', chosen(query.fromDept, 'All Departments'))
    .equals('toDepartment', chosen(query.toDept, 'All Departments'));
  if (text(query.fromDate)) where.add('DATE(transferDate) >= ?', text(query.fromDate));
  if (text(query.toDate)) where.add('DATE(transferDate) <= ?', text(query.toDate));
  const [transfers, count] = await Promise.all([
    rows(`SELECT * FROM patient_transfers ${where} ORDER BY createdAt DESC LIMIT ? OFFSET ?`, [...where.params, limit, offset]),
    one(`SELECT COUNT(*) total FROM patient_transfers ${where}`, where.params),
  ]);
  return { transfers, total: count.total, page, limit };
}

/** Accepts the internal id or the printed number (TRF...). */
export async function get(id: string) {
  const transfer = await one('SELECT * FROM patient_transfers WHERE id = ? OR transferId = ?', [id, id]);
  if (!transfer) throw notFound('Transfer not found');
  return transfer;
}

export async function create(body: any = {}) {
  requireFields(body, ['patientName', 'fromDepartment', 'toDepartment'], 'patientName, fromDepartment and toDepartment are required');
  const id = randomUUID();
  const now = new Date();
  const optional = Object.fromEntries(['patientId', 'patientUhid', 'ipdNo', 'fromRoom', 'fromBed', 'toRoom', 'toBed', 'reason', 'transferBy', 'notes']
    .map((name) => [name, body[name] || null]));
  for (let attempt = 1; ; attempt++) {
    const last = await one("SELECT MAX(CAST(SUBSTRING(transferId, 4) AS UNSIGNED)) number FROM patient_transfers WHERE transferId LIKE 'TRF%'");
    try {
      await insert('patient_transfers', {
        id, transferId: `TRF${last.number ? Number(last.number) + 1 : FIRST_NUMBER}`, patientName: body.patientName,
        fromDepartment: body.fromDepartment, toDepartment: body.toDepartment, ...optional,
        status: 'Pending', transferDate: toDate(body.transferDate, 'transferDate') ?? now, createdAt: now, updatedAt: now,
      });
      return get(id);
    } catch (error: any) {
      // Two transfers saved at the same moment picked the same number: take the next one.
      if (error?.code !== 'ER_DUP_ENTRY' || attempt === 5) throw error;
    }
  }
}

export async function update(id: string, body: any = {}) {
  const { id: rowId } = await get(id);
  const changes = forUpdate(FIELDS, body);
  if (changes.status === 'Completed') changes.completedDate = new Date();
  await run('UPDATE patient_transfers SET ? WHERE id = ?', [{ ...changes, updatedAt: new Date() }, rowId]);
  return get(rowId);
}

export async function remove(id: string) {
  await run('DELETE FROM patient_transfers WHERE id = ? OR transferId = ?', [id, id]);
  return { message: 'Transfer deleted' };
}
