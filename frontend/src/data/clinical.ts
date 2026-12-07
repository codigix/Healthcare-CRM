// What the doctor does with a patient: prescriptions and lab / radiology orders, plus the care timeline shown on the patient profile.
import { create, update, DbError, type Db, type Row } from './db';
import { staffName, tokenLabel, dateTimeOf } from './receptionActions';

export const FREQUENCIES = ['Once a day', 'Twice a day', 'Three times a day', 'Four times a day', 'At night', 'Every 8 hours', 'Only when needed', 'Before food', 'After food'];
export const LAB_TESTS = ['Complete blood count (CBC)', 'ESR', 'Blood sugar (fasting)', 'Blood sugar (post meal)', 'HbA1c', 'Lipid profile', 'Liver function test', 'Kidney function test', 'Serum electrolytes', 'Thyroid profile', 'Vitamin D', 'Vitamin B12', 'CRP', 'Troponin', 'PT / INR', 'Blood group and Rh', 'Urine routine', 'Urine culture', 'Blood culture', 'Dengue / malaria test', 'ECG', 'TMT (treadmill test)', 'Holter monitoring (24 h)', 'Cross-match (compatibility)', 'Direct Coombs test (DAT)', 'Indirect Coombs test (ICT)', 'Antibody screening'];
export const RADIOLOGY_TESTS = ['Chest X-ray', 'X-ray spine', 'X-ray knee', 'X-ray (other)', 'Ultrasound abdomen and pelvis', 'Ultrasound abdomen', 'Ultrasound KUB', 'CT brain', 'CT chest', 'CT abdomen', 'MRI brain', 'MRI spine', 'MRI knee', '2D Echo', 'Doppler study', 'Mammography', 'DEXA scan (bone density)', 'Barium swallow', 'Barium meal follow-through', 'Fluoroscopy (other)'];
export const ORDER_STATUS = ['Ordered', 'Sample collected', 'In process', 'Completed', 'Cancelled'];

export interface RxItem { medicine: string; dosage: string; frequency: string; duration: string; notes: string }

export function writePrescription(input: { patientId: string; doctorId: string; appointmentId?: string; diagnosis: string; advice: string; items: RxItem[] }): Row {
  return create('prescriptions', { ...input, items: input.items.map((i) => ({ ...i })), status: 'Issued', issuedAt: new Date().toISOString() });
}

export function orderTest(input: { patientId: string; doctorId: string; appointmentId?: string; category: string; testName: string; priority: string; notes: string }): Row {
  return create('diagnosticOrders', { ...input, status: 'Ordered', result: '', fileName: '', fileSize: 0, fileData: '', orderedAt: new Date().toISOString(), completedAt: '' });
}

/** Enter the result (and optionally the report file) of an ordered test. */
export function recordResult(orderId: string, input: { result: string; fileName?: string; fileSize?: number; fileData?: string }): Row {
  if (!String(input.result || '').trim() && !input.fileName) throw new DbError('Enter the result or attach the report');
  return update('diagnosticOrders', orderId, { result: input.result, fileName: input.fileName || '', fileSize: input.fileSize || 0, fileData: input.fileData || '', status: 'Completed', completedAt: new Date().toISOString() });
}

export interface TimelineEvent { at: string; title: string; detail: string; tone: 'blue' | 'teal' | 'amber' | 'green' | 'red' | 'gray'; kind: string }

