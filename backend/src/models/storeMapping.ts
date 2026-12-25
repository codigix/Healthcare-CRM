import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';

/**
 * Translates the documents of the browser modules to rows of their MySQL tables, and back.
 *
 * Which field goes to which column is described in scripts/json-to-mysql/mapping.json (see docs/json-to-mysql).
 * A value that has no column, or does not fit its column exactly (an unknown field, a text where a date belongs, a link
 * to a deleted record), is kept in the record's `extra` column. So what is read back always equals what was saved.
 */
type Data = Record<string, any>;
export type Row = Record<string, any>;
export type Rows = Record<string, Row[]>;
interface Rule { k: string; t: string; c: string; y: string; n?: 1 }
type Link = [table: string, columns: string[], target: string, targetColumns: string[], kind: 'in' | 'own' | 'cross'];
type Step = string | number;
/** [path] removes, [path, value] sets, [path, 0, keys] puts the keys of an object in this order. */
type Exact = [Step[]] | [Step[], any] | [Step[], 0, string[]];

const mapping: {
  collections: Record<string, string>;
  tables: Record<string, { pk: string[]; cols: Record<string, string> }>;
  links: Link[];
  paths: Record<string, Rule>;
} = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'scripts', 'json-to-mysql', 'mapping.json'), 'utf8'));

export const { tables } = mapping;
export const MODULES = ['hospital-admin', 'hr', 'inventory', 'finance', 'pharmacy'];
/** Tables used by several modules: their rows carry the module's name. */
export const SHARED = ['record_logs', 'document_counters'];
const DICTIONARIES: Record<string, string[]> = { hr: ['settings'], pharmacy: ['links', 'meta', 'grnMoves'] };
const DICTIONARY_TABLES: Record<string, string[]> = { hr: ['hr_settings'], pharmacy: ['pharmacy_medicine_settings', 'pharmacy_grn_moves', 'pharmacy_grn_move_items'] };

const collectionsOf = Object.fromEntries(MODULES.map((module) => [module, Object.entries(mapping.collections)
  .filter(([key]) => key.startsWith(`${module}.`)).map(([key, table]) => ({ key, name: key.slice(module.length + 1), table }))]));

const usesFiles = (module: string) => Object.entries(mapping.paths).some(([key, rule]) => rule.k === 'file' && key.startsWith(`${module}.`));
export const tablesOf: Record<string, string[]> = Object.fromEntries(MODULES.map((module) => [module, [...new Set([
  ...(usesFiles(module) ? ['stored_files'] : []),
  ...collectionsOf[module].map((c) => c.table),
  ...Object.entries(mapping.paths).filter(([key, rule]) => rule.t && key.startsWith(`${module}.`)).map(([, rule]) => rule.t),
  ...(DICTIONARY_TABLES[module] ?? []), ...SHARED,
])]]));

const children: Record<string, string[]> = {};
for (const key of Object.keys(mapping.paths)) {
  const parent = key.match(/^(.*)\.([^.]+)$/);
  if (parent && !key.endsWith('[]') && !key.endsWith('<key>')) (children[parent[1]] ??= []).push(parent[2]);
}

