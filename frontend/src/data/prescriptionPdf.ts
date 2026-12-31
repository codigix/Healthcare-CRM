// Builds the standard hospital prescription as a PDF in the browser (jsPDF). Only an approved prescription can be turned into a PDF.
import type { Db, Row } from './db';
import { fileOf } from './files';
import { toast } from '@/lib/toast';
import { ageOf, deptName, fullName } from './receptionActions';
import { diagnosisText, latestVitals, type Dx } from './consultation';

export type PdfFormat = 'a4' | 'compact';
export interface BuiltPdf { dataUrl: string; fileName: string; size: number; blob: Blob }

const fmt = (d?: string) => { if (!d) return '-'; const x = new Date(d.length <= 10 ? `${d}T00:00:00` : d); return Number.isNaN(x.getTime()) ? d : x.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' }); };
const clean = (s: any) => String(s ?? '').replace(/[^\x20-\x7E°±µ]/g, ' ').replace(/\s+/g, ' ').trim();

/** Everything the PDF prints, gathered from the saved records so the PDF always matches the prescription. */
export function prescriptionData(db: Db, rx: Row) {
  const p = db.patients.find((x) => x.id === rx.patientId); const doc = db.staff.find((s) => s.id === rx.doctorId); const enc = db.encounters.find((e) => e.id === rx.encounterId);
  const hosp: Row = db.hospitalProfile[0] || ({} as Row); const v = p ? latestVitals(db, p.id, enc?.appointmentId) : undefined;
  return { hosp, p, doc, enc, v, dx: (enc?.diagnoses || []) as Dx[], items: (rx.items || []) as Row[] };
}

export async function buildPrescriptionPdf(db: Db, rx: Row, format: PdfFormat = 'a4'): Promise<BuiltPdf> {
  if (rx.status === 'Draft' || rx.status === 'Cancelled' || !rx.rxNo) throw new Error('A PDF can only be made from an approved prescription');
  const { jsPDF } = await import('jspdf');
  const d = prescriptionData(db, rx);
  const fileName = `${rx.rxNo}${format === 'compact' ? '-compact' : ''}.pdf`;
  const doc = format === 'a4' ? drawA4(new jsPDF({ unit: 'mm', format: 'a4' }), db, rx, d) : drawCompact(jsPDF, db, rx, d);
  const blob = doc.output('blob') as Blob;
  const dataUrl = doc.output('datauristring') as string;
  return { dataUrl, fileName, size: blob.size, blob };
}

type D = ReturnType<typeof prescriptionData>;

function drawA4(doc: any, db: Db, rx: Row, d: D) {
  const W = 210, M = 14, R = W - M; let y = 14;
  const navy: [number, number, number] = [31, 58, 95]; const teal: [number, number, number] = [165, 240, 236]; const grey: [number, number, number] = [110, 120, 130];
  const text = (s: string, x: number, yy: number, o: any = {}) => doc.text(clean(s), x, yy, o);
  const ensure = (need: number) => { if (y + need > 275) { doc.addPage(); y = 16; } };
  const section = (title: string) => { ensure(14); doc.setFillColor(...teal); doc.rect(M, y, R - M, 6.5, 'F'); doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(...navy); text(title, M + 2, y + 4.6); y += 10; doc.setTextColor(30, 30, 30); };
  const kv = (rows: [string, string][], cols = 2) => {
    const colW = (R - M) / cols; doc.setFontSize(9);
    for (let i = 0; i < rows.length; i += cols) {
      ensure(7);
      for (let c = 0; c < cols && rows[i + c]; c++) { const [k, v] = rows[i + c]; const x = M + c * colW; doc.setFont('helvetica', 'bold'); doc.setTextColor(...grey); text(`${k}:`, x, y); doc.setFont('helvetica', 'normal'); doc.setTextColor(30, 30, 30); const lines = doc.splitTextToSize(clean(v) || '-', colW - 34); doc.text(lines, x + 32, y); }
      y += 5.4;
    } y += 1.5;
  };

  // header
  doc.setFillColor(...navy); doc.rect(0, 0, W, 30, 'F');
  doc.setFillColor(...teal); doc.roundedRect(M, 7, 16, 16, 3, 3, 'F'); doc.setTextColor(...navy); doc.setFont('helvetica', 'bold'); doc.setFontSize(15); text('M', M + 5.6, 18);
  doc.setTextColor(255, 255, 255); doc.setFontSize(17); text(String(d.hosp.name || 'MedixPro Hospital').toUpperCase(), M + 21, 14);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); text([d.hosp.address, d.hosp.city, d.hosp.state, d.hosp.pincode].filter(Boolean).join(', '), M + 21, 19.5); text(`Phone: ${d.hosp.phone || '-'}   Email: ${d.hosp.email || '-'}${d.hosp.website ? `   ${d.hosp.website}` : ''}`, M + 21, 24);
  y = 38; doc.setTextColor(...navy); doc.setFont('helvetica', 'bold'); doc.setFontSize(14); text('MEDICAL PRESCRIPTION', W / 2, y, { align: 'center' }); doc.setFontSize(9); doc.setTextColor(...grey); doc.setFont('helvetica', 'normal'); text('OPD Prescription', W / 2, y + 5, { align: 'center' }); y += 12;
  doc.setTextColor(30, 30, 30); doc.setFont('helvetica', 'bold'); doc.setFontSize(10); text(`Prescription No: ${rx.rxNo}`, M, y); text(`Date: ${fmt(rx.approvedAt || rx.issuedAt)}`, R, y, { align: 'right' }); y += 8;

  section('1. Patient Information');
  kv([['Patient Name', d.p ? fullName(d.p) : '-'], ['UHID', d.p?.uhid || '-'], ['Age / Gender', d.p ? `${ageOf(d.p.dob)} / ${d.p.gender}` : '-'], ['Mobile', d.p?.phone || '-'], ['Blood Group', d.p?.bloodGroup || '-'], ['Consultation ID', d.enc?.encounterNo || '-'],
    ['Doctor', d.doc?.name || '-'], ['Department', deptName(db, d.doc?.departmentId) || '-'], ['Specialisation', d.doc?.specialization || d.doc?.designation || '-'], ['Registration No', rx.registrationNo || d.doc?.registrationNo || 'Not recorded']]);

  section('2. Clinical Information');
  const v = d.v;
  kv([['Chief Complaint', d.enc?.chiefComplaint || '-'], ['Examination', [d.enc?.generalExam, d.enc?.systemicExam, d.enc?.physicalFindings].filter(Boolean).join('. ') || '-'],
    ['BP', v?.bp ? `${v.bp} mmHg` : '-'], ['Pulse', v?.pulse ? `${v.pulse} bpm` : '-'], ['Temperature', v?.temperature ? `${v.temperature} °F` : '-'], ['SpO2', v?.spo2 ? `${v.spo2}%` : '-'], ['Weight', v?.weight ? `${v.weight} kg` : '-'], ['Height', v?.height ? `${v.height} cm` : '-']], 2);

  section('3. Diagnosis');
  doc.setFontSize(9.5); doc.setFont('helvetica', 'normal');
  const dx = d.dx.length ? d.dx : [{ type: 'Primary', name: rx.diagnosis, icd10: '', status: '', notes: '' } as Dx];
  [...dx].sort((a, b) => (a.type === 'Primary' ? -1 : 1) - (b.type === 'Primary' ? -1 : 1)).forEach((x) => { ensure(6); doc.setFont('helvetica', 'bold'); text(`${x.type} Diagnosis:`, M, y); doc.setFont('helvetica', 'normal'); doc.text(doc.splitTextToSize(clean(`${x.name}${x.icd10 ? `   ICD-10: ${x.icd10}` : ''}${x.status ? `   (${x.status})` : ''}`), R - M - 38), M + 36, y); y += 5.5; });
  y += 2;

  section('4. Medication');
  doc.setFont('helvetica', 'bold'); doc.setFontSize(20); doc.setTextColor(...navy); text('Rx', M, y + 2); doc.setTextColor(30, 30, 30); y += 6;
  const cols = [['#', 7], ['Medicine', 50], ['Dosage', 20], ['Route', 16], ['Frequency', 28], ['Days', 11], ['Qty', 11], ['Instructions', 39]] as [string, number][];
  const head = () => { ensure(12); doc.setFillColor(244, 246, 247); doc.rect(M, y, R - M, 6, 'F'); doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); let x = M + 1.5; cols.forEach(([h, w]) => { text(h, x, y + 4.2); x += w; }); y += 8; };
  head(); doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5);
  d.items.forEach((m, i) => {
    const cells = [String(i + 1), `${m.medicine}${m.generic ? ` (${m.generic})` : ''}${m.strength ? ` ${m.strength}` : ''}`, m.dosage, m.route, m.frequency, String(m.duration), String(m.quantity), [m.food, m.notes, Number(m.refills) > 0 ? `Refills: ${m.refills}` : ''].filter(Boolean).join('. ')];
    const wrapped = cells.map((c, j) => doc.splitTextToSize(clean(c) || '-', cols[j][1] - 2)); const lines = Math.max(...wrapped.map((w: string[]) => w.length));
    ensure(lines * 4 + 4); if (y > 268) head();
    let x = M + 1.5; wrapped.forEach((w: string[], j: number) => { doc.text(w, x, y); x += cols[j][1]; });
    y += lines * 4 + 1.5; doc.setDrawColor(225, 230, 233); doc.line(M, y - 2.2, R, y - 2.2);
  });
  y += 2;

  section('5. General Instructions');
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5);
  const ins = [...(rx.advice ? [rx.advice] : []), "Take medicines as prescribed.", "Follow the doctor's dietary advice.", 'Return for review if symptoms persist or worsen.'];
  ins.forEach((s) => { const ls = doc.splitTextToSize(`- ${clean(s)}`, R - M - 4); ensure(ls.length * 4.6 + 1); doc.text(ls, M + 2, y); y += ls.length * 4.6; }); y += 2;

  section('6. Investigation Advice');
  const adv = rx.investigationAdvice ? [rx.investigationAdvice] : []; const ordered = db.diagnosticOrders.filter((o) => o.appointmentId === rx.appointmentId && o.patientId === rx.patientId);
  const lab = ordered.filter((o) => o.category === 'Laboratory').map((o) => o.testName).join(', '); const rad = ordered.filter((o) => o.category === 'Radiology').map((o) => o.testName).join(', ');
  [`Laboratory Tests: ${lab || 'If required'}`, `Radiology: ${rad || 'If required'}`, ...adv].forEach((s) => { const ls = doc.splitTextToSize(`- ${clean(s)}`, R - M - 4); ensure(ls.length * 4.6 + 1); doc.text(ls, M + 2, y); y += ls.length * 4.6; }); y += 2;

  section('7. Follow-up');
  kv([['Follow-up Date', rx.followUpDate ? fmt(rx.followUpDate) : 'As advised by doctor'], ['Review Instructions', rx.followUpDate ? 'Please come on the date shown, earlier if worse.' : 'As advised by doctor']]);

  ensure(46); y = Math.max(y + 4, 232); if (y > 262) { doc.addPage(); y = 30; }
  doc.setDrawColor(...navy); doc.line(R - 62, y + 14, R, y + 14);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(...navy); text(`Digitally signed: ${rx.signedBy || d.doc?.name || ''}`, R, y + 19, { align: 'right' });
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(30, 30, 30); text(`Registration No: ${rx.registrationNo || d.doc?.registrationNo || 'Not recorded'}`, R, y + 24, { align: 'right' }); text(`Signed on ${fmt(rx.approvedAt)}`, R, y + 28.5, { align: 'right' });
  doc.setDrawColor(...navy); doc.rect(M, y + 4, 56, 24); doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.setTextColor(...navy); text('Prescription Verification', M + 2, y + 9); doc.setFont('courier', 'bold'); doc.setFontSize(12); text(String(rx.verificationCode || ''), M + 2, y + 16); doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(...grey); text(`Quote this code with ${rx.rxNo}`, M + 2, y + 21); text('to verify at the hospital.', M + 2, y + 25);
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) { doc.setPage(i); doc.setFont('helvetica', 'italic'); doc.setFontSize(7.5); doc.setTextColor(...grey); doc.text(doc.splitTextToSize('This prescription is valid only when authenticated by the authorized prescribing doctor. Please consult your doctor before changing any medication.', R - M), M, 287); doc.text(`Page ${i} of ${pages}`, R, 292, { align: 'right' }); }
  return doc;
}

