import { one, rows } from '../config/database';
import { notFound, paging, type Query } from '../utils/http';
import { Where } from '../utils/where';
import { createCrud } from './crud.service';

const crud = createCrud({
  table: 'invoices', label: 'Invoice', listKey: 'invoices',
  fields: {
    patientId: { createOnly: true }, amount: { type: 'number' }, status: { keepOnEmpty: true, default: 'pending' },
    dueDate: { type: 'date', keepOnEmpty: true }, notes: {},
  },
  required: ['patientId', 'amount'], deleteIsForgiving: true,
});
export const { create, update, remove } = crud;

const JOINED = `SELECT i.*, p.name patientName, p.phone patientPhone, p.email patientEmail, p.address patientAddress, p.bloodGroup patientBloodGroup
  FROM invoices i LEFT JOIN patients p ON p.id = i.patientId`;

export async function list(query: Query) {
  const { page, limit, offset } = paging(query);
  const where = new Where().equals('i.status', query.status).equals('i.patientId', query.patientId);
  const [invoices, count] = await Promise.all([
    rows(`${JOINED} ${where} ORDER BY i.createdAt DESC LIMIT ? OFFSET ?`, [...where.params, limit, offset]),
    one(`SELECT COUNT(*) total FROM invoices i ${where}`, where.params),
  ]);
  return {
    invoices: invoices.map(({ patientEmail: _email, patientAddress: _address, ...i }) => ({
      ...i, patient: { name: i.patientName || 'Patient Walk-In', phone: i.patientPhone, bloodGroup: i.patientBloodGroup },
    })),
    total: count.total, page, limit,
  };
}

export async function get(id: string) {
  const invoice = await one(`${JOINED} WHERE i.id = ?`, [id]);
  if (!invoice) throw notFound('Invoice not found');
  const { patientBloodGroup: _bloodGroup, ...i } = invoice;
  return { ...i, patient: { name: i.patientName || 'Patient Walk-In', phone: i.patientPhone, email: i.patientEmail, address: i.patientAddress } };
}

export interface MedicineLine { name: string; usage: string; quantity: number; total: number }

/** A pharmacy invoice names its prescription in the notes as RX-<start of the id>; its medicines are priced from the current list. */
export async function prescriptionLines(invoice: any): Promise<{ reference: string; lines: MedicineLine[] }> {
  const shortId = invoice.notes?.match(/RX-([A-F0-9]+)/i)?.[1];
  if (!shortId) return { reference: 'N/A', lines: [] };
  const reference = `RX-${shortId.toUpperCase()}`;
  const prescription = await one('SELECT medications FROM prescriptions WHERE patientId = ? AND id LIKE ? LIMIT 1', [invoice.patientId, `${shortId}%`]);
  let medicines: any[] = [];
  try { medicines = JSON.parse(prescription?.medications ?? '[]'); } catch { /* typed as free text: nothing to itemise */ }
  if (!Array.isArray(medicines)) medicines = [];
  const lines = await Promise.all(medicines.map(async (m) => {
    const price = await one('SELECT sellingPrice, taxRate FROM medicines WHERE LOWER(TRIM(name)) = LOWER(TRIM(?)) LIMIT 1', [m.name ?? '']);
    const quantity = parseInt(String(m.qty || m.quantity || 1).replace(/[^0-9]/g, ''), 10) || 1;
    const unit = price ? Number(price.sellingPrice) * (1 + Number(price.taxRate) / 100) : 0;
    return { name: String(m.name ?? ''), usage: m.instructions || m.dosage || 'None', quantity, total: unit * quantity };
  }));
  return { reference, lines };
}