const isObject = (v: unknown): v is Data => v !== null && typeof v === 'object' && !Array.isArray(v);
const sha256 = (v: string | Buffer) => createHash('sha256').update(v).digest('hex');
const sorted = (v: any): any => (Array.isArray(v) ? v.map(sorted) : isObject(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v);
/** MySQL keeps the keys of JSON in its own order, so both sides are compared in alphabetical order. */
const toJson = (v: unknown) => JSON.stringify(sorted(v));
export const equal = (a: unknown, b: unknown) => a === b || toJson(a) === toJson(b);
export const keyOf = (table: string, row: Row) => tables[table].pk.map((c) => row[c]).join('\u0000');

// ---------------------------------------------------------------- values
/** The value as its column can hold it; null when it cannot hold anything like it. */
function toColumn(v: any, type: string, emptyIsNull?: 1): any {
  if (v === undefined || v === null || (v === '' && (emptyIsNull || !/CHAR|TEXT|JSON/.test(type)))) return null;
  if (type === 'JSON') return toJson(v);
  if (/CHAR|TEXT/.test(type)) {
    if (typeof v !== 'string') return null;
    return type === 'TEXT' ? (Buffer.byteLength(v) > 65_535 ? [...v].slice(0, 16_000).join('') : v) : [...v].slice(0, Number(type.match(/\d+/)![0])).join('');
  }
  if (type === 'TINYINT(1)') return typeof v === 'boolean' ? Number(v) : null;
  if (type.startsWith('DATE')) {
    const date = typeof v === 'string' ? new Date(v) : new Date(NaN);
    if (Number.isNaN(date.getTime()) || !/^\d{4}-/.test(v)) return null;
    const iso = date.toISOString();
    return type === 'DATE' ? (iso.slice(0, 10) === v ? v : null) : iso === v ? iso.slice(0, 23).replace('T', ' ') : null;
  }
  const number = typeof v === 'number' || typeof v === 'string' ? Number(v) : NaN;
  if (!Number.isFinite(number)) return null;
  if (type === 'DOUBLE') return number;
  const [digits, scale] = type.startsWith('DECIMAL') ? type.match(/\d+/g)!.map(Number) : [type === 'TINYINT' ? 2 : 9, 0];
  const rounded = Number(number.toFixed(scale));
  return Math.abs(rounded) < 10 ** (digits - scale) ? rounded : null;
}

/** A row as mysql2 returns it (dates as text), with the types this file works with. */
export function fromDatabase(table: string, row: Row): Row {
  const result: Row = {};
  for (const [column, type] of Object.entries(tables[table].cols)) {
    const v = row[column] ?? null;
    if (v === null) result[column] = null;
    else if (type === 'JSON') result[column] = toJson(typeof v === 'string' ? JSON.parse(v) : v);
    else result[column] = /^(INT|TINYINT|DECIMAL|DOUBLE)/.test(type) ? Number(v) : v;
  }
  return result;
}

function fromColumn(v: any, type: string) {
  if (v === null || v === undefined) return undefined;
  if (type === 'TINYINT(1)') return Boolean(v);
  if (type === 'DATETIME(3)') return `${v.replace(' ', 'T')}Z`;
  return type === 'JSON' ? JSON.parse(v) : v;
}

// ---------------------------------------------------------------- document -> rows
interface Context { id: string; seq?: number; login?: Row }

function shred(module: string, data: Data): { rows: Rows; records: { key: string; record: Data; row: Row }[] } {
  const rows: Rows = Object.fromEntries(tablesOf[module].map((table) => [table, []]));
  const records: { key: string; record: Data; row: Row }[] = [];
  const files = new Set<string>();
  const put = (table: string, row: Row) => { rows[table].push(row); return row; };

  const storeFile = (v: unknown) => {
    const [, mimeType, base64] = (typeof v === 'string' && v.match(/^data:([^,]*);base64,(.*)$/s)) || [];
    if (base64 === undefined || mimeType.length > 191) return null;
    const content = Buffer.from(base64, 'base64');
    if (content.toString('base64') !== base64) return null;
    const id = sha256(v as string).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12}).*$/, '$1-$2-$3-$4-$5');
    if (!files.has(id)) put('stored_files', { id, sha256: sha256(content), mimeType, byteSize: content.length, content });
    files.add(id);
    return id;
  };

  function fill(source: unknown, at: string, row: Row, context: Context) {
    if (!isObject(source)) return;
    for (const [field, v] of Object.entries(source)) {
      const key = `${at}.${field}`;
      const rule = mapping.paths[key];
      if (!rule || v === null || v === undefined) continue;
      if (rule.k === 'scalar') row[rule.c] = toColumn(v, rule.y, rule.n);
      else if (rule.k === 'file') row[rule.c] = storeFile(v);
      else if (rule.k === 'login') (context.login ??= put(rule.t, { staffId: context.id }))[rule.c] = toColumn(v, rule.y, rule.n);
      else if (rule.k === 'obj') fill(v, key, row, context);
      else if (Array.isArray(v)) fillList(v, key, field, rule, context, at);
      else if (isObject(v)) fillObject(v, key, rule, context);
    }
  }

  function fillList(list: any[], key: string, field: string, rule: Rule, context: Context, at: string) {
    const only = mapping.paths[`${key}[]`];
    const snapshot = mapping.paths[`${key}[].<entry>`]?.k === 'snapshot';
    list.forEach((entry, seq) => {
      if (rule.k === 'log') {
        if (!isObject(entry)) return;
        const row = put('record_logs', { module: at.split('.')[0], listName: field, recordId: context.id, seq });
        const detail: Data = {};
        for (const [name, v] of Object.entries(entry)) {
          const column = mapping.paths[`${key}[].${name}`]?.c;
          if (!column || column === 'detail JSON') detail[name] = v;
          else row[column] = toColumn(v, tables.record_logs.cols[column]);
        }
        if (Object.keys(detail).length) row.detail = toJson(detail);
      } else if (rule.k === 'list') {
        const row = put(rule.t, { parentId: context.id, ...('lineSeq' in tables[rule.t].cols ? { lineSeq: context.seq } : {}), seq });
        if (only) row[only.c] = toColumn(entry, only.y, only.n);
        else if (snapshot) row.detail = toJson(entry);
        else fill(entry, `${key}[]`, row, { id: context.id, seq });
      }
    });
  }

  function fillObject(object: Data, key: string, rule: Rule, context: Context) {
    const only = mapping.paths[`${key}.<key>`];
    for (const [name, v] of Object.entries(object)) {
      if (rule.k === 'taxded') put(rule.t, { parentId: context.id, lineSeq: context.seq, name, amount: toColumn(v, 'DECIMAL(14,2)') });
      else if (rule.k === 'cells' && Array.isArray(v)) {
        v.forEach((shift, dayIndex) => put(rule.t, { rosterId: context.id, employeeId: name, dayIndex, shiftId: shift === 'OFF' ? null : toColumn(shift, 'VARCHAR(191)', 1), isOff: Number(shift === 'OFF') }));
      } else if (rule.k === 'dict') {
        const row = put(rule.t, { parentId: context.id, entryKey: name });
        if (only) row[only.c] = toColumn(v, only.y, only.n);
        else fill(v, `${key}.<key>`, row, context);
      }
    }
  }

  for (const { key, name, table } of collectionsOf[module]) {
    for (const record of data[name] ?? []) {
      const row = put(table, {});
      fill(record, `${key}[]`, row, { id: String(record.id) });
      row.id = String(record.id);
      records.push({ key, record, row });
    }
  }
  for (const [counterKey, value] of Object.entries(data.counters ?? {})) put('document_counters', { module, counterKey, value: toColumn(value, 'INT') });
  if (module === 'hr') for (const [section, value] of Object.entries(data.settings ?? {})) put('hr_settings', { section, data: toJson(value) });
  if (module === 'pharmacy') {
    const { links = {}, meta = {}, grnMoves = {} } = data;
    for (const medicineId of new Set([...Object.keys(links), ...Object.keys(meta)])) {
      const { schedule, mrp, rack, storage } = meta[medicineId] ?? {};
      put('pharmacy_medicine_settings', {
        medicineId, itemId: links[medicineId] || null, schedule: toColumn(schedule, 'VARCHAR(191)'), mrp: toColumn(mrp, 'DECIMAL(14,2)'),
        rack: toColumn(rack, 'VARCHAR(191)'), storage: toColumn(storage, 'VARCHAR(191)'),
      });
    }
    for (const [grnId, move] of Object.entries<Data>(grnMoves)) {
      put('pharmacy_grn_moves', { grnId, transferNo: move.transferNo, at: toColumn(move.at, 'DATETIME(3)'), by: move.by, qty: toColumn(move.qty, 'DECIMAL(14,4)') });
      (move.itemIds ?? []).forEach((itemId: string, seq: number) => put('pharmacy_grn_move_items', { grnId, seq, itemId }));
    }
  }
  return { rows, records };
}

