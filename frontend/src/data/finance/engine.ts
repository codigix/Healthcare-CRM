/**
 * Billing & Financial Management: every rule of the module in one place, so all 14 pages behave the same.
 *
 * The workflow this module implements, end to end:
 *   Service / Consultation -> Charge Generation -> Bill Creation -> Advance / Payment -> Discount Approval (if required)
 *   -> Final Invoice -> Payment Settlement -> Receipt -> Financial Reports
 *
 * Where the data comes from (all read-only, nothing in another module is written to):
 *   charges       db.services + db.tariffs (charge master, price per payer type)
 *   consultation  db.appointments (the doctor's fee for a completed or checked-in visit)
 *   tests          db.diagnosticOrders (laboratory and radiology)
 *   bed charges   db.admissions + bedStays() (bed-by-bed stay built from the bed transfers)
 *   pharmacy      the pharmacy module's own bills (posted to the in-patient bill, or already paid at the counter)
 *
 * Everything this module creates (bills, receipts, advances, refunds, discounts, claims, payables, expenses,
 * accounts, bank entries and the double-entry vouchers) is kept in the finance JSON store.
 */
import { getDb, type Db, type Row } from '../db';
import { patientLabel } from '../consultation';
import { isWalkIn } from '../receptionActions';
import { bedStays, billEstimate, losDays } from '../ipd';
import { otRoomList } from '../otIcu';
import { localDate } from '../slots';
import { getPh } from '../pharmacy/store';
import { FinError, finCommit, finNo, finUid, getFin, nowIso, today, type FRec, type FinDb } from './store';

export type FinUser = { name: string; role: string; department?: string };
export const actorName = (u: FinUser) => u.name;

// ================================================================ constants

export const PAY_MODES = ['Cash', 'Card', 'UPI', 'Net Banking', 'Cheque', 'NEFT / RTGS', 'Insurance / TPA', 'Corporate Credit'];
export const CASH_MODES = ['Cash'];
export const PAYER_TYPES = ['General', 'Insurance / TPA', 'Corporate', 'Government Scheme'];
export const SERVICE_CATEGORIES = ['Consultation', 'Laboratory', 'Radiology', 'Procedure', 'Room', 'OT Room', 'Pharmacy', 'Package', 'Other'];
/** Healthcare services by a clinical establishment are exempt from GST; only non-clinical supplies are taxed. */
export const GST_DEFAULT: Record<string, number> = { Consultation: 0, Laboratory: 0, Radiology: 0, Procedure: 0, Room: 0, 'OT Room': 0, Package: 0, Pharmacy: 12, Other: 18 };
export const GST_RATES = [0, 5, 12, 18, 28];
/** A discount above this percentage cannot be given at the counter: it needs an approval. */
export const DISCOUNT_LIMIT = 10;
export const DISCOUNT_REASONS = ['Senior citizen', 'Staff / dependant', 'Hospital scheme', 'Camp / corporate tie-up', 'Financial hardship', 'Management decision'];
export const REFUND_REASONS = ['Service not availed', 'Duplicate payment', 'Excess advance collected', 'Bill revised downwards', 'Procedure cancelled', 'Patient discharged / LAMA'];
export const CLAIM_STAGES = ['Pre-Auth Pending', 'Pre-Auth Approved', 'Submitted', 'Query Raised', 'Approved', 'Settled', 'Rejected'];
export const EXPENSE_HEADS = ['Salaries & Wages', 'Electricity & Water', 'Housekeeping', 'Security Services', 'Repairs & Maintenance', 'Medical Consumables', 'Printing & Stationery', 'Rent & Rates', 'Telephone & Internet', 'Travel & Conveyance', 'Professional Fees', 'Bank Charges', 'Biomedical Waste Disposal', 'Marketing', 'Other Expenses'];

/** Chart of accounts used by the vouchers this module posts. */
export const COA: { code: string; name: string; type: 'Asset' | 'Liability' | 'Income' | 'Expense' }[] = [
  { code: '1000', name: 'Cash in Hand', type: 'Asset' },
  { code: '1010', name: 'Bank Accounts', type: 'Asset' },
  { code: '1100', name: 'Patient Receivables', type: 'Asset' },
  { code: '1110', name: 'Insurance / TPA Receivables', type: 'Asset' },
  { code: '1200', name: 'Patient Advances', type: 'Liability' },
  { code: '2000', name: 'Sundry Creditors', type: 'Liability' },
  { code: '2100', name: 'GST Payable', type: 'Liability' },
  { code: '2200', name: 'Refunds Payable', type: 'Liability' },
  { code: '3000', name: 'Hospital Revenue', type: 'Income' },
  { code: '4000', name: 'Operating Expenses', type: 'Expense' },
  { code: '4100', name: 'Claim Deductions Written Off', type: 'Expense' },
];
export const acc = (code: string) => COA.find((a) => a.code === code)!;
const AC = { cash: '1000', bank: '1010', ar: '1100', arIns: '1110', adv: '1200', ap: '2000', gst: '2100', refund: '2200', revenue: '3000', expense: '4000', writeOff: '4100' };

// ================================================================ small helpers
export const money = (n: any) => Math.round((Number(n) || 0) * 100) / 100;
export const num = (n: any) => (Number.isFinite(Number(n)) ? Number(n) : 0);
export const patientName = (db: Db, id: string) => patientLabel(db, id) || '-';
export const staffName = (db: Db, id: string) => db.staff.find((s) => s.id === id)?.name || '-';
export const daysOld = (date: string) => Math.max(0, Math.floor((new Date(today()).getTime() - new Date(date).getTime()) / 86400000));
export { FinError };

const audit = (d: FinDb, user: FinUser, area: string, action: string, ref: string, note: string) => {
  d.audit.push({ id: finUid('fau'), at: nowIso(), area, action, ref, note, by: actorName(user), role: user.role });
};
const logLine = (user: FinUser, action: string, note = '') => ({ at: nowIso(), action, note, by: actorName(user), role: user.role });
const need = (ok: any, message: string) => { if (!ok) throw new FinError(message); };

/** The price of a service for a payer type, from the tariff master (falls back to any active tariff). */
export function tariffPrice(db: Db, serviceId: string, payerType: string): number {
  // latest price in force (same rule as the Charge / Lab / Radiology Masters show): newest effective date first, future dates last
  const today = new Date().toISOString().slice(0, 10);
  const rows = db.tariffs.filter((t) => t.serviceId === serviceId && t.status !== 'Inactive')
    .sort((a, b) => Number(String(a.effectiveFrom || '') > today) - Number(String(b.effectiveFrom || '') > today) || String(b.effectiveFrom || '').localeCompare(String(a.effectiveFrom || '')));
  const exact = rows.find((t) => t.payerType === payerType);
  return num((exact || rows[0])?.price);
}
/** Services that can be billed, with the price for this payer type. */
export const billableServices = (db: Db, payerType: string): (Row & { price: number })[] => db.services.filter((s) => s.status !== 'Inactive')
  .map((s) => ({ ...s, price: tariffPrice(db, s.id, payerType) }));

// ================================================================ charge generation
export type ChargeLine = { key: string; serviceId: string; name: string; category: string; qty: number; rate: number; gstPct: number; source: string; notes: string; ref?: string };
const chargeKey = (p: string) => `${p}-${Math.random().toString(36).slice(2, 7)}`;
export const emptyCharge = (): ChargeLine => ({ key: chargeKey('new'), serviceId: '', name: '', category: 'Other', qty: 1, rate: 0, gstPct: 0, source: 'Manual', notes: '' });

const consultationService = (db: Db, departmentId: string) => db.services.find((s) => s.category === 'Consultation' && s.departmentId === departmentId) || db.services.find((s) => s.category === 'Consultation');
const testService = (db: Db, testName: string, category: string) => {
  const n = String(testName || '').toLowerCase();
  // Exact name first, so "Blood sugar (post meal)" is not matched to "Blood sugar (fasting)".
  return db.services.find((s) => s.category === category && String(s.name).trim().toLowerCase() === n.trim())
    || db.services.find((s) => s.category === category && n.includes(String(s.name).toLowerCase().split('(')[0].trim().toLowerCase()))
    || db.services.find((s) => s.category === category && n.includes(String(s.name).toLowerCase().slice(0, 8)))
    || db.services.find((s) => s.category === category);
};

/**
 * The entries billed as one visit, newest first: walk-ins of one patient with one doctor on one day. Writing a prescription after the
 * visit was completed records a second walk-in, which is not a second consultation fee. Any other appointment stands alone.
 */
export function sameVisit(db: Db, a: Row): Row[] {
  const counts = (x: Row) => isWalkIn(x) && !['Cancelled', 'No-show'].includes(x.status);
  if (!counts(a)) return [a];
  // A walk-in after a discharge starts a new round of care, also on the same day with the same doctor.
  const stays = (x: Row) => db.admissions.filter((s) => s.patientId === x.patientId && s.status === 'Discharged' && s.dischargedAt && String(s.dischargedAt) <= String(x.checkedInAt || x.createdAt)).length;
  return db.appointments.filter((x) => counts(x) && x.patientId === a.patientId && x.doctorId === a.doctorId && x.date === a.date && stays(x) === stays(a))
    .sort((x, y) => String(y.checkedInAt || y.createdAt).localeCompare(String(x.checkedInAt || x.createdAt)));
}

/** The visits of a patient that can still be billed. A visit already on a bill is left out, unless a test was added to it afterwards. */
export function visitsToBill(db: Db, patientId: string): Row[] {
  const bills = getFin().bills.filter((b) => b.status !== 'Cancelled');
  return db.appointments.filter((a) => {
    if (a.patientId !== patientId) return false;
    const group = sameVisit(db, a); if (group[0].id !== a.id) return false;
    const billed = bills.some((b) => group.some((x) => b.appointmentId === x.id || (b.lines || []).some((l: FRec) => l.ref === `apt:${x.id}`)));
    return !billed || chargeSuggestions(db, { patientId, type: 'OPD', appointmentId: a.id, payerType: 'General' }).some((l) => String(l.ref).startsWith('dx:'));
  });
}

/**
 * Charges the hospital has already earned for this patient and has not billed yet: the consultation fee of the
 * visit, every completed laboratory and radiology order, the bed charges of the stay, and the pharmacy bills
 * posted to the in-patient bill. The billing user can add, change or remove any line before saving.
 * `billId`: the draft being edited; its own charges do not count as billed elsewhere.
 */
