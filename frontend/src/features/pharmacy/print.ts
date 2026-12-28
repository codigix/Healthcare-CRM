/** Pharmacy print layouts (A4): bills, dispensing slips, returns, registers. Same layout as the Inventory documents. */
import { type Db } from '@/data/db';
import { type PRec } from '@/data/pharmacy/store';
import { doctorName, patientName } from '@/data/pharmacy/engine';

const esc = (s: any) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));
const money = (n: any) => `Rs. ${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const day = (s?: string) => (s ? new Date(s.length === 10 ? `${s}T00:00:00` : s).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '-');

export function printPh(o: { title: string; no: string; status?: string; meta: [string, any][]; columns: string[]; rows: any[][]; totals?: [string, any][]; notes?: string; signs?: string[]; landscape?: boolean }) {
  const w = window.open('', '_blank', 'width=960,height=720');
  if (!w) { alert('Allow pop-ups to print.'); return; }
  w.document.write(`<!DOCTYPE html><html><head><title>${esc(o.title)} ${esc(o.no)}</title><style>
@page{size:A4 ${o.landscape ? 'landscape' : 'portrait'};margin:14mm}body{font-family:Arial,sans-serif;font-size:12px;color:#222;margin:20px}h1{font-size:18px;margin:0;color:#0d3b6e}
.top{display:flex;justify-content:space-between;border-bottom:2px solid #0d3b6e;padding-bottom:8px;margin-bottom:12px}.meta{display:grid;grid-template-columns:repeat(3,1fr);gap:4px 18px;margin-bottom:12px}
.meta div span{color:#666;display:block;font-size:10.5px}table{width:100%;border-collapse:collapse;margin-top:6px}th{background:#e3edf7;text-align:left}th,td{border:1px solid #b8c6d6;padding:5px 6px;font-size:11.5px}
.tot{margin-left:auto;width:320px;margin-top:8px}.tot td:last-child{text-align:right;font-weight:bold}.signs{display:flex;justify-content:space-between;margin-top:56px}.signs div{border-top:1px solid #333;width:30%;text-align:center;padding-top:4px}
.notes{margin-top:10px;font-size:11px;color:#444;white-space:pre-wrap}@media print{button{display:none}}</style></head><body>
<div class="top"><div><h1>MedixPro Hospital</h1><div>Pharmacy Department · Drug Licence on display</div></div><div style="text-align:right"><h1>${esc(o.title)}</h1><div><b>${esc(o.no)}</b>${o.status ? ` · ${esc(o.status)}` : ''}</div></div></div>
<div class="meta">${o.meta.map(([k, v]) => `<div><span>${esc(k)}</span>${esc(v || '-')}</div>`).join('')}</div>
<table><thead><tr>${o.columns.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${o.rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>
${o.totals ? `<table class="tot">${o.totals.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</table>` : ''}
${o.notes ? `<div class="notes">${esc(o.notes)}</div>` : ''}<div class="signs">${(o.signs || ['Prepared by', 'Checked by (Pharmacist)', 'Received by']).map((s) => `<div>${esc(s)}</div>`).join('')}</div>
<p style="margin-top:20px;font-size:10px;color:#888">Printed ${esc(new Date().toLocaleString('en-GB'))}</p><button onclick="window.print()">Print</button></body></html>`);
  w.document.close(); w.focus(); setTimeout(() => w.print(), 300);
}

export function printBill(db: Db, b: PRec) {
  printPh({
    title: 'PHARMACY BILL', no: b.no, status: b.status,
    meta: [['Bill Date', day(b.date)], ['Patient', patientName(db, b.patientId)], ['Patient Type', `${b.patientType}${b.admissionNo ? ` · ${b.admissionNo}` : ''}`], ['Prescription', b.rxNo], ['Doctor', doctorName(db, b.doctorId)], ['Dispensing No.', b.dispenseNo]],
    columns: ['#', 'Medicine', 'Batch', 'Expiry', 'Qty', 'Rate', 'GST %', 'Taxable', 'GST', 'Amount'],
    rows: b.lines.map((l: PRec, i: number) => [i + 1, `${l.medicine}${l.schedule ? ` (${l.schedule})` : ''}`, l.batches.map((x: PRec) => `${x.batchNo} × ${x.qty}`).join(', '), l.batches.map((x: PRec) => day(x.expiryDate)).join(', '), l.qty, money(l.unitPrice), l.gstPct, money(l.taxable), money(l.gst), money(l.amount)]),
    totals: [['Gross (GST incl.)', money(b.gross)], ...(b.discount ? [[`Discount (${b.discountPct}%)`, `- ${money(b.discount)}`] as [string, any]] : []), ['Net Amount', money(b.net)], ...(b.returned ? [['Returned', `- ${money(b.returned)}`] as [string, any]] : []), ['Paid', money(b.paid)], ...(b.refunded ? [['Refunded', money(b.refunded)] as [string, any]] : []), [b.status.startsWith('Posted to') ? b.status : 'Balance Due', money(b.status.startsWith('Posted to') ? b.postedAmount : b.balance)]],
    notes: b.hospitalPaid ? `Paid with hospital bill ${b.hospitalNo}: ${money(b.hospitalPaid)}` : b.payments.length ? `Payments: ${b.payments.map((p: PRec) => `${p.mode} ${money(p.amount)}${p.ref ? ` (${p.ref})` : ''} on ${day(p.at)}`).join('; ')}` : '',
    signs: ['Billed by', 'Pharmacist', 'Patient / Attendant'],
  });
}

export function printDispense(db: Db, d: PRec) {
  printPh({
    title: 'DISPENSING SLIP', no: d.no, status: d.orderStatus,
    meta: [['Date', day(d.at)], ['Patient', patientName(db, d.patientId)], ['Prescription', d.rxNo], ['Prescriber', `${d.prescriber}${d.registrationNo ? ` · Reg. ${d.registrationNo}` : ''}`], ['Bill', d.billNo], ['Dispensed by', d.by]],
    columns: ['#', 'Medicine', 'Schedule', 'Batch / Expiry', 'Qty', 'ID verified'],
    rows: d.lines.map((l: PRec, i: number) => [i + 1, l.medicine, l.schedule || '-', l.batches.map((x: PRec) => `${x.batchNo} (${day(x.expiryDate)}) × ${x.qty}`).join(', '), l.qty, l.cd ? `${l.cd.idProof} ${l.cd.idNumber}${l.cd.witness ? ` · witness ${l.cd.witness}` : ''}` : '-']),
    notes: d.counselling ? `Counselling: ${d.counselling}` : '',
    signs: ['Dispensed by', 'Checked by', 'Received by'],
  });
}

/** Copy of a prescription entered in the pharmacy (no doctor-signed PDF exists for it). */
export function printPrescription(db: Db, rx: Record<string, any>) {
  const p = db.patients.find((x) => x.id === rx.patientId);
  const age = p?.dob ? `${Math.max(0, new Date().getFullYear() - new Date(p.dob).getFullYear())} y` : '-';
  printPh({
    title: 'PRESCRIPTION', no: rx.rxNo, status: rx.source || 'Entered in the pharmacy',
    meta: [['Patient', patientName(db, rx.patientId)], ['Age / Gender', `${age} / ${p?.gender || '-'}`], ['Prescription Date', day(rx.writtenOn || rx.issuedAt)], ['Prescribed by', `${doctorName(db, rx.doctorId)}${rx.registrationNo ? ` · Reg. ${rx.registrationNo}` : ''}`], ['Diagnosis', rx.diagnosis || '-'], ['Entered by', rx.enteredBy || '-']],
    columns: ['#', 'Medicine', 'Dosage', 'Frequency', 'Days', 'Route', 'Qty', 'Instructions'],
    rows: (rx.items || []).map((m: Record<string, any>, i: number) => [i + 1, `${m.medicine}${m.strength ? ` ${m.strength}` : ''}`, m.dosage, m.frequency, m.duration, m.route, m.quantity, [m.food, m.notes].filter(Boolean).join('. ') || '-']),
    notes: rx.notes ? `Notes: ${rx.notes}` : '',
    signs: ['Prescriber', 'Pharmacist'],
  });
}
