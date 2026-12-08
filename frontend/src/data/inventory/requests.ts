/**
 * Phase 2: Department Stock Requirement -> Stock Availability check -> Stock Issue.
 * A submitted request reserves stock. The store issues what is available (first-expiry-first-out or a chosen batch);
 * the shortage goes to a Purchase Requisition that refers back to the request.
 */
import { type Actor, type InvDb, type Rec, InvError, actorName, blank, byId, commit, docNo, isWhole, logTo, must, nowIso, today, uid } from './store';
import { freeQty, itemOf, onHand, reservedQty, stockOut, stockOutBatch, type Alloc } from './stock';

export const PRIORITIES = ['Routine', 'Urgent', 'Emergency'];
export type ReqLine = { itemId: string; reqQty: string | number; remarks?: string };
export type ReqForm = { date: string; department: string; requestedBy: string; requiredDate: string; priority: string; remarks: string; warehouseId: string; lines: ReqLine[] };

export const pendingQty = (l: Rec) => Math.max(0, Number(l.reqQty) - (l.issuedQty || 0));
/** Quantity of a request line already asked for in purchase requisitions that are still alive. */
export const prQtyFor = (d: InvDb, requestId: string, itemId: string) =>
  d.prs.filter((p) => p.requestId === requestId && !['Cancelled', 'Rejected'].includes(p.status)).reduce((a, p) => a + p.lines.filter((l: Rec) => l.itemId === itemId).reduce((s: number, l: Rec) => s + Number(l.qty), 0), 0);

/** Live check of one request line: on hand, reserved by other requests, free, shortage still uncovered. */
export function lineCheck(d: InvDb, q: Rec, l: Rec) {
  const avail = onHand(d, l.itemId, q.warehouseId);
  const reserved = reservedQty(d, l.itemId, q.warehouseId, q.id);
  const free = Math.max(0, avail - reserved);
  const pending = pendingQty(l);
  const canIssue = Math.min(free, pending);
  const shortage = Math.max(0, pending - free);
  const onPr = prQtyFor(d, q.id, l.itemId);
  return { avail, reserved, free, pending, canIssue, shortage, onPr, uncovered: Math.max(0, shortage - onPr) };
}
export function requestCheck(d: InvDb, q: Rec) {
  const lines = q.lines.map((l: Rec) => lineCheck(d, q, l));
  const pending = lines.filter((x: any) => x.pending > 0);
  const verdict = !pending.length ? 'Nothing pending' : pending.every((x: any) => x.shortage === 0) ? 'Fully available' : pending.some((x: any) => x.canIssue > 0) ? 'Partially available' : 'Not available';
  return { lines, verdict };
}

export function validateRequest(d: InvDb, f: ReqForm, id?: string) {
  const e: Record<string, string> = {};
  if (!f.department) e.department = 'Department is required';
  if (blank(f.requestedBy)) e.requestedBy = 'Requested By is required';
  if (!f.warehouseId) e.warehouseId = 'Choose the store to issue from';
  if (!f.date) e.date = 'Request Date is required';
  if (!f.requiredDate) e.requiredDate = 'Required Date is required'; else if (f.date && f.requiredDate < f.date) e.requiredDate = 'Required Date cannot be before the Request Date';
  if (!f.priority) e.priority = 'Priority is required';
  if (f.priority === 'Emergency' && blank(f.remarks)) e.remarks = 'Give the reason for an emergency request';
  const lines = f.lines.filter((l) => l.itemId || !blank(l.reqQty));
  if (!lines.length) e.lines = 'Add at least one item';
  const seen = new Set<string>();
  f.lines.forEach((l, i) => {
    if (!l.itemId && blank(l.reqQty)) return;
    const it = itemOf(d, l.itemId);
    if (!l.itemId) e[`l${i}`] = 'Choose the item';
    else if (!it || it.status !== 'Active') e[`l${i}`] = 'This item is inactive';
    else if (seen.has(l.itemId)) e[`l${i}`] = 'This item is already in the list';
    else if (!isWhole(l.reqQty) || Number(l.reqQty) <= 0) e[`l${i}`] = 'Required Qty must be a whole number above 0';
    seen.add(l.itemId);
  });
  if (id) { const q = byId(d.requests, id); if (q && !['Draft'].includes(q.status)) e.form = `A ${q.status} request cannot be edited`; }
  return e;
}