export function chargeSuggestions(db: Db, o: { patientId: string; type: 'OPD' | 'IPD'; appointmentId?: string; admissionId?: string; payerType: string; billId?: string }): ChargeLine[] {
  const out: ChargeLine[] = [];
  const bills = getFin().bills.filter((b) => b.status !== 'Cancelled' && b.id !== o.billId);
  const billedRefs = new Set(bills.flatMap((b) => b.lines.map((l: FRec) => String(l.ref || ''))).filter(Boolean));
  const push = (l: Omit<ChargeLine, 'key'>) => { if (l.ref && billedRefs.has(l.ref)) return; out.push({ ...l, key: chargeKey('sug') }); };

  const apt = o.type === 'OPD' ? db.appointments.find((a) => a.id === o.appointmentId) : undefined;
  const visit = apt ? sameVisit(db, apt).map((a) => String(a.id)) : [];
  if (o.type === 'OPD') {
    if (apt && !visit.some((id) => billedRefs.has(`apt:${id}`))) {
      const svc = consultationService(db, String(apt.departmentId));
      const doc = db.staff.find((s) => s.id === apt.doctorId);
      const rate = num(doc?.consultationFee) || num(apt.fee) || (svc ? tariffPrice(db, svc.id, o.payerType) : 0);
      push({ serviceId: svc?.id || '', name: svc?.name || 'OPD Consultation', category: 'Consultation', qty: 1, rate, gstPct: 0, source: `Visit ${apt.date} ${apt.time}`, notes: `Dr. ${staffName(db, String(apt.doctorId))}`, ref: `apt:${apt.id}` });
    }
    // Pharmacy bills of this patient that are still unpaid (dispensed in the pharmacy, not collected yet) are listed here too.
    try {
      const ph = getPh();
      for (const b of ph.bills.filter((x: FRec) => x.patientId === o.patientId && x.status !== 'Posted to IPD Bill' && Number(x.balance) > 0.004 && (!x.admissionId))) {
        push({ serviceId: '', name: `Pharmacy - ${b.no}`, category: 'Pharmacy', qty: 1, rate: money(b.balance), gstPct: 0, source: 'Pharmacy bill pending (GST included)', notes: `${b.lines?.length || 0} medicine(s)`, ref: `phb:${b.id}` });
      }
    } catch { /* pharmacy store unavailable: the line can be added by hand */ }
  }

  const since = o.type === 'IPD' ? String(db.admissions.find((a) => a.id === o.admissionId)?.admittedAt || '') : '';
  const tests = db.diagnosticOrders.filter((t) => t.patientId === o.patientId && (!since || String(t.orderedAt || t.createdAt) >= since) && t.status !== 'Cancelled'
    && (o.type === 'IPD' || !o.appointmentId || visit.includes(String(t.appointmentId))));
  for (const t of tests) {
    const cat = t.category === 'Radiology' ? 'Radiology' : 'Laboratory';
    const svc = testService(db, String(t.testName), cat);
    const rate = svc ? tariffPrice(db, svc.id, o.payerType) : 0;
    push({ serviceId: svc?.id || '', name: String(t.testName || svc?.name || cat), category: cat, qty: 1, rate, gstPct: 0, source: rate > 0 ? `${cat} order` : `${cat} order - no fee set in ${cat === 'Radiology' ? 'Radiology' : 'Lab'} Master, enter the rate`, notes: String(t.status), ref: `dx:${t.id}` });
  }

  if (o.type === 'IPD') {
    const adm = db.admissions.find((a) => a.id === o.admissionId);
    if (adm) {
      for (const s of bedStays(db, adm)) {
        if (!s.days || !s.price) continue;
        const room = db.services.find((x) => x.category === 'Room');
        const base = `bed:${adm.id}:${s.bedId}:${String(s.from).slice(0, 10)}`;
        // Days of this bed stay already on a bill (the first bill uses the plain ref; later top-ups use base#d<total days>).
        // A stay that went on after an earlier bill (patient still in the bed) adds only the extra days, never the billed ones again.
        const billedDays = bills.flatMap((b) => b.lines || [])
          .filter((l: FRec) => { const r = String(l.ref || ''); return r === base || r.startsWith(`${base}#`); })
          .reduce((n: number, l: FRec) => n + num(l.qty), 0);
        const extra = s.days - billedDays;
        if (extra <= 0) continue;
        push({ serviceId: room?.id || '', name: `Bed charges - ${bedLabel(db, s.bedId)}`, category: 'Room', qty: extra, rate: s.price, gstPct: 0,
          source: billedDays ? `Bed occupancy · extra day(s) after the earlier bill (${billedDays} day(s) already billed)` : 'Bed occupancy',
          notes: `${String(s.from).slice(0, 10)} to ${String(s.to).slice(0, 10)}${billedDays ? ` · day ${billedDays + 1}${extra > 1 ? `-${s.days}` : ''}` : ''}`,
          ref: billedDays ? `${base}#d${s.days}` : base });
      }
      // OT room: every operation that really started, at the room's price per day in the Room Master (each 24 hours started = 1 day, also past midnight). Ref otroom:<id>.
      // Not added afterwards to a stay that was already invoiced: its procedure is on a final bill, or the patient has left with a final bill.
      const invoiced = bills.filter((b) => b.admissionId === adm.id && b.status !== 'Draft');
      for (const r of (db.otRequests || []).filter((x) => x.admissionId === adm.id && ['In Progress', 'Completed'].includes(String(x.status)) && x.startedAt)) {
        if (invoiced.length && (adm.status === 'Discharged' || invoiced.some((b) => b.lines.some((l: FRec) => l.ref === `ot:${r.id}`)))) continue;
        const slot = otRoomList(db).find((x) => x.name === r.otRoom); // a theatre room, or one OT table (bed) of it
        const roomId = db.beds.find((b) => b.id === slot?.id)?.roomId || slot?.id;
        const rate = num(db.rooms.find((x) => x.id === roomId)?.pricePerDay);
        if (!rate) continue;
        const from = new Date(String(r.startedAt)); const to = r.endedAt ? new Date(String(r.endedAt)) : null;
        const min = to ? Math.max(1, Math.round((to.getTime() - from.getTime()) / 60000)) : 0;
        const time = (d: Date) => d.toTimeString().slice(0, 5);
        push({ serviceId: '', name: `OT Room Charges - ${r.otRoom}`, category: 'OT Room', qty: Math.max(1, Math.ceil(min / 1440)), rate, gstPct: 0,
          source: `OT allocation ${localDate(from)} · ${!to ? 'in progress' : min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`} · rate per day`,
          notes: `${r.otNo} · ${localDate(from)} ${time(from)}${to ? ` to ${time(to)}` : ''}`, ref: `otroom:${r.id}` });
      }
      // OT: only completed, billable procedures of this admission (cancelled ones are never billed). One line per procedure (ref ot:<id>).
      for (const r of (db.otRequests || []).filter((x) => x.admissionId === adm.id && x.status === 'Completed' && x.billable && num(x.chargeAmount) > 0)) {
        push({ serviceId: String(r.serviceId || ''), name: `OT - ${r.procedureDone || r.procedure}`, category: 'Procedure', qty: 1, rate: money(r.chargeAmount), gstPct: 0, source: `OT procedure ${r.otNo}`, notes: `${String(r.endedAt || '').slice(0, 10)} · ${r.otRoom || ''}`, ref: `ot:${r.id}` });
      }
      // ICU service charges (ventilator, monitoring ...) of this admission; ICU bed days are already in the bed charges above. Ref icu:<id>.
      for (const c of (db.icuCharges || []).filter((x) => x.admissionId === adm.id && x.status !== 'Removed')) {
        push({ serviceId: String(c.serviceId || ''), name: `ICU - ${c.name}`, category: SERVICE_CATEGORIES.includes(String(c.category)) ? String(c.category) : 'Procedure', qty: num(c.qty) || 1, rate: money(c.rate), gstPct: 0, source: 'ICU service charge', notes: String(c.date || ''), ref: `icu:${c.id}` });
      }
      // Pharmacy bills posted to the in-patient account are settled with this bill.
      try {
        const ph = getPh();
        for (const b of ph.bills.filter((x: FRec) => x.patientId === o.patientId && x.status === 'Posted to IPD Bill')) {
          push({ serviceId: '', name: `Pharmacy - ${b.no}`, category: 'Pharmacy', qty: 1, rate: money(b.postedAmount || b.net), gstPct: 0, source: 'Pharmacy bill (GST included)', notes: `${b.lines?.length || 0} medicine(s)`, ref: `phb:${b.id}` });
        }
        // Ward medicines dispensed for this admission (doctor's IPD prescriptions) whose pharmacy bill is still unpaid.
        for (const b of ph.bills.filter((x: FRec) => x.admissionId === adm.id && x.status !== 'Posted to IPD Bill' && x.status !== 'Cancelled' && Number(x.balance) > 0.004)) {
          push({ serviceId: '', name: `Pharmacy - ${b.no}`, category: 'Pharmacy', qty: 1, rate: money(b.balance), gstPct: 0, source: 'Ward medicines dispensed (GST included)', notes: `${b.lines?.length || 0} medicine(s)`, ref: `phb:${b.id}` });
        }
      } catch { /* pharmacy store unavailable: the line can be added by hand */ }
      // Doctor visits (Daily Doctor Rounds) of this stay: one line per doctor per day (ref round:<admission>:<doctor>:<day>).
      // Rate: a "doctor visit / round" service in the Charge Master, else the doctor's IPD visit fee, else the consultation fee; editable here.
      const visitSvc = db.services.find((s) => s.status !== 'Inactive' && /doctor visit|ipd visit|visit fee|round/i.test(String(s.name)));
      const perDay = new Map<string, Row[]>();
      for (const r of (db.ipdRounds || []).filter((x) => x.admissionId === adm.id)) { const k = `${r.doctorId}:${String(r.at).slice(0, 10)}`; perDay.set(k, [...(perDay.get(k) || []), r]); }
      for (const [k, rs] of perDay) {
        const doc = db.staff.find((s) => s.id === rs[0].doctorId);
        const rate = (visitSvc ? tariffPrice(db, visitSvc.id, o.payerType) : 0) || num(doc?.ipdVisitFee) || num(doc?.consultationFee);
        push({ serviceId: visitSvc?.id || '', name: `Doctor visit - ${doc?.name || rs[0].doctorName || 'Doctor'}`, category: 'Consultation', qty: 1, rate, gstPct: 0, source: `Daily round ${String(rs[0].at).slice(0, 10)}${rs.length > 1 ? ` (${rs.length} visits)` : ''}`, notes: rs.map((r) => r.condition).filter(Boolean).join(', '), ref: `round:${adm.id}:${k}` });
      }
    }
  }
  return out;
}
/** What the billing desk has billed and received for a stay; undefined when there is no bill yet. Settled = all charges billed and paid. Owed = why the patient cannot be cleared yet (a company, or an insurer with an approved claim, pays later; a written-off shortfall is not the patient's). */
export function stayBill(db: Db, a: Row): { nos: string; net: number; due: number; unbilled: string[]; settled: boolean; owed: string } | undefined {
  const bills = getFin().bills.filter((b) => b.admissionId === a.id && b.status !== 'Cancelled');
  if (!bills.length) return undefined;
  const sum = (k: 'net' | 'balance') => money(bills.reduce((n, b) => n + num(b[k]), 0));
  const due = sum('balance');
  const unbilled = chargeSuggestions(db, { patientId: String(a.patientId), type: 'IPD', admissionId: a.id, payerType: 'General' }).map((l) => l.name);
  const later = (b: FRec) => b.payerType === 'Corporate' || getFin().claims.some((c) => c.billId === b.id 
    && (['Pre-Auth Approved', 'Submitted', 'Approved'].includes(c.status) || (c.status === 'Settled' && c.toPatient === false))); // the shortfall was written off
  const open = bills.filter((b) => b.status === 'Draft' || (num(b.balance) > 0.004 && !later(b)));
  const owed = open.map((b) => (b.status === 'Draft' ? `${b.no} is still a draft` : `Rs. ${money(b.balance)} is still due on ${b.no}`)).join(', ');
  return { owed, nos: bills.map((b) => b.no).join(', '), net: sum('net'), due, unbilled, settled: due <= 0.004 && !unbilled.length && bills.every((b) => b.status !== 'Draft') };
}
/** Every charge to check at discharge: the IPD bill(s), OPD bills since the admission or still unpaid, and what is not billed yet. */
export function stayCharges(db: Db, a: Row): { type: string; no: string; name: string; qty: number; amount: number; status: string }[] {
  const bills = getFin().bills.filter((b) => b.status !== 'Cancelled' && (b.admissionId === a.id
    || (b.type === 'OPD' && b.patientId === a.patientId && (b.date >= String(a.admittedAt).slice(0, 10) || num(b.balance) > 0.004))));
  return [
    ...bills.flatMap((b) => (b.lines || []).map((l: FRec) => ({ type: b.type, no: b.no, name: l.name, qty: num(l.qty), amount: money(l.amount), status: b.status }))),
    ...chargeSuggestions(db, { patientId: String(a.patientId), type: 'IPD', admissionId: a.id, payerType: 'General' })
      .map((l) => ({ type: 'IPD', no: '', name: l.name, qty: num(l.qty), amount: money(num(l.qty) * num(l.rate)), status: 'Not billed yet' })),
  ].sort((x, y) => y.type.localeCompare(x.type)); // OPD first, as the patient was treated
}
export const bedLabel = (db: Db, bedId: string) => {
  const b = db.beds.find((x) => x.id === bedId); if (!b) return 'Bed';
  const r = db.rooms.find((x) => x.id === b.roomId); const w = db.wards.find((x) => x.id === (r?.wardId || b.wardId));
  return [b.bedNumber, r?.roomNumber && `Room ${r.roomNumber}`, w?.name].filter(Boolean).join(' · ');
};
export { bedStays, billEstimate, losDays };


// ================================================================ bill maths
export type BillLineIn = { serviceId?: string; name: string; category: string; qty: any; rate: any; gstPct: any; notes?: string; source?: string; ref?: string };
export type BillForm = {
  type: 'OPD' | 'IPD'; patientId: string; appointmentId: string; admissionId: string; date: string; payerType: string;
  insurer: string; policyNo: string; tpa: string; corporate: string; packageId: string; discountPct: any; discountReason: string; notes: string; lines: BillLineIn[];
};
export const emptyBill = (type: 'OPD' | 'IPD'): BillForm => ({
  type, patientId: '', appointmentId: '', admissionId: '', date: today(), payerType: 'General',
  insurer: '', policyNo: '', tpa: '', corporate: '', packageId: '', discountPct: '', discountReason: '', notes: '', lines: [],
});

export function billTotals(lines: BillLineIn[], discountPct: any) {
  const dp = Math.min(100, Math.max(0, num(discountPct)));
  const rows = lines.map((l) => {
    const gross = money(num(l.qty) * num(l.rate));
    const disc = money(gross * dp / 100);
    const taxable = money(gross - disc);
    const gst = money(taxable * num(l.gstPct) / 100);
    return { ...l, qty: num(l.qty), rate: num(l.rate), gstPct: num(l.gstPct), gross, discount: disc, taxable, gst, amount: money(taxable + gst) };
  });
  const gross = money(rows.reduce((a, r) => a + r.gross, 0));
  const discount = money(rows.reduce((a, r) => a + r.discount, 0));
  const taxable = money(gross - discount);
  const tax = money(rows.reduce((a, r) => a + r.gst, 0));
  return { rows, gross, discountPct: dp, discount, taxable, tax, net: money(taxable + tax) };
}

export function validateBill(db: Db, f: BillForm): Record<string, string> {
  const e: Record<string, string> = {};
  if (!f.patientId) e.patientId = 'Select the patient';
  if (!f.date) e.date = 'Bill date is required';
  else if (f.date > today()) e.date = 'The bill date cannot be in the future';
  if (!f.payerType) e.payerType = 'Select the payer';
  if (f.type === 'IPD' && !f.admissionId) e.admissionId = 'Select the admission this bill is for';
  if (f.payerType === 'Insurance / TPA') { if (!String(f.insurer).trim()) e.insurer = 'Insurer is required'; if (!String(f.policyNo).trim()) e.policyNo = 'Policy number is required'; }
  if (f.payerType === 'Corporate' && !String(f.corporate).trim()) e.corporate = 'Company name is required';
  const lines = f.lines.filter((l) => String(l.name).trim());
  if (!lines.length) e.lines = 'Add at least one charge';
  f.lines.forEach((l, i) => {
    if (!String(l.name).trim() && !l.serviceId) return;
    if (!String(l.name).trim()) e[`line${i}.name`] = 'Required';
    if (num(l.qty) <= 0) e[`line${i}.qty`] = 'Qty > 0';
    if (num(l.rate) < 0) e[`line${i}.rate`] = 'Invalid';
  });
  if (num(f.discountPct) > DISCOUNT_LIMIT) e.discountPct = `More than ${DISCOUNT_LIMIT}% needs an approval. Save the bill, then raise a discount request.`;
  if (num(f.discountPct) > 0 && !String(f.discountReason).trim()) e.discountReason = 'Reason for the discount is required';
  return e;
}

const errorText = (e: Record<string, string>) => {
  const keys = Object.keys(e);
  return keys.length === 1 ? e[keys[0]] : `Please correct the ${keys.length} fields marked in red.`;
};

/** Saves a bill. A draft can still be changed; "Final Invoice" closes it for payment. */
export function saveBill(f: BillForm, user: FinUser, opts: { final?: boolean; id?: string } = {}): FRec {
  const db = getDb();
  const e = validateBill(db, f);
  need(!Object.keys(e).length, errorText(e));
  const lines = f.lines.filter((l) => String(l.name).trim());
  const t = billTotals(lines, f.discountPct);
  return finCommit((d) => {
    const existing = opts.id ? d.bills.find((b) => b.id === opts.id) : undefined;
    need(!opts.id || !!existing, 'This bill no longer exists.');
    need(!existing || existing.status === 'Draft', 'A final invoice cannot be changed. Cancel it and raise a new bill.');
    // OT rooms and procedures, ICU service charges and pharmacy bills may be on one bill only (another tab or bill may have taken them meanwhile).
    for (const l of lines) {
      const ref = String(l.ref || ''); if (!/^(ot|otroom|icu|phb):/.test(ref)) continue;
      const other = d.bills.find((b) => b.id !== existing?.id && b.status !== 'Cancelled' && (b.lines || []).some((x: FRec) => String(x.ref || '') === ref));
      need(!other, `"${l.name}" is already billed on ${other?.no}. Remove it from this bill.`);
      const ph = getPh().bills.find((x: FRec) => `phb:${x.id}` === ref);
      need(!ph || ph.status === 'Posted to IPD Bill' || Number(ph.balance) > 0.004, `"${l.name}" was already paid at the pharmacy. Remove it from this bill.`);
    }
    const paid = money(existing?.paid || 0);
    const bill: FRec = {
      id: existing?.id || finUid('bil'),
      no: existing?.no || finNo(d, f.type === 'IPD' ? 'IPD' : 'OPD', f.date),
      invoiceNo: existing?.invoiceNo || '',
      type: f.type, date: f.date, patientId: f.patientId, appointmentId: f.appointmentId, admissionId: f.admissionId,
      payerType: f.payerType, insurer: String(f.insurer).trim(), policyNo: String(f.policyNo).trim(), tpa: String(f.tpa).trim(), corporate: String(f.corporate).trim(),
      packageId: f.packageId, notes: String(f.notes).trim(),
      lines: t.rows.map((r, i) => ({ sn: i + 1, serviceId: r.serviceId || '', name: String(r.name).trim(), category: r.category, qty: r.qty, rate: r.rate, gross: r.gross, discount: r.discount, taxable: r.taxable, gstPct: r.gstPct, gst: r.gst, amount: r.amount, notes: String(r.notes || ''), source: String(r.source || ''), ref: String(r.ref || '') })),
      gross: t.gross, discountPct: t.discountPct, discount: t.discount, discountReason: String(f.discountReason).trim(), taxable: t.taxable, tax: t.tax, net: t.net,
      paid, balance: money(t.net - paid), refunded: money(existing?.refunded || 0), claimId: existing?.claimId || '',
      status: 'Draft', payments: existing?.payments || [], createdBy: existing?.createdBy || actorName(user), createdAt: existing?.createdAt || nowIso(),
      log: existing?.log || [],
    };
    bill.log = [...bill.log, logLine(user, existing ? 'Bill updated' : 'Bill created', `${bill.lines.length} charge(s) · ${bill.net}`)];
    if (existing) Object.assign(existing, bill); else d.bills.push(bill);
    const row = existing || bill;
    audit(d, user, 'Billing', existing ? 'Bill updated' : 'Bill created', row.no, `${patientName(db, f.patientId)} · ${f.type} · Rs. ${row.net}`);
    if (opts.final) finalise(d, row, user);
    return row;
  });
}

/** Draft -> final invoice: the bill is closed for payment and the revenue voucher is posted. */
function finalise(d: FinDb, b: FRec, user: FinUser) {
  need(b.status === 'Draft', 'This bill is already a final invoice.');
  need(b.lines.length > 0, 'A bill with no charge cannot be made final.');
  b.invoiceNo = b.invoiceNo || finNo(d, 'INV', b.date);
  b.status = money(b.paid) >= money(b.net) ? 'Paid' : money(b.paid) > 0 ? 'Partially Paid' : 'Unpaid';
  b.balance = money(b.net - b.paid);
  b.finalisedBy = actorName(user); b.finalisedAt = nowIso();
  b.log.push(logLine(user, 'Final invoice generated', b.invoiceNo));
  const ar = b.payerType === 'Insurance / TPA' ? AC.arIns : AC.ar;
  post(d, user, { date: b.date, narration: `Invoice ${b.invoiceNo} · ${b.type} billing`, source: 'Bill', refNo: b.invoiceNo, lines: [
    { code: ar, debit: b.net, credit: 0 },
    { code: AC.revenue, debit: 0, credit: b.taxable },
    ...(b.tax ? [{ code: AC.gst, debit: 0, credit: b.tax }] : []),
  ] });
  audit(d, user, 'Billing', 'Final invoice generated', b.invoiceNo, `Rs. ${b.net} · ${b.payerType}`);
}
export const finaliseBill = (id: string, user: FinUser) => finCommit((d) => { const b = d.bills.find((x) => x.id === id); need(!!b, 'Bill not found.'); finalise(d, b!, user); return b!; });

export function cancelBill(id: string, reason: string, user: FinUser): FRec {
  need(String(reason).trim(), 'A reason is required to cancel a bill.');
  return finCommit((d) => {
    const b = d.bills.find((x) => x.id === id); need(!!b, 'Bill not found.');
    need(b!.status !== 'Cancelled', 'This bill is already cancelled.');
    need(money(b!.paid) === 0, 'Money has been received on this bill. Refund it first, then cancel.');
    const claim = d.claims.find((c) => c.billId === id && !['Rejected'].includes(c.status));
    need(!claim, 'A claim is open on this bill. Close the claim first.');
    if (b!.status !== 'Draft') {
      const ar = b!.payerType === 'Insurance / TPA' ? AC.arIns : AC.ar;
      post(d, user, { date: today(), narration: `Invoice ${b!.invoiceNo} cancelled · ${reason}`, source: 'Bill Cancellation', refNo: b!.invoiceNo, lines: [
        { code: AC.revenue, debit: b!.taxable, credit: 0 }, ...(b!.tax ? [{ code: AC.gst, debit: b!.tax, credit: 0 }] : []), { code: ar, debit: 0, credit: b!.net },
      ] });
    }
    b!.status = 'Cancelled'; b!.balance = 0; b!.cancelReason = String(reason).trim(); b!.cancelledBy = actorName(user); b!.cancelledAt = nowIso();
    b!.log.push(logLine(user, 'Bill cancelled', String(reason).trim()));
    audit(d, user, 'Billing', 'Bill cancelled', b!.no, String(reason).trim());
    return b!;
  });
}

// ================================================================ payments and receipts
const accountFor = (d: FinDb, mode: string, accountId?: string) => {
  if (accountId) { const a = d.accounts.find((x) => x.id === accountId); need(!!a, 'Select the cash or bank account.'); return a!; }
  const want = CASH_MODES.includes(mode) ? 'Cash' : 'Bank';
  const a = d.accounts.find((x) => x.kind === want && x.status === 'Active') || d.accounts[0];
  need(!!a, 'Add a cash or bank account on the Cash & Bank Management page first.');
  return a!;
};
/** Cash that is not in the drawer cannot be paid out. (A bank account may run on its opening balance or an overdraft.) */
const needCash = (d: FinDb, a: FRec, amount: number) => {
  if (a.kind !== 'Cash') return;
  const bal = accountBalance(d, a.id);
  need(amount <= bal + 0.001, `Only ${bal} is in ${a.name}. Record a withdrawal from the bank first, or pay from a bank account.`);
};
const bankEntry = (d: FinDb, user: FinUser, e: { accountId: string; date: string; kind: string; inAmt?: number; outAmt?: number; mode: string; refType: string; refNo: string; narration: string }) => {
  d.bankTxns.push({ id: finUid('btx'), no: finNo(d, 'BK', e.date), ...e, inAmt: money(e.inAmt || 0), outAmt: money(e.outAmt || 0), reconciled: false, by: actorName(user), at: nowIso() });
};

export type PaymentIn = { mode: string; amount: any; ref?: string; accountId?: string; date?: string; remarks?: string };

/** Receives money against a bill and prints a receipt number. Insurance / TPA settlement comes through settleClaim. */
export function collectPayment(billId: string, p: PaymentIn, user: FinUser): FRec {
  const amount = money(p.amount);
  need(amount > 0, 'Enter the amount received.');
  need(!!p.mode, 'Select the payment mode.');
  return finCommit((d) => {
    const b = d.bills.find((x) => x.id === billId); need(!!b, 'Bill not found.');
    need(b!.status !== 'Cancelled', 'This bill is cancelled.');
    need(b!.status !== 'Draft', 'Make the bill a final invoice before receiving payment.');
    need(amount <= money(b!.balance) + 0.001, `Only ${b!.balance} is due on this bill.`);
    const a = accountFor(d, p.mode, p.accountId);
    const date = p.date || today();
    const rec: FRec = { id: finUid('pay'), no: finNo(d, 'RCP', date), date, at: nowIso(), kind: 'Bill Payment', billId, billNo: b!.no, invoiceNo: b!.invoiceNo, patientId: b!.patientId, mode: p.mode, amount, ref: String(p.ref || ''), accountId: a.id, accountName: a.name, remarks: String(p.remarks || ''), by: actorName(user), role: user.role };
    d.payments.push(rec);
    b!.payments.push({ receiptNo: rec.no, at: rec.at, date, mode: p.mode, amount, ref: rec.ref, accountName: a.name, by: rec.by });
    b!.paid = money(b!.paid + amount); b!.balance = money(b!.net - b!.paid);
    b!.status = b!.balance <= 0.001 ? 'Paid' : 'Partially Paid';
    b!.log.push(logLine(user, 'Payment received', `${rec.no} · ${p.mode} · ${amount}`));
    bankEntry(d, user, { accountId: a.id, date, kind: 'Receipt', inAmt: amount, mode: p.mode, refType: 'Receipt', refNo: rec.no, narration: `Received on ${b!.no}` });
    post(d, user, { date, narration: `Receipt ${rec.no} against ${b!.invoiceNo || b!.no}`, source: 'Receipt', refNo: rec.no, lines: [
      { code: a.kind === 'Cash' ? AC.cash : AC.bank, debit: amount, credit: 0 },
      { code: b!.payerType === 'Insurance / TPA' ? AC.arIns : AC.ar, debit: 0, credit: amount },
    ] });
    audit(d, user, 'Payment Collection', 'Payment received', rec.no, `${b!.no} · ${p.mode} · Rs. ${amount}`);
    return rec;
  });
}

/** Advance taken before or during treatment. It is held as a liability until it is used on a bill or refunded. */
export function collectAdvance(f: { patientId: string; admissionId?: string; purpose: string; mode: string; amount: any; ref?: string; accountId?: string; date?: string }, user: FinUser): FRec {
  const db = getDb();
  const amount = money(f.amount);
  need(!!f.patientId, 'Select the patient.');
  need(amount > 0, 'Enter the advance amount.');
  need(!!f.mode, 'Select the payment mode.');
  const date = f.date || today();
  need(date <= today(), 'The date cannot be in the future.');
  return finCommit((d) => {
    const a = accountFor(d, f.mode, f.accountId);
    const adv: FRec = { id: finUid('adv'), no: finNo(d, 'ADV', date), date, at: nowIso(), patientId: f.patientId, admissionId: f.admissionId || '', purpose: String(f.purpose || 'Treatment advance'), mode: f.mode, amount, used: 0, refunded: 0, balance: amount, ref: String(f.ref || ''), accountId: a.id, accountName: a.name, status: 'Available', by: actorName(user), role: user.role, log: [] };
    adv.log.push(logLine(user, 'Advance collected', `${f.mode} · ${amount}`));
    d.advances.push(adv);
    d.payments.push({ id: finUid('pay'), no: finNo(d, 'RCP', date), date, at: nowIso(), kind: 'Advance', advanceId: adv.id, advanceNo: adv.no, patientId: f.patientId, mode: f.mode, amount, ref: adv.ref, accountId: a.id, accountName: a.name, remarks: adv.purpose, by: actorName(user), role: user.role });
    bankEntry(d, user, { accountId: a.id, date, kind: 'Receipt', inAmt: amount, mode: f.mode, refType: 'Advance', refNo: adv.no, narration: `Advance from ${patientName(db, f.patientId)}` });
    post(d, user, { date, narration: `Advance ${adv.no} from ${patientName(db, f.patientId)}`, source: 'Advance', refNo: adv.no, lines: [
      { code: a.kind === 'Cash' ? AC.cash : AC.bank, debit: amount, credit: 0 }, { code: AC.adv, debit: 0, credit: amount },
    ] });
    audit(d, user, 'Advance Payments', 'Advance collected', adv.no, `${patientName(db, f.patientId)} · Rs. ${amount}`);
    return adv;
  });
}

/** Uses an advance against a bill of the same patient. */
export function applyAdvance(advanceId: string, billId: string, amountIn: any, user: FinUser): FRec {
  const amount = money(amountIn);
  need(amount > 0, 'Enter the amount to adjust.');
  return finCommit((d) => {
    const adv = d.advances.find((x) => x.id === advanceId); need(!!adv, 'Advance not found.');
    const b = d.bills.find((x) => x.id === billId); need(!!b, 'Bill not found.');
    need(b!.patientId === adv!.patientId, 'The advance belongs to another patient.');
    need(b!.status !== 'Draft', 'Make the bill a final invoice first.');
    need(b!.status !== 'Cancelled', 'This bill is cancelled.');
    need(amount <= money(adv!.balance) + 0.001, `Only ${adv!.balance} is left on advance ${adv!.no}.`);
    need(amount <= money(b!.balance) + 0.001, `Only ${b!.balance} is due on bill ${b!.no}.`);
    const date = today();
    const rec: FRec = { id: finUid('pay'), no: finNo(d, 'RCP', date), date, at: nowIso(), kind: 'Advance Adjustment', billId, billNo: b!.no, invoiceNo: b!.invoiceNo, advanceId, advanceNo: adv!.no, patientId: b!.patientId, mode: 'Advance Adjustment', amount, ref: adv!.no, accountId: '', accountName: 'Patient Advances', remarks: `Advance ${adv!.no} adjusted`, by: actorName(user), role: user.role };
    d.payments.push(rec);
    b!.payments.push({ receiptNo: rec.no, at: rec.at, date, mode: 'Advance Adjustment', amount, ref: adv!.no, accountName: 'Patient Advances', by: rec.by });
    b!.paid = money(b!.paid + amount); b!.balance = money(b!.net - b!.paid); b!.status = b!.balance <= 0.001 ? 'Paid' : 'Partially Paid';
    b!.log.push(logLine(user, 'Advance adjusted', `${adv!.no} · ${amount}`));
    adv!.used = money(adv!.used + amount); adv!.balance = money(adv!.amount - adv!.used - adv!.refunded);
    adv!.status = adv!.balance <= 0.001 ? 'Fully Used' : 'Partly Used';
    adv!.log.push(logLine(user, 'Adjusted against bill', `${b!.no} · ${amount}`));
    post(d, user, { date, narration: `Advance ${adv!.no} adjusted against ${b!.invoiceNo || b!.no}`, source: 'Advance Adjustment', refNo: rec.no, lines: [
      { code: AC.adv, debit: amount, credit: 0 }, { code: b!.payerType === 'Insurance / TPA' ? AC.arIns : AC.ar, debit: 0, credit: amount },
    ] });
    audit(d, user, 'Advance Payments', 'Advance adjusted', adv!.no, `${b!.no} · Rs. ${amount}`);
    return rec;
  });
}

// ================================================================ refunds
export function requestRefund(f: { against: 'Bill' | 'Advance'; billId?: string; advanceId?: string; amount: any; reason: string; remarks?: string }, user: FinUser): FRec {
  const db = getDb();
  const amount = money(f.amount);
  need(amount > 0, 'Enter the refund amount.');
  need(!!String(f.reason).trim(), 'Select the reason for the refund.');
  return finCommit((d) => {
    let patientId = ''; let refNo = ''; let max = 0;
    if (f.against === 'Bill') {
      const b = d.bills.find((x) => x.id === f.billId); need(!!b, 'Select the bill.');
      patientId = b!.patientId; refNo = b!.no;
      max = money(b!.paid - b!.net - b!.refunded > 0 ? b!.paid - b!.net - b!.refunded : b!.paid - b!.refunded);
      need(max > 0, 'Nothing has been received on this bill, so nothing can be refunded.');
    } else {
      const a = d.advances.find((x) => x.id === f.advanceId); need(!!a, 'Select the advance.');
      patientId = a!.patientId; refNo = a!.no; max = money(a!.balance);
      need(max > 0, 'This advance is fully used, so nothing can be refunded.');
    }
    need(amount <= max + 0.001, `At most ${max} can be refunded against ${refNo}.`);
    const open = d.refunds.find((r) => r.status === 'Pending Approval' && ((f.against === 'Bill' && r.billId === f.billId) || (f.against === 'Advance' && r.advanceId === f.advanceId)));
    need(!open, `Refund ${open?.no} is already waiting for approval on ${refNo}.`);
    const r: FRec = { id: finUid('ref'), no: finNo(d, 'REF'), date: today(), at: nowIso(), against: f.against, billId: f.billId || '', advanceId: f.advanceId || '', refNo, patientId, amount, reason: String(f.reason).trim(), remarks: String(f.remarks || '').trim(), status: 'Pending Approval', requestedBy: actorName(user), requestedRole: user.role, log: [] };
    r.log.push(logLine(user, 'Refund requested', `${f.reason} · ${amount}`));
    d.refunds.push(r);
    audit(d, user, 'Refund Management', 'Refund requested', r.no, `${patientName(db, patientId)} · ${refNo} · Rs. ${amount}`);
    return r;
  });
}

export function decideRefund(id: string, ok: boolean, user: FinUser, remarks = ''): FRec {
  if (!ok) need(String(remarks).trim(), 'A reason is required to reject a refund.');
  return finCommit((d) => {
    const r = d.refunds.find((x) => x.id === id); need(!!r, 'Refund not found.');
    need(r!.status === 'Pending Approval', 'This refund has already been decided.');
    need(r!.requestedBy !== actorName(user) || user.role === 'Finance Controller', 'A refund cannot be approved by the person who requested it. Ask the Finance Manager or Finance Controller.');
    r!.status = ok ? 'Approved' : 'Rejected'; r!.decidedBy = actorName(user); r!.decidedAt = nowIso(); r!.decisionRemarks = String(remarks).trim();
    r!.log.push(logLine(user, ok ? 'Refund approved' : 'Refund rejected', String(remarks).trim()));
    if (ok) post(d, user, { date: today(), narration: `Refund ${r!.no} approved against ${r!.refNo}`, source: 'Refund', refNo: r!.no, lines: [
      { code: AC.revenue, debit: r!.amount, credit: 0 }, { code: AC.refund, debit: 0, credit: r!.amount },
    ] });
    audit(d, user, 'Refund Management', ok ? 'Refund approved' : 'Refund rejected', r!.no, `${r!.refNo} · Rs. ${r!.amount}${remarks ? ` · ${remarks}` : ''}`);
    return r!;
  });
}

export function payRefund(id: string, p: { mode: string; ref?: string; accountId?: string }, user: FinUser): FRec {
  need(!!p.mode, 'Select how the refund is paid.');
  return finCommit((d) => {
    const r = d.refunds.find((x) => x.id === id); need(!!r, 'Refund not found.');
    need(r!.status === 'Approved', 'Only an approved refund can be paid.');
    const a = accountFor(d, p.mode, p.accountId);
    needCash(d, a, money(r!.amount));
    const date = today();
    r!.status = 'Paid'; r!.paidAt = nowIso(); r!.paidBy = actorName(user); r!.mode = p.mode; r!.paymentRef = String(p.ref || ''); r!.accountName = a.name;
    r!.receiptNo = finNo(d, 'RCP', date);
    r!.log.push(logLine(user, 'Refund paid', `${p.mode} · ${r!.amount}`));
    d.payments.push({ id: finUid('pay'), no: r!.receiptNo, date, at: nowIso(), kind: 'Refund', refundId: r!.id, refundNo: r!.no, billId: r!.billId, advanceId: r!.advanceId, patientId: r!.patientId, mode: p.mode, amount: -money(r!.amount), ref: r!.paymentRef, accountId: a.id, accountName: a.name, remarks: r!.reason, by: actorName(user), role: user.role });
    if (r!.against === 'Bill') { const b = d.bills.find((x) => x.id === r!.billId); if (b) { b.refunded = money(b.refunded + r!.amount); b.log.push(logLine(user, 'Refund paid', `${r!.no} · ${r!.amount}`)); } }
    else { const adv = d.advances.find((x) => x.id === r!.advanceId); if (adv) { adv.refunded = money(adv.refunded + r!.amount); adv.balance = money(adv.amount - adv.used - adv.refunded); adv.status = adv.balance <= 0.001 ? (adv.used > 0 ? 'Fully Used' : 'Refunded') : adv.status; adv.log.push(logLine(user, 'Refunded', `${r!.no} · ${r!.amount}`)); } }
    bankEntry(d, user, { accountId: a.id, date, kind: 'Payment', outAmt: r!.amount, mode: p.mode, refType: 'Refund', refNo: r!.no, narration: `Refund against ${r!.refNo}` });
    post(d, user, { date, narration: `Refund ${r!.no} paid`, source: 'Refund Payment', refNo: r!.no, lines: [
      { code: AC.refund, debit: r!.amount, credit: 0 }, { code: a.kind === 'Cash' ? AC.cash : AC.bank, debit: 0, credit: r!.amount },
    ] });
    audit(d, user, 'Refund Management', 'Refund paid', r!.no, `${p.mode} · Rs. ${r!.amount}`);
    return r!;
  });
}

// ================================================================ discount approvals
export function requestDiscount(f: { billId: string; pct: any; reason: string; justification?: string }, user: FinUser): FRec {
  const db = getDb();
  const pct = num(f.pct);
  need(pct > 0 && pct <= 100, 'Enter a discount percentage between 1 and 100.');
  need(!!String(f.reason).trim(), 'Select the reason for the discount.');
  return finCommit((d) => {
    const b = d.bills.find((x) => x.id === f.billId); need(!!b, 'Select the bill.');
    need(b!.status !== 'Cancelled', 'This bill is cancelled.');
    need(money(b!.paid) === 0, 'A discount cannot be given after money has been received on the bill.');
    const open = d.discounts.find((x) => x.billId === f.billId && x.status === 'Pending Approval');
    need(!open, `Request ${open?.no} is already waiting for approval on this bill.`);
    const amount = money(b!.gross * pct / 100);
    const r: FRec = { id: finUid('dis'), no: finNo(d, 'DSC'), date: today(), at: nowIso(), billId: f.billId, billNo: b!.no, patientId: b!.patientId, gross: b!.gross, pct, amount, reason: String(f.reason).trim(), justification: String(f.justification || '').trim(), status: 'Pending Approval', requestedBy: actorName(user), requestedRole: user.role, log: [] };
    r.log.push(logLine(user, 'Discount requested', `${pct}% = ${amount}`));
    d.discounts.push(r);
    audit(d, user, 'Discount Approvals', 'Discount requested', r.no, `${b!.no} · ${patientName(db, b!.patientId)} · ${pct}%`);
    return r;
  });
}

export function decideDiscount(id: string, ok: boolean, user: FinUser, remarks = '', approvedPct?: any): FRec {
  if (!ok) need(String(remarks).trim(), 'A reason is required to reject a discount.');
  return finCommit((d) => {
    const r = d.discounts.find((x) => x.id === id); need(!!r, 'Request not found.');
    need(r!.status === 'Pending Approval', 'This request has already been decided.');
    need(r!.requestedBy !== actorName(user) || user.role === 'Finance Controller', 'A discount cannot be approved by the person who requested it. Ask the Finance Manager or Finance Controller.');
    const b = d.bills.find((x) => x.id === r!.billId); need(!!b, 'The bill no longer exists.');
    need(money(b!.paid) === 0, 'Money has been received on this bill, so the discount can no longer be applied.');
    const pct = approvedPct === undefined || approvedPct === '' ? r!.pct : num(approvedPct);
    need(!ok || (pct > 0 && pct <= 100), 'Enter an approved percentage between 1 and 100.');
    r!.status = ok ? 'Approved' : 'Rejected'; r!.approvedPct = ok ? pct : 0; r!.decidedBy = actorName(user); r!.decidedAt = nowIso(); r!.decisionRemarks = String(remarks).trim();
    r!.log.push(logLine(user, ok ? 'Discount approved' : 'Discount rejected', ok ? `${pct}%` : String(remarks).trim()));
    if (ok) {
      applyTotals(b!, pct, `${r!.reason} (approved ${r!.no})`);
      b!.log.push(logLine(user, 'Discount applied', `${pct}% · ${r!.no}`));
      r!.amount = b!.discount;
    }
    audit(d, user, 'Discount Approvals', ok ? 'Discount approved' : 'Discount rejected', r!.no, `${b!.no} · ${ok ? `${pct}%` : String(remarks).trim()}`);
    return r!;
  });
}

/** Recomputes a bill after its discount changed. A final invoice keeps its number; its amount is revised. */
function applyTotals(b: FRec, pct: number, reason: string) {
  const t = billTotals(b.lines, pct);
  b.lines = t.rows.map((r: any, i: number) => ({ ...b.lines[i], gross: r.gross, discount: r.discount, taxable: r.taxable, gst: r.gst, amount: r.amount }));
  b.gross = t.gross; b.discountPct = t.discountPct; b.discount = t.discount; b.discountReason = reason; b.taxable = t.taxable; b.tax = t.tax; b.net = t.net;
  b.balance = money(b.net - b.paid);
  if (b.status !== 'Draft' && b.status !== 'Cancelled') b.status = b.balance <= 0.001 ? 'Paid' : money(b.paid) > 0 ? 'Partially Paid' : 'Unpaid';
}

/** A discount inside the counter limit, given straight away. */
export function applyDiscount(billId: string, pct: any, reason: string, user: FinUser): FRec {
  const p = num(pct);
  need(p > 0, 'Enter the discount percentage.');
  need(p <= DISCOUNT_LIMIT, `More than ${DISCOUNT_LIMIT}% needs an approval. Raise a discount request instead.`);
  need(!!String(reason).trim(), 'Select the reason for the discount.');
  return finCommit((d) => {
    const b = d.bills.find((x) => x.id === billId); need(!!b, 'Bill not found.');
    need(b!.status !== 'Cancelled', 'This bill is cancelled.');
    need(money(b!.paid) === 0, 'A discount cannot be given after money has been received.');
    applyTotals(b!, p, String(reason).trim());
    b!.log.push(logLine(user, 'Discount applied', `${p}% · ${reason}`));
    audit(d, user, 'Discount Approvals', 'Counter discount applied', b!.no, `${p}% · ${reason}`);
    return b!;
  });
}

// ================================================================ insurance and TPA claims
export function createClaim(f: { billId: string; insurer: string; tpa: string; policyNo: string; claimNo?: string; preauthNo?: string; claimed: any; preauthAmount?: any; remarks?: string }, user: FinUser): FRec {
  const db = getDb();
  const claimed = money(f.claimed);
  need(!!f.billId, 'Select the bill to claim.');
  need(!!String(f.insurer).trim(), 'Insurer is required.');
  need(!!String(f.policyNo).trim(), 'Policy number is required.');
  need(claimed > 0, 'Enter the amount claimed.');
  return finCommit((d) => {
    const b = d.bills.find((x) => x.id === f.billId); need(!!b, 'Bill not found.');
    need(b!.status !== 'Draft', 'Make the bill a final invoice before raising a claim.');
    need(b!.status !== 'Cancelled', 'This bill is cancelled.');
    need(!d.claims.some((c) => c.billId === f.billId && c.status !== 'Rejected'), 'A claim is already open on this bill.');
    need(claimed <= money(b!.net) + 0.001, `The claim cannot be more than the bill (${b!.net}).`);
    const c: FRec = {
      id: finUid('clm'), no: finNo(d, 'CLM'), date: today(), at: nowIso(), billId: b!.id, billNo: b!.no, invoiceNo: b!.invoiceNo, patientId: b!.patientId,
      insurer: String(f.insurer).trim(), tpa: String(f.tpa || '').trim(), policyNo: String(f.policyNo).trim(), claimNo: String(f.claimNo || '').trim(), preauthNo: String(f.preauthNo || '').trim(),
      preauthAmount: money(f.preauthAmount || 0), claimed, approved: 0, deduction: 0, settled: 0, tds: 0, patientShare: money(b!.net - claimed),
      status: String(f.preauthNo || '').trim() ? 'Pre-Auth Approved' : 'Pre-Auth Pending', remarks: String(f.remarks || '').trim(), log: [], createdBy: actorName(user),
    };
    c.log.push(logLine(user, 'Claim created', `${c.insurer} · ${claimed}`));
    d.claims.push(c);
    b!.claimId = c.id; b!.log.push(logLine(user, 'Claim raised', c.no));
    audit(d, user, 'TPA Claims', 'Claim created', c.no, `${b!.no} · ${c.insurer} · Rs. ${claimed}`);
    return c;
  });
}

const CLAIM_NEXT: Record<string, string[]> = {
  'Pre-Auth Pending': ['Pre-Auth Approved', 'Rejected'],
  'Pre-Auth Approved': ['Submitted', 'Rejected'],
  Submitted: ['Query Raised', 'Approved', 'Rejected'],
  'Query Raised': ['Submitted', 'Approved', 'Rejected'],
  Approved: ['Settled', 'Rejected'],
  Settled: [], Rejected: [],
};
export const claimNext = (status: string) => CLAIM_NEXT[status] || [];

export function moveClaim(id: string, to: string, f: { claimNo?: string; preauthNo?: string; preauthAmount?: any; approved?: any; query?: string; reason?: string; remarks?: string }, user: FinUser): FRec {
  return finCommit((d) => {
    const c = d.claims.find((x) => x.id === id); need(!!c, 'Claim not found.');
    need(claimNext(c!.status).includes(to), `A claim at "${c!.status}" cannot move to "${to}".`);
    const b = d.bills.find((x) => x.id === c!.billId);
    if (to === 'Pre-Auth Approved') { need(!!String(f.preauthNo || '').trim(), 'Pre-authorisation number is required.'); c!.preauthNo = String(f.preauthNo).trim(); c!.preauthAmount = money(f.preauthAmount || c!.preauthAmount); }
    if (to === 'Submitted') { need(!!String(f.claimNo || c!.claimNo || '').trim(), 'Claim number given by the insurer / TPA is required.'); c!.claimNo = String(f.claimNo || c!.claimNo).trim(); c!.submittedAt = nowIso(); c!.submittedBy = actorName(user);
      if (b && b.payerType !== 'Insurance / TPA') post(d, user, { date: today(), narration: `Claim ${c!.no} submitted · receivable moved to insurer`, source: 'Claim', refNo: c!.no, lines: [{ code: AC.arIns, debit: c!.claimed, credit: 0 }, { code: AC.ar, debit: 0, credit: c!.claimed }] });
    }
    if (to === 'Query Raised') { need(!!String(f.query || '').trim(), 'Write the query raised by the insurer / TPA.'); c!.query = String(f.query).trim(); }
    if (to === 'Approved') { const a = money(f.approved); need(a > 0, 'Enter the amount approved.'); need(a <= c!.claimed + 0.001, `The approved amount cannot be more than the claim (${c!.claimed}).`); c!.approved = a; c!.deduction = money(c!.claimed - a); }
    if (to === 'Rejected') { need(!!String(f.reason || '').trim(), 'Write the reason for the rejection.'); c!.rejectReason = String(f.reason).trim(); c!.approved = 0; c!.deduction = 0;
      if (b) { b.log.push(logLine(user, 'Claim rejected', `${c!.no} · ${c!.rejectReason}`)); if (b.payerType === 'Insurance / TPA') post(d, user, { date: today(), narration: `Claim ${c!.no} rejected · billed to patient`, source: 'Claim', refNo: c!.no, lines: [{ code: AC.ar, debit: c!.claimed, credit: 0 }, { code: AC.arIns, debit: 0, credit: c!.claimed }] }); }
    }
    c!.status = to; c!.remarks = String(f.remarks || c!.remarks || '').trim();
    c!.log.push(logLine(user, `Claim ${to}`, [f.claimNo, f.preauthNo, f.query, f.reason, f.approved && `Approved ${money(f.approved)}`].filter(Boolean).join(' · ')));
    audit(d, user, 'TPA Claims', `Claim ${to}`, c!.no, `${c!.billNo} · ${c!.insurer}`);
    return c!;
  });
}

/** Settlement received from the insurer / TPA: it pays the bill, and what is disallowed is written off or billed to the patient. */
export function settleClaim(id: string, f: { settled: any; tds?: any; mode: string; ref?: string; accountId?: string; toPatient: boolean; remarks?: string }, user: FinUser): FRec {
  const settled = money(f.settled);
  need(settled > 0, 'Enter the amount settled.');
  need(!!f.mode, 'Select how the settlement was received.');
  return finCommit((d) => {
    const c = d.claims.find((x) => x.id === id); need(!!c, 'Claim not found.');
    need(c!.status === 'Approved', 'Only an approved claim can be settled.');
    const b = d.bills.find((x) => x.id === c!.billId); need(!!b, 'The bill no longer exists.');
    const tds = money(f.tds || 0);
    need(settled + tds <= money(c!.approved) + 0.001, `The settlement cannot be more than the approved amount (${c!.approved}).`);
    need(settled <= money(b!.balance) + 0.001, `Only ${b!.balance} is due on bill ${b!.no}.`);
    const a = accountFor(d, f.mode, f.accountId);
    const date = today();
    const rec: FRec = { id: finUid('pay'), no: finNo(d, 'RCP', date), date, at: nowIso(), kind: 'Claim Settlement', billId: b!.id, billNo: b!.no, invoiceNo: b!.invoiceNo, claimId: c!.id, claimNo: c!.no, patientId: b!.patientId, mode: f.mode, amount: settled, ref: String(f.ref || ''), accountId: a.id, accountName: a.name, remarks: `Claim ${c!.no} · ${c!.insurer}`, by: actorName(user), role: user.role };
    d.payments.push(rec);
    b!.payments.push({ receiptNo: rec.no, at: rec.at, date, mode: f.mode, amount: settled, ref: rec.ref, accountName: a.name, by: rec.by });
    b!.paid = money(b!.paid + settled); b!.balance = money(b!.net - b!.paid);
    b!.status = b!.balance <= 0.001 ? 'Paid' : 'Partially Paid';
    b!.log.push(logLine(user, 'Claim settled', `${c!.no} · ${settled}`));
    c!.settled = settled; c!.tds = tds; c!.status = 'Settled'; c!.settledAt = nowIso(); c!.settledBy = actorName(user); c!.settlementRef = String(f.ref || ''); c!.toPatient = !!f.toPatient;
    c!.shortfall = money(c!.claimed - settled - tds);
    c!.log.push(logLine(user, 'Claim settled', `${settled}${tds ? ` · TDS ${tds}` : ''}${c!.shortfall ? ` · shortfall ${c!.shortfall}${f.toPatient ? ' billed to patient' : ' written off'}` : ''}`));
    bankEntry(d, user, { accountId: a.id, date, kind: 'Receipt', inAmt: settled, mode: f.mode, refType: 'Claim', refNo: c!.no, narration: `Settlement from ${c!.insurer}` });
    const lines = [{ code: a.kind === 'Cash' ? AC.cash : AC.bank, debit: settled, credit: 0 }];
    if (tds) lines.push({ code: AC.ar, debit: tds, credit: 0 });
    if (c!.shortfall > 0) lines.push(f.toPatient ? { code: AC.ar, debit: c!.shortfall, credit: 0 } : { code: AC.writeOff, debit: c!.shortfall, credit: 0 });
    lines.push({ code: AC.arIns, debit: 0, credit: money(settled + tds + Math.max(0, c!.shortfall)) });
    post(d, user, { date, narration: `Claim ${c!.no} settled by ${c!.insurer}`, source: 'Claim Settlement', refNo: c!.no, lines });
    audit(d, user, 'TPA Claims', 'Claim settled', c!.no, `${c!.insurer} · Rs. ${settled}${c!.shortfall ? ` · shortfall Rs. ${c!.shortfall}` : ''}`);
    return c!;
  });
}

// ================================================================ packages
export type PackageForm = { code: string; name: string; category: string; price: any; days: any; payerType: string; inclusions: string; exclusions: string; status: string };
export const emptyPackage = (): PackageForm => ({ code: '', name: '', category: 'Surgery', price: '', days: '1', payerType: 'General', inclusions: '', exclusions: '', status: 'Active' });
export const packageToForm = (p: FRec): PackageForm => ({ code: p.code, name: p.name, category: p.category, price: String(p.price), days: String(p.days), payerType: p.payerType, inclusions: (p.inclusions || []).join('\n'), exclusions: (p.exclusions || []).join('\n'), status: p.status });

export function savePackage(f: PackageForm, user: FinUser, id?: string): FRec {
  const e: Record<string, string> = {};
  if (!String(f.code).trim()) e.code = 'Package code is required';
  if (!String(f.name).trim()) e.name = 'Package name is required';
  if (num(f.price) <= 0) e.price = 'Enter the package price';
  if (num(f.days) <= 0) e.days = 'Enter the number of days covered';
  if (!String(f.inclusions).trim()) e.inclusions = 'List what the package covers';
  need(!Object.keys(e).length, errorText(e));
  return finCommit((d) => {
    const dup = d.packages.find((p) => p.id !== id && String(p.code).toLowerCase() === String(f.code).trim().toLowerCase());
    need(!dup, `Package code ${f.code} is already used by ${dup?.name}.`);
    const lines = (s: string) => String(s).split('\n').map((x) => x.trim()).filter(Boolean);
    const existing = id ? d.packages.find((p) => p.id === id) : undefined;
    need(!id || !!existing, 'Package not found.');
    const p: FRec = { id: existing?.id || finUid('pkg'), code: String(f.code).trim().toUpperCase(), name: String(f.name).trim(), category: f.category, price: money(f.price), days: num(f.days), payerType: f.payerType, inclusions: lines(f.inclusions), exclusions: lines(f.exclusions), status: f.status, createdAt: existing?.createdAt || nowIso(), log: existing?.log || [] };
    p.log = [...p.log, logLine(user, existing ? 'Package updated' : 'Package created', `${p.code} · Rs. ${p.price}`)];
    if (existing) Object.assign(existing, p); else d.packages.push(p);
    audit(d, user, 'Package Management', existing ? 'Package updated' : 'Package created', p.code, `${p.name} · Rs. ${p.price}`);
    return existing || p;
  });
}

/** Charge lines for a package: one line for the package price, with what it covers written under it. */
export const packageCharge = (p: FRec): ChargeLine => ({ key: chargeKey('pkg'), serviceId: '', name: `${p.name} (${p.code})`, category: 'Package', qty: 1, rate: money(p.price), gstPct: GST_DEFAULT.Package, source: `Package · ${p.days} day(s)`, notes: (p.inclusions || []).join(', ') });

// ================================================================ payables (vendor bills)
export type VendorBillForm = { vendor: string; invoiceNo: string; invoiceDate: string; dueDate: string; head: string; amount: any; gstPct: any; poNo: string; grnNo: string; narration: string };
export const emptyVendorBill = (): VendorBillForm => ({ vendor: '', invoiceNo: '', invoiceDate: today(), dueDate: '', head: 'Medical Consumables', amount: '', gstPct: '18', poNo: '', grnNo: '', narration: '' });

export function saveVendorBill(f: VendorBillForm, user: FinUser, id?: string): FRec {
  const e: Record<string, string> = {};
  if (!String(f.vendor).trim()) e.vendor = 'Vendor name is required';
  if (!String(f.invoiceNo).trim()) e.invoiceNo = 'Vendor invoice number is required';
  if (!f.invoiceDate) e.invoiceDate = 'Invoice date is required';
  else if (f.invoiceDate > today()) e.invoiceDate = 'The invoice date cannot be in the future';
  if (f.dueDate && f.dueDate < f.invoiceDate) e.dueDate = 'The due date cannot be before the invoice date';
  if (num(f.amount) <= 0) e.amount = 'Enter the taxable amount';
  need(!Object.keys(e).length, errorText(e));
  const taxable = money(f.amount); const gst = money(taxable * num(f.gstPct) / 100);
  return finCommit((d) => {
    const dup = d.vendorBills.find((v) => v.id !== id && String(v.vendor).toLowerCase() === String(f.vendor).trim().toLowerCase() && String(v.invoiceNo).toLowerCase() === String(f.invoiceNo).trim().toLowerCase());
    need(!dup, `Invoice ${f.invoiceNo} of ${f.vendor} is already recorded as ${dup?.no}.`);
    const existing = id ? d.vendorBills.find((v) => v.id === id) : undefined;
    need(!id || !!existing, 'Payable not found.');
    need(!existing || existing.status === 'Pending Approval', 'An approved payable cannot be changed.');
    const v: FRec = { id: existing?.id || finUid('vnb'), no: existing?.no || finNo(d, 'AP', f.invoiceDate), vendor: String(f.vendor).trim(), invoiceNo: String(f.invoiceNo).trim(), invoiceDate: f.invoiceDate, dueDate: f.dueDate || f.invoiceDate, head: f.head, taxable, gstPct: num(f.gstPct), gst, amount: money(taxable + gst), paid: money(existing?.paid || 0), poNo: String(f.poNo).trim(), grnNo: String(f.grnNo).trim(), narration: String(f.narration).trim(), status: 'Pending Approval', log: existing?.log || [], createdBy: existing?.createdBy || actorName(user), createdAt: existing?.createdAt || nowIso() };
    v.balance = money(v.amount - v.paid);
    v.log = [...v.log, logLine(user, existing ? 'Payable updated' : 'Payable recorded', `${v.vendor} · ${v.invoiceNo} · ${v.amount}`)];
    if (existing) Object.assign(existing, v); else d.vendorBills.push(v);
    audit(d, user, 'Receivables & Payables', existing ? 'Payable updated' : 'Payable recorded', v.no, `${v.vendor} · Rs. ${v.amount}`);
    return existing || v;
  });
}

export function approveVendorBill(id: string, ok: boolean, user: FinUser, remarks = ''): FRec {
  if (!ok) need(String(remarks).trim(), 'A reason is required to reject a payable.');
  return finCommit((d) => {
    const v = d.vendorBills.find((x) => x.id === id); need(!!v, 'Payable not found.');
    need(v!.status === 'Pending Approval', 'This payable has already been decided.');
    need(v!.createdBy !== actorName(user) || user.role === 'Finance Controller', 'A payable cannot be approved by the person who recorded it. Ask the Accounts Manager or Finance Controller.');
    v!.status = ok ? 'Approved' : 'Rejected'; v!.decidedBy = actorName(user); v!.decidedAt = nowIso(); v!.decisionRemarks = String(remarks).trim();
    v!.log.push(logLine(user, ok ? 'Payable approved' : 'Payable rejected', String(remarks).trim()));
    if (ok) post(d, user, { date: v!.invoiceDate, narration: `${v!.vendor} invoice ${v!.invoiceNo} · ${v!.head}`, source: 'Payable', refNo: v!.no, lines: [
      { code: AC.expense, debit: v!.taxable, credit: 0 }, ...(v!.gst ? [{ code: AC.gst, debit: v!.gst, credit: 0 }] : []), { code: AC.ap, debit: 0, credit: v!.amount },
    ] });
    audit(d, user, 'Receivables & Payables', ok ? 'Payable approved' : 'Payable rejected', v!.no, `${v!.vendor} · Rs. ${v!.amount}`);
    return v!;
  });
}

export function payVendorBill(id: string, p: { amount: any; mode: string; ref?: string; accountId?: string }, user: FinUser): FRec {
  const amount = money(p.amount);
  need(amount > 0, 'Enter the amount paid.');
  need(!!p.mode, 'Select the payment mode.');
  return finCommit((d) => {
    const v = d.vendorBills.find((x) => x.id === id); need(!!v, 'Payable not found.');
    need(v!.status === 'Approved' || v!.status === 'Partially Paid', 'Only an approved payable can be paid.');
    need(amount <= money(v!.balance) + 0.001, `Only ${v!.balance} is outstanding on ${v!.no}.`);
    const a = accountFor(d, p.mode, p.accountId);
    needCash(d, a, amount);
    const date = today();
    v!.paid = money(v!.paid + amount); v!.balance = money(v!.amount - v!.paid);
    v!.status = v!.balance <= 0.001 ? 'Paid' : 'Partially Paid';
    v!.log.push(logLine(user, 'Payment made', `${p.mode} · ${amount}`));
    d.payments.push({ id: finUid('pay'), no: finNo(d, 'VPY', date), date, at: nowIso(), kind: 'Vendor Payment', vendorBillId: v!.id, vendorBillNo: v!.no, party: v!.vendor, mode: p.mode, amount: -amount, ref: String(p.ref || ''), accountId: a.id, accountName: a.name, remarks: `${v!.vendor} · ${v!.invoiceNo}`, by: actorName(user), role: user.role });
    bankEntry(d, user, { accountId: a.id, date, kind: 'Payment', outAmt: amount, mode: p.mode, refType: 'Vendor Payment', refNo: v!.no, narration: `Paid to ${v!.vendor}` });
    post(d, user, { date, narration: `Paid ${v!.vendor} against ${v!.invoiceNo}`, source: 'Vendor Payment', refNo: v!.no, lines: [
      { code: AC.ap, debit: amount, credit: 0 }, { code: a.kind === 'Cash' ? AC.cash : AC.bank, debit: 0, credit: amount },
    ] });
    audit(d, user, 'Receivables & Payables', 'Vendor paid', v!.no, `${v!.vendor} · ${p.mode} · Rs. ${amount}`);
    return v!;
  });
}

// ================================================================ expenses
export type ExpenseForm = { date: string; head: string; payee: string; amount: any; gstPct: any; mode: string; accountId: string; ref: string; costCentreId: string; narration: string };
export const emptyExpense = (): ExpenseForm => ({ date: today(), head: 'Housekeeping', payee: '', amount: '', gstPct: '0', mode: 'Cash', accountId: '', ref: '', costCentreId: '', narration: '' });

export function saveExpense(f: ExpenseForm, user: FinUser, id?: string): FRec {
  const e: Record<string, string> = {};
  if (!f.date) e.date = 'Date is required';
  else if (f.date > today()) e.date = 'The date cannot be in the future';
  if (!String(f.payee).trim()) e.payee = 'Who was paid is required';
  if (num(f.amount) <= 0) e.amount = 'Enter the amount';
  if (!String(f.narration).trim()) e.narration = 'Write what the expense was for';
  need(!Object.keys(e).length, errorText(e));
  const taxable = money(f.amount); const gst = money(taxable * num(f.gstPct) / 100);
  return finCommit((d) => {
    const existing = id ? d.expenses.find((x) => x.id === id) : undefined;
    need(!id || !!existing, 'Expense not found.');
    need(!existing || existing.status === 'Pending Approval', 'An approved expense voucher cannot be changed.');
    const x: FRec = { id: existing?.id || finUid('exp'), no: existing?.no || finNo(d, 'EXP', f.date), date: f.date, head: f.head, payee: String(f.payee).trim(), taxable, gstPct: num(f.gstPct), gst, amount: money(taxable + gst), mode: f.mode, accountId: f.accountId, ref: String(f.ref).trim(), costCentreId: f.costCentreId, narration: String(f.narration).trim(), status: 'Pending Approval', log: existing?.log || [], createdBy: existing?.createdBy || actorName(user), createdAt: existing?.createdAt || nowIso() };
    x.log = [...x.log, logLine(user, existing ? 'Voucher updated' : 'Voucher raised', `${x.head} · ${x.amount}`)];
    if (existing) Object.assign(existing, x); else d.expenses.push(x);
    audit(d, user, 'Expense Management', existing ? 'Voucher updated' : 'Voucher raised', x.no, `${x.head} · ${x.payee} · Rs. ${x.amount}`);
    return existing || x;
  });
}

export function decideExpense(id: string, ok: boolean, user: FinUser, remarks = ''): FRec {
  if (!ok) need(String(remarks).trim(), 'A reason is required to reject a voucher.');
  return finCommit((d) => {
    const x = d.expenses.find((v) => v.id === id); need(!!x, 'Voucher not found.');
    need(x!.status === 'Pending Approval', 'This voucher has already been decided.');
    need(x!.createdBy !== actorName(user) || user.role === 'Finance Controller', 'A voucher cannot be approved by the person who raised it. Ask the Accounts Manager or Finance Controller.');
    x!.status = ok ? 'Approved' : 'Rejected'; x!.decidedBy = actorName(user); x!.decidedAt = nowIso(); x!.decisionRemarks = String(remarks).trim();
    x!.log.push(logLine(user, ok ? 'Voucher approved' : 'Voucher rejected', String(remarks).trim()));
    audit(d, user, 'Expense Management', ok ? 'Voucher approved' : 'Voucher rejected', x!.no, `${x!.head} · Rs. ${x!.amount}`);
    return x!;
  });
}

export function payExpense(id: string, p: { mode: string; ref?: string; accountId?: string }, user: FinUser): FRec {
  need(!!p.mode, 'Select the payment mode.');
  return finCommit((d) => {
    const x = d.expenses.find((v) => v.id === id); need(!!x, 'Voucher not found.');
    need(x!.status === 'Approved', 'Only an approved voucher can be paid.');
    const a = accountFor(d, p.mode, p.accountId || x!.accountId);
    needCash(d, a, money(x!.amount));
    const date = today();
    x!.status = 'Paid'; x!.paidAt = nowIso(); x!.paidBy = actorName(user); x!.mode = p.mode; x!.paymentRef = String(p.ref || ''); x!.accountId = a.id; x!.accountName = a.name;
    x!.log.push(logLine(user, 'Voucher paid', `${p.mode} · ${x!.amount}`));
    d.payments.push({ id: finUid('pay'), no: finNo(d, 'EPY', date), date, at: nowIso(), kind: 'Expense', expenseId: x!.id, expenseNo: x!.no, party: x!.payee, mode: p.mode, amount: -money(x!.amount), ref: x!.paymentRef, accountId: a.id, accountName: a.name, remarks: `${x!.head} · ${x!.narration}`, by: actorName(user), role: user.role });
    bankEntry(d, user, { accountId: a.id, date, kind: 'Payment', outAmt: x!.amount, mode: p.mode, refType: 'Expense', refNo: x!.no, narration: `${x!.head} · ${x!.payee}` });
    post(d, user, { date, narration: `${x!.head} paid to ${x!.payee}`, source: 'Expense', refNo: x!.no, lines: [
      { code: AC.expense, debit: x!.taxable, credit: 0 }, ...(x!.gst ? [{ code: AC.gst, debit: x!.gst, credit: 0 }] : []), { code: a.kind === 'Cash' ? AC.cash : AC.bank, debit: 0, credit: x!.amount },
    ] });
    audit(d, user, 'Expense Management', 'Voucher paid', x!.no, `${x!.payee} · ${p.mode} · Rs. ${x!.amount}`);
    return x!;
  });
}

// ================================================================ cash and bank
export type AccountForm = { code: string; name: string; kind: string; bankName: string; accountNo: string; ifsc: string; branch: string; opening: any; status: string };
export const emptyAccount = (): AccountForm => ({ code: '', name: '', kind: 'Bank', bankName: '', accountNo: '', ifsc: '', branch: '', opening: '0', status: 'Active' });
export const accountToForm = (a: FRec): AccountForm => ({ code: a.code, name: a.name, kind: a.kind, bankName: a.bankName, accountNo: a.accountNo, ifsc: a.ifsc, branch: a.branch, opening: String(a.opening), status: a.status });

export function saveAccount(f: AccountForm, user: FinUser, id?: string): FRec {
  const e: Record<string, string> = {};
  if (!String(f.code).trim()) e.code = 'Account code is required';
  if (!String(f.name).trim()) e.name = 'Account name is required';
  if (f.kind === 'Bank') { if (!String(f.bankName).trim()) e.bankName = 'Bank name is required'; if (!String(f.accountNo).trim()) e.accountNo = 'Account number is required'; }
  need(!Object.keys(e).length, errorText(e));
  return finCommit((d) => {
    const dup = d.accounts.find((a) => a.id !== id && String(a.code).toLowerCase() === String(f.code).trim().toLowerCase());
    need(!dup, `Account code ${f.code} is already used by ${dup?.name}.`);
    const existing = id ? d.accounts.find((a) => a.id === id) : undefined;
    need(!id || !!existing, 'Account not found.');
    const a: FRec = { id: existing?.id || finUid('acc'), code: String(f.code).trim().toUpperCase(), name: String(f.name).trim(), kind: f.kind, bankName: String(f.bankName).trim(), accountNo: String(f.accountNo).trim(), ifsc: String(f.ifsc).trim().toUpperCase(), branch: String(f.branch).trim(), opening: money(f.opening), status: f.status, log: existing?.log || [] };
    a.log = [...a.log, logLine(user, existing ? 'Account updated' : 'Account added', `${a.code} · ${a.name}`)];
    if (existing) Object.assign(existing, a); else d.accounts.push(a);
    audit(d, user, 'Cash & Bank', existing ? 'Account updated' : 'Account added', a.code, a.name);
    return existing || a;
  });
}

export const accountBalance = (fin: FinDb, accountId: string) => {
  const a = fin.accounts.find((x) => x.id === accountId);
  const t = fin.bankTxns.filter((x) => x.accountId === accountId);
  return money(num(a?.opening) + t.reduce((s, x) => s + num(x.inAmt) - num(x.outAmt), 0));
};

export function bankMovement(f: { kind: string; accountId: string; toAccountId?: string; date: string; amount: any; mode: string; ref: string; narration: string }, user: FinUser): FRec {
  const amount = money(f.amount);
  need(!!f.accountId, 'Select the account.');
  need(amount > 0, 'Enter the amount.');
  need(!!f.date && f.date <= today(), 'Enter a date that is not in the future.');
  need(!!String(f.narration).trim(), 'Write what this entry is for.');
  if (f.kind === 'Transfer') { need(!!f.toAccountId, 'Select the account the money goes to.'); need(f.toAccountId !== f.accountId, 'Choose two different accounts.'); }
  return finCommit((d) => {
    const from = d.accounts.find((a) => a.id === f.accountId); need(!!from, 'Account not found.');
    if (f.kind !== 'Deposit') { const bal = accountBalance(d, f.accountId); need(amount <= bal + 0.001, `Only ${bal} is available in ${from!.name}.`); }
    const date = f.date;
    if (f.kind === 'Deposit') bankEntry(d, user, { accountId: from!.id, date, kind: 'Deposit', inAmt: amount, mode: f.mode, refType: 'Deposit', refNo: String(f.ref).trim(), narration: String(f.narration).trim() });
    if (f.kind === 'Withdrawal') bankEntry(d, user, { accountId: from!.id, date, kind: 'Withdrawal', outAmt: amount, mode: f.mode, refType: 'Withdrawal', refNo: String(f.ref).trim(), narration: String(f.narration).trim() });
    if (f.kind === 'Transfer') {
      const to = d.accounts.find((a) => a.id === f.toAccountId); need(!!to, 'Account not found.');
      bankEntry(d, user, { accountId: from!.id, date, kind: 'Transfer Out', outAmt: amount, mode: f.mode, refType: 'Transfer', refNo: String(f.ref).trim(), narration: `To ${to!.name} · ${String(f.narration).trim()}` });
      bankEntry(d, user, { accountId: to!.id, date, kind: 'Transfer In', inAmt: amount, mode: f.mode, refType: 'Transfer', refNo: String(f.ref).trim(), narration: `From ${from!.name} · ${String(f.narration).trim()}` });
      post(d, user, { date, narration: `Transfer ${from!.name} to ${to!.name}`, source: 'Bank Transfer', refNo: String(f.ref).trim() || from!.code, lines: [
        { code: to!.kind === 'Cash' ? AC.cash : AC.bank, debit: amount, credit: 0 }, { code: from!.kind === 'Cash' ? AC.cash : AC.bank, debit: 0, credit: amount },
      ] });
    }
    audit(d, user, 'Cash & Bank', f.kind, from!.code, `Rs. ${amount} · ${String(f.narration).trim()}`);
    return d.bankTxns[d.bankTxns.length - 1];
  });
}

export const reconcileTxn = (id: string, on: boolean, user: FinUser) => finCommit((d) => {
  const t = d.bankTxns.find((x) => x.id === id); need(!!t, 'Entry not found.');
  t!.reconciled = on; t!.reconciledBy = on ? actorName(user) : ''; t!.reconciledAt = on ? nowIso() : '';
  return t!;
});

/** Cash counted at the end of a shift against what the system says was collected in cash. */
export function closeShift(f: { accountId: string; date: string; counted: any; remarks: string }, user: FinUser): FRec {
  const counted = money(f.counted);
  need(!!f.accountId, 'Select the cash account.');
  need(!!f.date, 'Select the date.');
  return finCommit((d) => {
    const a = d.accounts.find((x) => x.id === f.accountId); need(!!a, 'Account not found.');
    const t = d.bankTxns.filter((x) => x.accountId === f.accountId && x.date === f.date);
    const expected = money(t.reduce((s, x) => s + num(x.inAmt) - num(x.outAmt), 0));
    const variance = money(counted - expected);
    need(!variance || String(f.remarks).trim(), 'A difference must be explained in the remarks.');
    const rec: FRec = { id: finUid('btx'), no: finNo(d, 'SHF', f.date), accountId: a!.id, date: f.date, kind: 'Shift Closing', inAmt: 0, outAmt: 0, mode: 'Cash', refType: 'Shift', refNo: '', narration: `Counted ${counted} against ${expected}${variance ? ` · difference ${variance}` : ' · matched'}. ${String(f.remarks).trim()}`, expected, counted, variance, reconciled: true, by: actorName(user), at: nowIso() };
    d.bankTxns.push(rec);
    audit(d, user, 'Cash & Bank', variance ? 'Shift closed with a difference' : 'Shift closed', rec.no, rec.narration);
    return rec;
  });
}

// ================================================================ accounting
export type JournalLineIn = { code: string; debit: any; credit: any; note?: string };
function post(d: FinDb, user: FinUser, v: { date: string; narration: string; source: string; refNo: string; lines: { code: string; debit: any; credit: any; note?: string }[] }) {
  const lines = v.lines.map((l) => ({ code: l.code, name: acc(l.code)?.name || l.code, type: acc(l.code)?.type || '', debit: money(l.debit), credit: money(l.credit), note: String(l.note || '') })).filter((l) => l.debit || l.credit);
  const dr = money(lines.reduce((a, l) => a + l.debit, 0)); const cr = money(lines.reduce((a, l) => a + l.credit, 0));
  need(Math.abs(dr - cr) < 0.01, `This voucher does not balance: debit ${dr} against credit ${cr}.`);
  const j: FRec = { id: finUid('jv'), no: finNo(d, 'JV', v.date), date: v.date, narration: v.narration, source: v.source, refNo: v.refNo, lines, debit: dr, credit: cr, auto: v.source !== 'Manual', by: actorName(user), role: user.role, at: nowIso() };
  d.journals.push(j);
  return j;
}

/** A voucher entered by hand on the Accounting page. Debit must equal credit. */
export function postJournal(f: { date: string; narration: string; refNo?: string; lines: JournalLineIn[] }, user: FinUser): FRec {
  need(!!f.date, 'Voucher date is required.');
  need(f.date <= today(), 'The voucher date cannot be in the future.');
  need(!!String(f.narration).trim(), 'Narration is required.');
  const lines = f.lines.filter((l) => l.code && (num(l.debit) || num(l.credit)));
  need(lines.length >= 2, 'A voucher needs at least one debit and one credit line.');
  need(!lines.some((l) => num(l.debit) && num(l.credit)), 'A line can be either a debit or a credit, not both.');
  return finCommit((d) => {
    const j = post(d, user, { date: f.date, narration: String(f.narration).trim(), source: 'Manual', refNo: String(f.refNo || '').trim(), lines });
    audit(d, user, 'Accounting', 'Journal voucher posted', j.no, `${j.narration} · Rs. ${j.debit}`);
    return j;
  });
}

/** Account-by-account totals of every voucher in the period: the trial balance. */
export function trialBalance(fin: FinDb, from = '', to = '') {
  const rows = COA.map((a) => ({ ...a, debit: 0, credit: 0, balance: 0 }));
  for (const j of fin.journals) {
    if ((from && j.date < from) || (to && j.date > to)) continue;
    for (const l of j.lines) { const r = rows.find((x) => x.code === l.code); if (!r) continue; r.debit = money(r.debit + num(l.debit)); r.credit = money(r.credit + num(l.credit)); }
  }
  rows.forEach((r) => { r.balance = money(r.debit - r.credit); });
  return { rows: rows.filter((r) => r.debit || r.credit), debit: money(rows.reduce((a, r) => a + r.debit, 0)), credit: money(rows.reduce((a, r) => a + r.credit, 0)) };
}

/** GST on what the hospital billed (output) and on what it paid (input), rate by rate. */
export function gstSummary(fin: FinDb, from = '', to = '') {
  const inRange = (dt: string) => (!from || dt >= from) && (!to || dt <= to);
  const out: Record<string, { taxable: number; tax: number }> = {}; let exempt = 0;
  for (const b of fin.bills.filter((x) => x.status !== 'Cancelled' && x.status !== 'Draft' && inRange(x.date))) {
    for (const l of b.lines) {
      if (!num(l.gstPct)) { exempt = money(exempt + num(l.taxable)); continue; }
      const k = String(num(l.gstPct));
      out[k] = out[k] || { taxable: 0, tax: 0 };
      out[k].taxable = money(out[k].taxable + num(l.taxable)); out[k].tax = money(out[k].tax + num(l.gst));
    }
  }
  const input: Record<string, { taxable: number; tax: number }> = {};
  const add = (r: any) => { if (!num(r.gstPct)) return; const k = String(num(r.gstPct)); input[k] = input[k] || { taxable: 0, tax: 0 }; input[k].taxable = money(input[k].taxable + num(r.taxable)); input[k].tax = money(input[k].tax + num(r.gst)); };
  fin.vendorBills.filter((v) => ['Approved', 'Partially Paid', 'Paid'].includes(String(v.status)) && inRange(v.invoiceDate)).forEach(add);
  fin.expenses.filter((x) => x.status === 'Paid' && inRange(x.date)).forEach(add);
  const outTax = money(Object.values(out).reduce((a, r) => a + r.tax, 0));
  const inTax = money(Object.values(input).reduce((a, r) => a + r.tax, 0));
  return { out, input, exempt, outTax, inTax, payable: money(outTax - inTax) };
}

// ================================================================ receivables, payables and reports
const BUCKETS = ['0-30 days', '31-60 days', '61-90 days', 'Over 90 days'];
export const bucketOf = (days: number) => (days <= 30 ? BUCKETS[0] : days <= 60 ? BUCKETS[1] : days <= 90 ? BUCKETS[2] : BUCKETS[3]);
export { BUCKETS };

export function receivables(db: Db, fin: FinDb) {
  const rows = fin.bills.filter((b) => b.status !== 'Draft' && b.status !== 'Cancelled' && money(b.balance) > 0.001).map((b) => {
    const claim = fin.claims.find((c) => c.billId === b.id && c.status !== 'Rejected');
    const party = b.payerType === 'Insurance / TPA' ? [b.insurer, b.tpa].filter(Boolean).join(' / ') : b.payerType === 'Corporate' ? b.corporate : patientName(db, b.patientId);
    const days = daysOld(b.date);
    return { b, party, category: b.payerType, patient: patientName(db, b.patientId), days, bucket: bucketOf(days), balance: money(b.balance), claimStatus: claim?.status || '' };
  }).sort((x, y) => y.days - x.days);
  const total = money(rows.reduce((a, r) => a + r.balance, 0));
  const byBucket = BUCKETS.map((k) => ({ k, amount: money(rows.filter((r) => r.bucket === k).reduce((a, r) => a + r.balance, 0)), count: rows.filter((r) => r.bucket === k).length }));
  return { rows, total, byBucket };
}

export function payables(fin: FinDb) {
  const rows = fin.vendorBills.filter((v) => ['Approved', 'Partially Paid'].includes(String(v.status)) && money(v.balance) > 0.001).map((v) => {
    const days = daysOld(v.dueDate || v.invoiceDate);
    return { v, days, bucket: bucketOf(days), overdue: (v.dueDate || v.invoiceDate) < today(), balance: money(v.balance) };
  }).sort((a, b) => String(a.v.dueDate).localeCompare(String(b.v.dueDate)));
  const total = money(rows.reduce((a, r) => a + r.balance, 0));
  const byBucket = BUCKETS.map((k) => ({ k, amount: money(rows.filter((r) => r.bucket === k).reduce((a, r) => a + r.balance, 0)), count: rows.filter((r) => r.bucket === k).length }));
  return { rows, total, byBucket };
}

/** Money actually received and paid out in a period, mode by mode. */
export function collectionSummary(fin: FinDb, from: string, to: string) {
  const rows = fin.payments.filter((p) => (!from || p.date >= from) && (!to || p.date <= to));
  const byMode = PAY_MODES.concat(['Advance Adjustment']).map((m) => ({ m, amount: money(rows.filter((p) => p.mode === m && p.amount > 0).reduce((a, p) => a + p.amount, 0)), count: rows.filter((p) => p.mode === m && p.amount > 0).length })).filter((r) => r.count);
  const received = money(rows.filter((p) => p.amount > 0).reduce((a, p) => a + p.amount, 0));
  const paidOut = money(rows.filter((p) => p.amount < 0).reduce((a, p) => a - p.amount, 0));
  return { rows, byMode, received, paidOut, net: money(received - paidOut) };
}

export function revenueBreakup(db: Db, fin: FinDb, from: string, to: string) {
  const bills = fin.bills.filter((b) => b.status !== 'Draft' && b.status !== 'Cancelled' && (!from || b.date >= from) && (!to || b.date <= to));
  const byCategory = SERVICE_CATEGORIES.map((c) => ({ k: c, amount: money(bills.flatMap((b) => b.lines).filter((l: FRec) => l.category === c).reduce((a, l: FRec) => a + num(l.taxable), 0)) })).filter((r) => r.amount);
  const byDept = db.departments.map((dep) => {
    const ids = new Set(db.services.filter((s) => s.departmentId === dep.id).map((s) => s.id));
    return { k: dep.name, amount: money(bills.flatMap((b) => b.lines).filter((l: FRec) => ids.has(l.serviceId)).reduce((a, l: FRec) => a + num(l.taxable), 0)) };
  }).filter((r) => r.amount).sort((a, b) => b.amount - a.amount);
  const byPayer = PAYER_TYPES.map((p) => ({ k: p, amount: money(bills.filter((b) => b.payerType === p).reduce((a, b) => a + num(b.taxable), 0)) })).filter((r) => r.amount);
  const byType = ['OPD', 'IPD'].map((t) => ({ k: t, amount: money(bills.filter((b) => b.type === t).reduce((a, b) => a + num(b.taxable), 0)), count: bills.filter((b) => b.type === t).length }));
  return { bills, byCategory, byDept, byPayer, byType, gross: money(bills.reduce((a, b) => a + num(b.gross), 0)), discount: money(bills.reduce((a, b) => a + num(b.discount), 0)), revenue: money(bills.reduce((a, b) => a + num(b.taxable), 0)), tax: money(bills.reduce((a, b) => a + num(b.tax), 0)), net: money(bills.reduce((a, b) => a + num(b.net), 0)) };
}

export function plSummary(db: Db, fin: FinDb, from: string, to: string) {
  const rev = revenueBreakup(db, fin, from, to);
  const inRange = (dt: string) => (!from || dt >= from) && (!to || dt <= to);
  const expenseRows = EXPENSE_HEADS.map((h) => ({
    k: h,
    amount: money(fin.expenses.filter((x) => x.status === 'Paid' && x.head === h && inRange(x.date)).reduce((a, x) => a + num(x.taxable), 0)
      + fin.vendorBills.filter((v) => ['Approved', 'Partially Paid', 'Paid'].includes(String(v.status)) && v.head === h && inRange(v.invoiceDate)).reduce((a, v) => a + num(v.taxable), 0)),
  })).filter((r) => r.amount);
  const refunds = money(fin.refunds.filter((r) => ['Approved', 'Paid'].includes(String(r.status)) && inRange(r.date)).reduce((a, r) => a + num(r.amount), 0));
  const writeOff = money(fin.claims.filter((c) => c.status === 'Settled' && !c.toPatient && inRange(String(c.settledAt).slice(0, 10))).reduce((a, c) => a + num(c.shortfall), 0));
  const expense = money(expenseRows.reduce((a, r) => a + r.amount, 0) + refunds + writeOff);
  return { income: rev.revenue, discount: rev.discount, expenseRows, refunds, writeOff, expense, profit: money(rev.revenue - expense) };
}

export function cashFlow(fin: FinDb, from: string, to: string) {
  const rows = fin.bankTxns.filter((t) => t.kind !== 'Shift Closing' && (!from || t.date >= from) && (!to || t.date <= to));
  const inflow = money(rows.reduce((a, t) => a + num(t.inAmt), 0));
  const outflow = money(rows.reduce((a, t) => a + num(t.outAmt), 0));
  const opening = money(fin.accounts.reduce((a, x) => a + num(x.opening), 0) + fin.bankTxns.filter((t) => from && t.date < from).reduce((a, t) => a + num(t.inAmt) - num(t.outAmt), 0));
  return { rows, inflow, outflow, opening, closing: money(opening + inflow - outflow) };
}


export const billsOf = (fin: FinDb, patientId: string) => fin.bills.filter((b) => b.patientId === patientId && b.status !== 'Cancelled');
export const advancesOf = (fin: FinDb, patientId: string) => fin.advances.filter((a) => a.patientId === patientId && money(a.balance) > 0.001);
export const advanceBalance = (fin: FinDb, patientId: string) => money(advancesOf(fin, patientId).reduce((a, x) => a + num(x.balance), 0));
export const dueOf = (fin: FinDb, patientId: string) => money(billsOf(fin, patientId).filter((b) => b.status !== 'Draft').reduce((a, b) => a + num(b.balance), 0));
export const claimOf = (fin: FinDb, billId: string) => fin.claims.find((c) => c.billId === billId && c.status !== 'Rejected');

/** The nine workflow steps, with the stage this bill has reached. */
export function billSteps(fin: FinDb, b: FRec) {
  const claim = b ? claimOf(fin, b.id) : undefined;
  const disc = b ? fin.discounts.find((x) => x.billId === b.id) : undefined;
  const advUsed = b ? fin.payments.some((p) => p.billId === b.id && p.kind === 'Advance Adjustment') : false;
  const paidSome = b ? money(b.paid) > 0 : false;
  return [
    { k: 'Service / Consultation', done: !!b },
    { k: 'Charge Generation', done: !!b?.lines?.length, note: b ? `${b.lines.length} charge(s)` : '' },
    { k: 'Bill Creation', done: !!b, note: b?.no },
    { k: 'Advance / Payment', done: advUsed || paidSome, note: advUsed ? 'Advance adjusted' : paidSome ? 'Part payment received' : 'Not yet' },
    { k: 'Discount Approval', done: !disc || disc.status === 'Approved', bad: disc?.status === 'Rejected', note: disc ? `${disc.no} · ${disc.status}` : 'Not required' },
    { k: 'Final Invoice', done: !!b && b.status !== 'Draft', note: b?.invoiceNo },
    { k: 'Payment Settlement', done: b?.status === 'Paid', note: claim ? `Claim ${claim.status}` : b ? `Balance ${b.balance}` : '' },
    { k: 'Receipt', done: !!b?.payments?.length, note: b?.payments?.length ? b.payments[b.payments.length - 1].receiptNo : '' },
    { k: 'Financial Reports', done: b?.status === 'Paid' },
  ];
}
