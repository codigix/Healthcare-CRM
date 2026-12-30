// Laboratory and radiology requests: the doctor raises the request, the department receives it, collects the sample or does the scan,
// enters the result and uploads the report, and the doctor sees it. One request can hold several tests; each test is one saved order
// (diagnosticOrders row) sharing the same request number. Frontend-only: saved in the browser JSON.
import { update, transaction, getDb, lastNumber, DbError, type Db, type Row } from './db';
import { ageOf, deptName } from './receptionActions';
import { todayStr } from './slots';

export type Category = 'Laboratory' | 'Radiology';
export const PRIORITIES = ['Routine', 'Urgent', 'STAT'];
export const LATERALITY = ['Not applicable', 'Left', 'Right', 'Both'];
export const PREGNANCY = ['Not applicable', 'No', 'Yes', 'Unknown'];

/** Specimen and fasting rule for the common tests, printed on the request form and shown to the patient. */
export const SPECIMEN: Record<string, { specimen: string; fasting?: boolean }> = {
  'Complete blood count (CBC)': { specimen: 'Blood (EDTA)' }, ESR: { specimen: 'Blood (EDTA)' }, 'Blood sugar (fasting)': { specimen: 'Blood (fluoride)', fasting: true }, 'Blood sugar (post meal)': { specimen: 'Blood (fluoride)' },
  HbA1c: { specimen: 'Blood (EDTA)' }, 'Lipid profile': { specimen: 'Serum', fasting: true }, 'Liver function test': { specimen: 'Serum' }, 'Kidney function test': { specimen: 'Serum' }, 'Serum electrolytes': { specimen: 'Serum' },
  'Thyroid profile': { specimen: 'Serum' }, 'Vitamin D': { specimen: 'Serum' }, 'Vitamin B12': { specimen: 'Serum', fasting: true }, CRP: { specimen: 'Serum' }, Troponin: { specimen: 'Serum' }, 'PT / INR': { specimen: 'Blood (citrate)' },
  'Blood group and Rh': { specimen: 'Blood (EDTA)' }, 'Urine routine': { specimen: 'Urine (mid-stream)' }, 'Urine culture': { specimen: 'Urine (sterile)' }, 'Blood culture': { specimen: 'Blood (culture bottle)' },
  'Dengue / malaria test': { specimen: 'Blood' }, ECG: { specimen: 'Procedure (no sample)' },
  'TMT (treadmill test)': { specimen: 'Procedure (no sample)' }, 'Holter monitoring (24 h)': { specimen: 'Procedure (no sample)' },
  'Cross-match (compatibility)': { specimen: 'Blood (EDTA)' }, 'Direct Coombs test (DAT)': { specimen: 'Blood (EDTA)' }, 'Indirect Coombs test (ICT)': { specimen: 'Serum' }, 'Antibody screening': { specimen: 'Serum' },
};
const blank = (v: any) => v === undefined || v === null || String(v).trim() === '';
const nowIso = () => new Date().toISOString();
const PREFIX: Record<Category, string> = { Laboratory: 'LAB', Radiology: 'RAD' };

/** Next request number such as LAB-2026-0007. */
export function nextRequestNo(db: Db, category: Category): string {
  const y = new Date().getFullYear(); let max = lastNumber(`${PREFIX[category]}-${y}`); const re = new RegExp(`^${PREFIX[category]}-${y}-(\\d+)$`);
  for (const o of db.diagnosticOrders) { const m = String(o.requestNo || '').match(re); if (m) max = Math.max(max, Number(m[1])); }
  return `${PREFIX[category]}-${y}-${String(max + 1).padStart(4, '0')}`;
}

export interface RequestInput {
  category: Category; patientId: string; doctorId: string; appointmentId?: string; encounterId?: string;
  priority: string; requestedFor: string; clinicalHistory: string; provisionalDiagnosis: string; relevantMedication?: string; notes?: string;
  tests: string[]; fasting?: boolean; collectionPoint?: string;
  // lab collection extras
  wardBed?: string; patientContact?: string; requiredByTime?: string; knownAllergies?: string; icdCode?: string;
  // radiology only
  bodyPart?: string; laterality?: string; contrast?: string; pregnant?: string; allergy?: string; implants?: string;
  numImages?: string; machineRoom?: string; positioningNotes?: string;
  declared: boolean;
}