// ---------------------------------------------------------------- rows -> document
function reader(module: string, rows: Rows) {
  const indexes = new Map<string, Map<string, Row[]>>();
  const find = (table: string, columns: string[], values: unknown[]) => {
    const name = `${table}:${columns}`;
    let index = indexes.get(name);
    if (!index) {
      indexes.set(name, index = new Map());
      for (const row of rows[table]) {
        const key = columns.map((c) => row[c]).join('\u0000');
        if (index.has(key)) index.get(key)!.push(row); else index.set(key, [row]);
      }
    }
    return index.get(values.join('\u0000')) ?? [];
  };
  const inOrder = (list: Row[]) => [...list].sort((a, b) => a.seq - b.seq);

  function read(at: string, row: Row, context: Context): Data {
    const result: Data = {};
    for (const field of children[at] ?? []) {
      const key = `${at}.${field}`;
      const v = readField(key, field, mapping.paths[key], row, context);
      if (v !== undefined) result[field] = v;
    }
    return result;
  }

  function readField(key: string, field: string, rule: Rule, row: Row, context: Context): any {
    const only = mapping.paths[`${key}[]`] ?? mapping.paths[`${key}.<key>`];
    switch (rule.k) {
      case 'scalar': return fromColumn(row[rule.c], rule.y);
      case 'file': {
        const [file] = row[rule.c] ? find('stored_files', ['id'], [row[rule.c]]) : [];
        return file && `data:${file.mimeType};base64,${file.content.toString('base64')}`;
      }
      case 'login': return fromColumn(find(rule.t, ['staffId'], [context.id])[0]?.[rule.c], rule.y);
      case 'obj': return read(key, row, context);
      case 'taxded': return Object.fromEntries(find(rule.t, ['parentId', 'lineSeq'], [context.id, context.seq]).map((r) => [r.name, r.amount]));
      case 'dict': return Object.fromEntries(find(rule.t, ['parentId'], [context.id])
        .map((r) => [r.entryKey, only ? fromColumn(r[only.c], only.y) : read(`${key}.<key>`, r, context)]));
      case 'cells': {
        const weeks: Data = {};
        for (const r of find(rule.t, ['rosterId'], [context.id])) (weeks[r.employeeId] ??= [])[r.dayIndex] = r.isOff ? 'OFF' : r.shiftId ?? '';
        return weeks;
      }
      case 'log': return inOrder(find('record_logs', ['module', 'listName', 'recordId'], [module, field, context.id])).map((r) => {
        const entry: Data = {};
        for (const name of children[`${key}[]`] ?? []) {
          const column = mapping.paths[`${key}[].${name}`].c;
          const v = column && column !== 'detail JSON' ? fromColumn(r[column], tables.record_logs.cols[column]) : undefined;
          if (v !== undefined) entry[name] = v;
        }
        return Object.assign(entry, r.detail ? JSON.parse(r.detail) : {});
      });
      case 'list': {
        const nested = 'lineSeq' in tables[rule.t].cols;
        const list = nested ? find(rule.t, ['parentId', 'lineSeq'], [context.id, context.seq]) : find(rule.t, ['parentId'], [context.id]);
        const snapshot = mapping.paths[`${key}[].<entry>`]?.k === 'snapshot';
        return inOrder(list).map((r) => {
          if (only) return fromColumn(r[only.c], only.y) ?? null;
          return snapshot ? JSON.parse(r.detail) : read(`${key}[]`, r, { id: context.id, seq: r.seq });
        });
      }
      default: return undefined;
    }
  }
  return (key: string, row: Row) => read(`${key}[]`, row, { id: row.id });
}

