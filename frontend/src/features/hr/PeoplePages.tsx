"use client";

import React, { useState } from 'react';
import { useMounted } from '@/features/admin/ui';
import { type Rec, byId, empLabel, fullName, nameOf, today, useHr } from '@/data/hr/store';
import { COMPLIANCE_CATEGORIES, EXIT_TYPES, RATING_LABEL, clearDept, closeCycle, compState, completeCompliance, decideExit, raiseExit, saveCompliance, saveCycle, settleExit, settlementFor, startReviews, submitManager, submitSelf, withdrawExit } from '@/data/hr/people';
import { ActionDialog, Bar, Btn, Cell, Dialog, FormDialog, HrPage, InfoBox, LogBtn, LogDialog, Note, PBtn, PrintBtn, Section, Stat, StatusPill, Table, fmtDate, inr, match, opts, printDoc, useAct, useHrUser } from './ui';

const Loading = () => <div className="evs"><p className="evs-hint">Loading...</p></div>;
const sub = (t: any) => <div className="evs-sub">{t}</div>;
const live = (d: any) => d.employees.filter((e: Rec) => ['Active', 'On Notice'].includes(e.status));

// ================================================================ 13. Performance review
export function PerformancePage() {
  const d = useHr(); const mounted = useMounted(); const user = useHrUser(); const { msg, act } = useAct();
  const [cy, setCy] = useState(''); const [st, setSt] = useState(''); const [q, setQ] = useState(''); const [newCy, setNewCy] = useState(false); const [rv, setRv] = useState<{ r: Rec; who: 'self' | 'mgr' } | null>(null); const [log, setLog] = useState<Rec | null>(null);
  if (!mounted) return <Loading />;
  const cycle = byId(d.cycles, cy) || [...d.cycles].sort((a, b) => (a.status === 'Open' ? -1 : 1) - (b.status === 'Open' ? -1 : 1) || b.from.localeCompare(a.from))[0];
  const rows = cycle ? d.reviews.filter((r) => r.cycleId === cycle.id && (!st || r.status === st) && match(q, empLabel(d, r.employeeId))).sort((a, b) => empLabel(d, a.employeeId).localeCompare(empLabel(d, b.employeeId))) : [];
  const all = cycle ? d.reviews.filter((r) => r.cycleId === cycle.id) : []; const done = all.filter((r) => r.status === 'Completed');
  const avg = done.length ? (done.reduce((a, r) => a + Number(r.managerRating), 0) / done.length).toFixed(1) : '-';
  return (
    <HrPage title="Performance Review" section="5. People" step={8} onlyStep testid="hr-perf" info={<><Stat label="Completed" value={`${done.length}/${all.length}`} color="#1d7a43" /><Stat label="Average rating" value={avg} color="#5b4fc7" /></>}>
      <Note msg={msg} testid="hr-perf" />
      <Bar q={q} setQ={setQ} placeholder="Search employee" testid="hr-perf" right={<>
        {cycle?.status === 'Open' && <PBtn perm="perf.manage" color="#3d4a5c" onClick={() => act(() => startReviews(cycle.id, user), (n) => `${n} review(s) created. Employees fill the self review next.`)} testid="hr-perf-start"><span>Add eligible employees</span></PBtn>}
        {cycle?.status === 'Open' && <PBtn perm="perf.manage" color="#6b7480" onClick={() => act(() => closeCycle(cycle.id, user), 'Cycle closed.')}><span>Close cycle</span></PBtn>}
        <PBtn perm="perf.manage" onClick={() => setNewCy(true)} testid="hr-perf-newcy"><span>+ New cycle</span></PBtn></>}>
        <select value={cycle?.id || ''} onChange={(e) => setCy(e.target.value)} data-testid="hr-perf-cycle">{d.cycles.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.status})</option>)}</select>
        <select value={st} onChange={(e) => setSt(e.target.value)}><option value="">All</option>{['Pending Self', 'Pending Manager', 'Completed'].map((s) => <option key={s}>{s}</option>)}</select>
      </Bar>
      {cycle && <p className="evs-note" style={{ margin: '8px 10px 0' }}>{cycle.name}: {fmtDate(cycle.from)} to {fmtDate(cycle.to)}. Steps: the employee rates themselves → the reporting manager or department head rates → completed. Rating scale 1 to 5.</p>}
      <Table testid="hr-perf-table" head={['Employee', 'Goals (weight)', 'Self rating', 'Manager rating', 'Status', 'Actions']} empty={!rows.length && (cycle ? 'No reviews in this cycle. Use "Add eligible employees".' : 'Create a performance cycle first.')}>
        {rows.map((r) => { const e = byId(d.employees, r.employeeId); return (
          <tr key={r.id}><td>{empLabel(d, r.employeeId)}{sub(`${nameOf(d.designations, e?.designationId)}${e?.reportingToId ? ` · reports to ${fullName(byId(d.employees, e.reportingToId))}` : ''}`)}</td>
            <td style={{ fontSize: 12 }}>{r.goals.map((g: Rec) => <div key={g.title}>{g.title} ({g.weight}%)</div>)}</td>
            <td>{r.selfRating ? <><b>{r.selfRating}</b> {sub(RATING_LABEL[r.selfRating])}</> : '-'}</td><td>{r.managerRating ? <><b>{r.managerRating}</b> {sub(RATING_LABEL[r.managerRating])}</> : '-'}</td><td><StatusPill status={r.status} /></td>
            <td style={{ whiteSpace: 'nowrap' }}>{r.status === 'Pending Self' && cycle?.status === 'Open' && <PBtn small perm="perf.self" onClick={() => setRv({ r, who: 'self' })} testid={`hr-perf-self-${r.id}`}><span>Self review</span></PBtn>}
              {r.status === 'Pending Manager' && <PBtn small perm="perf.review" color="#1d7a43" onClick={() => setRv({ r, who: 'mgr' })} testid={`hr-perf-mgr-${r.id}`}><span>Manager review</span></PBtn>} <LogBtn onClick={() => setLog(r)} /></td></tr>); })}
      </Table>
      {newCy && <FormDialog title="New performance cycle" testid="hr-perf-cy" perm="perf.manage" confirm="Open cycle" width={560} cols={1} onClose={() => setNewCy(false)} initial={{ name: '', from: today(), to: '' }}
        fields={[{ key: 'name', label: 'Cycle name', req: true, placeholder: 'Mid-year review 2027' }, { key: 'from', label: 'From', type: 'date', req: true }, { key: 'to', label: 'To', type: 'date', req: true }]} onSubmit={(v) => { act(() => saveCycle(v, user), (c) => `Cycle ${c.name} opened.`) && setNewCy(false); }} />}
      {rv && <FormDialog title={`${rv.who === 'self' ? 'Self' : 'Manager'} review · ${empLabel(d, rv.r.employeeId)}`} testid="hr-perf-rv" perm={rv.who === 'self' ? 'perf.self' : 'perf.review'} confirm="Submit review" width={620} cols={1} onClose={() => setRv(null)} initial={{ rating: '', comments: '' }}
        intro={rv.who === 'mgr' ? <p className="evs-note">Self rating <b>{rv.r.selfRating}</b> ({RATING_LABEL[rv.r.selfRating]}): {rv.r.selfComments}</p> : undefined}
        fields={[{ key: 'rating', label: 'Overall rating', type: 'select', req: true, options: [1, 2, 3, 4, 5].map((n) => ({ v: String(n), l: `${n} · ${RATING_LABEL[n]}` })) }, { key: 'comments', label: rv.who === 'self' ? 'Achievements and comments' : 'Manager comments', type: 'textarea', req: true }]}
        onSubmit={(v) => { act(() => (rv.who === 'self' ? submitSelf : submitManager)(rv.r.id, v as any, user), rv.who === 'self' ? 'Self review submitted. The manager reviews next.' : 'Review completed.') && setRv(null); }} />}
      {log && <LogDialog title="Review" log={log.log} onClose={() => setLog(null)} />}
    </HrPage>
  );
}