/** Narrow 80 mm print for thermal printers: the same content, one column. */
function drawCompact(JsPDF: any, db: Db, rx: Row, d: D) {
  const W = 80, M = 4; const rows: [string, string, boolean?][] = []; const add = (s: string, bold = false) => rows.push([s, 'n', bold]); const gap = () => rows.push(['', 'g']);
  add(String(d.hosp.name || 'MedixPro Hospital').toUpperCase(), true); add([d.hosp.address, d.hosp.city].filter(Boolean).join(', ')); add(`Ph: ${d.hosp.phone || '-'}`); gap(); add('MEDICAL PRESCRIPTION', true); add(`Rx No: ${rx.rxNo}   Date: ${fmt(rx.approvedAt)}`); gap();
  add(`Patient: ${d.p ? fullName(d.p) : '-'}`, true); add(`UHID: ${d.p?.uhid || '-'}   ${d.p ? `${ageOf(d.p.dob)}/${d.p.gender}` : ''}`); add(`Doctor: ${d.doc?.name || '-'}`); add(`Reg No: ${rx.registrationNo || d.doc?.registrationNo || '-'}`); add(`Encounter: ${d.enc?.encounterNo || '-'}`); gap();
  if (d.v) { add(`BP ${d.v.bp || '-'}  P ${d.v.pulse || '-'}  T ${d.v.temperature || '-'}F  SpO2 ${d.v.spo2 || '-'}%`); gap(); }
  add('Diagnosis:', true); add(diagnosisText(d.dx.length ? d.dx : [{ type: 'Primary', name: rx.diagnosis, icd10: '', status: '', notes: '' }])); gap(); add('Rx', true);
  d.items.forEach((m, i) => { add(`${i + 1}. ${m.medicine}${m.strength ? ` ${m.strength}` : ''}`, true); add(`   ${m.dosage}, ${m.frequency}, ${m.duration} day(s), Qty ${m.quantity}`); const x = [m.route, m.food, m.notes].filter(Boolean).join(', '); if (x) add(`   ${x}`); });
  gap(); if (rx.advice) { add('Advice:', true); add(rx.advice); gap(); } if (rx.investigationAdvice) { add('Investigations:', true); add(rx.investigationAdvice); gap(); }
  add(`Follow-up: ${rx.followUpDate ? fmt(rx.followUpDate) : 'As advised'}`); gap(); add(`Digitally signed: ${rx.signedBy || d.doc?.name || ''}`, true); add(`Verify code: ${rx.verificationCode || ''}`);
  const probe = new JsPDF({ unit: 'mm', format: [W, 400] }); probe.setFontSize(8);
  const lines: { t: string; b: boolean }[] = []; rows.forEach(([s, k, b]) => { if (k === 'g') lines.push({ t: '', b: false }); else probe.splitTextToSize(clean(s), W - 2 * M).forEach((l: string) => lines.push({ t: l, b: !!b })); });
  const H = Math.max(60, lines.length * 3.6 + 12); const doc = new JsPDF({ unit: 'mm', format: [W, H] }); doc.setFontSize(8); let y = 7;
  lines.forEach((l) => { doc.setFont('helvetica', l.b ? 'bold' : 'normal'); doc.text(l.t, M, y); y += 3.6; });
  return doc;
}