/** What has to change in `built` to make it exactly `original`. */
function exactChanges(built: any, original: any, at: Step[], rulePath: string, out: Exact[]) {
  if (Array.isArray(built) && Array.isArray(original) && built.length === original.length) {
    original.forEach((v, i) => exactChanges(built[i], v, [...at, i], `${rulePath}[]`, out));
  } else if (isObject(built) && isObject(original)) {
    const wanted = Object.keys(original);
    for (const name of Object.keys(built)) if (!(name in original)) out.push([[...at, name]]);
    for (const name of wanted) {
      if (name in built) exactChanges(built[name], original[name], [...at, name], `${rulePath}.${name}`, out);
      else out.push([[...at, name], original[name]]);
    }
    // The order of the lines of a payslip or tax breakdown is shown on screen.
    const present = Object.keys(built).filter((name) => name in original);
    const order = [...present, ...wanted.filter((name) => !(name in built))];
    if (['dict', 'taxded', 'cells'].includes(mapping.paths[rulePath]?.k) && order.join('\u0000') !== wanted.join('\u0000')) out.push([at, 0, wanted]);
  } else if (built !== original) out.push([at, original]);
}

function applyExact(record: Data, changes: Exact[]) {
  for (const [at, value, order] of changes as [Step[], any, string[]?][]) {
    const parent = at.slice(0, -1).reduce((o: any, step) => o[step], record);
    const last = at[at.length - 1];
    if (order) parent[last] = Object.fromEntries(order.map((name) => [name, parent[last][name]]));
    else if (value === undefined) delete parent[last];
    else parent[last] = value;
  }
  return record;
}

