/**
 * Shared JSON data store for the browser modules (hospital administration, HR, inventory, finance, pharmacy).
 *
 * Each module is ONE JSON document kept as a file on the machine that runs this server:
 *   data/store/<module>.json        { "version": 12, "updatedAt": "...", "data": { ...collections } }
 *   data/store/backups/<module>-<date>.json   the file as it was before the first change of that day (last 30 days kept)
 *
 * Every browser loads the documents when the app starts, sends each change as a patch (records added, changed
 * or removed, matched by id) and asks /versions every few seconds to pick up what other users saved.
 * Patches are merged record by record, so two people working on different records never overwrite each other;
 * when both change the same record, the later save wins. Document counters only ever go up, so a number is not reused.
 */
import { Router, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';

const MODULES = ['hospital-admin', 'hr', 'inventory', 'finance', 'pharmacy'] as const;
type ModuleKey = (typeof MODULES)[number];
const DIR = path.resolve(process.env.STORE_DIR || path.join(__dirname, '..', '..', 'data', 'store'));
const BACKUP_DIR = path.join(DIR, 'backups');
const KEEP_BACKUP_DAYS = 30;

type Doc = { version: number; updatedAt: string; data: Record<string, any> | null };
type Op =
  | { t: 'set'; k: string; v: any }                                 // replace a whole value
  | { t: 'drop'; k: string }                                        // remove a top-level value
  | { t: 'rows'; k: string; up: any[]; del: (string | number)[] }   // records of a list, matched by id
  | { t: 'keys'; k: string; up: Record<string, any>; del: string[] }; // entries of an object (counters, settings, links)

const BAD_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const isObj = (v: any) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isModule = (k: string): k is ModuleKey => (MODULES as readonly string[]).includes(k);
const fileOf = (k: ModuleKey) => path.join(DIR, `${k}.json`);
const day = () => new Date().toISOString().slice(0, 10);

const cache = new Map<ModuleKey, Doc>();

function readDoc(k: ModuleKey): Doc {
  const hit = cache.get(k);
  if (hit) return hit;
  const file = fileOf(k);
  // A damaged file is reported (500), never silently replaced: the data in it must not be lost.
  const doc: Doc = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { version: 0, updatedAt: '', data: null };
  cache.set(k, doc);
  return doc;
}

function backupOnceADay(k: ModuleKey) {
  const file = fileOf(k);
  if (!fs.existsSync(file)) return;
  const target = path.join(BACKUP_DIR, `${k}-${day()}.json`);
  if (fs.existsSync(target)) return;
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  fs.copyFileSync(file, target);
  const cutoff = new Date(Date.now() - KEEP_BACKUP_DAYS * 86400000).toISOString().slice(0, 10);
  for (const name of fs.readdirSync(BACKUP_DIR)) {
    const m = name.match(/^(.+)-(\d{4}-\d{2}-\d{2})\.json$/);
    if (m && m[1] === k && m[2] < cutoff) fs.rmSync(path.join(BACKUP_DIR, name), { force: true });
  }
}

function writeDoc(k: ModuleKey, doc: Doc) {
  fs.mkdirSync(DIR, { recursive: true });
  backupOnceADay(k);
  const file = fileOf(k);
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(doc, null, 1)); // write a temp file, then swap it in: a crash never leaves half a file
  fs.renameSync(tmp, file);
  cache.set(k, doc);
}

function checkOps(ops: any): ops is Op[] {
  if (!Array.isArray(ops)) return false;
  return ops.every((o) => {
    if (!o || typeof o.k !== 'string' || BAD_KEYS.has(o.k)) return false;
    if (o.t === 'set' || o.t === 'drop') return true;
    if (o.t === 'rows') return Array.isArray(o.up) && Array.isArray(o.del) && o.up.every((r: any) => isObj(r) && (typeof r.id === 'string' || typeof r.id === 'number'));
    if (o.t === 'keys') return isObj(o.up) && Array.isArray(o.del) && !Object.keys(o.up).some((x) => BAD_KEYS.has(x));
    return false;
  });
}

/** Same rules as applyOps in frontend/src/data/serverStore.ts: keep the two in step. */
function applyOps(data: Record<string, any>, ops: Op[]) {
  for (const op of ops) {
    if (op.t === 'set') data[op.k] = op.v;
    else if (op.t === 'drop') delete data[op.k];
    else if (op.t === 'rows') {
      const del = new Set(op.del.map(String));
      const rows: any[] = (Array.isArray(data[op.k]) ? data[op.k] : []).filter((r: any) => !del.has(String(r?.id)));
      const at = new Map(rows.map((r, i) => [String(r?.id), i]));
      for (const r of op.up) {
        const i = at.get(String(r.id));
        if (i === undefined) { at.set(String(r.id), rows.length); rows.push(r); } else rows[i] = r;
      }
      data[op.k] = rows;
    } else {
      const obj: Record<string, any> = isObj(data[op.k]) ? { ...data[op.k] } : {};
      for (const x of op.del) delete obj[x];
      for (const [x, v] of Object.entries(op.up)) {
        obj[x] = op.k === 'counters' && typeof v === 'number' && typeof obj[x] === 'number' ? Math.max(v, obj[x]) : v;
      }
      data[op.k] = obj;
    }
  }
}

const router = Router();

/** Current version of every module, so a browser can tell what changed since it last looked. */
router.get('/versions', (_req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json(Object.fromEntries(MODULES.map((k) => [k, readDoc(k).version])));
});

router.get('/:module', (req: Request, res: Response) => {
  const k = req.params.module;
  if (!isModule(k)) return res.status(404).json({ error: `Unknown data module: ${k}` });
  res.set('Cache-Control', 'no-store');
  res.json(readDoc(k));
});

/** First save of a module (the server has no data for it yet). If someone else got there first, their data is returned with 409. */
router.post('/:module/init', (req: Request, res: Response) => {
  const k = req.params.module;
  if (!isModule(k)) return res.status(404).json({ error: `Unknown data module: ${k}` });
  const cur = readDoc(k);
  if (cur.version > 0 && cur.data) return res.status(409).json(cur);
  if (!isObj(req.body?.data)) return res.status(400).json({ error: 'data must be a JSON object' });
  const doc: Doc = { version: 1, updatedAt: new Date().toISOString(), data: req.body.data };
  writeDoc(k, doc);
  res.json({ version: doc.version });
});

/**
 * Saves a change. Body: { baseVersion, ops }. The ops are applied to the server's current data.
 * If others saved since baseVersion, the merged data is sent back so the browser can show their changes too.
 */
router.post('/:module/patch', (req: Request, res: Response) => {
  const k = req.params.module;
  if (!isModule(k)) return res.status(404).json({ error: `Unknown data module: ${k}` });
  const { baseVersion, ops } = req.body || {};
  if (typeof baseVersion !== 'number' || !checkOps(ops)) return res.status(400).json({ error: 'Expected { baseVersion: number, ops: [...] }' });
  const cur = readDoc(k);
  if (!cur.data) return res.status(409).json(cur);
  const data = JSON.parse(JSON.stringify(cur.data));
  applyOps(data, ops);
  const doc: Doc = { version: cur.version + 1, updatedAt: new Date().toISOString(), data };
  writeDoc(k, doc);
  res.json(baseVersion === cur.version ? { version: doc.version } : { version: doc.version, data });
});

export default router;
