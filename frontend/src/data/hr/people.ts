/** Performance management, employee compliance and resignation & exit management. */
import { type Actor, type HrDb, type Rec, HrError, actorName, addDays, audit, blank, byId, commit, daysBetween, docNo, fullName, logTo, nowIso, today, uid } from './store';
import { assignmentFor } from './payroll';
import { leaveBalance } from './time';

// ---------------------------------------------------------------- performance
export const RATING_LABEL = ['', 'Needs improvement', 'Below expectations', 'Meets expectations', 'Exceeds expectations', 'Outstanding'];
export function saveCycle(f: Rec, user: Actor) {
  return commit((d) => {
    if (blank(f.name)) throw new HrError('Cycle name is required'); if (!f.from || !f.to) throw new HrError('From and To dates are required'); if (f.to <= f.from) throw new HrError('To date must be after From date');
    if (d.cycles.some((c) => c.name.trim().toLowerCase() === String(f.name).trim().toLowerCase())) throw new HrError('A cycle with this name already exists');
    const open = d.cycles.find((c) => c.status === 'Open' && c.from <= f.to && c.to >= f.from); if (open) throw new HrError(`${open.name} is already open for these dates`);
    const c = { id: uid('cy'), name: String(f.name).trim(), from: f.from, to: f.to, scale: 5, status: 'Open', createdBy: actorName(user), createdAt: nowIso(), log: [] }; logTo(c, user, 'Opened'); d.cycles.push(c); return c;
  });
}
/** Creates a review for every active employee who joined at least 3 months before the cycle end and does not have one yet. */
export function startReviews(cycleId: string, user: Actor) {
  return commit((d) => {
    const c = byId(d.cycles, cycleId); if (!c) throw new HrError('Cycle no longer exists'); if (c.status !== 'Open') throw new HrError('The cycle is closed');
    let n = 0;
    for (const e of d.employees) { if (!['Active', 'On Notice'].includes(e.status)) continue; if (e.doj > addDays(c.to, -90)) continue; if (d.reviews.some((r) => r.cycleId === cycleId && r.employeeId === e.id)) continue;
      d.reviews.push({ id: uid('rv'), cycleId, employeeId: e.id, goals: [{ title: 'Quality of work and patient / customer satisfaction', weight: 40 }, { title: 'Attendance and punctuality', weight: 30 }, { title: 'Teamwork and learning', weight: 30 }], selfRating: '', selfComments: '', managerRating: '', managerComments: '', status: 'Pending Self', log: [] }); n += 1; }
    if (!n) throw new HrError('Every eligible employee already has a review in this cycle'); logTo(c, user, 'Reviews started', `${n} employees`); return n;
  });
}
export function submitSelf(id: string, f: { rating: string | number; comments: string }, user: Actor) {
  return commit((d) => {
    const r = byId(d.reviews, id); if (!r) throw new HrError('Review no longer exists'); if (r.status !== 'Pending Self') throw new HrError(`This review is ${r.status}`);
    if (!(Number.isInteger(Number(f.rating)) && Number(f.rating) >= 1 && Number(f.rating) <= 5)) throw new HrError('Rating must be 1 to 5'); if (blank(f.comments) || String(f.comments).trim().length < 10) throw new HrError('Write your comments (at least 10 characters)');
    Object.assign(r, { selfRating: Number(f.rating), selfComments: String(f.comments).trim(), status: 'Pending Manager' }); logTo(r, user, 'Self review submitted'); return r;
  });
}
export function submitManager(id: string, f: { rating: string | number; comments: string }, user: Actor) {
  return commit((d) => {
    const r = byId(d.reviews, id); if (!r) throw new HrError('Review no longer exists'); if (r.status !== 'Pending Manager') throw new HrError(`This review is ${r.status}`);
    const e = byId(d.employees, r.employeeId); if (e && fullName(e) === actorName(user) && user?.role !== 'HR Admin') throw new HrError('You cannot rate your own review');
    if (!(Number.isInteger(Number(f.rating)) && Number(f.rating) >= 1 && Number(f.rating) <= 5)) throw new HrError('Rating must be 1 to 5'); if (blank(f.comments) || String(f.comments).trim().length < 10) throw new HrError('Write the manager comments (at least 10 characters)');
    if (Math.abs(Number(f.rating) - Number(r.selfRating)) >= 3 && String(f.comments).trim().length < 30) throw new HrError('The rating differs a lot from the self rating. Explain it in at least 30 characters.');
    Object.assign(r, { managerRating: Number(f.rating), managerComments: String(f.comments).trim(), status: 'Completed', completedAt: nowIso(), reviewedBy: actorName(user) }); logTo(r, user, 'Manager review completed', `${f.rating}/5`); return r;
  });
}
export function closeCycle(id: string, user: Actor) {
  return commit((d) => { const c = byId(d.cycles, id); if (!c) throw new HrError('Cycle no longer exists'); if (c.status !== 'Open') throw new HrError('Already closed'); const p = d.reviews.filter((r) => r.cycleId === id && r.status !== 'Completed'); if (p.length) throw new HrError(`${p.length} review(s) are not completed yet`); c.status = 'Closed'; logTo(c, user, 'Closed'); return c; });
}

