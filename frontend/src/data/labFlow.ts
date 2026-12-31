// Laboratory and radiology work flow, stage by stage, as in eClinic:
// request received -> acknowledge -> sample collection (lab) -> dispatch to lab -> processing -> result entry -> doctor verification
// -> final report (signed PDF) -> print / dispatch. The doctor sees the result when the final report is made.
// It sits on top of the existing diagnosticOrders (data/diagnostics.ts) and only adds fields; the existing functions are reused as they are.
import { update, getDb, transaction, DbError, type Row } from './db';
import { markHomeCollected, recordCollection, recordDispatch, recordProcessing, reserveSamples } from './labSamples';
import { collectSample, completeOrder, createRequest, startProcessing, type RequestInput } from './diagnostics';

export type Stage = 'New Order' | 'Acknowledged' | 'Sample Collected' | 'At Lab' | 'In Process' | 'Result Entered' | 'Verified' | 'Final Report' | 'Dispatched' | 'Cancelled';

/** Where one test is in the work flow. */
export function stageOf(o: Row): Stage {
  if (o.status === 'Cancelled') return 'Cancelled';
  if (o.status === 'Completed') return o.reportDispatchedAt ? 'Dispatched' : 'Final Report';
  if (o.status === 'In process') return o.finalizedAt ? 'Final Report' : o.verifiedAt ? 'Verified' : o.resultEnteredAt ? 'Result Entered' : 'In Process';
  if (o.status === 'Sample collected') return o.dispatchedToLabAt ? 'At Lab' : 'Sample Collected';
  return o.acknowledgedAt ? 'Acknowledged' : 'New Order';
}

