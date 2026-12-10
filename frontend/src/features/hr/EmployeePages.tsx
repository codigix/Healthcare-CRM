"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useMounted } from '@/features/admin/ui';
import { type Rec, byId, empLabel, fullName, nameOf, today, useHr } from '@/data/hr/store';
import { BLOOD, CRED_KINDS, EMPLOYMENT, EMP_STATUS, EMP_TYPES, assignPost, completeOnboarding, credState, docProgress, registerEmployee, requiredDocs, revokeCredential, saveCredential, saveDocument, toggleOnboard, updateEmployee, validateEmployee, verifyCredential, verifyDocument } from '@/data/hr/employees';
import { activeOf } from '@/data/hr/masters';
import { ActionDialog, Bar, Btn, Cell, Dialog, FormDialog, HrPage, InfoBox, LogBtn, LogDialog, Note, PBtn, Section, Stat, StatusPill, Table, fmtDate, inr, match, opts, useAct, useHrUser } from './ui';

const Loading = () => <div className="evs"><p className="evs-hint">Loading...</p></div>;
const sub = (t: any) => <div className="evs-sub">{t}</div>;

// ================================================================ 5. Employee master / registration
export function EmployeeMasterPage() {
  const d = useHr(); const mounted = useMounted(); const user = useHrUser(); const { msg, act } = useAct(); const sp = useSearchParams();
  const [q, setQ] = useState(''); const [dept, setDept] = useState(''); const [st, setSt] = useState(''); const [form, setForm] = useState<{ id?: string; cand?: string } | null>(null); const [view, setView] = useState<Rec | null>(null); const [started, setStarted] = useState(false);
  React.useEffect(() => { const c = sp?.get('candidate'); if (c && !started) { setStarted(true); setForm({ cand: c }); } }, [sp, started]);
  if (!mounted) return <Loading />;
  const rows = [...d.employees].filter((e) => (!dept || e.departmentId === dept) && (!st || e.status === st) && match(q, e.code, fullName(e), e.phone, e.email, nameOf(d.designations, e.designationId))).sort((a, b) => a.code.localeCompare(b.code));
  const cand = form?.cand ? byId(d.candidates, form.cand) : null; const existing = form?.id ? byId(d.employees, form.id) : null;
  const waiting = d.candidates.filter((c) => c.offerStatus === 'Accepted' && !c.employeeId);
  const initial = existing ? { ...existing } : cand ? (() => { const rq = byId(d.requisitions, cand.requisitionId)!; return { firstName: cand.name.split(' ')[0], lastName: cand.name.split(' ').slice(1).join(' '), phone: cand.phone, email: cand.email, qualification: cand.qualification, doj: cand.joiningDate, departmentId: rq.departmentId, designationId: rq.designationId, employmentType: rq.employmentType, shiftId: 'sh_gen', type: 'Non-Clinical' }; })() : { employmentType: 'Permanent', shiftId: 'sh_gen', type: 'Non-Clinical' };
  const F = [
    { key: 'firstName', label: 'First name', req: true }, { key: 'lastName', label: 'Last name', req: true }, { key: 'gender', label: 'Gender', type: 'select' as const, req: true, options: ['Male', 'Female', 'Other'].map((x) => ({ v: x, l: x })) }, { key: 'dob', label: 'Date of birth', type: 'date' as const, req: true },
    { key: 'phone', label: 'Mobile', req: true }, { key: 'email', label: 'Email', req: true }, { key: 'address', label: 'Address', type: 'textarea' as const, req: true, wide: true }, { key: 'qualification', label: 'Qualification' }, { key: 'bloodGroup', label: 'Blood group', type: 'select' as const, options: BLOOD.map((x) => ({ v: x, l: x })) },
    { key: 'emergencyName', label: 'Emergency contact name', req: true }, { key: 'emergencyPhone', label: 'Emergency contact mobile', req: true },
    { key: 'doj', label: 'Date of joining', type: 'date' as const, req: true, disabled: !!existing || !!cand }, { key: 'type', label: 'Employee type', type: 'select' as const, req: true, options: EMP_TYPES.map((x) => ({ v: x, l: x })), hint: 'Doctors need a council registration before onboarding can finish' },
    { key: 'employmentType', label: 'Employment type', type: 'select' as const, req: true, options: EMPLOYMENT.map((x) => ({ v: x, l: x })) }, { key: 'departmentId', label: 'Department', type: 'select' as const, req: true, options: opts(activeOf(d.departments)), disabled: !!existing, hint: existing ? 'Change through Department Assignment' : undefined },
    { key: 'designationId', label: 'Designation', type: 'select' as const, req: true, dependsOn: 'departmentId', optionsFor: (v: Record<string, any>) => opts(activeOf(d.designations).filter((x) => x.departmentId === v.departmentId)), disabled: !!existing }, { key: 'shiftId', label: 'Shift', type: 'select' as const, req: true, options: opts(activeOf(d.shifts)) },
    { key: 'reportingToId', label: 'Reporting to', type: 'select' as const, options: opts(d.employees.filter((e) => ['Active', 'On Notice'].includes(e.status) && e.id !== existing?.id), (e) => empLabel(d, e.id)) },
  ];
  return (
    <HrPage title="Employee Master" section="2. Employee" step={5} testid="hr-emp" info={<Stat label="On the rolls" value={d.employees.filter((e) => ['Active', 'On Notice', 'Onboarding'].includes(e.status)).length} color="#1d7a43" />}>
      <Note msg={msg} testid="hr-emp" />
      {waiting.length > 0 && <p className="evs-note" style={{ margin: '8px 10px 0' }} data-testid="hr-emp-waiting">Offers accepted, waiting for registration: {waiting.map((c) => <button key={c.id} type="button" className="evs-link" style={{ marginLeft: 8, textDecoration: 'underline', color: '#0d59a0' }} onClick={() => setForm({ cand: c.id })}>{c.name}</button>)}</p>}
      <Bar q={q} setQ={setQ} placeholder="Search code, name, mobile, email, designation" testid="hr-emp" right={<PBtn perm="employee.register" onClick={() => setForm({})} testid="hr-emp-new"><span>+ Register employee</span></PBtn>}>
        <select value={dept} onChange={(e) => setDept(e.target.value)}><option value="">All departments</option>{d.departments.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
        <select value={st} onChange={(e) => setSt(e.target.value)}><option value="">All statuses</option>{EMP_STATUS.map((s) => <option key={s}>{s}</option>)}</select>
      </Bar>
      <Table testid="hr-emp-table" head={['Code', 'Employee', 'Department / Designation', 'Joined', 'Contact', 'Type', 'Status', 'Actions']} empty={!rows.length && 'No employees found.'}>
        {rows.map((e) => (
          <tr key={e.id}>
            <td><b>{e.code}</b></td><td>{fullName(e)}{sub(`${e.gender}`)}</td><td>{nameOf(d.designations, e.designationId)}{sub(nameOf(d.departments, e.departmentId))}</td><td>{fmtDate(e.doj)}</td><td>{e.phone}{sub(e.email)}</td><td>{e.type}{sub(e.employmentType)}</td><td><StatusPill status={e.status} /></td>
            <td style={{ whiteSpace: 'nowrap' }}><Btn small color="#3d4a5c" onClick={() => setView(e)}><span>View</span></Btn> <PBtn small perm="employee.edit" color="#0d59a0" disabled={['Relieved', 'Terminated'].includes(e.status)} onClick={() => setForm({ id: e.id })} testid={`hr-emp-edit-${e.code}`}><span>Edit</span></PBtn></td>
          </tr>
        ))}
      </Table>
      {form && <FormDialog title={existing ? `Edit ${existing.code} · ${fullName(existing)}` : cand ? `Register ${cand.name} (offer ${cand.offerNo})` : 'Register employee'} testid="hr-emp-form" perm={existing ? 'employee.edit' : 'employee.register'} confirm={existing ? 'Save' : 'Register'} width={900} onClose={() => setForm(null)}
        initial={initial} fields={F} validate={(v) => validateEmployee(d, v, existing?.id)}
        intro={!existing && <span className="evs-sub">After registration the employee is in <b>Onboarding</b> status. A document checklist and an onboarding checklist are created automatically.{cand ? ' Selected candidate details are filled in.' : ''}</span>}
        onSubmit={(v) => { act(() => existing ? updateEmployee(existing.id, v, user) : registerEmployee(v, user, form.cand), (e: Rec) => existing ? 'Employee updated.' : `Employee ${e.code} registered. Next: verify the documents.`) && setForm(null); }} />}
      {view && <EmployeeCard e={view} onClose={() => setView(null)} />}
    </HrPage>
  );
}
function EmployeeCard({ e, onClose }: { e: Rec; onClose: () => void }) {
  const d = useHr(); const cur = byId(d.employees, e.id) || e; const p = docProgress(d, cur.id); const pa = [...d.payAssign].filter((a) => a.employeeId === cur.id && a.status === 'Active')[0];
  const posts = d.assignments.filter((a) => a.employeeId === cur.id).sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));
  return (
    <Dialog title={`${cur.code} · ${fullName(cur)}`} onClose={onClose} testid="hr-emp-view" width={900}>
      <InfoBox><Cell k="Status" v={<StatusPill status={cur.status} />} /><Cell k="Department" v={nameOf(d.departments, cur.departmentId)} /><Cell k="Designation" v={nameOf(d.designations, cur.designationId)} /><Cell k="Joined" v={fmtDate(cur.doj)} /><Cell k="Reports to" v={cur.reportingToId ? empLabel(d, cur.reportingToId) : '-'} /><Cell k="Shift" v={nameOf(d.shifts, cur.shiftId)} />
        <Cell k="Mobile" v={cur.phone} /><Cell k="Email" v={cur.email} /><Cell k="Blood group" v={cur.bloodGroup} /><Cell k="Date of birth" v={fmtDate(cur.dob)} /><Cell k="Qualification" v={cur.qualification} /><Cell k="Emergency" v={`${cur.emergencyName} · ${cur.emergencyPhone}`} /></InfoBox>
      <Section title="Documents and pay"><p style={{ fontSize: 12 }}>Documents verified: <b>{p.verified}/{p.total}</b> · Salary: <b>{pa ? `${inr(pa.monthlyGross)} per month (from ${fmtDate(pa.effectiveFrom)})` : 'not assigned yet'}</b></p></Section>
      <Section title="Posting history"><Table testid="hr-emp-posts" head={['From', 'Department', 'Designation', 'Reporting to', 'Reason']}>{posts.map((a) => <tr key={a.id}><td>{fmtDate(a.effectiveFrom)}</td><td>{nameOf(d.departments, a.departmentId)}</td><td>{nameOf(d.designations, a.designationId)}</td><td>{a.reportingToId ? empLabel(d, a.reportingToId) : '-'}</td><td>{a.reason}</td></tr>)}</Table></Section>
    </Dialog>
  );
}