/** Creates one request: one saved order per test, all sharing a request number. Returns the new orders. */
export function createRequest(x: RequestInput): Row[] {
  const db = getDb(); const p = db.patients.find((q) => q.id === x.patientId);
  if (!p) throw new DbError('Choose the patient');
  if (p.status === 'Inactive') throw new DbError('This patient is marked Inactive');
  if (blank(x.doctorId)) throw new DbError('Choose the requesting doctor');
  if (!db.staff.some((s) => s.id === x.doctorId)) throw new DbError('The ordering doctor is not known. Link your login to a doctor in Staff master.');
  if (!x.tests.length) throw new DbError(x.category === 'Laboratory' ? 'Choose at least one test' : 'Choose at least one study');
  if (!PRIORITIES.includes(x.priority)) throw new DbError('Choose the priority');
  if (blank(x.clinicalHistory)) throw new DbError('Enter the clinical history or reason for the request');
  if (blank(x.provisionalDiagnosis)) throw new DbError('Enter the provisional diagnosis');
  if (x.requestedFor && x.requestedFor < todayStr()) throw new DbError('The requested date cannot be in the past');
  if (!x.declared) throw new DbError('Tick the declaration to confirm the request details');
  if (x.category === 'Radiology') {
    if (blank(x.bodyPart)) throw new DbError('Enter the body part or region to be imaged');
    if (blank(x.contrast)) throw new DbError('Say whether contrast is needed');
    const female = p.gender === 'Female'; const age = parseInt(ageOf(p.dob)) || 0;
    if (female && age >= 12 && age <= 55 && (blank(x.pregnant) || x.pregnant === 'Not applicable')) throw new DbError('Pregnancy status is required for a woman of child-bearing age');
    if (x.pregnant === 'Yes' && /ct|x-ray|mammo/i.test(x.tests.join(' ')) && blank(x.notes)) throw new DbError('The patient may be pregnant. Add a note explaining why radiation imaging is needed.');
  }
  const dupe = x.tests.find((t) => db.diagnosticOrders.some((o) => o.patientId === x.patientId && o.testName === t && ['Ordered', 'Sample collected', 'In process'].includes(o.status)));
  if (dupe) throw new DbError(`${dupe} is already requested for this patient and not finished. Wait for it or cancel the earlier request.`);
  const out: Row[] = [];
  transaction((tx) => {
    const requestNo = nextRequestNo(getDb(), x.category);
    for (const t of x.tests) {
      const sp = SPECIMEN[t];
      out.push(tx.create('diagnosticOrders', {
        requestNo, category: x.category, patientId: x.patientId, doctorId: x.doctorId, appointmentId: x.appointmentId || '', encounterId: x.encounterId || '', testName: t, priority: x.priority, status: 'Ordered',
        clinicalHistory: x.clinicalHistory.trim(), provisionalDiagnosis: x.provisionalDiagnosis.trim(), relevantMedication: x.relevantMedication || '', notes: x.notes || '', requestedFor: x.requestedFor || todayStr(), collectionPoint: x.collectionPoint || 'OPD lab',
        wardBed: x.wardBed || '', patientContact: x.patientContact || '', requiredByTime: x.requiredByTime || '', knownAllergies: x.knownAllergies || '', icdCode: x.icdCode || '',
        specimen: x.category === 'Laboratory' ? sp?.specimen || 'As per lab' : '', fasting: x.category === 'Laboratory' ? (x.fasting || sp?.fasting ? 'Yes' : 'No') : '',
        bodyPart: x.bodyPart || '', laterality: x.laterality || '', contrast: x.contrast || '', pregnant: x.pregnant || '', allergy: x.allergy || '', implants: x.implants || '',
        numImages: x.numImages || '', machineRoom: x.machineRoom || '', positioningNotes: x.positioningNotes || '',
        result: '', abnormal: false, fileName: '', fileSize: 0, fileData: '', orderedAt: nowIso(), completedAt: '', reviewedAt: '',
      }));
    }
  });
  return out;
}

const orderOf = (db: Db, id: string) => { const o = db.diagnosticOrders.find((x) => x.id === id); if (!o) throw new DbError('This request no longer exists'); return o; };

/** Lab: sample taken from the patient. Gives the sample a number. */
export function collectSample(id: string, by: string): Row {
  const o = orderOf(getDb(), id);
  if (o.category !== 'Laboratory') throw new DbError('Radiology studies have no sample. Start the scan instead.');
  if (o.status !== 'Ordered') throw new DbError(`This test is already ${String(o.status).toLowerCase()}`);
  const n = getDb().diagnosticOrders.filter((x) => x.sampleId).length + 1;
  return update('diagnosticOrders', id, { status: 'Sample collected', sampleId: `SMP-${new Date().getFullYear()}-${String(n).padStart(5, '0')}`, collectedAt: nowIso(), collectedBy: by });
}

