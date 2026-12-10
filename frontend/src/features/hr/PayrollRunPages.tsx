"use client";

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useMounted } from '@/features/admin/ui';
import { type HrDb, type Rec, byId, empLabel, fullName, monthOf, nameOf, today, useHr } from '@/data/hr/store';
import { activeInMonth, lockOf, monthSummary } from '@/data/hr/time';
import { REPORTS, RUN_FLOW, adjustLine, approveRun, assignmentFor, calculateRun, cancelRun, createRun, fmtMonth, payRun, payslipFor, sendBack, verifyRun } from '@/data/hr/payroll';
import { ActionDialog, Bar, Btn, Cell, Dialog, FormDialog, HrPage, InfoBox, LogBtn, LogDialog, Note, PBtn, PrintBtn, Section, Stat, StatusPill, Table, downloadCsv, fmtDate, inr, printDoc, useAct, useHrUser } from './ui';

const Loading = () => <div className="evs"><p className="evs-hint">Loading...</p></div>;
const sub = (t: any) => <div className="evs-sub">{t}</div>;
const liveRun = (d: HrDb, m: string) => d.runs.find((r) => r.month === m && r.status !== 'Cancelled');
/** Months that can be chosen: every locked month, every run month and the current month. */
const monthChoices = (d: HrDb) => Array.from(new Set([...d.locks.filter((l) => l.status === 'Locked').map((l) => l.month), ...d.runs.map((r) => r.month), monthOf(today())])).sort().reverse();
const lastActive = (d: HrDb) => { const r = [...d.runs].filter((x) => x.status !== 'Cancelled').sort((a, b) => b.month.localeCompare(a.month))[0]; if (r) return r.month; const l = [...d.locks].filter((x) => x.status === 'Locked').sort((a, b) => b.month.localeCompare(a.month))[0]; return l?.month || monthOf(today()); };

function Slip({ line, run, d }: { line: Rec; run: Rec; d: HrDb }) {
  const e = byId(d.employees, line.employeeId)!; const a = byId(d.payAssign, line.assignmentId); const est = d.settings.establishment;
  const earn = [...line.earnings.filter((x: Rec) => x.amount), ...(line.otherEarning ? [{ code: 'OTHER', name: 'Other earning', amount: line.otherEarning }] : [])];
  const rows = Array.from({ length: Math.max(earn.length, line.deductions.length) }, (_, i) => [earn[i]?.name || '', earn[i] ? inr(earn[i].amount) : '', line.deductions[i]?.name || '', line.deductions[i] ? inr(line.deductions[i].amount) : '']);
  return (
    <div data-testid="hr-slip">
      <InfoBox><Cell k="Employee" v={`${e.code} · ${fullName(e)}`} /><Cell k="Department" v={byId(d.departments, e.departmentId)?.name} /><Cell k="Designation" v={byId(d.designations, e.designationId)?.name} /><Cell k="PAN" v={a?.pan} /><Cell k="UAN" v={a?.uan || '-'} /><Cell k="ESI no." v={a?.esiNo || '-'} />
        <Cell k="Month" v={fmtMonth(run.month)} /><Cell k="Paid days / month days" v={`${line.paidDays} / ${line.monthDays}`} /><Cell k="Loss of pay days" v={line.lopDays} /><Cell k="Bank" v={`${a?.bankName} · ${a?.accountNo}`} /><Cell k="Slip no." v={line.slipNo || 'Not issued yet'} /><Cell k="Payroll status" v={<StatusPill status={run.status} />} /></InfoBox>
      <table className="evs-table"><thead><tr><th>Earnings</th><th style={{ textAlign: 'right' }}>Amount</th><th>Deductions</th><th style={{ textAlign: 'right' }}>Amount</th></tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}><td>{r[0]}</td><td style={{ textAlign: 'right' }}>{r[1]}</td><td>{r[2]}</td><td style={{ textAlign: 'right' }}>{r[3]}</td></tr>)}</tbody>
        <tfoot><tr style={{ fontWeight: 700, background: '#f1f6fb' }}><td>Gross earnings</td><td style={{ textAlign: 'right' }}>{inr(line.grossEarned)}</td><td>Total deductions</td><td style={{ textAlign: 'right' }}>{inr(line.totalDeductions)}</td></tr>
          <tr style={{ fontWeight: 700, background: '#e9f7ee' }}><td colSpan={3}>Net pay</td><td style={{ textAlign: 'right' }}>{inr(line.net)}</td></tr></tfoot></table>
      <p className="evs-sub" style={{ marginTop: 6 }}>Employer contributions (not deducted): EPF {inr(line.epf.eps + line.epf.epfEr)} (EPS {inr(line.epf.eps)}, EPF {inr(line.epf.epfEr)}) + EDLI {inr(line.epf.edli)} + admin {inr(line.epf.admin)} · ESI {inr(line.employerEsi)} · LWF {inr(line.employerLwf)}. {est.name}.{line.epf.applicable && line.epf.epsStatus && line.epf.epsStatus !== 'Member' ? ` EPS pension split ${line.epf.epsStatus === 'Pending Verification' ? 'pending verification' : 'not applicable'}; whole employer share shown under EPF.` : ''}</p>
    </div>
  );
}
export const printSlip = (line: Rec, run: Rec, d: HrDb) => {
  const e = byId(d.employees, line.employeeId)!; const a = byId(d.payAssign, line.assignmentId); const earn = [...line.earnings.filter((x: Rec) => x.amount), ...(line.otherEarning ? [{ name: 'Other earning', amount: line.otherEarning }] : [])];
  printDoc({ title: 'Salary Slip', no: line.slipNo || `DRAFT/${run.month}/${line.code}`, status: run.status, meta: [['Employee', `${e.code} · ${fullName(e)}`], ['Designation', byId(d.designations, e.designationId)?.name], ['Department', byId(d.departments, e.departmentId)?.name], ['Month', fmtMonth(run.month)], ['Paid days', `${line.paidDays} of ${line.monthDays}`], ['PAN / UAN', `${a?.pan} / ${a?.uan || '-'}`]],
    blocks: [{ heading: 'Earnings', columns: ['Component', 'Amount'], rows: [...earn.map((x: Rec) => [x.name, inr(x.amount)]), ['Gross earnings', inr(line.grossEarned)]] }, { heading: 'Deductions', columns: ['Component', 'Amount'], rows: [...line.deductions.map((x: Rec) => [x.name, inr(x.amount)]), ['Total deductions', inr(line.totalDeductions)]] }],
    totals: [['Net pay', inr(line.net)]], notes: `Employer contributions: EPF ${inr(line.epf.eps + line.epf.epfEr)}, EDLI ${inr(line.epf.edli)}, admin ${inr(line.epf.admin)}, ESI ${inr(line.employerEsi)}, LWF ${inr(line.employerLwf)}. This is a computer generated salary slip.`, signs: ['Prepared by', 'Authorised signatory'] });
};