export function toDocument(module: string, rows: Rows): Data {
  const read = reader(module, rows);
  const data: Data = {};
  for (const { key, name, table } of collectionsOf[module]) {
    data[name] = rows[table].filter((row) => !row.isPlaceholder).sort((a, b) => a.rowOrder - b.rowOrder)
      .map((row) => applyExact(read(key, row), row.extra ? JSON.parse(row.extra).exact : []));
  }
  if (module !== 'hospital-admin') data.counters = Object.fromEntries(rows.document_counters.map((r) => [r.counterKey, r.value]));
  if (module === 'hr') data.settings = Object.fromEntries(rows.hr_settings.map((r) => [r.section, JSON.parse(r.data)]));
  if (module === 'pharmacy') {
    const settings = rows.pharmacy_medicine_settings;
    const present = (r: Row) => Object.fromEntries(['schedule', 'mrp', 'rack', 'storage'].filter((c) => r[c] !== null && r[c] !== undefined).map((c) => [c, r[c]]));
    data.links = Object.fromEntries(settings.filter((r) => r.itemId).map((r) => [r.medicineId, r.itemId]));
    data.meta = Object.fromEntries(settings.map((r) => [r.medicineId, present(r)]).filter(([, v]) => Object.keys(v as Data).length));
    data.grnMoves = Object.fromEntries(rows.pharmacy_grn_moves.map((r) => [r.grnId, {
      transferNo: r.transferNo, at: fromColumn(r.at, 'DATETIME(3)'), by: r.by,
      itemIds: rows.pharmacy_grn_move_items.filter((i) => i.grnId === r.grnId).sort((a, b) => a.seq - b.seq).map((i) => i.itemId), qty: r.qty,
    }]));
  }
  return data;
}

// ---------------------------------------------------------------- rules of the database
/** MySQL compares text without looking at capitals, accents or spaces at the end. */
const asMySql = (v: unknown) => String(v).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trimEnd();
export const UNIQUE: [table: string, column: string][] = [...fs.readFileSync(path.join(__dirname, '..', '..', 'scripts', 'json-to-mysql', 'schema.sql'), 'utf8')
  .matchAll(/UNIQUE KEY `uq_(\w+)` \(`(\w+)`\)/g)].map(([, name, column]) => [name.slice(0, -column.length - 1), column]);

function dropRepeatedKeys(rows: Rows) {
  for (const [table, list] of Object.entries(rows)) {
    const seen = new Set<string>();
    rows[table] = list.filter((row) => { const key = asMySql(keyOf(table, row)); return !seen.has(key) && seen.add(key); });
  }
}

/** A link to a record that does not exist, or a number that is already taken, stays readable but not in the column itself. */
function keepRules(rows: Rows) {
  for (const kind of ['in', 'own']) {
    for (const [table, columns, target, targetColumns, linkKind] of mapping.links) {
      if (linkKind !== kind || !rows[table] || !rows[target]) continue;
      const known = new Set(rows[target].map((r) => targetColumns.map((c) => r[c]).join('\u0000')));
      const isBroken = (r: Row) => columns.every((c) => r[c] !== null && r[c] !== undefined) && !known.has(columns.map((c) => r[c]).join('\u0000'));
      if (columns.some((c) => tables[table].pk.includes(c))) rows[table] = rows[table].filter((r) => !isBroken(r));
      else for (const r of rows[table]) if (isBroken(r)) r[columns[0]] = null;
    }
  }
  for (const [table, column] of UNIQUE) {
    const seen = new Set<string>();
    for (const row of rows[table] ?? []) {
      if (row[column] === null || row[column] === undefined) continue;
      const v = asMySql(row[column]);
      if (seen.has(v)) row[column] = null;
      seen.add(v);
    }
  }
}

