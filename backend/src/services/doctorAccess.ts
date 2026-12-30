import { badRequest, forbidden } from '../utils/http';
import type { Op } from './store.service';

/**
 * What one doctor may see and change in the hospital-admin data. The assignment is the doctor already named on each record:
 * a patient belongs to every doctor who has a visit, admission, prescription, test, round, OT or ICU record with them,
 * and to the doctor who registered them (for an admission request).
 * `me` is the doctor id from the login token, never one sent by the browser. Without it nothing is visible.
 */
type Data = Record<string, any>;

const ASSIGNS = ['appointments', 'encounters', 'admissions', 'prescriptions', 'diagnosticOrders', 'ipdAdmissionRequests', 'ipdRounds', 'otRequests', 'icuRequests'];
/** Being named on one of these also gives the stay itself, e.g. to the surgeon or a covering doctor. */
const ASSIGNS_STAY = ['otRequests', 'icuRequests', 'ipdRounds'];
/** The numbers a doctor's own work gives out: the browser takes the highest one it knows and adds 1. */
const NUMBERED: [string, string][] = [['appointments', 'plannedEncNo'], ['encounters', 'encounterNo'], ['prescriptions', 'rxNo'], ['pharmacyOrders', 'billNo'],
  ['diagnosticOrders', 'requestNo'], ['diagnosticOrders', 'sampleId'], ['samples', 'sampleNo'], ['homeCollections', 'homeNo'], ['otRequests', 'otNo'], ['icuRequests', 'reqNo']];

const LINKS: [string, string][] = [['admissionId', 'admissions'], ['encounterId', 'encounters'], ['appointmentId', 'appointments'], ['prescriptionId', 'prescriptions']];

const listOf = (data: Data, name: string): Data[] => data[name] ?? [];

/** Whether this doctor registered the patient; the registration keeps the name of the user. */
function registeredBy(data: Data, me: string | null | undefined, patient: Data) {
  const name = me && listOf(data, 'staff').find((s) => s.id === me)?.name;
  return Boolean(name) && patient.registeredBy === name;
}

/** Tells whether this doctor may see a record of a list. */
export function ownRecords(data: Data, me: string | null | undefined): (name: string, row: Data) => boolean {
  const isMine = (r: Data) => Boolean(me) && (r.doctorId === me || r.surgeonId === me || r.anaesthetistId === me);
  // A cancelled appointment is no longer an assignment.
  const assigned = (name: string) => listOf(data, name).filter((r) => isMine(r) && !(name === 'appointments' && r.status === 'Cancelled'));
  const stays = new Set([...assigned('admissions').map((r) => r.id), ...ASSIGNS_STAY.flatMap((name) => assigned(name).map((r) => r.admissionId))]);
  const patients = new Set([...ASSIGNS.flatMap((name) => assigned(name).map((r) => r.patientId)), ...listOf(data, 'admissions').filter((r) => stays.has(r.id)).map((r) => r.patientId),
    ...listOf(data, 'patients').filter((p) => registeredBy(data, me, p)).map((p) => p.id)]);

  const known = new Map<string, Set<unknown>>();
  /** The ids of a list's visible records. */
  const ids = (name: string) => {
    if (!known.has(name)) known.set(name, new Set(listOf(data, name).filter((r) => own(name, r)).map((r) => r.id)));
    return known.get(name)!;
  };
  function own(name: string, row: Data): boolean {
    if (name === 'patients') return patients.has(row.id);
    if (row.patientId && !patients.has(row.patientId)) return false;
    if (name === 'ipdAdmissionRequests' || isMine(row)) return true; // a request may name another doctor to admit the patient
    if (name === 'appointments' || name === 'encounters') return false;
    if (name === 'admissions') return stays.has(row.id);
    if (row.admissionId) return stays.has(row.admissionId);
    if (row.prescriptionId) return ids('prescriptions').has(row.prescriptionId);
    if (row.orderIds?.length) return row.orderIds.some((id: string) => ids('diagnosticOrders').has(id));
    if (row.encounterId) return ids('encounters').has(row.encounterId);
    if (row.doctorId) return false;
    return Boolean(row.patientId) || name === 'stockLedger'; // vitals, documents ...; a stock entry without a patient is no patient data
  }
  return own;
}

