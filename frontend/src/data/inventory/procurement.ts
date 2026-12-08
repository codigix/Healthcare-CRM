/**
 * Phases 3-5: Purchase Requisition -> PR Approval -> RFQ -> Vendor Quotations -> Comparison / Vendor Selection -> Purchase Order.
 * The documents are linked: a PR can come from a department request's shortage, an RFQ is filled from approved PRs,
 * the selected quotation creates the PO, and the PO later fills the Goods Receipt.
 */
import { type Actor, type InvDb, type Rec, InvError, actorName, addDays, blank, byId, commit, docNo, fyOf, isWhole, logTo, must, nowIso, round2, today, uid } from './store';
import { avgRate, itemOf, lastRate, onHand } from './stock';
import { lineCheck, prQtyFor } from './requests';
import { GST_RATES } from './items';
import { PAYMENT_TERMS, mainWarehouse, vendorUsable } from './masters';

const fail = (e: Record<string, string>) => { const k = Object.keys(e); if (k.length) throw new InvError(k.length === 1 ? e[k[0]] : `Please correct the ${k.length} fields marked in red`); };
const actingAdmin = (u: Actor) => u?.role === 'Inventory Admin';

// ================================================================ purchase requisition
export type PrLine = { itemId: string; qty: string | number; estRate: string | number; remarks?: string };
export type PrForm = { date: string; department: string; requestId: string; requiredDate: string; priority: string; justification: string; attachments: { name: string }[]; lines: PrLine[] };
export const PR_OPEN = ['Draft', 'Sent Back'];
export const prTotal = (lines: any[]) => round2(lines.reduce((a, l) => a + Number(l.qty || 0) * Number(l.estRate || 0), 0));

/** A new PR filled from the uncovered shortage of a department request. */
export function prFromRequest(d: InvDb, requestId: string): PrForm {
  const q = must(byId(d.requests, requestId), 'Request');
  const lines = q.lines.map((l: Rec) => ({ l, c: lineCheck(d, q, l) })).filter((x: any) => x.c.uncovered > 0)
    .map((x: any) => ({ itemId: x.l.itemId, qty: String(x.c.uncovered), estRate: String(lastRate(d, x.l.itemId) || avgRate(d, x.l.itemId) || ''), remarks: '' }));
  return { date: today(), department: q.department, requestId: q.id, requiredDate: q.requiredDate < today() ? today() : q.requiredDate, priority: q.priority, justification: `Shortage against department request ${q.no}`, attachments: [], lines };
}

