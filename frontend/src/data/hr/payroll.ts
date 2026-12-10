/**
 * India payroll. Steps: payroll settings -> salary structure assignment -> employee tax declaration -> salary calculation
 * -> EPF -> ESI -> Professional Tax -> Labour Welfare Fund -> income tax (TDS) -> salary slip -> statutory reports.
 * Every statutory rate, ceiling, slab and state table lives in settings (Payroll Settings -> India Payroll) so it can be
 * revised when the government changes it; nothing is hard-coded in the calculation.
 */
import { type Actor, type HrDb, type Rec, HrError, actorName, addMonths, audit, blank, byId, commit, daysInMonth, docNo, fullName, fyOf, fyStartYear, isWhole, logTo, monthOf, must, nowIso, round2, today, uid } from './store';
import { activeInMonth, lockOf, monthSummary } from './time';

const R = Math.round; const CEIL = (x: number) => Math.ceil(x - 1e-9);
export const REGIMES = ['New', 'Old'] as const;
export const CALC_TYPES = ['PercentOfGross', 'PercentOfBasic', 'Fixed', 'Balance'] as const;

// ================================================================ salary structure
export type StructLine = { code: string; name: string; calc: string; value: number | string; pfWage?: boolean };
/** Monthly amounts of each earning for a monthly gross. BASIC first, Balance (special allowance) last. */
export function structureAmounts(lines: StructLine[], monthlyGross: number) {
  const out: { code: string; name: string; amount: number; pfWage: boolean }[] = []; let basic = 0;
  const order = [...lines].sort((a, b) => (a.code === 'BASIC' ? -1 : b.code === 'BASIC' ? 1 : a.calc === 'Balance' ? 1 : b.calc === 'Balance' ? -1 : 0));
  for (const l of order) {
    if (l.calc === 'Balance') continue;
    const v = Number(l.value || 0);
    const amt = l.calc === 'PercentOfGross' ? R(monthlyGross * v / 100) : l.calc === 'PercentOfBasic' ? R(basic * v / 100) : R(v);
    if (l.code === 'BASIC') basic = amt;
    out.push({ code: l.code, name: l.name, amount: amt, pfWage: !!l.pfWage });
  }
  const bal = order.find((l) => l.calc === 'Balance');
  if (bal) out.push({ code: bal.code, name: bal.name, amount: R(monthlyGross - out.reduce((a, x) => a + x.amount, 0)), pfWage: !!bal.pfWage });
  return out;
}
export function validateStructure(lines: StructLine[], name: string, d: HrDb, id?: string) {
  const e: Record<string, string> = {};
  if (blank(name)) e.name = 'Structure name is required';
  else if (d.salaryStructures.some((s) => s.id !== id && s.name.trim().toLowerCase() === name.trim().toLowerCase())) e.name = 'A structure with this name already exists';
  if (!lines.length) { e.lines = 'Add the salary components'; return e; }
  if (!lines.some((l) => l.code === 'BASIC')) e.lines = 'A structure must have a BASIC component';
  const codes = new Set<string>();
  for (const l of lines) {
    if (blank(l.code) || blank(l.name)) { e.lines = 'Every component needs a code and a name'; break; }
    if (codes.has(l.code)) { e.lines = `Component ${l.code} is listed twice`; break; } codes.add(l.code);
    if (!CALC_TYPES.includes(l.calc as any)) { e.lines = `${l.code}: choose how it is calculated`; break; }
    if (l.calc !== 'Balance' && !(Number(l.value) >= 0)) { e.lines = `${l.code}: enter a value of 0 or more`; break; }
    if (l.calc === 'PercentOfBasic' && l.code === 'BASIC') { e.lines = 'BASIC cannot be a percentage of itself'; break; }
  }
  if (!e.lines && lines.filter((l) => l.calc === 'Balance').length > 1) e.lines = 'Only one component can be the Balance (special allowance)';
  if (!e.lines) { const probe = structureAmounts(lines, 100000); if (probe.some((x) => x.amount < 0)) e.lines = 'The components add up to more than the gross salary. Reduce a percentage or amount.'; }
  return e;
}
export function saveStructure(f: { name: string; description: string; lines: StructLine[]; status?: string }, user: Actor, id?: string) {
  return commit((d) => {
    const errs = validateStructure(f.lines, f.name, d, id); const k = Object.keys(errs);
    if (k.length) throw new HrError(k.length === 1 ? errs[k[0]] : `Please correct ${k.length} fields marked in red`);
    const head = { name: f.name.trim(), description: String(f.description || '').trim(), lines: f.lines.map((l) => ({ code: String(l.code).trim().toUpperCase(), name: String(l.name).trim(), calc: l.calc, value: l.calc === 'Balance' ? 0 : Number(l.value), pfWage: !!l.pfWage })), status: f.status || 'Active' };
    if (!id) { const s = { id: uid('str'), ...head, createdAt: nowIso(), createdBy: actorName(user) }; d.salaryStructures.push(s); audit(d, 'salary structure', s.id, 'Created', user, s.name); return s; }
    const s = must(byId(d.salaryStructures, id), 'Salary structure');
    const inUse = d.payAssign.some((a) => a.structureId === id && a.status === 'Active');
    if (inUse && d.runs.some((r) => !['Cancelled'].includes(r.status))) audit(d, 'salary structure', id, 'Changed while in use', user, 'Affects the next payroll calculation only');
    Object.assign(s, head, { updatedAt: nowIso() }); audit(d, 'salary structure', id, 'Updated', user, s.name); return s;
  });
}

