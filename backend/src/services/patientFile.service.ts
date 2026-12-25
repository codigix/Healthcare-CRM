import { one, rows } from '../config/database';
import { paging, type Query } from '../utils/http';
import { Where } from '../utils/where';

export async function consents(query: Query) {
  const { limit, offset } = paging(query, 25);
  const from = 'FROM consent_forms c JOIN patients p ON p.id = c.patientId';
  const where = new Where().equals('p.id', query.patientId).search(['c.formId', 'c.formName', 'p.name'], query.search);
  const [forms, count] = await Promise.all([
    rows(`SELECT c.*, p.name patientName, p.id patientUHID ${from} ${where} ORDER BY c.createdAt DESC LIMIT ? OFFSET ?`, [...where.params, limit, offset]),
    one(`SELECT COUNT(*) total ${from} ${where}`, where.params),
  ]);
  return { success: true, forms, total: count.total };
}

export const consentAudit = async (id: string) =>
  ({ success: true, logs: await rows('SELECT * FROM consent_audit_logs WHERE consentFormId = ? ORDER BY timestamp', [id]) });

export async function documents(query: Query) {
  const { limit, offset } = paging(query, 25);
  const from = 'FROM patient_documents d JOIN patients p ON p.id = d.patientId';
  const where = new Where().equals('p.id', query.patientId).equals('d.documentType', query.type).equals('d.status', query.status)
    .search(['d.documentType', 'd.fileName', 'p.name'], query.search);
  const [found, count] = await Promise.all([
    rows(`SELECT d.*, p.name patientName, p.id patientUHID, p.gender patientGender, p.dob patientDob ${from} ${where}
      ORDER BY d.createdAt DESC LIMIT ? OFFSET ?`, [...where.params, limit, offset]),
    one(`SELECT COUNT(*) total ${from} ${where}`, where.params),
  ]);
  return { success: true, documents: found, total: count.total };
}
