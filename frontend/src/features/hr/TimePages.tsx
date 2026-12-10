"use client";

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useMounted } from '@/features/admin/ui';
import { type Rec, addDays, byId, empLabel, fullName, monthOf, nameOf, today, useHr } from '@/data/hr/store';
import { ATT_STATUS, DAYS, applyLeave, activeInMonth, cancelLeave, attOn, dayInfo, decideLeave, dow, fillUnmarked, isActive, leaveBalance, leaveDays, lockAttendance, lockOf, markAttendance, monthDays, monthSummary, rosterOn, saveRoster, unlockAttendance, validateLeave } from '@/data/hr/time';
import { activeOf } from '@/data/hr/masters';
import { fmtMonth } from '@/data/hr/payroll';
import { ActionDialog, Bar, Btn, FormDialog, HrPage, LogBtn, LogDialog, Note, PBtn, Stat, StatusPill, Table, downloadCsv, fmtDate, match, opts, printDoc, useAct, useHrUser } from './ui';

const Loading = () => <div className="evs"><p className="evs-hint">Loading...</p></div>;
const sub = (t: any) => <div className="evs-sub">{t}</div>;
const live = (d: any) => d.employees.filter((e: Rec) => ['Active', 'On Notice'].includes(e.status));

// ================================================================ 9. Shift roster
export function RosterPage() {
  const d = useHr(); const mounted = useMounted(); const user = useHrUser(); const { msg, act } = useAct();
  const [dept, setDept] = useState(''); const [week, setWeek] = useState(() => { const t = new Date(); t.setDate(t.getDate() - ((t.getDay() + 6) % 7)); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; }); const [form, setForm] = useState(false);
  if (!mounted) return <Loading />;
  const emps = live(d).filter((e: Rec) => !dept || e.departmentId === dept).sort((a: Rec, b: Rec) => a.code.localeCompare(b.code)); const days = Array.from({ length: 7 }, (_, i) => addDays(week, i));
  return (
    <HrPage title="Shift Roster" section="3. Shift & Attendance" step={9} testid="hr-ros" info={<Stat label="Shifts" value={activeOf(d.shifts).length} color="#1e9bea" />}>
      <Note msg={msg} testid="hr-ros" />
      <div className="evs-bar" style={{ gap: 8, flexWrap: 'wrap' }}><span className="flex items-center gap-2">
        <select value={dept} onChange={(e) => setDept(e.target.value)} data-testid="hr-ros-dept"><option value="">All departments</option>{d.departments.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
        <label className="evs-sub">Week starting <input type="date" value={week} onChange={(e) => e.target.value && setWeek(e.target.value)} data-testid="hr-ros-week" /></label>
        <Btn small color="#3d4a5c" onClick={() => setWeek(addDays(week, -7))}><span>◀ Previous</span></Btn><Btn small color="#3d4a5c" onClick={() => setWeek(addDays(week, 7))}><span>Next ▶</span></Btn></span>
        <PBtn perm="roster.manage" onClick={() => setForm(true)} testid="hr-ros-new"><span>+ Assign shift</span></PBtn></div>
      <Table testid="hr-ros-table" head={['Employee', ...days.map((x) => `${DAYS[dow(x)]} ${x.slice(8)}`)]} empty={!emps.length && 'No employees.'}>
        {emps.map((e: Rec) => <tr key={e.id}><td><b>{e.code}</b> {fullName(e)}{sub(nameOf(d.departments, e.departmentId))}</td>
          {days.map((x) => { const r = rosterOn(d, e.id, x); const off = r.weekOff.includes(dow(x)); const hol = d.holidays.find((h) => h.date === x && h.status !== 'Inactive'); return <td key={x} style={{ textAlign: 'center', background: off ? '#f1f3f6' : hol ? '#f0eefc' : undefined, fontSize: 12 }} title={hol?.name}>{off ? 'Off' : hol ? 'Holiday' : byId(d.shifts, r.shiftId)?.code || '-'}{r.fromRoster && !off && !hol ? '*' : ''}</td>; })}</tr>)}
      </Table>
      <p className="evs-sub" style={{ padding: '0 14px 10px' }}>* = set by a roster entry; others follow the employee's default shift. Weekly off defaults to Sunday.</p>
      {form && <FormDialog title="Assign shift and weekly off" testid="hr-ros-form" perm="roster.manage" confirm="Save roster" width={760} onClose={() => setForm(false)} initial={{ employeeIds: [], from: today(), to: addDays(today(), 30), shiftId: '', weekOff: [0] }}
        fields={[{ key: 'employeeIds', label: 'Employees', type: 'multi', req: true, wide: true, options: opts(emps, (e) => `${empLabel(d, e.id)} · ${nameOf(d.departments, e.departmentId)}`), hint: dept ? 'Filtered by the department chosen above' : 'Choose a department above to shorten the list' },
          { key: 'shiftId', label: 'Shift', type: 'select', req: true, options: opts(activeOf(d.shifts), (s) => `${s.name} (${s.start}-${s.end})`) }, { key: 'from', label: 'From', type: 'date', req: true }, { key: 'to', label: 'To', type: 'date', req: true },
          { key: 'weekOff', label: 'Weekly off', type: 'multi', req: true, options: DAYS.map((x, i) => ({ v: String(i), l: x })) }]}
        onSubmit={(v) => { act(() => saveRoster({ ...(v as any), weekOff: (v.weekOff || []).map(Number) }, user), (n) => `Roster saved for ${n} employee(s).`) && setForm(false); }} />}
    </HrPage>
  );
}

// ================================================================ 10. Attendance
export function AttendancePage() {
  const d = useHr(); const mounted = useMounted(); const user = useHrUser(); const { msg, act } = useAct();
  const [tab, setTab] = useState<'day' | 'month'>('day'); const [date, setDate] = useState(today()); const [ym, setYm] = useState(monthOf(today())); const [dept, setDept] = useState(''); const [q, setQ] = useState(''); const [edits, setEdits] = useState<Record<string, { status?: string; inTime?: string; outTime?: string }>>({}); const [unl, setUnl] = useState(false);
  const setRow = (id: string, p: { status?: string; inTime?: string; outTime?: string }) => setEdits((x) => ({ ...x, [id]: { ...x[id], ...p } }));
  if (!mounted) return <Loading />;
  const locked = lockOf(d, tab === 'day' ? monthOf(date) : ym);
  const emps = (tab === 'day' ? d.employees.filter((e) => e.doj <= date && (!e.lastWorkingDay || e.lastWorkingDay >= date) && isActive(e)) : activeInMonth(d, ym)).filter((e) => (!dept || e.departmentId === dept) && match(q, e.code, fullName(e), nameOf(d.departments, e.departmentId))).sort((a, b) => a.code.localeCompare(b.code));
  const sheet = tab === 'month' ? emps.map((e) => ({ e, s: monthSummary(d, e, ym) })) : [];
  const totalUnmarked = sheet.reduce((a, x) => a + x.s.unmarked, 0);
  const shiftTimes = (id: string) => { const e = d.employees.find((x) => x.id === id); const sh = e ? byId(d.shifts, rosterOn(d, e.id, date).shiftId) : null; return { inTime: sh?.start || '', outTime: sh && sh.end > sh.start ? sh.end : '' }; };
  const saveDay = () => act(() => markAttendance(date, Object.entries(edits).map(([employeeId, v]) => { const m = attOn(d, employeeId, date); return { employeeId, status: v.status ?? m?.status ?? '', inTime: v.inTime ?? m?.inTime ?? '', outTime: v.outTime ?? m?.outTime ?? '' }; }), user), (n) => `Attendance saved for ${n} employee(s).`) && setEdits({});
  const years = Array.from(new Set([...d.locks.map((l) => l.month), monthOf(today()), monthOf(addDays(today(), -31))])).sort().reverse();
  return (
    <HrPage title="Attendance" section="3. Shift & Attendance" step={10} testid="hr-att" tabs={[['day', 'Daily attendance'], ['month', 'Monthly sheet and lock']]} tab={tab} onTab={(k) => setTab(k as any)} info={locked ? <Stat label={`${tab === 'day' ? monthOf(date) : ym}`} value="Locked" color="#1d7a43" /> : <Stat label="Month" value="Open" color="#d98a3a" />}>
      <Note msg={msg} testid="hr-att" />
      {tab === 'day' ? (<>
        <Bar q={q} setQ={setQ} placeholder="Search employee by name, code or department" testid="hr-att-day" right={<><Btn small color="#3d4a5c" onClick={() => setEdits(Object.fromEntries(emps.filter((e) => dayInfo(d, e, date).status === 'Unmarked').map((e) => [e.id, { status: 'Present', ...shiftTimes(e.id) }])))}><span>Mark unmarked as Present</span></Btn><PBtn perm="attendance.mark" onClick={saveDay} disabled={!Object.keys(edits).length || !!locked} testid="hr-att-save"><span>Save ({Object.keys(edits).length})</span></PBtn></>}>
          <label className="evs-sub">Date <input type="date" value={date} max={today()} onChange={(e) => { setDate(e.target.value); setEdits({}); }} data-testid="hr-att-date" /></label>
          <select value={dept} onChange={(e) => setDept(e.target.value)}><option value="">All departments</option>{d.departments.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
        </Bar>
        {locked && <p className="evs-note" style={{ margin: '8px 10px 0' }}>Attendance for {monthOf(date)} is locked, so it cannot be changed.</p>}
        <Table testid="hr-att-table" head={['Employee', 'Shift', 'Day status', 'Mark', 'In time', 'Out time']} empty={!emps.length && 'No employees found for this date or search.'}>
          {emps.map((e) => { const i = dayInfo(d, e, date); const r = rosterOn(d, e.id, date); const fixed = ['Leave', 'LWP', 'Holiday', 'Weekly Off'].includes(i.status); const ed = edits[e.id] || {};
            const status = ed.status ?? (i.mark ? i.mark.status : ''); const inT = ed.inTime ?? i.mark?.inTime ?? ''; const outT = ed.outTime ?? i.mark?.outTime ?? ''; const worked = ['Present', 'Late', 'Half Day', 'On Duty'].includes(status); return (
            <tr key={e.id}><td><b>{e.code}</b> {fullName(e)}{sub(nameOf(d.departments, e.departmentId))}</td><td>{byId(d.shifts, r.shiftId)?.name || '-'}{sub(`${byId(d.shifts, r.shiftId)?.start || ''} - ${byId(d.shifts, r.shiftId)?.end || ''}`)}</td><td><StatusPill status={i.status} />{i.note && sub(i.note)}</td>
              <td><select value={status} disabled={!!locked} onChange={(ev) => { const s = ev.target.value; setRow(e.id, ['Present', 'Late', 'On Duty'].includes(s) && !inT && !outT ? { status: s, ...shiftTimes(e.id) } : { status: s }); }} data-testid={`hr-att-${e.code}`}>
                <option value="">{fixed ? `${i.status} (no mark)` : 'Not marked'}</option>{ATT_STATUS.map((s) => <option key={s}>{s}</option>)}</select></td>
              <td><input type="time" value={inT} disabled={!!locked || !worked} onChange={(ev) => setRow(e.id, { inTime: ev.target.value })} data-testid={`hr-att-in-${e.code}`} /></td>
              <td><input type="time" value={outT} disabled={!!locked || !worked} onChange={(ev) => setRow(e.id, { outTime: ev.target.value })} data-testid={`hr-att-out-${e.code}`} /></td></tr>); })}
        </Table></>) : (<>
        <Bar q={q} setQ={setQ} placeholder="Search employee by name, code or department" testid="hr-att-m" right={<>
          <PBtn perm="attendance.mark" color="#3d4a5c" disabled={!!locked || !totalUnmarked} onClick={() => act(() => fillUnmarked(ym, emps.map((e) => e.id), user), (n) => `${n} day(s) marked Present.`)} testid="hr-att-fill"><span>Mark unmarked days Present</span></PBtn>
          {locked ? <PBtn perm="attendance.lock" color="#c62828" onClick={() => setUnl(true)}><span>Unlock month</span></PBtn> : <PBtn perm="attendance.lock" color="#1d7a43" onClick={() => act(() => lockAttendance(ym, user), `Attendance for ${fmtMonth(ym)} locked. Payroll can now be run for it.`)} testid="hr-att-lock"><span>Lock month</span></PBtn>}
          <Btn small color="#3d4a5c" onClick={() => downloadCsv(`attendance-${ym}`, ['Code', 'Employee', 'Present', 'Absent', 'Half day', 'Leave', 'LWP', 'Holiday', 'Weekly off', 'Unmarked', 'Paid days', 'LOP days'], sheet.map(({ e, s }) => [e.code, fullName(e), s.present, s.absent, s.half, s.leave, s.lwp, s.holiday, s.weekOff, s.unmarked, s.paidDays, s.lopDays]))}><span>Export CSV</span></Btn></>}>
          <label className="evs-sub">Month <select value={ym} onChange={(e) => setYm(e.target.value)} data-testid="hr-att-month">{years.map((m) => <option key={m} value={m}>{fmtMonth(m)}</option>)}</select></label>
          <select value={dept} onChange={(e) => setDept(e.target.value)}><option value="">All departments</option>{d.departments.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
        </Bar>
        <p className="evs-note" style={{ margin: '8px 10px 0' }}>{locked ? `Locked by ${locked.lockedBy}.` : `Not locked. ${totalUnmarked} working day(s) are still unmarked${totalUnmarked ? ' - mark them (or use the bulk button) before locking.' : '. Pending leave must be decided before locking.'}`} Payroll uses paid days from this sheet.</p>
        <Table testid="hr-att-sheet" head={['Employee', 'Present', 'Absent', 'Half', 'Leave', 'LWP', 'Holiday', 'Week off', 'Unmarked', 'Paid days', 'LOP']} empty={!sheet.length && 'No employees.'}>
          {sheet.map(({ e, s }) => <tr key={e.id} className={s.unmarked ? 'bad' : ''}><td><b>{e.code}</b> {fullName(e)}</td><td>{s.present}</td><td>{s.absent}</td><td>{s.half}</td><td>{s.leave}</td><td>{s.lwp}</td><td>{s.holiday}</td><td>{s.weekOff}</td><td style={{ color: s.unmarked ? '#c62828' : undefined, fontWeight: s.unmarked ? 700 : 400 }}>{s.unmarked}</td><td><b>{s.paidDays}</b></td><td>{s.lopDays}</td></tr>)}
        </Table></>)}
      {unl && <ActionDialog title={`Unlock ${fmtMonth(ym)}`} testid="hr-att-unl" confirm="Unlock" color="#c62828" perm="attendance.lock" fields={[{ key: 'r', label: 'Reason', req: true, type: 'textarea' }]} onClose={() => setUnl(false)} onSubmit={(v) => { act(() => unlockAttendance(ym, user, v.r), 'Month unlocked.') && setUnl(false); }} />}
    </HrPage>
  );
}

// ================================================================ 11. Leave
export function LeaveApplyPage() {
  const d = useHr(); const mounted = useMounted(); const user = useHrUser(); const { msg, act } = useAct();
  const [form, setForm] = useState(false); const [q, setQ] = useState(''); const [st, setSt] = useState(''); const [can_, setCan] = useState<Rec | null>(null); const [log, setLog] = useState<Rec | null>(null);
  const me = useMemo(() => d.employees.find((e) => fullName(e) === user.name), [d.employees, user.name]);
  if (!mounted) return <Loading />;
  const rows = [...d.leaves].filter((l) => (!st || l.status === st) && match(q, l.no, empLabel(d, l.employeeId), nameOf(d.leaveTypes, l.typeId))).sort((a, b) => b.from.localeCompare(a.from));
  return (
    <HrPage title="Leave Application" section="3. Shift & Attendance" step={11} testid="hr-lv" info={<Stat label="Pending approval" value={d.leaves.filter((l) => l.status === 'Pending Approval').length} color="#d98a3a" />}>
      <Note msg={msg} testid="hr-lv" />
      <Bar q={q} setQ={setQ} placeholder="Search leave number, employee, type" testid="hr-lv" right={<PBtn perm="leave.apply" onClick={() => setForm(true)} testid="hr-lv-new"><span>+ Apply for leave</span></PBtn>}>
        <select value={st} onChange={(e) => setSt(e.target.value)}><option value="">All statuses</option>{['Pending Approval', 'Approved', 'Rejected', 'Cancelled'].map((s) => <option key={s}>{s}</option>)}</select>
      </Bar>
      <Table testid="hr-lv-table" head={['Leave', 'Employee', 'Type', 'Period', 'Days', 'Reason', 'Status', '']} empty={!rows.length && 'No leave applications.'}>
        {rows.map((l) => <tr key={l.id}><td><b>{l.no}</b>{sub(fmtDate(l.appliedAt))}</td><td>{empLabel(d, l.employeeId)}</td><td>{nameOf(d.leaveTypes, l.typeId)}</td><td>{fmtDate(l.from)}{l.to !== l.from && ` - ${fmtDate(l.to)}`}{l.half && sub('Half day')}</td><td>{l.days}</td><td>{l.reason}{l.decisionRemarks && sub(`Decision: ${l.decisionRemarks}`)}</td><td><StatusPill status={l.status} /></td>
          <td style={{ whiteSpace: 'nowrap' }}>{['Pending Approval', 'Approved'].includes(l.status) && <PBtn small perm="leave.apply" color="#6b7480" onClick={() => setCan(l)}><span>Cancel</span></PBtn>} <LogBtn onClick={() => setLog(l)} /></td></tr>)}
      </Table>
      {form && <FormDialog title="Apply for leave" testid="hr-lv-form" perm="leave.apply" confirm="Submit leave" width={760} onClose={() => setForm(false)} initial={{ employeeId: me?.id || '', typeId: '', from: today(), to: today(), half: false, reason: '' }}
        validate={(v) => validateLeave(d, v as any)}
        fields={[{ key: 'employeeId', label: 'Employee', type: 'select', req: true, wide: true, options: opts(live(d), (e) => `${empLabel(d, e.id)} · ${nameOf(d.departments, e.departmentId)}`) }, { key: 'typeId', label: 'Leave type', type: 'select', req: true, options: opts(activeOf(d.leaveTypes), (t) => t.name) },
          { key: 'half', label: 'Half day (single day only)', type: 'check' }, { key: 'from', label: 'From', type: 'date', req: true }, { key: 'to', label: 'To', type: 'date', req: true }, { key: 'reason', label: 'Reason', type: 'textarea', req: true, wide: true }]}
        extra={(v) => { if (!v.employeeId || !v.typeId) return null; const b = leaveBalance(d, v.employeeId, v.typeId, v.from); const n = v.from && v.to && v.to >= v.from ? leaveDays(d, v.employeeId, v.typeId, v.from, v.to, v.half) : 0; return <p className="evs-note" style={{ marginTop: 8 }}>Balance: <b>{b.entitled === Infinity ? 'unlimited (unpaid)' : `${b.available} day(s)`}</b> available of {b.entitled === Infinity ? '-' : b.entitled} · this request counts <b>{n}</b> working day(s) (holidays and weekly offs are not counted).</p>; }}
        onSubmit={(v) => { act(() => applyLeave(v as any, user), (l) => `Leave ${l.no} applied for ${l.days} day(s). It now waits for approval.`) && setForm(false); }} />}
      {can_ && <ActionDialog title={`Cancel ${can_.no}`} testid="hr-lv-can" confirm="Cancel leave" perm="leave.apply" fields={[{ key: 'r', label: 'Reason', req: true, type: 'textarea' }]} onClose={() => setCan(null)} onSubmit={(v) => { act(() => cancelLeave(can_.id, user, v.r), 'Leave cancelled.') && setCan(null); }} />}
      {log && <LogDialog title={log.no} log={log.log} onClose={() => setLog(null)} />}
    </HrPage>
  );
}
export function LeaveApprovalPage() {
  const d = useHr(); const mounted = useMounted(); const user = useHrUser(); const { msg, act } = useAct(); const [dlg, setDlg] = useState<Rec | null>(null);
  if (!mounted) return <Loading />;
  const rows = d.leaves.filter((l) => l.status === 'Pending Approval').sort((a, b) => a.from.localeCompare(b.from));
  return (
    <HrPage title="Leave Approval" section="3. Shift & Attendance" step={11} testid="hr-lva" info={<Stat label="Waiting" value={rows.length} color="#d98a3a" />}>
      <Note msg={msg} testid="hr-lva" />
      <Table testid="hr-lva-table" head={['Leave', 'Employee', 'Type / balance', 'Period', 'Days', 'Reason', 'Decision']} empty={!rows.length && 'No leave is waiting for a decision.'}>
        {rows.map((l) => { const b = leaveBalance(d, l.employeeId, l.typeId, l.from); const e = byId(d.employees, l.employeeId); return (
          <tr key={l.id}><td><b>{l.no}</b>{sub(`Applied by ${l.appliedBy}`)}</td><td>{empLabel(d, l.employeeId)}{sub(nameOf(d.departments, e?.departmentId))}</td><td>{nameOf(d.leaveTypes, l.typeId)}{sub(b.entitled === Infinity ? 'Unpaid' : `Used ${b.used}, pending ${b.pending}, entitled ${b.entitled}`)}</td><td>{fmtDate(l.from)}{l.to !== l.from && ` - ${fmtDate(l.to)}`}</td><td>{l.days}</td><td>{l.reason}</td>
            <td style={{ whiteSpace: 'nowrap' }}><PBtn small perm="leave.approve" color="#1d7a43" onClick={() => act(() => decideLeave(l.id, 'Approve', user, ''), `${l.no} approved.`)} testid={`hr-lva-ok-${l.no}`}><span>Approve</span></PBtn> <PBtn small perm="leave.approve" color="#c62828" onClick={() => setDlg(l)}><span>Reject</span></PBtn></td></tr>); })}
      </Table>
      {dlg && <ActionDialog title={`Reject ${dlg.no}`} testid="hr-lva-rej" confirm="Reject leave" color="#c62828" perm="leave.approve" fields={[{ key: 'r', label: 'Reason', req: true, type: 'textarea' }]} onClose={() => setDlg(null)} onSubmit={(v) => { act(() => decideLeave(dlg.id, 'Reject', user, v.r), 'Leave rejected.') && setDlg(null); }} />}
    </HrPage>
  );
}
export function LeaveBalancePage() {
  const d = useHr(); const mounted = useMounted(); const [q, setQ] = useState(''); const [dept, setDept] = useState('');
  if (!mounted) return <Loading />;
  const types = activeOf(d.leaveTypes).filter((t) => t.paid !== false); const emps = live(d).filter((e: Rec) => (!dept || e.departmentId === dept) && match(q, e.code, fullName(e)));
  return (
    <HrPage title="Leave Balances" section="3. Shift & Attendance" step={11} testid="hr-lvb">
      <Bar q={q} setQ={setQ} placeholder="Search employee" testid="hr-lvb"><select value={dept} onChange={(e) => setDept(e.target.value)}><option value="">All departments</option>{d.departments.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Bar>
      <Table testid="hr-lvb-table" head={['Employee', ...types.map((t) => `${t.code} (available / ${t.annual})`)]} empty={!emps.length && 'No employees.'}>
        {emps.map((e: Rec) => <tr key={e.id}><td><b>{e.code}</b> {fullName(e)}</td>{types.map((t) => { const b = leaveBalance(d, e.id, t.id); return <td key={t.id} style={{ color: !b.eligible ? '#9aa7b6' : undefined }}>{b.eligible ? <><b>{b.available}</b>{b.pending ? <span className="evs-sub"> (+{b.pending} pending)</span> : null}</> : 'n/a'}</td>; })}</tr>)}
      </Table>
      <p className="evs-sub" style={{ padding: '0 14px 10px' }}>Balances are for the financial year of today. Unpaid leave (LWP) has no limit and reduces paid days in payroll.</p>
    </HrPage>
  );
}