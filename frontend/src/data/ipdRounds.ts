/**
 * Daily Doctor Rounds for admitted (IPD) patients.
 * One record per doctor visit, saved against the existing admission id (`admissions`), in the `ipdRounds` collection.
 * The visit is recorded under a doctor from Staff Master (by default the one Reception assigned, admission.doctorId), only while the patient is admitted.
 */
import { create, getDb, transaction, DbError, type Db, type Row } from './db';
import { admissionNoOf } from './receptionActions';

export const ROUND_CONDITIONS = ['Stable', 'Improving', 'Critical', 'Deteriorating'] as const;

/** Active (admitted) IPD patients whose assigned doctor is this doctor; with no doctor id (common doctor login), all of them. */
export const myIpdAdmissions = (db: Db, doctorId: string) =>
  db.admissions.filter((a) => a.status === 'Admitted' && (!doctorId || a.doctorId === doctorId)); // no linked doctor = common login: every admitted patient

/** Visits of one admission, oldest first. */
export const roundsOf = (db: Db, admissionId: string) =>
  db.ipdRounds.filter((r) => r.admissionId === admissionId).sort((a, b) => String(a.at).localeCompare(String(b.at)));

export const latestRound = (db: Db, admissionId: string) => roundsOf(db, admissionId).pop();

export interface RoundInput {
  admissionId: string; at: string; condition: string; notes: string; medicines: string; plan: string; nextReview: string;
}

/** Who a visit or prescription is recorded under: the signed-in doctor, or for a common doctor login (no linked doctor) the doctor Reception assigned to the admission. */
export const actingDoctorFor = (db: Db, a: Row, myId: string) => {
  const id = myId || String(a.doctorId || '');
  return { id, name: db.staff.find((s) => s.id === id)?.name || '' };
};

export function addRound(i: RoundInput, doctorId: string, doctorName: string, enteredBy = ''): Row {
  const db = getDb();
  const a = db.admissions.find((x) => x.id === i.admissionId);
  if (!a) throw new DbError('This admission no longer exists');
  if (a.status !== 'Admitted') throw new DbError(`${admissionNoOf(a)} is not admitted any more, so a new visit cannot be added.`);
  // The doctor is filled in with the one Reception assigned and can be changed (e.g. a covering doctor); it must be a doctor in Staff Master.
  if (!doctorId || !db.staff.some((s) => s.id === doctorId && s.staffType === 'Doctor')) throw new DbError('Choose the doctor for this visit');
  doctorName = db.staff.find((s) => s.id === doctorId)?.name || doctorName;
  if (!(ROUND_CONDITIONS as readonly string[]).includes(i.condition)) throw new DbError('Choose the patient\'s condition today');
  const at = i.at ? new Date(i.at) : new Date();
  if (isNaN(at.getTime())) throw new DbError('Enter a valid visit date and time');
  if (at.getTime() > Date.now() + 60000) throw new DbError('The visit date and time cannot be in the future');
  if (at.toISOString() < String(a.admittedAt)) throw new DbError('The visit cannot be before the admission');
  return create('ipdRounds', {
    admissionId: a.id, admissionNo: admissionNoOf(a), patientId: a.patientId, doctorId, doctorName,
    at: at.toISOString(), condition: i.condition, notes: i.notes.trim(), medicines: i.medicines.trim(), plan: i.plan.trim(), nextReview: i.nextReview,
    enteredBy: enteredBy && enteredBy !== doctorName ? enteredBy : '',
  });
}

// ---------------------------------------------------------------- IPD prescription (ward medicines) -> pharmacy queue
export const IPD_ROUTES = ['Oral', 'IV', 'IM', 'SC', 'Topical', 'Inhalation', 'Nebulisation', 'Sublingual', 'Per rectal', 'Eye / ear drops'];
export interface IpdRxLine { medicine: string; dosage: string; route: string; frequency: string; duration: string; quantity: string; notes: string }
export const blankIpdRxLine = (): IpdRxLine => ({ medicine: '', dosage: '', route: 'Oral', frequency: '', duration: '', quantity: '', notes: '' });
const used = (l: IpdRxLine) => [l.medicine, l.dosage, l.frequency, l.duration, l.quantity, l.notes].some((v) => String(v || '').trim());
const whole = (v: string) => /^\d+$/.test(String(v).trim());

function nextRxNo(rows: Row[]) {
  const y = new Date().getFullYear(); const re = new RegExp(`^RX-${y}-(\\d+)$`); let max = 0;
  for (const r of rows) { const m = String(r.rxNo || '').match(re); if (m) max = Math.max(max, Number(m[1])); }
  return `RX-${y}-${String(max + 1).padStart(4, '0')}`;
}