/** Records keep their number when the order is unchanged, so removing one does not rewrite all that follow. */
function numberRecords(module: string, rows: Rows, current: Rows) {
  for (const { table } of collectionsOf[module]) {
    const before = new Map(current[table].map((r) => [r.id, r.rowOrder]));
    let last = -1;
    for (const row of rows[table]) {
      const old = before.get(row.id);
      row.rowOrder = last = typeof old === 'number' && old > last ? old : last + 1;
    }
  }
}

export class CannotStore extends Error {}

/**
 * The rows for a document. `current` are the rows the database holds now.
 * Throws CannotStore when reading the rows back would not give the same document.
 */
export function toRows(module: string, data: Data, current: Rows): Rows {
  const known = new Set([...collectionsOf[module].map((c) => c.name), 'counters', ...(DICTIONARIES[module] ?? [])]);
  for (const [name, v] of Object.entries(data)) {
    if (!known.has(name)) throw new CannotStore(`"${name}" is not a part of ${module}`);
    if (!Array.isArray(v) && !(isObject(v) && !mapping.collections[`${module}.${name}`])) throw new CannotStore(`"${name}" has the wrong form`);
  }
  for (const { name } of collectionsOf[module]) {
    const ids = new Set<string>();
    for (const record of data[name] ?? []) {
      if (!isObject(record) || !['string', 'number'].includes(typeof record.id) || record.id === '' || String(record.id).length > 191) throw new CannotStore(`A record of "${name}" has no valid id`);
      const id = asMySql(record.id);
      if (ids.has(id)) throw new CannotStore(`Two records of "${name}" have the id ${record.id}`);
      ids.add(id);
    }
  }

  const { rows, records } = shred(module, data);
  // Placeholders stand for records that were already missing in the old data; other records still point to them.
  for (const table of Object.keys(rows)) {
    if (!('isPlaceholder' in tables[table].cols)) continue;
    const ids = new Set(rows[table].map((r) => r.id));
    rows[table].push(...current[table].filter((r) => r.isPlaceholder && !ids.has(r.id)));
  }
  dropRepeatedKeys(rows);
  keepRules(rows);
  numberRecords(module, rows, current);

  const read = reader(module, rows);
  for (const { key, record, row } of records) {
    const changes: Exact[] = [];
    const built = read(key, row);
    exactChanges(built, record, [], `${key}[]`, changes);
    if (!equal(applyExact(built, JSON.parse(JSON.stringify(changes))), record)) throw new CannotStore(`Record ${record.id} of ${key} cannot be stored exactly`);
    row.extra = changes.length ? toJson({ exact: changes }) : null;
  }
  for (const [table, list] of Object.entries(rows)) {
    for (const row of list) for (const column of Object.keys(tables[table].cols)) row[column] ??= column === 'isPlaceholder' ? 0 : null;
  }
  return rows;
}

const isEmpty = (v: any): boolean => v === undefined || v === null || v === '' || (typeof v === 'object' && Object.values(v).every(isEmpty));
/** Equal, apart from empty values and what is lost by rounding to 2 decimals. */
function nearlyEqual(a: any, b: any): boolean {
  if (isEmpty(a) && isEmpty(b)) return true;
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) <= 0.0051;
  if (isObject(a) && isObject(b)) return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => nearlyEqual(a[k], b[k]));
  return equal(a, b);
}

/** The dictionaries of a module have no `extra` column, so their values are saved as the columns hold them (prices with 2 decimals). */
export function settle(module: string, data: Data, rows: Rows): Data {
  const own = [...(DICTIONARY_TABLES[module] ?? []), 'document_counters'];
  const stored = toDocument(module, Object.fromEntries(tablesOf[module].map((table) => [table, own.includes(table) ? rows[table] : []])));
  const result = { ...data };
  for (const name of ['counters', ...(DICTIONARIES[module] ?? [])]) {
    if (data[name] === undefined) continue;
    if (!nearlyEqual(data[name], stored[name])) throw new CannotStore(`"${name}" holds a value that cannot be stored`);
    result[name] = stored[name];
  }
  return result;
}
