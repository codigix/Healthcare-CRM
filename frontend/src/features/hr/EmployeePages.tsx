"use client";

import React, { useState } from 'react';
import { useMounted } from '@/features/admin/ui';
import { type Rec, byId, empLabel, fullName, nameOf, today, useHr } from '@/data/hr/store';
import { BLOOD, CRED_KINDS, EMPLOYMENT, EMP_STATUS, EMP_TYPES, assignPost, credState, docProgress, registerEmployee, requiredDocs, revokeCredential, saveCredential, saveDocument, updateEmployee, validateEmployee, verifyCredential, verifyDocument } from '@/data/hr/employees';
import { activeOf } from '@/data/hr/masters';
import { fmtMonth, structureAmounts } from '@/data/hr/payroll';
import { ActionDialog, Bar, Btn, Cell, Dialog, FormDialog, HrPage, InfoBox, LogBtn, LogDialog, Note, PBtn, Section, Stat, StatusPill, Table, fmtDate, inr, match, opts, useAct, useHrUser } from './ui';

const Loading = () => <div className="evs"><p className="evs-hint">Loading...</p></div>;
const sub = (t: any) => <div className="evs-sub">{t}</div>;

// ================================================================ 5. Employee master / registration
export function EmployeeMasterPage() {
  const d = useHr(); const mounted = useMounted(); const user = useHrUser(); const { msg, act } = useAct();
  const [q, setQ] = useState(''); const [dept, setDept] = useState(''); const [st, setSt] = useState(''); const [form, setForm] = useState<{ id?: string } | null>(null); const [view, setView] = useState<Rec | null>(null);
  if (!mounted) return <Loading />;
  const rows = [...d.employees].filter((e) => (!dept || e.departmentId === dept) && (!st || e.status === st) && match(q, e.code, fullName(e), e.phone, e.email, nameOf(d.designations, e.designationId))).sort((a, b) => a.code.localeCompare(b.code));
  const existing = form?.id ? byId(d.employees, form.id) : null;
  const initial = existing ? { ...existing } : { employmentType: 'Permanent', shiftId: 'sh_gen', type: 'Non-Clinical' };
  const F = [
    { key: 'firstName', label: 'First name', req: true }, { key: 'lastName', label: 'Last name', req: true }, { key: 'gender', label: 'Gender', type: 'select' as const, req: true, options: ['Male', 'Female', 'Other'].map((x) => ({ v: x, l: x })) }, { key: 'dob', label: 'Date of birth', type: 'date' as const, req: true },
    { key: 'phone', label: 'Mobile', req: true }, { key: 'email', label: 'Email', req: true }, { key: 'address', label: 'Address', type: 'textarea' as const, req: true, wide: true }, { key: 'qualification', label: 'Qualification' }, { key: 'bloodGroup', label: 'Blood group', type: 'select' as const, options: BLOOD.map((x) => ({ v: x, l: x })) },
    { key: 'emergencyName', label: 'Emergency contact name', req: true }, { key: 'emergencyPhone', label: 'Emergency contact mobile', req: true },
    { key: 'doj', label: 'Date of joining', type: 'date' as const, req: true, disabled: !!existing }, { key: 'type', label: 'Employee type', type: 'select' as const, req: true, options: EMP_TYPES.map((x) => ({ v: x, l: x })), hint: 'Doctors need a verified council registration (Doctor Credentials)' },
    { key: 'employmentType', label: 'Employment type', type: 'select' as const, req: true, options: EMPLOYMENT.map((x) => ({ v: x, l: x })) }, { key: 'departmentId', label: 'Department', type: 'select' as const, req: true, options: opts(activeOf(d.departments)), disabled: !!existing, hint: existing ? 'Change through Department Assignment' : undefined },
    { key: 'designationId', label: 'Designation', type: 'select' as const, req: true, dependsOn: 'departmentId', optionsFor: (v: Record<string, any>) => opts(activeOf(d.designations).filter((x) => x.departmentId === v.departmentId)), disabled: !!existing }, { key: 'shiftId', label: 'Shift', type: 'select' as const, req: true, options: opts(activeOf(d.shifts)) },
    { key: 'reportingToId', label: 'Reporting to', type: 'select' as const, options: opts(d.employees.filter((e) => ['Active', 'On Notice'].includes(e.status) && e.id !== existing?.id), (e) => empLabel(d, e.id)) },
  ];
  return (
    <HrPage title="Employee Master" section="2. Employee" step={1} testid="hr-emp" info={<Stat label="On the rolls" value={d.employees.filter((e) => ['Active', 'On Notice'].includes(e.status)).length} color="#1d7a43" />}>
      <Note msg={msg} testid="hr-emp" />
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
      {form && <FormDialog title={existing ? `Edit ${existing.code} · ${fullName(existing)}` : 'Register employee'} testid="hr-emp-form" perm={existing ? 'employee.edit' : 'employee.register'} confirm={existing ? 'Save' : 'Register'} width={900} onClose={() => setForm(null)}
        initial={initial} fields={F} validate={(v) => validateEmployee(d, v, existing?.id)}
        intro={!existing && <span className="evs-sub">The employee is <b>Active</b> from registration. A document checklist is created automatically; verify the documents in the next step.</span>}
        onSubmit={(v) => { act(() => existing ? updateEmployee(existing.id, v, user) : registerEmployee(v, user), (e: Rec) => existing ? 'Employee updated.' : `Employee ${e.code} registered. Next: verify the documents.`) && setForm(null); }} />}
      {view && <EmployeeCard e={view} onClose={() => setView(null)} />}
    </HrPage>
  );
}
function EmployeeCard({ e, onClose }: { e: Rec; onClose: () => void }) {
  const d = useHr(); const cur = byId(d.employees, e.id) || e; const p = docProgress(d, cur.id); const pa = [...d.payAssign].filter((a) => a.employeeId === cur.id && a.status === 'Active')[0];
  const posts = d.assignments.filter((a) => a.employeeId === cur.id).sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));
  const docs = d.documents.filter((x) => x.employeeId === cur.id).sort((a, b) => String(a.type).localeCompare(String(b.type)));
  const st = pa ? byId(d.salaryStructures, pa.structureId) : null;
  const split = st && pa ? structureAmounts(st.lines, pa.monthlyGross) : [];
  const pfWage = split.filter((x) => x.pfWage).reduce((a, x) => a + x.amount, 0);
  const slips = d.runs.filter((r) => r.status !== 'Cancelled').map((r) => ({ month: r.month, status: r.status, line: r.lines.find((l: Rec) => l.employeeId === cur.id && !l.skipped) })).filter((s) => s.line).sort((a, b) => b.month.localeCompare(a.month));
  return (
    <Dialog title={`${cur.code} · ${fullName(cur)}`} onClose={onClose} testid="hr-emp-view" width={900}>
      <InfoBox><Cell k="Status" v={<StatusPill status={cur.status} />} /><Cell k="Department" v={nameOf(d.departments, cur.departmentId)} /><Cell k="Designation" v={nameOf(d.designations, cur.designationId)} /><Cell k="Joined" v={fmtDate(cur.doj)} /><Cell k="Reports to" v={cur.reportingToId ? empLabel(d, cur.reportingToId) : '-'} /><Cell k="Shift" v={nameOf(d.shifts, cur.shiftId)} />
        <Cell k="Mobile" v={cur.phone} /><Cell k="Email" v={cur.email} /><Cell k="Blood group" v={cur.bloodGroup} /><Cell k="Date of birth" v={fmtDate(cur.dob)} /><Cell k="Qualification" v={cur.qualification} /><Cell k="Emergency" v={`${cur.emergencyName} · ${cur.emergencyPhone}`} /></InfoBox>
      <Section title={`Documents uploaded (${p.verified}/${p.total} verified)`}><Table testid="hr-emp-docs" head={['Document', 'Number', 'File', 'Status']}>
        {docs.length ? docs.map((x) => <tr key={x.id}><td><b>{x.type}</b>{x.expiry ? sub(`Expires ${fmtDate(x.expiry)}`) : null}</td><td>{x.number || '-'}</td><td>{x.fileName || '-'}</td><td><StatusPill status={x.status} />{x.remarks ? sub(x.remarks) : null}</td></tr>)
          : <tr><td colSpan={4}>No documents uploaded yet.</td></tr>}
      </Table></Section>
      <Section title="Salary structure">
        {pa ? <><p style={{ fontSize: 12, marginBottom: 6 }}>Structure: <b>{nameOf(d.salaryStructures, pa.structureId)}</b> · Monthly gross <b>{inr(pa.monthlyGross)}</b> · effective {fmtDate(pa.effectiveFrom)} · EPF {pa.pfApplicable ? `Yes${pa.pfOnActualWage ? ' (actual wage)' : ''}${pa.vpfPct ? ` + VPF ${pa.vpfPct}%` : ''}` : 'No'}{pa.pfApplicable && pa.epsStatus ? ` · EPS: ${pa.epsStatus}` : ''}</p>
          <Table testid="hr-emp-struct" head={['Component', 'Monthly ₹', 'Counts for PF']}>{split.map((x) => <tr key={x.code}><td><b>{x.code}</b> {x.name}</td><td>{inr(x.amount)}</td><td>{x.pfWage ? 'Yes' : '-'}</td></tr>)}
            <tr style={{ fontWeight: 700, background: '#f1f6fb' }}><td>Gross</td><td>{inr(split.reduce((a, x) => a + x.amount, 0))}</td><td>PF wage {inr(pfWage)}</td></tr></Table></>
          : <p style={{ fontSize: 12 }}>No salary assigned yet. Assign it in Payroll → Salary Assignment.</p>}
      </Section>
      <Section title="Payslips">
        {slips.length ? <Table testid="hr-emp-slips" head={['Month', 'Paid days', 'Gross earned', 'Deductions', 'Net pay', 'Payroll']}>{slips.map((s) => <tr key={s.month}><td><b>{fmtMonth(s.month)}</b>{s.line.slipNo ? sub(s.line.slipNo) : null}</td><td>{s.line.paidDays}/{s.line.monthDays}</td><td>{inr(s.line.grossEarned)}</td><td>{inr(s.line.totalDeductions)}</td><td><b>{inr(s.line.net)}</b></td><td><StatusPill status={s.status} /></td></tr>)}</Table>
          : <p style={{ fontSize: 12 }}>No payslips yet. They appear here after a payroll run includes this employee.</p>}
      </Section>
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
  const todo = d.employees.filter((e) => e.status === 'Active' && docProgress(d, e.id).verified < docProgress(d, e.id).total);
  return (
    <HrPage title="Document Verification" section="2. Employee" step={2} testid="hr-doc" info={<Stat label="Waiting for verification" value={d.documents.filter((x) => x.status === 'Submitted').length} color="#d98a3a" />}>
      <Note msg={msg} testid="hr-doc" />
      {todo.length > 0 && <p className="evs-note" style={{ margin: '8px 10px 0' }}>Documents pending: {todo.map((e) => { const p = docProgress(d, e.id); return <button key={e.id} type="button" style={{ marginLeft: 10, textDecoration: 'underline', color: '#0d59a0' }} onClick={() => setEmp(e.id)}>{fullName(e)} ({p.verified}/{p.total} verified)</button>; })}</p>}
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
        fields={[{ key: 'number', label: 'Document number', hint: /Aadhaar/.test(up.type) ? '12 digits' : /PAN/.test(up.type) ? 'ABCDE1234F' : undefined, upper: true }, { key: 'fileName', label: 'Upload file', req: true, type: 'file', hint: 'PDF, JPG or PNG' }, { key: 'expiry', label: 'Expiry date (if any)', type: 'date' }]}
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
  const existing = form?.id ? byId(d.credentials, form.id) : null; const clinical = d.employees.filter((e) => ['Active', 'On Notice'].includes(e.status) && (e.type !== 'Non-Clinical' || byId(d.designations, e.designationId)?.clinical));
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
    <HrPage title="Department & Designation Assignment" section="2. Employee" step={3} testid="hr-asg" info={<Stat label="Postings recorded" value={d.assignments.length} color="#1e9bea" />}>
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
