// The standard laboratory / radiology request (requisition) form as an A4 PDF, built in the browser with jsPDF.
import type { Db } from './db';
import { ageOf, deptName, fullName } from './receptionActions';
import type { RequestGroup } from './diagnostics';

const fmt = (d?: string) => { if (!d) return '-'; const x = new Date(d.length <= 10 ? `${d}T00:00:00` : d); return Number.isNaN(x.getTime()) ? d : x.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' }); };
const clean = (s: any) => String(s ?? '').replace(/[^\x20-\x7E°]/g, ' ').replace(/\s+/g, ' ').trim();

export async function buildRequestPdf(db: Db, g: RequestGroup): Promise<{ dataUrl: string; fileName: string; blob: Blob }> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const first = g.tests[0]; const p = db.patients.find((x) => x.id === g.patientId); const d = db.staff.find((s) => s.id === g.doctorId); const h: any = db.hospitalProfile[0] || {};
  const isLab = g.category === 'Laboratory';
  const W = 210, M = 14, R = W - M; let y = 14;
  const navy: [number, number, number] = [31, 58, 95]; const teal: [number, number, number] = [165, 240, 236]; const grey: [number, number, number] = [110, 120, 130];
  const text = (s: string, x: number, yy: number, o: any = {}) => doc.text(clean(s), x, yy, o);
  const ensure = (n: number) => { if (y + n > 275) { doc.addPage(); y = 16; } };
  const section = (t: string) => { ensure(14); doc.setFillColor(...teal); doc.rect(M, y, R - M, 6.5, 'F'); doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(...navy); text(t, M + 2, y + 4.6); y += 10; doc.setTextColor(30, 30, 30); };
  const kv = (rows: [string, string][]) => { const colW = (R - M) / 2; doc.setFontSize(9); for (let i = 0; i < rows.length; i += 2) { ensure(7); for (let c = 0; c < 2 && rows[i + c]; c++) { const [k, v] = rows[i + c]; const x = M + c * colW; doc.setFont('helvetica', 'bold'); doc.setTextColor(...grey); text(`${k}:`, x, y); doc.setFont('helvetica', 'normal'); doc.setTextColor(30, 30, 30); doc.text(doc.splitTextToSize(clean(v) || '-', colW - 36), x + 34, y); } y += 5.4; } y += 1.5; };

  doc.setFillColor(...navy); doc.rect(0, 0, W, 28, 'F'); doc.setFillColor(...teal); doc.roundedRect(M, 6, 16, 16, 3, 3, 'F'); doc.setTextColor(...navy); doc.setFont('helvetica', 'bold'); doc.setFontSize(15); text('M', M + 5.6, 17);
  doc.setTextColor(255, 255, 255); doc.setFontSize(16); text(String(h.name || 'MedixPro Hospital').toUpperCase(), M + 21, 13); doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); text([h.address, h.city, h.state].filter(Boolean).join(', '), M + 21, 18.5); text(`Phone: ${h.phone || '-'}   Email: ${h.email || '-'}`, M + 21, 23);
  y = 36; doc.setTextColor(...navy); doc.setFont('helvetica', 'bold'); doc.setFontSize(14); text(isLab ? 'LABORATORY TEST REQUEST FORM' : 'RADIOLOGY IMAGING REQUEST FORM', W / 2, y, { align: 'center' }); y += 9;
  doc.setTextColor(30, 30, 30); doc.setFontSize(10); text(`Request No: ${g.requestNo}`, M, y); text(`Date: ${fmt(g.orderedAt)}`, R, y, { align: 'right' }); y += 5.5;
  doc.setFont('helvetica', 'bold'); doc.setTextColor(g.priority === 'Routine' ? 30 : 190, g.priority === 'Routine' ? 30 : 30, g.priority === 'Routine' ? 30 : 30); text(`Priority: ${g.priority.toUpperCase()}`, M, y); doc.setTextColor(30, 30, 30); y += 8;

  section('1. Patient Information');
  kv([['Patient Name', p ? fullName(p) : '-'], ['UHID', p?.uhid || '-'], ['Age / Gender', p ? `${ageOf(p.dob)} / ${p.gender}` : '-'], ['Mobile', p?.phone || '-'], ['Blood Group', p?.bloodGroup || '-'], ['Visit / Encounter', db.encounters.find((e) => e.id === first.encounterId)?.encounterNo || (first.appointmentId ? 'OPD visit' : '-')]]);
  section('2. Requesting Doctor');
  kv([['Doctor', d?.name || '-'], ['Department', deptName(db, d?.departmentId) || '-'], ['Registration No', d?.registrationNo || 'Not recorded'], ['Requested for', fmt(first.requestedFor)]]);
  section('3. Clinical Information');
  kv([['Clinical history', first.clinicalHistory || '-'], ['Provisional diagnosis', first.provisionalDiagnosis || '-'], ['Current medication', first.relevantMedication || '-'], ['Notes', first.notes || '-']]);
  if (!isLab) { section('4. Imaging Details'); kv([['Body part / region', first.bodyPart || '-'], ['Laterality', first.laterality || '-'], ['Contrast needed', first.contrast || '-'], ['Pregnancy status', first.pregnant || '-'], ['Allergy (contrast / drugs)', first.allergy || 'None stated'], ['Implants / pacemaker', first.implants || 'None stated']]); }

  section(`${isLab ? '4' : '5'}. ${isLab ? 'Tests Requested' : 'Studies Requested'}`);
  const cols: [string, number][] = isLab ? [['#', 8], ['Test', 78], ['Specimen', 50], ['Fasting', 22], ['Collection', 24]] : [['#', 8], ['Study', 100], ['Region', 50], ['Contrast', 24]];
  doc.setFillColor(244, 246, 247); doc.rect(M, y, R - M, 6, 'F'); doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); let x = M + 1.5; cols.forEach(([hd, w]) => { text(hd, x, y + 4.2); x += w; }); y += 8; doc.setFont('helvetica', 'normal');
  g.tests.filter((t) => t.status !== 'Cancelled').forEach((t, i) => { ensure(8); const cells = isLab ? [String(i + 1), t.testName, t.specimen || '-', t.fasting || '-', t.collectionPoint || '-'] : [String(i + 1), t.testName, t.bodyPart || '-', t.contrast || '-']; x = M + 1.5; cells.forEach((c, j) => { doc.text(doc.splitTextToSize(clean(c), cols[j][1] - 2), x, y); x += cols[j][1]; }); y += 6; doc.setDrawColor(225, 230, 233); doc.line(M, y - 2.5, R, y - 2.5); });
  y += 4;
  section('Instructions to the patient');
  doc.setFontSize(9.5);
  const ins = isLab ? [g.tests.some((t) => t.fasting === 'Yes') ? 'Fasting for 8 to 12 hours is needed for some of these tests. Water is allowed.' : 'No special preparation is needed unless told otherwise.', 'Carry this form and your UHID to the laboratory sample collection counter.', 'Reports are available from the doctor after the result is ready.'] : ['Bring this form, your UHID and any earlier scans or reports.', 'Remove metal objects and jewellery before the scan. Tell the staff about implants or a pacemaker.', first.contrast === 'Yes' ? 'Contrast will be given. Follow the fasting advice of the radiology staff.' : 'No contrast is planned.'];
  ins.forEach((s) => { const ls = doc.splitTextToSize(`- ${clean(s)}`, R - M - 4); ensure(ls.length * 4.6); doc.text(ls, M + 2, y); y += ls.length * 4.6; });
  ensure(34); y = Math.max(y + 8, 240); if (y > 262) { doc.addPage(); y = 30; }
  doc.setDrawColor(...navy); doc.line(R - 62, y + 12, R, y + 12); doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(...navy); text(`Requested by: ${d?.name || ''}`, R, y + 17, { align: 'right' }); doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(30, 30, 30); text('Doctor signature and stamp', R, y + 21.5, { align: 'right' });
  doc.setFont('helvetica', 'italic'); doc.setFontSize(7.5); doc.setTextColor(...grey); doc.text(doc.splitTextToSize('This request is valid only with the signature of the requesting doctor. The department may refuse a test that is incomplete or unsafe.', R - M), M, 287);
  const blob = doc.output('blob') as Blob;
  return { dataUrl: doc.output('datauristring') as string, fileName: `${g.requestNo}-request.pdf`, blob };
}
