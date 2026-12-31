import { format, type PoolConnection } from 'mysql2/promise';
import { closePools, readRows, rows as query, snapshot, transaction } from '../config/database';
import { CannotStore, equal, fromDatabase, keyOf, MODULES, SHARED, settle, tables, tablesOf, toDocument, toRows, UNIQUE, type Row, type Rows } from '../models/storeMapping';
import { badRequest, notFound } from '../utils/http';
import { oneBedOnePatient } from './bedGuard';

/**
 * Shared data of the browser modules, kept in the MySQL tables of docs/json-to-mysql.
 * Browsers load a module as one document { version, updatedAt, data: { ...collections } }, send each change as a patch and
 * ask for the versions every few seconds. Patches are merged record by record, so people working on different records
 * never overwrite each other. Only the rows that changed are written.
 *
 * Every save locks the module's row in store_versions, so several server processes can work at the same time. A process
 * keeps the last document it saw and reads the tables again as soon as the version differs. After changing these tables
 * by hand, raise the version: UPDATE store_versions SET version = version + 1 WHERE module = '...'.
 *
 * shortcut: a save compares the whole module in memory; load only the touched records once a module passes ~50,000 rows.
 */
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

type Data = Record<string, any>;
export interface Document { version: number; updatedAt: string; data: Data | null }
interface Loaded { document: Document; rows: Rows }
export type Op =
  | { t: 'set'; k: string; v: any }
  | { t: 'drop'; k: string }
  | { t: 'rows'; k: string; up: any[]; del: (string | number)[] }
  | { t: 'keys'; k: string; up: Data; del: string[] };

const isObject = (v: unknown): v is Data => v !== null && typeof v === 'object' && !Array.isArray(v);
const cache = new Map<string, Loaded>();
const loading = new Map<string, Promise<Loaded>>();

export function isValidPatch(ops: unknown): ops is Op[] {
  return Array.isArray(ops) && ops.every((op) => {
    if (!isObject(op) || typeof op.k !== 'string' || FORBIDDEN_KEYS.has(op.k)) return false;
    if (op.t === 'set' || op.t === 'drop') return true;
    if (!Array.isArray(op.del)) return false;
    if (op.t === 'rows') return Array.isArray(op.up) && op.up.every((row: any) => isObject(row) && ['string', 'number'].includes(typeof row.id));
    return op.t === 'keys' && isObject(op.up) && !Object.keys(op.up).some((key) => FORBIDDEN_KEYS.has(key));
  });
}

/** Rows are matched by id; rows without an id are left exactly as they are. */
function mergeRows(current: unknown, op: Extract<Op, { t: 'rows' }>) {
  const removed = new Set(op.del.map(String));
  const merged = (Array.isArray(current) ? current : []).filter((row) => !removed.has(String(row?.id)));
  const position = new Map(merged.map((row, index) => [String(row?.id), index]));
  for (const row of op.up) {
    const index = position.get(String(row.id)) ?? merged.length;
    position.set(String(row.id), index);
    merged[index] = row;
  }
  return merged;
}

function mergeKeys(current: unknown, op: Extract<Op, { t: 'keys' }>) {
  const merged: Data = isObject(current) ? { ...current } : {};
  for (const key of op.del) delete merged[key];
  for (const [key, value] of Object.entries(op.up)) {
    // Document numbers only go up, so a number is never given out twice.
    const isCounter = op.k === 'counters' && typeof value === 'number' && typeof merged[key] === 'number';
    merged[key] = isCounter ? Math.max(value, merged[key]) : value;
  }
  return merged;
}

/** Must give the same result as applyOps in frontend/src/data/serverStore.ts. */
export function applyPatch(data: Data, ops: Op[]): Data {
  const result = { ...data };
  for (const op of ops) {
    if (op.t === 'set') result[op.k] = op.v;
    else if (op.t === 'drop') delete result[op.k];
    else result[op.k] = op.t === 'rows' ? mergeRows(result[op.k], op) : mergeKeys(result[op.k], op);
  }
  return result;
}

// ---------------------------------------------------------------- MySQL
const VERSION = 'SELECT version, updatedAt FROM store_versions WHERE module = ?';

// Dates as text: they are stored in UTC and must not be shifted.
const selects = (module: string) => tablesOf[module].map((table) => format(`SELECT * FROM ??${SHARED.includes(table) ? ' WHERE module = ?' : ''}`, [table, module]));

function assemble(module: string, version: number, updatedAt: string, found: any[][]): Loaded {
  const rows: Rows = Object.fromEntries(tablesOf[module].map((table, i) => [table, found[i].map((row) => fromDatabase(table, row))]));
  return { rows, document: { version, updatedAt, data: version > 0 ? toDocument(module, rows) : null } };
}