// ---------------------------------------------------------------- what to enter for each test
export interface Param { name: string; unit: string; range: string; method?: string }
const P = (name: string, unit: string, range: string, method = ''): Param => ({ name, unit, range, method });
export const TEST_PARAMS: Record<string, Param[]> = {
  'Complete blood count (CBC)': [P('Haemoglobin', 'g/dL', '13.0-17.0'), P('Total WBC count', 'x10^3/uL', '4.0-11.0'), P('RBC count', 'x10^6/uL', '4.5-5.9'), P('Platelet count', 'x10^3/uL', '150-410'), P('Haematocrit', '%', '40-52'), P('MCV', 'fL', '80-100')],
  ESR: [P('ESR (1st hour)', 'mm/hr', '0-15')],
  'Blood sugar (fasting)': [P('Fasting plasma glucose', 'mg/dL', '70-100')],
  'Blood sugar (post meal)': [P('Post-prandial glucose', 'mg/dL', '70-140')],
  HbA1c: [P('HbA1c', '%', '4.0-5.6')],
  'Lipid profile': [P('Total serum cholesterol', 'mmol/l', '0.0-5.2'), P('LDL cholesterol', 'mmol/l', '2.8-4.9'), P('HDL cholesterol', 'mmol/l', '1.0-1.6'), P('Serum triglyceride', 'mmol/l', '0.3-1.7'), P('VLDL', 'mmol/l', '0.0-1.1'), P('Coronary risk', 'ratio', '0.0-5.7')],
  'Liver function test': [P('Total bilirubin', 'mg/dL', '0.2-1.2'), P('SGOT (AST)', 'U/L', '5-40'), P('SGPT (ALT)', 'U/L', '5-41'), P('Alkaline phosphatase', 'U/L', '40-129'), P('Total protein', 'g/dL', '6.0-8.3'), P('Albumin', 'g/dL', '3.5-5.2')],
  'Kidney function test': [P('Blood urea', 'mg/dL', '15-45'), P('Serum creatinine', 'mg/dL', '0.7-1.3'), P('Uric acid', 'mg/dL', '3.4-7.0')],
  'Serum electrolytes': [P('Sodium', 'mmol/L', '135-145'), P('Potassium', 'mmol/L', '3.5-5.1'), P('Chloride', 'mmol/L', '98-107')],
  'Thyroid profile': [P('T3', 'ng/dL', '80-200'), P('T4', 'ug/dL', '5.1-14.1'), P('TSH', 'uIU/mL', '0.27-4.2')],
  'Vitamin D': [P('25-OH Vitamin D', 'ng/mL', '30-100')],
  'Vitamin B12': [P('Vitamin B12', 'pg/mL', '197-771')],
  CRP: [P('C-reactive protein', 'mg/L', '0-5')],
  Troponin: [P('Troponin I', 'ng/mL', '0.0-0.04')],
  'PT / INR': [P('Prothrombin time', 'sec', '11-13.5'), P('INR', 'ratio', '0.8-1.1')],
  'Blood group and Rh': [P('Blood group', '', ''), P('Rh factor', '', '')],
  'Urine routine': [P('Colour', '', ''), P('Protein', '', 'Nil'), P('Glucose', '', 'Nil'), P('Pus cells', '/hpf', '0-5'), P('RBC', '/hpf', '0-2')],
  'Urine culture': [P('Organism isolated', '', 'No growth'), P('Colony count', 'cfu/mL', '')],
  'Blood culture': [P('Organism isolated', '', 'No growth')],
  'Dengue / malaria test': [P('Dengue NS1', '', 'Negative'), P('Malaria parasite', '', 'Not seen')],
  ECG: [P('Rhythm', '', 'Sinus'), P('Heart rate', 'bpm', '60-100'), P('PR interval', 'ms', '120-200'), P('QRS duration', 'ms', '80-120'), P('QTc', 'ms', '350-450'), P('Axis', 'degrees', '-30-90'), P('Interpretation', '', '')],
  'TMT (treadmill test)': [P('Protocol', '', 'Bruce'), P('Exercise duration', 'min', ''), P('METs achieved', 'METs', ''), P('Maximum heart rate', 'bpm', ''), P('Target heart rate achieved', '%', '85-120'), P('Peak blood pressure', 'mmHg', ''), P('ST-segment changes', '', 'None'), P('Result', '', 'Negative for inducible ischaemia')],
  'Holter monitoring (24 h)': [P('Recording duration', 'hours', '24-48'), P('Mean heart rate', 'bpm', '60-100'), P('Minimum heart rate', 'bpm', '40-60'), P('Maximum heart rate', 'bpm', '100-180'), P('Ventricular ectopics', 'beats', ''), P('Supraventricular ectopics', 'beats', ''), P('Pauses over 2 s', '', 'None'), P('Interpretation', '', '')],
  'Cross-match (compatibility)': [P('Patient blood group', '', ''), P('Donor unit number', '', ''), P('Donor blood group', '', ''), P('Major cross-match', '', 'Compatible'), P('Minor cross-match', '', 'Compatible'), P('Method', '', 'Gel card / AHG')],
  'Direct Coombs test (DAT)': [P('DAT result', '', 'Negative'), P('Grade', '', '')],
  'Indirect Coombs test (ICT)': [P('ICT result', '', 'Negative'), P('Titre', '', '')],
  'Antibody screening': [P('Screen result', '', 'Negative'), P('Antibody identified', '', 'None')],
};
/** The standard sections of a radiology report, in the order they are printed. */
export const RAD_SECTIONS = ['Clinical Indication', 'Technique', 'Comparison', 'Findings', 'Impression', 'Recommendation'];
const RAD_ROWS: Param[] = RAD_SECTIONS.map((s) => P(s, '', ''));
/** The imaging modality of a radiology test, read from its name. */
export function modalityOf(testName: string): string {
  const t = String(testName || '').toLowerCase();
  if (/x-?ray/.test(t)) return 'X-Ray'; if (/ultra|usg|sonograph/.test(t)) return 'Ultrasound'; if (/\bct\b|ct scan/.test(t)) return 'CT Scan';
  if (/mri/.test(t)) return 'MRI'; if (/mammo/.test(t)) return 'Mammography'; if (/dexa|bone density/.test(t)) return 'DEXA'; if (/fluoro|barium/.test(t)) return 'Fluoroscopy';
  if (/echo/.test(t)) return '2D Echo'; if (/doppler/.test(t)) return 'Doppler'; return '';
}
/** Modalities that use ionising radiation: pregnancy must be checked and the dose recorded. */
export const IONISING = ['X-Ray', 'CT Scan', 'Mammography', 'DEXA', 'Fluoroscopy'];
/** Who raised the order: a doctor from the consultation, or the radiology desk itself. */
export const sourceOf = (o: Row): 'Doctor Requested' | 'Manual Order' => (o.orderSource === 'Manual' ? 'Manual Order' : 'Doctor Requested');
export type ManualOrderInput = Omit<RequestInput, 'category' | 'declared' | 'requestedFor' | 'appointmentId' | 'encounterId'> & { requestedFor?: string; externalReferrer?: string };
/** A radiology order made at the radiology desk without a doctor's request (walk-in, outside referral).
 *  It uses the same request numbering and duplicate check as a doctor's request, so it follows the same workflow. */
