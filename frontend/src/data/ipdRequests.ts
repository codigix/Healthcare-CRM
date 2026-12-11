/**
 * Doctor / Nurse → Reception request flow for IPD.
 *
 * Doctors and nurses do NOT perform admissions or discharges directly.
 * They submit a request; the reception desk sees it and processes it using
 * the existing admission / discharge screens.
 */
import { transaction, DbError, getDb, type Row } from './db';
import { activeAdmission, admissionNoOf, fullName, patientOf } from './receptionActions';

type User = { name?: string; role?: string } | null | undefined;
const byName = (u: User) => String(u?.name || 'Staff');
const need = (ok: boolean, msg: string) => { if (!ok) throw new DbError(msg); };

// ---------------------------------------------------------------- admission requests

export interface AdmissionRequestInput {
  patientId: string;
  admissionType: string;
  departmentId: string;
  doctorId: string;
  urgency: 'Routine' | 'Urgent' | 'Emergency';
  provisionalDiagnosis: string;
  notes: string;
}

export const ADMISSION_REQUEST_STATUSES = ['Pending', 'Accepted', 'Rejected'] as const;
export type AdmissionRequestStatus = (typeof ADMISSION_REQUEST_STATUSES)[number];

export function createAdmissionRequest(i: AdmissionRequestInput, user: User): Row {
  need(!!i.patientId, 'Choose a registered patient');
  need(i.provisionalDiagnosis.trim().length >= 3, 'Enter the provisional diagnosis (at least 3 characters)');
  let out: Row | undefined;
  transaction((tx) => {
    const db = getDb();
    const p = patientOf(db, i.patientId); need(!!p, 'Patient not found');
    const open = activeAdmission(db, i.patientId);
    need(!open, `${fullName(p)} is already admitted (${admissionNoOf(open)}). Cannot raise another request.`);
    const existing = db.ipdAdmissionRequests.find((r) => r.patientId === i.patientId && r.status === 'Pending');
    need(!existing, `A pending admission request already exists for ${fullName(p)}. Cancel it before raising a new one.`);
    out = tx.create('ipdAdmissionRequests', {
      patientId: i.patientId,
      admissionType: i.admissionType || 'Planned',
      departmentId: i.departmentId,
      doctorId: i.doctorId,
      urgency: i.urgency || 'Routine',
      provisionalDiagnosis: i.provisionalDiagnosis.trim(),
      notes: (i.notes || '').trim(),
      status: 'Pending' as AdmissionRequestStatus,
      requestedBy: byName(user),
      requestedAt: new Date().toISOString(),
      processedBy: '',
      processedAt: '',
      receptionNote: '',
    });
  });
  return out!;
}

export function cancelAdmissionRequest(id: string, user: User): void {
  transaction((tx) => {
    const db = getDb();
    const r = db.ipdAdmissionRequests.find((x) => x.id === id);
    need(!!r, 'Request not found');
    need(r!.status === 'Pending', 'Only a pending request can be cancelled');
    tx.update('ipdAdmissionRequests', id, { status: 'Rejected', processedBy: byName(user), processedAt: new Date().toISOString(), receptionNote: 'Cancelled by requester' });
  });
}

export function processAdmissionRequest(id: string, action: 'Accepted' | 'Rejected', note: string, user: User): void {
  transaction((tx) => {
    const db = getDb();
    const r = db.ipdAdmissionRequests.find((x) => x.id === id);
    need(!!r, 'Request not found');
    need(r!.status === 'Pending', 'This request has already been processed');
    tx.update('ipdAdmissionRequests', id, { status: action, processedBy: byName(user), processedAt: new Date().toISOString(), receptionNote: note.trim() });
  });
}

// ---------------------------------------------------------------- discharge requests

export interface DischargeRequestInput {
  admissionId: string;
  dischargeType: string;
  provisionalDiagnosis: string;
  treatmentSummary: string;
  notes: string;
}

export const DISCHARGE_REQUEST_STATUSES = ['Pending', 'Accepted', 'Rejected'] as const;

export function createDischargeRequest(i: DischargeRequestInput, user: User): Row {
  need(!!i.admissionId, 'Choose an admitted patient');
  need(i.provisionalDiagnosis.trim().length >= 3, 'Enter the discharge diagnosis');
  let out: Row | undefined;
  transaction((tx) => {
    const db = getDb();
    const a = db.admissions.find((x) => x.id === i.admissionId && x.status === 'Admitted');
    need(!!a, 'Admission not found or patient already discharged');
    const existing = db.ipdDischargeRequests.find((r) => r.admissionId === i.admissionId && r.status === 'Pending');
    need(!existing, 'A pending discharge request already exists for this admission. Cancel it before raising a new one.');
    out = tx.create('ipdDischargeRequests', {
      admissionId: i.admissionId,
      patientId: a!.patientId,
      dischargeType: i.dischargeType || 'Normal discharge',
      provisionalDiagnosis: i.provisionalDiagnosis.trim(),
      treatmentSummary: (i.treatmentSummary || '').trim(),
      notes: (i.notes || '').trim(),
      status: 'Pending',
      requestedBy: byName(user),
      requestedAt: new Date().toISOString(),
      processedBy: '',
      processedAt: '',
      receptionNote: '',
    });
  });
  return out!;
}

export function cancelDischargeRequest(id: string, user: User): void {
  transaction((tx) => {
    const db = getDb();
    const r = db.ipdDischargeRequests.find((x) => x.id === id);
    need(!!r, 'Request not found');
    need(r!.status === 'Pending', 'Only a pending request can be cancelled');
    tx.update('ipdDischargeRequests', id, { status: 'Rejected', processedBy: byName(user), processedAt: new Date().toISOString(), receptionNote: 'Cancelled by requester' });
  });
}

export function processDischargeRequest(id: string, action: 'Accepted' | 'Rejected', note: string, user: User): void {
  transaction((tx) => {
    const db = getDb();
    const r = db.ipdDischargeRequests.find((x) => x.id === id);
    need(!!r, 'Request not found');
    need(r!.status === 'Pending', 'This request has already been processed');
    tx.update('ipdDischargeRequests', id, { status: action, processedBy: byName(user), processedAt: new Date().toISOString(), receptionNote: note.trim() });
  });
}
