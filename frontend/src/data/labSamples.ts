// Laboratory samples: one record per collected sample (one tube can hold several tests of the same specimen type).
// Every Sample Collection page (Sample Collection, Barcode Printing, Sample Tracking, Sample Rejection, Home Collection,
// Collection History) and the Investigation Workflow desk work on these same records and on the same diagnosticOrders.
// The desk's existing steps are unchanged: when they collect / dispatch / start processing, labFlow.applyStep calls the
// record functions here so the sample record follows along.
import { create, update, remove, getDb, DbError, type Db, type Row } from './db';
import { SPECIMEN } from './diagnostics';

export type SampleStatus = 'Collected' | 'Barcode Generated' | 'Dispatched' | 'Received' | 'Accepted' | 'Processing' | 'Rejected';
/** Order of the statuses in Sample Tracking (Collection Pending is the state before a sample exists). */
export const TRACK_STEPS = ['Collection Pending', 'Collected', 'Barcode Generated', 'Dispatched', 'Received', 'Accepted', 'Processing'] as const;
export interface SampleEvent { status: string; by: string; at: string; location: string; remarks?: string }
export const REJECT_REASONS = ['Insufficient Quantity', 'Hemolysed Sample', 'Clotted Sample', 'Wrong Container', 'Incorrect Patient Identification', 'Leaking Sample', 'Improper Storage', 'Other'];
export const CONTAINERS = ['EDTA tube (purple)', 'Fluoride tube (grey)', 'Gel tube (yellow)', 'Plain tube (red)', 'Citrate tube (blue)', 'Culture bottle', 'Urine container', 'Sterile container', 'None (procedure)'];

const nowIso = () => new Date().toISOString();
const blank = (v: unknown) => v === undefined || v === null || String(v).trim() === '';
const toIso = (v?: string) => { if (!v) return nowIso(); const t = Date.parse(v); if (Number.isNaN(t)) throw new DbError('Enter a valid date and time'); if (t > Date.now() + 60000) throw new DbError('The date and time cannot be in the future'); return new Date(t).toISOString(); };

/** The specimen of a test: what the order says, else the standard specimen for that test. */
export const specimenOf = (o: Row) => String(o.specimen || SPECIMEN[String(o.testName)]?.specimen || 'As per lab');
/** The usual container for a specimen. */
export function containerFor(specimen: string): string {
  const s = specimen.toLowerCase();
  if (s.includes('edta')) return 'EDTA tube (purple)'; if (s.includes('fluoride')) return 'Fluoride tube (grey)'; if (s.includes('citrate')) return 'Citrate tube (blue)';
  if (s.includes('culture')) return 'Culture bottle'; if (s.includes('sterile')) return 'Sterile container'; if (s.includes('urine')) return 'Urine container';
  if (s.includes('procedure')) return 'None (procedure)'; if (s.includes('serum')) return 'Gel tube (yellow)'; return 'Plain tube (red)';
}

/** Next sample number such as SMP-2026-00012: after every number already used by a sample record or an order. */
export function nextSampleNo(db: Db, skip = 0): string {
  const y = new Date().getFullYear(); const re = new RegExp(`^SMP-${y}-(\\d+)$`); let max = 0;
  for (const s of db.samples) { const m = String(s.sampleNo || '').match(re); if (m) max = Math.max(max, Number(m[1])); }
  for (const o of db.diagnosticOrders) { const m = String(o.sampleId || '').match(re); if (m) max = Math.max(max, Number(m[1])); }
  return `SMP-${y}-${String(max + 1 + skip).padStart(5, '0')}`;
}
/** The live (not rejected) sample that holds a test. */
export const activeSampleOf = (db: Db, orderId: string) => db.samples.find((s) => s.status !== 'Rejected' && (s.orderIds as string[] || []).includes(orderId));
export const sampleByNo = (db: Db, no: string) => db.samples.find((s) => s.sampleNo === no);

