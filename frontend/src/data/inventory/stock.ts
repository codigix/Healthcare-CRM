/**
 * Stock engine. Stock is kept per batch (item + warehouse + batch number + status). Every movement goes through
 * stockIn / stockOut, which also write one stock-ledger line each (reference document, batch, expiry, user, date).
 * Only "Available" batches that are not expired can be issued. Quarantined goods are held but never available.
 */
import { type Actor, type InvDb, type Rec, InvError, actorName, byId, daysBetween, nowIso, round2, today, uid } from './store';

/** Items whose batch number and expiry date must be recorded. */
export const BATCH_TYPES = ['Medicine', 'Consumable', 'Surgical'];
export const needsBatch = (item?: Rec) => !!item && BATCH_TYPES.includes(item.itemType);
export const isExpired = (b: Rec) => !!b.expiryDate && b.expiryDate < today();
export const daysLeft = (b: Rec) => (b.expiryDate ? daysBetween(today(), b.expiryDate) : Infinity);
export const usable = (b: Rec) => b.status === 'Available' && b.qty > 0 && !isExpired(b);

export const itemOf = (d: InvDb, id: string) => byId(d.items, id);
export const activeItems = (d: InvDb) => d.items.filter((i) => i.status === 'Active');
export const unitOf = (d: InvDb, itemId: string) => byId(d.units, itemOf(d, itemId)?.unitId)?.name || '';

/** Usable quantity of an item in one warehouse (or in all warehouses). */
export const onHand = (d: InvDb, itemId: string, whId?: string) => d.batches.filter((b) => b.itemId === itemId && (!whId || b.warehouseId === whId) && usable(b)).reduce((a, b) => a + b.qty, 0);
export const heldQty = (d: InvDb, itemId: string, whId: string | undefined, status: string) => d.batches.filter((b) => b.itemId === itemId && (!whId || b.warehouseId === whId) && b.status === status && b.qty > 0).reduce((a, b) => a + b.qty, 0);
export const expiredQty = (d: InvDb, itemId: string, whId?: string) => d.batches.filter((b) => b.itemId === itemId && (!whId || b.warehouseId === whId) && b.status === 'Available' && b.qty > 0 && isExpired(b)).reduce((a, b) => a + b.qty, 0);

/** Stock promised to submitted department requests that is not issued yet. */
export function reservedQty(d: InvDb, itemId: string, whId: string, exceptRequestId?: string) {
  let r = 0;
  for (const q of d.requests) {
    if (q.id === exceptRequestId || q.warehouseId !== whId || !['Submitted', 'Partially Issued'].includes(q.status)) continue;
    for (const l of q.lines) if (l.itemId === itemId) r += Math.max(0, l.reqQty - (l.issuedQty || 0));
  }
  return r;
}
/** Stock that can still be promised: on hand minus what other requests have reserved. */
export const freeQty = (d: InvDb, itemId: string, whId: string, exceptRequestId?: string) => Math.max(0, onHand(d, itemId, whId) - reservedQty(d, itemId, whId, exceptRequestId));

/** Batches to issue from, first-expiry-first-out. */
export const fefo = (d: InvDb, itemId: string, whId: string) => d.batches.filter((b) => b.itemId === itemId && b.warehouseId === whId && usable(b))
  .sort((a, b) => String(a.expiryDate || '9999').localeCompare(String(b.expiryDate || '9999')) || String(a.receivedAt).localeCompare(String(b.receivedAt)));

/** Average cost of an item from its batches (for valuation and PR estimates). */
export function avgRate(d: InvDb, itemId: string) {
  const bs = d.batches.filter((b) => b.itemId === itemId && b.qty > 0);
  const q = bs.reduce((a, b) => a + b.qty, 0);
  if (q) return round2(bs.reduce((a, b) => a + b.qty * b.rate, 0) / q);
  return lastRate(d, itemId);
}
/** Last purchase rate (net of discount) from purchase orders, else from any batch. */
export function lastRate(d: InvDb, itemId: string) {
  const pos = [...d.pos].filter((p) => !['Draft', 'Cancelled'].includes(p.status)).sort((a, b) => String(b.date).localeCompare(String(a.date)));
  for (const p of pos) { const l = p.lines.find((x: Rec) => x.itemId === itemId); if (l) return round2(l.rate * (1 - (l.discountPct || 0) / 100)); }
  const b = [...d.batches].filter((x) => x.itemId === itemId).sort((a, b2) => String(b2.receivedAt).localeCompare(String(a.receivedAt)))[0];
  return b ? b.rate : 0;
}

export type Ctx = { txnType: string; refType: string; refNo: string; user: Actor; party?: string; department?: string; remarks?: string; date?: string };

