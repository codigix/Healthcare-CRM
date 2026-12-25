import PDFDocument from 'pdfkit';
import type { Writable } from 'stream';
import type { MedicineLine } from './invoice.service';

const DARK = '#13141b', GREEN = '#1abc9c', GREY = '#4b5563', LINE = '#e5e7eb';
const LEFT = 50, RIGHT = 562, PAGE_END = 660;
const money = (amount: number) => `INR ${amount.toFixed(2)}`;

export function writeInvoicePdf(invoice: any, reference: string, lines: MedicineLine[], out: Writable) {
  const doc = new PDFDocument({ margin: 50 });
  doc.pipe(out);
  const amount = Number(invoice.amount);
  const paid = String(invoice.status).toUpperCase() === 'PAID';
  const rule = (y: number) => doc.moveTo(LEFT, y).lineTo(RIGHT, y).strokeColor(LINE).stroke();
  const row = (y: number, name: string, usage: string, quantity: string, total: string) => {
    doc.fontSize(9).fillColor(GREY).text(name, LEFT, y, { width: 190 }).text(usage, 250, y, { width: 130 })
      .text(quantity, 390, y, { width: 50, align: 'right' });
    doc.fontSize(10).fillColor(DARK).text(total, 480, y, { width: 80, align: 'right' });
  };

  doc.rect(0, 0, doc.page.width, 110).fill(DARK);
  doc.fillColor(GREEN).fontSize(24).text('MedixPro Medical CRM', LEFT, 30);
  doc.fillColor('#ffffff').fontSize(10).text('Advanced Healthcare & Pharmacy Billing Systems', LEFT, 60);
  doc.fillColor(GREEN).fontSize(16).text('PHARMACY INVOICE', 350, 35, { align: 'right' });

  doc.fillColor('#333333').fontSize(10)
    .text(`Receipt ID: ${invoice.id.toUpperCase()}`, LEFT, 135, { width: 290 })
    .text(`Billing Date: ${new Date(invoice.date || invoice.createdAt).toLocaleDateString()}`, LEFT, 150)
    .text(`Prescription Ref: ${reference}`, LEFT, 165)
    .text('Payment Status: ', LEFT, 180, { continued: true })
    .fillColor(paid ? '#15803d' : '#b45309').text(paid ? 'PAID (CONFIRMED)' : 'PENDING (DEFERRED LEDGER)');
  doc.fillColor('#333333')
    .text('Bill To (Outpatient/Inpatient):', 350, 135, { underline: true })
    .text(`Patient Name: ${invoice.patientName || 'Walk-In Patient'}`, 350, 150)
    .text(`Phone Contact: ${invoice.patientPhone || 'N/A'}`, 350, 165)
    .text(`Address Line: ${invoice.patientAddress || 'No Address Recorded'}`, 350, 180);

  rule(210);
  doc.fillColor(DARK).text('Dispensation Itemized Medicines', LEFT, 230).text('Dosage / Instructions', 250, 230)
    .text('Qty', 390, 230, { width: 50, align: 'right' }).text('Total Price', 480, 230, { width: 80, align: 'right' });
  rule(250);

  let y = 270;
  if (lines.length) {
    for (const line of lines) {
      if (y > PAGE_END) { doc.addPage(); y = 50; }
      row(y, line.name, line.usage, String(line.quantity), money(line.total));
      y += 24;
    }
  } else {
    row(y, invoice.notes || 'Dispensed Pharmacy Prescription Medications', '', '1', money(amount));
    y += 40;
  }
  if (y > PAGE_END - 110) { doc.addPage(); y = 50; }
  rule(y);
  doc.fontSize(11).fillColor(DARK).text('Pharmacy Billing Ledger Summary:', LEFT, y + 20);
  doc.fontSize(9).fillColor(GREY);
  [['Total Bill Gross Amount:', amount], ['Total Amount Settled (Paid):', paid ? amount : 0], ['Remaining Balance Due:', paid ? 0 : amount]]
    .forEach(([label, value], i) => doc.text(label as string, LEFT, y + 45 + i * 20).text(money(value as number), 200, y + 45 + i * 20));

  rule(680);
  doc.fontSize(8).fillColor('#9ca3af').text('MedixPro Medical Admin Dashboard - Automated Invoicing Module', LEFT, 695, { align: 'center' })
    .text('This is a computer-generated pharmacy receipt and does not require a physical signature.', LEFT, 710, { align: 'center' });
  doc.end();
}