export function createManualRadiologyOrder(x: ManualOrderInput, by: string): Row[] { return createManualOrder('Radiology', x, by); }
/** Laboratory version: the same, with the lab's LAB-yyyy-nnnn numbering, specimen and fasting rules from createRequest. */
export function createManualLabOrder(x: ManualOrderInput, by: string): Row[] { return createManualOrder('Laboratory', x, by); }
function createManualOrder(category: 'Laboratory' | 'Radiology', x: ManualOrderInput, by: string): Row[] {
  if (!String(by || '').trim()) throw new DbError('Your login has no name; sign in again');
  const made = createRequest({ ...x, category, declared: true, requestedFor: x.requestedFor || '' });
  return made.map((o) => update('diagnosticOrders', o.id, { orderSource: 'Manual', orderedBy: by, externalReferrer: String(x.externalReferrer || '').trim() }));
}
/** Common lab panels: one tick selects all their tests. */
export const LAB_PANELS: Record<string, string[]> = {
  'Diabetes panel': ['Blood sugar (fasting)', 'Blood sugar (post meal)', 'HbA1c'],
  'Fever panel': ['Complete blood count (CBC)', 'ESR', 'CRP', 'Dengue / malaria test', 'Urine routine'],
  'Pre-operative panel': ['Complete blood count (CBC)', 'PT / INR', 'Kidney function test', 'Blood sugar (fasting)', 'Blood group and Rh', 'ECG'],
  'Health check-up': ['Complete blood count (CBC)', 'Lipid profile', 'Liver function test', 'Kidney function test', 'Thyroid profile', 'Blood sugar (fasting)', 'Urine routine'],
  'Cardiac panel': ['Troponin', 'Lipid profile', 'ECG', 'Serum electrolytes'],
};
/** Radiology names for the shared stages. */
export function stageLabel(o: Row): string {
  const s = stageOf(o); if (o.category !== 'Radiology') return s;
  return ({ Acknowledged: 'Awaiting Scan', 'In Process': 'Scan Done', 'Result Entered': 'Report Entered' } as Record<string, string>)[s] || s;
}

export interface ResultRow { name: string; method: string; result: string; range: string; unit: string; abnormal: boolean }
/** The rows to fill in for a test: the saved ones, or the standard list for that test. */
export function rowsFor(o: Row): ResultRow[] {
  if (Array.isArray(o.resultRows) && o.resultRows.length) return o.resultRows as ResultRow[];
  if (o.category === 'Radiology') {
    // Clinical indication and technique are filled in from the order and the scan details; the radiologist edits them.
    const part = [o.bodyPart, o.laterality && o.laterality !== 'Not applicable' ? `(${o.laterality})` : ''].filter(Boolean).join(' ');
    const contrast = o.contrastGiven && o.contrastGiven !== 'None' ? `with ${String(o.contrastGiven).toLowerCase()} contrast${o.contrastAgent ? ` (${o.contrastAgent})` : ''}` : 'without contrast';
    const pre: Record<string, string> = {
      'Clinical Indication': String(o.clinicalInfo || o.notes || ''),
      Technique: o.processingAt ? `${o.modality || modalityOf(o.testName) || o.testName}${part ? ` of ${part}` : ''} ${contrast}.${o.imagesCount ? ` ${o.imagesCount} images.` : ''}` : '',
      Comparison: 'No previous study available.',
    };
    return RAD_ROWS.map((p) => ({ name: p.name, method: '', result: pre[p.name] || '', range: '', unit: '', abnormal: false }));
  }
  const list = TEST_PARAMS[o.testName] || [P(o.testName, '', '')];
  return list.map((p) => ({ name: p.name, method: p.method || '', result: '', range: p.range, unit: p.unit, abnormal: false }));
}