function post(d: InvDb, b: Rec, qtyIn: number, qtyOut: number, c: Ctx) {
  d.ledger.push({
    id: uid('led'), at: nowIso(), date: c.date || today(), txnType: c.txnType, refType: c.refType, refNo: c.refNo, itemId: b.itemId, warehouseId: b.warehouseId,
    batchNo: b.batchNo, expiryDate: b.expiryDate, qtyIn, qtyOut, rate: b.rate, value: round2((qtyIn || qtyOut) * b.rate), balance: onHand(d, b.itemId, b.warehouseId),
    stockStatus: b.status, party: c.party || '', department: c.department || '', by: actorName(c.user), role: c.user?.role || '', remarks: c.remarks || '',
  });
}

export type InLot = { itemId: string; warehouseId: string; batchNo: string; expiryDate?: string; mfgDate?: string; qty: number; rate: number; mrp?: number; status?: 'Available' | 'Quarantine'; location?: string; source?: string };
/** Adds stock to a batch (same item, warehouse, batch and status) or creates the batch. Returns the batch. */
export function stockIn(d: InvDb, lot: InLot, c: Ctx): Rec {
  if (!(lot.qty > 0)) throw new InvError('Quantity to add must be more than 0');
  const status = lot.status || 'Available';
  let b = d.batches.find((x) => x.itemId === lot.itemId && x.warehouseId === lot.warehouseId && String(x.batchNo || '') === String(lot.batchNo || '') && x.status === status && String(x.expiryDate || '') === String(lot.expiryDate || ''));
  if (b) {
    // Weighted average cost when the same batch arrives again at another price.
    b.rate = round2((b.qty * b.rate + lot.qty * lot.rate) / (b.qty + lot.qty)); b.qty += lot.qty;
    if (lot.location && !b.location) b.location = lot.location;
  } else {
    b = { id: uid('bat'), itemId: lot.itemId, warehouseId: lot.warehouseId, batchNo: lot.batchNo || '', mfgDate: lot.mfgDate || '', expiryDate: lot.expiryDate || '', qty: lot.qty, rate: round2(lot.rate), mrp: lot.mrp || 0, location: lot.location || '', status, source: lot.source || c.refNo, receivedAt: nowIso() };
    d.batches.push(b);
  }
  post(d, b, lot.qty, 0, c);
  return b;
}

export type Alloc = { batchId: string; batchNo: string; expiryDate: string; qty: number; rate: number };
/** Takes stock out of one batch. Any status may be used (e.g. returning quarantined goods); available stock must not be expired unless allowExpired. */
export function stockOutBatch(d: InvDb, batchId: string, qty: number, c: Ctx, opts: { allowExpired?: boolean; status?: string } = {}): Alloc {
  const b = byId(d.batches, batchId);
  if (!b) throw new InvError('The chosen batch no longer exists');
  const item = itemOf(d, b.itemId);
  if (opts.status && b.status !== opts.status) throw new InvError(`Batch ${b.batchNo || '-'} of ${item?.name} is ${b.status}, not ${opts.status}`);
  if (b.status === 'Available' && isExpired(b) && !opts.allowExpired) throw new InvError(`Batch ${b.batchNo} of ${item?.name} expired on ${b.expiryDate} and cannot be issued`);
  if (!(qty > 0)) throw new InvError('Quantity must be more than 0');
  if (qty > b.qty) throw new InvError(`Only ${b.qty} left in batch ${b.batchNo || '-'} of ${item?.name}`);
  b.qty -= qty;
  post(d, b, 0, qty, c);
  return { batchId: b.id, batchNo: b.batchNo, expiryDate: b.expiryDate, qty, rate: b.rate };
}
/** Takes stock out first-expiry-first-out across batches. Fails (nothing taken) if there is not enough usable stock. */
export function stockOut(d: InvDb, itemId: string, whId: string, qty: number, c: Ctx): Alloc[] {
  const avail = onHand(d, itemId, whId);
  if (qty > avail) throw new InvError(`Not enough stock of ${itemOf(d, itemId)?.name}: ${avail} available, ${qty} needed`);
  const out: Alloc[] = []; let left = qty;
  for (const b of fefo(d, itemId, whId)) { if (!left) break; const q = Math.min(left, b.qty); out.push(stockOutBatch(d, b.id, q, c)); left -= q; }
  return out;
}

export type StockState = 'Out of Stock' | 'Below Minimum' | 'Reorder' | 'Over Maximum' | 'OK';
export function stockState(item: Rec, qty: number): StockState {
  if (qty <= 0) return 'Out of Stock';
  if (qty < item.minStock) return 'Below Minimum';
  if (qty <= item.reorderLevel) return 'Reorder';
  if (qty > item.maxStock) return 'Over Maximum';
  return 'OK';
}
export const STATE_COLOR: Record<string, string> = { 'Out of Stock': '#c62828', 'Below Minimum': '#c62828', Reorder: '#d98a3a', 'Over Maximum': '#5b4fc7', OK: '#1d7a43' };
