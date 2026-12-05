// The connected doctor consultation: one Encounter ID ties together examination, diagnosis, prescription, PDF, pharmacy and the patient record.
// Frontend-only: every step is saved in the browser JSON. Nothing here approves or prescribes on the doctor's behalf.
import { create, update, remove, transaction, getDb, DbError, type Db, type Row } from './db';
import { bookAppointment, callPatient, checkIn, completeVisit, fullName } from './receptionActions';
import { todayStr } from './slots';

export const ENC_STATUS = ['WAITING', 'IN_CONSULTATION', 'EXAMINATION_COMPLETED', 'DIAGNOSIS_COMPLETED', 'PRESCRIPTION_DRAFT', 'PRESCRIPTION_APPROVED', 'PRESCRIPTION_GENERATED', 'SENT_TO_PHARMACY', 'PARTIALLY_DISPENSED', 'DISPENSED', 'CONSULTATION_COMPLETED'] as const;
export type EncStatus = (typeof ENC_STATUS)[number];
export const RX_STATUS = ['None', 'Draft', 'Approved', 'Generated', 'Cancelled'];
export const PHARMACY_STATUS = ['None', 'Pending', 'Partially dispensed', 'Dispensed', 'Cancelled'];
const rank = (s: string) => ENC_STATUS.indexOf(s as EncStatus);
const norm = (v: any) => String(v ?? '').trim().toLowerCase();
const blank = (v: any) => v === undefined || v === null || String(v).trim() === '';
const year = () => new Date().getFullYear();
const nowIso = () => new Date().toISOString();

export const ROUTES = ['Oral', 'Topical', 'Injection (IM)', 'Injection (IV)', 'Inhalation', 'Eye drops', 'Ear drops', 'Nasal', 'Sublingual', 'Rectal'];
export const FOOD = ['', 'Before food', 'After food', 'With food', 'Empty stomach'];
export const DX_TYPES = ['Primary', 'Secondary'];
export const DX_STATUS = ['Provisional', 'Confirmed'];

export interface RxLine { medicine: string; generic: string; strength: string; dosage: string; route: string; frequency: string; duration: string; quantity: string | number; food: string; notes: string; refills: string }
export const blankLine = (): RxLine => ({ medicine: '', generic: '', strength: '', dosage: '', route: 'Oral', frequency: '', duration: '', quantity: '', food: '', notes: '', refills: '0' });

/** Tablets per day for a frequency, or null when it cannot be worked out. */
const PER_DAY: Record<string, number> = { 'Once a day': 1, 'Twice a day': 2, 'Three times a day': 3, 'Four times a day': 4, 'At night': 1, 'Every 8 hours': 3 };
/** Quantity = dose x times a day x days, for countable units (tablet, capsule, sachet, puff). Null when it cannot be worked out safely. */
export function calcQuantity(line: Pick<RxLine, 'dosage' | 'frequency' | 'duration'>): number | null {
  const m = String(line.dosage || '').trim().match(/^(\d+(?:\.\d+)?|\d+\/\d+)\s*(tablets?|tabs?|capsules?|caps?|sachets?|puffs?)\b/i);
  const perDay = PER_DAY[line.frequency]; const days = Number(line.duration);
  if (!m || !perDay || !(days > 0)) return null;
  const dose = m[1].includes('/') ? Number(m[1].split('/')[0]) / Number(m[1].split('/')[1]) : Number(m[1]);
  return Math.ceil(dose * perDay * days);
}

const apptOf = (db: Db, id: string) => { const a = db.appointments.find((x) => x.id === id); if (!a) throw new DbError('This appointment no longer exists'); return a; };
export const encounterOf = (db: Db, id: string) => db.encounters.find((e) => e.id === id);
export const encounterForAppointment = (db: Db, appointmentId: string) => db.encounters.find((e) => e.appointmentId === appointmentId);
export const prescriptionOfEncounter = (db: Db, encId: string) => db.prescriptions.filter((r) => r.encounterId === encId && r.status !== 'Cancelled').sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))[0];
export const isActive = (e: Row) => e.status !== 'CONSULTATION_COMPLETED' && e.status !== 'CANCELLED';
export const latestVitals = (db: Db, patientId: string, appointmentId?: string) => {
  const mine = db.vitals.filter((v) => v.patientId === patientId);
  return (appointmentId && mine.filter((v) => v.appointmentId === appointmentId).sort((a, b) => String(b.recordedAt).localeCompare(String(a.recordedAt)))[0]) || mine.sort((a, b) => String(b.recordedAt).localeCompare(String(a.recordedAt)))[0];
};

function nextNo(prefix: string, rows: Row[], field: string, pad = 4): string {
  const y = year(); let max = 0;
  for (const r of rows) { const m = String(r[field] ?? '').match(new RegExp(`^${prefix}-${y}-(\\d+)$`)); if (m) max = Math.max(max, Number(m[1])); }
  return `${prefix}-${y}-${String(max + 1).padStart(pad, '0')}`;
}

