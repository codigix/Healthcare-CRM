/**
 * Phase 6: Goods Receipt (against a PO) -> Quality Inspection -> GRN generation -> Purchase Returns.
 * Only accepted quantities enter available stock. Quarantined goods are stored but not available.
 * Rejected goods never enter stock: a purchase return to the vendor is created for them.
 */
import { type Actor, type InvDb, type Rec, InvError, actorName, addDays, blank, byId, commit, docNo, isWhole, logTo, must, nowIso, round2, today, uid } from './store';
import { itemOf, needsBatch, stockIn, stockOutBatch } from './stock';
import { PO_RECEIVABLE, poPending } from './procurement';

const fail = (e: Record<string, string>) => { const k = Object.keys(e); if (k.length) throw new InvError(k.length === 1 ? e[k[0]] : `Please correct the ${k.length} fields marked in red`); };
/** Net unit cost of a PO line (after discount, before GST): the cost at which stock is valued. */
export const poUnitCost = (l: Rec) => round2(l.rate * (1 - (l.discountPct || 0) / 100));

// ================================================================ goods receipt
export type RcLine = { lineIdx: number; receivedQty: string | number; batchNo: string; mfgDate: string; expiryDate: string; mrp: string | number };
export type ReceiptForm = { poId: string; date: string; invoiceNo: string; invoiceDate: string; challanNo: string; receivedBy: string; warehouseId: string; remarks: string; lines: RcLine[] };
export const receivablePOs = (d: InvDb) => d.pos.filter((p) => PO_RECEIVABLE.includes(p.status) && p.lines.some((_: Rec, i: number) => poPending(d, p, i) > 0));
export function receiptFromPO(d: InvDb, poId: string): ReceiptForm {
  const po = must(byId(d.pos, poId), 'PO');
  return { poId, date: today(), invoiceNo: '', invoiceDate: today(), challanNo: '', receivedBy: '', warehouseId: po.warehouseId, remarks: '',
    lines: po.lines.map((_: Rec, i: number) => ({ lineIdx: i, receivedQty: String(poPending(d, po, i) || ''), batchNo: '', mfgDate: '', expiryDate: '', mrp: '' })) };
}
export function validateReceipt(d: InvDb, f: ReceiptForm) {
  const e: Record<string, string> = {}; const po = byId(d.pos, f.poId);
  if (!po) { e.poId = 'Choose the purchase order'; return e; }
  if (!PO_RECEIVABLE.includes(po.status)) e.poId = `PO ${po.no} is ${po.status}. Goods can be received only after the PO is sent to the vendor.`;
  if (!f.date) e.date = 'Receipt Date is required'; else if (f.date > today()) e.date = 'Receipt Date cannot be in the future'; else if (f.date < po.date) e.date = 'Receipt Date cannot be before the PO date';
  if (blank(f.invoiceNo) && blank(f.challanNo)) e.invoiceNo = 'Enter the vendor Invoice Number or the Delivery Challan Number';
  if (!blank(f.invoiceNo) && !f.invoiceDate) e.invoiceDate = 'Invoice Date is required';
  if (!blank(f.invoiceNo) && f.invoiceDate > today()) e.invoiceDate = 'Invoice Date cannot be in the future';
  if (!blank(f.invoiceNo) && d.grns.some((g) => g.vendorId === po.vendorId && g.status !== 'Cancelled' && String(g.invoiceNo).trim().toLowerCase() === String(f.invoiceNo).trim().toLowerCase() && g.poId !== po.id)) e.invoiceNo = 'This invoice number is already received from this vendor on another PO';
  if (blank(f.receivedBy)) e.receivedBy = 'Received By is required';
  if (!f.warehouseId) e.warehouseId = 'Warehouse is required';
  let any = false;
  f.lines.forEach((l, i) => {
    const pl = po.lines[l.lineIdx]; const it = itemOf(d, pl.itemId); const q = Number(l.receivedQty || 0);
    if (blank(l.receivedQty) || q === 0) return;
    any = true;
    const pend = poPending(d, po, l.lineIdx);
    if (!isWhole(l.receivedQty) || q < 0) e[`l${i}`] = 'Received quantity must be a whole number';
    else if (q > pend) e[`l${i}`] = `Only ${pend} is pending on the PO. Excess goods must not be received.`;
    else if (needsBatch(it)) {
      if (blank(l.batchNo)) e[`l${i}`] = 'Batch Number is required';
      else if (!l.expiryDate) e[`l${i}`] = 'Expiry Date is required';
      else if (l.expiryDate <= f.date) e[`l${i}`] = 'These goods are already expired: do not receive them';
      else if (l.mfgDate && l.mfgDate > f.date) e[`l${i}`] = 'Manufacturing date cannot be after the receipt date';
      else if (l.mfgDate && l.mfgDate >= l.expiryDate) e[`l${i}`] = 'Expiry must be after the manufacturing date';
    }
  });
  if (!any) e.lines = 'Enter the received quantity for at least one item';
  return e;
}
/** Save Receipt: goods are at the store, waiting for quality inspection (nothing enters stock yet). */
export function saveReceipt(f: ReceiptForm, user: Actor) {
  return commit((d) => {
    fail(validateReceipt(d, f));
    const po = must(byId(d.pos, f.poId), 'PO');
    const lines = f.lines.filter((l) => Number(l.receivedQty) > 0).map((l) => {
      const pl = po.lines[l.lineIdx]; const shelf = l.expiryDate ? Math.round((new Date(`${l.expiryDate}T00:00:00`).getTime() - new Date(`${f.date}T00:00:00`).getTime()) / 86400000) : null;
      return { lineIdx: l.lineIdx, itemId: pl.itemId, orderedQty: pl.qty, pendingQty: poPending(d, po, l.lineIdx), receivedQty: Number(l.receivedQty), batchNo: String(l.batchNo || '').trim().toUpperCase(), mfgDate: l.mfgDate || '', expiryDate: l.expiryDate || '', mrp: Number(l.mrp || 0), rate: poUnitCost(pl), gstPct: pl.gstPct, shortExpiry: shelf !== null && shelf < 180, acceptedQty: 0, rejectedQty: 0, quarantineQty: 0, rejectReason: '' };
    });
    const g = { id: uid('grn'), receiptNo: docNo(d, 'GR', f.date), grnNo: '', date: f.date, poId: po.id, vendorId: po.vendorId, invoiceNo: String(f.invoiceNo || '').trim(), invoiceDate: blank(f.invoiceNo) ? '' : f.invoiceDate, challanNo: String(f.challanNo || '').trim(), receivedBy: String(f.receivedBy).trim(), warehouseId: f.warehouseId, remarks: String(f.remarks || '').trim(), lines, qc: null, status: 'Pending QC', createdAt: nowIso(), createdBy: actorName(user), log: [] };
    logTo(g, user, 'Goods received', `${lines.length} item(s) against ${po.no}`); d.grns.push(g);
    logTo(po, user, 'Goods received', g.receiptNo);
    return g;
  });
}
export function cancelReceipt(id: string, user: Actor, reason: string) {
  return commit((d) => {
    const g = must(byId(d.grns, id), 'Receipt');
    if (!['Pending QC', 'Inspected'].includes(g.status)) throw new InvError(`A receipt that is ${g.status} cannot be cancelled`);
    if (blank(reason)) throw new InvError('Give the reason');
    g.status = 'Cancelled'; logTo(g, user, 'Cancelled', reason);
  });
}

