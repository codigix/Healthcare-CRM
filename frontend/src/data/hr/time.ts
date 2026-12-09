/**
 * Shift scheduling, attendance and leave. Paid days for payroll come from here: every day of the month is classified
 * (Present, Absent, Half Day, Leave, LWP, Holiday, Weekly Off, Not employed, Unmarked) from the attendance marks,
 * approved leave, holidays and the employee's weekly off.
 */
import { type Actor, type HrDb, type Rec, HrError, actorName, addDays, blank, byId, commit, daysBetween, daysInMonth, docNo, fyOf, isWhole, logTo, monthOf, must, nowIso, today, uid, ymd } from './store';

export const ATT_STATUS = ['Present', 'Absent', 'Half Day', 'On Duty', 'Late'] as const;
export const dow = (date: string) => new Date(`${date}T00:00:00`).getDay();
export const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const isActive = (e: Rec) => !['Relieved', 'Terminated'].includes(e.status);
/** The days of a month as YYYY-MM-DD. */
export const monthDays = (ym: string) => Array.from({ length: daysInMonth(ym) }, (_, i) => `${ym}-${String(i + 1).padStart(2, '0')}`);
export const holidayOn = (d: HrDb, date: string) => d.holidays.find((h) => h.date === date && h.status !== 'Inactive');

// ---------------------------------------------------------------- shift roster
export function rosterOn(d: HrDb, empId: string, date: string) {
  const r = [...d.rosters].filter((x) => x.employeeId === empId && x.from <= date && x.to >= date).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))[0];
  const e = byId(d.employees, empId);
  return { shiftId: r?.shiftId || e?.shiftId || '', weekOff: (r?.weekOff ?? e?.weeklyOff ?? [0]) as number[], fromRoster: !!r };
}
export const isWeekOff = (d: HrDb, empId: string, date: string) => rosterOn(d, empId, date).weekOff.includes(dow(date));

export type RosterForm = { employeeIds: string[]; from: string; to: string; shiftId: string; weekOff: number[] };
export function saveRoster(f: RosterForm, user: Actor) {
  return commit((d) => {
    if (!f.employeeIds.length) throw new HrError('Choose at least one employee');
    if (!f.shiftId || !byId(d.shifts, f.shiftId)) throw new HrError('Choose the shift');
    if (!f.from || !f.to) throw new HrError('From and To dates are required');
    if (f.to < f.from) throw new HrError('To date cannot be before From date');
    if (daysBetween(f.from, f.to) > 92) throw new HrError('A roster can cover at most 3 months at a time');
    if (!f.weekOff.length) throw new HrError('Choose at least one weekly off day');
    if (f.weekOff.length > 2) throw new HrError('At most two weekly off days can be chosen');
    for (const id of f.employeeIds) {
      const e = must(byId(d.employees, id), 'Employee'); if (!isActive(e)) throw new HrError(`${e.firstName} is no longer employed`);
      const r = { id: uid('ros'), employeeId: id, from: f.from, to: f.to, shiftId: f.shiftId, weekOff: [...f.weekOff], createdAt: nowIso(), createdBy: actorName(user) };
      d.rosters.push(r);
    }
    return f.employeeIds.length;
  });
}

