/** Setup masters: departments, designations, shifts, leave types, holidays, salary components. One generic definition drives both validation and the page. */
import { type Actor, type HrDb, type Rec, HrError, actorName, audit, blank, byId, commit, norm, nowIso, uid } from './store';

export type MField = { key: string; label: string; type: 'text' | 'number' | 'select' | 'date' | 'time' | 'check'; required?: boolean; options?: string[]; ref?: 'departments' | 'employees'; hint?: string; min?: number; max?: number; upper?: boolean };
export type MDef = { coll: 'departments' | 'designations' | 'shifts' | 'leaveTypes' | 'holidays' | 'salaryComponents'; title: string; single: string; unique: string[]; fields: MField[]; columns: string[]; usedBy?: (d: HrDb, id: string) => string };

const inUse = (d: HrDb, field: string, id: string) => d.employees.filter((e) => e[field] === id && !['Relieved', 'Terminated'].includes(e.status)).length;
export const MASTERS: MDef[] = [
  { coll: 'departments', title: 'Departments', single: 'Department', unique: ['name', 'code'], columns: ['name', 'code', 'head'],
    fields: [{ key: 'name', label: 'Department name', type: 'text', required: true }, { key: 'code', label: 'Code', type: 'text', required: true, upper: true, hint: 'Short code, e.g. NUR' },
      { key: 'head', label: 'Head of department', type: 'select', ref: 'employees', hint: 'Type a name or employee code to search. Any active employee can be the head.' }],
    usedBy: (d, id) => { const n = inUse(d, 'departmentId', id); return n ? `${n} active employee(s) are in this department` : ''; } },
  { coll: 'designations', title: 'Designations', single: 'Designation', unique: ['name'], columns: ['name', 'departmentId', 'grade', 'clinical'],
    fields: [{ key: 'name', label: 'Designation', type: 'text', required: true }, { key: 'departmentId', label: 'Department', type: 'select', required: true, ref: 'departments' }, { key: 'grade', label: 'Grade', type: 'select', required: true, options: ['Consultant', 'Manager', 'Supervisor', 'Staff', 'Trainee'] },
      { key: 'clinical', label: 'Clinical role (needs council registration)', type: 'check' }],
    usedBy: (d, id) => { const n = inUse(d, 'designationId', id); return n ? `${n} active employee(s) hold this designation` : ''; } },
  { coll: 'shifts', title: 'Shifts', single: 'Shift', unique: ['name', 'code'], columns: ['name', 'code', 'start', 'end', 'graceMinutes'],
    fields: [{ key: 'name', label: 'Shift name', type: 'text', required: true }, { key: 'code', label: 'Code', type: 'text', required: true, upper: true }, { key: 'start', label: 'Start time', type: 'time', required: true }, { key: 'end', label: 'End time', type: 'time', required: true, hint: 'An end time earlier than the start means the shift runs past midnight' },
      { key: 'graceMinutes', label: 'Grace minutes', type: 'number', min: 0, max: 60 }],
    usedBy: (d, id) => { const n = inUse(d, 'shiftId', id); return n ? `${n} active employee(s) are on this shift` : ''; } },
  { coll: 'leaveTypes', title: 'Leave Types', single: 'Leave type', unique: ['name', 'code'], columns: ['name', 'code', 'annual', 'paid', 'gender'],
    fields: [{ key: 'name', label: 'Leave type', type: 'text', required: true }, { key: 'code', label: 'Code', type: 'text', required: true, upper: true }, { key: 'annual', label: 'Days per year', type: 'number', required: true, min: 0, max: 366 }, { key: 'paid', label: 'Paid leave', type: 'check' },
      { key: 'gender', label: 'Applies to', type: 'select', required: true, options: ['Any', 'Female', 'Male'] }, { key: 'noticeDays', label: 'Apply at least (days in advance)', type: 'number', min: 0, max: 60 }, { key: 'countHolidays', label: 'Count holidays and weekly offs inside the leave', type: 'check' }],
    usedBy: (d, id) => { const n = d.leaves.filter((l) => l.typeId === id && ['Pending Approval', 'Approved'].includes(l.status)).length; return n ? `${n} leave application(s) use this type` : ''; } },
  { coll: 'holidays', title: 'Holidays', single: 'Holiday', unique: ['date'], columns: ['date', 'name'],
    fields: [{ key: 'date', label: 'Date', type: 'date', required: true }, { key: 'name', label: 'Holiday name', type: 'text', required: true }] },
  { coll: 'salaryComponents', title: 'Salary Components', single: 'Salary component', unique: ['code'], columns: ['code', 'name', 'type', 'pfWage'],
    fields: [{ key: 'code', label: 'Code', type: 'text', required: true, upper: true }, { key: 'name', label: 'Component name', type: 'text', required: true }, { key: 'type', label: 'Type', type: 'select', required: true, options: ['Earning'] }, { key: 'pfWage', label: 'Counts as PF wage', type: 'check' }],
    usedBy: (d, id) => { const c = byId(d.salaryComponents, id); const n = c ? d.salaryStructures.filter((s) => s.status === 'Active' && s.lines.some((l: Rec) => l.code === c.code)).length : 0; return n ? `${n} salary structure(s) use this component` : ''; } },
];
export const masterDef = (coll: string) => MASTERS.find((m) => m.coll === coll)!;