export function validatePR(d: InvDb, f: PrForm, id?: string) {
  const e: Record<string, string> = {};
  if (!f.department) e.department = 'Department is required';
  if (!f.requiredDate) e.requiredDate = 'Required Date is required'; else if (f.requiredDate < f.date) e.requiredDate = 'Required Date cannot be before the PR date';
  if (!f.priority) e.priority = 'Priority is required';
  if (String(f.justification || '').trim().length < 10) e.justification = 'Write a justification of at least 10 characters';
  const q = f.requestId ? byId(d.requests, f.requestId) : null;
  if (f.requestId && !q) e.requestId = 'The referenced request no longer exists';
  if (q && q.department !== f.department) e.department = 'Department must match the referenced request';
  const seen = new Set<string>(); let any = false;
  f.lines.forEach((l, i) => {
    if (!l.itemId && blank(l.qty)) return; any = true;
    const it = itemOf(d, l.itemId);
    if (!it) e[`l${i}`] = 'Choose the item';
    else if (it.status !== 'Active') e[`l${i}`] = 'This item is inactive';
    else if (seen.has(l.itemId)) e[`l${i}`] = 'This item is already in the list';
    else if (!isWhole(l.qty) || Number(l.qty) <= 0) e[`l${i}`] = 'Quantity must be a whole number above 0';
    else if (!(Number(l.estRate) > 0)) e[`l${i}`] = 'Estimated rate must be above 0';
    else if (q) {
      const rl = q.lines.find((x: Rec) => x.itemId === l.itemId);
      if (!rl) e[`l${i}`] = `Not in request ${q.no}`;
      else {
        // Other live PRs for this request line plus this one may not exceed what the department still needs.
        const c = lineCheck(d, q, rl);
        const mine = id ? (byId(d.prs, id)?.lines || []).filter((x: Rec) => x.itemId === l.itemId).reduce((a: number, x: Rec) => a + Number(x.qty), 0) : 0;
        const others = c.onPr - mine;
        if (Number(l.qty) + others > c.pending) e[`l${i}`] = `${q.no} needs ${c.pending} more; ${others} is already in other PRs`;
      }
    }
    seen.add(l.itemId);
  });
  if (!any) e.lines = 'Add at least one item';
  if (id) { const p = byId(d.prs, id); if (p && !PR_OPEN.includes(p.status)) e.form = `A PR that is ${p.status} cannot be edited`; }
  return e;
}
export function savePR(f: PrForm, user: Actor, submit: boolean, id?: string) {
  return commit((d) => {
    fail(validatePR(d, f, id));
    const lines = f.lines.filter((l) => l.itemId).map((l) => ({ itemId: l.itemId, qty: Number(l.qty), estRate: Number(l.estRate), amount: round2(Number(l.qty) * Number(l.estRate)), stockAtPr: onHand(d, l.itemId), remarks: String(l.remarks || '').trim() }));
    const head = { date: f.date, department: f.department, requestId: f.requestId || '', requiredDate: f.requiredDate, priority: f.priority, justification: String(f.justification).trim(), attachments: f.attachments || [], lines, estimate: prTotal(lines) };
    let p: Rec;
    if (!id) { p = { id: uid('pr'), no: docNo(d, 'PR', f.date), ...head, status: 'Draft', createdAt: nowIso(), createdBy: actorName(user), log: [] }; d.prs.push(p); logTo(p, user, 'Created', f.requestId ? `From ${byId(d.requests, f.requestId)?.no}` : ''); }
    else { p = must(byId(d.prs, id), 'PR'); Object.assign(p, head); logTo(p, user, 'Edited'); }
    if (submit) { p.status = 'Pending Approval'; logTo(p, user, 'Submitted for approval', `Estimate Rs. ${p.estimate}`); }
    return p;
  });
}
export function cancelPR(id: string, user: Actor, reason: string) {
  return commit((d) => {
    const p = must(byId(d.prs, id), 'PR');
    if (blank(reason)) throw new InvError('Give the reason');
    if (!['Draft', 'Sent Back', 'Pending Approval', 'Approved'].includes(p.status)) throw new InvError(`A PR that is ${p.status} cannot be cancelled`);
    if (d.rfqs.some((r) => r.prIds.includes(id) && r.status !== 'Cancelled') || d.pos.some((o) => (o.prIds || []).includes(id) && o.status !== 'Cancelled')) throw new InvError('An RFQ or PO already uses this PR. Cancel that first.');
    p.status = 'Cancelled'; logTo(p, user, 'Cancelled', reason);
  });
}

/** Department budget for the financial year: total, already committed by approved PRs, and what is left. */
export function budgetOf(d: InvDb, department: string, exceptPrId?: string, date = today()) {
  const fy = fyOf(date);
  const total = d.budgets.find((b) => b.department === department && b.fy === fy)?.amount || 0;
  const committed = d.prs.filter((p) => p.id !== exceptPrId && p.department === department && fyOf(p.date) === fy && ['Approved', 'RFQ Created', 'PO Created', 'Closed'].includes(p.status)).reduce((a, p) => a + p.estimate, 0);
  return { fy, total, committed: round2(committed), available: round2(total - committed) };
}
export function decidePR(id: string, decision: 'Approve' | 'Reject' | 'Send Back', user: Actor, remarks: string) {
  return commit((d) => {
    const p = must(byId(d.prs, id), 'PR');
    if (p.status !== 'Pending Approval') throw new InvError(`This PR is ${p.status}; only PRs pending approval can be decided`);
    if (decision !== 'Approve' && blank(remarks)) throw new InvError(`Give the reason to ${decision === 'Reject' ? 'reject' : 'send back'} the PR`);
    if (decision === 'Approve') {
      const b = budgetOf(d, p.department, p.id, p.date);
      if (p.estimate > b.available && blank(remarks)) throw new InvError(`This PR (Rs. ${p.estimate}) is over the remaining ${p.department} budget (Rs. ${b.available}). Write approval remarks to approve it anyway.`);
      if (p.createdBy === actorName(user) && !actingAdmin(user)) throw new InvError('The person who raised the PR cannot approve it');
    }
    p.status = decision === 'Approve' ? 'Approved' : decision === 'Reject' ? 'Rejected' : 'Sent Back';
    p.decidedBy = actorName(user); p.decidedAt = nowIso(); p.decisionRemarks = String(remarks || '').trim();
    logTo(p, user, decision === 'Approve' ? 'Approved' : decision === 'Reject' ? 'Rejected' : 'Sent back', remarks);
  });
}
/** Approved PRs not yet used by a live RFQ or PO. */
export const freePRs = (d: InvDb, exceptRfqId?: string) => d.prs.filter((p) => p.status === 'Approved'
  && !d.rfqs.some((r) => r.id !== exceptRfqId && r.status !== 'Cancelled' && r.prIds.includes(p.id))
  && !d.pos.some((o) => o.status !== 'Cancelled' && (o.prIds || []).includes(p.id)));