// ================================================================ quality inspection
export type QcForm = { packaging: string; quality: string; qtyVerified: string; remarks: string; inspector: string; lines: { acceptedQty: string | number; rejectedQty: string | number; quarantineQty: string | number; rejectReason: string }[] };
export const QC_REJECT_REASONS = ['Damaged packaging', 'Wrong item / specification', 'Short expiry', 'Quality not acceptable', 'Leaking / broken', 'Excess quantity', 'Other'];
export function validateQC(d: InvDb, g: Rec, f: QcForm) {
  const e: Record<string, string> = {};
  if (!f.packaging) e.packaging = 'Packaging condition is required';
  if (!f.quality) e.quality = 'Product quality is required';
  if (!f.qtyVerified) e.qtyVerified = 'Quantity verification is required';
  if (blank(f.inspector)) e.inspector = 'Inspector is required';
  if (f.quality === 'Not Acceptable' && blank(f.remarks)) e.remarks = 'Describe the quality problem';
  f.lines.forEach((l, i) => {
    const gl = g.lines[i]; const a = Number(l.acceptedQty || 0), r = Number(l.rejectedQty || 0), q = Number(l.quarantineQty || 0);
    if (![l.acceptedQty, l.rejectedQty, l.quarantineQty].every((v) => blank(v) || (isWhole(v) && Number(v) >= 0))) e[`l${i}`] = 'Quantities must be whole numbers, 0 or more';
    else if (a + r + q !== gl.receivedQty) e[`l${i}`] = `Accepted + Rejected + Quarantine must equal the received ${gl.receivedQty}`;
    else if (r > 0 && !l.rejectReason) e[`l${i}`] = 'Give the rejection reason';
    else if (f.quality === 'Not Acceptable' && a > 0) e[`l${i}`] = 'Quality is "Not Acceptable": nothing can be accepted';
  });
  return e;
}
export function saveQC(id: string, f: QcForm, user: Actor) {
  return commit((d) => {
    const g = must(byId(d.grns, id), 'Receipt');
    if (!['Pending QC', 'Inspected'].includes(g.status)) throw new InvError(`This receipt is ${g.status}`);
    fail(validateQC(d, g, f));
    g.lines.forEach((gl: Rec, i: number) => { const l = f.lines[i]; gl.acceptedQty = Number(l.acceptedQty || 0); gl.rejectedQty = Number(l.rejectedQty || 0); gl.quarantineQty = Number(l.quarantineQty || 0); gl.rejectReason = gl.rejectedQty ? l.rejectReason : ''; });
    g.qc = { packaging: f.packaging, quality: f.quality, qtyVerified: f.qtyVerified, remarks: String(f.remarks || '').trim(), inspector: String(f.inspector).trim(), at: nowIso() };
    g.status = 'Inspected';
    const t = g.lines.reduce((a: any, l: Rec) => ({ a: a.a + l.acceptedQty, r: a.r + l.rejectedQty, q: a.q + l.quarantineQty }), { a: 0, r: 0, q: 0 });
    logTo(g, user, 'Quality inspection done', `Accepted ${t.a}, rejected ${t.r}, quarantine ${t.q}`);
  });
}

