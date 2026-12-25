import { randomInt } from 'crypto';
import { insert, one, rows, run, transaction, type Db } from '../config/database';
import { badRequest, notFound } from '../utils/http';

const TABLE = 'pharmacy_refill_requests';

export const list = async () => ({ success: true, refills: await rows(`SELECT * FROM ${TABLE} ORDER BY createdAt DESC`) });

export async function create(body: any = {}) {
  const quantityRequested = Number(body.quantityRequested);
  if (!body.medicineName || !body.quantityRequested) throw badRequest('Medicine name and quantity are required');
  if (!Number.isInteger(quantityRequested) || quantityRequested <= 0) throw badRequest('Quantity must be a positive whole number');
  for (let attempt = 1; ; attempt++) {
    const id = `REQ-RF${randomInt(1000, 10_000)}`;
    try {
      await insert(TABLE, { id, medicineName: body.medicineName, quantityRequested, status: 'Pending', notes: body.notes || '' });
      return { success: true, refill: await one(`SELECT * FROM ${TABLE} WHERE id = ?`, [id]) };
    } catch (error: any) {
      if (error?.code !== 'ER_DUP_ENTRY' || attempt === 5) throw error;
    }
  }
}

const findByName = (table: string, name: string, db: Db) =>
  one('SELECT * FROM ?? WHERE name LIKE ? ORDER BY name = ? DESC LIMIT 1 FOR UPDATE', [table, `%${name}%`, name], db);

/** Completing a request moves the stock from the central store to the pharmacy. */
async function moveStock({ medicineName, quantityRequested }: any, db: Db) {
  const quantity = Number(quantityRequested);
  const item = await findByName('inventory_items', medicineName, db);
  if (item && item.initialQuantity < quantity) {
    throw badRequest(`Insufficient inventory stock to complete transfer. Required: ${quantity}, Available: ${item.initialQuantity}`);
  }
  const medicine = await findByName('medicines', medicineName, db);
  const now = new Date();
  if (item) await run('UPDATE inventory_items SET initialQuantity = initialQuantity - ?, updatedAt = ? WHERE id = ?', [quantity, now, item.id], db);
  if (medicine) await run('UPDATE medicines SET initialQuantity = initialQuantity + ?, updatedAt = ? WHERE id = ?', [quantity, now, medicine.id], db);
}

export const update = (id: string, body: any = {}) => transaction(async (db) => {
  if (!body.status) throw badRequest('Status is required');
  const request = await one(`SELECT * FROM ${TABLE} WHERE id = ? FOR UPDATE`, [id], db);
  if (!request) throw notFound('Refill request not found');
  if (body.status === 'Completed' && request.status !== 'Completed') await moveStock(request, db);
  await run(`UPDATE ${TABLE} SET ? WHERE id = ?`, [{ status: body.status, ...(body.notes !== undefined ? { notes: body.notes } : {}) }, id], db);
  return { success: true, refill: await one(`SELECT * FROM ${TABLE} WHERE id = ?`, [id], db) };
});
