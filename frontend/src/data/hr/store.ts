/**
 * Browser JSON database for the Human Resources module (frontend only, no backend).
 * The whole module lives in ONE JSON document in localStorage under its own key, so it never touches the data of the
 * other modules. First visit loads the starter data from seed.json. Pages read with useHr() and write with commit(),
 * which applies a change to a copy and saves it only if no rule failed (an HrError is shown to the user).
 */
import { useSyncExternalStore } from 'react';
import seed from './seed.json';

export type Rec = { id?: any; [key: string]: any };
export const MASTER_COLLECTIONS = ['departments', 'designations', 'shifts', 'leaveTypes', 'holidays', 'salaryComponents', 'salaryStructures'] as const;
export const DOC_COLLECTIONS = [
  'requisitions', 'candidates', 'interviews', 'employees', 'documents', 'credentials', 'onboarding', 'assignments', 'rosters', 'weekRosters', 'attendance', 'locks',
  'leaves', 'declarations', 'payAssign', 'runs', 'cycles', 'reviews', 'compliance', 'exits', 'history',
] as const;
export type HrCollection = (typeof MASTER_COLLECTIONS)[number] | (typeof DOC_COLLECTIONS)[number];
export type HrDb = Record<HrCollection, Rec[]> & { counters: Record<string, number>; settings: Rec };

export class HrError extends Error { constructor(message: string) { super(message); this.name = 'HrError'; } }

const STORAGE_KEY = 'medixpro.hr.v1';
/** Recruitment and onboarding are no longer part of the workflow: an employee is Active as soon as registered. */
const retire = (db: any) => { db.weekRosters ||= []; for (const e of db.employees || []) if (e.status === 'Onboarding') e.status = 'Active'; return db as HrDb; };
const fresh = (): HrDb => retire(JSON.parse(JSON.stringify(seed)));
const SERVER_DB: HrDb = fresh();
let state: HrDb | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function persist() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
  catch { throw new HrError('The browser storage is full, so this change could not be saved.'); }
}
/** Brings already-saved data up to the Nov-2026 PF rules without touching paid/approved runs:
 *  - effective-dated EPF/EPS/EDLI ceilings (EPF & EDLI to 25,000 from 17 Sep 2026, EPS pensionable wage kept at 15,000);
 *  - a separate EPS ceiling in settings;
 *  - the fixed Special Allowance classified as a PF (statutory) wage in every structure (Basic already is; HRA, conveyance and medical stay excluded);
 *  - an EPS membership status on each salary assignment (new joiners on/after the ceiling date are left Pending Verification, not assumed members).
 *  Historical salary slips and run lines keep their own stored figures and are never recalculated here. */
function migratePf(out: any) {
  const c = out.settings?.epf; if (c) {
    if (c.epsCeiling == null) c.epsCeiling = c.wageCeiling;
    if (!Array.isArray(c.ceilings)) c.ceilings = [];
    if (!c.ceilings.some((r: Rec) => r.from === '2026-09-17')) c.ceilings.push({ from: '2026-09-17', epf: 25000, eps: 15000, edli: 25000, note: 'S.O. 5109(E): EPF & EDLI ceiling to 25,000; EPS pensionable wage retained at 15,000' });
  }
  for (const st of out.salaryStructures || []) for (const l of st.lines || []) { if (l.code === 'SPL' || l.calc === 'Balance' || l.code === 'BASIC') l.pfWage = true; }
  const empById = new Map((out.employees || []).map((e: Rec) => [e.id, e]));
  for (const a of out.payAssign || []) {
    if (a.epsStatus) continue;
    const e: any = empById.get(a.employeeId);
    a.epsStatus = !a.pfApplicable ? 'Not eligible' : (e?.doj && e.doj >= '2026-09-17') ? 'Pending Verification' : 'Member';
    a.pfMembershipDate ??= ''; a.prevPfMember ??= false; a.epsEligibleFrom ??= '';
  }
}
/** Adds the starter employee Aarav Deshmukh (joined 05-11-2026, with his salary, documents and November attendance) to already saved data, without touching anything else. */
function addDemoEmployee(out: any, s: HrDb) {
  // his salary is left for you to assign by hand: take back the one an earlier version added automatically
  out.payAssign = (out.payAssign || []).filter((p: Rec) => !String(p.id).startsWith('pas_aarav_'));
  const src: Rec | undefined = s.employees.find((e: Rec) => e.firstName === 'Aarav' && e.lastName === 'Deshmukh');
  if (!src || out.employees.some((e: Rec) => e.firstName === 'Aarav' && e.lastName === 'Deshmukh')) return;
  const id = 'emp_aarav'; const own = (r: Rec) => r.employeeId === src.id;
  const clone = (rows: Rec[], tag: string) => rows.filter(own).map((r, i) => ({ ...JSON.parse(JSON.stringify(r)), id: `${tag}_aarav_${i + 1}`, employeeId: id }));
  out.employees = [...out.employees, { ...JSON.parse(JSON.stringify(src)), id, code: nextCode(out.employees, 'code', 'EMP') }];
  out.documents = [...(out.documents || []), ...clone(s.documents, 'doc')];
  out.assignments = [...(out.assignments || []), ...clone(s.assignments, 'asg')];
  const have = new Set((out.attendance || []).filter((a: Rec) => a.employeeId === id).map((a: Rec) => a.date));
  out.attendance = [...(out.attendance || []), ...clone(s.attendance, 'att').filter((a: Rec) => !have.has(a.date))];
}
/** Data saved by an older version: keep every saved record, add starter masters it does not have yet, and new collections. */
function upgrade(saved: any): HrDb {
  const s = fresh(); const out: any = { ...s, ...saved };
  for (const c of MASTER_COLLECTIONS) { const have = new Set((saved[c] || []).map((r: Rec) => r.id)); out[c] = [...(saved[c] || []), ...s[c].filter((r) => !have.has(r.id))]; }
  for (const c of DOC_COLLECTIONS) if (!Array.isArray(saved[c])) out[c] = s[c] || [];
  if (!saved.counters) out.counters = s.counters;
  out.settings = { ...s.settings, ...(saved.settings || {}) };
  migratePf(out);
  addDemoEmployee(out, s);
  return retire(out);
}
function load(): HrDb {
  if (state) return state;
  if (typeof window === 'undefined') return SERVER_DB;
  try { const raw = localStorage.getItem(STORAGE_KEY); if (raw) { state = upgrade(JSON.parse(raw)); try { persist(); } catch { /* keep in memory */ } return state; } } catch { /* damaged data: start again */ }
  state = fresh(); try { persist(); } catch { /* keep in memory */ }
  return state;
}
if (typeof window !== 'undefined') window.addEventListener('storage', (e) => { if (e.key === STORAGE_KEY) { state = null; emit(); } });
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const getHr = (): HrDb => load();
export const useHr = (): HrDb => useSyncExternalStore(subscribe, load, () => SERVER_DB);