// ================================================================ salary assignment (India payroll details of an employee)
export type AssignForm = {
  employeeId: string; structureId: string; monthlyGross: string | number; effectiveFrom: string;
  pfApplicable: boolean; pfOnActualWage: boolean; vpfPct: string | number; esiApplicable: boolean; disabled: boolean;
  ptState: string; lwfState: string; uan: string; esiNo: string; pan: string;
  bankName: string; accountNo: string; ifsc: string; holder: string;
  epsStatus?: string; pfMembershipDate?: string; prevPfMember?: boolean; epsEligibleFrom?: string;
};
export const EPS_STATUS = ['Pending Verification', 'Member', 'Not eligible'] as const;
export function validateAssign(d: HrDb, f: AssignForm) {
  const e: Record<string, string> = {};
  const emp = byId(d.employees, f.employeeId); if (!emp) e.employeeId = 'Choose the employee';
  const st = byId(d.salaryStructures, f.structureId); if (!st) e.structureId = 'Choose the salary structure'; else if (st.status !== 'Active') e.structureId = 'This structure is inactive';
  if (!(Number(f.monthlyGross) > 0)) e.monthlyGross = 'Monthly gross salary must be above 0';
  else if (st && structureAmounts(st.lines, Number(f.monthlyGross)).some((x) => x.amount < 0)) e.monthlyGross = 'The structure gives a negative component at this gross. Choose another structure.';
  if (!f.effectiveFrom) e.effectiveFrom = 'Effective From is required'; else if (emp?.doj && f.effectiveFrom < emp.doj) e.effectiveFrom = 'Effective From cannot be before the joining date';
  if (f.pfApplicable) { if (!/^\d{12}$/.test(String(f.uan || '').trim())) e.uan = 'UAN must be 12 digits (needed for EPF)'; }
  if (blank(f.vpfPct) ? false : !(Number(f.vpfPct) >= 0 && Number(f.vpfPct) <= 88)) e.vpfPct = 'VPF % must be between 0 and 88';
  if (Number(f.vpfPct) > 0 && !f.pfApplicable) e.vpfPct = 'VPF needs EPF to be applicable';
  if (f.esiApplicable && !/^\d{10}(\d{7})?$/.test(String(f.esiNo || '').trim())) e.esiNo = 'ESI IP number must be 10 or 17 digits';
  if (!f.ptState) e.ptState = 'Choose the Professional Tax state';
  if (!f.lwfState) e.lwfState = 'Choose the Labour Welfare Fund state';
  if (!/^[A-Z]{5}\d{4}[A-Z]$/.test(String(f.pan || '').trim().toUpperCase())) e.pan = 'PAN must look like ABCDE1234F (needed for TDS)';
  if (blank(f.bankName)) e.bankName = 'Bank name is required'; if (blank(f.holder)) e.holder = 'Account holder name is required';
  if (!/^\d{9,18}$/.test(String(f.accountNo || '').trim())) e.accountNo = 'Account number must be 9 to 18 digits';
  if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(String(f.ifsc || '').trim().toUpperCase())) e.ifsc = 'IFSC must look like HDFC0001234';
  const dupAcc = d.payAssign.find((a) => a.status === 'Active' && a.employeeId !== f.employeeId && String(a.accountNo) === String(f.accountNo).trim());
  if (dupAcc) e.accountNo = `This account number is already used for ${byId(d.employees, dupAcc.employeeId)?.code}`;
  const dupUan = f.pfApplicable ? d.payAssign.find((a) => a.status === 'Active' && a.employeeId !== f.employeeId && a.uan && a.uan === String(f.uan).trim()) : null;
  if (dupUan) e.uan = `This UAN is already used for ${byId(d.employees, dupUan.employeeId)?.code}`;
  return e;
}
export function saveAssignment(f: AssignForm, user: Actor) {
  return commit((d) => {
    const errs = validateAssign(d, f); const k = Object.keys(errs);
    if (k.length) throw new HrError(k.length === 1 ? errs[k[0]] : `Please correct ${k.length} fields marked in red`);
    const locked = d.runs.find((r) => r.month >= monthOf(f.effectiveFrom) && ['Verified', 'Approved', 'Paid'].includes(r.status));
    if (locked) throw new HrError(`Payroll for ${locked.month} is already ${locked.status}. A change cannot start on or before that month.`);
    const prev = d.payAssign.filter((a) => a.employeeId === f.employeeId && a.status === 'Active');
    for (const p of prev) { if (p.effectiveFrom >= f.effectiveFrom && prev.length) { /* replaced below */ } p.status = 'Superseded'; p.supersededAt = nowIso(); }
    const a = { id: uid('pas'), employeeId: f.employeeId, structureId: f.structureId, monthlyGross: Number(f.monthlyGross), effectiveFrom: f.effectiveFrom, pfApplicable: !!f.pfApplicable, pfOnActualWage: !!f.pfOnActualWage, vpfPct: Number(f.vpfPct || 0),
      esiApplicable: !!f.esiApplicable, disabled: !!f.disabled, ptState: f.ptState, lwfState: f.lwfState, uan: String(f.uan || '').trim(), esiNo: String(f.esiNo || '').trim(), pan: String(f.pan).trim().toUpperCase(),
      bankName: String(f.bankName).trim(), accountNo: String(f.accountNo).trim(), ifsc: String(f.ifsc).trim().toUpperCase(), holder: String(f.holder).trim(),
      epsStatus: f.pfApplicable ? (f.epsStatus || 'Pending Verification') : 'Not eligible', pfMembershipDate: String(f.pfMembershipDate || '').trim(), prevPfMember: !!f.prevPfMember, epsEligibleFrom: String(f.epsEligibleFrom || '').trim(),
      status: 'Active', createdAt: nowIso(), createdBy: actorName(user), log: [] };
    logTo(a, user, prev.length ? 'Revised' : 'Assigned', `Gross Rs. ${a.monthlyGross} from ${a.effectiveFrom}`); d.payAssign.push(a);
    audit(d, 'salary assignment', a.employeeId, prev.length ? 'Revised' : 'Assigned', user, `Gross Rs. ${a.monthlyGross}`); return a;
  });
}
/** The assignment in force at the end of a month. */
export const assignmentFor = (d: HrDb, empId: string, ym: string) =>
  [...d.payAssign].filter((a) => a.employeeId === empId && a.effectiveFrom <= `${ym}-31`).sort((a, b) => String(b.effectiveFrom).localeCompare(String(a.effectiveFrom)) || String(b.createdAt).localeCompare(String(a.createdAt)))[0];