// ================================================================ 4. Payroll run (calculation, verification, approval, payment)
export function PayrollRunPage() {
  const d = useHr(); const mounted = useMounted(); const user = useHrUser(); const { msg, act } = useAct();
  const [month, setMonth] = useState(''); const [dlg, setDlg] = useState<{ kind: string } | null>(null); const [adj, setAdj] = useState<Rec | null>(null); const [slip, setSlip] = useState<Rec | null>(null); const [log, setLog] = useState(false); const [q, setQ] = useState('');
  if (!mounted) return <Loading />;
  const ym = month || lastActive(d); const run = liveRun(d, ym); const locked = lockOf(d, ym); const months = monthChoices(d);
  const qq = q.trim().toLowerCase(); const deptOf = (empId: string) => nameOf(d.departments, byId(d.employees, empId)?.departmentId);
  const lines = (run?.lines || []).filter((l: Rec) => !qq || `${l.code} ${l.name} ${deptOf(l.employeeId)}`.toLowerCase().includes(qq)); const t = run?.totals;
  const preview = run && !run.lines.length ? activeInMonth(d, ym).filter((e) => !qq || `${e.code} ${fullName(e)} ${nameOf(d.departments, e.departmentId)} ${nameOf(d.designations, e.designationId)}`.toLowerCase().includes(qq)).sort((a, b) => a.code.localeCompare(b.code)).map((e) => ({ e, s: monthSummary(d, e, ym), a: assignmentFor(d, e.id, ym) })) : [];
  const idx = run ? RUN_FLOW.indexOf(run.status) : -1; const nxt: Record<string, [string, string]> = { Draft: ['payroll.run', 'Calculate salary'], Calculated: ['payroll.verify', 'Verify'], Verified: ['payroll.approve', 'Approve'], Approved: ['payroll.pay', 'Mark as paid'] };
  return (
    <HrPage title="Salary Calculation & Payroll Run" section="4. Payroll" step={7} testid="hr-run" info={<Stat label="Step" value="4 of 11" color="#0d3b6e" />}>
      <Note msg={msg} testid="hr-run" />
      <Bar q={q} setQ={setQ} placeholder="Search employee in this payroll" testid="hr-run" right={!run && <PBtn perm="payroll.run" onClick={() => act(() => createRun(ym, user), (r) => `Payroll ${r.no} created. Calculate the salary next.`)} disabled={!locked} title={!locked ? 'Lock the attendance of this month first' : undefined} testid="hr-run-new"><span>Create payroll for {fmtMonth(ym)}</span></PBtn>}>
        <label className="evs-sub">Payroll month <select value={ym} onChange={(e) => setMonth(e.target.value)} data-testid="hr-run-month">{months.map((m) => <option key={m} value={m}>{fmtMonth(m)}</option>)}</select></label>
      </Bar>
      {!locked && !run && <p className="evs-note bad" style={{ margin: '8px 10px 0' }}>Attendance for {fmtMonth(ym)} is not locked. Lock it in <Link href="/hr/time/attendance">Attendance</Link> before payroll.</p>}
      {!run && locked && <p className="evs-note" style={{ margin: '8px 10px 0' }}>Attendance is locked ({activeInMonth(d, ym).length} employees on the rolls). Create the payroll, then calculate. Salary assignment, tax declarations and payroll settings are used as they are now.</p>}
      {run && <>
        <div style={{ padding: '10px 14px 0' }}>
          <div className="flex flex-wrap items-center gap-1" data-testid="hr-run-flow">{RUN_FLOW.map((s, i) => <React.Fragment key={s}>{i > 0 && <span style={{ color: '#9aa7b6' }}>→</span>}<span style={{ padding: '2px 10px', borderRadius: 10, fontSize: 12, fontWeight: 600, border: '1px solid', borderColor: i <= idx ? '#1d7a43' : '#cfd8e3', background: i < idx ? '#e9f7ee' : i === idx ? '#1d7a43' : '#fff', color: i === idx ? '#fff' : i < idx ? '#1d7a43' : '#6b7480' }}>{s}</span></React.Fragment>)}</div>
          <p className="evs-sub" style={{ margin: '6px 0' }}>{run.no} · created by {run.createdBy}{run.calculatedBy ? ` · calculated by ${run.calculatedBy}` : ''}{run.verifiedBy ? ` · verified by ${run.verifiedBy}` : ''}{run.approvedBy ? ` · approved by ${run.approvedBy}` : ''}{run.paidAt ? ` · paid ${fmtDate(run.paidAt)} (${run.paymentRef})` : ''}</p>
          <div className="flex flex-wrap items-center gap-2">
            {nxt[run.status] && <PBtn perm={nxt[run.status][0] as any} color="#1d7a43" onClick={() => run.status === 'Draft' ? act(() => calculateRun(run.id, user), (r) => `Salary calculated for ${r.totals.employees} employees. Net pay ${inr(r.totals.net)}.`) : setDlg({ kind: run.status })} testid="hr-run-next"><span>{nxt[run.status][1]}</span></PBtn>}
            {run.status === 'Calculated' && <PBtn perm="payroll.run" color="#3d4a5c" onClick={() => act(() => calculateRun(run.id, user), 'Salary recalculated.')} testid="hr-run-recalc"><span>Recalculate</span></PBtn>}
            {['Calculated', 'Verified'].includes(run.status) && <PBtn perm="payroll.verify" color="#d98a3a" onClick={() => setDlg({ kind: 'back' })}><span>Send back</span></PBtn>}
            {run.status !== 'Paid' && <PBtn perm="payroll.run" color="#c62828" onClick={() => setDlg({ kind: 'cancel' })}><span>Cancel payroll</span></PBtn>}
            <LogBtn onClick={() => setLog(true)} />
          </div>
        </div>
        {t && run.lines.length > 0 && <div className="flex flex-wrap gap-2" style={{ padding: '10px 14px 0' }}>{[['Employees', t.employees], ['Gross', inr(t.gross)], ['EPF (EE+VPF)', inr(t.epfEe)], ['ESI (EE)', inr(t.esiEe)], ['PT', inr(t.pt)], ['LWF (EE)', inr(t.lwfEe)], ['TDS', inr(t.tds)], ['Net pay', inr(t.net)], ['Employer contributions', inr(t.epfEr + t.esiEr + t.lwfEr)], ['Cost to hospital', inr(t.cost)]].map(([k, v]) => <div key={String(k)} className="inv-kpi" style={{ minWidth: 110 }}><b style={{ fontSize: 16 }}>{v}</b><span>{k}</span></div>)}</div>}
        {run.lines.length > 0 && <Table testid="hr-run-table" head={['Employee', 'Paid days', 'Gross', 'EPF + VPF', 'ESI', 'PT', 'LWF', 'TDS', 'Other', 'Net pay', '']} empty={!lines.length && 'No match.'}>
          {lines.map((l: Rec) => l.skipped ? <tr key={l.employeeId} className="bad"><td><b>{l.code}</b> {l.name}</td><td colSpan={10} style={{ color: '#c62828' }}>Left out: {l.skipReason}. Assign a salary in <Link href="/hr/payroll/assignment">Salary Assignment</Link> and recalculate.</td></tr> :
            <tr key={l.employeeId}><td><b>{l.code}</b> {l.name}</td><td>{l.paidDays}{l.lopDays ? sub(`LOP ${l.lopDays}`) : null}</td><td>{inr(l.grossEarned)}</td><td>{inr(l.epf.employee + l.epf.vpf)}</td><td>{inr(l.esi.employee)}</td><td>{inr(l.pt)}</td><td>{inr(l.lwf.employee)}</td><td>{inr(l.tax.tds)}</td><td>{l.otherDeduction || l.otherEarning ? `${l.otherEarning ? `+${l.otherEarning}` : ''} ${l.otherDeduction ? `-${l.otherDeduction}` : ''}` : '-'}</td><td><b>{inr(l.net)}</b></td>
              <td style={{ whiteSpace: 'nowrap' }}><Btn small color="#0d59a0" onClick={() => setSlip(l)} testid={`hr-run-slip-${l.code}`}><span>Slip</span></Btn>{['Draft', 'Calculated'].includes(run.status) && <> <PBtn small perm="payroll.run" color="#3d4a5c" onClick={() => setAdj(l)}><span>Adjust</span></PBtn></>}</td></tr>)}
        </Table>}
      </>}
      {run && !run.lines.length && run.status === 'Draft' && <>
        <p className="evs-note" style={{ margin: '10px 14px 0' }}>Not calculated yet. Press <b>Calculate salary</b>. Employees who will be included are listed below with their attendance for the month.</p>
        <Table testid="hr-run-preview" head={['Employee', 'Department', 'Monthly gross', 'Present', 'Leave', 'LOP days', 'Paid days (so far)', 'Check']} empty={!preview.length && 'No employee matches your search.'}>
          {preview.map(({ e, s, a }) => <tr key={e.id}><td><b>{e.code}</b> {fullName(e)}{sub(nameOf(d.designations, e.designationId))}</td><td>{nameOf(d.departments, e.departmentId)}</td><td>{a ? inr(a.monthlyGross) : '-'}</td><td>{s.present + s.half}</td><td>{s.leave + s.lwp}</td><td>{s.lopDays || 0}</td><td><b>{Math.min(s.monthDays, s.paidDays)}</b> / {s.monthDays}</td>
            <td>{!a ? <span style={{ color: '#c62828' }}>No salary assigned</span> : s.unmarked ? <span style={{ color: '#c62828' }}>{s.unmarked} day(s) unmarked</span> : <span style={{ color: '#1d7a43' }}>Ready</span>}</td></tr>)}
        </Table></>}
      {dlg && run && (() => {
        const k = dlg.kind; const title = { Draft: 'Calculate', Calculated: 'Verify payroll', Verified: 'Approve payroll', Approved: 'Mark payroll as paid', back: 'Send back for correction', cancel: 'Cancel payroll' }[k] || '';
        if (k === 'Approved') return <FormDialog title={`${title} · ${run.no}`} testid="hr-run-pay" perm="payroll.pay" confirm="Mark as paid" width={560} cols={1} onClose={() => setDlg(null)} initial={{ date: today(), reference: '' }} intro={<span className="evs-sub">Net pay {inr(run.totals.net)} to {run.totals.employees} employees. Use the Bank Mandate report for the transfer file.</span>}
          fields={[{ key: 'date', label: 'Payment date', type: 'date', req: true }, { key: 'reference', label: 'Bank batch / UTR reference', req: true }]} onSubmit={(v) => { act(() => payRun(run.id, user, v as any), 'Payroll marked as paid. Salary slips are available.') && setDlg(null); }} />;
        return <ActionDialog title={`${title} · ${run.no}`} testid="hr-run-act" confirm={title} color={k === 'cancel' || k === 'back' ? '#c62828' : '#1d7a43'} perm={k === 'Calculated' ? 'payroll.verify' : k === 'Verified' ? 'payroll.approve' : 'payroll.run'}
          intro={k === 'Calculated' ? <span className="evs-sub">Check the totals: gross {inr(run.totals.gross)}, deductions {inr(run.totals.deductions)}, net {inr(run.totals.net)}. The person who calculated cannot verify.</span> : k === 'Verified' ? <span className="evs-sub">Net pay {inr(run.totals.net)}; cost to hospital {inr(run.totals.cost)}. The person who calculated or verified cannot approve.</span> : undefined}
          fields={[{ key: 'r', label: k === 'cancel' || k === 'back' ? 'Reason' : 'Remarks', req: k === 'cancel' || k === 'back', type: 'textarea' }]} onClose={() => setDlg(null)}
          onSubmit={(v) => { act(() => k === 'Calculated' ? verifyRun(run.id, user, v.r) : k === 'Verified' ? approveRun(run.id, user, v.r) : k === 'back' ? sendBack(run.id, user, v.r) : cancelRun(run.id, user, v.r), k === 'Calculated' ? 'Payroll verified.' : k === 'Verified' ? 'Payroll approved. Pay it next.' : k === 'back' ? 'Payroll sent back.' : 'Payroll cancelled.') && setDlg(null); }} />;
      })()}
      {adj && run && <FormDialog title={`Adjustment · ${adj.code} ${adj.name}`} testid="hr-run-adj" perm="payroll.run" confirm="Apply" width={560} cols={1} onClose={() => setAdj(null)} initial={{ otherEarning: adj.otherEarning || '', otherDeduction: adj.otherDeduction || '', remarks: adj.adj?.remarks || '' }}
        intro={<span className="evs-sub">Use for a one-time bonus, arrears, or a salary advance / loan recovery. TDS is recalculated.</span>}
        fields={[{ key: 'otherEarning', label: 'Other earning ₹', type: 'number' }, { key: 'otherDeduction', label: 'Other deduction ₹', type: 'number' }, { key: 'remarks', label: 'Reason', type: 'textarea' }]} onSubmit={(v) => { act(() => adjustLine(run.id, adj.employeeId, v as any, user), 'Adjustment applied and the salary recalculated.') && setAdj(null); }} />}
      {slip && run && <Dialog title={`Salary slip · ${slip.code} · ${fmtMonth(run.month)}`} onClose={() => setSlip(null)} testid="hr-slip-d" width={900}><Slip line={slip} run={run} d={d} /><div className="flex justify-end" style={{ marginTop: 8 }}><Btn color="#3d4a5c" onClick={() => printSlip(slip, run, d)}><span>Print</span></Btn></div></Dialog>}
      {log && run && <LogDialog title={run.no} log={run.log} onClose={() => setLog(false)} />}
    </HrPage>
  );
}

