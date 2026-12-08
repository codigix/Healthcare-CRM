/**
 * Phase 8: Purchase Invoice -> Invoice Verification (three-way match PO + GRN + invoice) -> Approval -> Accounts -> Payment.
 */
import { type Actor, type InvDb, type Rec, InvError, actorName, addDays, blank, byId, commit, docNo, logTo, must, nowIso, round2, today, uid } from './store';
import { grnTax, grnValue } from './receiving';

/** Allowed difference between the invoice and the PO / GRN value: 0.5% or Rs. 10, whichever is more. */
export const tolerance = (amount: number) => Math.max(10, round2(amount * 0.005));
export const PAY_MODES = ['NEFT', 'RTGS', 'IMPS', 'Cheque', 'UPI', 'Cash'];
export const balanceOf = (inv: Rec) => round2(inv.totalAmount - (inv.payments || []).reduce((a: number, p: Rec) => a + p.amount, 0) - (inv.creditApplied || 0));
export const isOverdue = (inv: Rec) => !['Paid', 'Cancelled'].includes(inv.status) && inv.dueDate < today();

/** GRNs of a PO that are generated and not yet in a live invoice. */
export const invoiceableGRNs = (d: InvDb, poId: string, exceptInvoiceId?: string) => d.grns.filter((g) => g.poId === poId && g.status === 'GRN Generated'
  && !d.invoices.some((i) => i.id !== exceptInvoiceId && i.status !== 'Cancelled' && i.grnIds.includes(g.id)));

export type InvoiceForm = { vendorId: string; poId: string; grnIds: string[]; vendorInvoiceNo: string; invoiceDate: string; taxableAmount: string | number; gstAmount: string | number; totalAmount: string | number; remarks: string; attachmentName: string };
export function invoiceDefaults(d: InvDb, poId: string, grnIds: string[]) {
  const gs = grnIds.map((id) => byId(d.grns, id)).filter(Boolean) as Rec[];
  const taxable = round2(gs.reduce((a, g) => a + grnValue(g), 0)); const gst = round2(gs.reduce((a, g) => a + grnTax(g), 0));
  const invNo = gs.find((g) => g.invoiceNo)?.invoiceNo || ''; const invDate = gs.find((g) => g.invoiceDate)?.invoiceDate || today();
  return { taxable, gst, invNo, invDate };
}
export function validateInvoice(d: InvDb, f: InvoiceForm, id?: string) {
  const e: Record<string, string> = {}; const po = byId(d.pos, f.poId);
  if (!f.vendorId) e.vendorId = 'Vendor is required';
  if (!po) e.poId = 'PO Reference is required'; else if (po.vendorId !== f.vendorId) e.poId = 'This PO belongs to another vendor';
  if (!f.grnIds.length) e.grnIds = 'Choose at least one GRN';
  else if (po) { const ok = new Set(invoiceableGRNs(d, po.id, id).map((g) => g.id)); if (f.grnIds.some((g) => !ok.has(g))) e.grnIds = 'A chosen GRN is not generated or is already in another invoice'; }
  if (blank(f.vendorInvoiceNo)) e.vendorInvoiceNo = 'Vendor Invoice Number is required';
  else if (d.invoices.some((i) => i.id !== id && i.status !== 'Cancelled' && i.vendorId === f.vendorId && String(i.vendorInvoiceNo).trim().toLowerCase() === String(f.vendorInvoiceNo).trim().toLowerCase())) e.vendorInvoiceNo = 'This invoice number is already booked for this vendor (duplicate invoice)';
  if (!f.invoiceDate) e.invoiceDate = 'Invoice Date is required'; else if (f.invoiceDate > today()) e.invoiceDate = 'Invoice Date cannot be in the future';
  const tx = Number(f.taxableAmount), gst = Number(f.gstAmount), tot = Number(f.totalAmount);
  if (!(tx > 0)) e.taxableAmount = 'Taxable Amount must be above 0';
  if (blank(f.gstAmount) || gst < 0) e.gstAmount = 'GST amount is required';
  if (!(tot > 0)) e.totalAmount = 'Total Invoice Amount is required';
  else if (Math.abs(round2(tx + gst) - tot) > 1) e.totalAmount = `Total must equal Taxable + GST (Rs. ${round2(tx + gst)})`;
  if (id) { const inv = byId(d.invoices, id); if (inv && !['Pending Verification', 'Mismatch'].includes(inv.status)) e.form = `An invoice that is ${inv.status} cannot be edited`; }
  return e;
}
export function saveInvoice(f: InvoiceForm, user: Actor, id?: string) {
  return commit((d) => {
    const e = validateInvoice(d, f, id); const k = Object.keys(e);
    if (k.length) throw new InvError(k.length === 1 ? e[k[0]] : `Please correct the ${k.length} fields marked in red`);
    const po = must(byId(d.pos, f.poId), 'PO');
    const head = { vendorId: f.vendorId, poId: f.poId, grnIds: [...f.grnIds], vendorInvoiceNo: String(f.vendorInvoiceNo).trim(), invoiceDate: f.invoiceDate, taxableAmount: round2(Number(f.taxableAmount)), gstAmount: round2(Number(f.gstAmount)), totalAmount: round2(Number(f.totalAmount)), paymentTerms: po.paymentTerms, creditDays: po.creditDays, dueDate: addDays(f.invoiceDate, Number(po.creditDays || 0)), remarks: String(f.remarks || '').trim(), attachmentName: f.attachmentName || '' };
    if (!id) { const inv = { id: uid('inv'), no: docNo(d, 'PI', f.invoiceDate), ...head, match: null, payments: [], status: 'Pending Verification', createdAt: nowIso(), createdBy: actorName(user), log: [] }; logTo(inv, user, 'Invoice booked', `${head.vendorInvoiceNo} · Rs. ${head.totalAmount}`); d.invoices.push(inv); return inv; }
    const inv = must(byId(d.invoices, id), 'Invoice'); Object.assign(inv, head, { status: 'Pending Verification', match: null }); logTo(inv, user, 'Edited'); return inv;
  });
}

