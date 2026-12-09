/**
 * Browser JSON database for the Billing & Financial Management module (frontend only, no backend).
 *
 * The Finance module keeps only its OWN records here, under its own localStorage key:
 *   packages     package master (what a package covers and what it costs)
 *   bills        OPD and IPD bills / invoices with their charge lines
 *   advances     advance payments taken from a patient and how much of each is used
 *   payments     every receipt (bill payment, advance, claim settlement, refund paid out)
 *   refunds      refund requests and their approval
 *   discounts    discount approval requests
 *   claims       insurance / TPA claims with their stage history
 *   vendorBills  payables (supplier invoices) and their payment
 *   expenses     expense vouchers (create -> approve -> pay)
 *   accounts     cash and bank accounts
 *   bankTxns     deposits, withdrawals, transfers and reconciliation
 *   journals     double-entry vouchers posted by the module (bill, receipt, expense, payable)
 *   audit        one audit trail for every finance action
 *
 * Patients, appointments, admissions, services and tariffs are NOT copied here: they are read from the main
 * hospital DB. Pharmacy bills are read from the pharmacy store. Neither is written to by this module.
 */
import { useSyncExternalStore } from 'react';

export type FRec = { id: string; [key: string]: any };
export const FIN_COLLECTIONS = ['packages', 'bills', 'advances', 'payments', 'refunds', 'discounts', 'claims', 'vendorBills', 'expenses', 'accounts', 'bankTxns', 'journals', 'audit'] as const;
export type FinCollection = (typeof FIN_COLLECTIONS)[number];
export type FinDb = Record<FinCollection, FRec[]> & { counters: Record<string, number> };

export class FinError extends Error {
  constructor(message: string) { super(message); this.name = 'FinError'; }
}

const STORAGE_KEY = 'medixpro.finance.v1';

/** Cash and bank accounts every hospital starts with; more can be added on the Cash & Bank page. */
const DEFAULT_ACCOUNTS: FRec[] = [
  { id: 'facc-cash', code: 'CASH-01', name: 'Cash in Hand - Billing Counter', kind: 'Cash', bankName: '', accountNo: '', ifsc: '', branch: '', opening: 0, status: 'Active' },
  { id: 'facc-bank', code: 'BANK-01', name: 'HDFC Bank - Current A/c', kind: 'Bank', bankName: 'HDFC Bank', accountNo: '50200012345678', ifsc: 'HDFC0000123', branch: 'Main Branch', opening: 0, status: 'Active' },
];

/** Starter package master: a package is a fixed price for a list of services. */
const DEFAULT_PACKAGES: FRec[] = [
  { id: 'fpkg-1', code: 'PKG-001', name: 'Normal Delivery Package', category: 'Maternity', price: 25000, days: 3, payerType: 'General', inclusions: ['Delivery charges', 'General ward bed - 3 days', 'Routine investigations', 'Doctor visits', 'Medicines during stay'], exclusions: ['Caesarean section', 'NICU care'], status: 'Active' },
  { id: 'fpkg-2', code: 'PKG-002', name: 'Master Health Check-up', category: 'Health Check', price: 4500, days: 1, payerType: 'General', inclusions: ['Consultation', 'CBC, Lipid Profile, LFT, KFT', 'Urine routine', 'Chest X-Ray', 'ECG'], exclusions: ['Specialist opinion', 'Medicines'], status: 'Active' },
  { id: 'fpkg-3', code: 'PKG-003', name: 'Cardiac Evaluation Package', category: 'Cardiology', price: 7500, days: 1, payerType: 'General', inclusions: ['Cardiology consultation', 'ECG', '2D Echo', 'Lipid Profile'], exclusions: ['Angiography', 'Admission charges'], status: 'Active' },
  { id: 'fpkg-4', code: 'PKG-004', name: 'ICU Care Package (per day)', category: 'Critical Care', price: 9500, days: 1, payerType: 'General', inclusions: ['ICU bed', 'Monitoring', 'Intensivist visits', 'Nursing care'], exclusions: ['Ventilator charges', 'Medicines and consumables'], status: 'Active' },
];

const fresh = (): FinDb => ({
  packages: DEFAULT_PACKAGES.map((p) => ({ ...p, createdAt: '', log: [] })), bills: [], advances: [], payments: [], refunds: [], discounts: [], claims: [],
  vendorBills: [], expenses: [], accounts: DEFAULT_ACCOUNTS.map((a) => ({ ...a, log: [] })), bankTxns: [], journals: [], audit: [], counters: {},
});
const SERVER_DB: FinDb = fresh();

let state: FinDb | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function persist() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
  catch { throw new FinError('The browser storage is full, so this change could not be saved.'); }
}

function load(): FinDb {
  if (state) return state;
  if (typeof window === 'undefined') return SERVER_DB;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) { state = { ...fresh(), ...JSON.parse(raw) } as FinDb; return state; }
  } catch { /* damaged data: start again */ }
  state = fresh();
  try { persist(); } catch { /* storage unavailable: keep working in memory */ }
  return state;
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => { if (e.key === STORAGE_KEY) { state = null; emit(); } });
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const getFin = (): FinDb => load();
export const useFin = (): FinDb => useSyncExternalStore(subscribe, load, () => SERVER_DB);

/** Applies a change to a copy; saves and notifies only when the whole change succeeded. */
export function finCommit<T>(change: (d: FinDb) => T): T {
  const draft: FinDb = JSON.parse(JSON.stringify(load()));
  const result = change(draft);
  const previous = state;
  state = draft;
  try { persist(); } catch (e) { state = previous; throw e; }
  emit();
  return result;
}

/** Next finance document number for the financial year, e.g. INV/26-27/0004 (never reused). */
export function finNo(d: FinDb, prefix: string, date?: string): string {
  const t = date || new Date().toISOString().slice(0, 10);
  const [y, m] = t.split('-').map(Number); const s = m >= 4 ? y : y - 1;
  const key = `${prefix}/${String(s).slice(2)}-${String(s + 1).slice(2)}`;
  d.counters[key] = (d.counters[key] || 0) + 1;
  return `${key}/${String(d.counters[key]).padStart(4, '0')}`;
}

export const finUid = (prefix: string) => `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
export const byId = (rows: FRec[], id: string) => rows.find((r) => r.id === id);
export const today = () => new Date().toISOString().slice(0, 10);
export const nowIso = () => new Date().toISOString();