// ================================================================ statutory calculations
export const PT_NONE = 'Not applicable';
export function ptFor(s: Rec, state: string, gender: string, monthlyGross: number, ym: string) {
  if (!s.pt?.enabled || state === PT_NONE) return 0;
  const cfg = s.pt.states?.[state]; if (!cfg) return 0;
  const g = gender === 'Female' ? 'F' : 'M';
  const slab = (cfg.slabs as Rec[]).find((x) => (x.gender === 'Any' || x.gender === g) && monthlyGross >= x.from && (x.to === null || x.to === undefined || monthlyGross <= x.to));
  if (!slab) return 0;
  return ym.endsWith('-02') && slab.feb ? Number(slab.feb) : Number(slab.amount);
}
export function lwfFor(s: Rec, state: string, ym: string) {
  if (!s.lwf?.enabled) return { employee: 0, employer: 0 };
  const cfg = s.lwf.states?.[state]; const m = Number(ym.slice(5, 7));
  return cfg && (cfg.months as number[]).includes(m) ? { employee: Number(cfg.employee), employer: Number(cfg.employer) } : { employee: 0, employer: 0 };
}
/** The EPF, EPS and EDLI monthly wage ceilings in force for a payroll month, honouring effective-dated changes
 * (e.g. S.O. 5109(E) from 17 Sep 2026: EPF & EDLI to 25,000, EPS pensionable wage retained at 15,000). A row applies
 * to a month only when its effective date is on or before that month's first day, so November 2026 onward use the new
 * values while earlier months keep the base. The split month (Sep 2026) is not calculated here: historical data is
 * unavailable, so no day-split is implemented for the initial version. */
export function epfCeilings(c: Rec, ym: string) {
  let out = { epf: Number(c.wageCeiling), eps: Number(c.epsCeiling ?? c.wageCeiling), edli: Number(c.edliCeiling ?? c.wageCeiling) };
  for (const r of [...(c.ceilings || [])].sort((a, b) => (String(a.from) < String(b.from) ? -1 : 1))) {
    if (String(r.from) <= `${ym}-01`) out = { epf: Number(r.epf), eps: Number(r.eps), edli: Number(r.edli) };
  }
  return out;
}
export function epfFor(s: Rec, pfWage: number, a: { pfApplicable: boolean; pfOnActualWage: boolean; vpfPct: number; epsStatus?: string }, ym: string = today().slice(0, 7)) {
  const z = { applicable: false, pfWage: 0, epfWage: 0, epsWage: 0, edliWage: 0, employee: 0, vpf: 0, eps: 0, epfEr: 0, edli: 0, admin: 0, employerTotal: 0, epsStatus: 'Not a member' };
  if (!s.epf?.enabled || !a.pfApplicable) return z;
  const c = s.epf; const cap = epfCeilings(c, ym);
  const epfWage = a.pfOnActualWage ? pfWage : Math.min(pfWage, cap.epf);
  const edliWage = Math.min(pfWage, cap.edli);
  const employee = R(epfWage * Number(c.employeePct) / 100); const vpf = a.vpfPct > 0 ? R(pfWage * Number(a.vpfPct) / 100) : 0;
  const erTotal = R(epfWage * Number(c.employeePct) / 100);
  // EPS only when the employee is a verified pension-scheme member; the pension wage keeps its own (lower) ceiling.
  // When membership is Pending Verification or Not eligible, the whole employer share goes to EPF (no assumption of membership).
  const epsStatus = a.epsStatus || 'Member';
  const epsMember = epsStatus === 'Member';
  const epsWage = epsMember ? Math.min(pfWage, cap.eps) : 0;
  const eps = R(epsWage * Number(c.epsPct) / 100); const epfEr = Math.max(0, erTotal - eps);
  const edli = R(edliWage * Number(c.edliPct) / 100); const admin = R(epfWage * Number(c.adminPct) / 100);
  return { applicable: true, pfWage, epfWage, epsWage, edliWage, employee, vpf, eps, epfEr, edli, admin, employerTotal: eps + epfEr + edli + admin, epsStatus };
}
export function esiFor(s: Rec, contractGross: number, earnedGross: number, a: { esiApplicable: boolean; disabled: boolean }) {
  const z = { applicable: false, wages: 0, employee: 0, employer: 0 };
  if (!s.esi?.enabled || !a.esiApplicable) return z;
  const ceiling = a.disabled ? Number(s.esi.disabledCeiling) : Number(s.esi.wageCeiling);
  if (contractGross > ceiling) return z;
  return { applicable: true, wages: earnedGross, employee: CEIL(earnedGross * Number(s.esi.employeePct) / 100), employer: CEIL(earnedGross * Number(s.esi.employerPct) / 100) };
}

