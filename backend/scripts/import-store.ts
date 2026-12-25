/**
 * Moves the old JSON store files into MySQL, for good. Run from the backend folder:
 *
 *   npm run store:import -- --env .env.local --expect-host <server name>            only shows what would change
 *   npm run store:import -- --env .env.local --expect-host <server name> --apply    does it
 *   optional: --source <folder with the five files> (default data/store)  --database <name>  --create-tables
 *
 * A module that is already in MySQL is accepted only when its data equals the file. Then only the column `extra` (exact
 * empty values, order) may be filled in; any other difference stops the run. Every module is read back before its commit.
 */
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';

const root = path.resolve(__dirname, '..');
const arg = (name: string, fallback = '') => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? fallback : process.argv[i + 1] ?? ''; };
const has = (name: string) => process.argv.includes(`--${name}`);
dotenv.config({ path: path.resolve(root, arg('env', '.env.local')), override: true });
if (arg('database')) process.env.DB_NAME = arg('database');

const isEmpty = (v: any): boolean => v === undefined || v === null || v === '' || (typeof v === 'object' && Object.values(v).every(isEmpty));
/** Paths that differ. A missing field, null, "" and an empty list count as the same; so do 5 and "5". */
export function differences(a: any, b: any, at: string, out: string[] = []): string[] {
  if (a === b || (isEmpty(a) && isEmpty(b))) return out;
  if (typeof a === 'object' && typeof b === 'object' && a && b && Array.isArray(a) === Array.isArray(b)) {
    if (Array.isArray(a) && a.length !== b.length) out.push(`${at}: ${a.length} / ${b.length} entries`);
    else for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) differences(a[k], b[k], `${at}.${a[k]?.id ?? k}`, out);
  } else if (typeof a === 'object' || typeof b === 'object' || isEmpty(a) || isEmpty(b) || Number(a) !== Number(b)) out.push(at);
  return out;
}

async function main() {
  const { close, importDocument } = await import('../src/services/store.service');
  const { one, transaction } = await import('../src/config/database');
  const { MODULES } = await import('../src/models/storeMapping');
  const folder = path.resolve(root, arg('source', 'data/store'));
  try {
    const server = await one('SELECT @@hostname host, DATABASE() name');
    if (server.host !== arg('expect-host')) throw new Error(`Connected to "${server.host}", expected "${arg('expect-host')}". Nothing was changed.`);
    console.log(`${has('apply') ? 'IMPORT' : 'DRY RUN'}: ${folder} -> ${server.name} on ${server.host}`);
    if (has('create-tables')) {
      const ddl = fs.readFileSync(path.join(root, 'scripts', 'json-to-mysql', 'schema.sql'), 'utf8').replace(/^--.*$/gm, '').split(/;\s*\n/).map((s) => s.trim()).filter(Boolean);
      if (ddl.some((s) => !s.startsWith('CREATE TABLE IF NOT EXISTS'))) throw new Error('schema.sql may only create tables');
      await transaction(async (db) => {
        await db.query('SET SESSION foreign_key_checks = 0');
        for (const statement of ddl) await db.query(statement);
        await db.query('SET SESSION foreign_key_checks = 1');
      });
    }
    let stopped = false;
    for (const module of MODULES) {
      const document = JSON.parse(fs.readFileSync(path.join(folder, `${module}.json`), 'utf8'));
      let problems: string[] = [];
      const changes = await importDocument(module, document, (stored, planned) => {
        if (stored) {
          problems = Object.keys({ ...document.data, ...stored }).flatMap((name) => differences(document.data[name], stored[name], `${module}.${name}`));
          for (const c of planned) {
            const columns = new Set(c.update.flatMap((u) => u.columns).filter((name) => name !== 'extra'));
            if (c.remove.length || c.add.length || columns.size) problems.push(`table ${c.table}: ${c.add.length} to add, ${c.remove.length} to remove, columns ${[...columns]}`);
          }
        }
        return has('apply') && !problems.length;
      });
      const count = (kind: 'add' | 'update' | 'remove') => changes.reduce((sum, c) => sum + c[kind].length, 0);
      console.log(`${problems.length ? 'STOP' : 'ok  '} ${module}: ${count('add')} rows to add, ${count('update')} to complete, ${count('remove')} to remove`);
      problems.slice(0, 10).forEach((p) => console.log(`     ${p}`));
      stopped ||= problems.length > 0;
    }
    if (stopped) throw new Error('MySQL and the files hold different data. Those modules were not touched.');
    console.log(has('apply') ? 'Done. Every module was read back from MySQL and equals its file.' : 'Nothing was changed. Add --apply to do it.');
  } finally {
    await close();
  }
}
if (require.main === module) main().catch((error) => { console.error('STOPPED:', error.message); process.exit(1); });