// ---------------------------------------------------------------- compliance
export const COMPLIANCE_CATEGORIES = ['Training', 'Vaccination', 'Medical Fitness', 'Background Check', 'Statutory', 'Licence / Registration'];
export const compState = (c: Rec) => c.status === 'Completed' ? 'Completed' : c.dueDate < today() ? 'Overdue' : c.dueDate <= addDays(today(), 30) ? 'Due soon' : 'Open';
export function saveCompliance(f: Rec, user: Actor) {
  return commit((d) => {
    if (blank(f.title) || String(f.title).trim().length < 4) throw new HrError('Give the compliance item a title'); if (!COMPLIANCE_CATEGORIES.includes(f.category)) throw new HrError('Choose the category');
    if (f.employeeId && !byId(d.employees, f.employeeId)) throw new HrError('Choose a valid employee'); if (!f.dueDate) throw new HrError('Due date is required'); if (f.dueDate < today()) throw new HrError('Due date cannot be in the past');
    if (d.compliance.some((c) => c.status !== 'Completed' && c.title.trim().toLowerCase() === String(f.title).trim().toLowerCase() && (c.employeeId || '') === (f.employeeId || ''))) throw new HrError('This item is already open');
    const c = { id: uid('cp'), title: String(f.title).trim(), category: f.category, employeeId: f.employeeId || '', dueDate: f.dueDate, completedOn: '', status: 'Open', evidence: '', createdAt: nowIso(), createdBy: actorName(user), log: [] }; logTo(c, user, 'Created'); d.compliance.push(c); return c;
  });
}
export function completeCompliance(id: string, f: { completedOn: string; evidence: string }, user: Actor) {
  return commit((d) => {
    const c = byId(d.compliance, id); if (!c) throw new HrError('Item no longer exists'); if (c.status === 'Completed') throw new HrError('Already completed');
    if (!f.completedOn) throw new HrError('Completion date is required'); if (f.completedOn > today()) throw new HrError('Completion date cannot be in the future'); if (blank(f.evidence) || String(f.evidence).trim().length < 4) throw new HrError('Note the evidence (certificate no., report, attendance sheet)');
    Object.assign(c, { status: 'Completed', completedOn: f.completedOn, evidence: String(f.evidence).trim() }); logTo(c, user, 'Completed', f.evidence); return c;
  });
}