/** The highest number of each series, e.g. { 'RX-2026': 19, uhid: 19 }, so a doctor never gives out the number of a record that is hidden. */
export function lastNumbers(data: Data): Record<string, number> {
  const last: Record<string, number> = {};
  for (const [name, field] of NUMBERED) {
    for (const row of listOf(data, name)) {
      const [, series, number] = String(row[field] ?? '').match(/^([A-Z]+-\d{4})-(\d+)$/) ?? [];
      if (series) last[series] = Math.max(last[series] ?? 0, Number(number));
    }
  }
  for (const field of ['uhid', 'mrn']) last[field] = Math.max(0, ...listOf(data, 'patients').map((p) => Number(String(p[field] ?? '').match(/(\d+)\s*$/)?.[1] ?? 0)));
  return last;
}

/** Refuses (403) every change that touches another doctor's patient or record, or that would give the doctor a patient. */
export function checkDoctorOps(me: string | null | undefined, ops: Op[], now: Data, patientLists: string[]) {
  const added = ops.flatMap((op) => (op.k === 'patients' && op.t === 'rows' ? op.up : [])).filter((p) => !listOf(now, 'patients').some((old) => String(old.id) === String(p.id)));
  for (const p of added) {
    if (!registeredBy(now, me, p)) throw forbidden('Access denied: a new patient must be registered in your own name');
    const same = (a: unknown, b: unknown) => String(a ?? '').trim().toLowerCase() === String(b ?? '').trim().toLowerCase();
    if (listOf(now, 'patients').some((old) => same(old.uhid, p.uhid) || ['firstName', 'lastName', 'dob', 'phone'].every((f) => same(old[f], p[f])))) {
      throw badRequest('This patient is already registered. Ask reception to assign the patient to you');
    }
  }
  // Records of a patient registered in this same save are checked as well.
  const own = ownRecords({ ...now, patients: [...listOf(now, 'patients'), ...added] }, me);
  const byId = (name: string, id: unknown) => listOf(now, name).find((r) => r.id === id);
  /** Linking a record to another doctor's admission or visit would open that one. */
  const linksToHidden = (row: Data, old?: Data) => LINKS.some(([field, name]) => {
    const target = row[field] && row[field] !== old?.[field] ? byId(name, row[field]) : undefined;
    return target !== undefined && !own(name, target);
  });
  const refuse = (): never => { throw forbidden('Access denied: this patient or record is not assigned to you'); };
  for (const op of ops) {
    if (!patientLists.includes(op.k)) continue;
    if (op.t !== 'rows') return refuse(); // would replace the records this doctor cannot see
    const stored = new Map(listOf(now, op.k).map((r) => [String(r.id), r]));
    for (const id of op.del) {
      const old = stored.get(String(id));
      if (old && !own(op.k, old)) refuse();
    }
    for (const row of op.up) {
      const old = stored.get(String(row.id));
      if (linksToHidden(row, old)) refuse();
      if (old) {
        if (!own(op.k, old) || row.patientId !== old.patientId || (row.doctorId !== old.doctorId && op.k !== 'ipdAdmissionRequests')) refuse();
      } else if (op.k === 'admissions') {
        throw forbidden('Access denied: patients are admitted by reception');
      } else if (!own(op.k, row) && !isNewLink(row, ops, own)) refuse();
    }
  }
}

/** A new record may hang on another new one of the same save, e.g. the pharmacy order of a prescription. That one is checked as well. */
function isNewLink(row: Data, ops: Op[], own: (name: string, row: Data) => boolean) {
  const added = (name: string, id: unknown) => ops.some((op) => op.k === name && op.t === 'rows' && op.up.some((r) => r.id === id && own(name, r)));
  return Boolean(row.patientId) && own('patients', { id: row.patientId }) && (added('prescriptions', row.prescriptionId) || added('encounters', row.encounterId)
    || (row.orderIds ?? []).some((id: string) => added('diagnosticOrders', id)));
}