// ================================================================ 6. Document verification
export function DocumentsPage() {
  const d = useHr(); const mounted = useMounted(); const user = useHrUser(); const { msg, act } = useAct();
  const [q, setQ] = useState(''); const [st, setSt] = useState(''); const [emp, setEmp] = useState(''); const [up, setUp] = useState<Rec | null>(null); const [dlg, setDlg] = useState<{ kind: string; x: Rec } | null>(null);
  if (!mounted) return <Loading />;
  const rows = d.documents.filter((x) => (!emp || x.employeeId === emp) && (!st || x.status === st) && match(q, x.type, empLabel(d, x.employeeId), x.number)).sort((a, b) => empLabel(d, a.employeeId).localeCompare(empLabel(d, b.employeeId)));
  const todo = d.employees.filter((e) => e.status === 'Onboarding');
  return (
    <HrPage title="Document Verification" section="2. Employee" step={6} testid="hr-doc" info={<Stat label="Waiting for verification" value={d.documents.filter((x) => x.status === 'Submitted').length} color="#d98a3a" />}>
      <Note msg={msg} testid="hr-doc" />
      {todo.length > 0 && <p className="evs-note" style={{ margin: '8px 10px 0' }}>New joiners: {todo.map((e) => { const p = docProgress(d, e.id); return <button key={e.id} type="button" style={{ marginLeft: 10, textDecoration: 'underline', color: '#0d59a0' }} onClick={() => setEmp(e.id)}>{fullName(e)} ({p.verified}/{p.total} verified)</button>; })}</p>}
      <Bar q={q} setQ={setQ} placeholder="Search employee, document" testid="hr-doc">
        <select value={emp} onChange={(e) => setEmp(e.target.value)} data-testid="hr-doc-emp"><option value="">All employees</option>{d.employees.map((e) => <option key={e.id} value={e.id}>{empLabel(d, e.id)}</option>)}</select>
        <select value={st} onChange={(e) => setSt(e.target.value)}><option value="">All statuses</option>{['Pending', 'Submitted', 'Verified', 'Rejected'].map((s) => <option key={s}>{s}</option>)}</select>
      </Bar>
      <Table testid="hr-doc-table" head={['Employee', 'Document', 'Number', 'File', 'Status', 'Actions']} empty={!rows.length && 'No documents.'}>
        {rows.map((x) => (
          <tr key={x.id}>
            <td>{empLabel(d, x.employeeId)}</td><td><b>{x.type}</b>{x.expiry && sub(`Expires ${fmtDate(x.expiry)}`)}</td><td>{x.number || '-'}</td><td>{x.fileName || '-'}</td><td><StatusPill status={x.status} />{x.remarks && sub(x.remarks)}</td>
            <td style={{ whiteSpace: 'nowrap' }}>
              {['Pending', 'Rejected'].includes(x.status) && <PBtn small perm="employee.register" onClick={() => setUp(x)} testid={`hr-doc-up-${x.id}`}><span>Upload</span></PBtn>}
              {x.status === 'Submitted' && <><PBtn small perm="doc.verify" color="#1d7a43" onClick={() => act(() => verifyDocument(x.id, 'Verify', user, ''), 'Document verified.')} testid={`hr-doc-ok-${x.id}`}><span>Verify</span></PBtn> <PBtn small perm="doc.verify" color="#c62828" onClick={() => setDlg({ kind: 'reject', x })}><span>Reject</span></PBtn></>}
            </td>
          </tr>
        ))}
      </Table>
      {up && <FormDialog title={`Upload · ${up.type}`} testid="hr-doc-form" perm="employee.register" confirm="Submit document" width={560} cols={1} onClose={() => setUp(null)} initial={{ number: up.number || '', fileName: '', expiry: '' }}
        intro={<span className="evs-sub">The file name is recorded; the file itself stays on the employee's side in this demo.</span>}
        fields={[{ key: 'number', label: 'Document number', hint: /Aadhaar/.test(up.type) ? '12 digits' : /PAN/.test(up.type) ? 'ABCDE1234F' : undefined, upper: true }, { key: 'fileName', label: 'File name', req: true, placeholder: 'aadhaar.pdf' }, { key: 'expiry', label: 'Expiry date (if any)', type: 'date' }]}
        onSubmit={(v) => { act(() => saveDocument(up.id, v as any, user), 'Document submitted for verification.') && setUp(null); }} />}
      {dlg && <ActionDialog title={`Reject ${dlg.x.type}`} testid="hr-doc-rej" confirm="Reject" color="#c62828" perm="doc.verify" fields={[{ key: 'r', label: 'Reason', req: true, type: 'textarea' }]} onClose={() => setDlg(null)} onSubmit={(v) => { act(() => verifyDocument(dlg.x.id, 'Reject', user, v.r), 'Document rejected.') && setDlg(null); }} />}
    </HrPage>
  );
}

// ================================================================ doctor credentials
export function CredentialsPage() {
  const d = useHr(); const mounted = useMounted(); const user = useHrUser(); const { msg, act } = useAct();
  const [q, setQ] = useState(''); const [st, setSt] = useState(''); const [form, setForm] = useState<{ id?: string } | null>(null); const [dlg, setDlg] = useState<Rec | null>(null); const [log, setLog] = useState<Rec | null>(null);
  if (!mounted) return <Loading />;
  const rows = d.credentials.filter((c) => (!st || credState(c) === st) && match(q, c.kind, c.number, c.authority, empLabel(d, c.employeeId))).sort((a, b) => (a.expiry || '9999').localeCompare(b.expiry || '9999'));
  const existing = form?.id ? byId(d.credentials, form.id) : null; const clinical = d.employees.filter((e) => ['Active', 'Onboarding', 'On Notice'].includes(e.status) && (e.type !== 'Non-Clinical' || byId(d.designations, e.designationId)?.clinical));
  return (
    <HrPage title="Doctor Credentials" section="2. Employee" testid="hr-cred" info={<><Stat label="Expired" value={d.credentials.filter((c) => credState(c) === 'Expired').length} color="#c62828" /><Stat label="Expiring in 60 days" value={d.credentials.filter((c) => credState(c) === 'Expiring soon').length} color="#d98a3a" /></>}>
      <Note msg={msg} testid="hr-cred" />
      <Bar q={q} setQ={setQ} placeholder="Search doctor / nurse, registration number" testid="hr-cred" right={<PBtn perm="credential.manage" onClick={() => setForm({})} testid="hr-cred-new"><span>+ Add credential</span></PBtn>}>
        <select value={st} onChange={(e) => setSt(e.target.value)}><option value="">All</option>{['Valid', 'Expiring soon', 'Expired', 'Revoked'].map((s) => <option key={s}>{s}</option>)}</select>
      </Bar>
      <Table testid="hr-cred-table" head={['Employee', 'Credential', 'Authority', 'Number', 'Valid from - to', 'Verified', 'Status', 'Actions']} empty={!rows.length && 'No credentials.'}>
        {rows.map((c) => (
          <tr key={c.id}>
            <td>{empLabel(d, c.employeeId)}</td><td><b>{c.kind}</b></td><td>{c.authority}</td><td>{c.number}</td><td>{fmtDate(c.issued)} - {c.expiry ? fmtDate(c.expiry) : 'no expiry'}</td><td>{c.verified ? 'Yes' : 'No'}</td><td><StatusPill status={credState(c)} /></td>
            <td style={{ whiteSpace: 'nowrap' }}>
              {!c.verified && c.status !== 'Revoked' && <PBtn small perm="credential.manage" color="#1d7a43" onClick={() => act(() => verifyCredential(c.id, user), 'Credential verified.')} testid={`hr-cred-ver-${c.id}`}><span>Verify</span></PBtn>} <PBtn small perm="credential.manage" color="#0d59a0" onClick={() => setForm({ id: c.id })}><span>{credState(c) === 'Valid' ? 'Edit' : 'Renew'}</span></PBtn>
              {c.status !== 'Revoked' && <> <PBtn small perm="credential.manage" color="#c62828" onClick={() => setDlg(c)}><span>Revoke</span></PBtn></>} <LogBtn onClick={() => setLog(c)} />
            </td>
          </tr>
        ))}
      </Table>
      {form && <FormDialog title={existing ? 'Edit / renew credential' : 'Add credential'} testid="hr-cred-form" perm="credential.manage" width={720} onClose={() => setForm(null)} initial={existing ? { ...existing } : {}}
        intro={<span className="evs-sub">Saving a change marks the credential as not verified until it is checked again against the issuing authority.</span>}
        fields={[{ key: 'employeeId', label: 'Employee', type: 'select', req: true, wide: true, options: opts(clinical, (e) => `${empLabel(d, e.id)} · ${nameOf(d.designations, e.designationId)}`), disabled: !!existing }, { key: 'kind', label: 'Credential', type: 'select', req: true, options: CRED_KINDS.map((x) => ({ v: x, l: x })) }, { key: 'authority', label: 'Issuing authority', req: true },
          { key: 'number', label: 'Registration / certificate no.', req: true }, { key: 'issued', label: 'Issued on', type: 'date', req: true }, { key: 'expiry', label: 'Valid till', type: 'date', hint: 'Required for council registrations' }]}
        onSubmit={(v) => { act(() => saveCredential(v, user, form.id), 'Credential saved.') && setForm(null); }} />}
      {dlg && <ActionDialog title={`Revoke ${dlg.kind}`} testid="hr-cred-rev" confirm="Revoke" color="#c62828" perm="credential.manage" fields={[{ key: 'r', label: 'Reason', req: true, type: 'textarea' }]} onClose={() => setDlg(null)} onSubmit={(v) => { act(() => revokeCredential(dlg.id, user, v.r), 'Credential revoked.') && setDlg(null); }} />}
      {log && <LogDialog title={log.kind} log={log.log} onClose={() => setLog(null)} />}
    </HrPage>
  );
}

// ================================================================ 8. Department & designation assignment
export function AssignmentPage() {
  const d = useHr(); const mounted = useMounted(); const user = useHrUser(); const { msg, act } = useAct();
  const [emp, setEmp] = useState(''); const [form, setForm] = useState(false);
  if (!mounted) return <Loading />;
  const e = byId(d.employees, emp); const hist = d.assignments.filter((a) => !emp || a.employeeId === emp).sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom) || String(b.createdAt).localeCompare(String(a.createdAt)));
  return (
    <HrPage title="Department & Designation Assignment" section="2. Employee" step={8} testid="hr-asg" info={<Stat label="Postings recorded" value={d.assignments.length} color="#1e9bea" />}>
      <Note msg={msg} testid="hr-asg" />
      <div className="evs-bar" style={{ gap: 8, flexWrap: 'wrap' }}><span className="flex items-center gap-2"><select value={emp} onChange={(x) => setEmp(x.target.value)} style={{ minWidth: 300 }} data-testid="hr-asg-emp"><option value="">All employees (history)</option>{d.employees.filter((x) => !['Relieved', 'Terminated'].includes(x.status)).map((x) => <option key={x.id} value={x.id}>{empLabel(d, x.id)}</option>)}</select></span>
        <PBtn perm="assign.manage" onClick={() => setForm(true)} disabled={!e} title={!e ? 'Choose an employee first' : undefined} testid="hr-asg-new"><span>Change posting</span></PBtn></div>
      {e && <p className="evs-note" style={{ margin: '8px 10px 0' }}>Current posting of <b>{fullName(e)}</b>: {nameOf(d.designations, e.designationId)}, {nameOf(d.departments, e.departmentId)}{e.reportingToId ? `, reporting to ${empLabel(d, e.reportingToId)}` : ''}.</p>}
      <Table testid="hr-asg-table" head={['Employee', 'From', 'Department', 'Designation', 'Reporting to', 'Reason', 'By']} empty={!hist.length && 'No postings.'}>
        {hist.map((a) => <tr key={a.id}><td>{empLabel(d, a.employeeId)}</td><td>{fmtDate(a.effectiveFrom)}</td><td>{nameOf(d.departments, a.departmentId)}</td><td>{nameOf(d.designations, a.designationId)}</td><td>{a.reportingToId ? empLabel(d, a.reportingToId) : '-'}</td><td>{a.reason}</td><td>{a.createdBy}</td></tr>)}
      </Table>
      {form && e && <FormDialog title={`Change posting · ${fullName(e)}`} testid="hr-asg-form" perm="assign.manage" confirm="Save posting" width={680} onClose={() => setForm(false)} initial={{ departmentId: e.departmentId, designationId: e.designationId, reportingToId: e.reportingToId || '', effectiveFrom: today(), reason: '' }}
        intro={<span className="evs-sub">The designation must belong to the chosen department. History of every posting is kept; payroll and attendance read the department from here.</span>}
        fields={[{ key: 'departmentId', label: 'Department', type: 'select', req: true, options: opts(activeOf(d.departments)) }, { key: 'designationId', label: 'Designation', type: 'select', req: true, dependsOn: 'departmentId', optionsFor: (v) => opts(activeOf(d.designations).filter((x) => x.departmentId === v.departmentId)) },
          { key: 'reportingToId', label: 'Reporting to', type: 'select', options: opts(d.employees.filter((x) => ['Active', 'On Notice'].includes(x.status) && x.id !== e.id), (x) => empLabel(d, x.id)) }, { key: 'effectiveFrom', label: 'Effective from', type: 'date', req: true }, { key: 'reason', label: 'Reason', type: 'textarea', req: true, wide: true, placeholder: 'Transfer, promotion, restructuring' }]}
        onSubmit={(v) => { act(() => assignPost({ employeeId: e.id, ...(v as any) }, user), 'Posting updated.') && setForm(false); }} />}
    </HrPage>
  );
}