// ---------------------------------------------------------------- step 1: start the consultation
/** Opens the consultation for a checked-in patient. Safe to call twice: the same encounter comes back. */
export function startConsultation(appointmentId: string): Row {
  const db = getDb(); const a = apptOf(db, appointmentId);
  const existing = encounterForAppointment(db, appointmentId);
  if (existing) return existing;
  if (a.status === 'Booked') throw new DbError('The patient has not been checked in at reception yet');
  if (a.status !== 'Checked-in' && a.status !== 'In consultation') throw new DbError(`This token is ${String(a.status).toLowerCase()}, so a consultation cannot be started`);
  let out: Row | undefined;
  transaction((tx) => {
    if (a.status === 'Checked-in') callPatient(a.id); // enforces one patient at a time per doctor
    out = tx.create('encounters', {
      encounterNo: nextNo('ENC', getDb().encounters, 'encounterNo'), patientId: a.patientId, doctorId: a.doctorId, appointmentId: a.id, departmentId: a.departmentId,
      status: 'IN_CONSULTATION', rxStatus: 'None', pharmacyStatus: 'None', startedAt: nowIso(), waitingSince: a.checkedInAt || '',
      chiefComplaint: a.reason || '', generalExam: '', systemicExam: '', physicalFindings: '', observations: '', clinicalNotes: '', examinationSavedAt: '',
      diagnoses: [], diagnosisSavedAt: '', completedAt: '', followUpDate: '', summaryNotes: '',
    });
  });
  return out!;
}

/** "Add" from a consultation list: starts or continues a consultation for any registered patient the doctor chooses.
 *  Uses today's appointment with this doctor when there is one (checking the patient in if needed); otherwise records an unscheduled (walk-in) visit. */
export function startManualConsultation(patientId: string, doctorId: string, reason = ''): { encounter: Row; how: string } {
  const db = getDb(); const t = todayStr();
  const p = db.patients.find((x) => x.id === patientId); if (!p) throw new DbError('Choose the patient');
  if (!doctorId) throw new DbError('Your login is not linked to a doctor in Staff master, so a consultation cannot be started');
  if (p.status === 'Inactive') throw new DbError('This patient is marked Inactive. Make the patient Active first.');
  const open = db.encounters.find((e) => e.patientId === patientId && e.doctorId === doctorId && isActive(e));
  if (open) return { encounter: open, how: 'This patient already has a consultation in progress. It was opened.' };
  const todays = db.appointments.filter((a) => a.patientId === patientId && a.doctorId === doctorId && a.date === t && !['Cancelled', 'No-show', 'Completed'].includes(a.status));
  const live = todays.find((a) => a.status === 'In consultation') || todays.find((a) => a.status === 'Checked-in') || todays[0];
  if (live) {
    const pre = encounterForAppointment(db, live.id);
    if (pre) return { encounter: pre, how: 'Consultation opened.' };
    let how = 'Consultation started from today\'s appointment.';
    if (live.status === 'Booked') { checkIn(live.id); how = 'The patient was booked for today. They were checked in and the consultation started.'; }
    return { encounter: startConsultation(live.id), how };
  }
  const a = bookAppointment({ patientId, doctorId, date: t, visitType: 'Walk-in', source: 'Walk-in', reason: reason.trim() });
  return { encounter: startConsultation(a.id), how: 'No appointment today, so an unscheduled (walk-in) visit was recorded and the consultation started.' };
}
// ---------------------------------------------------------------- vitals
export interface VitalsInput { bp: string; pulse: string; temperature: string; spo2: string; respiratoryRate: string; weight: string; height: string }
export const AVPU = ['Alert', 'Reacts to voice', 'Reacts to pain', 'Unresponsive'];
export const MOBILITY = ['Walking', 'With help', 'Stretcher/Immobile'];
/** Adult triage early warning score (TEWS) from the vital signs. Temperature is in °F. Null when nothing that counts has been entered. */
export function triageScore(v: Record<string, any>): { score: number; color: string } | null {
  const num = (x: any) => (blank(x) ? null : Number(x)); let score = 0; let any = false;
  const add = (n: number | null, fn: (n: number) => number) => { if (n === null || Number.isNaN(n)) return; any = true; score += fn(n); };
  const [sysS] = String(v.bp || '').split('/');
  add(num(v.respiratoryRate), (n) => (n < 9 ? 2 : n <= 14 ? 0 : n <= 20 ? 1 : n <= 29 ? 2 : 3));
  add(num(v.pulse), (n) => (n < 41 ? 2 : n <= 50 ? 1 : n <= 100 ? 0 : n <= 110 ? 1 : n <= 129 ? 2 : 3));
  add(num(sysS), (n) => (n < 71 ? 3 : n <= 80 ? 2 : n <= 100 ? 1 : n <= 199 ? 0 : 2));
  add(num(v.temperature), (n) => { const c = (n - 32) * 5 / 9; return c < 35 ? 2 : c <= 38.4 ? 0 : 2; });
  if (!blank(v.avpu)) { any = true; score += Math.max(0, AVPU.indexOf(v.avpu)); }
  if (!blank(v.trauma)) { any = true; score += v.trauma === 'Yes' ? 1 : 0; }
  if (!blank(v.mobility)) { any = true; score += Math.max(0, MOBILITY.indexOf(v.mobility)); }
  if (!any) return null;
  return { score, color: score >= 7 ? 'RED' : score >= 5 ? 'ORANGE' : score >= 3 ? 'YELLOW' : 'GREEN' };
}
function checkVitals(v: VitalsInput) {
  if (!blank(v.bp)) { const m = String(v.bp).trim().match(/^(\d{2,3})\/(\d{2,3})$/); if (!m) throw new DbError('Blood pressure should look like 120/80'); const sys = Number(m[1]), dia = Number(m[2]); if (sys < 50 || sys > 260 || dia < 30 || dia > 160 || dia >= sys) throw new DbError('Blood pressure looks wrong. Systolic should be 50 to 260, diastolic 30 to 160 and lower than systolic.'); }
  const num = (label: string, x: any, lo: number, hi: number) => { if (blank(x)) return; const n = Number(x); if (!(n >= lo && n <= hi)) throw new DbError(`${label} should be between ${lo} and ${hi}`); };
  num('Pulse', v.pulse, 20, 250); num('Temperature (°F)', v.temperature, 85, 110); num('SpO2', v.spo2, 50, 100); num('Respiratory rate', v.respiratoryRate, 4, 80); num('Weight (kg)', v.weight, 1, 400); num('Height (cm)', v.height, 30, 250);
}
export function saveVitals(encId: string, v: VitalsInput, recordedBy: string): Row {
  const db = getDb(); const e = needEnc(db, encId);
  checkVitals(v);
  const old = db.vitals.find((x) => x.appointmentId === e.appointmentId);
  const t = triageScore(v as any);
  const data = { patientId: e.patientId, appointmentId: e.appointmentId, ...v, score: t ? t.score : '', triage: t ? t.color : '', recordedBy, recordedAt: nowIso() };
  return old ? update('vitals', old.id, data) : create('vitals', data);
}
/** The nurse records the vital signs before the doctor starts the consultation: saved against the visit (appointment). */
export function saveNurseVitals(appointmentId: string, v: VitalsInput, recordedBy: string): Row {
  const db = getDb(); const a = apptOf(db, appointmentId);
  if (!['Checked-in', 'In consultation', 'Completed'].includes(a.status)) throw new DbError('The patient has not been checked in at reception yet');
  checkVitals(v);
  if (Object.entries(v).every(([k, x]) => ['comments', 'bmi'].includes(k) || blank(x))) throw new DbError('Enter at least one vital sign');
  const old = db.vitals.find((x) => x.appointmentId === a.id);
  const t = triageScore(v as any);
  const data = { patientId: a.patientId, appointmentId: a.id, ...v, score: t ? t.score : '', triage: t ? t.color : '', recordedBy, recordedAt: nowIso() };
  return old ? update('vitals', old.id, data) : create('vitals', data);
}
/** The nurse takes the patient on the Visit Dashboard. */
export function acknowledgeVisit(appointmentId: string, by: string): Row {
  const a = apptOf(getDb(), appointmentId); if (a.nurseAckAt) return a;
  if (!['Checked-in', 'In consultation'].includes(a.status)) throw new DbError(`This visit is ${String(a.status).toLowerCase()}, so it cannot be acknowledged`);
  return update('appointments', a.id, { nurseAckAt: nowIso(), nurseAckBy: by });
}
function needEnc(db: Db, id: string): Row {
  const e = encounterOf(db, id); if (!e) throw new DbError('This consultation no longer exists');
  if (!isActive(e)) throw new DbError('This consultation is already completed');
  return e;
}
const advance = (e: Row, to: EncStatus): string => (rank(e.status) < rank(to) ? to : e.status);