export function validateMaster(d: HrDb, def: MDef, f: Rec, id?: string) {
  const e: Record<string, string> = {};
  for (const fl of def.fields) {
    const v = f[fl.key];
    if (fl.required && blank(v) && fl.type !== 'check') { e[fl.key] = `${fl.label} is required`; continue; }
    if (fl.type === 'number' && !blank(v)) { const n = Number(v); if (!Number.isFinite(n) || n < (fl.min ?? 0)) e[fl.key] = `${fl.label} must be ${fl.min ?? 0} or more`; else if (fl.max !== undefined && n > fl.max) e[fl.key] = `${fl.label} cannot be more than ${fl.max}`; }
    if (fl.type === 'text' && !blank(v) && String(v).trim().length > 60) e[fl.key] = `${fl.label} is too long (60 characters at most)`;
    if (fl.type === 'select' && fl.options && !blank(v) && !fl.options.includes(v)) e[fl.key] = `Choose a valid ${fl.label}`;
    if (fl.type === 'select' && fl.ref && !blank(v) && !byId(d[fl.ref], v)) e[fl.key] = `Choose a valid ${fl.label}`;
  }
  if (def.coll === 'departments' && !e.head && !blank(f.head)) { const h = byId(d.employees, f.head); if (!h || ['Relieved', 'Terminated'].includes(h.status)) e.head = 'Choose an active employee'; }
  if (def.coll === 'salaryComponents' && !e.code && !/^[A-Z0-9_]{2,12}$/.test(String(f.code).trim().toUpperCase())) e.code = 'Code can use letters, digits and _ only (2 to 12 characters)';
  if (def.coll === 'shifts' && !e.start && !e.end && f.start === f.end) e.end = 'End time cannot be the same as the start time';
  if (def.coll === 'holidays' && !e.date && !/^\d{4}-\d{2}-\d{2}$/.test(f.date)) e.date = 'Choose a valid date';
  for (const u of def.unique) { if (e[u] || blank(f[u])) continue; if (d[def.coll].some((r) => r.id !== id && norm(r[u]) === norm(f[u]))) e[u] = `${def.single} with this ${def.fields.find((x) => x.key === u)?.label.toLowerCase() || u} already exists`; }
  return e;
}
export function saveMaster(coll: MDef['coll'], f: Rec, user: Actor, id?: string) {
  return commit((d) => {
    const def = masterDef(coll); const errs = validateMaster(d, def, f, id); const k = Object.keys(errs);
    if (k.length) throw new HrError(k.length === 1 ? errs[k[0]] : `Please correct the ${k.length} fields marked in red`);
    const row: Rec = {}; for (const fl of def.fields) { const v = f[fl.key]; row[fl.key] = fl.type === 'number' ? (blank(v) ? 0 : Number(v)) : fl.type === 'check' ? !!v : fl.upper ? String(v).trim().toUpperCase() : String(v ?? '').trim(); }
    if (!id) { const r = { id: uid(coll.slice(0, 3)), ...row, status: 'Active', createdAt: nowIso(), createdBy: actorName(user) }; d[coll].push(r); audit(d, def.single, r.id, 'Created', user, String(row.name || row.code || row.date)); return r; }
    const r = byId(d[coll], id); if (!r) throw new HrError(`${def.single} no longer exists`);
    Object.assign(r, row, { updatedAt: nowIso() }); audit(d, def.single, id, 'Updated', user, String(row.name || row.code || row.date)); return r;
  });
}
export function setMasterStatus(coll: MDef['coll'], id: string, status: 'Active' | 'Inactive', user: Actor) {
  return commit((d) => {
    const def = masterDef(coll); const r = byId(d[coll], id); if (!r) throw new HrError(`${def.single} no longer exists`);
    if (status === 'Inactive' && def.usedBy) { const why = def.usedBy(d, id); if (why) throw new HrError(`Cannot deactivate: ${why}`); }
    r.status = status; audit(d, def.single, id, status === 'Active' ? 'Activated' : 'Deactivated', user, String(r.name || r.code || r.date)); return r;
  });
}
export const activeOf = (rows: Rec[]) => rows.filter((r) => r.status !== 'Inactive');