export const requestOfPr = (d: InvDb, p: Rec) => (p.requestId ? byId(d.requests, p.requestId) : null);
export { prQtyFor };

// ================================================================ RFQ
export type RfqForm = { date: string; prIds: string[]; vendorIds: string[]; lines: { itemId: string; qty: number | string; specs: string }[]; deadline: string; deliveryDate: string; terms: string };
/** RFQ item lines added up from the chosen PRs. */
export function rfqLinesFromPRs(d: InvDb, prIds: string[], keep: RfqForm['lines'] = []) {
  const map = new Map<string, number>();
  for (const id of prIds) for (const l of byId(d.prs, id)?.lines || []) map.set(l.itemId, (map.get(l.itemId) || 0) + Number(l.qty));
  return [...map.entries()].map(([itemId, qty]) => ({ itemId, qty, specs: keep.find((k) => k.itemId === itemId)?.specs || '' }));
}
export function validateRFQ(d: InvDb, f: RfqForm, id?: string) {
  const e: Record<string, string> = {};
  const free = new Set(freePRs(d, id).map((p) => p.id));
  if (!f.prIds.length) e.prIds = 'Choose at least one approved PR';
  else if (f.prIds.some((p) => !free.has(p))) e.prIds = 'A chosen PR is not approved or is already used by another RFQ / PO';
  if (!f.vendorIds.length) e.vendorIds = 'Choose at least one vendor';
  else if (f.vendorIds.some((v) => !vendorUsable(byId(d.vendors, v)))) e.vendorIds = 'Only approved, active vendors can receive an RFQ';
  if (!f.deadline) e.deadline = 'Quotation Deadline is required'; else if (f.deadline < f.date) e.deadline = 'Deadline cannot be before the RFQ date';
  if (!f.deliveryDate) e.deliveryDate = 'Delivery Date is required'; else if (f.deadline && f.deliveryDate < f.deadline) e.deliveryDate = 'Delivery Date must be after the quotation deadline';
  if (!f.lines.length) e.lines = 'No items: choose PRs';
  f.lines.forEach((l, i) => { if (!isWhole(l.qty) || Number(l.qty) <= 0) e[`l${i}`] = 'Quantity must be a whole number above 0'; });
  if (id) { const r = byId(d.rfqs, id); if (r && r.status !== 'Draft') e.form = `An RFQ that is ${r.status} cannot be edited`; }
  return e;
}
export function saveRFQ(f: RfqForm, user: Actor, send: boolean, id?: string) {
  return commit((d) => {
    fail(validateRFQ(d, f, id));
    const head = { date: f.date, prIds: [...f.prIds], vendorIds: [...f.vendorIds], lines: f.lines.map((l) => ({ itemId: l.itemId, qty: Number(l.qty), specs: String(l.specs || '').trim() })), deadline: f.deadline, deliveryDate: f.deliveryDate, terms: String(f.terms || '').trim() };
    let r: Rec;
    if (!id) { r = { id: uid('rfq'), no: docNo(d, 'RFQ', f.date), ...head, status: 'Draft', createdAt: nowIso(), createdBy: actorName(user), log: [] }; d.rfqs.push(r); logTo(r, user, 'Created'); }
    else { r = must(byId(d.rfqs, id), 'RFQ'); Object.assign(r, head); logTo(r, user, 'Edited'); }
    if (send) sendRfqOn(d, r, user);
    return r;
  });
}
function sendRfqOn(d: InvDb, r: Rec, user: Actor) {
  if (r.status !== 'Draft') throw new InvError(`This RFQ is already ${r.status}`);
  r.status = 'Sent'; r.sentAt = nowIso();
  for (const id of r.prIds) { const p = byId(d.prs, id); if (p) { p.status = 'RFQ Created'; logTo(p, user, 'RFQ sent', r.no); } }
  logTo(r, user, 'Sent to vendors', r.vendorIds.map((v: string) => byId(d.vendors, v)?.name).join(', '));
}
export const sendRFQ = (id: string, user: Actor) => commit((d) => sendRfqOn(d, must(byId(d.rfqs, id), 'RFQ'), user));
export function cancelRFQ(id: string, user: Actor, reason: string) {
  return commit((d) => {
    const r = must(byId(d.rfqs, id), 'RFQ');
    if (blank(reason)) throw new InvError('Give the reason');
    if (!['Draft', 'Sent', 'Quotations Received'].includes(r.status)) throw new InvError(`An RFQ that is ${r.status} cannot be cancelled`);
    r.status = 'Cancelled'; logTo(r, user, 'Cancelled', reason);
    for (const id2 of r.prIds) { const p = byId(d.prs, id2); if (p && p.status === 'RFQ Created') { p.status = 'Approved'; logTo(p, user, 'RFQ cancelled', r.no); } }
    d.quotations.filter((q) => q.rfqId === id).forEach((q) => { q.status = 'Rejected'; });
  });
}

