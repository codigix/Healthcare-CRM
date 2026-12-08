/**
 * Phase 7: stock movements inside the hospital. Transfers (dispatch -> receive), Stock Adjustments (approval needed),
 * Physical Verification (count -> approval -> automatic adjustment), Department Returns, quarantine release and assets.
 */
import { type Actor, type InvDb, type Rec, InvError, actorName, blank, byId, commit, docNo, isWhole, logTo, must, nowIso, round2, today, uid } from './store';
import { isExpired, itemOf, needsBatch, stockIn, stockOutBatch } from './stock';

const whName = (d: InvDb, id: string) => byId(d.warehouses, id)?.name || '-';

// ================================================================ transfers
export type TransferForm = { date: string; fromWarehouseId: string; toWarehouseId: string; remarks: string; lines: { itemId: string; batchId: string; qty: string | number }[] };
export function dispatchTransfer(f: TransferForm, user: Actor) {
  return commit((d) => {
    if (!f.fromWarehouseId || !f.toWarehouseId) throw new InvError('Choose the From and To warehouses');
    if (f.fromWarehouseId === f.toWarehouseId) throw new InvError('From and To warehouse must be different');
    if (byId(d.warehouses, f.toWarehouseId)?.status !== 'Active') throw new InvError('The receiving warehouse is inactive');
    if (!f.date || f.date > today()) throw new InvError('Transfer Date cannot be in the future');
    const lines = f.lines.filter((l) => l.batchId || Number(l.qty));
    if (!lines.length) throw new InvError('Add at least one item');
    const no = docNo(d, 'ST', f.date);
    const c = { txnType: 'Transfer Out', refType: 'Stock Transfer', refNo: no, user, party: whName(d, f.toWarehouseId), date: f.date, remarks: f.remarks };
    const seen = new Set<string>();
    const out = lines.map((l) => {
      if (!l.batchId) throw new InvError('Choose the batch for every line');
      if (seen.has(l.batchId)) throw new InvError('The same batch is listed twice'); seen.add(l.batchId);
      const b = must(byId(d.batches, l.batchId), 'Batch');
      if (b.warehouseId !== f.fromWarehouseId) throw new InvError('A chosen batch is not in the From warehouse');
      if (!isWhole(l.qty) || Number(l.qty) <= 0) throw new InvError(`${itemOf(d, b.itemId)?.name}: quantity must be a whole number above 0`);
      const a = stockOutBatch(d, b.id, Number(l.qty), c, { status: 'Available' });
      return { itemId: b.itemId, ...a, mfgDate: b.mfgDate, mrp: b.mrp, location: '' };
    });
    const t = { id: uid('st'), no, date: f.date, fromWarehouseId: f.fromWarehouseId, toWarehouseId: f.toWarehouseId, remarks: String(f.remarks || '').trim(), lines: out, value: round2(out.reduce((a, l) => a + l.qty * l.rate, 0)), status: 'In Transit', dispatchedBy: actorName(user), createdAt: nowIso(), createdBy: actorName(user), log: [] };
    logTo(t, user, 'Dispatched', `${whName(d, f.fromWarehouseId)} -> ${whName(d, f.toWarehouseId)}`); d.transfers.push(t); return t;
  });
}
export function receiveTransfer(id: string, user: Actor, receivedBy: string) {
  return commit((d) => {
    const t = must(byId(d.transfers, id), 'Transfer');
    if (t.status !== 'In Transit') throw new InvError(`This transfer is ${t.status}`);
    if (blank(receivedBy)) throw new InvError('Received By is required');
    const c = { txnType: 'Transfer In', refType: 'Stock Transfer', refNo: t.no, user, party: whName(d, t.fromWarehouseId), remarks: `Received by ${receivedBy}` };
    for (const l of t.lines) stockIn(d, { itemId: l.itemId, warehouseId: t.toWarehouseId, batchNo: l.batchNo, expiryDate: l.expiryDate, mfgDate: l.mfgDate, qty: l.qty, rate: l.rate, mrp: l.mrp, source: t.no }, c);
    t.status = 'Received'; t.receivedBy = String(receivedBy).trim(); t.receivedAt = nowIso(); logTo(t, user, 'Received', receivedBy);
  });
}
export function cancelTransfer(id: string, user: Actor, reason: string) {
  return commit((d) => {
    const t = must(byId(d.transfers, id), 'Transfer');
    if (t.status !== 'In Transit') throw new InvError(`This transfer is ${t.status}`);
    if (blank(reason)) throw new InvError('Give the reason');
    const c = { txnType: 'Transfer Cancelled', refType: 'Stock Transfer', refNo: t.no, user, party: 'Returned to source', remarks: reason };
    for (const l of t.lines) stockIn(d, { itemId: l.itemId, warehouseId: t.fromWarehouseId, batchNo: l.batchNo, expiryDate: l.expiryDate, mfgDate: l.mfgDate, qty: l.qty, rate: l.rate, mrp: l.mrp, source: t.no }, c);
    t.status = 'Cancelled'; logTo(t, user, 'Cancelled', reason);
  });
}