// ---------------------------------------------------------------- stage actions
const orderOf = (id: string) => { const o = getDb().diagnosticOrders.find((x) => x.id === id); if (!o) throw new DbError('This request no longer exists'); return o; };
const nowIso = () => new Date().toISOString();

export function acknowledgeTest(id: string, by: string): Row {
  const o = orderOf(id);
  if (o.status !== 'Ordered') throw new DbError(`This test is already ${String(o.status).toLowerCase()}`);
  if (o.acknowledgedAt) throw new DbError('This test is already acknowledged');
  return update('diagnosticOrders', id, { acknowledgedAt: nowIso(), acknowledgedBy: by });
}
export function collectTest(id: string, by: string): Row {
  const o = orderOf(id);
  if (!o.acknowledgedAt) throw new DbError('Acknowledge the test first');
  return collectSample(id, by);
}
export function dispatchToLab(id: string, by: string): Row {
  const o = orderOf(id);
  if (o.status !== 'Sample collected') throw new DbError('Collect the sample first');
  if (o.dispatchedToLabAt) throw new DbError('This sample was already sent to the lab');
  return update('diagnosticOrders', id, { dispatchedToLabAt: nowIso(), dispatchedToLabBy: by });
}
/** Lab: analysis starts (the sample must be at the lab). Radiology: the study is done. */
export function startTest(id: string, by: string): Row {
  const o = orderOf(id);
  if (o.category === 'Laboratory' && o.status === 'Sample collected' && !o.dispatchedToLabAt) throw new DbError('Dispatch the sample to the lab first');
  if (o.category === 'Radiology' && !o.acknowledgedAt) throw new DbError('Acknowledge the study first');
  return startProcessing(id, by);
}
export type StepKind = 'ack' | 'collect' | 'dispatch' | 'start';
export interface StepInfo {
  by: string; at: string; remarks: string; sampleType?: string; container?: string; fasting?: string; via?: string; instrument?: string;
  // radiology
  scheduledAt?: string; modality?: string; contrastGiven?: string; contrastAgent?: string; imagesCount?: string; pregnancyCheck?: string; radiationDose?: string; safetyChecked?: boolean;
  // sample collection pages: a container per specimen, where it was collected, and the home visit it belongs to
  containers?: Record<string, string>; source?: string; homeCollectionId?: string;
}
/** One work-flow step done with its details (who, when, how). Works for one test or for several ticked tests. */
export function applyStep(kind: StepKind, ids: string[], x: StepInfo): void {
  if (!ids.length) throw new DbError('Select a test first');
  if (!String(x.by).trim()) throw new DbError('Enter the name of the person doing this step');
  const at = x.at ? new Date(x.at).toISOString() : nowIso();
  if (Number.isNaN(Date.parse(at))) throw new DbError('Enter a valid date and time');
  if (kind === 'collect' && !String(x.sampleType || '').trim()) throw new DbError('Enter the sample type');
  if (Date.parse(at) > Date.now() + 60000) throw new DbError('The date and time cannot be in the future');
  const rad = ids.map(orderOf).some((o) => o.category === 'Radiology');
  if (rad && kind === 'start') {
    if (!String(x.modality || '').trim()) throw new DbError('Choose the modality');
    if (!String(x.instrument || '').trim()) throw new DbError('Enter the machine or room used for the scan');
    if (x.contrastGiven && x.contrastGiven !== 'None' && !String(x.contrastAgent || '').trim()) throw new DbError('Enter the contrast agent and dose');
    if (IONISING.includes(String(x.modality)) && !String(x.pregnancyCheck || '').trim()) throw new DbError('Record the pregnancy check before an X-ray, CT, mammography, DEXA or fluoroscopy');
    if (x.pregnancyCheck === 'Pregnant') throw new DbError('The patient is pregnant. Do not scan; send the request back to the doctor with a remark.');
    if (x.modality === 'MRI' && !x.safetyChecked) throw new DbError('Confirm the MRI safety check (metal, implants, pacemaker)');
    if (x.imagesCount && !/^\d+$/.test(String(x.imagesCount).trim())) throw new DbError('Number of images must be a whole number');
  }
  // All writes of one step succeed together or not at all (the orders and their sample records).
  transaction(() => {
  let plan: ReturnType<typeof reserveSamples> = [];
  if (kind === 'collect') {
    // One test: the sample type typed in the form is its specimen. Several tests: each keeps its own specimen, so different specimens get separate samples.
    if (ids.length === 1) update('diagnosticOrders', ids[0], { specimen: String(x.sampleType).trim() });
    plan = reserveSamples(ids, { ...(x.container ? { [String(x.sampleType).trim()]: x.container } : {}), ...(x.containers || {}) });
  }
  for (const id of ids) {
    const by = x.by.trim();
    if (kind === 'ack') { acknowledgeTest(id, by); update('diagnosticOrders', id, { acknowledgedAt: at, ackRemarks: x.remarks, ...(rad ? { scheduledAt: x.scheduledAt ? new Date(x.scheduledAt).toISOString() : '' } : {}) }); }
    else if (kind === 'start' && orderOf(id).category === 'Radiology') {
      startTest(id, by);
      update('diagnosticOrders', id, { processingAt: at, modality: x.modality || '', instrument: x.instrument || '', contrastGiven: x.contrastGiven || 'None', contrastAgent: x.contrastGiven && x.contrastGiven !== 'None' ? x.contrastAgent || '' : '', imagesCount: String(x.imagesCount || '').trim(), pregnancyCheck: x.pregnancyCheck || '', radiationDose: x.radiationDose || '', safetyChecked: !!x.safetyChecked, processingRemarks: x.remarks });
    }
    else if (kind === 'collect') { collectTest(id, by); update('diagnosticOrders', id, { collectedAt: at, fastingConfirmed: x.fasting || '', collectionRemarks: x.remarks }); }
    else if (kind === 'dispatch') { dispatchToLab(id, by); update('diagnosticOrders', id, { dispatchedToLabAt: at, dispatchedVia: x.via || '', dispatchRemarks: x.remarks }); }
    else { startTest(id, by); update('diagnosticOrders', id, { processingAt: at, instrument: x.instrument || '', processingRemarks: x.remarks }); }
  }
  // Keep the sample records (Sample Collection pages) in step with the orders.
  const by = x.by.trim();
  if (kind === 'collect') {
    const made = recordCollection(plan, { by, at, remarks: x.remarks, fasting: x.fasting, source: x.source, homeCollectionId: x.homeCollectionId });
    if (x.homeCollectionId) markHomeCollected(x.homeCollectionId, by, made.map((s) => String(s.sampleNo)));
  }
  if (kind === 'dispatch') recordDispatch(ids, by, at, x.via || '');
  if (kind === 'start' && !rad) recordProcessing(ids, by, at, x.instrument || '');
  });
}
const summary = (rows: ResultRow[]) => rows.some((r) => r.name === 'Impression' && String(r.result).trim()) && rows.some((r) => r.name === 'Findings')
  ? `Impression: ${rows.find((r) => r.name === 'Impression')!.result}${rows.some((r) => r.abnormal) ? ' (abnormal)' : ''}`
  : rows.filter((r) => String(r.result).trim()).map((r) => `${r.name}: ${r.result}${r.unit ? ` ${r.unit}` : ''}${r.abnormal ? ' (abnormal)' : ''}`).join('; ');
