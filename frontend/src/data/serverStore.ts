/**
 * Keeps the browser modules' JSON data on the shared server instead of in each browser.
 *
 * The data of every module (hospital admin, HR, inventory, finance, pharmacy) is one JSON file on the machine
 * that runs the backend (backend/data/store/<module>.json), so every user on every computer sees the same data.
 *
 * - On start, <DataServerGate> calls hydrateAll(): each module is loaded from the server before any page shows.
 *   A module the server does not have yet is started from this browser's old saved copy (localStorage), or the starter data.
 * - The stores keep working in memory exactly as before (synchronous reads and commits). After a commit the store
 *   calls markChanged(); a moment later only the records that changed are sent to the server.
 * - Every few seconds the browser asks which modules changed and loads the new data, keeping any change of its own
 *   that is not sent yet. Changes are merged record by record (by id): see applyOps, which matches the server's.
 */
import { useSyncExternalStore } from 'react';

export type ModuleKey = 'hospital-admin' | 'hr' | 'inventory' | 'finance' | 'pharmacy';
export interface SyncedStore<T = any> {
  key: ModuleKey;
  /** The browser localStorage key the module used before: its data is uploaded once if the server has none. */
  legacyKey: string;
  get(): T | null;
  /** Replaces the data the screens show and notifies them (must not report a change back). */
  set(next: T): void;
  /** Starter data, for a module nobody has saved yet. */
  initial(): T;
  /** Brings data saved by an older version up to date (new collections, migrations). */
  upgrade(saved: any): T;
}

type Op =
  | { t: 'set'; k: string; v: any }
  | { t: 'drop'; k: string }
  | { t: 'rows'; k: string; up: any[]; del: (string | number)[] }
  | { t: 'keys'; k: string; up: Record<string, any>; del: string[] };

type Entry = SyncedStore & { version: number; base: any; ready: boolean; busy: boolean; again: boolean; timer: any; failures: number; error: string };

const API = '/api/store';
const PUSH_DELAY_MS = 200;
const POLL_MS = 3000;
const POLL_HIDDEN_MS = 15000;

const entries = new Map<ModuleKey, Entry>();
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
const same = (a: any, b: any) => a === b || JSON.stringify(a) === JSON.stringify(b);
const isObj = (v: any) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isRows = (v: any) => {
  if (!Array.isArray(v)) return false;
  const ids = new Set<string>();
  for (const r of v) {
    if (!isObj(r) || (typeof r.id !== 'string' && typeof r.id !== 'number')) return false;
    const id = String(r.id); if (ids.has(id)) return false; ids.add(id);
  }
  return true;
};

/** What changed from `base` to `cur`, as record-level operations. */
export function diffOps(base: Record<string, any>, cur: Record<string, any>): Op[] {
  const ops: Op[] = [];
  for (const k of Object.keys(base)) if (!(k in cur)) ops.push({ t: 'drop', k });
  for (const k of Object.keys(cur)) {
    const a = base[k]; const b = cur[k];
    if (a === b) continue;
    if (a !== undefined && isRows(a) && isRows(b)) {
      const old = new Map<string, any>(a.map((r: any) => [String(r.id), r]));
      const seen = new Set<string>(); const up: any[] = [];
      for (const r of b) { const id = String(r.id); seen.add(id); const o = old.get(id); if (o === undefined || !same(o, r)) up.push(r); }
      const del = [...old.keys()].filter((id) => !seen.has(id));
      if (up.length || del.length) ops.push({ t: 'rows', k, up, del });
    } else if (isObj(a) && isObj(b)) {
      const up: Record<string, any> = {};
      for (const x of Object.keys(b)) if (!(x in a) || !same(a[x], b[x])) up[x] = b[x];
      const del = Object.keys(a).filter((x) => !(x in b));
      if (Object.keys(up).length || del.length) ops.push({ t: 'keys', k, up, del });
    } else if (!same(a, b)) ops.push({ t: 'set', k, v: b });
  }
  return ops;
}

/** Same rules as applyOps in backend/src/routes/store.ts: keep the two in step. */
export function applyOps(data: Record<string, any>, ops: Op[]) {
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
      for (const [x, v] of Object.entries(op.up)) obj[x] = op.k === 'counters' && typeof v === 'number' && typeof obj[x] === 'number' ? Math.max(v, obj[x]) : v;
      data[op.k] = obj;
    }
  }
  return data;
}

// ---------------------------------------------------------------- status shown to the user
export type SyncStatus = { phase: 'idle' | 'loading' | 'ready' | 'failed'; error: string; unsaved: boolean; offline: boolean };
let status: SyncStatus = { phase: 'idle', error: '', unsaved: false, offline: false };
const statusListeners = new Set<() => void>();
function setStatus(patch: Partial<SyncStatus>) {
  const next = { ...status, ...patch };
  if (JSON.stringify(next) === JSON.stringify(status)) return;
  status = next; statusListeners.forEach((l) => l());
}
function refreshUnsaved() {
  let unsaved = false; let offline = false;
  for (const e of entries.values()) {
    if (!e.ready) continue;
    if (e.timer || e.busy || e.failures) unsaved = true;
    if (e.failures) offline = true;
  }
  setStatus({ unsaved, offline });
}
const STATUS_SERVER: SyncStatus = { phase: 'loading', error: '', unsaved: false, offline: false };
export const useSyncStatus = () => useSyncExternalStore(
  (l) => { statusListeners.add(l); return () => { statusListeners.delete(l); }; },
  () => status,
  () => STATUS_SERVER,
);