// ================================================================ quotations
export type QuoteLine = { itemId: string; qty: number; rate: string | number; discountPct: string | number; gstPct: string | number; brandOffered: string; specCompliant: string };
export type QuoteForm = { rfqId: string; vendorId: string; quoteRef: string; quoteDate: string; validTill: string; deliveryDays: string | number; paymentTerms: string; creditDays: string | number; freight: string | number; remarks: string; lines: QuoteLine[] };
export const lineCalc = (l: any) => {
  const gross = Number(l.qty || 0) * Number(l.rate || 0); const disc = round2(gross * Number(l.discountPct || 0) / 100); const taxable = round2(gross - disc);
  const tax = round2(taxable * Number(l.gstPct || 0) / 100); return { gross: round2(gross), disc, taxable, tax, net: round2(taxable + tax) };
};
export const docTotals = (lines: any[], freight: any = 0) => {
  const c = lines.map(lineCalc); const sum = (k: 'gross' | 'disc' | 'taxable' | 'tax' | 'net') => round2(c.reduce((a, x) => a + x[k], 0));
  return { gross: sum('gross'), disc: sum('disc'), taxable: sum('taxable'), tax: sum('tax'), freight: round2(Number(freight || 0)), total: round2(sum('net') + Number(freight || 0)) };
};
export function quoteFromRfq(d: InvDb, rfqId: string, vendorId: string): QuoteForm {
  const r = must(byId(d.rfqs, rfqId), 'RFQ'); const v = byId(d.vendors, vendorId);
  return { rfqId, vendorId, quoteRef: '', quoteDate: today(), validTill: addDays(today(), 30), deliveryDays: '', paymentTerms: v?.paymentTerms || 'Net 30', creditDays: String(v?.creditDays ?? 30), freight: '0', remarks: '',
    lines: r.lines.map((l: Rec) => ({ itemId: l.itemId, qty: l.qty, rate: '', discountPct: '0', gstPct: String(itemOf(d, l.itemId)?.gstRate ?? 12), brandOffered: '', specCompliant: 'Yes' })) };
}
export function validateQuote(d: InvDb, f: QuoteForm, id?: string) {
  const e: Record<string, string> = {}; const r = byId(d.rfqs, f.rfqId);
  if (!r) e.rfqId = 'Choose the RFQ'; else if (!['Sent', 'Quotations Received'].includes(r.status)) e.rfqId = `RFQ ${r.no} is ${r.status}; quotations can only be entered for a sent RFQ`;
  if (!f.vendorId) e.vendorId = 'Choose the vendor';
  else if (r && !r.vendorIds.includes(f.vendorId)) e.vendorId = 'This vendor was not invited in the RFQ';
  else if (d.quotations.some((q) => q.id !== id && q.rfqId === f.rfqId && q.vendorId === f.vendorId)) e.vendorId = 'This vendor\'s quotation is already entered';
  if (blank(f.quoteRef)) e.quoteRef = 'Vendor quotation number is required';
  if (!f.quoteDate) e.quoteDate = 'Quotation Date is required';
  if (!f.validTill) e.validTill = 'Valid Till is required'; else if (f.validTill < f.quoteDate) e.validTill = 'Valid Till cannot be before the quotation date';
  if (!isWhole(f.deliveryDays) || Number(f.deliveryDays) < 0) e.deliveryDays = 'Delivery days must be a whole number';
  if (!f.paymentTerms) e.paymentTerms = 'Payment Terms are required';
  if (!isWhole(f.creditDays) || Number(f.creditDays) < 0) e.creditDays = 'Credit days must be a whole number';
  if (Number(f.freight || 0) < 0) e.freight = 'Freight cannot be negative';
  f.lines.forEach((l, i) => {
    if (!(Number(l.rate) > 0)) e[`l${i}`] = 'Enter the unit price';
    else if (Number(l.discountPct) < 0 || Number(l.discountPct) > 100) e[`l${i}`] = 'Discount must be 0 to 100%';
    else if (!GST_RATES.includes(Number(l.gstPct))) e[`l${i}`] = 'Choose a GST slab';
  });
  return e;
}
export function saveQuote(f: QuoteForm, user: Actor, id?: string) {
  return commit((d) => {
    fail(validateQuote(d, f, id));
    const r = must(byId(d.rfqs, f.rfqId), 'RFQ');
    const lines = f.lines.map((l) => ({ itemId: l.itemId, qty: Number(l.qty), rate: Number(l.rate), discountPct: Number(l.discountPct || 0), gstPct: Number(l.gstPct), brandOffered: String(l.brandOffered || '').trim(), specCompliant: l.specCompliant || 'Yes' }));
    const head = { rfqId: f.rfqId, vendorId: f.vendorId, quoteRef: String(f.quoteRef).trim(), quoteDate: f.quoteDate, validTill: f.validTill, deliveryDays: Number(f.deliveryDays), paymentTerms: f.paymentTerms, creditDays: Number(f.creditDays), freight: Number(f.freight || 0), remarks: String(f.remarks || '').trim(), lines, total: docTotals(lines, f.freight).total, lateEntry: f.quoteDate > r.deadline };
    let q: Rec;
    if (!id) { q = { id: uid('qt'), no: docNo(d, 'QT', f.quoteDate), ...head, status: 'Received', createdAt: nowIso(), createdBy: actorName(user), log: [] }; d.quotations.push(q); logTo(q, user, 'Entered', head.lateEntry ? 'Received after the RFQ deadline' : ''); }
    else { q = must(byId(d.quotations, id), 'Quotation'); if (q.status !== 'Received') throw new InvError(`A ${q.status} quotation cannot be edited`); Object.assign(q, head); logTo(q, user, 'Edited'); }
    if (r.status === 'Sent') { r.status = 'Quotations Received'; logTo(r, user, 'First quotation received', q.no); }
    return q;
  });
}

