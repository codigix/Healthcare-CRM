"use client";

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useMounted } from '@/features/admin/ui';
import { can } from '@/data/hr/roles';
import { type Rec, addMonths, addDays, byId, empLabel, fullName, monthOf, nameOf, today, useHr } from '@/data/hr/store';
import { defaultRow, unassignedCount, ATT_STATUS, DAYS, applyLeave, activeInMonth, cancelLeave, attOn, dayInfo, decideLeave, dow, fillUnmarked, isActive, leaveBalance, leaveDays, lockAttendance, lockOf, markAttendance, monthDays, monthSummary, rosterOn, workedMinutes, shiftMinutes, fmtHM, unlockAttendance, OFF, mondayOf, planOf, rosterStaff, startRoster, startAllRosters, saveRosterDraft, submitRoster, reviewRoster, publishRoster, reopenRoster, validateLeave } from '@/data/hr/time';
import { activeOf } from '@/data/hr/masters';
import { fmtMonth } from '@/data/hr/payroll';
import { ActionDialog, Bar, Btn, FormDialog, HrPage, LogBtn, LogDialog, Note, PBtn, Stat, StatusPill, Table, downloadCsv, fmtDate, match, opts, printDoc, useAct, useHrUser } from './ui';

const Loading = () => <div className="evs"><p className="evs-hint">Loading...</p></div>;
const sub = (t: any) => <div className="evs-sub">{t}</div>;
const live = (d: any) => d.employees.filter((e: Rec) => ['Active', 'On Notice'].includes(e.status));