// ---------------------------------------------------------------- income tax
export function slabTax(slabs: [number, number | null, number][], income: number) {
  let t = 0; for (const [from, to, rate] of slabs) { if (income <= from) break; t += (Math.min(income, to ?? Infinity) - from) * rate / 100; } return t;
}
/** Tax on an annual taxable income: slabs, 87A rebate (with marginal relief), surcharge (with marginal relief), cess. */
export function incomeTax(cfg: Rec, regime: 'New' | 'Old', income: number) {
  const r = regime === 'New' ? cfg.new : cfg.old; income = Math.max(0, Math.floor(income));
  const slabs = r.slabs as [number, number | null, number][];
  let tax = slabTax(slabs, income); let rebate = 0;
  if (income <= Number(r.rebateLimit)) { rebate = Math.min(tax, Number(r.rebateMax)); }
  else if (regime === 'New') { const relief = tax - (income - Number(r.rebateLimit)); if (relief > 0) rebate = relief; } // marginal relief just above the rebate limit
  const afterRebate = Math.max(0, tax - rebate);
  const sur = (r.surcharge as [number, number][]); let surcharge = 0;
  const rateAt = (inc: number) => { let rt = 0; for (const [th, p] of sur) if (inc > th) rt = p; return rt; };
  const taxAfterRebateAt = (inc: number) => { const t = slabTax(slabs, inc); return Math.max(0, t - (inc <= Number(r.rebateLimit) ? Math.min(t, Number(r.rebateMax)) : 0)); };
  const rt = rateAt(income);
  if (rt > 0) {
    surcharge = afterRebate * rt / 100;
    const th = [...sur].reverse().find(([t]) => income > t)![0];
    const prior = taxAfterRebateAt(th) * (1 + rateAt(th) / 100);
    if (afterRebate + surcharge > prior + (income - th)) surcharge = Math.max(0, prior + (income - th) - afterRebate); // marginal relief on surcharge
  }
  const cess = (afterRebate + surcharge) * Number(cfg.cess) / 100;
  const total = Math.round((afterRebate + surcharge + cess) / 10) * 10; // tax is rounded to the nearest Rs. 10
  return { slabTax: R(tax), rebate: R(rebate), surcharge: R(surcharge), cess: R(cess), total };
}
export type Decl = Rec;
export const emptyDecl = (employeeId: string, fy: string): Decl => ({
  employeeId, fy, regime: 'New', rentPaid: 0, metroCity: true, landlordPan: '', sec80C: { ppf: 0, elss: 0, lic: 0, nsc: 0, tuition: 0, homeLoanPrincipal: 0, other: 0 }, sec80D: { self: 0, selfSenior: false, parents: 0, parentsSenior: false }, sec80CCD1B: 0, employerNps: 0,
  homeLoanInterest: 0, eduLoanInterest: 0, otherIncome: 0, prevIncome: 0, prevTds: 0, status: 'Draft',
});
/** Deductions under the old regime (and employer NPS in both), with the legal caps. */
export function deductions(cfg: Rec, decl: Decl, regime: 'New' | 'Old', p: { annualBasic: number; annualHra: number; epfAnnual: number; ptAnnual: number }) {
  const L = cfg.limits; const out: Record<string, number> = {};
  const nps = Math.min(Number(decl.employerNps || 0), p.annualBasic * (regime === 'New' ? Number(L.npsEmployerNew) : Number(L.npsEmployerOld)) / 100);
  out['Employer NPS (80CCD(2))'] = R(nps);
  if (regime === 'Old') {
    const c = decl.sec80C || {}; const c80 = Math.min(Number(L.c80), R(['ppf', 'elss', 'lic', 'nsc', 'tuition', 'homeLoanPrincipal', 'other'].reduce((a, k) => a + Number(c[k] || 0), 0) + p.epfAnnual));
    out['80C (incl. EPF)'] = c80;
    out['80CCD(1B) NPS'] = Math.min(Number(L.nps1b), Number(decl.sec80CCD1B || 0));
    const d = decl.sec80D || {}; out['80D medical insurance'] = Math.min(d.selfSenior ? Number(L.dSelfSenior) : Number(L.dSelf), Number(d.self || 0)) + Math.min(d.parentsSenior ? Number(L.dParentsSenior) : Number(L.dParents), Number(d.parents || 0));
    out['Home loan interest (24b)'] = Math.min(Number(L.homeLoan), Number(decl.homeLoanInterest || 0));
    out['Education loan interest (80E)'] = Number(decl.eduLoanInterest || 0);
    const rent = Number(decl.rentPaid || 0);
    out['HRA exemption'] = rent > 0 ? Math.max(0, R(Math.min(p.annualHra, rent - 0.1 * p.annualBasic, p.annualBasic * (decl.metroCity ? Number(L.hraMetro) : Number(L.hraNonMetro)) / 100))) : 0;
    out['Professional Tax'] = p.ptAnnual;
  }
  return out;
}
/** TDS of the month: tax of the whole year on the projected income, less tax already deducted, spread over the months left. */
export function tdsFor(cfg: Rec, decl: Decl | undefined, p: { currentGross: number; contractGross: number; ytdGross: number; ytdTds: number; monthsLeft: number; annualBasic: number; annualHra: number; epfAnnual: number; ptAnnual: number }) {
  const dc = decl || emptyDecl('', ''); const regime: 'New' | 'Old' = dc.regime === 'Old' ? 'Old' : 'New';
  const gross = p.ytdGross + p.currentGross + Math.max(0, p.monthsLeft - 1) * p.contractGross + Number(dc.prevIncome || 0) + Number(dc.otherIncome || 0);
  const std = Number((regime === 'New' ? cfg.new : cfg.old).std);
  const ded = deductions(cfg, dc, regime, p); const dedTotal = Object.values(ded).reduce((a, b) => a + b, 0);
  const taxable = Math.max(0, gross - std - dedTotal);
  const t = incomeTax(cfg, regime, taxable);
  const paid = p.ytdTds + Number(dc.prevTds || 0);
  const tds = Math.max(0, R((t.total - paid) / Math.max(1, p.monthsLeft)));
  return { regime, projectedGross: R(gross), standardDeduction: std, deductions: ded, taxable: R(taxable), ...t, taxPaid: paid, monthsLeft: p.monthsLeft, tds };
}