/** Comparison of the quotations of one RFQ: totals, rank (L1 = lowest total among spec-compliant quotations). */
export function compareRfq(d: InvDb, rfqId: string) {
  const qs = d.quotations.filter((q) => q.rfqId === rfqId && q.status !== 'Rejected');
  const rows = qs.map((q) => ({ q, t: docTotals(q.lines, q.freight), compliant: q.lines.every((l: Rec) => l.specCompliant === 'Yes'), expired: q.validTill < today() }));
  const ranked = [...rows].filter((r) => r.compliant).sort((a, b) => a.t.total - b.t.total);
  return rows.map((r) => ({ ...r, rank: r.compliant ? ranked.indexOf(r) + 1 : 0 }));
}
/** Awards the RFQ to one quotation and creates the Purchase Order draft from it. */
export function selectVendor(rfqId: string, quotationId: string, user: Actor, justification: string, warehouseId: string) {
  return commit((d) => {
    const r = must(byId(d.rfqs, rfqId), 'RFQ'); const q = must(byId(d.quotations, quotationId), 'Quotation');
    if (r.status !== 'Quotations Received') throw new InvError(`RFQ ${r.no} is ${r.status}`);
    if (q.rfqId !== r.id) throw new InvError('This quotation belongs to another RFQ');
    if (q.validTill < today()) throw new InvError(`Quotation ${q.quoteRef} expired on ${q.validTill}. Ask the vendor to extend it.`);
    if (!vendorUsable(byId(d.vendors, q.vendorId))) throw new InvError('This vendor is no longer approved / active');
    const cmp = compareRfq(d, rfqId); const mine = cmp.find((c) => c.q.id === q.id);
    if (mine && mine.rank !== 1 && blank(justification)) throw new InvError('This is not the L1 (lowest compliant) quotation. Write the justification for choosing it.');
    if (!warehouseId) throw new InvError('Choose the delivery location');
    q.status = 'Selected'; q.selectedBy = actorName(user); q.selectedAt = nowIso(); q.justification = String(justification || '').trim();
    d.quotations.filter((x) => x.rfqId === r.id && x.id !== q.id && x.status === 'Received').forEach((x) => { x.status = 'Not Selected'; });
    r.status = 'Closed'; r.awardedQuotationId = q.id; logTo(r, user, 'Vendor selected', `${byId(d.vendors, q.vendorId)?.name} · ${q.quoteRef}${mine?.rank === 1 ? ' (L1)' : ` (L${mine?.rank || '-'}): ${justification}`}`);
    const po = newPoOn(d, { vendorId: q.vendorId, prIds: r.prIds, rfqId: r.id, quotationId: q.id, warehouseId, paymentTerms: q.paymentTerms, creditDays: q.creditDays, freight: q.freight, remarks: '',
      lines: q.lines.map((l: Rec) => ({ itemId: l.itemId, qty: l.qty, rate: l.rate, discountPct: l.discountPct, gstPct: l.gstPct, expectedDate: addDays(today(), q.deliveryDays || 7) })) }, user, 'From quotation');
    for (const id of r.prIds) { const p = byId(d.prs, id); if (p) { p.status = 'PO Created'; logTo(p, user, 'PO created', po.no); } }
    logTo(q, user, 'Selected', po.no);
    return po;
  });
}

