// Read-only links between an appointment and the consultation records built from it (examination, diagnosis, prescription, pharmacy,
// lab and radiology orders). The consultation workflow itself is not changed: this file only reads its records, and two small actions
// (close a missed visit, file the visit report) use the existing appointment and document collections.
import { getDb, create, update, DbError, type Db, type Row } from './db';
import { markNoShow } from './receptionActions';
import { todayStr } from './slots';
import { encounterForAppointment, isActive, prescriptionOfEncounter } from './consultation';

/** The consultation workspace step an unfinished encounter continues at (same mapping as the Patient Visits list). */
const NEXT: Record<string, string> = { IN_CONSULTATION: 'exam', EXAMINATION_COMPLETED: 'diagnosis', DIAGNOSIS_COMPLETED: 'prescription', PRESCRIPTION_DRAFT: 'prescription', PRESCRIPTION_APPROVED: 'pharmacy', PRESCRIPTION_GENERATED: 'pharmacy', SENT_TO_PHARMACY: 'pharmacy', PARTIALLY_DISPENSED: 'complete', DISPENSED: 'complete', CONSULTATION_COMPLETED: 'complete' };

export const STEP_NAMES = ['Examination', 'Diagnosis', 'Prescription', 'Pharmacy', 'Completed'] as const;

export interface TestCounts { total: number; ready: number; pending: number; names: string[] }
export interface VisitProgress {
  appt: Row; enc?: Row; rx?: Row; order?: Row;
  /** done flags in the order of STEP_NAMES */
  done: boolean[];
  /** the workspace step to continue at */
  next: string;
  tests: TestCounts;
  /** visit started or checked in but not completed on its day or earlier */
  incomplete: boolean;
  /** booked on an earlier day and the patient never arrived */
  missed: boolean;
  /** today's visit that is still open (not yet counted as carried over) */
  openToday: boolean;
  /** days since the appointment (0 = today) */
  ageDays: number;
}

const dayDiff = (a: string, b: string) => Math.round((Date.parse(`${a}T00:00:00`) - Date.parse(`${b}T00:00:00`)) / 86400000);

/** Lab and radiology tests ordered for this visit. Orders are linked by appointment (as the prescription PDF does) and by encounter when set. */
export function testsOfVisit(db: Db, appt: Row, enc?: Row): TestCounts {
  const list = db.diagnosticOrders.filter((o) => o.patientId === appt.patientId && (o.appointmentId === appt.id || (enc && o.encounterId === enc.id)) && !['Cancelled', 'Rejected'].includes(String(o.status)));
  const ready = list.filter((o) => o.status === 'Completed' || o.reportDispatchedAt || o.finalizedAt);
  return { total: list.length, ready: ready.length, pending: list.length - ready.length, names: list.map((o) => String(o.testName)) };
}

export function visitProgress(db: Db, appt: Row): VisitProgress {
  const enc = encounterForAppointment(db, appt.id);
  const rx = enc ? prescriptionOfEncounter(db, enc.id) : undefined;
  const order = rx ? db.pharmacyOrders.find((o) => o.prescriptionId === rx.id) : undefined;
  const t = todayStr();
  const finished = appt.status === 'Completed' || enc?.status === 'CONSULTATION_COMPLETED';
  const unfinished = !finished && (appt.status === 'In consultation' || appt.status === 'Checked-in' || (!!enc && isActive(enc)));
  const ageDays = Math.max(0, dayDiff(t, String(appt.date)));
  const done = [!!enc?.examinationSavedAt, !!enc?.diagnosisSavedAt, !!rx && rx.status !== 'Draft' && rx.status !== 'Cancelled', !!order && order.status === 'Dispensed', finished];
  return {
    appt, enc, rx, order, done, next: enc ? NEXT[String(enc.status)] || 'exam' : 'exam', tests: testsOfVisit(db, appt, enc),
    incomplete: unfinished && String(appt.date) < t && appt.status !== 'Cancelled' && appt.status !== 'No-show',
    missed: appt.status === 'Booked' && String(appt.date) < t,
    openToday: unfinished && String(appt.date) === t,
    ageDays,
  };
}