// ================================================================ employee compliance
export function CompliancePage() {
  const d = useHr(); const mounted = useMounted(); const user = useHrUser(); const { msg, act } = useAct();
  const [q, setQ] = useState(''); const [st, setSt] = useState(''); const [cat, setCat] = useState(''); const [form, setForm] = useState(false); const [done, setDone] = useState<Rec | null>(null);
  if (!mounted) return <Loading />;
  const rows = d.compliance.filter((c) => (!st || compState(c) === st) && (!cat || c.category === cat) && match(q, c.title, c.employeeId ? empLabel(d, c.employeeId) : 'all employees')).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  return (
    <HrPage title="Employee Compliance" section="5. People" testid="hr-comp" info={<><Stat label="Overdue" value={d.compliance.filter((c) => compState(c) === 'Overdue').length} color="#c62828" /><Stat label="Due in 30 days" value={d.compliance.filter((c) => compState(c) === 'Due soon').length} color="#d98a3a" /></>}>
      <Note msg={msg} testid="hr-comp" />
      <Bar q={q} setQ={setQ} placeholder="Search item, employee" testid="hr-comp" right={<PBtn perm="compliance.manage" onClick={() => setForm(true)} testid="hr-comp-new"><span>+ Add item</span></PBtn>}>
        <select value={cat} onChange={(e) => setCat(e.target.value)}><option value="">All categories</option>{COMPLIANCE_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
        <select value={st} onChange={(e) => setSt(e.target.value)}><option value="">All statuses</option>{['Open', 'Due soon', 'Overdue', 'Completed'].map((s) => <option key={s}>{s}</option>)}</select>
      </Bar>
      <p className="evs-note" style={{ margin: '8px 10px 0' }}>Hospital compliance items: mandatory training (fire safety, BMW, infection control, POSH), vaccination, medical fitness, police verification and statutory filings. Licence and council registration expiry is tracked in Doctor Credentials.</p>
      <Table testid="hr-comp-table" head={['Item', 'Category', 'Applies to', 'Due', 'Completed', 'Evidence', 'Status', '']} empty={!rows.length && 'No items.'}>
        {rows.map((c) => <tr key={c.id}><td><b>{c.title}</b></td><td>{c.category}</td><td>{c.employeeId ? empLabel(d, c.employeeId) : 'All employees'}</td><td>{fmtDate(c.dueDate)}</td><td>{c.completedOn ? fmtDate(c.completedOn) : '-'}</td><td>{c.evidence || '-'}</td><td><StatusPill status={compState(c)} /></td>
          <td>{c.status !== 'Completed' && <PBtn small perm="compliance.manage" color="#1d7a43" onClick={() => setDone(c)} testid={`hr-comp-done-${c.id}`}><span>Mark complete</span></PBtn>}</td></tr>)}
      </Table>
      {form && <FormDialog title="Add compliance item" testid="hr-comp-form" perm="compliance.manage" width={640} onClose={() => setForm(false)} initial={{ title: '', category: 'Training', employeeId: '', dueDate: '' }}
        fields={[{ key: 'title', label: 'Item', req: true, wide: true }, { key: 'category', label: 'Category', type: 'select', req: true, options: COMPLIANCE_CATEGORIES.map((x) => ({ v: x, l: x })) }, { key: 'dueDate', label: 'Due date', type: 'date', req: true }, { key: 'employeeId', label: 'Employee (blank = all employees)', type: 'select', wide: true, options: opts(live(d), (e) => empLabel(d, e.id)) }]}
        onSubmit={(v) => { act(() => saveCompliance(v, user), 'Compliance item added.') && setForm(false); }} />}
      {done && <FormDialog title={`Complete · ${done.title}`} testid="hr-comp-ok" perm="compliance.manage" confirm="Mark complete" width={560} cols={1} onClose={() => setDone(null)} initial={{ completedOn: today(), evidence: '' }}
        fields={[{ key: 'completedOn', label: 'Completed on', type: 'date', req: true }, { key: 'evidence', label: 'Evidence', req: true, placeholder: 'Certificate no., report, attendance sheet' }]} onSubmit={(v) => { act(() => completeCompliance(done.id, v as any, user), 'Marked complete.') && setDone(null); }} />}
    </HrPage>
  );
}

// ================================================================ 14. Resignation & exit management
export function ExitPage() {
  const d = useHr(); const mounted = useMounted(); const user = useHrUser(); const { msg, act } = useAct();
  const [form, setForm] = useState(false); const [dlg, setDlg] = useState<{ kind: string; x: Rec; dept?: string } | null>(null); const [fnf, setFnf] = useState<Rec | null>(null); const [log, setLog] = useState<Rec | null>(null); const [st, setSt] = useState('');
  if (!mounted) return <Loading />;
  const rows = [...d.exits].filter((x) => !st || x.status === st).sort((a, b) => b.no.localeCompare(a.no));
  const fnfPrint = (x: Rec) => { const s = x.settlement || settlementFor(d, x); const e = byId(d.employees, x.employeeId)!; printDoc({ title: 'Full & Final Settlement', no: x.no, status: x.status, meta: [['Employee', `${e.code} · ${fullName(e)}`], ['Designation', nameOf(d.designations, e.designationId)], ['Joined', fmtDate(e.doj)], ['Last working day', fmtDate(x.lastWorkingDay)], ['Exit type', x.type], ['Service', `${s.years} years`]],
    blocks: [{ heading: 'Dues', columns: ['Item', 'Amount'], rows: [['Salary for the last month (days worked)', inr(s.salary)], [`Earned leave encashment (${s.elDays} days)`, inr(s.encash)], ['Gratuity (5+ years of service)', inr(s.gratuity)], ['Bonus / other dues', inr(s.bonus)]] }, { heading: 'Recoveries', columns: ['Item', 'Amount'], rows: [['Notice period shortfall', inr(s.shortfall)], ['Other recoveries (advance, assets)', inr(s.recovery)]] }],
    totals: [['Total dues', inr(s.earnings)], ['Total recoveries', inr(s.deductions)], ['Net payable', inr(s.net)]], notes: 'Statutory deductions and TDS on the settlement are applied by Accounts at the time of payment. PF withdrawal or transfer is done by the employee on the EPFO portal using the UAN.', signs: ['HR', 'Accounts', 'Employee'] }); };
  return (
    <HrPage title="Resignation & Exit" section="5. People" step={9} onlyStep testid="hr-exit" info={<Stat label="Open cases" value={d.exits.filter((x) => ['Pending Approval', 'Notice Period'].includes(x.status)).length} color="#d98a3a" />}>
      <Note msg={msg} testid="hr-exit" />
      <div className="evs-bar"><span className="flex gap-2"><select value={st} onChange={(e) => setSt(e.target.value)}><option value="">All statuses</option>{['Pending Approval', 'Notice Period', 'Completed', 'Withdrawn', 'Rejected'].map((s) => <option key={s}>{s}</option>)}</select></span><PBtn perm="exit.manage" onClick={() => setForm(true)} testid="hr-exit-new"><span>+ Record resignation / exit</span></PBtn></div>
      <p className="evs-note" style={{ margin: '8px 10px 0' }}>Steps: resignation recorded → accepted by management (employee goes on notice) → every department clears (HR last) → on the last working day the full & final settlement is completed and the employee is relieved.</p>
      <Table testid="hr-exit-table" head={['Case', 'Employee', 'Type / reason', 'Resigned / last day', 'Clearance', 'Status', 'Actions']} empty={!rows.length && 'No exit cases.'}>
        {rows.map((x) => { const cl = x.clearances.filter((c: Rec) => c.status === 'Cleared').length; return (
          <tr key={x.id}><td><b>{x.no}</b></td><td>{empLabel(d, x.employeeId)}</td><td>{x.type}{sub(x.reason)}</td><td>{fmtDate(x.resignDate)} → <b>{fmtDate(x.lastWorkingDay)}</b>{sub(`${x.noticeDays} days notice${x.noticeShortfall ? `, short by ${x.noticeShortfall}` : ''}`)}</td>
            <td style={{ fontSize: 12 }}>{x.clearances.map((c: Rec) => <div key={c.dept} className="flex items-center gap-1">{c.status === 'Cleared' ? '✔' : '○'} {c.dept}{c.status !== 'Cleared' && x.status === 'Notice Period' && <PBtn small perm="exit.clear" color="#1d7a43" onClick={() => setDlg({ kind: 'clear', x, dept: c.dept })} testid={`hr-exit-clear-${x.no}-${c.dept.split(' ')[0]}`}><span>Clear</span></PBtn>}</div>)}<span className="evs-sub">{cl}/{x.clearances.length} cleared</span></td>
            <td><StatusPill status={x.status} /></td>
            <td style={{ whiteSpace: 'nowrap' }}>{x.status === 'Pending Approval' && <><PBtn small perm="exit.approve" color="#1d7a43" onClick={() => setDlg({ kind: 'approve', x })} testid={`hr-exit-ok-${x.no}`}><span>Accept</span></PBtn> <PBtn small perm="exit.approve" color="#c62828" onClick={() => setDlg({ kind: 'reject', x })}><span>Reject</span></PBtn> </>}
              {['Pending Approval', 'Notice Period'].includes(x.status) && <PBtn small perm="exit.manage" color="#6b7480" onClick={() => setDlg({ kind: 'withdraw', x })}><span>Withdraw</span></PBtn>}
              {x.status === 'Notice Period' && <> <PBtn small perm="exit.manage" onClick={() => setFnf(x)} testid={`hr-exit-fnf-${x.no}`}><span>F&amp;F settlement</span></PBtn></>}{(x.status === 'Completed' || x.status === 'Notice Period') && <PrintBtn onClick={() => fnfPrint(x)} />} <LogBtn onClick={() => setLog(x)} /></td></tr>); })}
      </Table>
      {form && <FormDialog title="Record resignation / exit" testid="hr-exit-form" perm="exit.manage" width={680} onClose={() => setForm(false)} initial={{ employeeId: '', type: 'Resignation', resignDate: today(), noticeDays: 30, reason: '' }}
        fields={[{ key: 'employeeId', label: 'Employee', type: 'select', req: true, wide: true, options: opts(d.employees.filter((e) => e.status === 'Active'), (e) => empLabel(d, e.id)) }, { key: 'type', label: 'Exit type', type: 'select', req: true, options: EXIT_TYPES.map((x) => ({ v: x, l: x })) }, { key: 'resignDate', label: 'Resignation / notice date', type: 'date', req: true }, { key: 'noticeDays', label: 'Notice period (days)', type: 'number', req: true }, { key: 'reason', label: 'Reason', type: 'textarea', req: true, wide: true }]}
        onSubmit={(v) => { act(() => raiseExit(v, user), (x) => `Exit case ${x.no} recorded. Last working day ${fmtDate(x.lastWorkingDay)}. It now waits for acceptance.`) && setForm(false); }} />}
      {dlg && (dlg.kind === 'approve' ? <FormDialog title={`Accept ${dlg.x.no}`} testid="hr-exit-acc" perm="exit.approve" confirm="Accept resignation" width={560} cols={1} onClose={() => setDlg(null)} initial={{ lastWorkingDay: dlg.x.lastWorkingDay, remarks: '' }}
          intro={<span className="evs-sub">An earlier last working day than the notice period gives a notice shortfall, recovered in the settlement.</span>} fields={[{ key: 'lastWorkingDay', label: 'Agreed last working day', type: 'date', req: true }, { key: 'remarks', label: 'Remarks', type: 'textarea' }]}
          onSubmit={(v) => { act(() => decideExit(dlg.x.id, 'Approve', user, v.remarks, v.lastWorkingDay), 'Resignation accepted. The employee is now on notice.') && setDlg(null); }} />
        : <ActionDialog title={`${dlg.kind === 'clear' ? `Clearance: ${dlg.dept}` : dlg.kind === 'reject' ? 'Reject' : 'Withdraw'} · ${dlg.x.no}`} testid="hr-exit-act" confirm={dlg.kind === 'clear' ? 'Mark cleared' : dlg.kind === 'reject' ? 'Reject' : 'Withdraw'} color={dlg.kind === 'clear' ? '#1d7a43' : '#c62828'} perm={dlg.kind === 'clear' ? 'exit.clear' : dlg.kind === 'reject' ? 'exit.approve' : 'exit.manage'}
          fields={[{ key: 'r', label: dlg.kind === 'clear' ? 'Remarks (assets returned, dues)' : 'Reason', req: dlg.kind !== 'clear', type: 'textarea' }]} onClose={() => setDlg(null)}
          onSubmit={(v) => { act(() => dlg.kind === 'clear' ? clearDept(dlg.x.id, dlg.dept!, user, v.r) : dlg.kind === 'reject' ? decideExit(dlg.x.id, 'Reject', user, v.r) : withdrawExit(dlg.x.id, user, v.r), dlg.kind === 'clear' ? `${dlg.dept} cleared.` : dlg.kind === 'reject' ? 'Exit rejected.' : 'Exit withdrawn. The employee is active again.') && setDlg(null); }} />)}
      {fnf && <FnfDialog x={fnf} onClose={() => setFnf(null)} onDone={(t) => { setFnf(null); act(() => 0, t); }} />}
      {log && <LogDialog title={log.no} log={log.log} onClose={() => setLog(null)} />}
    </HrPage>
  );
}
function FnfDialog({ x, onClose, onDone }: { x: Rec; onClose: () => void; onDone: (t: string) => void }) {
  const d = useHr(); const user = useHrUser(); const [bonus, setBonus] = useState(''); const [recovery, setRecovery] = useState(''); const [err, setErr] = useState('');
  const s = settlementFor(d, x, { bonus: Number(bonus || 0), recovery: Number(recovery || 0) }); const pending = x.clearances.filter((c: Rec) => c.status !== 'Cleared').length;
  return (
    <Dialog title={`Full & final settlement · ${x.no}`} onClose={onClose} testid="hr-fnf" width={760}>
      {err && <p className="evs-note bad" role="alert">{err}</p>}
      <InfoBox><Cell k="Employee" v={empLabel(d, x.employeeId)} /><Cell k="Last working day" v={fmtDate(x.lastWorkingDay)} /><Cell k="Service" v={`${s.years} years`} /><Cell k="Monthly gross" v={inr(s.gross)} /><Cell k="Earned leave balance" v={`${s.elDays} days`} /><Cell k="Clearance pending" v={pending} /></InfoBox>
      <table className="evs-table"><tbody>
        <tr><td>Salary for days worked in the last month</td><td style={{ textAlign: 'right' }}>{inr(s.salary)}</td></tr><tr><td>Leave encashment (earned leave, up to 30 days, basic ÷ 26)</td><td style={{ textAlign: 'right' }}>{inr(s.encash)}</td></tr>
        <tr><td>Gratuity (15 days' basic per year, after 5 years)</td><td style={{ textAlign: 'right' }}>{inr(s.gratuity)}</td></tr><tr><td>Bonus / other dues</td><td><input type="number" value={bonus} onChange={(e) => setBonus(e.target.value)} style={{ width: 120, float: 'right' }} /></td></tr>
        <tr><td>Less: notice shortfall</td><td style={{ textAlign: 'right' }}>-{inr(s.shortfall)}</td></tr><tr><td>Less: other recoveries (advance, unreturned assets)</td><td><input type="number" value={recovery} onChange={(e) => setRecovery(e.target.value)} style={{ width: 120, float: 'right' }} /></td></tr>
        <tr style={{ fontWeight: 700, background: '#e9f7ee' }}><td>Net payable</td><td style={{ textAlign: 'right' }}>{inr(s.net)}</td></tr></tbody></table>
      <p className="evs-sub" style={{ marginTop: 6 }}>{pending ? `${pending} department(s) are still pending — completing the exit clears them automatically and relieves the employee.` : 'All departments have cleared.'} {today() < x.lastWorkingDay ? `Completing before the last working day (${fmtDate(x.lastWorkingDay)}) uses estimated figures.` : ''}</p>
      <div className="flex justify-end gap-2" style={{ marginTop: 8 }}><Btn color="#6b7480" onClick={onClose}><span>Close</span></Btn><PBtn perm="exit.manage" color="#1d7a43" onClick={() => { try { settleExit(x.id, { bonus: Number(bonus || 0), recovery: Number(recovery || 0) }, user); onDone('Exit completed. The employee is relieved and leaves the payroll after the last working day.'); } catch (e: any) { setErr(e.message); } }} testid="hr-fnf-ok"><span>Complete exit and relieve</span></PBtn></div>
    </Dialog>
  );
}
