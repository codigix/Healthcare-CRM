/**
 * Pharmacy roles and what each may do. The signed-in user works as one role at a time ("Working as" in the page
 * header); buttons for actions the role may not perform are switched off, with a tooltip naming who can.
 */
import { useSyncExternalStore } from 'react';

export const PH_ROLES = ['Chief Pharmacist', 'Pharmacy Manager', 'Pharmacist', 'Pharmacy Assistant', 'Pharmacy Storekeeper'] as const;
export type PhRole = (typeof PH_ROLES)[number];

export type PhPerm =
  | 'master.edit' | 'queue.manage' | 'dispense' | 'cd.dispense' | 'cd.verify'
  | 'bill.collect' | 'bill.discount' | 'return.create' | 'return.approve' | 'supplier.return'
  | 'batch.manage' | 'stock.transfer' | 'adjust.create' | 'adjust.approve'
  | 'purchase.create' | 'supplier.edit' | 'supplier.approve';

const MATRIX: Record<string, PhPerm[]> = {
  'Pharmacy Manager': ['master.edit', 'queue.manage', 'dispense', 'bill.collect', 'bill.discount', 'return.create', 'return.approve', 'supplier.return', 'batch.manage', 'stock.transfer', 'adjust.create', 'adjust.approve', 'purchase.create', 'supplier.edit', 'supplier.approve'],
  Pharmacist: ['queue.manage', 'dispense', 'cd.dispense', 'cd.verify', 'bill.collect', 'return.create', 'batch.manage', 'adjust.create', 'purchase.create'],
  'Pharmacy Assistant': ['queue.manage', 'bill.collect', 'return.create'],
  'Pharmacy Storekeeper': ['batch.manage', 'stock.transfer', 'adjust.create', 'supplier.return', 'purchase.create'],
};

/** The Chief Pharmacist may do everything (including controlled drugs). */
export const phCan = (role: string, perm: PhPerm) => role === 'Chief Pharmacist' || !!MATRIX[role]?.includes(perm);
export const phWhoCan = (perm: PhPerm) => ['Chief Pharmacist', ...Object.keys(MATRIX).filter((r) => MATRIX[r].includes(perm))].join(', ');

const KEY = 'medixpro.pharmacy.role';
let current: string | null = null;
const listeners = new Set<() => void>();
const read = (): string => {
  if (current) return current;
  if (typeof window === 'undefined') return 'Chief Pharmacist';
  try { const v = localStorage.getItem(KEY); current = v && (PH_ROLES as readonly string[]).includes(v) ? v : 'Chief Pharmacist'; } catch { current = 'Chief Pharmacist'; }
  return current;
};
export function setPhRole(role: string) {
  current = role;
  try { localStorage.setItem(KEY, role); } catch { /* storage unavailable */ }
  listeners.forEach((l) => l());
}
export const usePhRole = () => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, read, () => 'Chief Pharmacist');