/** Everything that has happened to this patient, newest first. Built from the saved records, nothing extra is stored. */
export function careTimeline(db: Db, patientId: string): TimelineEvent[] {
  const ev: TimelineEvent[] = [];
  const p = db.patients.find((x) => x.id === patientId);
  if (p) ev.push({ at: String(p.registeredAt), title: 'Registered at reception', detail: `UHID ${p.uhid}, MRN ${p.mrn}${p.registeredBy ? `. Registered by ${p.registeredBy}.` : ''}`, tone: 'blue', kind: 'Registration' });
  db.appointments.filter((a) => a.patientId === patientId).forEach((a) => {
    const doc = staffName(db, a.doctorId);
    ev.push({ at: String(a.bookedAt || `${a.date}T${a.time || '00:00'}:00`), title: `Appointment booked with ${doc}`, detail: `${a.date} ${a.time || ''} · token ${tokenLabel(a.tokenNo)} · ${a.reason || a.visitType}`, tone: 'blue', kind: 'Appointment' });
    if (a.checkedInAt) ev.push({ at: String(a.checkedInAt), title: 'Checked in at reception', detail: `Waiting for ${doc}, token ${tokenLabel(a.tokenNo)}`, tone: 'amber', kind: 'Queue' });
    if (a.calledAt) ev.push({ at: String(a.calledAt), title: `Called in by ${doc}`, detail: 'Consultation started', tone: 'teal', kind: 'Consultation' });
    if (a.status === 'Completed' && a.completedAt) ev.push({ at: String(a.completedAt), title: `Consultation completed by ${doc}`, detail: [a.notes, a.followUpDate ? `Follow-up on ${a.followUpDate}` : ''].filter(Boolean).join('. ') || 'Visit finished', tone: 'green', kind: 'Consultation' });
    if (a.status === 'Cancelled' || a.status === 'No-show') ev.push({ at: String(a.updatedAt || a.bookedAt), title: a.status === 'Cancelled' ? 'Appointment cancelled' : 'Did not arrive (no-show)', detail: a.cancelReason || `${a.date} with ${doc}`, tone: 'red', kind: 'Appointment' });
  });
  db.encounters.filter((e) => e.patientId === patientId).forEach((e) => {
    ev.push({ at: String(e.startedAt), title: `Consultation started with ${staffName(db, e.doctorId)}`, detail: `Encounter ${e.encounterNo}`, tone: 'teal', kind: 'Consultation' });
    if (e.examinationSavedAt) ev.push({ at: String(e.examinationSavedAt), title: 'Examination recorded', detail: e.chiefComplaint ? `Chief complaint: ${e.chiefComplaint}` : '', tone: 'teal', kind: 'Examination' });
    if (e.diagnosisSavedAt) ev.push({ at: String(e.diagnosisSavedAt), title: 'Diagnosis recorded', detail: (e.diagnoses || []).map((d: any) => `${d.name}${d.icd10 ? ` (${d.icd10})` : ''}`).join('; '), tone: 'teal', kind: 'Diagnosis' });
    if (e.status === 'CONSULTATION_COMPLETED' && e.completedAt) ev.push({ at: String(e.completedAt), title: `Consultation completed (${e.encounterNo})`, detail: e.summaryNotes || '', tone: 'green', kind: 'Consultation' });
  });
  db.prescriptions.filter((r) => r.patientId === patientId && r.status !== 'Draft').forEach((r) => ev.push({ at: String(r.approvedAt || r.issuedAt || r.createdAt), title: r.status === 'Cancelled' ? `Prescription ${r.rxNo || ''} cancelled` : `Prescription ${r.rxNo || ''} by ${staffName(db, r.doctorId)}`, detail: `${r.diagnosis}: ${(r.items || []).map((m: any) => m.medicine).join(', ')}`, tone: r.status === 'Cancelled' ? 'red' : 'teal', kind: 'Prescription' }));
  db.pharmacyOrders.filter((o) => o.patientId === patientId).forEach((o) => {
    ev.push({ at: String(o.sentAt), title: `Sent to pharmacy: ${o.rxNo}`, detail: `${o.lines.length} medicine(s)`, tone: 'amber', kind: 'Pharmacy' });
    if (o.dispensedAt) ev.push({ at: String(o.dispensedAt), title: `Pharmacy: ${o.status}`, detail: `${o.billNo ? `Bill ${o.billNo}, Rs. ${o.billAmount}. ` : ''}${o.lines.filter((l: any) => l.dispensedQty > 0).map((l: any) => `${l.medicine} x${l.dispensedQty}`).join(', ')}`, tone: 'green', kind: 'Pharmacy' });
  });
  db.diagnosticOrders.filter((o) => o.patientId === patientId).forEach((o) => {
    ev.push({ at: String(o.orderedAt || o.createdAt), title: `${o.category} test ordered: ${o.testName}`, detail: `By ${staffName(db, o.doctorId)} · ${o.priority}`, tone: 'amber', kind: o.category });
    if (o.status === 'Completed' && o.completedAt) ev.push({ at: String(o.completedAt), title: `Report ready: ${o.testName}`, detail: o.result || o.fileName, tone: 'green', kind: o.category });
  });
  db.admissions.filter((a) => a.patientId === patientId).forEach((a) => {
    ev.push({ at: String(a.admittedAt), title: `Admitted to ${a.wardName || 'ward'}, bed ${a.bedNumber}`, detail: `Under ${staffName(db, a.doctorId)}${a.diagnosis ? ` for ${a.diagnosis}` : ''}`, tone: 'blue', kind: 'Admission' });
    if (a.dischargedAt) ev.push({ at: String(a.dischargedAt), title: 'Discharged', detail: `Left bed ${a.bedNumber} on ${dateTimeOf(a.dischargedAt)}`, tone: 'green', kind: 'Admission' });
  });
  db.transfers.filter((t) => t.patientId === patientId).forEach((t) => ev.push({ at: String(t.createdAt), title: `Transfer: ${t.transferType}`, detail: t.reason || '', tone: 'gray', kind: 'Transfer' }));
  db.patientDocuments.filter((d) => d.patientId === patientId).forEach((d) => ev.push({ at: String(d.createdAt), title: `Document added: ${d.title}`, detail: d.docType, tone: 'gray', kind: 'Document' }));
  db.feedback.filter((f) => f.patientId === patientId).forEach((f) => ev.push({ at: String(f.createdAt), title: `Feedback: ${f.rating}/5`, detail: f.comments || f.category, tone: 'gray', kind: 'Feedback' }));
  return ev.filter((e) => e.at && e.at !== 'undefined').sort((a, b) => b.at.localeCompare(a.at));
}