/** Visits of one doctor (or all when no doctor) that were started or checked in on an earlier day and never completed. Oldest first. */
export function incompleteVisits(db: Db, doctorId?: string): VisitProgress[] {
  return db.appointments.filter((a) => !doctorId || a.doctorId === doctorId).map((a) => visitProgress(db, a)).filter((v) => v.incomplete)
    .sort((a, b) => `${a.appt.date}${a.appt.time}`.localeCompare(`${b.appt.date}${b.appt.time}`));
}
/** Booked on an earlier day, patient never arrived: the doctor can close these as no-show. */
export function missedVisits(db: Db, doctorId?: string): VisitProgress[] {
  return db.appointments.filter((a) => (!doctorId || a.doctorId === doctorId) && a.status === 'Booked' && String(a.date) < todayStr()).map((a) => visitProgress(db, a))
    .sort((a, b) => `${b.appt.date}${b.appt.time}`.localeCompare(`${a.appt.date}${a.appt.time}`));
}
/** Prescriptions that are written or approved but have not reached the pharmacy yet. */
export function unsentPrescriptions(db: Db, doctorId?: string): Row[] {
  return db.prescriptions.filter((r) => (!doctorId || r.doctorId === doctorId) && (r.status === 'Draft' || r.status === 'Approved'));
}
/** Test results that came back for the doctor's patients while the visit is still open (or recently completed, last 7 days). */
export function reportsReady(db: Db, doctorId?: string): Row[] {
  const t = todayStr(); const since = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
  return db.diagnosticOrders.filter((o) => (!doctorId || o.doctorId === doctorId) && (o.status === 'Completed' || o.reportDispatchedAt) && String(o.reportDispatchedAt || o.completedAt || o.updatedAt || t).slice(0, 10) >= since);
}

/** Closes a missed (earlier-day, never arrived) booking as No-show. Uses the reception rule. */
export function closeMissed(appointmentId: string): Row {
  const a = getDb().appointments.find((x) => x.id === appointmentId);
  if (!a) throw new DbError('This appointment no longer exists');
  if (a.status !== 'Booked') throw new DbError('Only a booked appointment can be closed as no-show');
  return markNoShow(appointmentId);
}

// ---------------------------------------------------------------- the medical (visit) report
export const REPORT_DOC_TYPE = 'Previous Medical Reports';
export const reportOfEncounter = (db: Db, encId: string) => db.patientDocuments.find((d) => d.encounterId === encId && d.docType === REPORT_DOC_TYPE && d.visitReport);
/** Stores the visit report PDF on the patient's documents. One report per visit: a new one replaces the earlier one. */
export function fileVisitReport(encId: string, pdf: { dataUrl: string; fileName: string; size: number }, by: string): Row {
  const db = getDb(); const e = db.encounters.find((x) => x.id === encId);
  if (!e) throw new DbError('This consultation no longer exists');
  if (!e.diagnosisSavedAt) throw new DbError('Save the diagnosis before making the medical report');
  const done = e.status === 'CONSULTATION_COMPLETED';
  const body = { patientId: e.patientId, docType: REPORT_DOC_TYPE, title: `Medical report ${e.encounterNo}${done ? '' : ' (interim)'}`, fileName: pdf.fileName, fileSize: pdf.size, fileData: pdf.dataUrl, fileType: 'application/pdf', verified: 'Yes', notes: `Encounter ${e.encounterNo}. Made by ${by}${done ? '' : '. Visit not completed yet'}`, encounterId: e.id, visitReport: true };
  const old = reportOfEncounter(db, encId);
  return old ? update('patientDocuments', old.id, body) : create('patientDocuments', body);
}