// ================================================================ adjustments
export const ADJ_REASONS = ['Damage / Breakage', 'Expired - Write-off', 'Theft / Loss', 'Physical Verification', 'Data Entry Correction', 'Opening Stock', 'Found Excess', 'Other'];
export type AdjLine = { mode: 'Decrease' | 'Increase'; batchId: string; itemId: string; batchNo: string; expiryDate: string; qty: string | number; rate: string | number };
export type AdjForm = { date: string; warehouseId: string; reason: string; remarks: string; lines: AdjLine[] };
function adjLinesOf(d: InvDb, f: AdjForm) {
  const lines = f.lines.filter((l) => l.batchId || l.itemId || Number(l.qty));
  if (!lines.length) throw new InvError('Add at least one line');
  return lines.map((l) => {
    if (!isWhole(l.qty) || Number(l.qty) <= 0) throw new InvError('Quantity must be a whole number above 0');
    if (l.mode === 'Decrease' || l.batchId) {
      const b = must(byId(d.batches, l.batchId), 'Batch');
      if (b.warehouseId !== f.warehouseId) throw new InvError('A chosen batch is in another warehouse');
      if (l.mode === 'Decrease' && Number(l.qty) > b.qty) throw new InvError(`Only ${b.qty} in batch ${b.batchNo || '-'} of ${itemOf(d, b.itemId)?.name}`);
      return { mode: l.mode, batchId: b.id, itemId: b.itemId, batchNo: b.batchNo, expiryDate: b.expiryDate, qty: Number(l.qty), rate: b.rate };
    }
    const it = itemOf(d, l.itemId);
    if (!it) throw new InvError('Choose the item for every new-batch line');
    if (needsBatch(it) && (blank(l.batchNo) || !l.expiryDate)) throw new InvError(`${it.name}: batch number and expiry date are required`);
    if (!(Number(l.rate) > 0)) throw new InvError(`${it.name}: enter the unit cost`);
    return { mode: 'Increase', batchId: '', itemId: it.id, batchNo: String(l.batchNo || '').trim().toUpperCase(), expiryDate: l.expiryDate || '', qty: Number(l.qty), rate: Number(l.rate) };
  });
}
export function saveAdjustment(f: AdjForm, user: Actor, source = '') {
  return commit((d) => {
    if (!f.warehouseId) throw new InvError('Warehouse is required');
    if (!f.reason) throw new InvError('Reason is required');
    if (String(f.remarks || '').trim().length < 5) throw new InvError('Explain the adjustment in the remarks');
    if (!f.date || f.date > today()) throw new InvError('Date cannot be in the future');
    const lines = adjLinesOf(d, f);
    const a = { id: uid('adj'), no: docNo(d, 'ADJ', f.date), date: f.date, warehouseId: f.warehouseId, reason: f.reason, remarks: String(f.remarks).trim(), lines, value: round2(lines.reduce((s, l) => s + (l.mode === 'Increase' ? 1 : -1) * l.qty * l.rate, 0)), source, status: 'Pending Approval', createdAt: nowIso(), createdBy: actorName(user), log: [] };
    logTo(a, user, 'Created', 'Waiting for approval'); d.adjustments.push(a); return a;
  });
}
function postAdjustment(d: InvDb, a: Rec, user: Actor) {
  const c = { txnType: 'Stock Adjustment', refType: 'Adjustment', refNo: a.no, user, party: a.reason, remarks: a.remarks };
  for (const l of a.lines) {
    if (l.mode === 'Decrease') stockOutBatch(d, l.batchId, l.qty, c, { allowExpired: true });
    else stockIn(d, { itemId: l.itemId, warehouseId: a.warehouseId, batchNo: l.batchNo, expiryDate: l.expiryDate, qty: l.qty, rate: l.rate, source: a.no }, c);
  }
}
export function decideAdjustment(id: string, approve: boolean, user: Actor, remarks: string) {
  return commit((d) => {
    const a = must(byId(d.adjustments, id), 'Adjustment');
    if (a.status !== 'Pending Approval') throw new InvError(`This adjustment is ${a.status}`);
    if (!approve && blank(remarks)) throw new InvError('Give the reason for rejecting');
    if (approve && a.createdBy === actorName(user) && user?.role !== 'Inventory Admin') throw new InvError('The person who raised the adjustment cannot approve it');
    if (approve) postAdjustment(d, a, user);
    a.status = approve ? 'Approved' : 'Rejected'; a.decidedBy = actorName(user); a.decidedAt = nowIso(); logTo(a, user, approve ? 'Approved and posted' : 'Rejected', remarks);
  });
}