/** Dispatch Report: the test becomes Completed, so the result and the PDF appear in the doctor's Test Results. */
export function dispatchReport(id: string, by: string): Row {
  const o = orderOf(id);
  if (o.reportDispatchedAt) throw new DbError('This report was already dispatched');
  if (o.status === 'In process' && o.finalizedAt) {
    const rows = rowsFor(o);
    completeOrder(id, { result: summary(rows) || 'See the attached report', abnormal: rows.some((r) => r.abnormal), fileName: String(o.finalFileName || ''), fileSize: Number(o.finalFileSize || 0), fileData: String(o.finalFileData || '') }, by);
  } else if (o.status !== 'Completed') throw new DbError('Make the final report first');
  return update('diagnosticOrders', id, { reportDispatchedAt: nowIso(), reportDispatchedBy: by });
}

// ---------------------------------------------------------------- simplified workflow (schedule → upload → dispatch)

export interface ScheduleExtra { collectionMode?: 'Hospital' | 'Home'; homeAddress?: string; homePhone?: string; schedulerNotes?: string; }
/** Simplified step 1: acknowledge the request and set the collection / scan date. */
export function scheduleOrder(id: string, scheduledDate: string, by: string, extra?: ScheduleExtra): Row {
  const o = orderOf(id);
  if (o.status === 'Cancelled') throw new DbError('This request was cancelled');
  if (o.status === 'Completed') throw new DbError('The report has already been dispatched');
  if (!String(by).trim()) throw new DbError('Enter the name of the person scheduling this');
  const now = nowIso();
  const patch: Record<string, unknown> = { acknowledgedAt: now, acknowledgedBy: by.trim() };
  if (scheduledDate) patch.scheduledAt = new Date(scheduledDate).toISOString();
  if (extra?.collectionMode) patch.collectionMode = extra.collectionMode;
  if (extra?.homeAddress) patch.homeAddress = extra.homeAddress;
  if (extra?.homePhone) patch.homePhone = extra.homePhone;
  if (extra?.schedulerNotes) patch.schedulerNotes = extra.schedulerNotes;
  return update('diagnosticOrders', id, patch);
}

