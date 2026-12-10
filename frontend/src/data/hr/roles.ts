/**
 * Roles of the Human Resources module and what each may do. The signed-in user works as one role at a time
 * ("Working as" in the page header); buttons for actions the role may not perform are switched off.
 * "HR Admin" may do everything (setup and demos).
 */
import { useSyncExternalStore } from 'react';

export const HR_ROLES = ['HR Admin', 'HR Manager', 'Recruiter', 'Payroll Executive', 'Attendance Manager', 'Department Head', 'Employee', 'Hospital Management'] as const;

export type Perm =
  | 'master.edit'
  | 'employee.register' | 'employee.edit' | 'doc.verify' | 'credential.manage' | 'assign.manage'
  | 'roster.manage' | 'roster.approve' | 'attendance.mark' | 'attendance.lock' | 'leave.apply' | 'leave.approve' | 'leave.hr'
  | 'payroll.settings' | 'payroll.assign' | 'tax.declare' | 'tax.verify' | 'payroll.run' | 'payroll.verify' | 'payroll.approve' | 'payroll.pay' | 'payroll.reports'
  | 'perf.manage' | 'perf.review' | 'perf.self' | 'compliance.manage' | 'exit.manage' | 'exit.approve' | 'exit.clear';

const MATRIX: Record<string, Perm[]> = {
  'HR Manager': ['master.edit', 'employee.register', 'employee.edit', 'doc.verify', 'credential.manage', 'assign.manage',
    'roster.manage', 'roster.approve', 'leave.hr', 'leave.approve', 'payroll.settings', 'payroll.assign', 'tax.verify', 'payroll.verify', 'payroll.approve', 'payroll.reports', 'perf.manage', 'perf.self', 'compliance.manage', 'exit.manage', 'exit.clear'],
  Recruiter: ['employee.register', 'doc.verify'],
  'Payroll Executive': ['payroll.assign', 'tax.verify', 'payroll.run', 'payroll.verify', 'payroll.pay', 'payroll.reports', 'exit.clear'],
  'Attendance Manager': ['roster.manage', 'attendance.mark', 'attendance.lock', 'leave.hr'],
  'Department Head': ['roster.approve', 'attendance.mark', 'leave.approve', 'perf.review', 'perf.self', 'exit.clear', 'leave.apply'],
  Employee: ['leave.apply', 'tax.declare', 'perf.self'],
  'Hospital Management': ['payroll.approve', 'exit.approve', 'perf.manage'],
};
export const can = (role: string, perm: Perm) => role === 'HR Admin' || !!MATRIX[role]?.includes(perm);
export const whoCan = (perm: Perm) => ['HR Admin', ...Object.keys(MATRIX).filter((r) => MATRIX[r].includes(perm))].join(', ');

const KEY = 'medixpro.hr.role';
let current: string | null = null;
const listeners = new Set<() => void>();
const read = (): string => {
  if (current) return current;
  if (typeof window === 'undefined') return 'HR Admin';
  try { const v = localStorage.getItem(KEY); current = v && (HR_ROLES as readonly string[]).includes(v) ? v : 'HR Admin'; } catch { current = 'HR Admin'; }
  return current;
};
export function setActingRole(role: string) { current = role; try { localStorage.setItem(KEY, role); } catch { /* storage unavailable */ } listeners.forEach((l) => l()); }
export const useActingRole = () => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, read, () => 'HR Admin');
