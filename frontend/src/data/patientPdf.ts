// Printable patient documents built in the browser with jsPDF: the Registration OPD Card (with barcode) and the Patient Information sheet.
import type { Db } from './db';
import { ageParts } from '@/features/reception/RegistrationForm';

export interface BuiltDoc { dataUrl: string; fileName: string; blob: Blob }
type P = Record<string, any>;

const clean = (s: any) => String(s ?? '').replace(/[^\x20-\x7E°]/g, ' ').replace(/\s+/g, ' ').trim();
const fmt = (d?: string) => { if (!d) return '-'; const x = new Date(d.length <= 10 ? `${d}T00:00:00` : d); return Number.isNaN(x.getTime()) ? d : x.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' }); };
const fullName = (p: P) => [p.title, p.firstName, p.middleName, p.lastName].filter(Boolean).join(' ');
const ageText = (p: P) => { const a = ageParts(p.dob); return a ? `${a.y} years ${a.m} months ${a.d} days` : '-'; };

// ---- Code 39 barcode: n = narrow, w = wide; 9 elements per character, bar and space alternating, starting with a bar
const C39: Record<string, string> = {
  '0': 'nnnwwnwnn', '1': 'wnnwnnnnw', '2': 'nnwwnnnnw', '3': 'wnwwnnnnn', '4': 'nnnwwnnnw', '5': 'wnnwwnnnn', '6': 'nnwwwnnnn', '7': 'nnnwnnwnw', '8': 'wnnwnnwnn', '9': 'nnwwnnwnn',
  A: 'wnnnnwnnw', B: 'nnwnnwnnw', C: 'wnwnnwnnn', D: 'nnnnwwnnw', E: 'wnnnwwnnn', F: 'nnwnwwnnn', G: 'nnnnnwwnw', H: 'wnnnnwwnn', I: 'nnwnnwwnn', J: 'nnnnwwwnn', K: 'wnnnnnnww', L: 'nnwnnnnww', M: 'wnwnnnnwn',
  N: 'nnnnwnnww', O: 'wnnnwnnwn', P: 'nnwnwnnwn', Q: 'nnnnnnwww', R: 'wnnnnnwwn', S: 'nnwnnnwwn', T: 'nnnnwnwwn', U: 'wwnnnnnnw', V: 'nwwnnnnnw', W: 'wwwnnnnnn', X: 'nwnnwnnnw', Y: 'wwnnwnnnn', Z: 'nwwnwnnnn',
  '-': 'nwnnnnwnw', '.': 'wwnnnnwnn', ' ': 'nwwnnnwnn', '*': 'nwnnwnwnn',
};
function barcode(doc: any, value: string, x: number, y: number, width: number, height: number) {
  const text = `*${String(value).toUpperCase().replace(/[^0-9A-Z\-. ]/g, '')}*`;
  const modules = text.length * 13 - 1 + 0; // narrow=1, wide=3: 6 narrow + 3 wide + 1 gap = 6 + 9 + 1 = 16 for each char; computed below
  void modules;
  let total = 0; for (const ch of text) { const p = C39[ch]; if (!p) continue; total += [...p].reduce((n, c) => n + (c === 'w' ? 3 : 1), 0) + 1; }
  const unit = width / Math.max(1, total - 1); let cx = x; doc.setFillColor(0, 0, 0);
  for (const ch of text) { const p = C39[ch]; if (!p) continue; [...p].forEach((c, i) => { const w = (c === 'w' ? 3 : 1) * unit; if (i % 2 === 0) doc.rect(cx, y, w, height, 'F'); cx += w; }); cx += unit; }
}

/** The blue person silhouette shown when a patient has no photo. */
function silhouette(doc: any, x: number, y: number, w: number, h: number) {
  doc.setFillColor(53, 63, 168); doc.circle(x + w / 2, y + h * 0.3, w * 0.22, 'F');
  doc.roundedRect(x + w * 0.16, y + h * 0.55, w * 0.68, h * 0.45, 3, 3, 'F');
}

/** Registration OPD Card: photo, name, registration number, birth date, gender, contact number and a barcode of the registration number. */
export async function buildOpdCardPdf(db: Db, p: P, opts: { unsaved?: boolean } = {}): Promise<BuiltDoc> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: [100, 62], orientation: 'landscape' });
  const h: any = db.hospitalProfile[0] || {};
  doc.setDrawColor(150, 170, 195); doc.rect(1.5, 1.5, 97, 59);
  doc.setFillColor(13, 89, 160); doc.rect(1.5, 1.5, 97, 9, 'F'); doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.text(clean(h.name || 'MedixPro Hospital').toUpperCase(), 50, 7.2, { align: 'center' });
  doc.setTextColor(20, 30, 45); doc.setFontSize(8.5); doc.text('Registration OPD Card', 50, 16.6, { align: 'center' });
  // photo
  if (p.photo && /^data:image\//.test(p.photo)) { try { doc.addImage(p.photo, p.photo.includes('png') ? 'PNG' : 'JPEG', 5, 19, 26, 32); } catch { silhouette(doc, 5, 19, 26, 32); } } else silhouette(doc, 5, 19, 26, 32);
  doc.setDrawColor(200, 208, 218); doc.rect(5, 19, 26, 32);
  const rows: [string, string][] = [['Name', fullName(p).toUpperCase()], ['Reg. No.', String(p.uhid || '')], ['Birth Date', fmt(p.dob)], ['Gender', String(p.gender || '').toUpperCase()], ['Contact No.', String(p.phone || '')]];
  let y = 20.5; rows.forEach(([k, v]) => { doc.setFont('helvetica', 'normal'); doc.setFontSize(6.5); doc.setTextColor(100, 110, 120); doc.text(k, 36, y); doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.setTextColor(20, 30, 45); doc.text(doc.splitTextToSize(clean(v) || '-', 60)[0], 36, y + 3.4); y += 6.7; });
  barcode(doc, String(p.uhid || ''), 36, 54, 54, 4);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(5.5); doc.setTextColor(90, 100, 110); doc.text(clean(p.uhid || ''), 63, 59.8, { align: 'center' });
  if (opts.unsaved) { doc.setTextColor(200, 60, 50); doc.setFont('helvetica', 'bold'); doc.setFontSize(5); doc.text('PREVIEW: number is issued when the patient is saved', 50, 13.3, { align: 'center' }); }
  const blob = doc.output('blob') as Blob;
  return { dataUrl: doc.output('datauristring') as string, fileName: `${clean(p.uhid || 'patient')}-opd-card.pdf`, blob };
}