// ---------------------------------------------------------------- step 2: examination
export interface ExamInput { chiefComplaint: string; generalExam: string; systemicExam: string; physicalFindings: string; observations: string; clinicalNotes: string }
export function saveExamination(encId: string, x: ExamInput): Row {
  const db = getDb(); const e = needEnc(db, encId);
  if (blank(x.chiefComplaint)) throw new DbError('Enter the chief complaint');
  if (blank(x.generalExam) && blank(x.systemicExam) && blank(x.physicalFindings)) throw new DbError('Record at least one examination finding (general, systemic or physical)');
  return update('encounters', e.id, { ...x, examinationSavedAt: nowIso(), status: advance(e, 'EXAMINATION_COMPLETED') });
}

// ---------------------------------------------------------------- step 3: diagnosis
export const ICD10: [string, string][] = [['J06.9', 'Acute Upper Respiratory Infection'], ['J02.9', 'Acute Pharyngitis'], ['J03.9', 'Acute Tonsillitis'], ['J20.9', 'Acute Bronchitis'], ['J18.9', 'Pneumonia'], ['J45.9', 'Asthma'], ['A09', 'Gastroenteritis / Diarrhoea'], ['K29.7', 'Gastritis'], ['K30', 'Dyspepsia'], ['R50.9', 'Fever'], ['R51', 'Headache'], ['M54.5', 'Low Back Pain'], ['I10', 'Essential Hypertension'], ['E11.9', 'Type 2 Diabetes Mellitus'], ['E78.5', 'Hyperlipidaemia'], ['N39.0', 'Urinary Tract Infection'], ['L30.9', 'Dermatitis'], ['B34.9', 'Viral Infection'], ['A90', 'Dengue Fever'], ['B50.9', 'Malaria'], ['D64.9', 'Anaemia'], ['G43.9', 'Migraine'], ['H10.9', 'Conjunctivitis'], ['M25.5', 'Joint Pain'], ['R10.4', 'Abdominal Pain']];
export interface Dx { type: string; name: string; icd10: string; status: string; notes: string }
export const blankDx = (type = 'Primary'): Dx => ({ type, name: '', icd10: '', status: 'Provisional', notes: '' });
export function saveDiagnosis(encId: string, list: Dx[]): Row {
  const db = getDb(); const e = needEnc(db, encId);
  if (!e.examinationSavedAt) throw new DbError('Save the examination first');
  const rows = list.filter((d) => !blank(d.name) || !blank(d.icd10)).map((d) => ({ ...d, icd10: String(d.icd10 || '').trim().toUpperCase() }));
  if (!rows.length) throw new DbError('Add at least one diagnosis');
  rows.forEach((d, i) => { if (blank(d.name)) throw new DbError(`Diagnosis ${i + 1}: enter the diagnosis`); }); // the ICD-10 code is free text: a code from the list, or any code the doctor types
  if (rows.filter((d) => d.type === 'Primary').length !== 1) throw new DbError('Choose exactly one Primary diagnosis');
  const text = diagnosisText(rows);
  let out: Row | undefined;
  transaction((tx) => {
    out = tx.update('encounters', e.id, { diagnoses: rows.map((d) => ({ ...d, name: d.name.trim(), icd10: d.icd10.trim().toUpperCase() })), diagnosisSavedAt: nowIso(), status: advance(e, 'DIAGNOSIS_COMPLETED') });
    const rx = prescriptionOfEncounter(getDb(), e.id); if (rx && rx.status === 'Draft') tx.update('prescriptions', rx.id, { diagnosis: text }); // draft follows the diagnosis
  });
  return out!;
}
export const diagnosisText = (list: Dx[]) => [...list].sort((a, b) => (a.type === 'Primary' ? -1 : 1) - (b.type === 'Primary' ? -1 : 1)).map((d) => `${d.name}${d.icd10 ? ` (${d.icd10})` : ''}`).join('; ');

