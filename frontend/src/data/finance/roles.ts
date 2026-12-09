/**
 * Finance roles and what each may do. The signed-in user works as one role at a time ("Working as" in the page
 * header); buttons for actions the role may not perform are switched off, with a tooltip naming who can.
 */
import { useSyncExternalStore } from 'react';

export const FIN_ROLES = ['Finance Controller', 'Finance Manager', 'Accounts Manager', 'Accountant', 'Billing Executive', 'Cashier'] as const;
export type FinRole = (typeof FIN_ROLES)[number];

export type FinPerm =
  | 'bill.create' | 'bill.cancel' | 'package.edit'
  | 'advance.collect' | 'payment.collect' | 'refund.request' | 'refund.approve' | 'discount.request' | 'discount.approve'
  | 'claim.manage' | 'claim.settle'
  | 'ap.manage' | 'ap.pay' | 'journal.post' | 'expense.create' | 'expense.approve' | 'bank.manage';

const MATRIX: Record<string, FinPerm[]> = {
  'Finance Manager': ['bill.create', 'bill.cancel', 'package.edit', 'advance.collect', 'payment.collect', 'refund.request', 'refund.approve', 'discount.request', 'discount.approve', 'claim.manage', 'claim.settle', 'ap.manage', 'ap.pay', 'journal.post', 'expense.create', 'expense.approve', 'bank.manage'],
  'Accounts Manager': ['bill.create', 'package.edit', 'payment.collect', 'refund.approve', 'discount.approve', 'claim.manage', 'claim.settle', 'ap.manage', 'ap.pay', 'journal.post', 'expense.create', 'expense.approve', 'bank.manage'],
  Accountant: ['journal.post', 'ap.manage', 'expense.create', 'bank.manage', 'claim.manage'],
  'Billing Executive': ['bill.create', 'advance.collect', 'payment.collect', 'refund.request', 'discount.request', 'claim.manage'],
  Cashier: ['payment.collect', 'advance.collect', 'refund.request', 'bank.manage'],
};

/** The Finance Controller may do everything. */
export const finCan = (role: string, perm: FinPerm) => role === 'Finance Controller' || !!MATRIX[role]?.includes(perm);
export const finWhoCan = (perm: FinPerm) => ['Finance Controller', ...Object.keys(MATRIX).filter((r) => MATRIX[r].includes(perm))].join(', ');

const KEY = 'medixpro.finance.role';
let current: string | null = null;
const listeners = new Set<() => void>();
const read = (): string => {
  if (current) return current;
  if (typeof window === 'undefined') return 'Finance Controller';
  try { const v = localStorage.getItem(KEY); current = v && (FIN_ROLES as readonly string[]).includes(v) ? v : 'Finance Controller'; } catch { current = 'Finance Controller'; }
  return current;
};
export function setFinRole(role: string) {
  current = role;
  try { localStorage.setItem(KEY, role); } catch { /* storage unavailable */ }
  listeners.forEach((l) => l());
}
export const useFinRole = () => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, read, () => 'Finance Controller');