// ================================================================ salary calculation of one employee for a month
export type Adjust = { otherEarning?: number; otherDeduction?: number; remarks?: string };
export function payslipFor(d: HrDb, empId: string, ym: string, adj: Adjust = {}, excludeRunId?: string) {
  const s = d.settings; const emp = must(byId(d.employees, empId), 'Employee'); const a = assignmentFor(d, empId, ym);
  if (!a) throw new HrError(`${fullName(emp)} has no salary structure assignment`);
  const st = must(byId(d.salaryStructures, a.structureId), 'Salary structure');
  const att = monthSummary(d, emp, ym);
  const mDays = daysInMonth(ym);
  const paidDays = Math.min(mDays, att.paidDays);
  const full = structureAmounts(st.lines, a.monthlyGross);
  const earnings = full.map((x) => ({ ...x, full: x.amount, amount: R(x.amount * paidDays / mDays) }));
  const otherEarning = R(Number(adj.otherEarning || 0));
  const earnedGross = earnings.reduce((x, y) => x + y.amount, 0) + otherEarning;
  const pfWage = earnings.filter((x) => x.pfWage).reduce((x, y) => x + y.amount, 0);
  const epf = epfFor(s, pfWage, a as any, ym);
  const esi = esiFor(s, a.monthlyGross, earnedGross, a as any);
  const gender = emp.gender || 'Male';
  const pt = ptFor(s, a.ptState, gender, earnedGross, ym);
  const lwf = lwfFor(s, a.lwfState, ym);
  // income tax
  const fy = fyOf(`${ym}-01`); const startYear = fyStartYear(ym);
  const monthsLeft = (12 - ((Number(ym.slice(5, 7)) - 4 + 12) % 12));
  let ytdGross = 0, ytdTds = 0;
  for (let i = 0; i < 12 - monthsLeft; i++) {
    const m = addMonths(`${startYear}-04`, i);
    const prev = d.runs.find((r) => r.month === m && r.id !== excludeRunId && ['Approved', 'Paid'].includes(r.status));
    const line = prev?.lines.find((l: Rec) => l.employeeId === empId && !l.skipped);
    if (line) { ytdGross += line.grossEarned; ytdTds += Number(line.tax?.tds) || 0; }
    else if (emp.doj && emp.doj <= `${m}-31`) { const pa = assignmentFor(d, empId, m) || a; ytdGross += pa.monthlyGross; } // month before payroll started in the system: assume full gross
  }
  const basicFull = full.find((x) => x.code === 'BASIC')?.amount || 0; const hraFull = full.find((x) => x.code === 'HRA')?.amount || 0;
  const epfAnnual = (epf.employee + epf.vpf) * 12; const ptAnnual = Array.from({ length: 12 }, (_, i) => ptFor(s, a.ptState, gender, a.monthlyGross, addMonths(`${startYear}-04`, i))).reduce((x, y) => x + y, 0);
  const decl = d.declarations.find((x) => x.employeeId === empId && x.fy === fy && x.status !== 'Rejected');
  const effDecl = decl && ['Submitted', 'Verified'].includes(decl.status) ? decl : undefined; // an unsubmitted draft is not used
  const tax = tdsFor(s.tds, effDecl, { currentGross: earnedGross, contractGross: a.monthlyGross, ytdGross, ytdTds, monthsLeft, annualBasic: basicFull * 12, annualHra: hraFull * 12, epfAnnual, ptAnnual });
  const otherDeduction = R(Number(adj.otherDeduction || 0));
  const deductionsList = [
    ...(epf.applicable ? [{ code: 'EPF', name: 'Employee EPF', amount: epf.employee }, ...(epf.vpf ? [{ code: 'VPF', name: 'Voluntary PF', amount: epf.vpf }] : [])] : []),
    ...(esi.applicable ? [{ code: 'ESI', name: 'Employee ESI', amount: esi.employee }] : []),
    ...(pt ? [{ code: 'PT', name: 'Professional Tax', amount: pt }] : []),
    ...(lwf.employee ? [{ code: 'LWF', name: 'Labour Welfare Fund', amount: lwf.employee }] : []),
    ...(tax.tds ? [{ code: 'TDS', name: `Income Tax (TDS, ${tax.regime} regime)`, amount: tax.tds }] : []),
    ...(otherDeduction ? [{ code: 'OTHER', name: 'Other deduction (advance / loan)', amount: otherDeduction }] : []),
  ];
  const totalDeductions = deductionsList.reduce((x, y) => x + y.amount, 0);
  const net = earnedGross - totalDeductions;
  if (net < 0) throw new HrError(`${fullName(emp)}: deductions (Rs. ${totalDeductions}) are more than the earnings (Rs. ${earnedGross})`);
  const employerCost = earnedGross + epf.employerTotal + esi.employer + lwf.employer;
  return {
    employeeId: empId, code: emp.code, name: fullName(emp), assignmentId: a.id, structureId: st.id, monthlyGross: a.monthlyGross, monthDays: mDays, paidDays, lopDays: R((mDays - paidDays) * 100) / 100,
    attendance: { present: att.present, absent: att.absent, half: att.half, leave: att.leave, lwp: att.lwp, holiday: att.holiday, weekOff: att.weekOff },
    earnings, otherEarning, grossEarned: earnedGross, epf, esi, pt, lwf, tax, deductions: deductionsList, otherDeduction, totalDeductions, net,
    employerEpf: epf.employerTotal, employerEsi: esi.employer, employerLwf: lwf.employer, employerCost, adj: { ...adj }, skipped: false,
  };
}