/** How the tests will be split into samples: one per patient + request + specimen (tests needing different specimens get separate tubes). */
export function planSamples(orders: Row[], containers: Record<string, string> = {}): { key: string; specimen: string; container: string; orders: Row[] }[] {
  const g = new Map<string, { key: string; specimen: string; container: string; orders: Row[] }>();
  for (const o of orders) {
    const sp = specimenOf(o); const key = `${o.patientId}|${o.requestNo}|${sp}`;
    if (!g.has(key)) g.set(key, { key, specimen: sp, container: containers[sp] || containerFor(sp), orders: [] });
    g.get(key)!.orders.push(o);
  }
  return [...g.values()];
}

function addEvent(s: Row, e: SampleEvent, extra: Record<string, unknown> = {}): Row {
  const events = [...((s.events as SampleEvent[]) || []), e];
  return update('samples', s.id, { events, status: e.status === 'Rejected' ? 'Rejected' : e.status, location: e.location, lastBy: e.by, lastAt: e.at, ...extra });
}

// ------------------------------------------------------------------ called by labFlow.applyStep (the desk and the sample pages)
export interface CollectInfo { by: string; at: string; remarks?: string; fasting?: string; containers?: Record<string, string>; source?: string; homeCollectionId?: string }
/** Checks before collection: a test can be in only one live sample. Returns the sample numbers to use, one per planned sample. */
export function reserveSamples(ids: string[], containers: Record<string, string> = {}) {
  const db = getDb(); const orders = ids.map((id) => db.diagnosticOrders.find((o) => o.id === id)).filter(Boolean) as Row[];
  for (const o of orders) { const s = activeSampleOf(db, o.id); if (s) throw new DbError(`${o.testName} already has sample ${s.sampleNo}. Reject that sample first if a new one is needed.`); }
  return planSamples(orders, containers).map((p, i) => ({ ...p, sampleNo: nextSampleNo(db, i) }));
}
/** Saves the sample records after the orders were collected, and puts the shared sample number on each test. */
export function recordCollection(plan: ReturnType<typeof reserveSamples>, x: CollectInfo): Row[] {
  const at = toIso(x.at); const home = x.source === 'Home Collection';
  return plan.map((p) => {
    const first = p.orders[0]; const rejected = p.orders.map((o) => ((o.sampleRejections as Row[]) || []).slice(-1)[0]).find(Boolean);
    for (const o of p.orders) update('diagnosticOrders', o.id, { sampleId: p.sampleNo, specimen: p.specimen, container: p.container, recollectionDue: false });
    return create('samples', {
      sampleNo: p.sampleNo, barcode: p.sampleNo, patientId: first.patientId, requestNo: first.requestNo, doctorId: first.doctorId, orderIds: p.orders.map((o) => o.id), testNames: p.orders.map((o) => o.testName).join(', '),
      specimen: p.specimen, container: p.container, priority: p.orders.some((o) => o.priority === 'STAT') ? 'STAT' : p.orders.some((o) => o.priority === 'Urgent') ? 'Urgent' : 'Routine',
      collectedBy: x.by, collectedAt: at, fasting: x.fasting || '', remarks: x.remarks || '', source: x.source || 'Investigation desk', homeCollectionId: x.homeCollectionId || '',
      recollectionOf: rejected ? String(rejected.sampleNo) : '', prints: [], status: 'Collected', location: home ? 'With home collector' : 'Sample collection room', lastBy: x.by, lastAt: at,
      events: [{ status: 'Collected', by: x.by, at, location: home ? 'Patient home' : 'Sample collection room', remarks: [rejected ? `recollection of ${rejected.sampleNo}` : '', x.remarks || ''].filter(Boolean).join('; ') }],
    });
  });
}
/** The desk or Sample Tracking sent the tests to the lab. */
export function recordDispatch(ids: string[], by: string, at: string, via: string) {
  const db = getDb(); const done = new Set<string>();
  for (const id of ids) { const s = activeSampleOf(db, id); if (!s || done.has(s.id) || !['Collected', 'Barcode Generated'].includes(String(s.status))) continue; done.add(s.id); addEvent(s, { status: 'Dispatched', by, at, location: 'In transit to lab', remarks: via ? `sent by ${via}` : '' }); }
}
/** Processing started at the desk. If the lab did not receive / accept the sample on Sample Tracking, that is recorded now. */
export function recordProcessing(ids: string[], by: string, at: string, instrument: string) {
  const done = new Set<string>();
  for (const id of ids) {
    let s = activeSampleOf(getDb(), id); if (!s || done.has(s.id) || s.status === 'Processing') continue; done.add(s.id);
    if (!['Received', 'Accepted'].includes(String(s.status))) s = addEvent(s, { status: 'Received', by, at, location: 'Laboratory', remarks: 'received when processing started' });
    if (s.status !== 'Accepted') s = addEvent(s, { status: 'Accepted', by, at, location: 'Laboratory', remarks: 'accepted when processing started' });
    addEvent(s, { status: 'Processing', by, at, location: 'Lab bench', remarks: instrument ? `instrument ${instrument}` : '' });
  }
}