/** Reads a module inside the transaction of a save. */
async function load(module: string, version: number, updatedAt: string, db: PoolConnection): Promise<Loaded> {
  const known = cache.get(module);
  if (known && known.document.version === version) return known;
  const found: any[][] = [];
  for (const sql of selects(module)) found.push((await db.query<any[]>({ sql, dateStrings: true } as any))[0]);
  return assemble(module, version, updatedAt, found);
}

const toIso = (v: Date | null | undefined) => v?.toISOString() ?? '';

async function current(module: string): Promise<Loaded> {
  if (!MODULES.includes(module)) throw notFound(`Unknown data module: ${module}`);
  const [saved] = await readRows(VERSION, [module]);
  const known = cache.get(module);
  if (known && known.document.version === (saved?.version ?? 0)) return known;
  const busy = loading.get(module);
  if (busy) return busy;
  const work = snapshot([format(VERSION, [module]), ...selects(module)]).then(([[now], ...found]) => (
    assemble(module, now?.version ?? 0, now?.updatedAt ? `${now.updatedAt.replace(' ', 'T')}Z` : '', found)
  )).then((loaded) => { remember(module, loaded); return loaded; }).finally(() => loading.delete(module));
  loading.set(module, work);
  return work;
}

function remember(module: string, loaded: Loaded) {
  const known = cache.get(module);
  if (!known || known.document.version <= loaded.document.version) cache.set(module, loaded);
}

export interface Changes { table: string; remove: Row[]; update: { row: Row; columns: string[] }[]; add: Row[] }

/** The difference between two sets of rows. */
export function compare(before: Rows, after: Rows): Changes[] {
  return Object.keys(after).map((table) => {
    const old = new Map(before[table].map((row) => [keyOf(table, row), row]));
    const change: Changes = { table, remove: [], update: [], add: [] };
    for (const row of after[table]) {
      const key = keyOf(table, row);
      const was = old.get(key);
      old.delete(key);
      if (!was) { change.add.push(row); continue; }
      // The content of a stored file is identified by its checksum, which is compared as well.
      const columns = Object.keys(tables[table].cols).filter((c) => c !== 'content' && was[c] !== row[c]);
      if (columns.length) change.update.push({ row, columns });
    }
    change.remove = [...old.values()];
    return change;
  }).filter((c) => c.remove.length || c.update.length || c.add.length);
}

async function write(changes: Changes[], db: PoolConnection) {
  const whereKey = (table: string) => tables[table].pk.map(() => '?? <=> ?').join(' AND ');
  const keyValues = (table: string, row: Row) => tables[table].pk.flatMap((c) => [c, row[c]]);
  const expectOne = (result: any, table: string) => {
    if (result.affectedRows !== 1) throw new Error(`"${table}" was changed outside the application; the data is loaded again`);
  };
  // Tables point to each other in circles, so no order of writing satisfies MySQL's own check halfway.
  // toRows() has already made sure that every link leads to a record; this also stops MySQL from deleting along links.
  await db.query('SET SESSION foreign_key_checks = 0');
  try {
    for (const { table, remove } of changes) for (const row of remove) expectOne((await db.query(`DELETE FROM ?? WHERE ${whereKey(table)}`, [table, ...keyValues(table, row)]))[0], table);
    // A number may move from one record to another: free all changed numbers before giving them out again.
    for (const { table, update } of changes) {
      for (const [, column] of UNIQUE.filter(([name]) => name === table)) {
        for (const { row, columns } of update) if (columns.includes(column)) await db.query(`UPDATE ?? SET ?? = NULL WHERE ${whereKey(table)}`, [table, column, ...keyValues(table, row)]);
      }
    }
    for (const { table, update } of changes) {
      for (const { row, columns } of update) {
        const values = Object.fromEntries(columns.map((c) => [c, row[c]]));
        expectOne((await db.query(`UPDATE ?? SET ? WHERE ${whereKey(table)}`, [table, values, ...keyValues(table, row)]))[0], table);
      }
    }
    for (const { table, add } of changes) {
      const columns = Object.keys(tables[table].cols);
      const size = table === 'stored_files' ? 1 : 200;
      for (let i = 0; i < add.length; i += size) await db.query('INSERT INTO ?? (??) VALUES ?', [table, columns, add.slice(i, i + size).map((row) => columns.map((c) => row[c]))]);
    }
  } finally {
    await db.query('SET SESSION foreign_key_checks = 1').catch(() => db.destroy());
  }
}