// ================================================================ physical verification
export function startCount(f: { date: string; warehouseId: string; categoryId: string; countType: string; countedBy: string }, user: Actor) {
  return commit((d) => {
    if (!f.warehouseId) throw new InvError('Warehouse is required');
    if (blank(f.countedBy)) throw new InvError('Counted By is required');
    if (d.counts.some((c) => c.warehouseId === f.warehouseId && ['In Progress', 'Submitted'].includes(c.status))) throw new InvError('A count of this warehouse is already open. Finish it first.');
    const lines = d.batches.filter((b) => b.warehouseId === f.warehouseId && b.status === 'Available' && b.qty > 0 && (!f.categoryId || itemOf(d, b.itemId)?.categoryId === f.categoryId))
      .sort((a, b) => String(itemOf(d, a.itemId)?.name).localeCompare(String(itemOf(d, b.itemId)?.name)))
      .map((b) => ({ batchId: b.id, itemId: b.itemId, batchNo: b.batchNo, expiryDate: b.expiryDate, location: b.location, rate: b.rate, systemQty: b.qty, physicalQty: '', reason: '' }));
    if (!lines.length) throw new InvError('No stock to count for this choice');
    const c = { id: uid('pv'), no: docNo(d, 'PV', f.date), date: f.date, warehouseId: f.warehouseId, categoryId: f.categoryId || '', countType: f.countType || 'Full Count', countedBy: String(f.countedBy).trim(), lines, status: 'In Progress', createdAt: nowIso(), createdBy: actorName(user), log: [] };
    logTo(c, user, 'Count sheet created', `${lines.length} batch(es)`); d.counts.push(c); return c;
  });
}
export function saveCount(id: string, lines: { physicalQty: string; reason: string }[], user: Actor, submit: boolean) {
  return commit((d) => {
    const c = must(byId(d.counts, id), 'Count');
    if (c.status !== 'In Progress') throw new InvError(`This count is ${c.status}`);
    c.lines.forEach((l: Rec, i: number) => { l.physicalQty = lines[i]?.physicalQty ?? ''; l.reason = String(lines[i]?.reason || '').trim(); });
    if (submit) {
      c.lines.forEach((l: Rec) => {
        if (blank(l.physicalQty)) throw new InvError(`Enter the counted quantity of ${itemOf(d, l.itemId)?.name} batch ${l.batchNo || '-'}`);
        if (!isWhole(l.physicalQty) || Number(l.physicalQty) < 0) throw new InvError('Counted quantities must be whole numbers, 0 or more');
        if (Number(l.physicalQty) !== l.systemQty && !l.reason) throw new InvError(`Give the reason for the difference on ${itemOf(d, l.itemId)?.name} batch ${l.batchNo || '-'}`);
      });
      c.status = 'Submitted'; logTo(c, user, 'Submitted for approval', `${c.lines.filter((l: Rec) => Number(l.physicalQty) !== l.systemQty).length} difference(s)`);
    } else logTo(c, user, 'Saved');
  });
}
/** Approving a count posts every difference as an approved stock adjustment linked to the count. */
export function decideCount(id: string, approve: boolean, user: Actor, remarks: string) {
  return commit((d) => {
    const c = must(byId(d.counts, id), 'Count');
    if (c.status !== 'Submitted') throw new InvError(`This count is ${c.status}`);
    if (!approve && blank(remarks)) throw new InvError('Give the reason for rejecting');
    if (approve && c.createdBy === actorName(user) && user?.role !== 'Inventory Admin') throw new InvError('The person who counted cannot approve the count');
    if (!approve) { c.status = 'In Progress'; logTo(c, user, 'Sent back for recount', remarks); return; }
    const lines = c.lines.filter((l: Rec) => Number(l.physicalQty) !== l.systemQty).map((l: Rec) => {
      const b = must(byId(d.batches, l.batchId), 'Batch'); const diff = Number(l.physicalQty) - l.systemQty;
      if (diff < 0 && b.qty < -diff) throw new InvError(`${itemOf(d, l.itemId)?.name} batch ${l.batchNo}: stock moved since the count (${b.qty} now). Recount it.`);
      return { mode: diff > 0 ? 'Increase' : 'Decrease', batchId: b.id, itemId: l.itemId, batchNo: l.batchNo, expiryDate: l.expiryDate, qty: Math.abs(diff), rate: l.rate };
    });
    if (lines.length) {
      const a = { id: uid('adj'), no: docNo(d, 'ADJ'), date: today(), warehouseId: c.warehouseId, reason: 'Physical Verification', remarks: `Variance of count ${c.no}`, lines, value: round2(lines.reduce((s: number, l: Rec) => s + (l.mode === 'Increase' ? 1 : -1) * l.qty * l.rate, 0)), source: c.no, status: 'Approved', createdAt: nowIso(), createdBy: actorName(user), decidedBy: actorName(user), decidedAt: nowIso(), log: [] };
      postAdjustment(d, a, user); logTo(a, user, 'Created and posted', `From ${c.no}`); d.adjustments.push(a); c.adjustmentNo = a.no;
    }
    c.status = 'Approved'; c.approvedBy = actorName(user); c.approvedAt = nowIso(); logTo(c, user, 'Approved', `${lines.length} difference(s) posted${c.adjustmentNo ? ` · ${c.adjustmentNo}` : ''}`);
  });
}

