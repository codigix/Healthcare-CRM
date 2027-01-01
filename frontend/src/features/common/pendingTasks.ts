/**
 * Live "waiting for you" items for the bell in the top bar, built from the shared hospital data (no extra storage).
 * Each login sees the work its department has to act on; each item disappears by itself once the work is done.
 * Display only: nothing here changes any record.
 */
import { fullName, patientOf } from '@/data/receptionActions';
import { isEmergencyPatient } from '@/features/common/ErBadge';
import { waitsForDoctor } from '@/data/consultation';

export interface PendingTask { key: string; icon: string; title: string; text: string; href: string; count: number; urgent: boolean }

const roles = (dept: string) => ({
  admin: /admin|superadmin|administrator/.test(dept),
  reception: /recept|front/.test(dept),
  doctor: /doctor|clinical/.test(dept),
  nurse: /nurs/.test(dept),
  pharmacy: /pharm/.test(dept),
  lab: /lab|diagnos|radiol|patholog/.test(dept),
  ot: /(^|\s)ot(\s|$)|theatre|surg|anaesth|anesth|critical/.test(dept),
});

/** One bell item per kind of pending work: count + newest patient, red when an emergency patient is in it. */
function group(db: any, key: string, icon: string, title: string, href: string, rows: any[], at: (r: any) => string, what: (r: any) => string): PendingTask[] {
  if (!rows.length) return [];
  const sorted = [...rows].sort((a, b) => String(at(b)).localeCompare(String(at(a))));
  const urgent = sorted.some((r) => isEmergencyPatient(db, r.patientId) || /emergency|stat/i.test(String(r.priority || r.urgency || '')));
  const first = sorted[0]; const p = patientOf(db, first.patientId);
  const text = `${fullName(p) || '-'}${p?.uhid ? ` (${p.uhid})` : ''}${what(first) ? ` · ${what(first)}` : ''}${sorted.length > 1 ? ` · +${sorted.length - 1} more` : ''}`;
  return [{ key, icon, title: `${sorted.length} ${title}`, text, href, count: sorted.length, urgent }];
}

export function pendingTasks(db: any, deptText: string): PendingTask[] {
  if (!db) return [];
  const r = roles(String(deptText || '').toLowerCase());
  const out: PendingTask[] = [];
  const front = r.reception || r.admin;

  if (front) {
    out.push(...group(db, 'adm-req', '🛏️', 'admission request(s) waiting', '/ipd/admission-requests',
      (db.ipdAdmissionRequests || []).filter((x: any) => x.status === 'Pending'), (x) => x.requestedAt, (x) => x.provisionalDiagnosis || x.admissionType));
    out.push(...group(db, 'ot-req', '🔪', 'OT request(s) to schedule', '/ipd/ot-management',
      (db.otRequests || []).filter((x: any) => ['Requested', 'Approved'].includes(String(x.status))), (x) => x.requestedAt, (x) => x.procedure));
    out.push(...group(db, 'icu-req', '🫀', 'ICU / ward transfer(s) waiting for a bed', '/ot/icu/icu-patients',
      (db.icuRequests || []).filter((x: any) => x.status === 'Recommended'), (x) => x.requestedAt, (x) => (x.direction === 'To ICU' ? `to ${x.icuType}` : 'to ward')));
    out.push(...group(db, 'dis-req', '🏠', 'discharge request(s) waiting', '/ipd/discharge-requests',
      (db.ipdDischargeRequests || []).filter((x: any) => x.status === 'Pending'), (x) => x.requestedAt, (x) => x.dischargeType));
  }
  if (r.doctor || r.admin) {
    out.push(...group(db, 'rx-approve', '✍️', 'prescription(s) waiting for approval', '/doctor/consultations',
      (db.prescriptions || []).filter(waitsForDoctor), (x) => x.sentForApprovalAt, (x) => x.diagnosis));
    out.push(...group(db, 'results', '🧪', 'lab / radiology result(s) ready to review', '/doctor/orders/laboratory',
      (db.diagnosticOrders || []).filter((x: any) => x.status === 'Completed' && !x.reviewedAt), (x) => x.completedAt, (x) => x.testName));
  }
  if (r.lab || r.admin) {
    const open = (db.diagnosticOrders || []).filter((x: any) => ['Ordered', 'Sample collected', 'In process', 'In progress'].includes(String(x.status)));
    out.push(...group(db, 'lab-q', '🧫', 'lab test(s) to do', '/diagnostics/orders/today?dept=Laboratory', open.filter((x: any) => x.category === 'Laboratory'), (x) => x.orderedAt, (x) => x.testName));
    out.push(...group(db, 'rad-q', '🩻', 'radiology study(ies) to do', '/diagnostics/orders/today?dept=Radiology', open.filter((x: any) => x.category === 'Radiology'), (x) => x.orderedAt, (x) => x.testName));
  }
  if (r.pharmacy || r.admin) {
    out.push(...group(db, 'rx-q', '💊', 'prescription(s) to dispense', '/pharmacy/prescription-queue',
      (db.pharmacyOrders || []).filter((x: any) => !x.closed && ['Pending', 'Partially dispensed'].includes(String(x.status))), (x) => x.sentAt, (x) => x.rxNo));
  }
  if (r.ot || r.admin) {
    out.push(...group(db, 'ot-booked', '🗓️', 'OT case(s) booked / ready', '/ot/scheduling/queue',
      (db.otRequests || []).filter((x: any) => ['Scheduled', 'Pre-op Pending', 'Ready for Surgery', 'In Progress'].includes(String(x.status))), (x) => x.scheduledAt, (x) => x.procedure));
  }
  // emergency work first, then the bigger piles
  return out.sort((a, b) => Number(b.urgent) - Number(a.urgent) || b.count - a.count);
}
