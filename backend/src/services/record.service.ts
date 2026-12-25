import { one, rows } from '../config/database';
import { paging, text, type Query } from '../utils/http';
import { Where } from '../utils/where';
import { createCrud } from './crud.service';

const crud = createCrud({
  table: 'records', label: 'Record', listKey: 'records',
  fields: {
    type: { keepOnEmpty: true }, patientName: { keepOnEmpty: true }, date: { type: 'date', keepOnEmpty: true }, details: {},
    status: { keepOnEmpty: true, default: 'Active' },
  },
  required: ['type', 'patientName', 'date'], requiredMessage: 'Missing required fields',
});
export const { get, create, update, setStatus, remove } = crud;

/** Admission requests keep their links (doctor, patient, appointment) inside the details text. */
function withLinks(record: any) {
  let links: any = {};
  if (record.details?.startsWith('{')) {
    try { links = JSON.parse(record.details); } catch { /* plain text that happens to start with "{" */ }
  }
  return {
    ...record,
    doctorName: links.attendingDoctorName || links.doctorName || 'Unassigned',
    patientId: links.patientId || null,
    doctorId: links.attendingDoctorId || links.doctorId || null,
    appointmentId: links.appointmentId || null,
  };
}

export async function list(query: Query) {
  const { page, limit, offset } = paging(query);
  const where = new Where().equals('type', query.type).search(['patientName', 'details'], query.search);
  if (text(query.appointmentId)) where.add('details LIKE ?', `%"appointmentId":"${text(query.appointmentId)}"%`);
  const [records, count] = await Promise.all([
    rows(`SELECT * FROM records ${where} ORDER BY createdAt DESC LIMIT ? OFFSET ?`, [...where.params, limit, offset]),
    one(`SELECT COUNT(*) total FROM records ${where}`, where.params),
  ]);
  return { records: records.map(withLinks), total: count.total, page, limit };
}
