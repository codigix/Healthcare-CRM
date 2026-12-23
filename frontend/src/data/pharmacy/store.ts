/**
 * JSON database for the Pharmacy module, kept on the shared server
 * (backend/data/store/pharmacy.json, see ../serverStore.ts) so every user sees the same data.
 *
 * The Pharmacy module keeps only its OWN records here, in its own document:
 *   links       medicine (main DB `medicineStock` row) -> inventory item (whose batches in the Pharmacy Store are the stock)
 *   meta        pharmacy-only attributes of a medicine (drug schedule, rack, storage, MRP)
 *   dispenses   what was handed over, batch by batch, against a prescription
 *   bills       pharmacy bills and their payments
 *   returns     medicines returned by patients
 *   cdChecks    controlled-drug physical verifications
 *   awaiting    prescription lines waiting for stock (with the purchase request raised for them)
 *   audit       one audit trail for every pharmacy action
 *
 * Stock itself is NOT duplicated: it lives in the Inventory store (batches + stock ledger of the Pharmacy Store),
 * prescriptions and pharmacy orders live in the main hospital DB. Both are changed only through their own public functions.
 */
import { useSyncExternalStore } from 'react';
import { markChanged, registerStore } from '../serverStore';

export type PRec = { id: string; [key: string]: any };
export const PH_COLLECTIONS = ['dispenses', 'bills', 'returns', 'cdChecks', 'awaiting', 'audit'] as const;
export type PhCollection = (typeof PH_COLLECTIONS)[number];
export type PhDb = Record<PhCollection, PRec[]> & {
  links: Record<string, string>;
  meta: Record<string, Record<string, any>>;
  counters: Record<string, number>;
  /** GRNs received into another store whose goods were moved into the Pharmacy Store: grnId -> transfer details. */
  grnMoves: Record<string, { transferNo: string; at: string; by: string; itemIds: string[]; qty: number }>;
};

export class PhError extends Error {
  constructor(message: string) { super(message); this.name = 'PhError'; }
}

const STORAGE_KEY = 'medixpro.pharmacy.v1';
const fresh = (): PhDb => ({ dispenses: [], bills: [], returns: [], cdChecks: [], awaiting: [], audit: [], links: {}, meta: {}, counters: {}, grnMoves: {} });
const SERVER_DB: PhDb = fresh();

let state: PhDb | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** Sends the change to the shared server (a moment later, only the records that changed). */
function persist() { markChanged('pharmacy'); }

/** The data loaded from the server (pages are shown only after it is loaded); the starter data before that and on the server render. */
function load(): PhDb { return state ?? SERVER_DB; }
registerStore({
  key: 'pharmacy', legacyKey: STORAGE_KEY, get: () => state, set: (next: PhDb) => { state = next; emit(); },
  initial: fresh, upgrade: (saved: any) => ({ ...fresh(), ...saved }) as PhDb,
});

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const getPh = (): PhDb => load();
export const usePh = (): PhDb => useSyncExternalStore(subscribe, load, () => SERVER_DB);

/** Applies a change to a copy; saves and notifies only when the whole change succeeded. */
export function phCommit<T>(change: (d: PhDb) => T): T {
  const draft: PhDb = JSON.parse(JSON.stringify(load()));
  const result = change(draft);
  const previous = state;
  state = draft;
  try { persist(); } catch (e) { state = previous; throw e; }
  emit();
  return result;
}

/** Next pharmacy document number, e.g. PHB/26-27/0004 (never reused). */
export function phNo(d: PhDb, prefix: string, date?: string): string {
  const t = date || new Date().toISOString().slice(0, 10);
  const [y, m] = t.split('-').map(Number); const s = m >= 4 ? y : y - 1;
  const key = `${prefix}/${String(s).slice(2)}-${String(s + 1).slice(2)}`;
  d.counters[key] = (d.counters[key] || 0) + 1;
  return `${key}/${String(d.counters[key]).padStart(4, '0')}`;
}

export const phUid = (prefix: string) => `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
