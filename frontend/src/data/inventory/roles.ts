/**
 * Roles of the Inventory & Procurement module and what each may do.
 * The signed-in user works as one role at a time ("Working as" in the page header); buttons for actions the role
 * may not perform are switched off. "Inventory Admin" may do everything (used for setup and demos).
 */
import { useSyncExternalStore } from 'react';

export const INV_ROLES = [
  'Inventory Admin', 'Department Requester', 'Storekeeper', 'Store Manager', 'Purchase Executive',
  'Procurement Manager', 'Purchase Approver', 'Inventory Manager', 'Accounts Team',
] as const;
export type InvRole = (typeof INV_ROLES)[number];

export type Perm =
  | 'master.edit' | 'vendor.edit' | 'vendor.approve' | 'warehouse.edit'
  | 'request.create' | 'stock.issue' | 'pr.create' | 'pr.approve'
  | 'rfq.manage' | 'quote.enter' | 'quote.select' | 'po.create' | 'po.approve' | 'po.send'
  | 'grn.receive' | 'qc.inspect' | 'grn.generate' | 'preturn.manage'
  | 'transfer.manage' | 'adjust.create' | 'adjust.approve' | 'count.do' | 'count.approve' | 'deptreturn.create' | 'deptreturn.accept' | 'batch.manage'
  | 'invoice.enter' | 'invoice.verify' | 'invoice.approve' | 'payment.record' | 'asset.edit';

const STORE: Perm[] = ['request.create', 'stock.issue', 'pr.create', 'grn.receive', 'qc.inspect', 'transfer.manage', 'adjust.create', 'count.do', 'deptreturn.create', 'deptreturn.accept', 'preturn.manage', 'batch.manage'];
const MATRIX: Record<string, Perm[]> = {
  'Department Requester': ['request.create', 'deptreturn.create', 'pr.create'],
  Storekeeper: STORE,
  'Store Manager': [...STORE, 'grn.generate', 'adjust.approve', 'count.approve', 'warehouse.edit', 'asset.edit'],
  'Purchase Executive': ['pr.create', 'rfq.manage', 'quote.enter', 'po.create', 'po.send', 'vendor.edit', 'preturn.manage', 'invoice.enter'],
  'Procurement Manager': ['rfq.manage', 'quote.enter', 'quote.select', 'po.create', 'po.approve', 'po.send', 'vendor.edit', 'vendor.approve', 'preturn.manage', 'invoice.approve'],
  'Purchase Approver': ['pr.approve', 'po.approve', 'invoice.approve'],
  'Inventory Manager': ['master.edit', 'warehouse.edit', 'adjust.approve', 'count.approve', 'count.do', 'batch.manage', 'asset.edit'],
  'Accounts Team': ['invoice.enter', 'invoice.verify', 'payment.record'],
};

export const can = (role: string, perm: Perm) => role === 'Inventory Admin' || !!MATRIX[role]?.includes(perm);
/** The roles that may perform an action, for the tooltip of a switched-off button. */
export const whoCan = (perm: Perm) => ['Inventory Admin', ...Object.keys(MATRIX).filter((r) => MATRIX[r].includes(perm))].join(', ');

// ---------------------------------------------------------------- the role the user is working as
const KEY = 'medixpro.inventory.role';
let current: string | null = null;
const listeners = new Set<() => void>();
const read = (): string => {
  if (current) return current;
  if (typeof window === 'undefined') return 'Inventory Admin';
  try { const v = localStorage.getItem(KEY); current = v && (INV_ROLES as readonly string[]).includes(v) ? v : 'Inventory Admin'; } catch { current = 'Inventory Admin'; }
  return current;
};
export function setActingRole(role: string) {
  current = role;
  try { localStorage.setItem(KEY, role); } catch { /* storage unavailable */ }
  listeners.forEach((l) => l());
}
export const useActingRole = () => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, read, () => 'Inventory Admin');