// ================================================================ 5-9. EPF, ESI, PT, LWF, TDS (statutory calculations)
type Kind = 'epf' | 'esi' | 'pt' | 'lwf' | 'tds';
const csvRow = (k: Kind, l: Rec, a?: Rec): (string | number)[] =>
  k === 'epf' ? [l.epf.pfWage, l.epf.epfWage, l.epf.employee, l.epf.vpf, l.epf.eps, l.epf.epfEr, l.epf.edli, l.epf.admin, l.epf.employerTotal]
    : k === 'esi' ? [l.monthlyGross, l.esi.wages, l.esi.applicable ? 'Yes' : 'No', l.esi.employee, l.esi.employer]
      : k === 'pt' ? [a?.ptState || '', '', l.grossEarned, l.pt]
        : k === 'lwf' ? [a?.lwfState || '', l.lwf.employee, l.employerLwf]
          : [l.tax.regime, l.tax.projectedGross, Object.values(l.tax.deductions as Record<string, number>).reduce((x, y) => x + y, 0) + l.tax.standardDeduction, l.tax.taxable, l.tax.total, l.tax.taxPaid, l.tax.monthsLeft, l.tax.tds];
const TITLES: Record<Kind, [string, string]> = { epf: ['EPF / VPF Calculation', '5 of 11'], esi: ['ESI Eligibility & Calculation', '6 of 11'], pt: ['Professional Tax', '7 of 11'], lwf: ['Labour Welfare Fund', '8 of 11'], tds: ['Income Tax (TDS)', '9 of 11'] };
export function StatutoryCalcPage({ kind }: { kind: Kind }) {
  const d = useHr(); const mounted = useMounted(); const [month, setMonth] = useState(''); const [open, setOpen] = useState<Rec | null>(null);
  const ym = month || lastActive(d); const run = liveRun(d, ym);
  const { lines, preview } = useMemo(() => {
    if (!mounted) return { lines: [] as Rec[], preview: false };
    if (run && run.lines.length) return { lines: run.lines.filter((l: Rec) => !l.skipped), preview: false };
    const out: Rec[] = []; for (const e of activeInMonth(d, ym)) { try { out.push(payslipFor(d, e.id, ym)); } catch { /* no assignment */ } } return { lines: out, preview: true };
  }, [mounted, d, ym, run]);
  if (!mounted) return <Loading />;
  const s = d.settings; const a = (l: Rec) => byId(d.payAssign, l.assignmentId);
  const heads: Record<Kind, string[]> = {
    epf: ['Employee', 'PF wage', 'EPF wage', 'Employee EPF', 'VPF', 'EPS (ER)', 'EPF diff (ER)', 'EDLI', 'Admin', 'Employer total'], esi: ['Employee', 'Contract gross', 'ESI wages', 'Covered?', 'Employee', 'Employer'], pt: ['Employee', 'State', 'Gender', 'Gross for the month', 'PT'],
    lwf: ['Employee', 'State', 'Employee share', 'Employer share'], tds: ['Employee', 'Regime', 'Projected annual income', 'Deductions', 'Taxable income', 'Annual tax', 'Tax paid so far', 'Months left', 'TDS this month', ''],
  };
  const row = (l: Rec) => { const nm = <td><b>{l.code}</b> {l.name}</td>; const e = byId(d.employees, l.employeeId);
    if (kind === 'epf') return <tr key={l.employeeId}>{nm}<td>{inr(l.epf.pfWage)}</td><td>{inr(l.epf.epfWage)}</td><td>{inr(l.epf.employee)}</td><td>{inr(l.epf.vpf)}</td><td>{inr(l.epf.eps)}</td><td>{inr(l.epf.epfEr)}</td><td>{inr(l.epf.edli)}</td><td>{inr(l.epf.admin)}</td><td><b>{inr(l.epf.employerTotal)}</b></td></tr>;
    if (kind === 'esi') { const why = !a(l)?.esiApplicable ? 'Not opted' : l.esi.applicable ? 'Covered' : `Gross above ₹${(a(l)?.disabled ? s.esi.disabledCeiling : s.esi.wageCeiling).toLocaleString('en-IN')}`; return <tr key={l.employeeId}>{nm}<td>{inr(l.monthlyGross)}</td><td>{inr(l.esi.wages)}</td><td><StatusPill status={l.esi.applicable ? 'Active' : 'Inactive'} /> {sub(why)}</td><td>{inr(l.esi.employee)}</td><td>{inr(l.esi.employer)}</td></tr>; }
    if (kind === 'pt') return <tr key={l.employeeId}>{nm}<td>{a(l)?.ptState}</td><td>{e?.gender}</td><td>{inr(l.grossEarned)}</td><td><b>{inr(l.pt)}</b></td></tr>;
    if (kind === 'lwf') return <tr key={l.employeeId}>{nm}<td>{a(l)?.lwfState}</td><td>{inr(l.lwf.employee)}</td><td>{inr(l.employerLwf)}</td></tr>;
    return <tr key={l.employeeId}>{nm}<td>{l.tax.regime}</td><td>{inr(l.tax.projectedGross)}</td><td>{inr(Object.values(l.tax.deductions as Record<string, number>).reduce((x, y) => x + y, 0) + l.tax.standardDeduction)}</td><td>{inr(l.tax.taxable)}</td><td>{inr(l.tax.total)}</td><td>{inr(l.tax.taxPaid)}</td><td>{l.tax.monthsLeft}</td><td><b>{inr(l.tax.tds)}</b></td><td><Btn small color="#0d59a0" onClick={() => setOpen(l)}><span>Working</span></Btn></td></tr>; };
  const tot = (f: (l: Rec) => number) => lines.reduce((x, l) => x + f(l), 0);
  const note: Record<Kind, string> = {
    epf: `Employee ${s.epf.employeePct}% of PF wage (up to ₹${s.epf.wageCeiling.toLocaleString('en-IN')}, or actual wage where the employee has opted); employer EPS ${s.epf.epsPct}% (max on the ceiling) and the balance to EPF, plus EDLI ${s.epf.edliPct}% and admin ${s.epf.adminPct}%.`,
    esi: `Covered when monthly gross is up to ₹${s.esi.wageCeiling.toLocaleString('en-IN')} (₹${s.esi.disabledCeiling.toLocaleString('en-IN')} for persons with disability). Employee ${s.esi.employeePct}%, employer ${s.esi.employerPct}% of the month's wages, rounded up. Once covered in a contribution period the rule is on contract gross, not the month's earnings.`,
    pt: 'State-wise slabs on the monthly gross, men and women where the state differs; some states charge a different amount in February.', lwf: 'Deducted only in the months the state notifies (for example June and December), with fixed employee and employer shares.',
    tds: 'Tax on salary is estimated for the whole year on the projected income (earned so far plus the current month plus the contract salary for the months left), less standard deduction and declared exemptions, with the 87A rebate, surcharge, marginal relief and cess. The tax already deducted is subtracted and the balance is spread over the remaining months.',
  };
  return (
    <HrPage title={TITLES[kind][0]} section="4. Payroll" testid={`hr-${kind}`} info={<Stat label="Step" value={TITLES[kind][1]} color="#0d3b6e" />}>
      <div className="evs-bar"><label className="evs-sub">Payroll month <select value={ym} onChange={(e) => setMonth(e.target.value)} data-testid={`hr-${kind}-month`}>{monthChoices(d).map((m) => <option key={m} value={m}>{fmtMonth(m)}</option>)}</select></label>
        <span className="flex items-center gap-2"><span className="evs-sub">{run ? <>{run.no} · <StatusPill status={run.status} /></> : 'No payroll created yet'}</span><Btn small color="#3d4a5c" onClick={() => downloadCsv(`${kind}-${ym}`, ['Code', ...heads[kind].filter(Boolean)], lines.map((l) => [l.code, l.name, ...csvRow(kind, l, a(l))]))}><span>Export</span></Btn></span></div>
      <p className="evs-note" style={{ margin: '8px 10px 0' }}>{note[kind]}{preview ? ' Showing a live preview, because payroll has not been calculated for this month. Figures are final only after you calculate the payroll run.' : ''}</p>
      <Table testid={`hr-${kind}-table`} head={heads[kind]} empty={!lines.length && 'No employee has a salary assignment for this month.'}>
        {lines.map(row)}
        {lines.length > 0 && <tr style={{ fontWeight: 700, background: '#f1f6fb' }}><td>Total ({lines.length})</td>
          {kind === 'epf' && <><td /><td /><td>{inr(tot((l) => l.epf.employee))}</td><td>{inr(tot((l) => l.epf.vpf))}</td><td>{inr(tot((l) => l.epf.eps))}</td><td>{inr(tot((l) => l.epf.epfEr))}</td><td>{inr(tot((l) => l.epf.edli))}</td><td>{inr(tot((l) => l.epf.admin))}</td><td>{inr(tot((l) => l.epf.employerTotal))}</td></>}
          {kind === 'esi' && <><td /><td>{inr(tot((l) => l.esi.wages))}</td><td /><td>{inr(tot((l) => l.esi.employee))}</td><td>{inr(tot((l) => l.esi.employer))}</td></>}
          {kind === 'pt' && <><td /><td /><td>{inr(tot((l) => l.grossEarned))}</td><td>{inr(tot((l) => l.pt))}</td></>}
          {kind === 'lwf' && <><td /><td>{inr(tot((l) => l.lwf.employee))}</td><td>{inr(tot((l) => l.employerLwf))}</td></>}
          {kind === 'tds' && <><td /><td /><td /><td /><td>{inr(tot((l) => l.tax.total))}</td><td /><td /><td>{inr(tot((l) => l.tax.tds))}</td><td /></>}</tr>}
      </Table>
      {open && <Dialog title={`TDS working · ${open.code} ${open.name} · ${fmtMonth(ym)}`} onClose={() => setOpen(null)} testid="hr-tds-d" width={760}>
        <table className="evs-table"><tbody>
          <tr><td>Projected annual income</td><td style={{ textAlign: 'right' }}>{inr(open.tax.projectedGross)}</td></tr>
          <tr><td>Less: standard deduction ({open.tax.regime} regime)</td><td style={{ textAlign: 'right' }}>-{inr(open.tax.standardDeduction)}</td></tr>
          {Object.entries(open.tax.deductions as Record<string, number>).filter(([, v]) => v).map(([k, v]) => <tr key={k}><td>Less: {k}</td><td style={{ textAlign: 'right' }}>-{inr(v)}</td></tr>)}
          <tr style={{ fontWeight: 700 }}><td>Taxable income</td><td style={{ textAlign: 'right' }}>{inr(open.tax.taxable)}</td></tr>
          <tr><td>Tax on slabs</td><td style={{ textAlign: 'right' }}>{inr(open.tax.slabTax)}</td></tr><tr><td>Less: rebate u/s 87A (incl. marginal relief)</td><td style={{ textAlign: 'right' }}>-{inr(open.tax.rebate)}</td></tr>
          <tr><td>Add: surcharge (after marginal relief)</td><td style={{ textAlign: 'right' }}>{inr(open.tax.surcharge)}</td></tr><tr><td>Add: health and education cess</td><td style={{ textAlign: 'right' }}>{inr(open.tax.cess)}</td></tr>
          <tr style={{ fontWeight: 700 }}><td>Annual tax (rounded to ₹10)</td><td style={{ textAlign: 'right' }}>{inr(open.tax.total)}</td></tr>
          <tr><td>Less: tax already deducted (incl. previous employer)</td><td style={{ textAlign: 'right' }}>-{inr(open.tax.taxPaid)}</td></tr>
          <tr style={{ fontWeight: 700, background: '#e9f7ee' }}><td>TDS this month (balance ÷ {open.tax.monthsLeft} months left)</td><td style={{ textAlign: 'right' }}>{inr(open.tax.tds)}</td></tr></tbody></table>
        <p className="evs-sub" style={{ marginTop: 6 }}>Tax for months before payroll started in this system is assumed at the contract gross with no TDS deducted, so the catch-up falls in the first months processed here.</p>
      </Dialog>}
    </HrPage>
  );
}