// ================================================================ 7. Onboarding
export function OnboardingPage() {
  const d = useHr(); const mounted = useMounted(); const user = useHrUser(); const { msg, act } = useAct();
  if (!mounted) return <Loading />;
  const rows = [...d.onboarding].sort((a, b) => (a.status === 'In Progress' ? 0 : 1) - (b.status === 'In Progress' ? 0 : 1) || empLabel(d, a.employeeId).localeCompare(empLabel(d, b.employeeId)));
  return (
    <HrPage title="Onboarding" section="2. Employee" step={7} testid="hr-onb" info={<Stat label="In progress" value={d.onboarding.filter((o) => o.status === 'In Progress').length} color="#1e9bea" />}>
      <Note msg={msg} testid="hr-onb" />
      <div style={{ padding: '8px 10px' }}>
        {rows.filter((o) => o.status === 'In Progress').map((o) => { const e = byId(d.employees, o.employeeId)!; const p = docProgress(d, e.id); const done = o.items.filter((i: Rec) => i.done).length; const needReg = requiredDocs(d, e).some((t) => /council registration/i.test(t));
          const hasCred = d.credentials.some((c) => c.employeeId === e.id && /council registration/i.test(c.kind) && c.verified && credState(c) !== 'Expired'); return (
          <Section key={o.id} title={`${empLabel(d, e.id)} · ${nameOf(d.designations, e.designationId)} · joins ${fmtDate(e.doj)}`} right={<span className="evs-sub">{done}/{o.items.length} tasks · documents {p.verified}/{p.total}{needReg ? ` · council registration ${hasCred ? 'verified' : 'missing'}` : ''}</span>}>
            {o.items.map((it: Rec) => (
              <label key={it.key} style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13, padding: '3px 0' }}>
                <input type="checkbox" checked={it.done} disabled={!d.onboarding.length} onChange={(ev) => act(() => toggleOnboard(o.id, it.key, ev.target.checked, user), ev.target.checked ? 'Task marked done.' : 'Task reopened.')} data-testid={`hr-onb-${e.code}-${it.key}`} />
                <span style={it.done ? { textDecoration: 'line-through', color: '#6b7480' } : undefined}>{it.label}</span>{it.done && <span className="evs-sub">{it.doneBy}</span>}
              </label>))}
            <div className="flex flex-wrap items-center gap-3" style={{ marginTop: 6 }}>
              <Link href="/hr/employees/documents" style={{ fontSize: 12 }}>Documents →</Link><Link href="/hr/employees/credentials" style={{ fontSize: 12 }}>Credentials →</Link><Link href="/hr/payroll/assignment" style={{ fontSize: 12 }}>Salary assignment →</Link>
              <PBtn perm="onboard.manage" color="#1d7a43" onClick={() => act(() => completeOnboarding(o.id, user), `${fullName(e)} is now Active. Next: shift scheduling and attendance.`)} testid={`hr-onb-done-${e.code}`}><span>Complete onboarding</span></PBtn>
            </div>
          </Section>); })}
        {!rows.some((o) => o.status === 'In Progress') && <p className="evs-none">No one is in onboarding. Register an employee from an accepted offer first.</p>}
        <Section title="Completed onboarding"><Table testid="hr-onb-done" head={['Employee', 'Joined', 'Completed on']} empty={!rows.some((o) => o.status === 'Completed') && 'None.'}>{rows.filter((o) => o.status === 'Completed').map((o) => <tr key={o.id}><td>{empLabel(d, o.employeeId)}</td><td>{fmtDate(byId(d.employees, o.employeeId)?.doj)}</td><td>{fmtDate(o.completedAt)}</td></tr>)}</Table></Section>
      </div>
    </HrPage>
  );
}