// ================================================================ employee tax declaration
export function validateDecl(x: Decl) {
  const e: Record<string, string> = {}; const n = (v: any) => Number(v || 0);
  if (!['New', 'Old'].includes(x.regime)) e.regime = 'Choose the tax regime';
  const fields: [string, number][] = [['Rent paid', n(x.rentPaid)], ['80CCD(1B)', n(x.sec80CCD1B)], ['Employer NPS', n(x.employerNps)], ['Home loan interest', n(x.homeLoanInterest)], ['Education loan interest', n(x.eduLoanInterest)], ['Other income', n(x.otherIncome)], ['Previous employer income', n(x.prevIncome)], ['Previous employer TDS', n(x.prevTds)],
    ...Object.entries(x.sec80C || {}).map(([k, v]) => [`80C ${k}`, n(v)] as [string, number]), ['80D self', n(x.sec80D?.self)], ['80D parents', n(x.sec80D?.parents)]];
  const bad = fields.find(([, v]) => !(v >= 0) || !Number.isFinite(v)); if (bad) e.amounts = `${bad[0]}: enter an amount of 0 or more`;
  if (n(x.rentPaid) > 100000 && !/^[A-Z]{5}\d{4}[A-Z]$/.test(String(x.landlordPan || '').trim().toUpperCase())) e.landlordPan = 'Landlord PAN is needed when yearly rent is above Rs. 1,00,000';
  if (n(x.prevTds) > n(x.prevIncome)) e.prevTds = 'Previous employer TDS cannot be more than the income';
  return e;
}
export function saveDeclaration(x: Decl, user: Actor, submit: boolean) {
  return commit((d) => {
    must(byId(d.employees, x.employeeId), 'Employee');
    const errs = validateDecl(x); const k = Object.keys(errs); if (k.length) throw new HrError(errs[k[0]]);
    const cur = d.declarations.find((y) => y.employeeId === x.employeeId && y.fy === x.fy);
    if (cur && cur.status === 'Verified') throw new HrError('A verified declaration cannot be changed. Ask the payroll team to reopen it.');
    const rec = { ...(cur || {}), ...x, id: cur?.id || uid('dec'), status: submit ? 'Submitted' : 'Draft', submittedAt: submit ? nowIso() : cur?.submittedAt, updatedAt: nowIso(), updatedBy: actorName(user), log: cur?.log || [] };
    logTo(rec, user, submit ? 'Submitted' : 'Saved as draft', `${x.regime} regime`);
    if (cur) Object.assign(cur, rec); else d.declarations.push(rec); return rec;
  });
}
export function decideDeclaration(id: string, decision: 'Verify' | 'Reject' | 'Reopen', user: Actor, remarks: string) {
  return commit((d) => {
    const x = must(byId(d.declarations, id), 'Declaration');
    if (decision === 'Reopen') { if (x.status !== 'Verified') throw new HrError('Only a verified declaration can be reopened'); if (blank(remarks)) throw new HrError('Give the reason'); x.status = 'Draft'; logTo(x, user, 'Reopened', remarks); return x; }
    if (x.status !== 'Submitted') throw new HrError(`This declaration is ${x.status}`);
    if (decision === 'Reject' && blank(remarks)) throw new HrError('Give the reason for rejecting');
    x.status = decision === 'Verify' ? 'Verified' : 'Rejected'; x.verifiedBy = actorName(user); x.verifiedAt = nowIso(); x.verifyRemarks = String(remarks || '').trim();
    logTo(x, user, decision === 'Verify' ? 'Verified (proofs checked)' : 'Rejected', remarks); return x;
  });
}

