import { randomUUID } from 'crypto';
import { insert, one, rows, run } from '../config/database';
import { forUpdate, requireFields, type Fields } from '../utils/fields';
import { notFound, paging, type Query } from '../utils/http';

const FIELDS: Fields = { patientId: {}, provider: {}, policyNumber: {}, type: {}, amount: { type: 'number' }, status: {}, notes: {} };
const SELECT = 'SELECT c.*, p.name patientName FROM insurance_claims c LEFT JOIN patients p ON p.id = c.patientId';
const shape = ({ patientName, ...claim }: any) =>
  ({ ...claim, amount: Number(claim.amount), patient: { id: claim.patientId, name: patientName || null } });

export async function list(query: Query) {
  const { page, limit, offset } = paging(query, 100);
  const [claims, count] = await Promise.all([
    rows(`${SELECT} ORDER BY c.createdAt DESC LIMIT ? OFFSET ?`, [limit, offset]),
    one('SELECT COUNT(*) total FROM insurance_claims'),
  ]);
  return { claims: claims.map(shape), total: count.total, page, limit };
}

export async function get(id: string) {
  const claim = await one(`${SELECT} WHERE c.id = ?`, [id]);
  if (!claim) throw notFound('Insurance claim not found');
  return shape(claim);
}

export async function create(body: any = {}) {
  requireFields(body, ['patientId'], 'patientId is required');
  const id = randomUUID();
  const now = new Date();
  const status = body.status || 'Pending';
  await insert('insurance_claims', {
    id, amount: 0, ...forUpdate(FIELDS, body), status, submittedDate: status === 'Draft' ? null : now, createdAt: now, updatedAt: now,
  });
  return get(id);
}

export async function update(id: string, body: any = {}) {
  const changes = forUpdate(FIELDS, body);
  if (Object.keys(changes).length) await run('UPDATE insurance_claims SET ? WHERE id = ?', [{ ...changes, updatedAt: new Date() }, id]);
  return get(id);
}

export async function remove(id: string) {
  await run('DELETE FROM insurance_claims WHERE id = ?', [id]);
  return { message: 'Insurance claim deleted' };
}

export async function statistics() {
  const s = await one(`SELECT COUNT(*) total, COALESCE(SUM(IF(status IN ('Approved', 'Settlement Received'), amount, 0)), 0) approvedAmount,
    COALESCE(SUM(status IN ('Pending', 'Under Review', 'Submitted')), 0) pending,
    COALESCE(SUM(status IN ('Approved', 'Settlement Received')), 0) approved FROM insurance_claims`);
  return {
    totalClaims: s.total, approvedAmount: Number(s.approvedAmount), pendingClaims: Number(s.pending),
    successRate: s.total ? ((Number(s.approved) / s.total) * 100).toFixed(1) : '0.0',
  };
}