// ================================================================ 10. Salary slips
export function SalarySlipsPage() {
  const d = useHr(); const mounted = useMounted(); const [month, setMonth] = useState(''); const [emp, setEmp] = useState(''); const [slip, setSlip] = useState<Rec | null>(null); const [q, setQ] = useState('');
  if (!mounted) return <Loading />;
  const runs = d.runs.filter((r) => r.status !== 'Cancelled' && r.lines.length).sort((a, b) => b.month.localeCompare(a.month)); const ym = month || runs[0]?.month || ''; const run = runs.find((r) => r.month === ym);
  const lines = (run?.lines || []).filter((l: Rec) => !l.skipped && (!emp || l.employeeId === emp) && (!q || `${l.code} ${l.name}`.toLowerCase().includes(q.toLowerCase())));
  return (
    <HrPage title="Salary Slips" section="4. Payroll" testid="hr-slips" info={<Stat label="Step" value="10 of 11" color="#0d3b6e" />}>
      <Bar q={q} setQ={setQ} placeholder="Search employee" testid="hr-slips">
        <select value={ym} onChange={(e) => setMonth(e.target.value)} data-testid="hr-slips-month">{runs.map((r) => <option key={r.id} value={r.month}>{fmtMonth(r.month)} ({r.status})</option>)}</select>
        <select value={emp} onChange={(e) => setEmp(e.target.value)}><option value="">All employees</option>{(run?.lines || []).filter((l: Rec) => !l.skipped).map((l: Rec) => <option key={l.employeeId} value={l.employeeId}>{l.code} · {l.name}</option>)}</select>
      </Bar>
      {run && !['Approved', 'Paid'].includes(run.status) && <p className="evs-note" style={{ margin: '8px 10px 0' }}>This payroll is {run.status}. Slips are drafts and are issued to employees only after approval.</p>}
      <Table testid="hr-slips-table" head={['Slip', 'Employee', 'Paid days', 'Gross earnings', 'Statutory deductions', 'Other', 'Net pay', '']} empty={!lines.length && 'No salary slips. Calculate a payroll first.'}>
        {lines.map((l: Rec) => <tr key={l.employeeId}><td>{l.slipNo || <span className="evs-sub">Draft</span>}</td><td><b>{l.code}</b> {l.name}</td><td>{l.paidDays}/{l.monthDays}</td><td>{inr(l.grossEarned)}</td><td>{inr(l.epf.employee + l.epf.vpf + l.esi.employee + l.pt + l.lwf.employee + l.tax.tds)}</td><td>{inr(l.otherDeduction)}</td><td><b>{inr(l.net)}</b></td>
          <td style={{ whiteSpace: 'nowrap' }}><Btn small color="#0d59a0" onClick={() => setSlip(l)} testid={`hr-slips-view-${l.code}`}><span>View</span></Btn> <PrintBtn onClick={() => printSlip(l, run!, d)} /></td></tr>)}
      </Table>
      {slip && run && <Dialog title={`Salary slip · ${slip.code} · ${fmtMonth(run.month)}`} onClose={() => setSlip(null)} testid="hr-slip-d" width={900}><Slip line={slip} run={run} d={d} /><div className="flex justify-end" style={{ marginTop: 8 }}><Btn color="#3d4a5c" onClick={() => printSlip(slip, run, d)}><span>Print</span></Btn></div></Dialog>}
    </HrPage>
  );
}

