import { randomUUID } from 'crypto';
import { insert, one, rows, run } from '../config/database';
import { forCreate, forUpdate, requireFields, type Fields } from '../utils/fields';
import { HttpError, notFound, paging, type Query } from '../utils/http';
import { Where } from '../utils/where';

/** One table with the usual list / get / create / update / delete. See models/resources.ts. */
export interface Resource {
  table: string;
  label: string;
  /** Name of the array in the list answer; without it the answer is the array itself. */
  listKey?: string;
  fields: Fields;
  required?: string[];
  requiredMessage?: string;
  duplicateMessage?: string;
  search?: string[];
  filters?: string[];
  orderBy?: string;
  /** Deleting something that is already gone counts as success. */
  deleteIsForgiving?: boolean;
  /** Adds PATCH /:id/status. */
  statusEndpoint?: boolean;
}

type Body = Record<string, unknown>;

export function createCrud(resource: Resource) {
  const { table, label, listKey, fields, orderBy = 'createdAt DESC' } = resource;

  const get = async (id: string) => {
    const row = await one('SELECT * FROM ?? WHERE id = ?', [table, id]);
    if (!row) throw notFound(`${label} not found`);
    return row;
  };

  const withDuplicateMessage = async (save: Promise<unknown>) => {
    try {
      await save;
    } catch (error: any) {
      if (error?.code === 'ER_DUP_ENTRY' && resource.duplicateMessage) throw new HttpError(400, resource.duplicateMessage);
      throw error;
    }
  };

  return {
    get,

    async list(query: Query) {
      const { page, limit, offset } = paging(query);
      const where = new Where();
      for (const column of resource.filters ?? []) where.equals(column, query[column]);
      where.search(resource.search ?? [], resource.search && query.search);
      const [items, count] = await Promise.all([
        rows(`SELECT * FROM ${table} ${where} ORDER BY ${orderBy} LIMIT ? OFFSET ?`, [...where.params, limit, offset]),
        one(`SELECT COUNT(*) total FROM ${table} ${where}`, where.params),
      ]);
      return listKey ? { [listKey]: items, total: count.total as number, page, limit } : items;
    },

    async create(body: Body = {}) {
      if (resource.required) requireFields(body, resource.required, resource.requiredMessage);
      const id = randomUUID();
      const now = new Date();
      await withDuplicateMessage(insert(table, { id, ...forCreate(fields, body), createdAt: now, updatedAt: now }));
      return get(id);
    },

    async update(id: string, body: Body = {}) {
      const changes = forUpdate(fields, body);
      if (!Object.keys(changes).length) throw new HttpError(400, 'No fields to update');
      await withDuplicateMessage(run('UPDATE ?? SET ?, updatedAt = ? WHERE id = ?', [table, changes, new Date(), id]));
      return get(id);
    },

    async setStatus(id: string, body: Body = {}) {
      if (!body.status) throw new HttpError(400, 'Status is required');
      await run('UPDATE ?? SET status = ?, updatedAt = ? WHERE id = ?', [table, body.status, new Date(), id]);
      return get(id);
    },

    async remove(id: string) {
      const deleted = await run('DELETE FROM ?? WHERE id = ?', [table, id]);
      if (!deleted && !resource.deleteIsForgiving) throw notFound(`${label} not found`);
      return { message: `${label} deleted successfully` };
    },
  };
}
export type Crud = ReturnType<typeof createCrud>;