// ------------------------------------------------------------------ Barcode Printing
/** A label was printed (first print = barcode generated). */
export function recordLabelPrint(sampleId: string, by: string, reason = ''): Row {
  const s = getDb().samples.find((x) => x.id === sampleId); if (!s) throw new DbError('This sample no longer exists');
  if (s.status === 'Rejected') throw new DbError('This sample was rejected. Print the label of the new sample.');
  const prints = [...((s.prints as Row[]) || []), { by, at: nowIso(), reprint: ((s.prints as Row[]) || []).length > 0, reason }];
  if (s.status === 'Collected') return addEvent(s, { status: 'Barcode Generated', by, at: nowIso(), location: String(s.location || 'Sample collection room'), remarks: 'label printed' }, { prints, barcodeAt: nowIso() });
  return update('samples', s.id, { prints });
}

// ------------------------------------------------------------------ Sample Tracking: lab receipt
export function receiveSample(sampleId: string, by: string, remarks = ''): Row {
  const s = getDb().samples.find((x) => x.id === sampleId); if (!s) throw new DbError('This sample no longer exists');
  if (s.status !== 'Dispatched') throw new DbError(s.status === 'Collected' || s.status === 'Barcode Generated' ? 'Dispatch the sample to the lab first' : `This sample is already ${String(s.status).toLowerCase()}`);
  return addEvent(s, { status: 'Received', by, at: nowIso(), location: 'Laboratory reception', remarks });
}
export function acceptSample(sampleId: string, by: string, remarks = ''): Row {
  const s = getDb().samples.find((x) => x.id === sampleId); if (!s) throw new DbError('This sample no longer exists');
  if (s.status !== 'Received') throw new DbError(s.status === 'Dispatched' ? 'Receive the sample at the lab first' : `This sample is already ${String(s.status).toLowerCase()}`);
  return addEvent(s, { status: 'Accepted', by, at: nowIso(), location: 'Laboratory', remarks });
}

// ------------------------------------------------------------------ Sample Rejection
/** Rejects a sample: the tests go back to "waiting for sample" (same order, still acknowledged) and the next collection gives a new sample number.
 *  The rejected sample record is kept with its reason. */
export function rejectSample(sampleId: string, x: { reason: string; remarks: string; by: string; at?: string }): Row {
  const db = getDb(); const s = db.samples.find((q) => q.id === sampleId); if (!s) throw new DbError('This sample no longer exists');
  if (s.status === 'Rejected') throw new DbError('This sample is already rejected');
  if (!REJECT_REASONS.includes(x.reason)) throw new DbError('Choose the rejection reason');
  if (x.reason === 'Other' && blank(x.remarks)) throw new DbError('Write the reason in the remarks');
  if (blank(x.by)) throw new DbError('Enter who is rejecting the sample');
  const orders = ((s.orderIds as string[]) || []).map((id) => db.diagnosticOrders.find((o) => o.id === id)).filter(Boolean) as Row[];
  const done = orders.find((o) => o.resultEnteredAt || o.status === 'Completed'); if (done) throw new DbError(`The result of ${done.testName} is already entered. A sample cannot be rejected after result entry.`);
  const at = toIso(x.at); const entry = { sampleNo: s.sampleNo, reason: x.reason, remarks: String(x.remarks || '').trim(), by: x.by.trim(), at };
  for (const o of orders) update('diagnosticOrders', o.id, {
    status: 'Ordered', sampleId: '', collectedAt: '', collectedBy: '', dispatchedToLabAt: '', dispatchedToLabBy: '', processingAt: '', processedBy: '', instrument: '',
    sampleRejections: [...((o.sampleRejections as Row[]) || []), entry], recollectionDue: true,
  });
  return addEvent(s, { status: 'Rejected', by: entry.by, at, location: String(s.location || ''), remarks: `${x.reason}${entry.remarks ? `: ${entry.remarks}` : ''}` }, { rejection: entry });
}
/** The sample that replaced a rejected one, if any. */
export const recollectedAs = (db: Db, sampleNo: string) => db.samples.find((s) => s.recollectionOf === sampleNo);