/** Applies a change to a copy of the data; saves and notifies only when the whole change succeeded. */
export function commit<T>(change: (d: HrDb) => T): T {
  const draft: HrDb = JSON.parse(JSON.stringify(load()));
  const result = change(draft);
  const previous = state; state = draft;
  try { persist(); } catch (e) { state = previous; throw e; }
  emit();
  return result;
}
export function resetHr() { state = fresh(); persist(); emit(); }
export function exportHrJson() {
  const url = URL.createObjectURL(new Blob([JSON.stringify(load(), null, 1)], { type: 'application/json' }));
  const a = document.createElement('a'); a.href = url; a.download = `medixpro-hr-${today()}.json`; a.click(); URL.revokeObjectURL(url);
}

// ---------------------------------------------------------------- helpers
export const nowIso = () => new Date().toISOString();
const p2 = (n: number) => String(n).padStart(2, '0');
export const ymd = (d: Date) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const today = () => ymd(new Date());
export const addDays = (date: string, n: number) => { const d = new Date(`${date}T00:00:00`); d.setDate(d.getDate() + n); return ymd(d); };
export const daysBetween = (from: string, to: string) => Math.round((new Date(`${to}T00:00:00`).getTime() - new Date(`${from}T00:00:00`).getTime()) / 86400000);
export const uid = (prefix: string) => `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
export const norm = (v: any) => String(v ?? '').trim().toLowerCase();
export const blank = (v: any) => v === undefined || v === null || String(v).trim() === '';
export const num = (v: any) => (blank(v) ? 0 : Number(v));
export const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;
export const isWhole = (v: any) => !blank(v) && Number.isInteger(Number(v));
export const byId = (rows: Rec[], id: string) => rows.find((r) => r.id === id);
export const nameOf = (rows: Rec[], id: string, field = 'name') => (id ? byId(rows, id)?.[field] || '-' : '-');
export function must<T>(v: T | undefined | null, what: string): T { if (!v) throw new HrError(`${what} no longer exists`); return v; }
export const daysInMonth = (ym: string) => { const [y, m] = ym.split('-').map(Number); return new Date(y, m, 0).getDate(); };
export const monthOf = (date: string) => date.slice(0, 7);
export const addMonths = (ym: string, n: number) => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}`; };
/** Indian financial year of a date, e.g. 2026-12-09 -> "26-27". */
export const fyOf = (date = today()) => { const [y, m] = date.split('-').map(Number); const s = m >= 4 ? y : y - 1; return `${String(s).slice(2)}-${String(s + 1).slice(2)}`; };
export const fyStartYear = (ym: string) => { const [y, m] = ym.split('-').map(Number); return m >= 4 ? y : y - 1; };
/** Next document number in the series for the financial year, e.g. REQ/26-27/0003. */
export function docNo(d: HrDb, prefix: string, date = today()): string {
  const key = `${prefix}/${fyOf(date)}`; d.counters[key] = (d.counters[key] || 0) + 1;
  return `${key}/${String(d.counters[key]).padStart(4, '0')}`;
}
export const peekNo = (d: HrDb, prefix: string, date = today()) => { const key = `${prefix}/${fyOf(date)}`; return `${key}/${String((d.counters[key] || 0) + 1).padStart(4, '0')}`; };
/** Next running code such as EMP-0014 from the highest number already used. */
export function nextCode(rows: Rec[], field: string, prefix: string, width = 4): string {
  let max = 0; for (const r of rows) { const m = String(r[field] ?? '').match(/(\d+)\s*$/); if (m) max = Math.max(max, Number(m[1])); }
  return `${prefix}${String(max + 1).padStart(width, '0')}`;
}

export type Actor = { name?: string; role?: string; department?: string } | null | undefined;
export const actorName = (u: Actor) => u?.name || 'Unknown user';
export const logTo = (doc: Rec, user: Actor, action: string, note = '') => { (doc.log ||= []).push({ at: nowIso(), by: actorName(user), role: user?.role || '', action, note }); };
/** Module-wide audit trail line (masters, employee changes, payroll settings). */
export const audit = (d: HrDb, entity: string, recordId: string, action: string, user: Actor, note = '') =>
  d.history.push({ id: uid('his'), entity, recordId, action, note, by: actorName(user), role: user?.role || '', at: nowIso() });
export const fullName = (e?: Rec) => (e ? `${e.firstName || ''} ${e.lastName || ''}`.trim() : '-');
export const empLabel = (d: HrDb, id: string) => { const e = byId(d.employees, id); return e ? `${e.code} · ${fullName(e)}` : '-'; };
