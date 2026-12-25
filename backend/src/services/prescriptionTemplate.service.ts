import { randomUUID } from 'crypto';
import { insert, one, rows, run } from '../config/database';
import { notFound, paging, type Query } from '../utils/http';
import { Where } from '../utils/where';

const values = ({ name, category, medicines, medications }: any) =>
  ({ name: name ?? null, category: category ?? null, medications: JSON.stringify(medicines || medications || []) });

export async function list(query: Query) {
  const { page, limit, offset } = paging(query);
  const where = new Where().search(['name'], query.search);
  const [templates, count] = await Promise.all([
    rows(`SELECT * FROM prescription_templates ${where} ORDER BY createdAt DESC LIMIT ? OFFSET ?`, [...where.params, limit, offset]),
    one(`SELECT COUNT(*) total FROM prescription_templates ${where}`, where.params),
  ]);
  return { templates, total: count.total, page, limit };
}

export async function get(id: string) {
  const template = await one('SELECT * FROM prescription_templates WHERE id = ?', [id]);
  if (!template) throw notFound('Template not found');
  return template;
}

export async function create(body: any = {}, userId: string) {
  const id = randomUUID();
  const now = new Date();
  await insert('prescription_templates', { id, ...values(body), createdBy: userId, createdAt: now, updatedAt: now });
  return get(id);
}

export async function update(id: string, body: any = {}) {
  await run('UPDATE prescription_templates SET ? WHERE id = ?', [{ ...values(body), updatedAt: new Date() }, id]);
  return get(id);
}

export const use = async (id: string) => ({ message: 'Template usage recorded', template: await get(id) });

export async function remove(id: string) {
  await run('DELETE FROM prescription_templates WHERE id = ?', [id]);
  return { message: 'Template deleted' };
}