// ---------------------------------------------------------------- server calls
async function call(method: 'GET' | 'POST', url: string, body?: any): Promise<{ status: number; json: any }> {
  let res: Response;
  try {
    res = await fetch(url, { method, cache: 'no-store', headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
  } catch {
    throw new Error('The data server cannot be reached. Check that the backend is running and this computer is on the same network.');
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok && res.status !== 409) throw new Error(json?.error || `The data server answered ${res.status}.`);
  return { status: res.status, json };
}

// ---------------------------------------------------------------- registration
export function registerStore(s: SyncedStore) {
  if (entries.has(s.key)) return;
  entries.set(s.key, { ...s, version: 0, base: null, ready: false, busy: false, again: false, timer: null, failures: 0, error: '' });
}

/** Called by a store after every successful commit. */
export function markChanged(key: ModuleKey) {
  const e = entries.get(key);
  if (!e?.ready) return; // before the data is loaded nothing can be saved: the server copy replaces it
  schedulePush(e, PUSH_DELAY_MS);
}

/** Asks the server for this module's newest data now (used before writes that should see other users' latest changes). */
export function refreshNow(key: ModuleKey) {
  const e = entries.get(key);
  if (e?.ready && !e.busy) void pull(e);
}

function schedulePush(e: Entry, delay: number) {
  if (e.timer) clearTimeout(e.timer);
  e.timer = setTimeout(() => { e.timer = null; void push(e); }, delay);
  refreshUnsaved();
}

/** Takes the server's data and puts this browser's not-yet-sent changes on top of it. */
function rebase(e: Entry, serverData: any, version: number, localOps: Op[]) {
  e.base = serverData; e.version = version;
  e.set(applyOps(clone(serverData), localOps));
  if (localOps.length) schedulePush(e, PUSH_DELAY_MS);
}

async function push(e: Entry) {
  if (e.busy) { e.again = true; return; }
  const sent = clone(e.get());
  const ops = diffOps(e.base, sent);
  if (!ops.length) { refreshUnsaved(); return; }
  e.busy = true; e.again = false;
  try {
    const r = await call('POST', `${API}/${e.key}/patch`, { baseVersion: e.version, ops });
    if (r.status === 409) throw new Error('The server copy of this module is missing. Reload the page.');
    if (r.json.data) rebase(e, r.json.data, r.json.version, diffOps(sent, e.get() as any)); // others saved in between
    else { e.base = sent; e.version = r.json.version; }
    e.failures = 0; e.error = '';
  } catch (err: any) {
    e.failures++; e.error = err?.message || 'Saving failed';
    e.busy = false;
    schedulePush(e, Math.min(30000, 1000 * 2 ** Math.min(e.failures, 5)));
    return;
  }
  e.busy = false;
  if (e.again || diffOps(e.base, e.get() as any).length) schedulePush(e, PUSH_DELAY_MS);
  else refreshUnsaved();
}

async function pull(e: Entry) {
  if (e.busy) return;
  e.busy = true;
  try {
    const r = await call('GET', `${API}/${e.key}`);
    if (r.json.version > e.version && r.json.data) rebase(e, r.json.data, r.json.version, diffOps(e.base, e.get() as any));
  } catch { /* the next poll tries again */ }
  e.busy = false;
  if (e.again) { e.again = false; schedulePush(e, PUSH_DELAY_MS); }
}

let polling = false;
/** One look at the server: loads every module someone else changed. */
async function checkForChanges() {
  try {
    const r = await call('GET', `${API}/versions`);
    for (const e of entries.values()) if (e.ready && !e.busy && !e.timer && Number(r.json[e.key] || 0) > e.version) void pull(e);
  } catch { /* server unreachable for a moment: try again on the next round */ }
}
async function pollLoop() {
  await checkForChanges();
  setTimeout(pollLoop, document.hidden ? POLL_HIDDEN_MS : POLL_MS);
}

async function hydrate(e: Entry) {
  const r = await call('GET', `${API}/${e.key}`);
  if (r.json.version > 0 && r.json.data) {
    e.version = r.json.version; e.base = r.json.data;
    e.set(e.upgrade(clone(r.json.data)));
  } else {
    // Nobody has saved this module on the server yet: start it from this browser's old copy, or the starter data.
    let start: any = null;
    try { const raw = localStorage.getItem(e.legacyKey); if (raw) start = e.upgrade(JSON.parse(raw)); } catch { start = null; }
    if (!start) start = e.initial();
    const init = await call('POST', `${API}/${e.key}/init`, { data: start });
    if (init.status === 409) { e.version = init.json.version; e.base = init.json.data; e.set(e.upgrade(clone(init.json.data))); }
    else { e.version = init.json.version; e.base = clone(start); e.set(start); }
  }
  e.ready = true;
  if (diffOps(e.base, e.get() as any).length) schedulePush(e, PUSH_DELAY_MS); // send what upgrade() added
}

let hydrating: Promise<void> | null = null;
/** Loads every registered module from the server. Safe to call again after a failure. */
export function hydrateAll(): Promise<void> {
  if (status.phase === 'ready') return Promise.resolve();
  if (hydrating) return hydrating;
  setStatus({ phase: 'loading', error: '' });
  hydrating = Promise.all([...entries.values()].filter((e) => !e.ready).map(hydrate))
    .then(() => {
      setStatus({ phase: 'ready', error: '' });
      if (!polling) {
        polling = true; setTimeout(pollLoop, POLL_MS);
        document.addEventListener('visibilitychange', () => { if (!document.hidden) void checkForChanges(); });
        window.addEventListener('beforeunload', (ev) => { if (status.unsaved) { ev.preventDefault(); ev.returnValue = ''; } });
      }
    })
    .catch((err) => { setStatus({ phase: 'failed', error: err?.message || 'Loading failed' }); })
    .finally(() => { hydrating = null; });
  return hydrating;
}
