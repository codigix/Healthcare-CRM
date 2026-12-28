import { one, rows, type Db } from '../config/database';
import { HttpError, notFound } from './http';

/**
 * Locks the row and refuses to delete it while other records belong to it: the foreign keys would silently delete those too.
 * `links`: [table, its column, what to call one of them].
 */
export async function lockUnused(table: string, id: string, what: string, links: [string, string, string][], advice: string, db: Db) {
  const row = await one('SELECT * FROM ?? WHERE id = ? FOR UPDATE', [table, id], db);
  if (!row) throw notFound(`${what} not found`);
  const found: string[] = [];
  for (const [child, column, name] of links) {
    const [{ n }] = await rows('SELECT COUNT(*) n FROM ?? WHERE ?? = ?', [child, column, id], db);
    if (n) found.push(`${n} ${name}(s)`);
  }
  if (found.length) throw new HttpError(409, `This ${what.toLowerCase()} has ${found.join(', ')}. ${advice}`);
  return row;
}
