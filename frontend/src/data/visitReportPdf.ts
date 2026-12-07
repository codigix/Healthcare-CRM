// The medical (visit) report: one PDF per consultation that gathers the whole visit from the saved records.
// A visit that is not completed yet gets an INTERIM banner. The consultation workflow is only read, never changed.
import type { Db, Row } from './db';
import { ageOf, deptName, fullName } from './receptionActions';
import { diagnosisText, latestVitals, prescriptionOfEncounter, type Dx } from './consultation';
import { testsOfVisit } from './visitLink';
import type { BuiltPdf } from './prescriptionPdf';

const fmt = (d?: string) => { if (!d) return '-'; const x = new Date(String(d).length <= 10 ? `${d}T00:00:00` : String(d)); return Number.isNaN(x.getTime()) ? String(d) : x.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' }); };
const clean = (s: any) => String(s ?? '').replace(/[^\x20-\x7E°±µ]/g, ' ').replace(/\s+/g, ' ').trim();

/** What one test contributes to the report: the status, and the finding when the result is back. */
export function testLine(o: Row): string {
  const rows = (o.resultRows || []) as Row[];
  const done = o.status === 'Completed' || o.reportDispatchedAt || o.finalizedAt;
  if (!done) return `${o.testName}: ${o.status === 'Ordered' ? 'ordered, awaiting sample/scan' : String(o.status || 'in progress').toLowerCase()}`;
  if (o.category === 'Radiology') { const imp = rows.find((r) => /impression/i.test(String(r.name))); return `${o.testName}: ${clean(imp?.result || o.result || 'report ready')}`; }
  const ab = rows.filter((r) => r.abnormal);
  return `${o.testName}: ${ab.length ? ab.slice(0, 4).map((r) => `${r.name} ${r.result}${r.unit ? ` ${r.unit}` : ''} (abnormal)`).join('; ') : rows.length ? 'all values within range' : clean(o.result || 'report ready')}`;
}

export async function buildVisitReportPdf(db: Db, encId: string, by: string): Promise<BuiltPdf> {
  const enc = db.encounters.find((e) => e.id === encId); if (!enc) throw new Error('This consultation no longer exists');
  if (!enc.diagnosisSavedAt) throw new Error('Save the diagnosis before making the medical report');
  const { jsPDF } = await import('jspdf');
  const p = db.patients.find((x) => x.id === enc.patientId); const doc = db.staff.find((s) => s.id === enc.doctorId); const appt = db.appointments.find((a) => a.id === enc.appointmentId);
  const hosp: Row = db.hospitalProfile[0] || ({} as Row); const v = latestVitals(db, enc.patientId, enc.appointmentId); const rx = prescriptionOfEncounter(db, enc.id);
  const order = rx ? db.pharmacyOrders.find((o) => o.prescriptionId === rx.id) : undefined;
  const tests = appt ? db.diagnosticOrders.filter((o) => o.patientId === enc.patientId && (o.appointmentId === appt.id || o.encounterId === enc.id) && !['Cancelled', 'Rejected'].includes(String(o.status))) : [];
  const done = enc.status === 'CONSULTATION_COMPLETED'; const dx = (enc.diagnoses || []) as Dx[];
  const d = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = 210, M = 14, R = W - M; let y = 14;
  const navy: [number, number, number] = [31, 58, 95]; const teal: [number, number, number] = [165, 240, 236]; const grey: [number, number, number] = [110, 120, 130];
  const text = (s: string, x: number, yy: number, o: any = {}) => d.text(clean(s), x, yy, o);
  const ensure = (need: number) => { if (y + need > 275) { d.addPage(); y = 16; } };
  const section = (t: string) => { ensure(14); d.setFillColor(...teal); d.rect(M, y, R - M, 6.5, 'F'); d.setFont('helvetica', 'bold'); d.setFontSize(10); d.setTextColor(...navy); text(t, M + 2, y + 4.6); y += 10; d.setTextColor(30, 30, 30); };
  const kv = (rows: [string, string][]) => { const colW = (R - M) / 2; d.setFontSize(9); for (let i = 0; i < rows.length; i += 2) { ensure(7); let h = 5.4; for (let c = 0; c < 2 && rows[i + c]; c++) { const [k, val] = rows[i + c]; const x = M + c * colW; d.setFont('helvetica', 'bold'); d.setTextColor(...grey); text(`${k}:`, x, y); d.setFont('helvetica', 'normal'); d.setTextColor(30, 30, 30); const ls = d.splitTextToSize(clean(val) || '-', colW - 34); d.text(ls, x + 32, y); h = Math.max(h, ls.length * 4.4 + 1); } y += h; } y += 1.5; };
  const bullets = (list: string[]) => { d.setFont('helvetica', 'normal'); d.setFontSize(9.5); list.forEach((s) => { const ls = d.splitTextToSize(`- ${clean(s)}`, R - M - 4); ensure(ls.length * 4.6 + 1); d.text(ls, M + 2, y); y += ls.length * 4.6; }); y += 2; };

  d.setFillColor(...navy); d.rect(0, 0, W, 30, 'F'); d.setFillColor(...teal); d.roundedRect(M, 7, 16, 16, 3, 3, 'F'); d.setTextColor(...navy); d.setFont('helvetica', 'bold'); d.setFontSize(15); text('M', M + 5.6, 18);
  d.setTextColor(255, 255, 255); d.setFontSize(17); text(String(hosp.name || 'MedixPro Hospital').toUpperCase(), M + 21, 14); d.setFont('helvetica', 'normal'); d.setFontSize(8.5);
  text([hosp.address, hosp.city, hosp.state, hosp.pincode].filter(Boolean).join(', '), M + 21, 19.5); text(`Phone: ${hosp.phone || '-'}   Email: ${hosp.email || '-'}`, M + 21, 24);
  y = 38; d.setTextColor(...navy); d.setFont('helvetica', 'bold'); d.setFontSize(14); text('MEDICAL REPORT', W / 2, y, { align: 'center' }); d.setFontSize(9); d.setTextColor(...grey); d.setFont('helvetica', 'normal'); text('OPD visit summary', W / 2, y + 5, { align: 'center' }); y += 11;
  if (!done) { d.setFillColor(255, 243, 205); d.rect(M, y, R - M, 7, 'F'); d.setTextColor(150, 90, 0); d.setFont('helvetica', 'bold'); d.setFontSize(9); text('INTERIM REPORT: this visit is not completed yet. Details may change.', W / 2, y + 4.8, { align: 'center' }); y += 11; }
  d.setTextColor(30, 30, 30); d.setFont('helvetica', 'bold'); d.setFontSize(10); text(`Consultation: ${enc.encounterNo}`, M, y); text(`Visit date: ${fmt(enc.startedAt)}`, R, y, { align: 'right' }); y += 8;

  section('1. Patient');
  kv([['Patient Name', p ? fullName(p) : '-'], ['UHID', p?.uhid || '-'], ['Age / Gender', p ? `${ageOf(p.dob)} / ${p.gender}` : '-'], ['Mobile', p?.phone || '-'], ['Blood Group', p?.bloodGroup || '-'], ['Visit No / Token', appt ? `${appt.visitNo || '-'} / ${appt.tokenNo ?? '-'}` : '-'],
    ['Doctor', doc?.name || '-'], ['Department', deptName(db, doc?.departmentId) || '-'], ['Visit type', appt?.visitType || '-'], ['Status', done ? `Completed ${fmt(enc.completedAt)}` : 'In progress']]);
  section('2. Presenting complaint and examination');
  kv([['Chief Complaint', enc.chiefComplaint || '-'], ['Examination', [enc.generalExam, enc.systemicExam, enc.physicalFindings].filter(Boolean).join('. ') || '-'], ['BP', v?.bp ? `${v.bp} mmHg` : '-'], ['Pulse', v?.pulse ? `${v.pulse} bpm` : '-'], ['Temperature', v?.temperature ? `${v.temperature} F` : '-'], ['SpO2', v?.spo2 ? `${v.spo2}%` : '-'], ['Weight', v?.weight ? `${v.weight} kg` : '-'], ['Height', v?.height ? `${v.height} cm` : '-']]);
  if (enc.clinicalNotes) { bullets([`Clinical notes: ${enc.clinicalNotes}`]); }
  section('3. Diagnosis'); bullets(dx.length ? [diagnosisText(dx)] : ['Not recorded']);
  section('4. Treatment (prescription)');
  if (rx && rx.status !== 'Cancelled') {
    d.setFont('helvetica', 'bold'); d.setFontSize(9); text(`${rx.rxNo ? `Prescription ${rx.rxNo}` : 'Prescription (draft)'}  -  ${rx.status}`, M, y); y += 6;
    ((rx.items || []) as Row[]).filter((m) => m.medicine).forEach((m, i) => { const ls = d.splitTextToSize(clean(`${i + 1}. ${m.medicine}${m.strength ? ` ${m.strength}` : ''} - ${[m.dosage, m.route, m.frequency, m.duration ? `${m.duration} day(s)` : '', m.food].filter(Boolean).join(', ')}${m.notes ? `. ${m.notes}` : ''}`), R - M - 4); ensure(ls.length * 4.4 + 1); d.setFont('helvetica', 'normal'); d.setFontSize(9); d.text(ls, M + 2, y); y += ls.length * 4.4 + 1; });
    y += 2; bullets([`Pharmacy: ${order ? `${order.status}${order.billNo ? `, bill ${order.billNo}` : ''}` : 'not sent'}`]);
  } else bullets(['No prescription written for this visit.']);
  section('5. Investigations');
  bullets(tests.length ? tests.map(testLine) : [rx?.investigationAdvice ? clean(rx.investigationAdvice) : 'None ordered.']);
  section('6. Advice and follow-up');
  bullets([...(rx?.advice ? [rx.advice] : []), ...(enc.summaryNotes ? [`Summary: ${enc.summaryNotes}`] : [])].length ? [...(rx?.advice ? [rx.advice] : []), ...(enc.summaryNotes ? [`Summary: ${enc.summaryNotes}`] : [])] : ['As discussed with the doctor.']);
  kv([['Follow-up date', enc.followUpDate || rx?.followUpDate ? fmt(enc.followUpDate || rx?.followUpDate) : 'As advised by doctor']]);
  ensure(32); y = Math.max(y + 6, 240); if (y > 262) { d.addPage(); y = 30; }
  d.setDrawColor(...navy); d.line(R - 62, y + 12, R, y + 12); d.setFont('helvetica', 'bold'); d.setFontSize(10); d.setTextColor(...navy); text(doc?.name || '', R, y + 17, { align: 'right' });
  d.setFont('helvetica', 'normal'); d.setFontSize(9); d.setTextColor(30, 30, 30); text(`Registration No: ${doc?.registrationNo || 'Not recorded'}`, R, y + 22, { align: 'right' }); text(`Report made by ${clean(by)} on ${fmt(new Date().toISOString())}`, R, y + 26.5, { align: 'right' });
  const pages = d.getNumberOfPages(); for (let i = 1; i <= pages; i++) { d.setPage(i); d.setFont('helvetica', 'italic'); d.setFontSize(7.5); d.setTextColor(...grey); d.text('This report is generated from the hospital record of the visit. It is valid when authenticated by the treating doctor.', M, 287); d.text(`Page ${i} of ${pages}`, R, 292, { align: 'right' }); }
  const blob = d.output('blob') as Blob;
  return { dataUrl: d.output('datauristring') as string, fileName: `MR-${enc.encounterNo}.pdf`, size: blob.size, blob };
}
void testsOfVisit;
