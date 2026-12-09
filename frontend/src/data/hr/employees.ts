/** Employee master, document verification, doctor credentials, department & designation assignment and onboarding. */
import { type Actor, type HrDb, type Rec, HrError, actorName, addDays, audit, blank, byId, commit, fullName, logTo, nextCode, norm, nowIso, today, uid } from './store';

export const EMP_STATUS = ['Onboarding', 'Active', 'On Notice', 'Relieved', 'Terminated'];
export const EMP_TYPES = ['Doctor', 'Clinical', 'Non-Clinical'];
export const EMPLOYMENT = ['Permanent', 'Contract', 'Consultant', 'Probation', 'Part-time'];
export const BLOOD = ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'];
export const COMMON_DOCS = ['Aadhaar Card', 'PAN Card', 'Educational Certificates', 'Experience Letters', 'Photograph', 'Bank Proof'];
export const ONBOARD_ITEMS = ['Employee ID card issued', 'ERP / email login created', 'Uniform and locker issued', 'Induction and orientation completed', 'Department introduction done', 'Bank and payroll details received', 'Policies acknowledged (code of conduct, POSH, safety)'];
export const CRED_KINDS = ['Medical Council Registration', 'Nursing Council Registration', 'Pharmacy Council Registration', 'Degree / Specialisation', 'Basic Life Support (BLS)', 'Advanced Cardiac Life Support (ACLS)', 'Fellowship', 'Other licence'];

const isClinicalDesig = (d: HrDb, id: string) => !!byId(d.designations, id)?.clinical;
/** Documents an employee must provide, depending on the role. */
export function requiredDocs(d: HrDb, e: Rec) {
  const list = [...COMMON_DOCS];
  if (e.type === 'Doctor') list.push('Medical Council Registration');
  else if (isClinicalDesig(d, e.designationId) && /nurse|nursing/i.test(byId(d.designations, e.designationId)?.name || '')) list.push('Nursing Council Registration');
  else if (/pharmac/i.test(byId(d.designations, e.designationId)?.name || '')) list.push('Pharmacy Council Registration');
  return list;
}