// ---------------------------------------------------------------- leave
export const leaveTypeOf = (d: HrDb, id: string) => byId(d.leaveTypes, id);
/** Working days of a leave: holidays and weekly offs inside the period are not counted (unless the type counts them). */
export function leaveDays(d: HrDb, empId: string, typeId: string, from: string, to: string, half: boolean) {
  const t = leaveTypeOf(d, typeId); let n = 0;
  for (let x = from; x <= to; x = addDays(x, 1)) {
    if (!t?.countHolidays && (holidayOn(d, x) || isWeekOff(d, empId, x))) continue;
    n += 1;
  }
  return half && from === to && n > 0 ? 0.5 : n;
}
export const LEAVE_LIVE = ['Pending Approval', 'Approved'];
export function leaveUsed(d: HrDb, empId: string, typeId: string, fy: string, statuses = ['Approved']) {
  return d.leaves.filter((l) => l.employeeId === empId && l.typeId === typeId && statuses.includes(l.status) && fyOf(l.from) === fy).reduce((a, l) => a + l.days, 0);
}
/** Leave balance of an employee for one leave type in the financial year. */
export function leaveBalance(d: HrDb, empId: string, typeId: string, date = today()) {
  const t = leaveTypeOf(d, typeId); const fy = fyOf(date); const e = byId(d.employees, empId);
  const entitled = !t ? 0 : t.paid === false ? Infinity : Number(t.annual || 0);
  const used = leaveUsed(d, empId, typeId, fy); const pending = leaveUsed(d, empId, typeId, fy, ['Pending Approval']);
  const eligible = !t || !t.gender || t.gender === 'Any' || t.gender === e?.gender;
  return { entitled, used, pending, available: entitled === Infinity ? Infinity : Math.max(0, entitled - used - pending), eligible };
}
export type LeaveForm = { employeeId: string; typeId: string; from: string; to: string; half: boolean; reason: string; contact?: string };
export function validateLeave(d: HrDb, f: LeaveForm) {
  const e: Record<string, string> = {};
  const emp = byId(d.employees, f.employeeId);
  if (!emp) e.employeeId = 'Choose the employee'; else if (!isActive(emp)) e.employeeId = 'This employee has left the hospital';
  const t = leaveTypeOf(d, f.typeId); if (!t) e.typeId = 'Choose the leave type';
  if (!f.from) e.from = 'From date is required'; if (!f.to) e.to = 'To date is required';
  if (f.from && f.to && f.to < f.from) e.to = 'To date cannot be before From date';
  if (blank(f.reason) || String(f.reason).trim().length < 5) e.reason = 'Give the reason (at least 5 characters)';
  if (e.employeeId || e.typeId || e.from || e.to) return e;
  if (f.half && f.from !== f.to) e.half = 'A half day leave must be for a single day';
  if (t!.gender && t!.gender !== 'Any' && t!.gender !== emp!.gender) e.typeId = `${t!.name} is only for ${t!.gender} employees`;
  if (t!.noticeDays && daysBetween(today(), f.from) < Number(t!.noticeDays) && t!.paid) e.from = `${t!.name} must be applied at least ${t!.noticeDays} day(s) in advance`;
  if (emp!.doj && f.from < emp!.doj) e.from = 'Leave cannot start before the joining date';
  const days = leaveDays(d, f.employeeId, f.typeId, f.from, f.to, f.half);
  if (!e.from && days <= 0) e.to = 'The chosen dates are all holidays or weekly offs, so no leave is needed';
  const clash = d.leaves.find((l) => l.employeeId === f.employeeId && LEAVE_LIVE.includes(l.status) && l.from <= f.to && l.to >= f.from);
  if (clash) e.from = `Overlaps leave ${clash.no} (${clash.from} to ${clash.to})`;
  if (!e.from && !e.to && t) { const b = leaveBalance(d, f.employeeId, f.typeId, f.from); if (days > b.available) e.typeId = `Only ${b.available} day(s) of ${t.name} left, ${days} requested`; }
  return e;
}
export function applyLeave(f: LeaveForm, user: Actor) {
  return commit((d) => {
    const errs = validateLeave(d, f); const k = Object.keys(errs);
    if (k.length) throw new HrError(k.length === 1 ? errs[k[0]] : `Please correct the ${k.length} fields marked in red`);
    const days = leaveDays(d, f.employeeId, f.typeId, f.from, f.to, f.half);
    const l = { id: uid('lv'), no: docNo(d, 'LV', f.from), employeeId: f.employeeId, typeId: f.typeId, from: f.from, to: f.to, half: f.half, days, reason: String(f.reason).trim(), contact: f.contact || '', status: 'Pending Approval', appliedAt: nowIso(), appliedBy: actorName(user), log: [] };
    logTo(l, user, 'Applied', `${days} day(s)`); d.leaves.push(l); return l;
  });
}
export function decideLeave(id: string, decision: 'Approve' | 'Reject', user: Actor, remarks: string) {
  return commit((d) => {
    const l = must(byId(d.leaves, id), 'Leave application');
    if (l.status !== 'Pending Approval') throw new HrError(`This leave is ${l.status}`);
    const emp = must(byId(d.employees, l.employeeId), 'Employee');
    if (decision === 'Reject' && blank(remarks)) throw new HrError('Give the reason for rejecting the leave');
    if (decision === 'Approve') {
      if (norm0(emp.firstName + emp.lastName) === norm0(actorName(user)) && user?.role !== 'HR Admin') throw new HrError('You cannot approve your own leave');
      const b = leaveBalance(d, l.employeeId, l.typeId, l.from); if (l.days > b.available + l.days) throw new HrError('Leave balance is not enough');
      const lk = d.locks.find((x) => x.month === monthOf(l.from) && x.status === 'Locked'); if (lk) throw new HrError(`Attendance for ${lk.month} is locked, so leave in that month cannot be approved now`);
    }
    l.status = decision === 'Approve' ? 'Approved' : 'Rejected'; l.decidedBy = actorName(user); l.decidedAt = nowIso(); l.decisionRemarks = String(remarks || '').trim();
    logTo(l, user, decision === 'Approve' ? 'Approved' : 'Rejected', remarks); return l;
  });
}
const norm0 = (s: string) => s.replace(/\s+/g, '').toLowerCase();
export function cancelLeave(id: string, user: Actor, reason: string) {
  return commit((d) => {
    const l = must(byId(d.leaves, id), 'Leave application');
    if (!LEAVE_LIVE.includes(l.status)) throw new HrError(`A ${l.status} leave cannot be cancelled`);
    if (blank(reason)) throw new HrError('Give the reason');
    if (l.status === 'Approved' && l.from <= today()) throw new HrError('Leave that has already started cannot be cancelled; correct the attendance instead');
    l.status = 'Cancelled'; logTo(l, user, 'Cancelled', reason); return l;
  });
}