// ================================================================ payroll run: draft -> calculated -> verified -> approved -> paid
export const RUN_FLOW = ['Draft', 'Calculated', 'Verified', 'Approved', 'Paid'];
const runTotals = (lines: Rec[]) => {
  const ok = lines.filter((l) => !l.skipped); const sum = (f: (l: Rec) => number) => R(ok.reduce((a, l) => a + f(l), 0) * 100) / 100;
  return { employees: ok.length, skipped: lines.length - ok.length, gross: sum((l) => l.grossEarned), epfEe: sum((l) => l.epf.employee + l.epf.vpf), epfEr: sum((l) => l.employerEpf), esiEe: sum((l) => l.esi.employee), esiEr: sum((l) => l.employerEsi), pt: sum((l) => l.pt),
    lwfEe: sum((l) => l.lwf.employee), lwfEr: sum((l) => l.employerLwf), tds: sum((l) => l.tax.tds), otherDed: sum((l) => l.otherDeduction), deductions: sum((l) => l.totalDeductions), net: sum((l) => l.net), cost: sum((l) => l.employerCost) };
};
export function createRun(month: string, user: Actor) {
  return commit((d) => {
    if (!/^\d{4}-\d{2}$/.test(month)) throw new HrError('Choose the payroll month');
    if (month >= today().slice(0, 7)) { const last = `${month}-${String(daysInMonth(month)).padStart(2, '0')}`; if (today() < last) throw new HrError('Payroll can be run only after the month is over'); }
    if (!lockOf(d, month)) throw new HrError(`Lock the attendance of ${month} first (Shift & Attendance -> Attendance)`);
    const live = d.runs.find((r) => r.month === month && r.status !== 'Cancelled'); if (live) throw new HrError(`Payroll for ${month} already exists (${live.no}, ${live.status})`);
    const later = d.runs.find((r) => r.month > month && r.status !== 'Cancelled'); if (later) throw new HrError(`Payroll for a later month (${later.month}) already exists. Months must be run in order.`);
    const prevM = addMonths(month, -1); const prev = d.runs.find((r) => r.month === prevM && r.status !== 'Cancelled');
    if (prev && !['Approved', 'Paid'].includes(prev.status) && monthOf(`${prevM}-01`) >= `${fyStartYear(month)}-04`) throw new HrError(`Finish payroll for ${prevM} first (${prev.no} is ${prev.status}); tax is worked out month by month`);
    const r = { id: uid('run'), no: docNo(d, 'PAY', `${month}-01`), month, status: 'Draft', lines: [], totals: runTotals([]), createdAt: nowIso(), createdBy: actorName(user), log: [] };
    logTo(r, user, 'Created', month); d.runs.push(r); return r;
  });
}
export function calculateRun(id: string, user: Actor) {
  return commit((d) => {
    const r = must(byId(d.runs, id), 'Payroll run');
    if (!['Draft', 'Calculated'].includes(r.status)) throw new HrError(`Payroll ${r.no} is ${r.status} and cannot be recalculated`);
    if (!lockOf(d, r.month)) throw new HrError(`Attendance of ${r.month} is not locked`);
    const adjByEmp: Record<string, Adjust> = {}; for (const l of r.lines) adjByEmp[l.employeeId] = l.adj || {};
    const lines: Rec[] = [];
    for (const e of activeInMonth(d, r.month)) {
      const a = assignmentFor(d, e.id, r.month);
      if (!a) { lines.push({ employeeId: e.id, code: e.code, name: fullName(e), skipped: true, skipReason: 'No salary structure assignment', grossEarned: 0, net: 0, adj: {} }); continue; }
      lines.push(payslipFor(d, e.id, r.month, adjByEmp[e.id], r.id));
    }
    r.lines = lines; r.totals = runTotals(lines); r.status = 'Calculated'; r.calculatedAt = nowIso(); r.calculatedBy = actorName(user);
    logTo(r, user, 'Calculated', `${r.totals.employees} employees, net Rs. ${r.totals.net}`); return r;
  });
}
export function adjustLine(id: string, empId: string, adj: Adjust, user: Actor) {
  return commit((d) => {
    const r = must(byId(d.runs, id), 'Payroll run'); if (!['Draft', 'Calculated'].includes(r.status)) throw new HrError(`Payroll ${r.no} is ${r.status}; adjustments are closed`);
    for (const k of ['otherEarning', 'otherDeduction'] as const) if (adj[k] !== undefined && !(Number(adj[k]) >= 0)) throw new HrError('Amounts must be 0 or more');
    const l = r.lines.find((x: Rec) => x.employeeId === empId); if (!l || l.skipped) throw new HrError('This employee is not in the payroll');
    if ((Number(adj.otherEarning || 0) > 0 || Number(adj.otherDeduction || 0) > 0) && blank(adj.remarks)) throw new HrError('Give the reason for the adjustment');
    const i = r.lines.indexOf(l); r.lines[i] = payslipFor(d, empId, r.month, adj, r.id); r.totals = runTotals(r.lines); r.status = 'Calculated';
    logTo(r, user, 'Adjustment', `${l.code}: earning ${adj.otherEarning || 0}, deduction ${adj.otherDeduction || 0} (${adj.remarks})`); return r;
  });
}
export function verifyRun(id: string, user: Actor, remarks: string) {
  return commit((d) => {
    const r = must(byId(d.runs, id), 'Payroll run'); if (r.status !== 'Calculated') throw new HrError(`Payroll ${r.no} is ${r.status}; only a calculated payroll can be verified`);
    const sk = r.lines.filter((l: Rec) => l.skipped); if (sk.length && blank(remarks)) throw new HrError(`${sk.length} employee(s) have no salary assignment and are left out. Write remarks to verify anyway.`);
    if (r.calculatedBy === actorName(user) && user?.role !== 'HR Admin') throw new HrError('The person who calculated the payroll cannot verify it');
    r.status = 'Verified'; r.verifiedBy = actorName(user); r.verifiedAt = nowIso(); logTo(r, user, 'Verified', remarks); return r;
  });
}
export function approveRun(id: string, user: Actor, remarks: string) {
  return commit((d) => {
    const r = must(byId(d.runs, id), 'Payroll run'); if (r.status !== 'Verified') throw new HrError(`Payroll ${r.no} is ${r.status}; only a verified payroll can be approved`);
    if ((r.calculatedBy === actorName(user) || r.verifiedBy === actorName(user)) && user?.role !== 'HR Admin') throw new HrError('The person who calculated or verified the payroll cannot approve it');
    r.status = 'Approved'; r.approvedBy = actorName(user); r.approvedAt = nowIso(); logTo(r, user, 'Approved', remarks);
    for (const l of r.lines) if (!l.skipped) l.slipNo = `SLP/${r.month}/${l.code}`; return r;
  });
}
export function sendBack(id: string, user: Actor, reason: string) {
  return commit((d) => {
    const r = must(byId(d.runs, id), 'Payroll run'); if (!['Verified', 'Calculated'].includes(r.status)) throw new HrError(`Payroll ${r.no} is ${r.status}`); if (blank(reason)) throw new HrError('Give the reason');
    r.status = 'Draft'; logTo(r, user, 'Sent back for correction', reason); return r;
  });
}
export function payRun(id: string, user: Actor, f: { date: string; reference: string }) {
  return commit((d) => {
    const r = must(byId(d.runs, id), 'Payroll run'); if (r.status !== 'Approved') throw new HrError(`Payroll ${r.no} is ${r.status}; only an approved payroll can be paid`);
    if (!f.date || f.date > today()) throw new HrError('Payment date cannot be in the future'); if (blank(f.reference)) throw new HrError('Enter the bank batch / UTR reference');
    r.status = 'Paid'; r.paidAt = f.date; r.paymentRef = String(f.reference).trim(); r.paidBy = actorName(user); logTo(r, user, 'Paid', `${f.reference} on ${f.date}`); return r;
  });
}
export function cancelRun(id: string, user: Actor, reason: string) {
  return commit((d) => {
    const r = must(byId(d.runs, id), 'Payroll run'); if (r.status === 'Paid') throw new HrError('A paid payroll cannot be cancelled'); if (r.status === 'Cancelled') throw new HrError('Already cancelled'); if (blank(reason)) throw new HrError('Give the reason');
    if (d.runs.some((x) => x.status !== 'Cancelled' && x.month > r.month && x.month <= addMonths(`${fyStartYear(r.month)}-04`, 11))) throw new HrError('A later month of this year is already processed. Cancel that first.');
    r.status = 'Cancelled'; logTo(r, user, 'Cancelled', reason); return r;
  });
}