// ================================================================ GRN
/** Generate GRN: accepted goods go into available stock, quarantined goods into quarantine, rejected goods to a purchase return. */
export function generateGRN(id: string, user: Actor, location: string) {
  return commit((d) => {
    const g = must(byId(d.grns, id), 'Receipt');
    if (g.status !== 'Inspected') throw new InvError(g.status === 'Pending QC' ? 'Complete the quality inspection first' : `This receipt is ${g.status}`);
    const po = must(byId(d.pos, g.poId), 'PO');
    g.grnNo = docNo(d, 'GRN', g.date);
    const vendor = byId(d.vendors, g.vendorId)?.name;
    const c = { txnType: 'Purchase GRN', refType: 'GRN', refNo: g.grnNo, user, party: vendor, date: today(), remarks: `PO ${po.no}${g.invoiceNo ? ` · Inv ${g.invoiceNo}` : ''}` };
    const rejected: any[] = [];
    for (const l of g.lines) {
      const it = itemOf(d, l.itemId);
      if (l.acceptedQty > 0) {
        const b = stockIn(d, { itemId: l.itemId, warehouseId: g.warehouseId, batchNo: l.batchNo, expiryDate: l.expiryDate, mfgDate: l.mfgDate, qty: l.acceptedQty, rate: l.rate, mrp: l.mrp, location, source: g.grnNo }, c);
        l.batchId = b.id;
        if (it?.itemType === 'Equipment') for (let n = 0; n < l.acceptedQty; n++) {
          const a = { id: uid('ast'), tag: docNo(d, 'AST'), itemId: l.itemId, serialNo: '', warrantyTill: '', cost: l.rate, purchaseDate: g.date, vendorId: g.vendorId, grnNo: g.grnNo, poNo: po.no, warehouseId: g.warehouseId, department: '', status: 'In Store', createdAt: nowIso(), log: [] };
          logTo(a, user, 'Registered', `From ${g.grnNo}`); d.assets.push(a);
        }
      }
      if (l.quarantineQty > 0) { const b = stockIn(d, { itemId: l.itemId, warehouseId: g.warehouseId, batchNo: l.batchNo, expiryDate: l.expiryDate, mfgDate: l.mfgDate, qty: l.quarantineQty, rate: l.rate, mrp: l.mrp, status: 'Quarantine', location, source: g.grnNo }, { ...c, txnType: 'Purchase GRN (Quarantine)' }); l.quarantineBatchId = b.id; }
      if (l.rejectedQty > 0) rejected.push({ itemId: l.itemId, batchId: '', batchNo: l.batchNo, expiryDate: l.expiryDate, qty: l.rejectedQty, rate: l.rate, gstPct: l.gstPct, reason: l.rejectReason, fromStock: false });
    }
    g.status = 'GRN Generated'; g.grnAt = nowIso(); g.grnBy = actorName(user);
    logTo(g, user, 'GRN generated', g.grnNo);
    if (rejected.length) {
      const pr = { id: uid('prt'), no: docNo(d, 'PRT'), date: today(), vendorId: g.vendorId, grnId: g.id, poId: po.id, warehouseId: g.warehouseId, source: 'QC Rejection', reason: 'Rejected in quality inspection', lines: rejected, amount: round2(rejected.reduce((a, l) => a + l.qty * l.rate * (1 + l.gstPct / 100), 0)), status: 'Pending Dispatch', createdAt: nowIso(), createdBy: actorName(user), log: [] };
      logTo(pr, user, 'Created', `QC rejection on ${g.grnNo}`); d.purchaseReturns.push(pr);
      logTo(g, user, 'Purchase return created', pr.no);
    }
    const allDone = po.lines.every((_: Rec, i: number) => poPending(d, po, i) === 0);
    po.status = allDone ? 'Fully Received' : 'Partially Received';
    logTo(po, user, allDone ? 'Fully received' : 'Partially received', g.grnNo);
    if (allDone) for (const p of po.prIds) { const pr = byId(d.prs, p); if (pr && pr.status === 'PO Created') { pr.status = 'Closed'; logTo(pr, user, 'Closed', `Goods received on ${po.no}`); } }
    return g;
  });
}
export const grnValue = (g: Rec) => round2(g.lines.reduce((a: number, l: Rec) => a + (l.acceptedQty || 0) * l.rate, 0));
export const grnTax = (g: Rec) => round2(g.lines.reduce((a: number, l: Rec) => a + (l.acceptedQty || 0) * l.rate * (l.gstPct || 0) / 100, 0));