// ---------------------------------------------------------------- attendance
export type DayStatus = 'Present' | 'Absent' | 'Half Day' | 'Leave' | 'LWP' | 'Holiday' | 'Weekly Off' | 'Not employed' | 'Unmarked';
export type DayInfo = { date: string; status: DayStatus; paid: number; lop: number; note?: string; mark?: Rec };
export const attOn = (d: HrDb, empId: string, date: string) => d.attendance.find((a) => a.employeeId === empId && a.date === date);

/** Classification of one day of one employee. */
export function dayInfo(d: HrDb, e: Rec, date: string): DayInfo {
  const last = e.lastWorkingDay as string | undefined;
  if ((e.doj && date < e.doj) || (last && date > last)) return { date, status: 'Not employed', paid: 0, lop: 0 };
  const m = attOn(d, e.id, date);
  if (m) {
    if (m.status === 'Absent') return { date, status: 'Absent', paid: 0, lop: 1, mark: m };
    if (m.status === 'Half Day') return { date, status: 'Half Day', paid: 0.5, lop: 0.5, mark: m };
    return { date, status: 'Present', paid: 1, lop: 0, mark: m, note: m.status === 'Late' ? 'Late' : m.status === 'On Duty' ? 'On duty' : '' };
  }
  const lv = d.leaves.find((l) => l.employeeId === e.id && l.status === 'Approved' && l.from <= date && l.to >= date);
  if (lv) { const t = leaveTypeOf(d, lv.typeId); const paid = t?.paid !== false; const half = lv.half && lv.from === lv.to; return { date, status: paid ? 'Leave' : 'LWP', paid: paid ? (half ? 0.5 : 1) : (half ? 0.5 : 0), lop: paid ? (half ? 0.5 : 0) : (half ? 0.5 : 1), note: t?.name }; }
  const h = holidayOn(d, date); if (h) return { date, status: 'Holiday', paid: 1, lop: 0, note: h.name };
  if (isWeekOff(d, e.id, date)) return { date, status: 'Weekly Off', paid: 1, lop: 0 };
  return { date, status: 'Unmarked', paid: 0, lop: 0 };
}
export function monthSummary(d: HrDb, e: Rec, ym: string) {
  const days = monthDays(ym).map((x) => dayInfo(d, e, x));
  const c = (s: DayStatus) => days.filter((x) => x.status === s).length;
  const employed = days.filter((x) => x.status !== 'Not employed').length;
  return {
    days, employed, present: c('Present'), absent: c('Absent'), half: c('Half Day'), leave: c('Leave'), lwp: c('LWP'), holiday: c('Holiday'), weekOff: c('Weekly Off'), unmarked: c('Unmarked'),
    paidDays: days.reduce((a, x) => a + x.paid, 0), lopDays: days.reduce((a, x) => a + x.lop, 0), monthDays: days.length,
  };
}
/** Employees on the rolls at any time in the month (joined on or before its last day, not relieved before its first day). */
export const activeInMonth = (d: HrDb, ym: string) => d.employees.filter((e) => !!e.doj && e.doj <= `${ym}-31` && (!e.lastWorkingDay || e.lastWorkingDay >= `${ym}-01`));
export const lockOf = (d: HrDb, ym: string) => d.locks.find((l) => l.month === ym && l.status === 'Locked');

