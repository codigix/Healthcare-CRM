import { randomUUID } from 'crypto';
import { insert, one, rows, run, transaction, type Db } from '../config/database';
import { toDate } from '../utils/dates';
import { forCreate, forUpdate, requireFields, type Fields } from '../utils/fields';
import { badRequest, notFound, type Query } from '../utils/http';
import { createCrud } from './crud.service';

const required = { keepOnEmpty: true };
const number = { type: 'number', default: 0 } as const;
const date = { type: 'date', keepOnEmpty: true } as const;
const flag = { type: 'flag' } as const;
const FIELDS: Fields = {
  name: required, genericName: required, category: required, medicineType: required, description: {}, medicineForm: required, manufacturer: required,
  supplier: required, manufacturingDate: date, expiryDate: date, batchNumber: required, dosage: required, sideEffects: {}, precautions: {},
  initialQuantity: number, reorderLevel: number, maximumLevel: number, purchasePrice: number, sellingPrice: number, taxRate: number,
  roomTemperature: flag, frozen: flag, refrigerated: flag, protectFromLight: flag, status: { ...required, default: 'Active' },
};
const FIRST_BATCH = 'INITIAL-BATCH';

const crud = createCrud({
  table: 'medicines', label: 'Medicine', listKey: 'medicines', fields: FIELDS,
  search: ['name', 'genericName', 'category'], filters: ['status', 'category'],
});
export const { get, remove } = crud;
export const list = (query: Query) => crud.list(query);

const duplicateName = (error: any): never => {
  throw error?.code === 'ER_DUP_ENTRY' ? badRequest('Medicine name already exists') : error;
};
const inAYear = () => new Date(Date.now() + 365 * 86_400_000);

interface Batch { batchNumber: string; expiryDate: Date; purchasePrice: number; sellingPrice: number; quantity: number }
const addBatch = (medicineId: string, batch: Batch, db: Db) => {
  const now = new Date();
  return insert('medicine_batches', { id: randomUUID(), medicineId, ...batch, createdAt: now, updatedAt: now }, db);
};
const setBatch = (id: string, changes: Partial<Batch>, db: Db) =>
  run('UPDATE medicine_batches SET ? WHERE id = ?', [{ ...changes, updatedAt: new Date() }, id], db);
const logStock = (medicineId: string, type: string, previousStock: number, newStock: number, notes: string, db: Db) =>
  insert('medicine_stock_transactions', { id: randomUUID(), medicineId, type, quantity: newStock - previousStock, previousStock, newStock, notes, createdAt: new Date() }, db);
const batchesOf = (medicineId: string, db: Db) => rows('SELECT * FROM medicine_batches WHERE medicineId = ? ORDER BY expiryDate', [medicineId], db);

/** Locks the medicine so two sales or deliveries cannot overwrite each other's stock. */
async function lock(id: string, db: Db) {
  const medicine = await one('SELECT * FROM medicines WHERE id = ? FOR UPDATE', [id], db);
  if (!medicine) throw notFound('Medicine not found');
  return medicine;
}

export async function create(body: any = {}) {
  requireFields(body, ['name', 'genericName', 'category', 'medicineType', 'medicineForm', 'purchasePrice', 'sellingPrice'], 'Missing required fields');
  const id = randomUUID();
  const now = new Date();
  const medicine: any = forCreate(FIELDS, body);
  await transaction(async (db) => {
    await insert('medicines', { id, ...medicine, createdAt: now, updatedAt: now }, db);
    if (medicine.initialQuantity > 0) {
      await addBatch(id, {
        batchNumber: medicine.batchNumber?.trim() || FIRST_BATCH, expiryDate: medicine.expiryDate ?? inAYear(),
        purchasePrice: medicine.purchasePrice, sellingPrice: medicine.sellingPrice, quantity: medicine.initialQuantity,
      }, db);
    }
  }).catch(duplicateName);
  return get(id);
}

