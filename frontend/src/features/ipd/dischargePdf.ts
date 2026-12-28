import type { Db } from '@/data/db';
import { deptName, fullName, patientOf, staffName } from '@/data/receptionActions';
import { admissionNoOf, bedStays, bedText } from '@/data/ipd';

const fmt = (d?: string) => { if (!d) return '-'; const x = new Date(String(d).length <= 10 ? `${d}T00:00:00` : String(d)); return Number.isNaN(x.getTime()) ? String(d) : x.toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', ...(String(d).length > 10 ? { hour: '2-digit', minute: '2-digit' } : {}) }); };

/** Discharge summary of one admission as a PDF data URL (built on demand from the saved records). */
export async function buildDischargeSummaryPdf(db: Db, admissionId: string): Promise<{ dataUrl: string; fileName: string }> {
  const a = db.admissions.find((x) => x.id === admissionId); if (!a) throw new Error('Admission not found');
  const reg = db.dischargeRegs.find((r) => r.admissionId === admissionId);
  const p = patientOf(db, a.patientId); const hp = db.hospitalProfile[0];
  const { jsPDF } = await import('jspdf');
  const d = new jsPDF({ unit: 'mm', format: 'a4' }); const W = 210; let y = 14;
  const line = () => { d.setDrawColor(190); d.line(12, y, W - 12, y); y += 4; };
  const head = (t: string) => { if (y > 265) { d.addPage(); y = 16; } d.setFillColor(186, 215, 242); d.rect(12, y - 4, W - 24, 6.5, 'F'); d.setFont('helvetica', 'bold'); d.setFontSize(10); d.setTextColor(13, 59, 110); d.text(t, 14, y + 0.6); d.setTextColor(30); y += 7; };
  const para = (label: string, text?: string) => { if (!text) return; d.setFont('helvetica', 'bold'); d.setFontSize(9); d.text(`${label}:`, 14, y); d.setFont('helvetica', 'normal'); const rows = d.splitTextToSize(String(text), W - 62) as string[]; rows.forEach((r, i) => { if (y > 280) { d.addPage(); y = 16; } d.text(r, 56, y + i * 4.4); }); y += Math.max(1, rows.length) * 4.4 + 1.5; };
  d.setFont('helvetica', 'bold'); d.setFontSize(15); d.setTextColor(13, 59, 110); d.text(String(hp?.name || 'MedixPro Hospital'), W / 2, y, { align: 'center' }); y += 5.5;
  d.setFont('helvetica', 'normal'); d.setFontSize(8.5); d.setTextColor(90); d.text([hp?.address, hp?.city, hp?.phone].filter(Boolean).join(' · ') || 'In-Patient Department', W / 2, y, { align: 'center' }); y += 6;
  d.setFont('helvetica', 'bold'); d.setFontSize(12.5); d.setTextColor(30); d.text('DISCHARGE SUMMARY', W / 2, y, { align: 'center' }); y += 4; line();
  head('Patient and admission');
  para('Patient', `${fullName(p)}  (${p?.uhid || ''})  ${p?.gender || ''}, DOB ${fmt(p?.dob)}`);
  para('Admission No.', `${admissionNoOf(a)}  ·  ${a.admissionType || ''}  ·  payer ${a.payer || p?.payer || '-'} / ${a.billingCategory || '-'}`);
  para('Admitted', `${fmt(a.admittedAt)}  under ${staffName(db, a.doctorId)} (${deptName(db, a.departmentId)})`);
  para('Discharged', reg ? `${fmt(reg.dischargeDate)} ${reg.dischargeTime || ''}  ·  ${reg.dischargeType}  ·  condition: ${reg.condition}` : 'Not discharged yet (draft)');
  para('Bed(s)', bedStays(db, a).map((s) => `${bedText(db, s.bedId)} (${s.days} day${s.days === 1 ? '' : 's'})`).join('; '));
  head('Clinical summary');
  para('Admission reason', a.diagnosis); para('Final diagnosis', reg?.diagnosis || a.dischargeDraft?.diagnosis);
  para('Treatment given', reg?.treatmentSummary || a.dischargeDraft?.treatmentSummary); para('Summary', reg?.summaryNote || a.dischargeDraft?.summary);
  head('Advice on discharge');
  para('Instructions', reg?.instructions || a.dischargeDraft?.instructions); para('Follow-up', reg?.followUpDate ? fmt(reg.followUpDate) : a.dischargeDraft?.followUpDate ? fmt(a.dischargeDraft.followUpDate) : 'As advised');
  head('Bill');
  const cl = reg?.clearances || a.clearances || {};
  // Discharges made while approvals were still recorded keep showing them.
  if (Object.keys(cl).length) para('Clearances', ['doctor', 'nursing', 'pharmacy', 'billing'].map((k) => `${k}: ${cl[k] ? `${cl[k].by}, ${fmt(cl[k].at)}` : 'pending'}`).join('\n'));
  para('Bill', reg ? `room charges Rs. ${reg.roomCharges ?? '-'} · final bill ${reg.finalBill === '' || reg.finalBill === undefined ? '-' : `Rs. ${reg.finalBill}`} · ${reg.billStatus}` : '-');
  y += 10; if (y > 270) { d.addPage(); y = 30; }
  d.setFontSize(9); d.text(`${staffName(db, a.doctorId)}`, W - 14, y, { align: 'right' }); d.setFont('helvetica', 'normal'); d.text('Treating doctor', W - 14, y + 4.5, { align: 'right' });
  d.setFontSize(7.5); d.setTextColor(120); d.text(`Generated ${fmt(new Date().toISOString())} from the hospital records.`, 14, 290);
  return { dataUrl: d.output('datauristring') as string, fileName: `Discharge-${admissionNoOf(a)}.pdf` };
}
