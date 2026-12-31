import { createHash } from 'crypto';
import { badRequest } from '../utils/http';
import type { Op } from './store.service';

/**
 * PDFs and images are 97% of the hospital data, and few of them are ever opened. The browser gets a reference in their place:
 * "data:application/pdf;ref=<sha256 of the file's data URL>;size=<bytes>,". It loads the file when someone opens it
 * (frontend/src/data/files.ts), and a reference that comes back in a save is replaced by the file again before anything is stored.
 */
type Row = Record<string, any>;
type Data = Record<string, any>;
const FIELDS = ['fileData', 'finalFileData', 'pdfData'];
const isReference = (v: unknown): v is string => typeof v === 'string' && /^data:[^,]*;ref=/.test(v);
const hashOf = (reference: string) => reference.match(/;ref=([0-9a-f]{64});/)?.[1];

/** Making a reference reads the whole file, so each record is done once. Stored records are never changed in place. */
const known = new WeakMap<Row, Row>();
function lightRow(row: Row): Row {
  if (row === null || typeof row !== 'object') return row;
  const done = known.get(row);
  if (done) return done;
  const files = FIELDS.filter((f) => typeof row[f] === 'string' && row[f].startsWith('data:'));
  const light = files.length ? { ...row } : row;
  for (const f of files) {
    const [head, body = ''] = row[f].split(',', 2);
    light[f] = `${head.split(';')[0]};ref=${createHash('sha256').update(row[f]).digest('hex')};size=${Math.floor((body.length * 3) / 4)},`;
  }
  known.set(row, light);
  return light;
}

export const withoutFiles = (data: Data): Data =>
  Object.fromEntries(Object.entries(data).map(([name, list]) => [name, Array.isArray(list) ? list.map(lightRow) : list]));

/** The file with this hash, if one of these records has it. */
export function findFile(data: Data, hash: string): string | undefined {
  for (const list of Object.values(data)) {
    if (!Array.isArray(list)) continue;
    for (const row of list) {
      const light = lightRow(row);
      if (light === row) continue;
      const field = FIELDS.find((f) => isReference(light[f]) && hashOf(light[f]) === hash);
      if (field) return row[field];
    }
  }
  return undefined;
}

/** Puts the files back in the records of a save. `visible` gives the data this user may see: nobody can attach another patient's file. */
export function withFiles(ops: Op[], visible: () => Data): Op[] {
  let data: Data | undefined;
  const restore = (row: Row): Row => {
    const fields = row && typeof row === 'object' ? FIELDS.filter((f) => isReference(row[f])) : [];
    if (!fields.length) return row;
    data ??= visible();
    const result = { ...row };
    for (const f of fields) {
      result[f] = findFile(data, hashOf(row[f]) ?? '');
      if (!result[f]) throw badRequest('The file of this record was changed or removed by someone else. Open the record again and repeat your change');
    }
    return result;
  };
  return ops.map((op) => {
    if (op.t === 'rows') return { ...op, up: op.up.map(restore) };
    return op.t === 'set' && Array.isArray(op.v) ? { ...op, v: op.v.map(restore) } : op;
  });
}