/** Save as Draft, or Submit (reserves stock and goes to the store). */
export function saveRequest(f: ReqForm, user: Actor, submit: boolean, id?: string) {
  return commit((d) => {
    const errs = validateRequest(d, f, id); const k = Object.keys(errs);
    if (k.length) throw new InvError(k.length === 1 ? errs[k[0]] : `Please correct the ${k.length} fields marked in red`);
    const lines = f.lines.filter((l) => l.itemId).map((l) => {
      const free = freeQty(d, l.itemId, f.warehouseId, id);
      return { itemId: l.itemId, reqQty: Number(l.reqQty), availableAtRequest: free, shortageAtRequest: Math.max(0, Number(l.reqQty) - free), issuedQty: 0, remarks: String(l.remarks || '').trim() };
    });
    const head = { date: f.date, department: f.department, requestedBy: String(f.requestedBy).trim(), requiredDate: f.requiredDate, priority: f.priority, remarks: String(f.remarks || '').trim(), warehouseId: f.warehouseId, lines };
    let q: Rec;
    if (!id) { q = { id: uid('req'), no: docNo(d, 'SR', f.date), ...head, status: 'Draft', createdAt: nowIso(), createdBy: actorName(user), log: [] }; d.requests.push(q); logTo(q, user, 'Created'); }
    else { q = must(byId(d.requests, id), 'Request'); Object.assign(q, head); logTo(q, user, 'Edited'); }
    if (submit) { q.status = 'Submitted'; q.submittedAt = nowIso(); logTo(q, user, 'Submitted', `${lines.length} item(s)`); }
    return q;
  });
}
export function cancelRequest(id: string, user: Actor, reason: string) {
  return commit((d) => {
    const q = must(byId(d.requests, id), 'Request');
    if (blank(reason)) throw new InvError('Give the reason');
    if (['Issued', 'Cancelled', 'Closed'].includes(q.status)) throw new InvError(`A ${q.status} request cannot be cancelled`);
    const issued = q.lines.some((l: Rec) => l.issuedQty > 0);
    q.status = issued ? 'Closed' : 'Cancelled';
    logTo(q, user, issued ? 'Short-closed' : 'Cancelled', reason);
    return q;
  });
}

export type IssueForm = { requestId: string; date: string; receiverName: string; remarks: string; lines: { lineIdx: number; qty: string | number; batchId: string }[] };
/** Issues stock against a submitted request. Each line takes the chosen batch, or first-expiry-first-out. */
export function issueStock(f: IssueForm, user: Actor) {
  return commit((d) => {
    const q = must(byId(d.requests, f.requestId), 'Request');
    if (!['Submitted', 'Partially Issued'].includes(q.status)) throw new InvError(`Request ${q.no} is ${q.status}; only submitted requests can be issued`);
    if (blank(f.receiverName)) throw new InvError('Receiver Name is required');
    if (!f.date || f.date > today()) throw new InvError('Issue Date cannot be in the future');
    if (f.date < q.date) throw new InvError('Issue Date cannot be before the request date');
    const lines = f.lines.filter((l) => Number(l.qty) > 0);
    if (!lines.length) throw new InvError('Enter the quantity to issue for at least one item');
    const no = docNo(d, 'IS', f.date);
    const c = { txnType: 'Department Issue', refType: 'Stock Issue', refNo: no, user, party: q.department, department: q.department, date: f.date, remarks: `Against ${q.no}` };
    const out: any[] = [];
    for (const l of lines) {
      const rl = q.lines[l.lineIdx]; const it = itemOf(d, rl.itemId); const qty = Number(l.qty);
      if (!isWhole(l.qty)) throw new InvError(`${it?.name}: issue quantity must be a whole number`);
      if (qty > pendingQty(rl)) throw new InvError(`${it?.name}: only ${pendingQty(rl)} is still pending on this request`);
      const free = freeQty(d, rl.itemId, q.warehouseId, q.id);
      if (qty > free) throw new InvError(`${it?.name}: only ${free} can be issued (stock on hand minus stock reserved for other requests)`);
      const allocs: Alloc[] = l.batchId ? [stockOutBatch(d, l.batchId, qty, c)] : stockOut(d, rl.itemId, q.warehouseId, qty, c);
      if (l.batchId && byId(d.batches, l.batchId)?.itemId !== rl.itemId) throw new InvError(`${it?.name}: the chosen batch is of another item`);
      for (const a of allocs) out.push({ lineIdx: l.lineIdx, itemId: rl.itemId, ...a });
      rl.issuedQty = (rl.issuedQty || 0) + qty;
      if (it?.itemType === 'Equipment') allocateAssets(d, rl.itemId, q.warehouseId, qty, q.department, no, user);
    }
    const iss = { id: uid('iss'), no, date: f.date, requestId: q.id, department: q.department, warehouseId: q.warehouseId, receiverName: String(f.receiverName).trim(), remarks: String(f.remarks || '').trim(), lines: out, createdAt: nowIso(), createdBy: actorName(user), log: [] };
    logTo(iss, user, 'Issued', `${out.length} batch line(s) to ${q.department}`);
    d.issues.push(iss);
    q.status = q.lines.every((l: Rec) => pendingQty(l) === 0) ? 'Issued' : 'Partially Issued';
    logTo(q, user, q.status === 'Issued' ? 'Issued' : 'Partially issued', no);
    return iss;
  });
}

/** Equipment issued to a department: the matching number of in-store assets are allocated to it. */
function allocateAssets(d: InvDb, itemId: string, whId: string, qty: number, department: string, ref: string, user: Actor) {
  const free = d.assets.filter((a) => a.itemId === itemId && a.warehouseId === whId && a.status === 'In Store').slice(0, qty);
  for (const a of free) { a.status = 'Allocated'; a.department = department; logTo(a, user, 'Allocated', `${department} · ${ref}`); }
}

export const issuesOfRequest = (d: InvDb, requestId: string) => d.issues.filter((i) => i.requestId === requestId);