// ================================================================ 11. Statutory reports
export function StatutoryReportsPage() {
  const d = useHr(); const mounted = useMounted(); const [month, setMonth] = useState(''); const [tab, setTab] = useState('pf');
  if (!mounted) return <Loading />;
  const runs = d.runs.filter((r) => ['Approved', 'Paid'].includes(r.status)).sort((a, b) => b.month.localeCompare(a.month)); const ym = month || runs[0]?.month || ''; const run = runs.find((r) => r.month === ym);
  const def = REPORTS.find((r) => r[0] === tab)!; const rep = run ? def[2](d, run) : null; const est = d.settings.establishment;
  return (
    <HrPage title="Statutory Reports" section="4. Payroll" testid="hr-rep" tabs={REPORTS.map(([k, l]) => [k, l] as [string, string])} tab={tab} onTab={setTab} info={<Stat label="Step" value="11 of 11" color="#0d3b6e" />}>
      <div className="evs-bar"><label className="evs-sub">Payroll month <select value={ym} onChange={(e) => setMonth(e.target.value)} data-testid="hr-rep-month">{runs.map((r) => <option key={r.id} value={r.month}>{fmtMonth(r.month)} ({r.status})</option>)}</select></label>
        {rep && <span className="flex gap-2"><Btn small color="#3d4a5c" onClick={() => downloadCsv(`${tab}-${ym}`, rep.header, [...rep.rows, ...(rep.totals ? [rep.totals] : [])])} testid="hr-rep-csv"><span>Download CSV</span></Btn><Btn small color="#3d4a5c" onClick={() => printDoc({ title: rep.title, no: run!.no, status: run!.status, meta: [['Establishment', est.name], ['PAN / TAN', `${est.pan} / ${est.tan}`], ['EPF code', est.pfCode], ['ESI code', est.esiCode]], columns: rep.header, rows: rep.totals ? [...rep.rows, rep.totals] : rep.rows, signs: ['Prepared by', 'Authorised signatory'] })}><span>Print</span></Btn></span>}</div>
      {!run ? <p className="evs-none" style={{ padding: 16 }}>Reports are made from an approved or paid payroll. Approve a payroll in <Link href="/hr/payroll/run">Payroll Run</Link> first.</p> : <>
        <p className="evs-note" style={{ margin: '8px 10px 0' }}>{rep!.title} · {run.no} · {rep!.rows.length} record(s). Establishment {est.name}{tab === 'pf' ? ` · EPF code ${est.pfCode}` : tab === 'esi' ? ` · ESI code ${est.esiCode}` : tab === 'tds' ? ` · TAN ${est.tan}` : ''}.</p>
        <Table testid="hr-rep-table" head={rep!.header} empty={!rep!.rows.length && 'No records in this payroll for this report.'}>
          {rep!.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{typeof c === 'number' ? c.toLocaleString('en-IN') : c}</td>)}</tr>)}
          {rep!.totals && rep!.rows.length > 0 && <tr style={{ fontWeight: 700, background: '#f1f6fb' }}>{rep!.totals.map((c, j) => <td key={j}>{typeof c === 'number' ? c.toLocaleString('en-IN') : c}</td>)}</tr>}
        </Table></>}
    </HrPage>
  );
}