// ================================================================ statutory reports (built from an approved or paid run)
export type Report = { title: string; header: string[]; rows: (string | number)[][]; totals?: (string | number)[] };
const live = (r: Rec) => r.lines.filter((l: Rec) => !l.skipped);
export function pfReport(d: HrDb, r: Rec): Report {
  const rows = live(r).filter((l: Rec) => l.epf.applicable).map((l: Rec) => { const a = byId(d.payAssign, l.assignmentId); return [a?.uan || '', l.name, l.grossEarned, l.epf.epfWage, l.epf.epsWage, l.epf.edliWage, l.epf.employee + l.epf.vpf, l.epf.eps, l.epf.epfEr, R(l.lopDays)]; });
  const sum = (i: number) => rows.reduce((a, x) => a + Number(x[i]), 0);
  return { title: `EPF contribution (ECR) · ${r.month}`, header: ['UAN', 'Member name', 'Gross wages', 'EPF wages', 'EPS wages', 'EDLI wages', 'EPF (EE incl. VPF)', 'EPS (ER 8.33%)', 'EPF diff (ER 3.67%)', 'NCP days'], rows, totals: ['Total', '', sum(2), sum(3), sum(4), sum(5), sum(6), sum(7), sum(8), sum(9)] };
}
export function esiReport(d: HrDb, r: Rec): Report {
  const rows = live(r).filter((l: Rec) => l.esi.applicable).map((l: Rec) => { const a = byId(d.payAssign, l.assignmentId); return [a?.esiNo || '', l.name, R(l.paidDays), l.esi.wages, l.esi.employee, l.esi.employer, l.esi.employee + l.esi.employer]; });
  const sum = (i: number) => rows.reduce((a, x) => a + Number(x[i]), 0);
  return { title: `ESI contribution · ${r.month}`, header: ['IP number', 'IP name', 'Days worked', 'Wages', 'Employee 0.75%', 'Employer 3.25%', 'Total'], rows, totals: ['Total', '', '', sum(3), sum(4), sum(5), sum(6)] };
}
export function ptReport(d: HrDb, r: Rec): Report {
  const rows = live(r).filter((l: Rec) => l.pt > 0).map((l: Rec) => { const a = byId(d.payAssign, l.assignmentId); return [a?.ptState || '', l.code, l.name, l.grossEarned, l.pt]; }).sort((x: any, y: any) => String(x[0]).localeCompare(String(y[0])));
  return { title: `Professional Tax · ${r.month}`, header: ['State', 'Emp code', 'Employee', 'Gross', 'PT deducted'], rows, totals: ['Total', '', '', rows.reduce((a: number, x: any) => a + Number(x[3]), 0), rows.reduce((a: number, x: any) => a + Number(x[4]), 0)] };
}
export function lwfReport(d: HrDb, r: Rec): Report {
  const rows = live(r).filter((l: Rec) => l.lwf.employee || l.employerLwf).map((l: Rec) => { const a = byId(d.payAssign, l.assignmentId); return [a?.lwfState || '', l.code, l.name, l.lwf.employee, l.employerLwf, l.lwf.employee + l.employerLwf]; });
  return { title: `Labour Welfare Fund · ${r.month}`, header: ['State', 'Emp code', 'Employee', 'Employee share', 'Employer share', 'Total'], rows, totals: ['Total', '', '', rows.reduce((a: number, x: any) => a + Number(x[3]), 0), rows.reduce((a: number, x: any) => a + Number(x[4]), 0), rows.reduce((a: number, x: any) => a + Number(x[5]), 0)] };
}
export function bankReport(d: HrDb, r: Rec): Report {
  const rows = live(r).filter((l: Rec) => l.net > 0).map((l: Rec) => { const a = byId(d.payAssign, l.assignmentId); return [l.code, a?.holder || l.name, a?.bankName || '', a?.accountNo || '', a?.ifsc || '', l.net, `Salary ${r.month}`]; });
  return { title: `Bank mandate (salary transfer) · ${r.month}`, header: ['Emp code', 'Beneficiary', 'Bank', 'Account number', 'IFSC', 'Net amount', 'Narration'], rows, totals: ['Total', '', '', '', '', rows.reduce((a: number, x: any) => a + Number(x[5]), 0), ''] };
}
export function tdsReport(d: HrDb, r: Rec): Report {
  const rows = live(r).map((l: Rec) => { const a = byId(d.payAssign, l.assignmentId); return [a?.pan || '', l.code, l.name, l.tax.regime, l.tax.projectedGross, l.tax.taxable, l.tax.total, l.tax.tds]; });
  return { title: `Income tax (TDS on salary, 24Q) · ${r.month}`, header: ['PAN', 'Emp code', 'Employee', 'Regime', 'Projected annual income', 'Taxable income', 'Annual tax', 'TDS this month'], rows, totals: ['Total', '', '', '', '', '', '', rows.reduce((a: number, x: any) => a + Number(x[7]), 0)] };
}
export const REPORTS: [string, string, (d: HrDb, r: Rec) => Report][] = [
  ['pf', 'PF (EPF / ECR)', pfReport], ['esi', 'ESI', esiReport], ['pt', 'Professional Tax', ptReport], ['lwf', 'LWF', lwfReport], ['tds', 'Income Tax (TDS)', tdsReport], ['bank', 'Bank Mandate', bankReport],
];

// ================================================================ payroll settings (India Payroll)
export function saveSettings(patch: Rec, user: Actor, note: string) {
  return commit((d) => {
    const s = patch;
    const pct = (v: any, lo: number, hi: number, label: string) => { if (!(Number(v) >= lo && Number(v) <= hi)) throw new HrError(`${label} must be between ${lo} and ${hi}`); };
    if (s.epf) { pct(s.epf.employeePct, 0, 30, 'Employee EPF %'); pct(s.epf.epsPct, 0, 12, 'EPS %'); pct(s.epf.edliPct, 0, 5, 'EDLI %'); pct(s.epf.adminPct, 0, 5, 'Admin charges %'); if (!(Number(s.epf.wageCeiling) > 0)) throw new HrError('EPF wage ceiling must be above 0'); if (Number(s.epf.epsPct) > Number(s.epf.employeePct)) throw new HrError('EPS % cannot be more than the employer EPF %'); }
    if (s.esi) { pct(s.esi.employeePct, 0, 10, 'Employee ESI %'); pct(s.esi.employerPct, 0, 10, 'Employer ESI %'); if (!(Number(s.esi.wageCeiling) > 0)) throw new HrError('ESI wage ceiling must be above 0'); }
    if (s.establishment) { const e = s.establishment; if (e.pan && !/^[A-Z]{5}\d{4}[A-Z]$/.test(String(e.pan).toUpperCase())) throw new HrError('Establishment PAN must look like ABCDE1234F'); if (e.tan && !/^[A-Z]{4}\d{5}[A-Z]$/.test(String(e.tan).toUpperCase())) throw new HrError('TAN must look like ABCD12345E'); if (blank(e.name)) throw new HrError('Establishment name is required'); }
    if (d.runs.some((r) => ['Verified', 'Approved'].includes(r.status))) throw new HrError('A payroll is waiting for approval or payment. Change the settings after it is paid.');
    Object.assign(d.settings, JSON.parse(JSON.stringify(s))); audit(d, 'payroll settings', 'india', 'Updated', user, note); return d.settings;
  });
}
export const fmtMonth = (ym: string) => new Date(`${ym}-01T00:00:00`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
export { isWhole };
