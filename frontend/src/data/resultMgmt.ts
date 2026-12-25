// Result Management: Pending Results, Verified Results, Released Reports, Amended Reports and Digital Signature.
// The pages read the same lab and radiology orders as the Investigation / Radiology Workflow desks and use the same step functions
// (verifyResult, finalizeReport, dispatchReport, buildReportPdf). They add: critical values and the critical-call log, delta checks,
// auto-verification of all-normal lab results, PIN-protected e-signatures, a SHA-256 seal of each signed report, and versioned amendments.
// The desks are not changed: a report finalized and dispatched there simply has no e-signature or seal.
import { create, getDb, nextCode, DbError, type Row } from './db';

const nowIso = () => new Date().toISOString();


// ---------------------------------------------------------------- where a result is

// ---------------------------------------------------------------- critical values (adult panic limits) and delta checks


// ---------------------------------------------------------------- digital signatures (add, edit, revoke, delete)
export const DESIGNATIONS = ['Pathologist', 'Microbiologist', 'Biochemist', 'Radiologist', 'Consultant', 'Lab In-charge'];
/** Manually add a new staff member (a signing doctor) from the Digital Signature form. */
export function addSignerStaff(x: { name: string; designation: string; phone?: string; department: string }, by: string): Row {
  const db = getDb(); const name = String(x.name || '').trim();
  if (name.length < 3) throw new DbError('Enter the full name of the new staff member');
  if (!DESIGNATIONS.includes(x.designation)) throw new DbError('Choose the designation of the new staff member');
  if (x.phone && !/^[6-9]\d{9}$/.test(String(x.phone).trim())) throw new DbError('Enter a valid 10-digit mobile number for the new staff member');
  if (db.staff.some((s) => String(s.name).trim().toLowerCase() === name.toLowerCase())) throw new DbError('A staff member with this name already exists. Pick them from the list.');
  const want = x.department === 'Radiology' ? 'radiolog' : 'patholog|laborator|diagnos';
  const dept = db.departments.find((d) => new RegExp(want, 'i').test(String(d.name))) || db.departments[0];
  if (!dept) throw new DbError('Add a department first (Hospital Admin → Departments)');
  return create('staff', { employeeId: nextCode('staff', 'employeeId', 'EMP-'), name, registrationNo: '', staffType: 'Doctor', departmentId: dept.id, designation: x.designation, role: 'Doctor', status: 'Active', phone: String(x.phone || '').trim(), joiningDate: nowIso().slice(0, 10), createdBy: by });
}
// ---------------------------------------------------------------- verify / sign / release

// ---------------------------------------------------------------- amendments