// ================================================================ purchase orders
export type PoLine = { itemId: string; qty: string | number; rate: string | number; discountPct: string | number; gstPct: string | number; expectedDate: string };
export type PoForm = { vendorId: string; prIds: string[]; rfqId?: string; quotationId?: string; warehouseId: string; paymentTerms: string; creditDays: string | number; freight: string | number; remarks: string; lines: PoLine[]; amendReason?: string };
export const PO_RECEIVABLE = ['Sent to Vendor', 'Partially Received'];
export const termsDays = (t: string) => PAYMENT_TERMS.find(([k]) => k === t)?.[1] ?? 30;

/** Quantity of a PO line counted as received: accepted + quarantined on generated GRNs, everything received on receipts still in QC. Rejected goods stay pending (the vendor must replace them). */
export function receivedFor(d: InvDb, poId: string, lineIdx: number) {
  let n = 0;
  for (const g of d.grns) {
    if (g.poId !== poId || g.status === 'Cancelled') continue;
    for (const l of g.lines) if (l.lineIdx === lineIdx) n += g.status === 'GRN Generated' ? (l.acceptedQty || 0) + (l.quarantineQty || 0) : (l.receivedQty || 0);
  }
  return n;
}
export const poPending = (d: InvDb, po: Rec, i: number) => Math.max(0, po.lines[i].qty - receivedFor(d, po.id, i));