export type MarkLine = { employeeId: string; status: string; inTime?: string; outTime?: string; remarks?: string };
/** Marks attendance of many employees for one date (a status of "" leaves the day as it is). */
export function markAttendance(date: string, lines: MarkLine[], user: Actor) {
  return commit((d) => {
    if (!date) throw new HrError('Choose the date');
    if (date > today()) throw new HrError('Attendance cannot be marked for a future date');
    if (lockOf(d, monthOf(date))) throw new HrError(`Attendance for ${monthOf(date)} is locked`);
    let n = 0;
    for (const l of lines) {
      if (!l.status) continue;
      const e = must(byId(d.employees, l.employeeId), 'Employee');
      if (e.doj && date < e.doj) throw new HrError(`${e.firstName} joined on ${e.doj}, so ${date} cannot be marked`);
      if (!(ATT_STATUS as readonly string[]).includes(l.status)) throw new HrError(`Unknown attendance status "${l.status}"`);
      if (l.inTime && l.outTime && l.outTime <= l.inTime) throw new HrError(`${e.firstName}: Out time must be after In time`);
      const lv = d.leaves.find((x) => x.employeeId === e.id && x.status === 'Approved' && x.from <= date && x.to >= date && !x.half);
      if (lv && l.status !== 'Absent' && l.status !== 'On Duty') throw new HrError(`${e.firstName} is on approved leave ${lv.no} on ${date}`);
      const i = d.attendance.findIndex((a) => a.employeeId === e.id && a.date === date);
      const rec = { id: i >= 0 ? d.attendance[i].id : uid('att'), employeeId: e.id, date, status: l.status, inTime: l.inTime || '', outTime: l.outTime || '', remarks: l.remarks || '', markedBy: actorName(user), markedAt: nowIso() };
      if (i >= 0) d.attendance[i] = rec; else d.attendance.push(rec);
      n += 1;
    }
    if (!n) throw new HrError('Choose a status for at least one employee');
    return n;
  });
}
/** Marks every unmarked working day (up to today) of the month as Present, for the chosen employees. */
export function fillUnmarked(ym: string, employeeIds: string[], user: Actor) {
  return commit((d) => {
    if (lockOf(d, ym)) throw new HrError(`Attendance for ${ym} is locked`);
    let n = 0;
    for (const id of employeeIds) { const e = must(byId(d.employees, id), 'Employee');
      for (const x of monthDays(ym)) { if (x > today()) continue; if (dayInfo(d, e, x).status === 'Unmarked') { d.attendance.push({ id: uid('att'), employeeId: id, date: x, status: 'Present', inTime: '', outTime: '', remarks: 'Bulk marked', markedBy: actorName(user), markedAt: nowIso() }); n += 1; } } }
    return n;
  });
}
/** Locks the month: no more changes to attendance and leave, and payroll can be run. Every working day must be marked. */
export function lockAttendance(ym: string, user: Actor) {
  return commit((d) => {
    if (lockOf(d, ym)) throw new HrError(`${ym} is already locked`);
    if (ym > today().slice(0, 7)) throw new HrError('A future month cannot be locked');
    if (ym === today().slice(0, 7) && today() < `${ym}-${String(daysInMonth(ym)).padStart(2, '0')}`) throw new HrError('The month is not over yet. Lock it after the last day.');
    const pending = d.leaves.filter((l) => l.status === 'Pending Approval' && monthOf(l.from) <= ym && monthOf(l.to) >= ym);
    if (pending.length) throw new HrError(`${pending.length} leave application(s) in ${ym} are still pending approval. Decide them first.`);
    let un = 0; for (const e of d.employees) { if (!isActive(e) && !(e.lastWorkingDay && e.lastWorkingDay >= `${ym}-01`)) continue; un += monthSummary(d, e, ym).unmarked; }
    if (un) throw new HrError(`${un} working day(s) are not marked yet. Mark them before locking.`);
    const l = { id: uid('lock'), month: ym, status: 'Locked', lockedBy: actorName(user), lockedAt: nowIso(), log: [] };
    logTo(l, user, 'Locked'); d.locks = d.locks.filter((x) => x.month !== ym); d.locks.push(l); return l;
  });
}
export function unlockAttendance(ym: string, user: Actor, reason: string) {
  return commit((d) => {
    const l = lockOf(d, ym); if (!l) throw new HrError(`${ym} is not locked`);
    if (blank(reason)) throw new HrError('Give the reason');
    if (d.runs.some((r) => r.month === ym && !['Draft', 'Cancelled'].includes(r.status))) throw new HrError(`Payroll for ${ym} is already calculated. Cancel that payroll run first.`);
    l.status = 'Unlocked'; logTo(l, user, 'Unlocked', reason); return l;
  });
}