// ================================================================ department returns
export const RETURN_CONDITIONS = ['Good', 'Damaged', 'Expired'];
export const returnedQty = (d: InvDb, issueId: string, idx: number) => d.deptReturns.filter((r) => r.issueId === issueId && r.status !== 'Rejected').reduce((a, r) => a + r.lines.filter((l: Rec) => l.issueLineIdx === idx).reduce((s: number, l: Rec) => s + l.qty, 0), 0);
export function saveDeptReturn(f: { date: string; issueId: string; reason: string; returnedBy: string; lines: { issueLineIdx: number; qty: string | number; condition: string }[] }, user: Actor) {
  return commit((d) => {
    const iss = must(byId(d.issues, f.issueId), 'Issue');
    if (blank(f.returnedBy)) throw new InvError('Returned By is required');
    if (String(f.reason || '').trim().length < 5) throw new InvError('Give the reason for the return');
    const lines = f.lines.filter((l) => Number(l.qty) > 0);
    if (!lines.length) throw new InvError('Enter the quantity returned for at least one item');
    const out = lines.map((l) => {
      const il = iss.lines[l.issueLineIdx]; const left = il.qty - returnedQty(d, iss.id, l.issueLineIdx);
      if (!isWhole(l.qty) || Number(l.qty) > left) throw new InvError(`${itemOf(d, il.itemId)?.name}: only ${left} of this issue can still be returned`);
      if (!l.condition) throw new InvError('Choose the condition of every returned item');
      return { issueLineIdx: l.issueLineIdx, itemId: il.itemId, batchId: il.batchId, batchNo: il.batchNo, expiryDate: il.expiryDate, rate: il.rate, qty: Number(l.qty), condition: l.condition };
    });
    const r = { id: uid('dr'), no: docNo(d, 'DR', f.date), date: f.date, issueId: iss.id, department: iss.department, warehouseId: iss.warehouseId, reason: String(f.reason).trim(), returnedBy: String(f.returnedBy).trim(), lines: out, status: 'Pending', createdAt: nowIso(), createdBy: actorName(user), log: [] };
    logTo(r, user, 'Return raised', iss.no); d.deptReturns.push(r); return r;
  });
}
/** Accepting a return: good items go back to available stock (same batch); damaged / expired items are held in quarantine. */
export function decideDeptReturn(id: string, accept: boolean, user: Actor, remarks: string) {
  return commit((d) => {
    const r = must(byId(d.deptReturns, id), 'Return');
    if (r.status !== 'Pending') throw new InvError(`This return is ${r.status}`);
    if (!accept && blank(remarks)) throw new InvError('Give the reason for rejecting');
    if (accept) for (const l of r.lines) {
      const good = l.condition === 'Good' && !(l.expiryDate && l.expiryDate < today());
      stockIn(d, { itemId: l.itemId, warehouseId: r.warehouseId, batchNo: l.batchNo, expiryDate: l.expiryDate, qty: l.qty, rate: l.rate, status: good ? 'Available' : 'Quarantine', source: r.no },
        { txnType: good ? 'Department Return' : 'Department Return (Quarantine)', refType: 'Department Return', refNo: r.no, user, party: r.department, department: r.department, remarks: `${l.condition} · ${r.reason}` });
    }
    r.status = accept ? 'Accepted' : 'Rejected'; r.decidedBy = actorName(user); r.decidedAt = nowIso(); logTo(r, user, accept ? 'Accepted' : 'Rejected', remarks);
  });
}