/** Three-way match: what the PO says for the accepted goods, what the GRNs accepted, and what the vendor billed. */
export function threeWay(d: InvDb, inv: Rec) {
  const po = byId(d.pos, inv.poId); const gs = inv.grnIds.map((id: string) => byId(d.grns, id)).filter(Boolean) as Rec[];
  const rows: any[] = [];
  for (const g of gs) for (const l of g.lines) {
    if (!l.acceptedQty) continue;
    const pl = po?.lines[l.lineIdx]; const poRate = pl ? round2(pl.rate * (1 - (pl.discountPct || 0) / 100)) : 0;
    rows.push({ grnNo: g.grnNo, itemId: l.itemId, orderedQty: pl?.qty || 0, acceptedQty: l.acceptedQty, poRate, grnRate: l.rate, gstPct: l.gstPct, value: round2(l.acceptedQty * l.rate), tax: round2(l.acceptedQty * l.rate * l.gstPct / 100), qtyOk: l.acceptedQty <= (pl?.qty || 0), rateOk: Math.abs(poRate - l.rate) < 0.01 });
  }
  const expTaxable = round2(rows.reduce((a, r) => a + r.value, 0)); const expGst = round2(rows.reduce((a, r) => a + r.tax, 0)); const expTotal = round2(expTaxable + expGst);
  const diff = round2(inv.totalAmount - expTotal); const tol = tolerance(expTotal);
  const checks = [
    { label: 'Invoice is against the same vendor as the PO', ok: po?.vendorId === inv.vendorId },
    { label: 'Accepted quantity is within the ordered quantity', ok: rows.every((r) => r.qtyOk) },
    { label: 'GRN rate equals the PO rate (after discount)', ok: rows.every((r) => r.rateOk) },
    { label: `Taxable amount matches the GRN value (Rs. ${expTaxable}, tolerance Rs. ${tol})`, ok: Math.abs(inv.taxableAmount - expTaxable) <= tol },
    { label: `GST matches (Rs. ${expGst})`, ok: Math.abs(inv.gstAmount - expGst) <= Math.max(1, tol / 2) },
    { label: `Invoice total matches (Rs. ${expTotal}; difference Rs. ${diff})`, ok: Math.abs(diff) <= tol },
  ];
  return { rows, expTaxable, expGst, expTotal, diff, tol, checks, matched: checks.every((c) => c.ok) };
}
export function verifyInvoice(id: string, user: Actor) {
  return commit((d) => {
    const inv = must(byId(d.invoices, id), 'Invoice');
    if (!['Pending Verification', 'Mismatch'].includes(inv.status)) throw new InvError(`This invoice is ${inv.status}`);
    const m = threeWay(d, inv);
    inv.match = { expTaxable: m.expTaxable, expGst: m.expGst, expTotal: m.expTotal, diff: m.diff, matched: m.matched, failed: m.checks.filter((c) => !c.ok).map((c) => c.label), at: nowIso(), by: actorName(user) };
    inv.status = m.matched ? 'Verified' : 'Mismatch';
    logTo(inv, user, m.matched ? 'Verified (3-way match OK)' : 'Mismatch found', m.matched ? '' : inv.match.failed.join('; '));
  });
}
/** Approve for payment. A mismatched invoice can be approved only with written remarks (e.g. debit note agreed). */
export function approveInvoice(id: string, user: Actor, remarks: string) {
  return commit((d) => {
    const inv = must(byId(d.invoices, id), 'Invoice');
    if (!['Verified', 'Mismatch'].includes(inv.status)) throw new InvError(inv.status === 'Pending Verification' ? 'Verify the invoice first' : `This invoice is ${inv.status}`);
    if (inv.status === 'Mismatch' && String(remarks || '').trim().length < 10) throw new InvError('This invoice did not match. Write the approval remarks (at least 10 characters).');
    inv.status = 'Approved'; inv.approvedBy = actorName(user); inv.approvedAt = nowIso(); logTo(inv, user, 'Approved for payment', remarks);
  });
}
export function sendToAccounts(id: string, user: Actor) {
  return commit((d) => {
    const inv = must(byId(d.invoices, id), 'Invoice');
    if (inv.status !== 'Approved') throw new InvError('Only an approved invoice can be sent to Accounts');
    // Credit notes received from the vendor on purchase returns of this PO reduce what is payable.
    const credit = round2(d.purchaseReturns.filter((r) => r.poId === inv.poId && r.status === 'Credit Note Received' && !r.adjustedInvoiceId).reduce((a, r) => { r.adjustedInvoiceId = inv.id; return a + (r.creditAmount || 0); }, 0));
    if (credit) { inv.creditApplied = Math.min(credit, inv.totalAmount); logTo(inv, user, 'Credit note adjusted', `Rs. ${inv.creditApplied}`); }
    inv.status = 'Sent to Accounts'; inv.sentAt = nowIso(); logTo(inv, user, 'Sent to Accounts');
  });
}
export function recordPayment(id: string, f: { date: string; mode: string; reference: string; amount: string | number; tds: string | number; remarks: string }, user: Actor) {
  return commit((d) => {
    const inv = must(byId(d.invoices, id), 'Invoice');
    if (!['Sent to Accounts', 'Partially Paid'].includes(inv.status)) throw new InvError('Payment can be recorded only after the invoice is sent to Accounts');
    const amt = round2(Number(f.amount)); const tds = round2(Number(f.tds || 0)); const bal = balanceOf(inv);
    if (!(amt > 0)) throw new InvError('Amount must be above 0');
    if (tds < 0) throw new InvError('TDS cannot be negative');
    if (amt + tds > bal + 0.01) throw new InvError(`Only Rs. ${bal} is outstanding`);
    if (!f.date || f.date > today()) throw new InvError('Payment Date cannot be in the future');
    if (f.date < inv.invoiceDate) throw new InvError('Payment Date cannot be before the invoice date');
    if (!f.mode) throw new InvError('Payment Mode is required');
    if (f.mode !== 'Cash' && blank(f.reference)) throw new InvError('Enter the UTR / cheque / transaction reference');
    if (d.invoices.some((i) => (i.payments || []).some((p: Rec) => p.reference && f.reference && p.reference.toLowerCase() === String(f.reference).trim().toLowerCase()))) throw new InvError('This payment reference is already used');
    const p = { id: uid('pay'), no: docNo(d, 'PAY', f.date), date: f.date, mode: f.mode, reference: String(f.reference || '').trim(), amount: amt + tds, paid: amt, tds, remarks: String(f.remarks || '').trim(), by: actorName(user), at: nowIso() };
    inv.payments.push(p);
    inv.status = balanceOf(inv) <= 0.01 ? 'Paid' : 'Partially Paid';
    logTo(inv, user, 'Payment recorded', `${p.no} · Rs. ${amt}${tds ? ` + TDS ${tds}` : ''} · ${f.mode} ${p.reference}`);
    return p;
  });
}
export function cancelInvoice(id: string, user: Actor, reason: string) {
  return commit((d) => {
    const inv = must(byId(d.invoices, id), 'Invoice');
    if (!['Pending Verification', 'Mismatch', 'Verified'].includes(inv.status)) throw new InvError(`An invoice that is ${inv.status} cannot be cancelled`);
    if (blank(reason)) throw new InvError('Give the reason');
    inv.status = 'Cancelled'; logTo(inv, user, 'Cancelled', reason);
  });
}
