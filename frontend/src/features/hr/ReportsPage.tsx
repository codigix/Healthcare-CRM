"use client";

import React, { useState } from 'react';
import { useMounted } from '@/features/admin/ui';
import { type Rec, fullName, fyOf, monthOf, nameOf, today, useHr } from '@/data/hr/store';
import { activeInMonth, leaveUsed, monthSummary } from '@/data/hr/time';
import { fmtMonth } from '@/data/hr/payroll';
import { Btn, HrPage, Stat, Table, downloadCsv, inr } from './ui';

type R = { head: string[]; rows: (string | number)[][]; note?: string };
export function HrReportsPage() {
  const d = useHr(); const mounted = useMounted(); const [tab, setTab] = useState('headcount'); const [ym, setYm] = useState('');
  if (!mounted) return <div className="evs"><p className="evs-hint">Loading...</p></div>;
  const months = Array.from(new Set([...d.locks.map((l) => l.month), ...d.runs.map((r) => r.month), monthOf(today())])).sort().reverse(); const m = ym || months[0]; const fy = fyOf();
  const live = d.employees.filter((e) => ['Active', 'On Notice', 'Onboarding'].includes(e.status));
  const build = (): R => {
    if (tab === 'headcount') return { head: ['Department', 'Doctors', 'Clinical', 'Non-clinical', 'Men', 'Women', 'Total'], rows: d.departments.map((x) => { const es = live.filter((e) => e.departmentId === x.id); return [x.name, es.filter((e) => e.type === 'Doctor').length, es.filter((e) => e.type === 'Clinical').length, es.filter((e) => e.type === 'Non-Clinical').length, es.filter((e) => e.gender === 'Male').length, es.filter((e) => e.gender === 'Female').length, es.length]; }).filter((r) => r[6]) };
    if (tab === 'attrition') { const left = d.exits.filter((x) => x.status === 'Completed' && fyOf(x.lastWorkingDay) === fy); const joined = d.employees.filter((e) => fyOf(e.doj) === fy); const avg = Math.max(1, live.length + left.length / 2);
      return { head: ['Measure', 'Value'], rows: [['Employees joined this financial year', joined.length], ['Employees left this financial year', left.length], ['On notice now', d.employees.filter((e) => e.status === 'On Notice').length], ['Attrition rate (left ÷ average headcount)', `${((left.length / avg) * 100).toFixed(1)}%`], ['Open positions (approved requisitions)', d.requisitions.filter((r) => r.status === 'Approved').reduce((a, r) => a + Math.max(0, r.positions - (r.filled || 0)), 0)]] }; }
    if (tab === 'attendance') return { head: ['Code', 'Employee', 'Department', 'Present', 'Absent', 'Half day', 'Leave', 'LWP', 'Unmarked', 'Paid days'], rows: activeInMonth(d, m).map((e) => { const s = monthSummary(d, e, m); return [e.code, fullName(e), nameOf(d.departments, e.departmentId), s.present, s.absent, s.half, s.leave, s.lwp, s.unmarked, s.paidDays]; }), note: `Month: ${fmtMonth(m)}` };
    if (tab === 'leave') return { head: ['Code', 'Employee', ...d.leaveTypes.map((t) => `${t.code} taken`)], rows: live.map((e) => [e.code, fullName(e), ...d.leaveTypes.map((t) => leaveUsed(d, e.id, t.id, fy))]), note: `Approved leave in FY ${fy}` };
    const runs = [...d.runs].filter((r) => r.status !== 'Cancelled' && r.lines.length).sort((a, b) => a.month.localeCompare(b.month));
    return { head: ['Month', 'Status', 'Employees', 'Gross', 'EPF (EE)', 'ESI (EE)', 'PT', 'TDS', 'Net pay', 'Employer contributions', 'Cost to hospital'], rows: runs.map((r) => { const t = r.totals; return [fmtMonth(r.month), r.status, t.employees, inr(t.gross), inr(t.epfEe), inr(t.esiEe), inr(t.pt), inr(t.tds), inr(t.net), inr(t.epfEr + t.esiEr + t.lwfEr), inr(t.cost)]; }) };
  };
  const r = build();
  return (
    <HrPage title="HR Reports" section="Reports" testid="hr-mis" tabs={[['headcount', 'Headcount'], ['attrition', 'Joiners & attrition'], ['attendance', 'Attendance'], ['leave', 'Leave usage'], ['payroll', 'Payroll cost']]} tab={tab} onTab={setTab} info={<Stat label="FY" value={fy} color="#0d3b6e" />}>
      <div className="evs-bar">{tab === 'attendance' ? <label className="evs-sub">Month <select value={m} onChange={(e) => setYm(e.target.value)}>{months.map((x) => <option key={x} value={x}>{fmtMonth(x)}</option>)}</select></label> : <span className="evs-sub">{r.note || ''}</span>}
        <Btn small color="#3d4a5c" onClick={() => downloadCsv(`hr-${tab}`, r.head, r.rows)} testid="hr-mis-csv"><span>Download CSV</span></Btn></div>
      <Table testid="hr-mis-table" head={r.head} empty={!r.rows.length && 'No data.'}>{r.rows.map((x, i) => <tr key={i}>{x.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</Table>
    </HrPage>
  );
}