// ================================================================ batch actions
/** Releases quarantined stock to available stock after it passes re-inspection. */
export function releaseQuarantine(batchId: string, qty: number, user: Actor, remarks: string) {
  return commit((d) => {
    const b = must(byId(d.batches, batchId), 'Batch');
    if (b.status !== 'Quarantine') throw new InvError('This batch is not in quarantine');
    if (isExpired(b)) throw new InvError('This batch is expired and cannot be released');
    if (!isWhole(qty) || qty <= 0 || qty > b.qty) throw new InvError(`Quantity must be 1 to ${b.qty}`);
    if (blank(remarks)) throw new InvError('Write the re-inspection result');
    const ref = `QR-${b.batchNo || b.id.slice(-5)}`;
    stockOutBatch(d, b.id, qty, { txnType: 'Quarantine Release (out)', refType: 'Quarantine Release', refNo: ref, user, remarks });
    stockIn(d, { itemId: b.itemId, warehouseId: b.warehouseId, batchNo: b.batchNo, expiryDate: b.expiryDate, mfgDate: b.mfgDate, qty, rate: b.rate, mrp: b.mrp, location: b.location, source: b.source }, { txnType: 'Quarantine Release', refType: 'Quarantine Release', refNo: ref, user, remarks });
  });
}

// ================================================================ assets
export function saveAsset(id: string, f: { serialNo: string; warrantyTill: string; department: string; status: string }, user: Actor) {
  return commit((d) => {
    const a = must(byId(d.assets, id), 'Asset');
    if (blank(f.serialNo)) throw new InvError('Serial Number is required');
    if (d.assets.some((x) => x.id !== id && x.itemId === a.itemId && String(x.serialNo).toLowerCase() === String(f.serialNo).trim().toLowerCase())) throw new InvError('Another asset of this item has this serial number');
    const before = `${a.serialNo}|${a.warrantyTill}|${a.department}|${a.status}`;
    Object.assign(a, { serialNo: String(f.serialNo).trim(), warrantyTill: f.warrantyTill || '', department: f.department || a.department, status: f.status || a.status });
    if (before === `${a.serialNo}|${a.warrantyTill}|${a.department}|${a.status}`) throw new InvError('Nothing was changed');
    logTo(a, user, 'Updated', `Serial ${a.serialNo}${a.warrantyTill ? ` · warranty ${a.warrantyTill}` : ''} · ${a.status}${a.department ? ` · ${a.department}` : ''}`);
  });
}