// ---------------------------------------------------------------- step 4: prescription draft
/** The draft the doctor reviews: filled from the consultation (patient, doctor, encounter, diagnosis, advice), never approved automatically. */
export function ensureDraft(encId: string): Row {
  const db = getDb(); const e = needEnc(db, encId);
  const have = prescriptionOfEncounter(db, e.id); if (have) return have;
  if (!e.diagnosisSavedAt) throw new DbError('Save the diagnosis first');
  let out: Row | undefined;
  transaction((tx) => {
    out = tx.create('prescriptions', { patientId: e.patientId, doctorId: e.doctorId, encounterId: e.id, appointmentId: e.appointmentId, status: 'Draft', diagnosis: diagnosisText(e.diagnoses || []), items: [blankLine()], advice: '', investigationAdvice: '', followUpDate: '', rxNo: '' });
    tx.update('encounters', e.id, { status: advance(e, 'PRESCRIPTION_DRAFT'), rxStatus: 'Draft' });
  });
  return out!;
}

/** Another prescription in the same consultation (for example a second set of medicines). Reuses an open draft instead of piling up blank ones. */
export function newDraft(encId: string, copyFromId?: string): Row {
  const db = getDb(); const e = needEnc(db, encId);
  if (!e.diagnosisSavedAt) throw new DbError('Save the diagnosis first. The prescription is prepared from it.');
  const open = db.prescriptions.find((r) => r.encounterId === e.id && r.status === 'Draft'); if (open) return open;
  const from = copyFromId ? db.prescriptions.find((r) => r.id === copyFromId) : undefined; // the new draft starts with the medicines of that prescription
  const copied: RxLine[] = from ? ((from.items || []) as RxLine[]).map((l) => ({ ...l })) : [];
  let out: Row | undefined;
  transaction((tx) => {
    out = tx.create('prescriptions', { patientId: e.patientId, doctorId: e.doctorId, encounterId: e.id, appointmentId: e.appointmentId, status: 'Draft', diagnosis: diagnosisText(e.diagnoses || []), items: copied.length ? copied : [blankLine()], advice: from?.advice || '', investigationAdvice: from?.investigationAdvice || '', followUpDate: from?.followUpDate || '', rxNo: '' });
    tx.update('encounters', e.id, { rxStatus: 'Draft', status: advance(e, 'PRESCRIPTION_DRAFT') });
  });
  return out!;
}
/** Edit an approved prescription: it is cancelled (unless medicines were already dispensed) and a new draft with the same medicines is opened for changes. */
export function reviseApproved(rxId: string): Row {
  const rx = getDb().prescriptions.find((r) => r.id === rxId); if (!rx) throw new DbError('This prescription no longer exists');
  cancelPrescription(rx.id, 'Edited by the doctor: replaced by a new prescription');
  return newDraft(rx.encounterId, rx.id);
}
/** Discard a draft that has not been approved. */
export function discardDraft(rxId: string): void {
  const rx = getDb().prescriptions.find((r) => r.id === rxId); if (!rx) throw new DbError('This prescription no longer exists');
  if (rx.status !== 'Draft') throw new DbError('Only a draft can be discarded');
  remove('prescriptions', rxId);
  const db = getDb(); const e = encounterOf(db, rx.encounterId); const left = prescriptionOfEncounter(db, rx.encounterId);
  if (e) update('encounters', e.id, { rxStatus: left ? left.status : 'None' });
}export interface DraftInput { items: RxLine[]; advice: string; investigationAdvice: string; followUpDate: string }
export function saveDraft(rxId: string, x: DraftInput): Row {
  const db = getDb(); const rx = db.prescriptions.find((r) => r.id === rxId); if (!rx) throw new DbError('This prescription no longer exists');
  if (rx.status !== 'Draft') throw new DbError('Only a draft can be edited. This prescription is already ' + String(rx.status).toLowerCase() + '.');
  if (x.followUpDate && x.followUpDate <= todayStr()) throw new DbError('The follow-up date must be after today');
  const items = x.items.map((i) => ({ ...i, quantity: blank(i.quantity) ? (calcQuantity(i) ?? '') : i.quantity }));
  return update('prescriptions', rxId, { items, advice: x.advice, investigationAdvice: x.investigationAdvice, followUpDate: x.followUpDate });
}

function validateForApproval(rx: Row, db: Db) {
  const e = encounterOf(db, rx.encounterId);
  if (!e || !e.diagnosisSavedAt) throw new DbError('Save the diagnosis before approving the prescription');
  const items: RxLine[] = rx.items || [];
  if (!items.length) throw new DbError('Add at least one medicine');
  const seen = new Set<string>();
  items.forEach((m, i) => {
    const n = `Medicine ${i + 1}`;
    if (blank(m.medicine)) throw new DbError(`${n}: enter the medicine name`); if (blank(m.dosage)) throw new DbError(`${n}: enter the dosage`); if (blank(m.route)) throw new DbError(`${n}: choose the route`);
    if (blank(m.frequency)) throw new DbError(`${n}: choose how often`); if (!(Number(m.duration) > 0)) throw new DbError(`${n}: enter the number of days`);
    if (!(Number(m.quantity) > 0)) throw new DbError(`${n}: enter the quantity to dispense`);
    const k = norm(m.medicine); if (seen.has(k)) throw new DbError(`${n}: ${m.medicine} is listed twice`); seen.add(k);
  });
}