// ================================================================ purchase returns
export type PretForm = { vendorId: string; warehouseId: string; reason: string; lines: { batchId: string; qty: string | number }[] };
/** A return to the vendor from stock (e.g. damaged, near expiry, quarantined goods). */
export function savePurchaseReturn(f: PretForm, user: Actor) {
  return commit((d) => {
    if (!f.vendorId) throw new InvError('Vendor is required');
    if (!f.warehouseId) throw new InvError('Warehouse is required');
    if (String(f.reason || '').trim().length < 5) throw new InvError('Give the reason for the return');
    const lines = f.lines.filter((l) => l.batchId && Number(l.qty) > 0);
    if (!lines.length) throw new InvError('Choose at least one batch and quantity');
    const out = lines.map((l) => {
      const b = must(byId(d.batches, l.batchId), 'Batch');
      if (b.warehouseId !== f.warehouseId) throw new InvError('A chosen batch is in another warehouse');
      if (!isWhole(l.qty) || Number(l.qty) > b.qty) throw new InvError(`Only ${b.qty} in batch ${b.batchNo || '-'} of ${itemOf(d, b.itemId)?.name}`);
      return { itemId: b.itemId, batchId: b.id, batchNo: b.batchNo, expiryDate: b.expiryDate, qty: Number(l.qty), rate: b.rate, gstPct: itemOf(d, b.itemId)?.gstRate || 0, reason: String(f.reason).trim(), fromStock: true, stockStatus: b.status };
    });
    const pr = { id: uid('prt'), no: docNo(d, 'PRT'), date: today(), vendorId: f.vendorId, grnId: '', poId: '', warehouseId: f.warehouseId, source: 'From Stock', reason: String(f.reason).trim(), lines: out, amount: round2(out.reduce((a, l) => a + l.qty * l.rate * (1 + l.gstPct / 100), 0)), status: 'Pending Dispatch', createdAt: nowIso(), createdBy: actorName(user), log: [] };
    logTo(pr, user, 'Created'); d.purchaseReturns.push(pr); return pr;
  });
}
/** Dispatch the return: goods taken from stock leave the ledger now (QC-rejected goods never entered stock). */
export function dispatchPurchaseReturn(id: string, user: Actor, gatePass: string) {
  return commit((d) => {
    const pr = must(byId(d.purchaseReturns, id), 'Purchase return');
    if (pr.status !== 'Pending Dispatch') throw new InvError(`This return is ${pr.status}`);
    if (blank(gatePass)) throw new InvError('Enter the gate pass / dispatch reference');
    const vendor = byId(d.vendors, pr.vendorId)?.name;
    for (const l of pr.lines) if (l.fromStock) stockOutBatch(d, l.batchId, l.qty, { txnType: 'Vendor Return', refType: 'Purchase Return', refNo: pr.no, user, party: vendor, remarks: l.reason }, { allowExpired: true });
    pr.status = 'Dispatched'; pr.gatePass = String(gatePass).trim(); pr.dispatchedAt = nowIso(); logTo(pr, user, 'Dispatched', gatePass);
  });
}
export function closePurchaseReturn(id: string, user: Actor, creditNoteNo: string, creditAmount: string | number) {
  return commit((d) => {
    const pr = must(byId(d.purchaseReturns, id), 'Purchase return');
    if (pr.status !== 'Dispatched') throw new InvError('Dispatch the return first');
    if (blank(creditNoteNo)) throw new InvError('Enter the vendor credit note number');
    if (!(Number(creditAmount) > 0)) throw new InvError('Enter the credit note amount');
    pr.status = 'Credit Note Received'; pr.creditNoteNo = String(creditNoteNo).trim(); pr.creditAmount = Number(creditAmount); logTo(pr, user, 'Credit note received', `${creditNoteNo} · Rs. ${creditAmount}`);
  });
}
export { addDays };