// ================================================================ 4. Shift roster (week -> department -> assign -> weekly off -> review -> publish)
export function RosterPage() {
  const d = useHr(); const mounted = useMounted(); const user = useHrUser(); const { msg, act } = useAct();
  const [week, setWeek] = useState(() => mondayOf(today())); const [dept, setDept] = useState('ALL'); const [edits, setEdits] = useState<Record<string, string[]>>({}); const [dlg, setDlg] = useState<'back' | null>(null); const [quick, setQuick] = useState<Rec | null>(null); const [log, setLog] = useState(false);
  if (!mounted) return <Loading />;
  const all = dept === 'ALL';
  const deptId = all ? '' : dept || d.departments.filter((x) => x.status !== 'Inactive').find((x) => rosterStaff(d, week, x.id).length)?.id || '';
  const plan = deptId ? planOf(d, week, deptId) : undefined; const prev = deptId ? planOf(d, addDays(week, -7), deptId) : undefined;
  const staff = deptId ? rosterStaff(d, week, deptId) : []; const days = Array.from({ length: 7 }, (_, i) => addDays(week, i)); const shifts = activeOf(d.shifts);
  const open = !!plan && plan.status === 'Draft'; const rowOf = (id: string): string[] => edits[id] ?? plan?.cells[id] ?? Array(7).fill('');
  const setCell = (id: string, i: number, v: string) => setEdits((e) => { const r = [...rowOf(id)]; r[i] = v; return { ...e, [id]: r }; });
  const shiftCode = (c: string) => (c === OFF ? 'Off' : c ? byId(d.shifts, c)?.code || '?' : 'Unassigned');
  const view = (id: string) => plan ? (open ? rowOf(id) : plan.cells[id] || Array(7).fill('')) : Array(7).fill('');
  const rows = staff.map((e) => ({ e, r: view(e.id) }));
  const missing = rows.reduce((a, x) => a + x.r.filter((c) => !c).length, 0);
  const save = () => act(() => saveRosterDraft(plan!.id, edits, user), 'Draft saved.') && setEdits({});
  const stepsOk = (s: number) => (s === 1 || s === 2) ? true : !!plan;
  return (
    <HrPage title="Shift Roster" section="3. Shift & Attendance" step={4} testid="hr-ros" info={plan ? <Stat label={plan.no} value={plan.status} color={plan.status === 'Published' ? '#1d7a43' : '#d98a3a'} /> : <Stat label="Roster" value="Not started" color="#6b7480" />}>
      <Note msg={msg} testid="hr-ros" />
      <p className="evs-sub" style={{ padding: '8px 14px 0' }} data-testid="hr-ros-steps">
        {['Select week', 'Select department', 'Assign shifts', 'Assign weekly off', 'Review', 'Publish'].map((s, i) => <span key={s} style={{ marginRight: 10, fontWeight: stepsOk(i + 1) ? 700 : 400, color: stepsOk(i + 1) ? '#0d3b6e' : '#9aa7b6' }}>{i + 1}. {s}{i < 5 ? ' →' : ''}</span>)}
      </p>
      <div className="evs-bar" style={{ gap: 8, flexWrap: 'wrap' }}><span className="flex items-center gap-2">
        <label className="evs-sub">Week starting (Monday) <input type="date" value={week} onChange={(e) => { if (e.target.value) { setWeek(mondayOf(e.target.value)); setEdits({}); } }} data-testid="hr-ros-week" /></label>
        <Btn small color="#3d4a5c" onClick={() => { setWeek(addDays(week, -7)); setEdits({}); }}><span>◀ Previous</span></Btn><Btn small color="#3d4a5c" onClick={() => { setWeek(addDays(week, 7)); setEdits({}); }}><span>Next ▶</span></Btn>
        <select value={deptId} onChange={(e) => { setDept(e.target.value); setEdits({}); }} data-testid="hr-ros-dept"><option value="">Select department</option><option value="ALL">All departments</option>{d.departments.filter((x) => x.status !== 'Inactive').map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
        <span className="evs-sub">{fmtDate(days[0])} to {fmtDate(days[6])}</span></span>
        <span className="flex items-center gap-2">
          {all && <><PBtn perm="roster.manage" onClick={() => act(() => startAllRosters(week, 'default', user), (n) => `Rosters started for ${n} department(s) with each employee's fixed shift. Open a department to change anyone.`)} testid="hr-ros-all-default"><span>Start all with fixed shifts</span></PBtn><PBtn perm="roster.manage" color="#3d4a5c" onClick={() => act(() => startAllRosters(week, false, user), (n) => `Blank rosters started for ${n} department(s).`)}><span>Start all blank</span></PBtn><PBtn perm="roster.manage" color="#5b4fc7" onClick={() => act(() => startAllRosters(week, true, user), (n) => `Last week copied for ${n} department(s).`)}><span>Copy last week (all)</span></PBtn></>}
          {!plan && deptId && <><PBtn perm="roster.manage" disabled={!staff.length} onClick={() => act(() => startRoster(week, deptId, 'default', user), 'Roster started with each employee fixed shift. Change anyone with + Add shift.')} testid="hr-ros-default"><span>Start with fixed shifts</span></PBtn>
            <PBtn perm="roster.manage" color="#3d4a5c" disabled={!staff.length} onClick={() => act(() => startRoster(week, deptId, false, user), 'Roster started. Assign a shift or weekly off for each employee.')} testid="hr-ros-start"><span>Start blank</span></PBtn>
            <PBtn perm="roster.manage" color="#5b4fc7" disabled={!prev} title={prev ? undefined : 'There is no roster for the previous week'} onClick={() => act(() => startRoster(week, deptId, true, user), `Copied from ${prev?.no}. Check it, then save.`)} testid="hr-ros-copy"><span>Copy last week</span></PBtn></>}
          {open && <><PBtn perm="roster.manage" color="#3d4a5c" onClick={save} testid="hr-ros-save"><span>Save as draft</span></PBtn>
            <PBtn perm="roster.manage" onClick={() => { const go = () => act(() => submitRoster(plan.id, user), 'Sent to the department head for review.'); if (Object.keys(edits).length) { if (act(() => saveRosterDraft(plan.id, edits, user), 'Draft saved.')) { setEdits({}); go(); } } else go(); }} testid="hr-ros-submit"><span>Send for approval</span></PBtn></>}
          {plan && ['Pending Approval', 'Approved'].includes(plan.status) && <PBtn perm="roster.manage" color="#3d4a5c" onClick={() => act(() => reopenRoster(plan.id, user), 'Roster is a draft again. Make the changes and send it for approval.')} testid="hr-ros-edit"><span>Edit roster</span></PBtn>}
          {plan?.status === 'Pending Approval' && <><PBtn perm="roster.approve" color="#1d7a43" onClick={() => act(() => reviewRoster(plan.id, 'Approve', user, ''), 'Roster approved. HR can now publish it.')} testid="hr-ros-approve"><span>Approve</span></PBtn><PBtn perm="roster.approve" color="#c62828" onClick={() => setDlg('back')}><span>Send back</span></PBtn></>}
          {plan?.status === 'Approved' && <PBtn perm="roster.manage" color="#1d7a43" onClick={() => act(() => publishRoster(plan.id, user), 'Roster published. Employees can now see their duty timings and attendance follows it.')} testid="hr-ros-publish"><span>Publish roster</span></PBtn>}
          {plan?.status === 'Published' && <PBtn perm="roster.manage" color="#c62828" onClick={() => act(() => reopenRoster(plan.id, user), 'Roster reopened as a draft. Publish it again after the changes.')} testid="hr-ros-reopen"><span>Edit roster</span></PBtn>}
          {plan && <LogBtn onClick={() => setLog(true)} />}
        </span></div>
      {!deptId && !all && <p className="evs-note" style={{ margin: '8px 14px' }}>Select a department to see its employees.</p>}
      {all && <AllDepartments d={d} week={week} days={days} user={user} act={act} onOpen={(id: string) => { setDept(id); setEdits({}); }} />}
      {deptId && !plan && <p className="evs-note" style={{ margin: '8px 14px' }} data-testid="hr-ros-first">No roster for this week yet, so every employee shows <b>Unassigned</b>. Click <b>Start with fixed shifts</b> to fill every employee with their own fixed shift, or <b>Start blank</b>{prev ? ', or copy last week\'s roster' : ''}.</p>}
      {plan && plan.status === 'Pending Approval' && <p className="evs-note" style={{ margin: '8px 14px' }}>Waiting for the department head to review. Prepared by {plan.createdBy}.</p>}
      {plan && plan.status === 'Approved' && <p className="evs-note" style={{ margin: '8px 14px' }}>Approved by {plan.reviewedBy}. HR publishes it next.</p>}
      {deptId && <Table testid="hr-ros-table" head={['Employee', ...days.map((x) => `${DAYS[dow(x)]} ${x.slice(8)}`), ...(open ? ['Add shift'] : [])]} empty={!staff.length && 'No active employees in this department for this week.'}>
        {rows.map(({ e, r }) => <tr key={e.id}><td><b>{e.code}</b> {fullName(e)}{sub(`Fixed shift: ${byId(d.shifts, e.shiftId)?.code || '-'}`)}</td>
          {days.map((x, i) => { const hol = d.holidays.find((h) => h.date === x && h.status !== 'Inactive'); const c = r[i];
            return <td key={x} style={{ textAlign: 'center', fontSize: 12, padding: 2, background: hol ? '#e3f5e6' : c === OFF ? '#f1f3f6' : !c ? '#fff8ec' : undefined }} title={hol?.name}>
              {open ? <select value={c} onChange={(ev) => setCell(e.id, i, ev.target.value)} style={{ fontSize: 12, width: 88 }} disabled={!can(user.role, 'roster.manage')} data-testid={`hr-ros-${e.code}-${i}`}><option value="">Unassigned</option>{shifts.map((s) => <option key={s.id} value={s.id}>{s.code}</option>)}<option value={OFF}>Off</option></select> : <span style={{ color: c ? undefined : '#b26a00' }}>{shiftCode(c)}</span>}{hol && <div style={{ fontSize: 10, color: '#1d7a43', fontWeight: 600 }}>{hol.name}</div>}</td>; })}

          {open && <td style={{ textAlign: 'center' }}><PBtn small perm="roster.manage" onClick={() => setQuick(e)} testid={`hr-ros-${e.code}-add`}><span>{r.some((c) => c && c !== OFF) ? 'Edit shift' : '+ Add shift'}</span></PBtn></td>}</tr>)}
        {!!rows.length && <tr style={{ background: '#f5f8fc' }}><td><b>On duty</b>{sub('employees with a shift')}</td>{days.map((x, i) => <td key={x} style={{ textAlign: 'center', fontSize: 12 }} data-testid={`hr-ros-cover-${i}`}><b>{rows.filter((y) => y.r[i] && y.r[i] !== OFF).length}</b> / {rows.length}</td>)}{open && <td />}</tr>}
      </Table>}
      {quick && plan && <FormDialog title={`Shift · ${quick.code} ${fullName(quick)}`} testid="hr-ros-quick" perm="roster.manage" confirm="Apply to the week" width={560} cols={1} onClose={() => setQuick(null)}
        initial={(() => { const cur = rowOf(quick.id); const sh = cur.find((c) => c && c !== OFF) || (byId(d.shifts, quick.shiftId)?.status !== 'Inactive' ? quick.shiftId || '' : ''); const off = cur.map((c, i) => (c === OFF ? String(i) : '')).filter(Boolean); return { shiftId: sh, weekOff: off.length ? off : ['6'] }; })()}
        intro={<span className="evs-sub">Week of {fmtDate(days[0])} to {fmtDate(days[6])}. The chosen shift is filled on every working day and the weekly off day(s) are set to Off. You can still change single days in the grid.</span>}
        fields={[{ key: 'shiftId', label: 'Shift', type: 'select', req: true, options: opts(shifts, (s) => `${s.name} (${s.start}-${s.end})`) }, { key: 'weekOff', label: 'Weekly off day', type: 'multi', req: true, hint: 'Choose one day (two at most)', options: days.map((x, i) => ({ v: String(i), l: `${DAYS[dow(x)]} ${x.slice(8)}` })) }]}
        validate={(v) => { const e: Record<string, string> = {}; if (!v.shiftId) e.shiftId = 'Choose the shift'; if (!(v.weekOff || []).length) e.weekOff = 'Choose the weekly off day'; else if (v.weekOff.length > 2) e.weekOff = 'At most two weekly off days'; return e; }}
        onSubmit={(v) => { const off = (v.weekOff || []).map(Number); setEdits((ed) => ({ ...ed, [quick.id]: days.map((_, i) => (off.includes(i) ? OFF : v.shiftId)) })); setQuick(null); }} />}
      {deptId && !!staff.length && <p className="evs-sub" style={{ padding: '4px 14px 10px' }}>{plan ? `${missing} day(s) still unassigned. ` : ''}Shifts: {shifts.map((s) => `${s.code} = ${s.name} (${s.start}-${s.end})`).join(' · ')}. Attendance follows the published roster; for a week without a published roster it follows the employee's default shift.</p>}
      {dlg === 'back' && plan && <ActionDialog title={`Send back ${plan.no}`} testid="hr-ros-back" confirm="Send back" color="#c62828" perm="roster.approve" fields={[{ key: 'r', label: 'Reason', req: true, type: 'textarea' }]} onClose={() => setDlg(null)} onSubmit={(v) => { act(() => reviewRoster(plan.id, 'Send back', user, v.r), 'Sent back to HR as a draft.') && setDlg(null); }} />}
      {log && plan && <LogDialog title={plan.no} log={plan.log} onClose={() => setLog(false)} />}
    </HrPage>
  );
}
// ================================================================ 10. Attendance
export function AttendancePage() {
  const d = useHr(); const mounted = useMounted(); const user = useHrUser(); const { msg, act } = useAct();
  const [tab, setTab] = useState<'day' | 'month' | 'cal'>('day'); const [date, setDate] = useState(today()); const [ym, setYm] = useState(monthOf(today())); const [dept, setDept] = useState(''); const [q, setQ] = useState(''); const [edits, setEdits] = useState<Record<string, { status?: string; inTime?: string; outTime?: string }>>({}); const [unl, setUnl] = useState(false);
  const setRow = (id: string, p: { status?: string; inTime?: string; outTime?: string }) => setEdits((x) => ({ ...x, [id]: { ...x[id], ...p } }));
  if (!mounted) return <Loading />;
  const locked = lockOf(d, tab === 'day' ? monthOf(date) : ym);
  const emps = (tab === 'day' ? d.employees.filter((e) => e.doj <= date && (!e.lastWorkingDay || e.lastWorkingDay >= date) && isActive(e)) : activeInMonth(d, ym)).filter((e) => (!dept || e.departmentId === dept) && match(q, e.code, fullName(e), nameOf(d.departments, e.departmentId))).sort((a, b) => a.code.localeCompare(b.code));
  const shiftTimes = (id: string) => { const e = d.employees.find((x) => x.id === id); const sh = e ? byId(d.shifts, rosterOn(d, e.id, date).shiftId) : null; return { inTime: sh?.start || '', outTime: sh?.end || '' }; };
  const pick = (id: string, s: string) => setEdits((x) => { const cur = x[id] || {}; if (!s) return { ...x, [id]: { status: '', inTime: '', outTime: '' } }; if (s === 'Absent') return { ...x, [id]: { status: s, inTime: '', outTime: '' } }; const m = attOn(d, id, date); const hasT = (cur.inTime ?? m?.inTime) || (cur.outTime ?? m?.outTime); return { ...x, [id]: { ...cur, status: s, ...(hasT || s === 'Half Day' ? {} : shiftTimes(id)) } }; });  const rows = tab === 'day' ? emps.map((e) => { const i = dayInfo(d, e, date); const r = rosterOn(d, e.id, date); const sh = byId(d.shifts, r.shiftId); const ed = edits[e.id] || {}; const status = ed.status ?? (i.mark ? i.mark.status : ''); const inT = ed.inTime ?? i.mark?.inTime ?? ''; const outT = ed.outTime ?? i.mark?.outTime ?? ''; return { e, i, r, sh, status, inT, outT, mins: ['Present', 'Late', 'Half Day', 'On Duty'].includes(status) ? workedMinutes(inT, outT) : 0, open: !['Leave', 'LWP', 'Not employed'].includes(i.status) }; }) : [];
  const cnt = (s: string) => rows.filter((r) => r.status === s).length;
  const markAllPresent = () => setEdits((x) => ({ ...x, ...Object.fromEntries(rows.filter((r) => r.open && !r.status).map((r) => [r.e.id, { status: 'Present', ...shiftTimes(r.e.id) }])) }));  const CAL_LEGEND: [string, string, string, string][] = [['P', 'Present', '#d9f2e0', '#1d7a43'], ['LT', 'Late', '#fdecc8', '#a86400'], ['H', 'Half day', '#fdecc8', '#a86400'], ['A', 'Absent', '#fadbd8', '#c62828'], ['L', 'Leave', '#d6e8fb', '#0d59a0'], ['LW', 'Leave without pay', '#fadbd8', '#a1332d'], ['OD', 'On duty', '#d6e8fb', '#0d59a0'], ['HO', 'Holiday', '#e3f5e6', '#1d7a43'], ['WO', 'Weekly off', '#eceff3', '#6b7480'], ['·', 'Not marked', '#fff1d6', '#b26a00']];
  const calCell = (x: any) => { const n = x.note; switch (x.status) { case 'Present': return n === 'Late' ? { k: 'LT', bg: '#fdecc8', fg: '#a86400' } : n === 'On duty' ? { k: 'OD', bg: '#d6e8fb', fg: '#0d59a0' } : { k: 'P', bg: '#d9f2e0', fg: '#1d7a43' }; case 'Half Day': return { k: 'H', bg: '#fdecc8', fg: '#a86400' }; case 'Absent': return { k: 'A', bg: '#fadbd8', fg: '#c62828' }; case 'Leave': return { k: 'L', bg: '#d6e8fb', fg: '#0d59a0' }; case 'LWP': return { k: 'LW', bg: '#fadbd8', fg: '#a1332d' }; case 'Holiday': return { k: 'HO', bg: '#e3f5e6', fg: '#1d7a43' }; case 'Weekly Off': return { k: 'WO', bg: '#eceff3', fg: '#6b7480' }; case 'Not employed': return { k: '-', bg: '#fff', fg: '#c5ccd6' }; default: return x.date > today() ? { k: '', bg: '#fff', fg: '#c5ccd6' } : { k: '·', bg: '#fff1d6', fg: '#b26a00' }; } };
  const calRows = tab === 'cal' ? emps.map((e) => ({ e, s: monthSummary(d, e, ym), hrs: d.attendance.filter((a) => a.employeeId === e.id && monthOf(a.date) === ym && ['Present', 'Late', 'Half Day', 'On Duty'].includes(a.status)).reduce((t, a) => t + workedMinutes(a.inTime, a.outTime), 0) })) : [];  const sheet = tab === 'month' ? emps.map((e) => ({ e, s: monthSummary(d, e, ym) })) : [];
  const totalUnmarked = sheet.reduce((a, x) => a + x.s.unmarked, 0);
  const saveDay = () => act(() => markAttendance(date, Object.entries(edits).map(([employeeId, v]) => { const m = attOn(d, employeeId, date); return { employeeId, status: v.status ?? m?.status ?? '', inTime: v.inTime ?? m?.inTime ?? '', outTime: v.outTime ?? m?.outTime ?? '' }; }), user), (n) => `Attendance saved for ${n} employee(s).`) && setEdits({});
  const years = Array.from(new Set([...d.locks.map((l) => l.month), monthOf(today()), monthOf(addDays(today(), -31))])).sort().reverse();
  return (
    <HrPage title="Attendance" section="3. Shift & Attendance" step={5} testid="hr-att" tabs={[['day', 'Daily attendance'], ['cal', 'Calendar view'], ['month', 'Monthly sheet and lock']]} tab={tab} onTab={(k) => setTab(k as any)} info={locked ? <Stat label={`${tab === 'day' ? monthOf(date) : ym}`} value="Locked" color="#1d7a43" /> : <Stat label="Month" value="Open" color="#d98a3a" />}>
      <Note msg={msg} testid="hr-att" />
      {tab === 'day' ? (<>
        <div className="evs-bar" style={{ gap: 8, flexWrap: 'wrap' }}>
          <span className="flex items-center gap-2">
            <Btn small color="#3d4a5c" onClick={() => { setDate(addDays(date, -1)); setEdits({}); }}><span>◀</span></Btn>
            <label className="evs-sub">Date <input type="date" value={date} max={today()} onChange={(e) => { if (e.target.value) { setDate(e.target.value); setEdits({}); } }} data-testid="hr-att-date" /></label>
            <Btn small color="#3d4a5c" disabled={date >= today()} onClick={() => { setDate(addDays(date, 1)); setEdits({}); }}><span>▶</span></Btn>
            <Btn small color="#3d4a5c" disabled={date === today()} onClick={() => { setDate(today()); setEdits({}); }}><span>Today</span></Btn>
            <span style={{ fontWeight: 700, fontSize: 13 }}>{DAYS[dow(date)]}, {fmtDate(date)}</span>
            <select value={dept} onChange={(e) => setDept(e.target.value)} data-testid="hr-att-dept"><option value="">All departments</option>{d.departments.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
            <input type="search" autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, code or department" style={{ minWidth: 220 }} data-testid="hr-att-day-q" />
          </span>
          <span className="flex items-center gap-2">
            <Btn small color="#1d7a43" disabled={!!locked || !rows.some((r) => r.open)} onClick={markAllPresent} testid="hr-att-allp"><span>Mark all unmarked Present</span></Btn>
            {Object.keys(edits).length > 0 && <Btn small color="#6b7480" onClick={() => setEdits({})}><span>Discard</span></Btn>}
            <PBtn perm="attendance.mark" onClick={saveDay} disabled={!Object.keys(edits).length || !!locked} testid="hr-att-save"><span>Save ({Object.keys(edits).length})</span></PBtn>
          </span>
        </div>
        <div className="flex flex-wrap gap-2" style={{ padding: '4px 14px 8px' }} data-testid="hr-att-kpi">
          {([['Employees', rows.length, '#0d3b6e'], ['Present', cnt('Present') + cnt('Late') + cnt('On Duty'), '#1d7a43'], ['Half day', cnt('Half Day'), '#d98a3a'], ['Absent', cnt('Absent'), '#c62828'], ['Leave / holiday / off', rows.filter((r) => ['Leave', 'LWP', 'Holiday', 'Weekly Off'].includes(r.i.status) && !r.status).length, '#6b7480'], ['Not marked', rows.filter((r) => r.open && !r.status).length, '#d98a3a'], ['Total hours worked', fmtHM(rows.reduce((a, r) => a + r.mins, 0)), '#1e9bea']] as [string, any, string][]).map(([l, n, c]) => <span key={l} className="inv-kpi" style={{ borderLeft: `4px solid ${c}`, minWidth: 110 }}><b>{n}</b><span>{l}</span></span>)}
        </div>
        {locked && <p className="evs-note" style={{ margin: '0 10px 8px' }}>Attendance for {monthOf(date)} is locked, so it cannot be changed.</p>}
        <Table testid="hr-att-table" head={['Employee', 'Shift', 'Day status', 'Mark attendance', 'In time', 'Out time', 'Worked', 'Against shift']} empty={!rows.length && 'No employees found for this date or search.'}>
          {rows.map(({ e, i, r, sh, status, inT, outT, mins, open }) => { const need = shiftMinutes(sh); const diff = mins - need; const dis = !!locked || !open; return (
            <tr key={e.id} style={{ background: open && !status ? '#fff8ec' : undefined }}>
              <td><b>{e.code}</b> {fullName(e)}{sub(nameOf(d.departments, e.departmentId))}</td>
              <td>{sh ? <><b>{sh.code}</b> {sh.name}{sub(`${sh.start} - ${sh.end}${sh.end <= sh.start ? ' (next day)' : ''} · ${fmtHM(need)}`)}</> : '-'}</td>
              <td><StatusPill status={i.status} />{i.note && sub(i.note)}</td>
              <td style={{ whiteSpace: 'nowrap' }}>
                {open ? <span className="inline-flex gap-1">{([['Present', '#1d7a43'], ['Late', '#d98a3a'], ['Half Day', '#d98a3a'], ['Absent', '#c62828'], ['On Duty', '#1e9bea']] as [string, string][]).map(([s, c]) => <button key={s} type="button" disabled={!!locked} onClick={() => pick(e.id, status === s ? '' : s)} data-testid={`hr-att-${e.code}-${s.replace(' ', '')}`} style={{ fontSize: 11, padding: '3px 7px', borderRadius: 3, border: `1px solid ${c}`, background: status === s ? c : '#fff', color: status === s ? '#fff' : c, fontWeight: 600, cursor: locked ? 'not-allowed' : 'pointer' }}>{s === 'Half Day' ? 'Half day' : s}</button>)}</span>
                  : <span className="evs-sub">{i.status === 'Leave' || i.status === 'LWP' ? 'On approved leave' : 'Not employed'}</span>}
              </td>
              <td><input type="time" value={inT} disabled={dis || !['Present', 'Late', 'Half Day', 'On Duty'].includes(status)} onChange={(ev) => setRow(e.id, { inTime: ev.target.value })} data-testid={`hr-att-in-${e.code}`} /></td>
              <td><input type="time" value={outT} disabled={dis || !['Present', 'Late', 'Half Day', 'On Duty'].includes(status)} onChange={(ev) => setRow(e.id, { outTime: ev.target.value })} data-testid={`hr-att-out-${e.code}`} /></td>
              <td data-testid={`hr-att-hrs-${e.code}`}>{mins ? <b>{fmtHM(mins)}</b> : <span className="evs-sub">{inT && !outT ? 'Out time missing' : '-'}</span>}</td>
              <td style={{ fontSize: 12 }}>{mins && need ? (diff >= 0 ? <span style={{ color: '#1d7a43' }}>{diff ? `+${fmtHM(diff)} extra` : 'On time'}</span> : <span style={{ color: '#c62828' }}>{fmtHM(diff)} short</span>) : '-'}</td>
            </tr>); })}
        </Table></>) : tab === 'cal' ? (<>
        <div className="evs-bar" style={{ gap: 8, flexWrap: 'wrap' }}><span className="flex items-center gap-2">
          <Btn small color="#3d4a5c" onClick={() => setYm(addMonths(ym, -1))}><span>◀</span></Btn>
          <label className="evs-sub">Month <select value={ym} onChange={(e) => setYm(e.target.value)} data-testid="hr-cal-month">{Array.from(new Set([...years, ym])).sort().reverse().map((m) => <option key={m} value={m}>{fmtMonth(m)}</option>)}</select></label>
          <Btn small color="#3d4a5c" disabled={ym >= monthOf(today())} onClick={() => setYm(addMonths(ym, 1))}><span>▶</span></Btn>
          <select value={dept} onChange={(e) => setDept(e.target.value)} data-testid="hr-cal-dept"><option value="">All departments</option>{d.departments.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
          <input type="search" autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, code or department" style={{ minWidth: 220 }} /></span>
          <span className="evs-sub">Click a day to open it in Daily attendance.</span></div>
        <div className="flex flex-wrap gap-2" style={{ padding: '2px 14px 8px', fontSize: 11 }} data-testid="hr-cal-legend">
          {CAL_LEGEND.map(([k, l, bg, fg]) => <span key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><span style={{ background: bg, color: fg, width: 26, textAlign: 'center', borderRadius: 3, fontWeight: 700, padding: '1px 0' }}>{k}</span>{l}</span>)}
        </div>
        <div style={{ overflowX: 'auto', padding: '0 14px 14px' }}>
          <table className="evs-table" data-testid="hr-cal-table" style={{ fontSize: 11, minWidth: 1100 }}>
            <thead><tr><th style={{ position: 'sticky', left: 0, background: '#c9dcee', minWidth: 190 }}>Employee</th>{monthDays(ym).map((x) => <th key={x} style={{ textAlign: 'center', padding: '2px 0', minWidth: 28, background: dow(x) === 0 ? '#d7dde5' : undefined }}>{x.slice(8)}<div style={{ fontWeight: 400, fontSize: 9 }}>{DAYS[dow(x)].slice(0, 2)}</div></th>)}<th>P</th><th>A</th><th>Leave</th><th>Paid</th><th>Hours</th></tr></thead>
            <tbody>
              {calRows.map(({ e, s, hrs }) => <tr key={e.id}>
                <td style={{ position: 'sticky', left: 0, background: '#fff' }}><b>{e.code}</b> {fullName(e)}<div className="evs-sub" style={{ fontSize: 10 }}>{nameOf(d.departments, e.departmentId)}</div></td>
                {s.days.map((x: any) => { const c = calCell(x); const click = c.k !== '-' && x.date <= today(); return <td key={x.date} title={`${fmtDate(x.date)}: ${x.status}${x.note ? ` (${x.note})` : ''}${x.mark?.inTime ? ` ${x.mark.inTime}-${x.mark.outTime || '?'}` : ''}`} onClick={() => { if (click) { setDate(x.date); setEdits({}); setTab('day'); } }} style={{ textAlign: 'center', padding: '4px 0', background: c.bg, color: c.fg, fontWeight: 700, cursor: click ? 'pointer' : 'default' }}>{c.k}</td>; })}
                <td style={{ textAlign: 'center' }}>{s.present}</td><td style={{ textAlign: 'center' }}>{s.absent}</td><td style={{ textAlign: 'center' }}>{s.leave + s.lwp}</td><td style={{ textAlign: 'center' }}><b>{s.paidDays}</b></td><td style={{ whiteSpace: 'nowrap' }}>{hrs ? fmtHM(hrs) : '-'}</td></tr>)}
              {!calRows.length && <tr><td colSpan={monthDays(ym).length + 6} className="evs-none">No employees.</td></tr>}
            </tbody>
          </table>
        </div></>) : (<>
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
    <HrPage title="Leave Application" section="3. Shift & Attendance" step={6} testid="hr-lv" info={<Stat label="Pending approval" value={d.leaves.filter((l) => l.status === 'Pending Approval').length} color="#d98a3a" />}>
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
        fields={[{ key: 'employeeId', label: 'Employee', type: 'search', req: true, wide: true, placeholder: 'Search employee by name or code', options: opts(live(d), (e) => `${empLabel(d, e.id)} · ${nameOf(d.departments, e.departmentId)}`) }, { key: 'typeId', label: 'Leave type', type: 'select', req: true, options: opts(activeOf(d.leaveTypes), (t) => t.name) },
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
    <HrPage title="Leave Approval" section="3. Shift & Attendance" step={6} testid="hr-lva" info={<Stat label="Waiting" value={rows.length} color="#d98a3a" />}>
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
  const d = useHr(); const mounted = useMounted(); const [q, setQ] = useState(''); const [dept, setDept] = useState('ALL');
  if (!mounted) return <Loading />;
  const types = activeOf(d.leaveTypes).filter((t) => t.paid !== false); const emps = live(d).filter((e: Rec) => (!dept || e.departmentId === dept) && match(q, e.code, fullName(e)));
  return (
    <HrPage title="Leave Balances" section="3. Shift & Attendance" step={6} testid="hr-lvb">
      <Bar q={q} setQ={setQ} placeholder="Search employee" testid="hr-lvb"><select value={dept} onChange={(e) => setDept(e.target.value)}><option value="">All departments</option>{d.departments.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Bar>
      <Table testid="hr-lvb-table" head={['Employee', ...types.map((t) => `${t.code} (available / ${t.annual})`)]} empty={!emps.length && 'No employees.'}>
        {emps.map((e: Rec) => <tr key={e.id}><td><b>{e.code}</b> {fullName(e)}</td>{types.map((t) => { const b = leaveBalance(d, e.id, t.id); return <td key={t.id} style={{ color: !b.eligible ? '#9aa7b6' : undefined }}>{b.eligible ? <><b>{b.available}</b>{b.pending ? <span className="evs-sub"> (+{b.pending} pending)</span> : null}</> : 'n/a'}</td>; })}</tr>)}
      </Table>
      <p className="evs-sub" style={{ padding: '0 14px 10px' }}>Balances are for the financial year of today. Unpaid leave (LWP) has no limit and reduces paid days in payroll.</p>
    </HrPage>
  );
}

/** "All departments" view of the roster: one line per department with its status, and every employee's week in one table (read-only; open a department to edit). */
function AllDepartments({ d, week, days, user, act, onOpen }: { d: any; week: string; days: string[]; user: any; act: any; onOpen: (id: string) => void }) {
  const deps = d.departments.filter((x: Rec) => x.status !== 'Inactive').map((x: Rec) => ({ x, staff: rosterStaff(d, week, x.id), plan: planOf(d, week, x.id) })).filter((r: any) => r.staff.length);
  const code = (c: string) => (c === OFF ? 'Off' : c ? byId(d.shifts, c)?.code || '?' : 'Unassigned');
  return (
    <>
      <Table testid="hr-ros-all-grid" head={['Employee', 'Department', ...days.map((x) => `${DAYS[dow(x)]} ${x.slice(8)}`)]} empty={!deps.length && 'No employees.'}>
        {deps.flatMap(({ x, staff, plan }: any) => staff.map((e: Rec) => <tr key={e.id}><td><b>{e.code}</b> {fullName(e)}</td><td>{x.name}</td>{days.map((day, i) => { const c = plan?.cells[e.id]?.[i] || ''; const hol = d.holidays.find((h: Rec) => h.date === day && h.status !== 'Inactive'); return <td key={i} style={{ textAlign: 'center', fontSize: 12, background: hol ? '#e3f5e6' : c === OFF ? '#f1f3f6' : !c ? '#fff8ec' : undefined, color: c ? undefined : '#b26a00' }} title={hol?.name}>{code(c)}{hol && <div style={{ fontSize: 10, color: '#1d7a43', fontWeight: 600 }}>{hol.name}</div>}</td>; })}</tr>))}
      </Table>
      <p className="evs-sub" style={{ padding: '4px 14px 10px' }}>To change shifts, choose a department in the list above. Start buttons here start every department that has no roster yet for this week.</p>
    </>
  );
}