const blobOf = (dataUrl: string) => fileOf(dataUrl).then(fetch).then((r) => r.blob());
const failed = (e: any) => toast.error(`The file could not be opened. ${e?.message || ''}`);
/** Opens a stored or fresh PDF or image in a new tab. The tab is opened at once: after the download the browser would block it. */
export function viewPdf(dataUrl: string) {
  const tab = window.open('', '_blank');
  blobOf(dataUrl).then((b) => { const url = URL.createObjectURL(b); if (tab) tab.location.href = url; else window.open(url, '_blank'); }).catch((e) => { tab?.close(); failed(e); });
}
export function downloadPdf(dataUrl: string, fileName: string) { fileOf(dataUrl).then((d) => { const a = document.createElement('a'); a.href = d; a.download = fileName; document.body.appendChild(a); a.click(); a.remove(); }).catch(failed); }
/** Sends the PDF to the printer through a hidden frame. */
export function printPdf(dataUrl: string) {
  blobOf(dataUrl).then((b) => {
    const url = URL.createObjectURL(b); const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'; f.src = url; document.body.appendChild(f);
    f.onload = () => { try { f.contentWindow?.focus(); f.contentWindow?.print(); } catch { window.open(url, '_blank'); } setTimeout(() => { f.remove(); URL.revokeObjectURL(url); }, 60000); };
  }).catch(failed);
}