/** Doctor approval. Needs the doctor's explicit confirmation; a second click cannot approve twice. */
export function approvePrescription(rxId: string, confirmed: boolean): Row {
  const db = getDb(); const rx = db.prescriptions.find((r) => r.id === rxId); if (!rx) throw new DbError('This prescription no longer exists');
  if (rx.status !== 'Draft') throw new DbError(rx.status === 'Cancelled' ? 'This prescription was cancelled' : `This prescription is already approved (${rx.rxNo})`);
  if (!confirmed) throw new DbError('Confirm that you have reviewed the medicines before approving');
  validateForApproval(rx, db);
  const e = encounterOf(db, rx.encounterId)!; const doc = db.staff.find((s) => s.id === rx.doctorId);
  let out: Row | undefined;
  transaction((tx) => {
    const code = Array.from({ length: 10 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');
    out = tx.update('prescriptions', rx.id, { status: 'Approved', rxNo: nextNo('RX', getDb().prescriptions, 'rxNo'), approvedAt: nowIso(), issuedAt: nowIso(), signedBy: doc?.name || '', registrationNo: doc?.registrationNo || '', verificationCode: code });
    tx.update('encounters', e.id, { status: advance(e, 'PRESCRIPTION_APPROVED'), rxStatus: 'Approved' });
  });
  return out!;
}

/** After the PDF is built: store it on the prescription, attach it to the patient record and send it to the pharmacy. Runs once. */
export function dispatchApproved(rxId: string, pdf: { dataUrl: string; fileName: string; size: number }): Row {
  const db = getDb(); const rx = db.prescriptions.find((r) => r.id === rxId); if (!rx) throw new DbError('This prescription no longer exists');
  if (rx.status !== 'Approved') throw new DbError(rx.status === 'Draft' ? 'Approve the prescription first' : rx.status === 'Cancelled' ? 'This prescription was cancelled' : 'The PDF was already generated and sent');
  const e = encounterOf(db, rx.encounterId)!;
  let out: Row | undefined;
  transaction((tx) => {
    out = tx.update('prescriptions', rx.id, { status: 'Generated', pdfData: pdf.dataUrl, pdfFileName: pdf.fileName, pdfSize: pdf.size, pdfGeneratedAt: nowIso() });
    tx.update('encounters', e.id, { status: advance(e, 'PRESCRIPTION_GENERATED'), rxStatus: 'Generated' });
    tx.create('patientDocuments', { patientId: rx.patientId, docType: 'Previous Prescriptions', title: `Prescription ${rx.rxNo}`, fileName: pdf.fileName, fileSize: pdf.size, fileData: pdf.dataUrl, fileType: 'application/pdf', verified: 'Yes', notes: `Encounter ${e.encounterNo}`, prescriptionId: rx.id });
    tx.create('pharmacyOrders', {
      prescriptionId: rx.id, rxNo: rx.rxNo, encounterId: e.id, patientId: rx.patientId, doctorId: rx.doctorId, status: 'Pending', closed: false, sentAt: nowIso(), billNo: '', billAmount: 0, dispensedAt: '',
      lines: (rx.items as RxLine[]).map((m) => ({ medicine: m.medicine, generic: m.generic, strength: m.strength, dosage: m.dosage, frequency: m.frequency, duration: m.duration, route: m.route, food: m.food, notes: m.notes, prescribedQty: Number(m.quantity), dispensedQty: 0, unitPrice: 0, amount: 0, status: 'Pending', note: '' })),
    });
    tx.update('encounters', e.id, { status: advance(e, 'SENT_TO_PHARMACY'), pharmacyStatus: 'Pending' });
  });
  return out!;
}

export function cancelPrescription(rxId: string, reason: string): Row {
  const db = getDb(); const rx = db.prescriptions.find((r) => r.id === rxId); if (!rx) throw new DbError('This prescription no longer exists');
  if (rx.status === 'Cancelled') throw new DbError('This prescription is already cancelled');
  if (blank(reason)) throw new DbError('Enter the reason for cancelling');
  const order = db.pharmacyOrders.find((o) => o.prescriptionId === rx.id);
  if (order && order.lines.some((l: any) => l.dispensedQty > 0)) throw new DbError('Medicines have already been dispensed for this prescription, so it cannot be cancelled');
  let out: Row | undefined;
  transaction((tx) => {
    out = tx.update('prescriptions', rx.id, { status: 'Cancelled', cancelReason: reason.trim(), cancelledAt: nowIso() });
    if (order) tx.update('pharmacyOrders', order.id, { status: 'Cancelled', closed: true });
    const e = encounterOf(getDb(), rx.encounterId); if (e) tx.update('encounters', e.id, { rxStatus: 'Cancelled', pharmacyStatus: order ? 'Cancelled' : 'None', status: rank(e.status) >= rank('PRESCRIPTION_DRAFT') && e.status !== 'CONSULTATION_COMPLETED' ? 'DIAGNOSIS_COMPLETED' : e.status });
  });
  return out!;
}

// ---------------------------------------------------------------- step 5: finish (always a doctor decision)
export function completeConsultation(encId: string, input: { summaryNotes: string; followUpDate: string }): Row {
  const db = getDb(); const e = needEnc(db, encId);
  if (!e.diagnosisSavedAt) throw new DbError('Save the diagnosis before completing the consultation');
  const rx = prescriptionOfEncounter(db, e.id);
  if (rx && rx.status === 'Draft') throw new DbError('There is an unapproved prescription draft. Approve it or remove the medicines first.');
  const fu = input.followUpDate || rx?.followUpDate || '';
  if (fu && fu <= todayStr()) throw new DbError('The follow-up date must be after today');
  let out: Row | undefined;
  transaction((tx) => {
    const a = db.appointments.find((x) => x.id === e.appointmentId);
    if (a && a.status === 'In consultation') completeVisit(a.id, fu, input.summaryNotes || e.clinicalNotes || '');
    out = tx.update('encounters', e.id, { status: 'CONSULTATION_COMPLETED', completedAt: nowIso(), followUpDate: fu, summaryNotes: input.summaryNotes });
  });
  return out!;
}

// ---------------------------------------------------------------- step 6: pharmacy
const stockFor = (db: Db, line: { medicine: string; generic?: string; strength?: string }) => {
  const m = norm(line.medicine);
  return db.medicineStock.find((s) => norm(s.name) === m) || db.medicineStock.find((s) => norm(s.name).startsWith(m) || m.startsWith(norm(s.name)))
    || (line.generic ? db.medicineStock.find((s) => norm(s.generic) === norm(line.generic) && (!line.strength || norm(s.strength) === norm(line.strength))) : undefined);
};
export { stockFor };

export interface DispenseLine { index: number; qty: number }
/** Dispenses what the pharmacist enters, line by line. Checks stock, updates the stock ledger and the bill, and supports partial dispensing. */
export function dispense(orderId: string, lines: DispenseLine[], by: string): Row {
  const db = getDb(); const o = db.pharmacyOrders.find((x) => x.id === orderId); if (!o) throw new DbError('This pharmacy order no longer exists');
  if (o.status === 'Cancelled') throw new DbError('This prescription was cancelled, so nothing can be dispensed');
  if (o.closed) throw new DbError('This order is already closed');
  const todo = lines.filter((l) => l.qty > 0);
  if (!todo.length) throw new DbError('Enter a quantity to dispense for at least one medicine');
  let out: Row | undefined;
  transaction((tx) => {
    const order = getDb().pharmacyOrders.find((x) => x.id === orderId)!; const ls = order.lines.map((l: any) => ({ ...l })); let amount = Number(order.billAmount) || 0;
    for (const d of todo) {
      const l = ls[d.index]; if (!l) throw new DbError('That medicine is not on this prescription');
      if (!Number.isInteger(d.qty) || d.qty < 1) throw new DbError(`${l.medicine}: quantity must be a whole number`);
      const left = l.prescribedQty - l.dispensedQty; if (d.qty > left) throw new DbError(`${l.medicine}: only ${left} still to dispense`);
      const s = stockFor(getDb(), l); if (!s) throw new DbError(`${l.medicine} is not in the pharmacy stock list. Mark it unavailable.`);
      if (Number(s.stock) < d.qty) throw new DbError(`${l.medicine}: only ${s.stock} in stock`);
      tx.update('medicineStock', s.id, { stock: Number(s.stock) - d.qty });
      tx.create('stockLedger', { medicineId: s.id, medicineName: s.name, type: 'OUT', quantity: d.qty, balance: Number(s.stock) - d.qty, reference: order.rxNo, orderId, patientId: order.patientId, by, at: nowIso() });
      l.dispensedQty += d.qty; l.unitPrice = Number(s.unitPrice) || 0; l.amount = Math.round(l.dispensedQty * l.unitPrice * 100) / 100; l.status = l.dispensedQty >= l.prescribedQty ? 'Dispensed' : 'Partial'; l.note = '';
      amount += Math.round(d.qty * l.unitPrice * 100) / 100;
    }
    const open = ls.some((l: any) => l.status === 'Pending' || l.status === 'Partial');
    const any = ls.some((l: any) => l.dispensedQty > 0); const unavailable = ls.some((l: any) => l.status === 'Unavailable');
    const status = !open && !unavailable ? 'Dispensed' : 'Partially dispensed';
    out = tx.update('pharmacyOrders', orderId, { lines: ls, billAmount: Math.round(amount * 100) / 100, billNo: order.billNo || nextNo('PB', getDb().pharmacyOrders, 'billNo'), status, closed: !open, dispensedAt: nowIso(), dispensedBy: by });
    const e = encounterOf(getDb(), order.encounterId);
    if (e) tx.update('encounters', e.id, { pharmacyStatus: status, ...(e.status === 'CONSULTATION_COMPLETED' ? {} : { status: advance(e, status === 'Dispensed' ? 'DISPENSED' : 'PARTIALLY_DISPENSED') }) });
    void any;
  });
  return out!;
}

export function markUnavailable(orderId: string, index: number, note: string): Row {
  const db = getDb(); const o = db.pharmacyOrders.find((x) => x.id === orderId); if (!o) throw new DbError('This pharmacy order no longer exists');
  if (o.closed || o.status === 'Cancelled') throw new DbError('This order is already closed');
  const l = o.lines[index]; if (!l) throw new DbError('That medicine is not on this prescription');
  if (l.status === 'Dispensed') throw new DbError(`${l.medicine} is already fully dispensed`);
  let out: Row | undefined;
  transaction((tx) => {
    const ls = o.lines.map((x: any, i: number) => (i === index ? { ...x, status: 'Unavailable', note: note.trim() || 'Out of stock' } : { ...x }));
    const open = ls.some((x: any) => x.status === 'Pending' || x.status === 'Partial');
    const any = ls.some((x: any) => x.dispensedQty > 0);
    const status = !open && !any ? 'Cancelled' : any ? 'Partially dispensed' : 'Pending'; // nothing could be supplied: the order cannot be fulfilled
    out = tx.update('pharmacyOrders', o.id, { lines: ls, status, closed: !open });
    const e = encounterOf(getDb(), o.encounterId); if (e) tx.update('encounters', e.id, { pharmacyStatus: status, ...(any && e.status !== 'CONSULTATION_COMPLETED' ? { status: advance(e, 'PARTIALLY_DISPENSED') } : {}) });
  });
  return out!;
}

export function restockMedicine(medicineId: string, qty: number, by: string, extra: { batchNo?: string; expiryDate?: string } = {}): Row {
  const db = getDb(); const s = db.medicineStock.find((x) => x.id === medicineId); if (!s) throw new DbError('This medicine no longer exists');
  if (!Number.isInteger(qty) || qty < 1) throw new DbError('Enter a whole number to add to the stock');
  let out: Row | undefined;
  transaction((tx) => { out = tx.update('medicineStock', s.id, { stock: Number(s.stock) + qty, ...(extra.batchNo ? { batchNo: extra.batchNo } : {}), ...(extra.expiryDate ? { expiryDate: extra.expiryDate } : {}) }); tx.create('stockLedger', { medicineId: s.id, medicineName: s.name, type: 'IN', quantity: qty, balance: Number(s.stock) + qty, reference: extra.batchNo ? `Stock received, batch ${extra.batchNo}` : 'Stock received', by, at: nowIso() }); });
  return out!;
}

export const patientLabel = (db: Db, patientId: string) => { const p = db.patients.find((x) => x.id === patientId); return p ? `${fullName(p)} (${p.uhid})` : ''; };


// ---------------------------------------------------------------- eClinic "Patient Visits" sections (kept on the encounter / patient record)
export const NURSE_FORMS = ['ER Nurse Note', 'History and Examination', 'Medical History', 'Social history', 'Triage/Emergency Unit Admission Form 1', 'Triage/Emergency Unit Admission Form 2'];
export const ATTENDANCE = ['Emergency/Acute', 'Chronic', 'Follow-up', 'Routine'];
export interface Allergy { id: string; name: string; reaction: string; severity: string; since: string; type?: string }
export interface Certificate { id: string; type: string; fromDate: string; toDate: string; remarks: string; issuedAt: string; issuedBy: string; body?: string; authorizedId?: string; finalized?: boolean }
export const ADVICE_FLAGS = ['Refer to Emergency', 'Refer to Admission', 'Visit Complete', 'Refer to Mental Health', 'Refer to Antenatal Care', 'Surgery Request', 'Refer to Outside Hospital'];
const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export function saveNurseAssessment(encId: string, form: string, text: string): Row {
  const e = needEnc(getDb(), encId); if (blank(form)) throw new DbError('Choose the nurse form'); if (blank(text)) throw new DbError('Write the nurse assessment');
  const rest = (e.nurseAssessments || []).filter((n: any) => n.form !== form);
  return update('encounters', e.id, { nurseAssessments: [...rest, { form, text: text.trim(), savedAt: nowIso() }] });
}
export function saveComplaint(encId: string, text: string): Row {
  const e = needEnc(getDb(), encId); // an empty text clears the complaint
  return update('encounters', e.id, { chiefComplaint: text.trim() });
}
export function saveAdvice(encId: string, x: { advice: string; investigationAdvice: string; followUpDate: string; flags?: string[] }): Row {
  const db = getDb(); const e = needEnc(db, encId);
  if (x.followUpDate && x.followUpDate <= todayStr()) throw new DbError('The follow-up date must be after today');
  return transaction((tx) => {
    const out = tx.update('encounters', e.id, { adviceText: x.advice.trim(), investigationAdviceText: x.investigationAdvice.trim(), followUpDate: x.followUpDate, adviceFlags: x.flags || e.adviceFlags || [] });
    const rx = prescriptionOfEncounter(getDb(), e.id); if (rx && rx.status === 'Draft') tx.update('prescriptions', rx.id, { advice: x.advice.trim(), investigationAdvice: x.investigationAdvice.trim(), followUpDate: x.followUpDate }); // the draft follows the advice
    return out;
  }) as any;
}
export function addAllergy(patientId: string, a: { name: string; reaction: string; severity: string; since: string; type?: string }): Row {
  const p = getDb().patients.find((x) => x.id === patientId); if (!p) throw new DbError('Patient not found');
  if (blank(a.name)) throw new DbError('Enter the allergen, for example Penicillin');
  if ((p.allergies || []).some((x: Allergy) => norm(x.name) === norm(a.name))) throw new DbError('This allergy is already recorded');
  return update('patients', p.id, { allergies: [...(p.allergies || []), { id: uid(), type: a.type || '', name: a.name.trim(), reaction: a.reaction.trim(), severity: a.severity, since: a.since }] });
}
export function removeAllergy(patientId: string, id: string): Row {
  const p = getDb().patients.find((x) => x.id === patientId); if (!p) throw new DbError('Patient not found');
  return update('patients', p.id, { allergies: (p.allergies || []).filter((x: Allergy) => x.id !== id) });
}
export const medKey = (rxId: string, i: number) => `${rxId}:${i}`;
export interface OwnMed { id: string; medicine: string; dosage: string; frequency: string; food: string; route: string; start: string; end: string }
/** A medicine the patient already takes (not from a prescription of this hospital). */
export function addOwnMed(patientId: string, m: Omit<OwnMed, 'id'>): Row {
  const p = getDb().patients.find((x) => x.id === patientId); if (!p) throw new DbError('Patient not found');
  if (blank(m.medicine)) throw new DbError('Enter the medicine name');
  if (m.start && m.end && m.end < m.start) throw new DbError('The end date cannot be before the start date');
  return update('patients', p.id, { ownMeds: [...(p.ownMeds || []), { ...m, medicine: m.medicine.trim(), id: uid() }] });
}
export function removeOwnMed(patientId: string, id: string): Row {
  const p = getDb().patients.find((x) => x.id === patientId); if (!p) throw new DbError('Patient not found');
  return update('patients', p.id, { ownMeds: (p.ownMeds || []).filter((x: OwnMed) => x.id !== id) });
}
export function stopMedication(patientId: string, key: string): Row {
  const p = getDb().patients.find((x) => x.id === patientId); if (!p) throw new DbError('Patient not found');
  return update('patients', p.id, { stoppedMeds: { ...(p.stoppedMeds || {}), [key]: todayStr() } });
}
export interface CertInput { id?: string; type: string; fromDate: string; toDate: string; remarks: string; body: string; authorizedId: string; finalized: boolean }
/** Creates a certificate, or updates one that is not finalized yet. */
export function saveCertificate(encId: string, c: CertInput, by: string): Row {
  const e = encounterOf(getDb(), encId); if (!e) throw new DbError('This consultation no longer exists');
  if (blank(c.type)) throw new DbError('Choose the template');
  if (blank(c.authorizedId)) throw new DbError('Choose the authorized doctor');
  if (blank(c.fromDate) || blank(c.toDate)) throw new DbError('Enter the from and to dates');
  if (c.toDate < c.fromDate) throw new DbError('The to date cannot be before the from date');
  if (blank(c.body)) throw new DbError('The certificate text is empty');
  const list: Certificate[] = e.certificates || []; const old = c.id ? list.find((x) => x.id === c.id) : undefined;
  if (old?.finalized) throw new DbError('This certificate is finalized and cannot be changed');
  const rec: Certificate = { id: old?.id || uid(), type: c.type, fromDate: c.fromDate, toDate: c.toDate, remarks: c.remarks.trim(), body: c.body.trim(), authorizedId: c.authorizedId, finalized: c.finalized, issuedAt: old?.issuedAt || nowIso(), issuedBy: by };
  return update('encounters', e.id, { certificates: old ? list.map((x) => (x.id === old.id ? rec : x)) : [...list, rec] });
}export function removeCertificate(encId: string, id: string): Row {
  const e = needEnc(getDb(), encId); return update('encounters', e.id, { certificates: (e.certificates || []).filter((c: Certificate) => c.id !== id) });
}

// ---------------------------------------------------------------- Medical Records (kept on the patient record, shared by every visit)
export interface Immunization { id: string; vaccine: string; date: string; dose: string; notes: string }
export interface HealthIssue { id: string; issue: string; since: string; status: string; notes: string }
const patientOrThrow = (id: string) => { const p = getDb().patients.find((x) => x.id === id); if (!p) throw new DbError('Patient not found'); return p; };
export function addImmunization(patientId: string, v: { vaccine: string; date: string; dose: string; notes: string }): Row {
  const p = patientOrThrow(patientId); if (blank(v.vaccine)) throw new DbError('Enter the vaccine'); if (blank(v.date)) throw new DbError('Enter the date given'); if (v.date > todayStr()) throw new DbError('The date given cannot be in the future');
  return update('patients', p.id, { immunizations: [...(p.immunizations || []), { id: uid(), ...v, vaccine: v.vaccine.trim() }] });
}
export function removeImmunization(patientId: string, id: string): Row { const p = patientOrThrow(patientId); return update('patients', p.id, { immunizations: (p.immunizations || []).filter((x: Immunization) => x.id !== id) }); }
export function addHealthIssue(patientId: string, v: { issue: string; since: string; status: string; notes: string }): Row {
  const p = patientOrThrow(patientId); if (blank(v.issue)) throw new DbError('Enter the health issue');
  if ((p.healthIssues || []).some((x: HealthIssue) => norm(x.issue) === norm(v.issue) && x.status === 'Active')) throw new DbError('This health issue is already recorded as active');
  return update('patients', p.id, { healthIssues: [...(p.healthIssues || []), { id: uid(), ...v, issue: v.issue.trim() }] });
}
export function setHealthIssueStatus(patientId: string, id: string, status: string): Row { const p = patientOrThrow(patientId); return update('patients', p.id, { healthIssues: (p.healthIssues || []).map((x: HealthIssue) => (x.id === id ? { ...x, status } : x)) }); }
export function removeHealthIssue(patientId: string, id: string): Row { const p = patientOrThrow(patientId); return update('patients', p.id, { healthIssues: (p.healthIssues || []).filter((x: HealthIssue) => x.id !== id) }); }
export function saveMedicalHistory(patientId: string, v: { past: string; surgical: string; family: string }): Row { const p = patientOrThrow(patientId); return update('patients', p.id, { medicalHistory: { past: v.past.trim(), surgical: v.surgical.trim(), family: v.family.trim(), savedAt: nowIso() } }); }
export function saveSocialHistory(patientId: string, v: { smoking: string; alcohol: string; tobacco: string; exercise: string; notes: string }): Row { const p = patientOrThrow(patientId); return update('patients', p.id, { socialHistory: { ...v, notes: v.notes.trim(), savedAt: nowIso() } }); }

/** A nurse login (local staff login or a server account in the nursing department). */
export const isNurseUser = (u?: { role?: string; department?: string } | null) => /nurs/i.test(`${u?.role || ''} ${u?.department || ''}`);