/** Patient Information: everything recorded at registration, on one A4 page. */
export async function buildPatientInfoPdf(db: Db, p: P, opts: { branchName?: string; unsaved?: boolean } = {}): Promise<BuiltDoc> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4' }); const h: any = db.hospitalProfile[0] || {};
  const W = 210, M = 14, R = W - M; let y = 14;
  const navy: [number, number, number] = [31, 58, 95]; const band: [number, number, number] = [186, 215, 242]; const grey: [number, number, number] = [110, 120, 130];
  const text = (s: string, x: number, yy: number, o: any = {}) => doc.text(clean(s), x, yy, o);
  const ensure = (n: number) => { if (y + n > 280) { doc.addPage(); y = 16; } };
  const section = (t: string) => { ensure(14); doc.setFillColor(...band); doc.rect(M, y, R - M, 6.5, 'F'); doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(...navy); text(t, M + 2, y + 4.6); y += 10; doc.setTextColor(30, 30, 30); };
  const kv = (rows: [string, any][]) => { const colW = (R - M) / 2; doc.setFontSize(9); for (let i = 0; i < rows.length; i += 2) { ensure(7); for (let c = 0; c < 2 && rows[i + c]; c++) { const [k, v] = rows[i + c]; const x = M + c * colW; doc.setFont('helvetica', 'bold'); doc.setTextColor(...grey); text(`${k}:`, x, y); doc.setFont('helvetica', 'normal'); doc.setTextColor(30, 30, 30); doc.text(doc.splitTextToSize(clean(v) || '-', colW - 38), x + 36, y); } y += 5.6; } y += 1.5; };

  doc.setFillColor(...navy); doc.rect(0, 0, W, 26, 'F'); doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(15); text(String(h.name || 'MedixPro Hospital').toUpperCase(), M, 12);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); text([h.address, h.city, h.state].filter(Boolean).join(', '), M, 17.5); text(`Phone: ${h.phone || '-'}   Email: ${h.email || '-'}`, M, 22);
  y = 34; doc.setTextColor(...navy); doc.setFont('helvetica', 'bold'); doc.setFontSize(14); text('PATIENT INFORMATION', W / 2, y, { align: 'center' });
  if (opts.unsaved) { doc.setFontSize(8); doc.setTextColor(200, 60, 50); text('PREVIEW: not saved yet. The registration number is issued when the patient is saved.', W / 2, y + 5, { align: 'center' }); }
  y += 10;
  if (p.photo && /^data:image\//.test(p.photo)) { try { doc.addImage(p.photo, p.photo.includes('png') ? 'PNG' : 'JPEG', R - 28, y, 28, 34); } catch { /* skip the photo */ } doc.setDrawColor(200, 208, 218); doc.rect(R - 28, y, 28, 34); }
  else { silhouette(doc, R - 28, y, 28, 34); doc.setDrawColor(200, 208, 218); doc.rect(R - 28, y, 28, 34); }
  doc.setTextColor(30, 30, 30); doc.setFont('helvetica', 'bold'); doc.setFontSize(13); text(fullName(p), M, y + 6); doc.setFont('helvetica', 'normal'); doc.setFontSize(10); text(`Reg. No.: ${p.uhid || ''}     MRN: ${p.mrn || ''}`, M, y + 13); text(`Registered: ${fmt(p.registeredAt || new Date().toISOString())}`, M, y + 19);
  barcode(doc, String(p.uhid || ''), M, y + 24, 60, 8); y += 40;

  section('Personal Details');
  kv([['Title', p.title], ['First name', p.firstName], ['Middle name', p.middleName], ['Last name', p.lastName], ['Date of birth', fmt(p.dob)], ['Age', ageText(p)], ['Gender', p.gender], ['Blood group', p.bloodGroup], ['Marital status', p.maritalStatus], ['Occupation', p.occupation], ['Education', p.educationLevel], ['Religion', p.religion], ['Language', p.language], ['Citizen', p.nationality], ['Email', p.email], ['New born', p.newBorn === 'Yes' ? 'Yes' : 'No'], ['ID proof', p.idProofType ? `${p.idProofType} ${p.idProofNumber || ''}` : ''], ['File required', p.fileRequired === 'Yes' ? 'Yes' : 'No']]);
  section('Home Address');
  kv([['Address', p.address], ['Suburb', p.suburb], ['City', p.city], ['State', p.state], ['Country', p.country], ['Code', p.pincode], ['Telephone', p.phone], ['Alt. telephone', p.altPhone], ...(p.postalDifferent === 'Yes' ? [['Postal address', p.postalAddress] as [string, any]] : [])]);
  section('Next of Kin');
  kv([['Name', p.emergencyName], ['Relation', p.emergencyRelation], ['Telephone', p.emergencyPhone], ['Address', p.kinAddress], ['Suburb', p.kinSuburb], ['City', p.kinCity], ['Country', p.kinCountry], ['Code', p.kinCode]]);
  section('Payer Information');
  kv([['Payer', p.payer || 'Private Cash'], ['Insurer / company', p.insuranceProvider], ['Policy number', p.policyNumber], ['TPA', p.tpaName], ['Valid till', p.policyValidTill ? fmt(p.policyValidTill) : '']]);
  section('Registration Details');
  kv([['Registration type', p.registrationType], ['Hospital branch', opts.branchName || ''], ['Status', p.status || 'Active'], ['Registered by', p.registeredBy]]);
  doc.setFont('helvetica', 'italic'); doc.setFontSize(7.5); doc.setTextColor(...grey); doc.text(`Printed on ${new Date().toLocaleString('en-GB')}`, M, 289);
  const blob = doc.output('blob') as Blob;
  return { dataUrl: doc.output('datauristring') as string, fileName: `${clean(p.uhid || 'patient')}-information.pdf`, blob };
}

