/** Finance print layouts (A4): tax invoices, money receipts, claim forms, vouchers and statements. */
import { type Db } from '@/data/db';
import { type FRec } from '@/data/finance/store';
import { patientName } from '@/data/finance/engine';

const esc = (s: any) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));
const money = (n: any) => `Rs. ${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const day = (s?: string) => (s ? new Date(s.length === 10 ? `${s}T00:00:00` : s).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '-');

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
const under100 = (n: number): string => (n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ''}`);
/** Amount in words, Indian system, as a receipt must show it. */
export function inWords(amount: any): string {
  let n = Math.floor(Math.abs(Number(amount) || 0));
  const paise = Math.round((Math.abs(Number(amount) || 0) - n) * 100);
  if (!n && !paise) return 'Zero only';
  const parts: string[] = [];
  const chunk = (div: number, label: string) => { const q = Math.floor(n / div); if (q) { parts.push(`${under100(q)} ${label}`); n -= q * div; } };
  chunk(10000000, 'Crore'); chunk(100000, 'Lakh'); chunk(1000, 'Thousand'); chunk(100, 'Hundred');
  if (n) parts.push(under100(n));
  return `${parts.join(' ')}${paise ? ` and ${under100(paise)} Paise` : ''} only`.replace(/\s+/g, ' ').trim();
}