// ------------------------------------------------------------------ Home Collection
export const HOME_STATUSES = ['Requested', 'Assigned', 'On the Way', 'Collected', 'Cancelled'];
export interface HomeInput { patientId: string; orderIds: string[]; address: string; phone: string; scheduledAt: string; collectorId: string; notes: string }
function nextHomeNo(db: Db) { const y = new Date().getFullYear(); const re = new RegExp(`^HC-${y}-(\\d+)$`); let m = 0; for (const h of db.homeCollections) { const x = String(h.homeNo || '').match(re); if (x) m = Math.max(m, Number(x[1])); } return `HC-${y}-${String(m + 1).padStart(4, '0')}`; }
function checkHome(db: Db, x: HomeInput, selfId = '') {
  if (!db.patients.some((p) => p.id === x.patientId)) throw new DbError('Choose the patient');
  if (!x.orderIds.length) throw new DbError('Tick at least one pending lab test to collect');
  for (const id of x.orderIds) {
    const o = db.diagnosticOrders.find((q) => q.id === id); if (!o || o.patientId !== x.patientId) throw new DbError('A chosen test does not belong to this patient');
    if (o.category !== 'Laboratory' || o.status !== 'Ordered') throw new DbError(`${o.testName} is not waiting for a sample`);
    const other = db.homeCollections.find((h) => h.id !== selfId && !['Collected', 'Cancelled'].includes(String(h.status)) && (h.orderIds as string[] || []).includes(id));
    if (other) throw new DbError(`${o.testName} is already in home collection ${other.homeNo}`);
  }
  if (blank(x.address)) throw new DbError('Enter the address for the home visit');
  const digits = String(x.phone || '').replace(/\D/g, ''); const mobile = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits;
  if (!/^[6-9]\d{9}$/.test(mobile)) throw new DbError('Enter a valid 10-digit mobile number');
  if (blank(x.scheduledAt) || Number.isNaN(Date.parse(x.scheduledAt))) throw new DbError('Choose the visit date and time');
  if (x.collectorId && !db.staff.some((s) => s.id === x.collectorId)) throw new DbError('The chosen collector is not in the staff list');
}
const evt = (h: Row, status: string, by: string, remarks = '') => [...((h.events as Row[]) || []), { status, by, at: nowIso(), remarks }];
export function createHomeCollection(x: HomeInput, by: string): Row {
  const db = getDb(); checkHome(db, x);
  if (Date.parse(x.scheduledAt) < Date.now() - 15 * 60000) throw new DbError('The visit time cannot be in the past');
  const status = x.collectorId ? 'Assigned' : 'Requested';
  return create('homeCollections', { homeNo: nextHomeNo(db), ...x, scheduledAt: new Date(x.scheduledAt).toISOString(), status, createdBy: by, sampleNos: [], events: [{ status: 'Requested', by, at: nowIso(), remarks: '' }, ...(x.collectorId ? [{ status: 'Assigned', by, at: nowIso(), remarks: '' }] : [])] });
}
export function updateHomeCollection(id: string, x: HomeInput, by: string): Row {
  const db = getDb(); const h = db.homeCollections.find((q) => q.id === id); if (!h) throw new DbError('This home collection no longer exists');
  if (['Collected', 'Cancelled'].includes(String(h.status))) throw new DbError(`A ${String(h.status).toLowerCase()} visit cannot be edited`);
  checkHome(db, x, id);
  const assignedNow = x.collectorId && x.collectorId !== h.collectorId;
  const status = h.status === 'On the Way' ? 'On the Way' : x.collectorId ? 'Assigned' : 'Requested';
  return update('homeCollections', id, { ...x, scheduledAt: new Date(x.scheduledAt).toISOString(), status, events: assignedNow ? evt(h, 'Assigned', by) : evt(h, 'Edited', by) });
}
export function setHomeStatus(id: string, status: 'On the Way' | 'Cancelled', by: string, remarks = ''): Row {
  const h = getDb().homeCollections.find((q) => q.id === id); if (!h) throw new DbError('This home collection no longer exists');
  if (status === 'On the Way' && h.status !== 'Assigned') throw new DbError('Assign a collector first');
  if (status === 'Cancelled' && ['Collected', 'Cancelled'].includes(String(h.status))) throw new DbError(`This visit is already ${String(h.status).toLowerCase()}`);
  if (status === 'Cancelled' && blank(remarks)) throw new DbError('Write why the visit is cancelled');
  return update('homeCollections', id, { status, events: evt(h, status, by, remarks), ...(status === 'Cancelled' ? { cancelReason: remarks } : {}) });
}
/** Called after the samples of a home visit were collected (labFlow.applyStep 'collect' with source Home Collection). */
export function markHomeCollected(id: string, by: string, sampleNos: string[]): Row {
  const h = getDb().homeCollections.find((q) => q.id === id); if (!h) throw new DbError('This home collection no longer exists');
  return update('homeCollections', id, { status: 'Collected', sampleNos, collectedAt: nowIso(), events: evt(h, 'Collected', by, sampleNos.join(', ')) });
}
export function deleteHomeCollection(id: string): void {
  const h = getDb().homeCollections.find((q) => q.id === id); if (!h) throw new DbError('This home collection no longer exists');
  if (h.status === 'Collected') throw new DbError('A collected visit is part of the sample history and cannot be deleted. Its samples stay in Collection History.');
  remove('homeCollections', id);
}