/** Spreads a stock change over the batches: takes from the one that expires first, adds to the one that expires last. */
async function spreadOverBatches(medicine: any, change: number, db: Db) {
  const batches = await batchesOf(medicine.id, db);
  if (change > 0) {
    const latest = batches.at(-1);
    if (latest) return void await setBatch(latest.id, { quantity: latest.quantity + change }, db);
    return void await addBatch(medicine.id, {
      batchNumber: FIRST_BATCH, expiryDate: inAYear(), purchasePrice: Number(medicine.purchasePrice), sellingPrice: Number(medicine.sellingPrice), quantity: change,
    }, db);
  }
  let toTake = -change;
  for (const batch of batches) {
    const taken = Math.min(toTake, batch.quantity);
    if (taken > 0) await setBatch(batch.id, { quantity: batch.quantity - taken }, db);
    toTake -= taken;
  }
}

export async function update(id: string, body: any = {}) {
  const changes: any = forUpdate(FIELDS, body);
  await transaction(async (db) => {
    const medicine = await lock(id, db);
    if (!Object.keys(changes).length) throw badRequest('No fields to update');
    const before: number = medicine.initialQuantity;
    const after: number = changes.initialQuantity ?? before;
    if (after < 0) throw badRequest('Stock cannot be negative');

    if (changes.batchNumber) {
      const batches = await batchesOf(id, db);
      const current = batches.find((b) => b.batchNumber === (medicine.batchNumber || changes.batchNumber));
      const inOtherBatches = batches.filter((b) => b !== current).reduce((sum, b) => sum + b.quantity, 0);
      const merged = { ...medicine, ...changes };
      const batch: Batch = {
        batchNumber: changes.batchNumber.trim(), expiryDate: merged.expiryDate ?? inAYear(), purchasePrice: Number(merged.purchasePrice),
        sellingPrice: Number(merged.sellingPrice), quantity: Math.max(0, after - inOtherBatches),
      };
      if (current) await setBatch(current.id, batch, db);
      else await addBatch(id, batch, db);
    } else if (after !== before) {
      await spreadOverBatches(medicine, after - before, db);
    }

    await run('UPDATE medicines SET ? WHERE id = ?', [{ ...changes, updatedAt: new Date() }, id], db);
    if (after !== before) {
      const sold = after < before;
      await logStock(id, sold ? 'DISPENSE' : 'ADJUSTMENT', before, after, body.transactionNotes || (sold ? 'Medicine dispensed' : 'Manual stock adjustment'), db);
    }
  }).catch(duplicateName);
  return get(id);
}

export async function addStock(id: string, body: any = {}) {
  const added = Number(body.addedQuantity);
  if (!Number.isInteger(added) || added <= 0) throw badRequest('addedQuantity must be a positive integer');
  const batchNumber = String(body.batchNumber ?? '').trim();
  if (!batchNumber) throw badRequest('batchNumber is required');
  const expiryDate = toDate(body.expiryDate, 'expiryDate');
  if (!expiryDate) throw badRequest('expiryDate is required');
  const sent = forUpdate({ purchasePrice: { ...number, keepOnEmpty: true }, sellingPrice: { ...number, keepOnEmpty: true } }, body);

  await transaction(async (db) => {
    const medicine = await lock(id, db);
    const prices = {
      purchasePrice: Number(sent.purchasePrice ?? medicine.purchasePrice), sellingPrice: Number(sent.sellingPrice ?? medicine.sellingPrice),
    };
    const existing = await one('SELECT * FROM medicine_batches WHERE medicineId = ? AND batchNumber = ?', [id, batchNumber], db);
    if (existing) await setBatch(existing.id, { expiryDate, ...prices, quantity: existing.quantity + added }, db);
    else await addBatch(id, { batchNumber, expiryDate, ...prices, quantity: added }, db);

    // Older medicines have stock but no batches, so the total is counted up, not re-added from the batches.
    const newStock = medicine.initialQuantity + added;
    await run('UPDATE medicines SET ? WHERE id = ?', [{
      initialQuantity: newStock, batchNumber, expiryDate, ...prices, ...(body.supplier ? { supplier: body.supplier } : {}), updatedAt: new Date(),
    }, id], db);
    await logStock(id, 'RESTOCK', medicine.initialQuantity, newStock, body.notes || `Batch ${batchNumber} restock (+${added} units)`, db);
  });
  return get(id);
}

export const batches = (id: string) => rows('SELECT * FROM medicine_batches WHERE medicineId = ? AND quantity > 0 ORDER BY expiryDate', [id]);
export const transactions = (id: string) => rows('SELECT * FROM medicine_stock_transactions WHERE medicineId = ? ORDER BY createdAt DESC', [id]);