/** Lab: analysis started. Radiology: scan done, being reported. */
export function startProcessing(id: string, by: string): Row {
  const o = orderOf(getDb(), id);
  if (o.category === 'Laboratory' && o.status === 'Ordered') throw new DbError('Collect the sample first');
  if (!['Ordered', 'Sample collected'].includes(o.status)) throw new DbError(`This test is already ${String(o.status).toLowerCase()}`);
  return update('diagnosticOrders', id, { status: 'In process', processingAt: nowIso(), processedBy: by });
}

export interface ResultInput { result: string; abnormal: boolean; fileName?: string; fileSize?: number; fileData?: string }
/** Result entered and the report uploaded. The test becomes Completed and the doctor sees it. */
export function completeOrder(id: string, x: ResultInput, by: string): Row {
  const o = orderOf(getDb(), id);
  if (o.status === 'Completed') throw new DbError('The result is already entered');
  if (o.status === 'Cancelled') throw new DbError('This request was cancelled');
  if (o.category === 'Laboratory' && o.status === 'Ordered') throw new DbError('Collect the sample before entering the result');
  if (blank(x.result) && !x.fileName) throw new DbError('Enter the result or findings, or upload the report');
  return update('diagnosticOrders', id, { status: 'Completed', result: x.result.trim(), abnormal: !!x.abnormal, fileName: x.fileName || '', fileSize: x.fileSize || 0, fileData: x.fileData || '', reportedBy: by, completedAt: nowIso(), reviewedAt: '' });
}

export function cancelOrder(id: string, reason: string): Row {
  const o = orderOf(getDb(), id);
  if (['Completed', 'Cancelled'].includes(o.status)) throw new DbError(`A ${String(o.status).toLowerCase()} test cannot be cancelled`);
  if (o.status !== 'Ordered') throw new DbError('Work has already started on this test, so it cannot be cancelled');
  if (blank(reason)) throw new DbError('Enter the reason for cancelling');
  return update('diagnosticOrders', id, { status: 'Cancelled', cancelReason: reason.trim(), cancelledAt: nowIso() });
}

export function markReviewed(id: string, doctorName: string): Row {
  const o = orderOf(getDb(), id);
  if (o.status !== 'Completed') throw new DbError('Only a completed result can be marked reviewed');
  return update('diagnosticOrders', id, { reviewedAt: nowIso(), reviewedBy: doctorName });
}

// ---------------------------------------------------------------- grouping and form data
export interface RequestGroup { requestNo: string; category: string; patientId: string; doctorId: string; priority: string; orderedAt: string; tests: Row[]; status: string }
const RANK: Record<string, number> = { Ordered: 0, 'Sample collected': 1, 'In process': 2, Completed: 3, Cancelled: 4 };
/** The number shown for an order; older orders were saved without one and get a short code from their id. */
export const requestNoOf = (o: Row): string => o.requestNo || `${PREFIX[o.category as Category] || 'REQ'}-${String(o.id).slice(-5).toUpperCase()}`;
/** Rows without a request number (older single orders) each form their own request. */
export function groupRequests(orders: Row[]): RequestGroup[] {
  const map = new Map<string, Row[]>();
  for (const o of orders) { const k = o.requestNo || `single-${o.id}`; map.set(k, [...(map.get(k) || []), o]); }
  return [...map.entries()].map(([k, tests]) => {
    const live = tests.filter((t) => t.status !== 'Cancelled'); const pool = live.length ? live : tests;
    const status = pool.every((t) => t.status === 'Completed') ? 'Completed' : pool.every((t) => t.status === 'Cancelled') ? 'Cancelled' : pool.some((t) => ['In process', 'Sample collected'].includes(t.status)) || pool.some((t) => t.status === 'Completed') ? 'In progress' : 'Ordered';
    const first = tests[0];
    return { requestNo: requestNoOf(first), category: first.category, patientId: first.patientId, doctorId: first.doctorId, priority: tests.some((t) => t.priority === 'STAT') ? 'STAT' : tests.some((t) => t.priority === 'Urgent') ? 'Urgent' : first.priority || 'Routine', orderedAt: first.orderedAt || first.createdAt, tests: tests.sort((a, b) => (RANK[a.status] ?? 9) - (RANK[b.status] ?? 9)), status };
  }).sort((a, b) => String(b.orderedAt).localeCompare(String(a.orderedAt)));
}

export { deptName };