export type EmpForm = Rec;
export function validateEmployee(d: HrDb, f: EmpForm, id?: string) {
  const e: Record<string, string> = {};
  if (blank(f.firstName)) e.firstName = 'First name is required'; else if (!/^[A-Za-z .'-]{2,40}$/.test(String(f.firstName).trim())) e.firstName = 'First name can have letters only';
  if (blank(f.lastName)) e.lastName = 'Last name is required'; else if (!/^[A-Za-z .'-]{1,40}$/.test(String(f.lastName).trim())) e.lastName = 'Last name can have letters only';
  if (!['Male', 'Female', 'Other'].includes(f.gender)) e.gender = 'Choose the gender';
  if (!f.dob) e.dob = 'Date of birth is required'; else { const age = (new Date(today()).getTime() - new Date(f.dob).getTime()) / 31557600000; if (age < 18) e.dob = 'The employee must be at least 18 years old'; else if (age > 75) e.dob = 'Check the date of birth'; }
  if (!f.doj) e.doj = 'Joining date is required'; else { if (f.doj > addDays(today(), 60)) e.doj = 'Joining date is too far in the future'; else if (f.dob && f.doj < addDays(f.dob, 18 * 365)) e.doj = 'Joining date is before the employee turned 18'; }
  if (!byId(d.departments, f.departmentId)) e.departmentId = 'Choose the department';
  const dg = byId(d.designations, f.designationId); if (!dg) e.designationId = 'Choose the designation'; else if (!e.departmentId && dg.departmentId !== f.departmentId) e.designationId = 'This designation belongs to another department';
  if (!byId(d.shifts, f.shiftId)) e.shiftId = 'Choose the shift';
  if (!EMP_TYPES.includes(f.type)) e.type = 'Choose the employee type'; if (!EMPLOYMENT.includes(f.employmentType)) e.employmentType = 'Choose the employment type';
  if (!/^[6-9]\d{9}$/.test(String(f.phone || '').trim())) e.phone = 'Mobile number must be 10 digits starting with 6 to 9';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(f.email || '').trim())) e.email = 'Enter a valid email address';
  else if (d.employees.some((x) => x.id !== id && norm(x.email) === norm(f.email))) e.email = 'This email is already used by another employee';
  if (d.employees.some((x) => x.id !== id && x.phone === String(f.phone).trim() && !['Relieved', 'Terminated'].includes(x.status))) e.phone = 'This mobile number is already used by another employee';
  if (blank(f.address) || String(f.address).trim().length < 8) e.address = 'Enter the full address';
  if (blank(f.emergencyName)) e.emergencyName = 'Emergency contact name is required';
  if (!/^[6-9]\d{9}$/.test(String(f.emergencyPhone || '').trim())) e.emergencyPhone = 'Emergency contact must be 10 digits'; else if (f.emergencyPhone === f.phone) e.emergencyPhone = 'Emergency contact must be a different number';
  if (f.type === 'Doctor' && blank(f.qualification)) e.qualification = 'Qualification is required for doctors';
  if (f.reportingToId && f.reportingToId === id) e.reportingToId = 'An employee cannot report to themselves';
  if (f.reportingToId && !byId(d.employees, f.reportingToId)) e.reportingToId = 'Choose a valid reporting manager';
  return e;
}
const FIELDS = ['firstName', 'lastName', 'gender', 'dob', 'doj', 'departmentId', 'designationId', 'shiftId', 'type', 'employmentType', 'phone', 'email', 'address', 'qualification', 'bloodGroup', 'emergencyName', 'emergencyPhone', 'reportingToId'];
const clean = (f: Rec) => { const o: Rec = {}; for (const k of FIELDS) o[k] = String(f[k] ?? '').trim(); return o; };

/** Employee Registration (step 5). Creates the employee in Onboarding status with the document checklist and the onboarding checklist. */
export function registerEmployee(f: EmpForm, user: Actor, candidateId?: string) {
  return commit((d) => {
    const errs = validateEmployee(d, f); const k = Object.keys(errs); if (k.length) throw new HrError(k.length === 1 ? errs[k[0]] : `Please correct the ${k.length} fields marked in red`);
    let cand: Rec | undefined;
    if (candidateId) { cand = byId(d.candidates, candidateId); if (!cand) throw new HrError('Candidate no longer exists'); if (cand.offerStatus !== 'Accepted') throw new HrError('Register only candidates whose offer is accepted'); if (cand.employeeId) throw new HrError('This candidate is already registered as an employee'); }
    const e: Rec = { id: uid('emp'), code: nextCode(d.employees, 'code', 'EMP'), ...clean(f), weeklyOff: [0], status: 'Onboarding', candidateId: candidateId || '', createdAt: nowIso(), createdBy: actorName(user), log: [] };
    logTo(e, user, 'Registered', `${e.code}`); d.employees.push(e);
    for (const t of requiredDocs(d, e)) d.documents.push({ id: uid('doc'), employeeId: e.id, type: t, number: '', fileName: '', status: 'Pending', remarks: '', uploadedAt: '' });
    d.onboarding.push({ id: uid('onb'), employeeId: e.id, status: 'In Progress', items: ONBOARD_ITEMS.map((label, i) => ({ key: `i${i}`, label, done: false, doneBy: '', doneAt: '' })), log: [] });
    d.assignments.push({ id: uid('asg'), employeeId: e.id, effectiveFrom: e.doj, departmentId: e.departmentId, designationId: e.designationId, reportingToId: e.reportingToId, reason: 'Joining', createdAt: nowIso(), createdBy: actorName(user) });
    if (cand) { cand.employeeId = e.id; cand.status = 'Joined'; logTo(cand, user, 'Registered as employee', e.code); const rq = byId(d.requisitions, cand.requisitionId); if (rq) { rq.filled = (rq.filled || 0) + 1; if (rq.filled >= rq.positions && rq.status === 'Approved') { rq.status = 'Closed'; logTo(rq, user, 'Closed', 'All positions filled'); } } }
    audit(d, 'employee', e.id, 'Registered', user, `${e.code} ${fullName(e)}`); return e;
  });
}
export function updateEmployee(id: string, f: EmpForm, user: Actor) {
  return commit((d) => {
    const e = byId(d.employees, id); if (!e) throw new HrError('Employee no longer exists');
    if (['Relieved', 'Terminated'].includes(e.status)) throw new HrError('A relieved employee cannot be edited');
    const errs = validateEmployee(d, { ...e, ...f }, id); const k = Object.keys(errs); if (k.length) throw new HrError(k.length === 1 ? errs[k[0]] : `Please correct the ${k.length} fields marked in red`);
    const c = clean({ ...e, ...f }); const changed = FIELDS.filter((x) => String(e[x] ?? '') !== c[x]);
    if (!changed.length) throw new HrError('Nothing was changed');
    if ((changed.includes('departmentId') || changed.includes('designationId'))) throw new HrError('Change department or designation through Department & Designation Assignment so the history is kept');
    Object.assign(e, c, { updatedAt: nowIso() }); logTo(e, user, 'Updated', changed.join(', ')); audit(d, 'employee', id, 'Updated', user, changed.join(', ')); return e;
  });
}

// ---------------------------------------------------------------- documents
export function saveDocument(id: string, f: { number: string; fileName: string; expiry?: string }, user: Actor) {
  return commit((d) => {
    const x = byId(d.documents, id); if (!x) throw new HrError('Document no longer exists');
    if (x.status === 'Verified') throw new HrError('A verified document cannot be replaced. Ask HR to reject it first.');
    if (blank(f.fileName)) throw new HrError('Attach the file (file name is required)');
    if (!/\.(pdf|jpe?g|png)$/i.test(f.fileName)) throw new HrError('Only PDF, JPG or PNG files are accepted');
    if (/aadhaar/i.test(x.type) && !blank(f.number) && !/^\d{12}$/.test(f.number.trim())) throw new HrError('Aadhaar number must be 12 digits');
    if (/pan card/i.test(x.type) && !blank(f.number) && !/^[A-Z]{5}\d{4}[A-Z]$/.test(f.number.trim().toUpperCase())) throw new HrError('PAN must look like ABCDE1234F');
    if (f.expiry && f.expiry < today()) throw new HrError('This document has already expired');
    Object.assign(x, { number: String(f.number || '').trim().toUpperCase(), fileName: f.fileName.trim(), expiry: f.expiry || '', status: 'Submitted', uploadedAt: nowIso(), remarks: '' }); return x;
  });
}
export function verifyDocument(id: string, decision: 'Verify' | 'Reject', user: Actor, remarks: string) {
  return commit((d) => {
    const x = byId(d.documents, id); if (!x) throw new HrError('Document no longer exists');
    if (x.status !== 'Submitted') throw new HrError(x.status === 'Pending' ? 'The document has not been uploaded yet' : `This document is already ${x.status}`);
    if (decision === 'Reject' && blank(remarks)) throw new HrError('Give the reason for rejecting the document');
    x.status = decision === 'Verify' ? 'Verified' : 'Rejected'; x.verifiedBy = actorName(user); x.verifiedAt = nowIso(); x.remarks = String(remarks || '').trim();
    const e = byId(d.employees, x.employeeId); if (e) audit(d, 'document', x.id, x.status, user, `${e.code} ${x.type}`); return x;
  });
}
export const docProgress = (d: HrDb, empId: string) => { const rows = d.documents.filter((x) => x.employeeId === empId); return { total: rows.length, verified: rows.filter((x) => x.status === 'Verified').length, pending: rows.filter((x) => x.status === 'Pending' || x.status === 'Rejected').length, submitted: rows.filter((x) => x.status === 'Submitted').length }; };

// ---------------------------------------------------------------- doctor credentials
export const credState = (c: Rec, date = today()) => c.status === 'Revoked' ? 'Revoked' : !c.expiry ? 'Valid' : c.expiry < date ? 'Expired' : c.expiry <= addDays(date, 60) ? 'Expiring soon' : 'Valid';
export function saveCredential(f: Rec, user: Actor, id?: string) {
  return commit((d) => {
    const e = byId(d.employees, f.employeeId); if (!e) throw new HrError('Choose the employee');
    if (!CRED_KINDS.includes(f.kind)) throw new HrError('Choose the credential type');
    if (blank(f.authority)) throw new HrError('Issuing authority is required'); if (blank(f.number)) throw new HrError('Registration / certificate number is required');
    if (!f.issued) throw new HrError('Issue date is required'); if (f.issued > today()) throw new HrError('Issue date cannot be in the future');
    if (f.expiry && f.expiry <= f.issued) throw new HrError('Expiry must be after the issue date');
    if (/council registration/i.test(f.kind) && !f.expiry) throw new HrError('Council registrations must have an expiry (renewal) date');
    if (d.credentials.some((c) => c.id !== id && norm(c.number) === norm(f.number) && norm(c.authority) === norm(f.authority))) throw new HrError('This registration number is already recorded for that authority');
    const row = { employeeId: f.employeeId, kind: f.kind, authority: String(f.authority).trim(), number: String(f.number).trim(), issued: f.issued, expiry: f.expiry || '' };
    if (!id) { const c = { id: uid('cr'), ...row, status: 'Active', verified: false, createdAt: nowIso(), createdBy: actorName(user), log: [] }; logTo(c, user, 'Added', `${f.kind} ${f.number}`); d.credentials.push(c); return c; }
    const c = byId(d.credentials, id); if (!c) throw new HrError('Credential no longer exists'); Object.assign(c, row, { verified: false }); logTo(c, user, 'Updated / renewed', `${f.number} valid to ${f.expiry || 'no expiry'}`); return c;
  });
}
export function verifyCredential(id: string, user: Actor) {
  return commit((d) => { const c = byId(d.credentials, id); if (!c) throw new HrError('Credential no longer exists'); if (credState(c) === 'Expired') throw new HrError('An expired credential cannot be verified. Record the renewal first.'); c.verified = true; logTo(c, user, 'Verified against the issuing authority'); return c; });
}
export function revokeCredential(id: string, user: Actor, reason: string) {
  return commit((d) => { const c = byId(d.credentials, id); if (!c) throw new HrError('Credential no longer exists'); if (blank(reason)) throw new HrError('Give the reason'); c.status = 'Revoked'; logTo(c, user, 'Revoked / suspended', reason); return c; });
}

// ---------------------------------------------------------------- department & designation assignment
export function assignPost(f: { employeeId: string; departmentId: string; designationId: string; reportingToId: string; effectiveFrom: string; reason: string }, user: Actor) {
  return commit((d) => {
    const e = byId(d.employees, f.employeeId); if (!e) throw new HrError('Choose the employee'); if (['Relieved', 'Terminated'].includes(e.status)) throw new HrError('The employee has left');
    const dept = byId(d.departments, f.departmentId); if (!dept || dept.status === 'Inactive') throw new HrError('Choose an active department');
    const des = byId(d.designations, f.designationId); if (!des || des.status === 'Inactive') throw new HrError('Choose an active designation');
    if (des.departmentId !== f.departmentId) throw new HrError(`${des.name} belongs to ${byId(d.departments, des.departmentId)?.name}, not ${dept.name}`);
    if (!f.effectiveFrom) throw new HrError('Effective date is required'); if (f.effectiveFrom < e.doj) throw new HrError('Effective date cannot be before the joining date');
    const last = [...d.assignments].filter((a) => a.employeeId === e.id).sort((a, b) => String(b.effectiveFrom).localeCompare(String(a.effectiveFrom)))[0];
    if (last && f.effectiveFrom < last.effectiveFrom) throw new HrError(`Effective date cannot be before the previous assignment (${last.effectiveFrom})`);
    if (f.reportingToId === e.id) throw new HrError('An employee cannot report to themselves');
    if (f.reportingToId) { const m = byId(d.employees, f.reportingToId); if (!m) throw new HrError('Choose a valid reporting manager'); if (m.reportingToId === e.id) throw new HrError('That would make two employees report to each other'); }
    if (last && last.departmentId === f.departmentId && last.designationId === f.designationId && (last.reportingToId || '') === (f.reportingToId || '')) throw new HrError('Nothing has changed from the current assignment');
    if (blank(f.reason)) throw new HrError('Give the reason (transfer, promotion, restructuring)');
    d.assignments.push({ id: uid('asg'), employeeId: e.id, effectiveFrom: f.effectiveFrom, departmentId: f.departmentId, designationId: f.designationId, reportingToId: f.reportingToId || '', reason: String(f.reason).trim(), createdAt: nowIso(), createdBy: actorName(user) });
    if (f.effectiveFrom <= today()) Object.assign(e, { departmentId: f.departmentId, designationId: f.designationId, reportingToId: f.reportingToId || '' });
    logTo(e, user, 'Posting changed', `${dept.name} / ${des.name}`); audit(d, 'assignment', e.id, 'Posted', user, `${e.code} → ${dept.name} / ${des.name} from ${f.effectiveFrom}`); return e;
  });
}
/** Applies assignments whose effective date has arrived (future-dated transfers). */
export function applyDueAssignments(d: HrDb) {
  return d.employees.filter((e) => { const a = [...d.assignments].filter((x) => x.employeeId === e.id && x.effectiveFrom <= today()).sort((p, q) => String(q.effectiveFrom).localeCompare(String(p.effectiveFrom)))[0]; return a && (a.departmentId !== e.departmentId || a.designationId !== e.designationId); });
}

// ---------------------------------------------------------------- onboarding
export function toggleOnboard(id: string, key: string, done: boolean, user: Actor) {
  return commit((d) => {
    const o = byId(d.onboarding, id); if (!o) throw new HrError('Onboarding record no longer exists'); if (o.status === 'Completed') throw new HrError('Onboarding is already completed');
    const it = o.items.find((x: Rec) => x.key === key); if (!it) throw new HrError('Checklist item not found');
    if (key === 'i5' && done) { const has = d.payAssign.some((a) => a.employeeId === o.employeeId && a.status === 'Active'); if (!has) throw new HrError('Add the salary and bank details first (Payroll -> Salary Assignment)'); }
    it.done = done; it.doneBy = done ? actorName(user) : ''; it.doneAt = done ? nowIso() : ''; return o;
  });
}
export function completeOnboarding(id: string, user: Actor) {
  return commit((d) => {
    const o = byId(d.onboarding, id); if (!o) throw new HrError('Onboarding record no longer exists'); if (o.status === 'Completed') throw new HrError('Already completed');
    const e = byId(d.employees, o.employeeId); if (!e) throw new HrError('Employee no longer exists');
    const open = o.items.filter((x: Rec) => !x.done); if (open.length) throw new HrError(`${open.length} checklist item(s) are still open: ${open[0].label}`);
    const p = docProgress(d, e.id); if (p.verified < p.total) throw new HrError(`${p.total - p.verified} document(s) are not verified yet (Document Verification)`);
    if (e.type === 'Doctor' || /council/i.test(requiredDocs(d, e).join())) { const need = /council registration/i.test(requiredDocs(d, e).join()) ? d.credentials.some((c) => c.employeeId === e.id && /council registration/i.test(c.kind) && c.verified && credState(c) !== 'Expired') : true; if (!need) throw new HrError('Record and verify the council registration (Doctor Credentials) before completing onboarding'); }
    o.status = 'Completed'; o.completedAt = nowIso(); logTo(o, user, 'Onboarding completed'); e.status = 'Active'; logTo(e, user, 'Activated', 'Onboarding complete'); audit(d, 'employee', e.id, 'Activated', user, e.code); return o;
  });
}