/**
 * Doctor writes ward medicines for an admitted patient. Standard flow: saved as a signed prescription (RX no.),
 * attached to the patient, and sent straight to the Pharmacy Prescription Queue as an IPD order (Pending) to dispense.
 */
export function addIpdPrescription(i: { admissionId: string; diagnosis: string; notes: string; lines: IpdRxLine[] }, doctorId: string, enteredBy = ''): { rx: Row; order: Row } {
  const db = getDb();
  const a = db.admissions.find((x) => x.id === i.admissionId);
  if (!a) throw new DbError('This admission no longer exists');
  if (a.status !== 'Admitted') throw new DbError(`${admissionNoOf(a)} is not admitted any more, so a new prescription cannot be written here.`);
  // Prescribing doctor: the assigned doctor by default, can be changed; must be a doctor in Staff Master.
  const doc = doctorId ? db.staff.find((s) => s.id === doctorId && s.staffType === 'Doctor') : undefined;
  if (!doc) throw new DbError('Choose the prescribing doctor');
  if (i.diagnosis.trim().length < 2) throw new DbError('Enter the diagnosis');
  const lines = i.lines.filter(used);
  if (!lines.length) throw new DbError('Add at least one medicine');
  const seen = new Set<string>();
  lines.forEach((l, k) => {
    const n = `Medicine ${k + 1}`;
    if (!l.medicine.trim()) throw new DbError(`${n}: enter the medicine name`);
    const key = l.medicine.trim().toLowerCase(); if (seen.has(key)) throw new DbError(`${n}: ${l.medicine.trim()} is listed twice`); seen.add(key);
    if (!l.dosage.trim()) throw new DbError(`${n}: enter the dosage`);
    if (!l.route) throw new DbError(`${n}: choose the route`);
    if (!l.frequency) throw new DbError(`${n}: choose how often`);
    if (!whole(l.duration) || Number(l.duration) < 1 || Number(l.duration) > 365) throw new DbError(`${n}: days must be 1 to 365`);
    if (!whole(l.quantity) || Number(l.quantity) < 1) throw new DbError(`${n}: enter the quantity to dispense`);
  });
  const master = (n: string) => (db.medicineStock || []).find((m) => String(m.name).toLowerCase() === n.trim().toLowerCase());
  const items = lines.map((l) => ({ medicine: master(l.medicine)?.name || l.medicine.trim(), generic: master(l.medicine)?.generic || '', strength: master(l.medicine)?.strength || '', dosage: l.dosage.trim(), route: l.route, frequency: l.frequency, duration: String(Number(l.duration)), quantity: Number(l.quantity), food: '', notes: l.notes.trim(), refills: '0' }));
  const at = new Date().toISOString();
  let rx: Row | undefined; let order: Row | undefined;
  transaction((tx) => {
    const rxNo = nextRxNo(getDb().prescriptions);
    rx = tx.create('prescriptions', {
      patientId: a.patientId, doctorId: doc.id, encounterId: '', appointmentId: '', admissionId: a.id, admissionNo: admissionNoOf(a),
      status: 'Generated', rxNo, diagnosis: i.diagnosis.trim(), items, notes: i.notes.trim(), advice: i.notes.trim(), writtenOn: at.slice(0, 10),
      approvedAt: at, issuedAt: at, pdfGeneratedAt: at, signedBy: doc.name, registrationNo: doc.registrationNo || '', pdfData: '',
      manual: true, ipd: true, source: `IPD prescription · ${admissionNoOf(a)}`, enteredBy: enteredBy || doc.name,
    });
    order = tx.create('pharmacyOrders', {
      prescriptionId: rx.id, rxNo, encounterId: '', admissionId: a.id, patientId: a.patientId, doctorId: doc.id, status: 'Pending', closed: false, sentAt: at,
      billNo: '', billAmount: 0, dispensedAt: '', manual: true, ipd: true, enteredBy: enteredBy || doc.name, writtenOn: at.slice(0, 10),
      lines: items.map((m) => ({ medicine: m.medicine, generic: m.generic, strength: m.strength, dosage: m.dosage, frequency: m.frequency, duration: m.duration, route: m.route, food: '', notes: m.notes, prescribedQty: m.quantity, dispensedQty: 0, unitPrice: 0, amount: 0, status: 'Pending', note: '' })),
    });
  });
  return { rx: rx!, order: order! };
}

/** Prescriptions written for this admission, newest first. */
export const ipdPrescriptionsOf = (db: Db, admissionId: string) =>
  db.prescriptions.filter((r) => r.admissionId === admissionId && r.status !== 'Cancelled').sort((a, b) => String(b.issuedAt || b.createdAt).localeCompare(String(a.issuedAt || a.createdAt)));