export function validatePO(d: InvDb, f: PoForm, id?: string) {
  const e: Record<string, string> = {};
  if (!f.vendorId) e.vendorId = 'Vendor is required'; else if (!vendorUsable(byId(d.vendors, f.vendorId))) e.vendorId = 'Only approved, active vendors can get a PO';
  if (!f.warehouseId) e.warehouseId = 'Delivery Location is required';
  if (!f.paymentTerms) e.paymentTerms = 'Payment Terms are required';
  if (!isWhole(f.creditDays) || Number(f.creditDays) < 0) e.creditDays = 'Credit days must be a whole number';
  if (Number(f.freight || 0) < 0) e.freight = 'Freight cannot be negative';
  if (!id && !f.quotationId) {
    if (!f.prIds.length) e.prIds = 'A direct PO needs at least one approved PR';
    const free = new Set(freePRs(d).map((p) => p.id));
    if (f.prIds.some((p) => !free.has(p))) e.prIds = 'A chosen PR is not approved or is already in an RFQ / PO';
    if (String(f.remarks || '').trim().length < 10) e.remarks = 'A direct PO (without RFQ) needs a reason, e.g. rate contract or single source';
  }
  const po = id ? byId(d.pos, id) : null; const seen = new Set<string>(); let any = false;
  f.lines.forEach((l, i) => {
    if (!l.itemId) return; any = true;
    const rec = po ? receivedFor(d, po.id, i) : 0;
    if (seen.has(l.itemId)) e[`l${i}`] = 'Item repeated';
    else if (!isWhole(l.qty) || Number(l.qty) <= 0) e[`l${i}`] = 'Quantity must be a whole number above 0';
    else if (Number(l.qty) < rec) e[`l${i}`] = `${rec} already received: quantity cannot go below that`;
    else if (!(Number(l.rate) > 0)) e[`l${i}`] = 'Rate must be above 0';
    else if (Number(l.discountPct) < 0 || Number(l.discountPct) > 100) e[`l${i}`] = 'Discount must be 0 to 100%';
    else if (!GST_RATES.includes(Number(l.gstPct))) e[`l${i}`] = 'Choose a GST slab';
    else if (!l.expectedDate) e[`l${i}`] = 'Expected delivery date is required';
    seen.add(l.itemId);
  });
  if (!any) e.lines = 'Add at least one item';
  if (po && !['Draft'].includes(po.status) && !f.amendReason) e.form = `A PO that is ${po.status} can only be changed with Amend PO`;
  if (f.amendReason !== undefined && blank(f.amendReason)) e.amendReason = 'Give the reason for the amendment';
  return e;
}
function newPoOn(d: InvDb, f: any, user: Actor, note: string) {
  const lines = f.lines.map((l: any) => ({ itemId: l.itemId, qty: Number(l.qty), rate: Number(l.rate), discountPct: Number(l.discountPct || 0), gstPct: Number(l.gstPct), expectedDate: l.expectedDate }));
  const po = { id: uid('po'), no: docNo(d, 'PO'), date: today(), vendorId: f.vendorId, prIds: [...(f.prIds || [])], rfqId: f.rfqId || '', quotationId: f.quotationId || '', warehouseId: f.warehouseId, paymentTerms: f.paymentTerms, creditDays: Number(f.creditDays), freight: Number(f.freight || 0), remarks: String(f.remarks || '').trim(), lines, ...docTotals(lines, f.freight), revision: 0, status: 'Draft', amendments: [], createdAt: nowIso(), createdBy: actorName(user), log: [] };
  logTo(po, user, 'Created', note); d.pos.push(po); return po;
}
/** Save a draft PO (new direct PO from approved PRs, an edit of a draft, or an amendment of an approved PO). */
export function savePO(f: PoForm, user: Actor, id?: string) {
  return commit((d) => {
    fail(validatePO(d, f, id));
    if (!id) {
      const po = newPoOn(d, f, user, 'Direct PO (no RFQ)');
      for (const p of f.prIds) { const pr = byId(d.prs, p); if (pr) { pr.status = 'PO Created'; logTo(pr, user, 'PO created', po.no); } }
      return po;
    }
    const po = must(byId(d.pos, id), 'PO');
    const lines = f.lines.filter((l) => l.itemId).map((l) => ({ itemId: l.itemId, qty: Number(l.qty), rate: Number(l.rate), discountPct: Number(l.discountPct || 0), gstPct: Number(l.gstPct), expectedDate: l.expectedDate }));
    const amend = po.status !== 'Draft';
    if (amend) {
      const changes = lines.map((l, i) => { const o = po.lines[i]; return o && (o.qty !== l.qty || o.rate !== l.rate || o.discountPct !== l.discountPct || o.gstPct !== l.gstPct || o.expectedDate !== l.expectedDate) ? `${itemOf(d, l.itemId)?.name}: ${o.qty}@${o.rate} -> ${l.qty}@${l.rate}` : ''; }).filter(Boolean);
      if (!changes.length && po.warehouseId === f.warehouseId && po.paymentTerms === f.paymentTerms && Number(po.freight) === Number(f.freight || 0)) throw new InvError('Nothing was changed');
      po.revision += 1; po.amendments.push({ revision: po.revision, at: nowIso(), by: actorName(user), reason: String(f.amendReason).trim(), changes, previousTotal: po.total });
      po.status = 'Draft'; logTo(po, user, `Amended (rev. ${po.revision})`, `${f.amendReason}. Needs approval again.`);
    } else logTo(po, user, 'Edited');
    Object.assign(po, { warehouseId: f.warehouseId, paymentTerms: f.paymentTerms, creditDays: Number(f.creditDays), freight: Number(f.freight || 0), remarks: String(f.remarks || '').trim(), lines, ...docTotals(lines, f.freight) });
    return po;
  });
}
export function approvePO(id: string, user: Actor, remarks: string) {
  return commit((d) => {
    const po = must(byId(d.pos, id), 'PO');
    if (po.status !== 'Draft') throw new InvError(`This PO is ${po.status}; only a draft PO can be approved`);
    if (!vendorUsable(byId(d.vendors, po.vendorId))) throw new InvError('The vendor is no longer approved / active');
    if (po.createdBy === actorName(user) && !actingAdmin(user)) throw new InvError('The person who prepared the PO cannot approve it');
    po.status = po.lines.some((_: Rec, i: number) => receivedFor(d, po.id, i) > 0) ? 'Partially Received' : 'Approved';
    po.approvedBy = actorName(user); po.approvedAt = nowIso(); logTo(po, user, 'Approved', remarks);
  });
}
export function sendPO(id: string, user: Actor, via: string) {
  return commit((d) => {
    const po = must(byId(d.pos, id), 'PO');
    if (po.status !== 'Approved') throw new InvError(po.status === 'Draft' ? 'Approve the PO before sending it' : `This PO is already ${po.status}`);
    po.status = 'Sent to Vendor'; po.sentAt = nowIso(); po.sentVia = via; logTo(po, user, 'Sent to vendor', via);
  });
}
export function cancelPO(id: string, user: Actor, reason: string) {
  return commit((d) => {
    const po = must(byId(d.pos, id), 'PO');
    if (blank(reason)) throw new InvError('Give the reason');
    if (d.grns.some((g) => g.poId === id && g.status !== 'Cancelled')) throw new InvError('Goods were already received on this PO; it cannot be cancelled. Short-close it instead.');
    if (['Cancelled', 'Closed', 'Fully Received'].includes(po.status)) throw new InvError(`A ${po.status} PO cannot be cancelled`);
    po.status = 'Cancelled'; logTo(po, user, 'Cancelled', reason);
    for (const p of po.prIds) { const pr = byId(d.prs, p); if (pr && pr.status === 'PO Created') { pr.status = 'Approved'; logTo(pr, user, 'PO cancelled', po.no); } }
  });
}
export function shortClosePO(id: string, user: Actor, reason: string) {
  return commit((d) => {
    const po = must(byId(d.pos, id), 'PO');
    if (po.status !== 'Partially Received') throw new InvError('Only a partially received PO can be short-closed');
    if (blank(reason)) throw new InvError('Give the reason');
    if (d.grns.some((g) => g.poId === id && ['Pending QC', 'Inspected'].includes(g.status))) throw new InvError('A receipt of this PO is still in quality inspection');
    po.status = 'Closed'; logTo(po, user, 'Short-closed', reason);
  });
}
export const actorIsAdmin = actingAdmin;
export { mainWarehouse };