// ---------------------------------------------------------------- resignation and exit
export const CLEARANCE_DEPTS = ['Department (handover)', 'IT (login and assets)', 'Pharmacy / Stores', 'Accounts', 'HR (ID card, documents)'];
export const EXIT_TYPES = ['Resignation', 'Termination', 'Retirement', 'End of contract', 'Absconding'];
export function raiseExit(f: Rec, user: Actor) {
  return commit((d) => {
    const e = byId(d.employees, f.employeeId); if (!e) throw new HrError('Choose the employee'); if (!['Active', 'On Notice'].includes(e.status)) throw new HrError(`The employee is ${e.status}`);
    if (d.exits.some((x) => x.employeeId === e.id && !['Completed', 'Withdrawn', 'Rejected'].includes(x.status))) throw new HrError('An exit case is already open for this employee');
    if (!EXIT_TYPES.includes(f.type)) throw new HrError('Choose the exit type'); if (!f.resignDate) throw new HrError('Date of resignation / notice is required'); if (f.resignDate > today()) throw new HrError('Resignation date cannot be in the future'); if (f.resignDate < e.doj) throw new HrError('Resignation date is before the joining date');
    if (!(Number.isInteger(Number(f.noticeDays)) && Number(f.noticeDays) >= 0 && Number(f.noticeDays) <= 180)) throw new HrError('Notice period must be 0 to 180 days'); if (blank(f.reason) || String(f.reason).trim().length < 5) throw new HrError('Give the reason');
    const x = { id: uid('ex'), no: docNo(d, 'EXT'), employeeId: e.id, type: f.type, resignDate: f.resignDate, noticeDays: Number(f.noticeDays), lastWorkingDay: addDays(f.resignDate, Number(f.noticeDays)), reason: String(f.reason).trim(), status: 'Pending Approval', clearances: CLEARANCE_DEPTS.map((dept) => ({ dept, status: 'Pending', by: '', at: '', remarks: '' })), createdBy: actorName(user), createdAt: nowIso(), log: [] };
    logTo(x, user, 'Raised', `${f.type}, last working day ${x.lastWorkingDay}`); d.exits.push(x); return x;
  });
}
export function decideExit(id: string, decision: 'Approve' | 'Reject', user: Actor, remarks: string, lastWorkingDay?: string) {
  return commit((d) => {
    const x = byId(d.exits, id); if (!x) throw new HrError('Exit case no longer exists'); if (x.status !== 'Pending Approval') throw new HrError(`This case is ${x.status}`);
    const e = byId(d.employees, x.employeeId)!; if (fullName(e) === actorName(user) && user?.role !== 'HR Admin') throw new HrError('You cannot approve your own exit');
    if (decision === 'Reject') { if (blank(remarks)) throw new HrError('Give the reason'); x.status = 'Rejected'; logTo(x, user, 'Rejected', remarks); return x; }
    if (lastWorkingDay) { if (lastWorkingDay < x.resignDate) throw new HrError('Last working day cannot be before the resignation date'); x.lastWorkingDay = lastWorkingDay; if (daysBetween(x.resignDate, lastWorkingDay) < x.noticeDays) x.noticeShortfall = x.noticeDays - daysBetween(x.resignDate, lastWorkingDay); else x.noticeShortfall = 0; }
    x.status = 'Notice Period'; x.approvedBy = actorName(user); x.approvedAt = nowIso(); e.status = 'On Notice'; e.lastWorkingDay = x.lastWorkingDay; logTo(x, user, 'Accepted', remarks); audit(d, 'exit', x.id, 'Accepted', user, `${e.code} last day ${x.lastWorkingDay}`); return x;
  });
}
export function withdrawExit(id: string, user: Actor, reason: string) {
  return commit((d) => {
    const x = byId(d.exits, id); if (!x) throw new HrError('Exit case no longer exists'); if (!['Pending Approval', 'Notice Period'].includes(x.status)) throw new HrError(`A ${x.status} case cannot be withdrawn`); if (blank(reason)) throw new HrError('Give the reason');
    if (x.clearances.some((c: Rec) => c.status === 'Cleared')) throw new HrError('Clearance has already started. Complete or reject the exit instead.');
    const e = byId(d.employees, x.employeeId)!; if (e.status === 'On Notice') { e.status = 'Active'; delete e.lastWorkingDay; } x.status = 'Withdrawn'; logTo(x, user, 'Withdrawn', reason); return x;
  });
}
export function clearDept(id: string, dept: string, user: Actor, remarks: string) {
  return commit((d) => {
    const x = byId(d.exits, id); if (!x) throw new HrError('Exit case no longer exists'); if (x.status !== 'Notice Period') throw new HrError(`Clearance is possible only in the notice period (this case is ${x.status})`);
    const c = x.clearances.find((q: Rec) => q.dept === dept); if (!c) throw new HrError('Clearance step not found'); if (c.status === 'Cleared') throw new HrError('Already cleared');
    if (/HR/.test(dept) && x.clearances.some((q: Rec) => q.dept !== dept && q.status !== 'Cleared')) throw new HrError('HR clears last, after every other department');
    Object.assign(c, { status: 'Cleared', by: actorName(user), at: nowIso(), remarks: String(remarks || '').trim() }); logTo(x, user, `Cleared: ${dept}`, remarks); return x;
  });
}
/** Full & final settlement: pay for days worked in the last month, leave encashment of earned leave, less notice-period shortfall and recoveries. */
export function settlementFor(d: HrDb, x: Rec, extra: { recovery?: number; bonus?: number } = {}) {
  const e = byId(d.employees, x.employeeId)!; const ym = x.lastWorkingDay.slice(0, 7); const a = assignmentFor(d, e.id, ym);
  const gross = a?.monthlyGross || 0; const perDay = gross / 30; const lastDay = Number(x.lastWorkingDay.slice(8, 10)); const daysInLast = new Date(Number(ym.slice(0, 4)), Number(ym.slice(5)), 0).getDate();
  const salary = Math.round(gross * Math.min(lastDay, daysInLast) / daysInLast);
  const el = d.leaveTypes.find((t) => t.code === 'EL'); const elBal = el ? leaveBalance(d, e.id, el.id, x.lastWorkingDay).available : 0;
  const basic = Math.round(gross * 0.5); const encash = Math.round(Math.min(elBal === Infinity ? 0 : elBal, 30) * basic / 26);
  const shortfall = Math.round((x.noticeShortfall || 0) * perDay);
  const yrs = daysBetween(e.doj, x.lastWorkingDay) / 365.25; const gratuity = yrs >= 5 ? Math.round(basic * 15 / 26 * Math.floor(yrs + (yrs % 1 >= 0.5 ? 1 : 0))) : 0;
  const bonus = Math.round(Number(extra.bonus || 0)), rec = Math.round(Number(extra.recovery || 0));
  const earnings = salary + encash + gratuity + bonus; const deductions = shortfall + rec;
  return { gross, salary, encash, elDays: elBal === Infinity ? 0 : elBal, gratuity, years: Math.round(yrs * 10) / 10, bonus, shortfall, recovery: rec, earnings, deductions, net: earnings - deductions };
}
export function settleExit(id: string, extra: { recovery?: number; bonus?: number }, user: Actor) {
  return commit((d) => {
    const x = byId(d.exits, id); if (!x) throw new HrError('Exit case no longer exists'); if (x.status !== 'Notice Period') throw new HrError(`This case is ${x.status}`);
    // Completing the exit clears any department still pending, in one step, then relieves the employee.
    for (const c of x.clearances as Rec[]) { if (c.status !== 'Cleared') { c.status = 'Cleared'; c.by = actorName(user); c.at = nowIso(); c.remarks = c.remarks || 'Cleared on exit completion'; } }
    if (Number(extra.recovery) < 0 || Number(extra.bonus) < 0) throw new HrError('Amounts must be 0 or more');
    const s = settlementFor(d, x, extra); if (s.net < 0) throw new HrError(`Recoveries (Rs. ${s.deductions}) are more than the dues (Rs. ${s.earnings})`);
    const e = byId(d.employees, x.employeeId)!; x.settlement = s; x.status = 'Completed'; x.completedAt = nowIso(); x.completedBy = actorName(user); e.status = x.type === 'Termination' || x.type === 'Absconding' ? 'Terminated' : 'Relieved'; e.lastWorkingDay = x.lastWorkingDay;
    d.payAssign.filter((p) => p.employeeId === e.id && p.status === 'Active').forEach((p) => { p.endsOn = x.lastWorkingDay; });
    logTo(x, user, 'Exit completed', `F&F net Rs. ${s.net}`); audit(d, 'exit', x.id, 'Completed', user, `${e.code} relieved on ${x.lastWorkingDay}`); return x;
  });
}