/** Saves what `change` makes of the current document. Everything is saved together, or nothing is. */
async function save(module: string, change: (now: Document, rows: Rows) => Data | null): Promise<{ before: Document; after: Document }> {
  if (!MODULES.includes(module)) throw notFound(`Unknown data module: ${module}`);
  try {
    const { before, loaded } = await transaction(async (db) => {
      let [locked] = await query(`${VERSION} FOR UPDATE`, [module], db);
      if (!locked) {
        await db.query('INSERT IGNORE INTO store_versions (module, version) VALUES (?, 0)', [module]);
        [locked] = await query(`${VERSION} FOR UPDATE`, [module], db);
      }
      const now = await load(module, locked.version ?? 0, toIso(locked.updatedAt), db);
      const wanted = change(now.document, now.rows);
      if (!wanted) return { before: now.document, loaded: now };
      const rows = toRows(module, wanted, now.rows);
      const data = settle(module, wanted, rows);
      await write(compare(now.rows, rows), db);
      const version = now.document.version + 1;
      const at = new Date();
      await db.query('UPDATE store_versions SET version = ?, updatedAt = ? WHERE module = ?', [version, at, module]);
      return { before: now.document, loaded: { rows, document: { version, updatedAt: at.toISOString(), data } } };
    });
    remember(module, loaded);
    return { before, after: loaded.document };
  } catch (error) {
    cache.delete(module);
    if (error instanceof CannotStore) throw badRequest(error.message);
    throw error;
  }
}

// ---------------------------------------------------------------- what the browsers use
export async function versions(): Promise<Record<string, number>> {
  const saved = await readRows('SELECT module, version FROM store_versions');
  return Object.fromEntries(MODULES.map((module) => [module, saved.find((s) => s.module === module)?.version ?? 0]));
}

export const read = async (module: string): Promise<Document> => (await current(module)).document;

/** The first save of a module. When someone else was faster, their document is returned instead (conflict). */
export async function initialise(module: string, data: unknown): Promise<{ conflict: Document } | { version: number; data?: Data }> {
  let taken = false;
  const { after } = await save(module, (now) => {
    taken = Boolean(now.data);
    if (taken) return null;
    if (!isObject(data)) throw badRequest('data must be a JSON object');
    return data;
  });
  return taken ? { conflict: after } : { version: after.version };
}

/** `check` may refuse the changes, or correct them, looking at the data as it is now. */
export async function patch(module: string, body: any, check: (ops: Op[], now: Data) => Op[] = (ops) => ops): Promise<{ conflict: Document } | { version: number; data?: Data }> {
  const { baseVersion, ops } = body ?? {};
  if (!MODULES.includes(module)) throw notFound(`Unknown data module: ${module}`);
  if (typeof baseVersion !== 'number' || !isValidPatch(ops)) throw badRequest('Expected { baseVersion: number, ops: [...] }');
  let missing = false;
  let corrected = false;
  const { before, after } = await save(module, (now) => {
    missing = !now.data;
    if (!now.data) return null;
    const merged = applyPatch(now.data, check(ops, now.data));
    const wanted = module === 'hospital-admin' ? oneBedOnePatient(now.data, merged) : merged;
    corrected = wanted !== merged;
    return wanted;
  });
  if (missing) return { conflict: after };
  // Someone else saved in between, or a bed was corrected: send the merged document so the browser shows that too.
  return baseVersion === before.version && !corrected ? { version: after.version } : { version: after.version, data: after.data! };
}

/**
 * For scripts/import-store.ts: compares a document with the database and, when `approve` agrees, saves it as it is.
 */
export async function importDocument(module: string, document: Document, approve: (stored: Data | null, changes: Changes[]) => boolean) {
  return transaction(async (db) => {
    await db.query('INSERT IGNORE INTO store_versions (module, version) VALUES (?, 0)', [module]);
    const [locked] = await query(`${VERSION} FOR UPDATE`, [module], db);
    const now = await load(module, locked.version ?? 0, toIso(locked.updatedAt), db);
    const rows = toRows(module, document.data!, now.rows);
    const changes = compare(now.rows, rows);
    if (!approve(now.document.data, changes)) { await db.rollback(); return changes; }
    await write(changes, db);
    // Read again from MySQL before the commit: this is the proof that nothing was lost.
    cache.delete(module);
    const back = await load(module, document.version, document.updatedAt, db);
    const expected = settle(module, document.data!, rows);
    const wrong = Object.keys(expected).filter((name) => !equal(expected[name], back.document.data![name]));
    if (wrong.length) throw new Error(`${module}: ${wrong.join(', ')} read back from MySQL differ from the file. Nothing was saved.`);
    await db.query('UPDATE store_versions SET version = ?, updatedAt = ? WHERE module = ?', [Math.max(document.version, locked.version ?? 0), new Date(document.updatedAt), module]);
    return changes;
  });
}

export const close = () => closePools();