// ------------------------------------------------------------------ old data
/** Tests collected before sample records existed get a sample record once, so every page shows them. */
export function ensureSampleRecords(): number {
  const db = getDb(); const byNo = new Map<string, Row[]>();
  for (const o of db.diagnosticOrders) { if (o.category !== 'Laboratory' || !o.sampleId || sampleByNo(db, String(o.sampleId))) continue; const l = byNo.get(String(o.sampleId)) || []; l.push(o); byNo.set(String(o.sampleId), l); }
  for (const [no, os] of byNo) {
    const o = os[0]; const at = String(o.collectedAt || o.orderedAt || nowIso()); const ev: SampleEvent[] = [{ status: 'Collected', by: String(o.collectedBy || ''), at, location: 'Sample collection room', remarks: 'recorded before sample tracking' }];
    if (o.dispatchedToLabAt) ev.push({ status: 'Dispatched', by: String(o.dispatchedToLabBy || ''), at: String(o.dispatchedToLabAt), location: 'In transit to lab' });
    if (o.processingAt) ev.push({ status: 'Processing', by: String(o.processedBy || ''), at: String(o.processingAt), location: 'Lab bench' });
    const last = ev[ev.length - 1];
    create('samples', { sampleNo: no, barcode: no, patientId: o.patientId, requestNo: o.requestNo, doctorId: o.doctorId, orderIds: os.map((x) => x.id), testNames: os.map((x) => x.testName).join(', '), specimen: specimenOf(o), container: String(o.container || containerFor(specimenOf(o))), priority: o.priority, collectedBy: o.collectedBy || '', collectedAt: at, remarks: '', source: 'Investigation desk', homeCollectionId: '', recollectionOf: '', prints: [], status: last.status, location: last.location, lastBy: last.by, lastAt: last.at, events: ev });
  }
  return byNo.size;
}