export function printFin(o: { title: string; no: string; status?: string; meta: [string, any][]; columns: string[]; rows: any[][]; totals?: [string, any][]; notes?: string; signs?: string[]; landscape?: boolean }) {
  const w = window.open('', '_blank', 'width=960,height=720');
  if (!w) { alert('Allow pop-ups to print.'); return; }
  w.document.write(`<!DOCTYPE html><html><head><title>${esc(o.title)} ${esc(o.no)}</title><style>
@page{size:A4 ${o.landscape ? 'landscape' : 'portrait'};margin:14mm}body{font-family:Arial,sans-serif;font-size:12px;color:#222;margin:20px}h1{font-size:18px;margin:0;color:#0d3b6e}
.top{display:flex;justify-content:space-between;border-bottom:2px solid #0d3b6e;padding-bottom:8px;margin-bottom:12px}.meta{display:grid;grid-template-columns:repeat(3,1fr);gap:4px 18px;margin-bottom:12px}
.meta div span{color:#666;display:block;font-size:10.5px}table{width:100%;border-collapse:collapse;margin-top:6px}th{background:#e3edf7;text-align:left}th,td{border:1px solid #b8c6d6;padding:5px 6px;font-size:11.5px}
.tot{margin-left:auto;width:340px;margin-top:8px}.tot td:last-child{text-align:right;font-weight:bold}.signs{display:flex;justify-content:space-between;margin-top:56px}.signs div{border-top:1px solid #333;width:30%;text-align:center;padding-top:4px}
.notes{margin-top:10px;font-size:11px;color:#444;white-space:pre-wrap}@media print{button{display:none}}</style></head><body>
<div class="top"><div><h1>MedixPro Hospital</h1><div>Billing &amp; Accounts Department · GSTIN 27AAAAA0000A1Z5</div></div><div style="text-align:right"><h1>${esc(o.title)}</h1><div><b>${esc(o.no)}</b>${o.status ? ` · ${esc(o.status)}` : ''}</div></div></div>
<div class="meta">${o.meta.map(([k, v]) => `<div><span>${esc(k)}</span>${esc(v === 0 ? '0' : v || '-')}</div>`).join('')}</div>
<table><thead><tr>${o.columns.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${o.rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>
${o.totals ? `<table class="tot">${o.totals.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</table>` : ''}
${o.notes ? `<div class="notes">${esc(o.notes)}</div>` : ''}<div class="signs">${(o.signs || ['Prepared by', 'Checked by', 'Authorised signatory']).map((s) => `<div>${esc(s)}</div>`).join('')}</div>
<p style="margin-top:20px;font-size:10px;color:#888">Printed ${esc(new Date().toLocaleString('en-GB'))} · This is a computer-generated document.</p><button onclick="window.print()">Print</button></body></html>`);
  w.document.close(); w.focus(); setTimeout(() => w.print(), 300);
}

/** The patient's tax invoice (or the draft bill, when it is not final yet). */
export function printInvoice(db: Db, b: FRec) {
  const payer = b.payerType === 'Insurance / TPA' ? `${b.payerType} · ${b.insurer}${b.tpa ? ` / ${b.tpa}` : ''} · Policy ${b.policyNo}` : b.payerType === 'Corporate' ? `${b.payerType} · ${b.corporate}` : b.payerType;
  printFin({
    title: b.status === 'Draft' ? `${b.type} BILL (DRAFT)` : `${b.type} TAX INVOICE`, no: b.invoiceNo || b.no, status: b.status,
    meta: [['Bill No.', b.no], ['Bill Date', day(b.date)], ['Patient', patientName(db, b.patientId)], ['Payer', payer], ['Prepared by', b.createdBy], ['Status', b.status]],
    columns: ['#', 'Particulars', 'Category', 'Qty', 'Rate', 'Gross', 'Discount', 'Taxable', 'GST %', 'GST', 'Amount'],
    rows: b.lines.map((l: FRec, i: number) => [i + 1, l.name + (l.notes ? ` (${l.notes})` : ''), l.category, l.qty, money(l.rate), money(l.gross), money(l.discount), money(l.taxable), l.gstPct, money(l.gst), money(l.amount)]),
    totals: [
      ['Gross Amount', money(b.gross)],
      ...(b.discount ? [[`Discount (${b.discountPct}%)`, `- ${money(b.discount)}`] as [string, any]] : []),
      ['Taxable Value', money(b.taxable)], ['GST', money(b.tax)], ['Net Payable', money(b.net)],
      ['Received', money(b.paid)], ...(b.refunded ? [['Refunded', money(b.refunded)] as [string, any]] : []), ['Balance Due', money(b.balance)],
    ],
    notes: [`Amount in words: ${inWords(b.net)}.`, b.discountReason ? `Discount: ${b.discountReason}.` : '', b.notes || '',
      b.payments?.length ? `Receipts: ${b.payments.map((p: FRec) => `${p.receiptNo} ${p.mode} ${money(p.amount)} on ${day(p.date)}`).join('; ')}` : '',
      'Healthcare services by a clinical establishment are exempt from GST; GST is charged only where shown above.'].filter(Boolean).join('\n'),
    signs: ['Billed by', 'Accounts', 'Patient / Attendant'],
  });
}

/** Money receipt for one payment, advance or refund. */
export function printReceipt(db: Db, p: FRec) {
  const refund = Number(p.amount) < 0;
  printFin({
    title: refund ? 'REFUND VOUCHER' : 'MONEY RECEIPT', no: p.no, status: p.kind,
    meta: [['Date', day(p.date)], ['Received from', p.patientId ? patientName(db, p.patientId) : p.party || '-'], ['Against', p.billNo || p.advanceNo || p.refundNo || p.vendorBillNo || p.expenseNo || '-'],
      ['Mode', p.mode], ['Reference', p.ref], ['Account', p.accountName]],
    columns: ['Particulars', 'Reference', 'Mode', 'Amount'],
    rows: [[p.remarks || p.kind, p.ref || '-', p.mode, money(Math.abs(p.amount))]],
    totals: [[refund ? 'Amount paid out' : 'Amount received', money(Math.abs(p.amount))]],
    notes: `Amount in words: ${inWords(Math.abs(p.amount))}.\nReceived by ${p.by}.`,
    signs: [refund ? 'Paid by (Cashier)' : 'Received by (Cashier)', 'Accounts', refund ? 'Received by' : 'Payer'],
  });
}