/** Medical certificate (sick leave, fitness ...) issued from the doctor's visit screen. */
export async function buildCertificatePdf(db: Db, p: P, c: { type: string; fromDate: string; toDate: string; remarks: string; issuedAt: string; issuedBy: string; body?: string }, doctorName: string): Promise<BuiltDoc> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4' }); const h: any = db.hospitalProfile[0] || {};
  doc.setFillColor(31, 58, 95); doc.rect(0, 0, 210, 26, 'F'); doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.text(clean(h.name || 'MedixPro Hospital').toUpperCase(), 14, 12);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.text(clean([h.address, h.city, h.state].filter(Boolean).join(', ')), 14, 18); doc.text(clean(`Phone: ${h.phone || '-'}`), 14, 22.5);
  doc.setTextColor(31, 58, 95); doc.setFont('helvetica', 'bold'); doc.setFontSize(16); doc.text(clean(c.type).toUpperCase() + ' CERTIFICATE', 105, 44, { align: 'center' });
  doc.setTextColor(30, 30, 30); doc.setFont('helvetica', 'normal'); doc.setFontSize(11);
  const days = Math.max(1, Math.round((Date.parse(c.toDate) - Date.parse(c.fromDate)) / 86400000) + 1);
  const body = `This is to certify that ${fullName(p)} (Reg. No. ${p.uhid}, ${ageParts(p.dob)?.y ?? ''} years, ${p.gender || ''}) was examined by ${doctorName || 'the undersigned'} and is advised ${c.type.toLowerCase()} for ${days} day${days === 1 ? '' : 's'}, from ${fmt(c.fromDate)} to ${fmt(c.toDate)}.`;
  doc.text(c.body ? c.body.split('\n').flatMap((l) => doc.splitTextToSize(clean(l) || ' ', 180)) : doc.splitTextToSize(clean(body), 180), 15, 62);
  if (c.remarks && !c.body) { doc.setFont('helvetica', 'bold'); doc.text('Remarks:', 15, 92); doc.setFont('helvetica', 'normal'); doc.text(doc.splitTextToSize(clean(c.remarks), 180), 15, 99); }
  doc.setFontSize(9); doc.setTextColor(110, 120, 130); doc.text(`Issued on ${new Date(c.issuedAt).toLocaleDateString('en-GB')}`, 15, 140);
  doc.setTextColor(30, 30, 30); doc.setFontSize(11); doc.line(135, 168, 195, 168); doc.text(clean(doctorName || ''), 165, 175, { align: 'center' }); doc.setFontSize(8.5); doc.text('Signature', 165, 180, { align: 'center' });
  const blob = doc.output('blob') as Blob;
  return { dataUrl: doc.output('datauristring') as string, fileName: `${clean(p.uhid || 'patient')}-certificate.pdf`, blob };
}
