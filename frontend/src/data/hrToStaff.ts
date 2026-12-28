/**
 * Doctor & Staff Master side of the HR link: every active HR employee (doctor, nurse, technician, administrative, support) that is
 * not yet in the Doctor & Staff Master is added there, so both lists show the same people. It only ADDS; nothing is changed or removed.
 */
import { create, getDb, type Row } from '@/data/db';
import { getHr } from '@/data/hr/store';

export const plainName = (v: any) => String(v ?? '').toLowerCase().replace(/\b(dr|mr|mrs|ms|miss|prof)\b\.?/g, '').replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();

const isActive = (e: Row) => !['Relieved', 'Terminated'].includes(e.status);
const samePerson = (e: Row, s: Row) => s.hrEmployeeId === e.id || (e.email && String(s.email || '').toLowerCase() === String(e.email).toLowerCase())
  || (e.phone && String(s.phone || '') === String(e.phone)) || plainName(s.name) === plainName(`${e.firstName} ${e.lastName}`);

/** True when syncStaffFromHr() would add this person again after a delete. */
export const isActiveInHr = (staff: Row) => (getHr().employees as Row[]).some((e) => isActive(e) && e.adminStaffId == null && samePerson(e, staff));

export function syncStaffFromHr() {
  if (typeof window === 'undefined') return;
  let hr; let db;
  try { hr = getHr(); db = getDb(); } catch { return; }
  const known = (e: Row) => (db.staff as Row[]).some((s) => samePerson(e, s));
  const missing = (hr.employees as Row[]).filter((e) => isActive(e) && e.adminStaffId == null && !known(e));
  if (!missing.length) return;
  for (const e of missing) {
    try {
      const cur = getDb();
      const hd = (hr.departments as Row[]).find((x) => x.id === e.departmentId); const des = (hr.designations as Row[]).find((x) => x.id === e.designationId);
      const staffType = e.type === 'Doctor' ? 'Doctor' : e.type === 'Clinical' ? (/nurse|nursing/i.test(`${des?.name} ${hd?.name}`) ? 'Nurse' : 'Technician') : (/house|ward|attendant|security|support/i.test(`${des?.name} ${hd?.name}`) ? 'Support' : 'Administrative');
      let dept = (cur.departments as Row[]).find((x) => String(x.name).toLowerCase() === String(hd?.name || '').toLowerCase());
      if (!dept && hd) dept = create('departments', { name: hd.name, code: String(hd.code || hd.name).toUpperCase().slice(0, 6), type: e.type === 'Non-Clinical' ? 'Administrative' : 'Clinical', status: 'Active' });
      if (!dept) continue;
      const nums = (cur.staff as Row[]).map((s) => Number(String(s.employeeId || '').match(/(\d+)\s*$/)?.[1] || 0));
      const employeeId = `EMP-${String(Math.max(0, ...nums) + 1).padStart(3, '0')}`;
      const name = `${e.type === 'Doctor' ? 'Dr. ' : ''}${e.firstName} ${e.lastName === '-' ? '' : e.lastName}`.trim();
      const role = staffType === 'Doctor' ? 'Doctor' : staffType === 'Nurse' ? 'Nurse' : staffType === 'Technician' ? 'Technician' : 'Support Staff';
      const emailTaken = e.email && (cur.staff as Row[]).some((s) => String(s.email || '').toLowerCase() === String(e.email).toLowerCase());
      create('staff', { employeeId, name, staffType, status: 'Active', departmentId: dept.id, designation: des?.name || staffType, role, joiningDate: e.doj || '', specialization: e.qualification || '',
        consultationFee: '', registrationNo: '', phone: e.phone || '', email: emailTaken ? '' : (e.email || ''), hrEmployeeId: e.id });
    } catch { /* this person could not be added (a rule of the master): skip, the rest still go in */ }
  }
}