/** Simplified step 2: upload the report file and mark ready for dispatch. The doctor cannot see it yet. */
export function uploadReportSimple(id: string, fileData: string, fileName: string, by: string): Row {
  const o = orderOf(id);
  if (o.status === 'Cancelled') throw new DbError('This request was cancelled');
  if (o.status === 'Completed' && o.reportDispatchedAt) throw new DbError('Report already sent to the doctor');
  if (!fileData || !fileData.startsWith('data:')) throw new DbError('Upload a PDF or image file for the report');
  if (!String(by).trim()) throw new DbError('Enter your name');
  const lab = o.category === 'Laboratory';
  if (lab && o.status === 'Ordered') throw new DbError('Collect the sample first (Sample Collection page), then upload the report');
  const now = nowIso();
  transaction(() => {
    if (lab) recordProcessing([id], by.trim(), now, ''); // the sample record follows, as at the desk
    update('diagnosticOrders', id, {
      acknowledgedAt: o.acknowledgedAt || now,
      acknowledgedBy: o.acknowledgedBy || by.trim(),
      processingAt: now, processedBy: by.trim(),
      resultEnteredAt: now, resultEnteredBy: by.trim(),
      verifiedAt: now, verifiedBy: by.trim(),
      finalizedAt: now, finalizedBy: by.trim(),
      finalFileData: fileData, finalFileName: fileName, finalFileSize: 0,
      status: 'In process',
      reportSimple: true,
    });
  });
  return orderOf(id);
}

/** Simplified step 3: dispatch the uploaded report to the doctor's Test Results.
 *  Wraps the existing dispatchReport so the caller does not import two functions. */
export function dispatchSimpleReport(id: string, by: string): Row {
  return dispatchReport(id, by);
}


/** Simplified stage label for the diagnostics desk. */
export type SimpleStage = 'Pending' | 'Scheduled' | 'Sample Collected' | 'Report Ready' | 'Dispatched' | 'Cancelled';
export function simpleStageOf(o: Row): SimpleStage {
  if (o.status === 'Cancelled') return 'Cancelled';
  if (o.reportDispatchedAt || (o.status === 'Completed' && o.reportDispatchedAt)) return 'Dispatched';
  if (o.finalizedAt || (o.status === 'Completed')) return 'Report Ready';
  if (o.category === 'Laboratory' && ['Sample collected', 'In process'].includes(String(o.status))) return 'Sample Collected';
  if (o.acknowledgedAt) return 'Scheduled';
  return 'Pending';
}

// ---------------------------------------------------------------- report PDF
