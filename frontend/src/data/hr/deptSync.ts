/**
 * Keeps HR in step with the Hospital Administration masters. It only ADDS what HR does not have yet:
 *  - every Department Master department becomes an HR department;
 *  - every active person of the Doctor & Staff Master (doctors, nurses, technicians, administrative, support) becomes an HR employee.
 * HR's own departments, employees and payroll are never changed or removed.
 */
import { getDb } from '@/data/db';
import { plainName, syncStaffFromHr } from '@/data/hrToStaff';
import { commit, getHr, nextCode, norm, nowIso, uid, type Rec } from './store';

const TYPE_OF: Record<string, string> = { Doctor: 'Doctor', Nurse: 'Clinical', Technician: 'Clinical' };

export function syncDepartmentsFromAdmin() {
  if (typeof window === 'undefined') return;
  let adm: Rec[] = [];
  try { adm = (getDb().departments || []) as Rec[]; } catch { return; }
  const hr = getHr();
  const have = new Set(hr.departments.map((r) => norm(r.name)));
  const codes = new Set(hr.departments.map((r) => norm(r.code)));
  const missing = adm.filter((a) => a.name && !have.has(norm(a.name)));
  if (!missing.length) return;
  commit((d) => {
    for (const a of missing) {
      let code = String(a.code || a.name).replace(/[^A-Za-z0-9]/g, '').slice(0, 5).toUpperCase() || 'DEP'; const base = code; let n = 1;
      while (codes.has(norm(code))) code = `${base}${++n}`;
      codes.add(norm(code));
      d.departments.push({ id: `d_adm_${a.id}`, name: String(a.name), code, head: '', status: String(a.status || 'Active') === 'Inactive' ? 'Inactive' : 'Active' });
    }
  });
}

export function syncStaffFromAdmin() {
  if (typeof window === 'undefined') return;
  let staff: Rec[] = []; let adept: Rec[] = [];
  try { const db = getDb(); staff = (db.staff || []) as Rec[]; adept = (db.departments || []) as Rec[]; } catch { return; }
  const hr = getHr();
  const people = staff.filter((s) => s.name && String(s.status || 'Active') !== 'Inactive');
  const known = (s: Rec) => hr.employees.some((e) => e.adminStaffId === s.id
    || (s.email && norm(e.email) === norm(s.email)) || (s.phone && String(e.phone) === String(s.phone))
    || plainName(`${e.firstName} ${e.lastName}`) === plainName(s.name));
  const missing = people.filter((s) => !known(s));
  if (!missing.length) return;
  commit((d) => {
    for (const s of missing) {
      const aDept = adept.find((x) => x.id === s.departmentId);
      const dept = d.departments.find((x) => norm(x.name) === norm(aDept?.name)) || d.departments.find((x) => x.status !== 'Inactive');
      if (!dept) continue;
      const dname = String(s.designation || s.staffType || 'Staff').trim();
      let des = d.designations.find((x) => norm(x.name) === norm(dname) && x.departmentId === dept.id) || d.designations.find((x) => norm(x.name) === norm(dname));
      if (!des) {
        const clinical = !!TYPE_OF[s.staffType];
        des = { id: `g_adm_${s.id}`, name: dname, code: dname.replace(/[^A-Za-z]/g, '').slice(0, 4).toUpperCase() || 'STF', departmentId: dept.id, grade: s.staffType === 'Doctor' ? 'Consultant' : 'Staff', clinical, status: 'Active' };
        d.designations.push(des);
      }
      const parts = String(s.name).replace(/^(dr|mr|mrs|ms)\.?\s+/i, '').trim().split(/\s+/);
      const firstName = parts[0] || 'Staff'; const lastName = parts.slice(1).join(' ') || '-';
      const doj = String(s.joiningDate || '').slice(0, 10) || new Date().toISOString().slice(0, 10);
      const e: Rec = {
        id: uid('emp'), code: nextCode(d.employees, 'code', 'EMP'), firstName, lastName, gender: 'Other', dob: '', doj, departmentId: des.departmentId === dept.id ? dept.id : des.departmentId, designationId: des.id,
        shiftId: d.shifts.find((x) => x.id === 'sh_gen')?.id || d.shifts[0]?.id || '', weeklyOff: [0], type: TYPE_OF[s.staffType] || 'Non-Clinical', employmentType: s.staffType === 'Doctor' ? 'Consultant' : 'Permanent',
        email: String(s.email || ''), phone: String(s.phone || ''), address: '', qualification: String(s.specialization || ''), bloodGroup: '', emergencyName: '', emergencyPhone: '', reportingToId: '',
        status: 'Active', adminStaffId: s.id, source: 'Doctor & Staff Master', createdAt: nowIso(), createdBy: 'Doctor & Staff Master', log: [],
      };
      d.employees.push(e);
      d.assignments.push({ id: uid('asg'), employeeId: e.id, effectiveFrom: doj, departmentId: e.departmentId, designationId: e.designationId, reportingToId: '', reason: 'Joining', createdAt: nowIso(), createdBy: 'Doctor & Staff Master' });
    }
  });
}

/** Runs both: departments first, so a new person lands in the right department. */
export function syncFromAdmin() { syncDepartmentsFromAdmin(); syncStaffFromAdmin(); syncStaffFromHr(); }
