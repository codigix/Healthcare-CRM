/**
 * Browser JSON database for the Inventory & Procurement module (frontend only, no backend).
 *
 * - The whole module lives in ONE JSON document in localStorage, under its own key, so it never
 *   touches the data of the other modules.
 * - The first visit loads the starter data from seed.json.
 * - Pages read with `useInv()` and write with `commit()`, which applies a change to a copy and saves it only
 *   if no rule failed (an `InvError` is shown to the user and nothing is saved). One action = one save, so a
 *   GRN, its stock entries and its ledger lines are always saved together.
 */
import { useSyncExternalStore } from 'react';
import seed from './seed.json';

export type Rec = { id: string; [key: string]: any };
export const MASTER_COLLECTIONS = ['categories', 'manufacturers', 'brands', 'units', 'items', 'vendors', 'warehouses', 'budgets', 'history'] as const;
export const DOC_COLLECTIONS = [
  'batches', 'ledger', 'requests', 'issues', 'prs', 'rfqs', 'quotations', 'pos', 'grns', 'purchaseReturns',
  'transfers', 'adjustments', 'counts', 'deptReturns', 'invoices', 'assets',
] as const;
export type InvCollection = (typeof MASTER_COLLECTIONS)[number] | (typeof DOC_COLLECTIONS)[number];
export type InvDb = Record<InvCollection, Rec[]> & { counters: Record<string, number> };

export class InvError extends Error {
  constructor(message: string) { super(message); this.name = 'InvError'; }
}

const STORAGE_KEY = 'medixpro.inventory.v1';
const fresh = (): InvDb => JSON.parse(JSON.stringify(seed)) as InvDb;
const SERVER_DB: InvDb = fresh();

let state: InvDb | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function persist() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
  catch { throw new InvError('The browser storage is full, so this change could not be saved.'); }
}

/** Data saved by an older version: keep every saved record, add starter masters it does not have yet, and new collections. */
function upgrade(saved: any): InvDb {
  const s = fresh(); const out: any = { ...s, ...saved };
  for (const c of MASTER_COLLECTIONS) {
    const have = new Set((saved[c] || []).map((r: Rec) => r.id));
    out[c] = [...(saved[c] || []), ...s[c].filter((r) => !have.has(r.id))];
  }
  for (const c of DOC_COLLECTIONS) if (!Array.isArray(saved[c])) out[c] = s[c];
  if (!saved.counters) out.counters = s.counters;
  return out as InvDb;
}

function load(): InvDb {
  if (state) return state;
  if (typeof window === 'undefined') return SERVER_DB;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      state = upgrade(JSON.parse(raw));
      try { persist(); } catch { /* keep working in memory */ }
      return state;
    }
  } catch { /* damaged data: start again from the starter data */ }
  state = fresh();
  try { persist(); } catch { /* storage unavailable: keep working in memory */ }
  return state;
}

if (typeof window !== 'undefined') {
  // Another browser tab changed the data: reload it.
  window.addEventListener('storage', (e) => { if (e.key === STORAGE_KEY) { state = null; emit(); } });
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const getInv = (): InvDb => load();
export const useInv = (): InvDb => useSyncExternalStore(subscribe, load, () => SERVER_DB);

/** Applies a change to a copy of the data; saves and notifies only when the whole change succeeded. */
export function commit<T>(change: (d: InvDb) => T): T {
  const draft: InvDb = JSON.parse(JSON.stringify(load()));
  const result = change(draft);
  const previous = state;
  state = draft;
  try { persist(); } catch (e) { state = previous; throw e; }
  emit();
  return result;
}

/** Puts the starter data back (used by "Reset demo data"). */
export function resetInventory() {
  state = fresh();
  persist();
  emit();
}
export function exportInventoryJson() {
  const url = URL.createObjectURL(new Blob([JSON.stringify(load(), null, 1)], { type: 'application/json' }));
  const a = document.createElement('a'); a.href = url; a.download = `medixpro-inventory-${today()}.json`; a.click(); URL.revokeObjectURL(url);
}

// ---------------------------------------------------------------- helpers
export const nowIso = () => new Date().toISOString();
/** Today's date in the browser's time zone, YYYY-MM-DD. */
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const addDays = (date: string, n: number) => { const d = new Date(`${date}T00:00:00`); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const daysBetween = (from: string, to: string) => Math.round((new Date(`${to}T00:00:00`).getTime() - new Date(`${from}T00:00:00`).getTime()) / 86400000);
export const uid = (prefix: string) => `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
export const norm = (v: any) => String(v ?? '').trim().toLowerCase();
export const blank = (v: any) => v === undefined || v === null || String(v).trim() === '';
export const num = (v: any) => (blank(v) ? 0 : Number(v));
export const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;
export const isWhole = (v: any) => !blank(v) && Number.isInteger(Number(v));

/** Indian financial year of a date, e.g. 2026-12-08 -> "26-27". */
export const fyOf = (date = today()) => { const [y, m] = date.split('-').map(Number); const s = m >= 4 ? y : y - 1; return `${String(s).slice(2)}-${String(s + 1).slice(2)}`; };
/** Next document number in the series, e.g. PO/26-27/0007. A number is never reused, even if the document is cancelled. */
export function docNo(d: InvDb, prefix: string, date = today()): string {
  const key = `${prefix}/${fyOf(date)}`;
  d.counters[key] = (d.counters[key] || 0) + 1;
  return `${key}/${String(d.counters[key]).padStart(4, '0')}`;
}
/** The number the next document would get (shown on a new form, not reserved). */
export const peekNo = (d: InvDb, prefix: string, date = today()) => { const key = `${prefix}/${fyOf(date)}`; return `${key}/${String((d.counters[key] || 0) + 1).padStart(4, '0')}`; };

/** Next running code such as ITM-00014, from the highest number already used. */
export function nextCode(rows: Rec[], field: string, prefix: string, width = 5): string {
  let max = 0;
  for (const r of rows) { const m = String(r[field] ?? '').match(/(\d+)\s*$/); if (m) max = Math.max(max, Number(m[1])); }
  return `${prefix}${String(max + 1).padStart(width, '0')}`;
}

export type Actor = { name?: string; role?: string; department?: string } | null | undefined;
export const actorName = (u: Actor) => u?.name || 'Unknown user';
/** Adds one line to a document's own history. */
export const logTo = (doc: Rec, user: Actor, action: string, note = '') => { (doc.log ||= []).push({ at: nowIso(), by: actorName(user), role: user?.role || '', action, note }); };

export const byId = (rows: Rec[], id: string) => rows.find((r) => r.id === id);
export const nameOf = (rows: Rec[], id: string, field = 'name') => (id ? byId(rows, id)?.[field] || '-' : '-');
export function must<T>(v: T | undefined | null, what: string): T { if (!v) throw new InvError(`${what} no longer exists`); return v; }
