import { randomUUID } from 'crypto';
import { insert, one, rows, run, transaction } from '../config/database';
import { toDate } from '../utils/dates';
import { forUpdate, requireFields, type Fields } from '../utils/fields';
import { badRequest, HttpError, notFound, paging, type Query } from '../utils/http';
import { lockUnused } from '../utils/inUse';
import { Where } from '../utils/where';

const SHELF_LIFE_DAYS = 35;
const UNIT_CHANGES: Fields = { quantity: { type: 'number' }, status: { keepOnEmpty: true }, expiryDate: { type: 'date', keepOnEmpty: true }, notes: {} };
const DONOR_CHANGES: Fields = {
  name: { keepOnEmpty: true }, bloodType: { keepOnEmpty: true }, contact: { keepOnEmpty: true }, email: { keepOnEmpty: true }, status: { keepOnEmpty: true },
  nextEligible: { type: 'date' }, dateOfBirth: { type: 'date' }, gender: {}, address: {}, city: {}, phoneNumber: {},
};
const ISSUE_CHANGES: Fields = { status: { keepOnEmpty: true }, units: { type: 'number' } };

/** Printed number: prefix, date and time, and a part that keeps two entries in the same second apart. */
const printedNumber = (prefix: string, id: string) =>
  `${prefix}${new Date().toISOString().replace(/\D/g, '').slice(0, 14)}-${id.slice(0, 4).toUpperCase()}`;

function positive(value: unknown, name: string) {
  const n = Number(value ?? 1);
  if (!Number.isInteger(n) || n <= 0) throw badRequest(`${name} must be a positive whole number`);
  return n;
}

async function update(table: string, fields: Fields, id: string, body: any) {
  const changes = forUpdate(fields, body ?? {});
  if (Object.keys(changes).length) await run('UPDATE ?? SET ? WHERE id = ?', [table, { ...changes, updatedAt: new Date() }, id]);
  return { success: true, data: await one('SELECT * FROM ?? WHERE id = ?', [table, id]) };
}

export async function listUnits(query: Query) {
  const { page, limit, offset } = paging(query);
  const where = new Where().search(['bloodType', 'status'], query.search);
  const [inventory, count] = await Promise.all([
    rows(`SELECT * FROM blood_units ${where} ORDER BY createdAt DESC LIMIT ? OFFSET ?`, [...where.params, limit, offset]),
    one(`SELECT COUNT(*) total FROM blood_units ${where}`, where.params),
  ]);
  return { inventory, total: count.total, page, limit };
}

export async function getUnit(id: string) {
  const unit = await one('SELECT * FROM blood_units WHERE id = ?', [id]);
  if (!unit) throw notFound('Blood unit not found');
  return { success: true, data: unit };
}

export async function stock() {
  const data = await rows("SELECT * FROM blood_units WHERE status = 'available' ORDER BY createdAt DESC");
  const stats: Record<string, { units: number; count: number }> = {};
  for (const unit of data) {
    const group = (stats[unit.bloodType] ??= { units: 0, count: 0 });
    group.units += unit.quantity;
    group.count += 1;
  }
  return { success: true, data, stats, total: data.length };
}

export async function createUnit(body: any = {}) {
  requireFields(body, ['bloodType']);
  const collectionDate = toDate(body.collectionDate, 'collectionDate') ?? new Date();
  const expiryDate = toDate(body.expiryDate, 'expiryDate') ?? new Date(collectionDate.getTime() + SHELF_LIFE_DAYS * 86_400_000);
  const donor = body.donorId ? await one('SELECT id FROM blood_donors WHERE id = ?', [body.donorId]) : undefined;
  const id = randomUUID();
  const now = new Date();
  await insert('blood_units', {
    id, unitId: printedNumber('BU', id), bloodType: body.bloodType, donorId: donor?.id ?? null, quantity: positive(body.quantity, 'quantity'),
    collectionDate, expiryDate, status: body.status || 'available', notes: body.notes || null, createdAt: now, updatedAt: now,
  });
  return getUnit(id);
}

export const updateUnit = (id: string, body: any) => update('blood_units', UNIT_CHANGES, id, body);

export const removeUnit = (message: string) => async (id: string) => {
  await run('DELETE FROM blood_units WHERE id = ?', [id]);
  return { success: true, message };
};

export async function donors() {
  const data = await rows('SELECT * FROM blood_donors ORDER BY createdAt DESC');
  return { success: true, data, total: data.length };
}

const duplicateDonor = (error: any): never => {
  throw error?.code === 'ER_DUP_ENTRY' ? badRequest('A donor with this email already exists') : error;
};

export async function updateDonor(id: string, body: any) {
  const answer = await update('blood_donors', DONOR_CHANGES, id, body).catch(duplicateDonor);
  if (!answer.data) throw notFound('Donor not found');
  return answer;
}

export async function removeDonor(id: string) {
  await transaction(async (db) => {
    await lockUnused('blood_donors', id, 'Donor', [['blood_units', 'donorId', 'blood unit']], 'Mark the donor as Ineligible instead, so the units keep their donor.', db);
    await run('DELETE FROM blood_donors WHERE id = ?', [id], db);
  });
  return { success: true, message: 'Donor deleted' };
}

export async function createDonor(body: any = {}) {
  requireFields(body, ['name', 'bloodType', 'contact', 'email']);
  const id = randomUUID();
  const now = new Date();
  await insert('blood_donors', {
    id, name: body.name, bloodType: body.bloodType, contact: body.contact, email: body.email, dateOfBirth: toDate(body.dateOfBirth, 'dateOfBirth'),
    gender: body.gender || null, address: body.address || null, city: body.city || null, phoneNumber: body.phoneNumber || null, status: 'Active',
    createdAt: now, updatedAt: now,
  }).catch(duplicateDonor);
  return { success: true, data: await one('SELECT * FROM blood_donors WHERE id = ?', [id]) };
}

export async function issues() {
  const data = await rows('SELECT * FROM blood_issues ORDER BY createdAt DESC');
  return { success: true, data, total: data.length };
}

export async function createIssue(body: any = {}) {
  requireFields(body, ['bloodType']);
  const id = randomUUID();
  const now = new Date();
  await insert('blood_issues', {
    id, issueId: printedNumber('BI', id), recipient: body.recipient || 'Unknown', recipientId: body.recipientId || null, bloodType: body.bloodType,
    bloodUnitId: body.bloodUnitId || null, units: positive(body.units, 'units'), issueDate: now, requestingDoctor: body.requestingDoctor || 'Unknown',
    purpose: body.purpose || 'Medical', department: body.department || 'General', status: 'Pending', createdAt: now, updatedAt: now,
  });
  return { success: true, data: await one('SELECT * FROM blood_issues WHERE id = ?', [id]) };
}

export const updateIssue = (id: string, body: any) => update('blood_issues', ISSUE_CHANGES, id, body);

export async function removeIssue(id: string) {
  await run('DELETE FROM blood_issues WHERE id = ?', [id]);
  return { success: true, message: 'Blood issue deleted' };
}

/** Hands out the blood that expires first. The rows are locked, so the same unit cannot be issued twice. */
export const fulfillIssue = (id: string) => transaction(async (db) => {
  const failed = (status: number, message: string) => new HttpError(status, message, { success: false });
  const issue = await one('SELECT * FROM blood_issues WHERE id = ? FOR UPDATE', [id], db);
  if (!issue) throw failed(404, 'Blood issue record not found');
  if (issue.status === 'Fulfilled') throw failed(400, 'This request has already been fulfilled');
  const units = await rows(`SELECT id, quantity FROM blood_units WHERE bloodType = ? AND status = 'available' AND quantity > 0
    ORDER BY expiryDate FOR UPDATE`, [issue.bloodType], db);
  const available = units.reduce((sum, u) => sum + u.quantity, 0);
  if (available < issue.units) {
    throw failed(400, `Insufficient stock. Requested: ${issue.units} units of ${issue.bloodType}, Available: ${available} units`);
  }
  const now = new Date();
  let remaining: number = issue.units;
  for (const unit of units) {
    if (remaining <= 0) break;
    const left = Math.max(0, unit.quantity - remaining);
    remaining -= unit.quantity - left;
    await run('UPDATE blood_units SET ? WHERE id = ?', [{ quantity: left, ...(left ? {} : { status: 'used' }), updatedAt: now }, unit.id], db);
  }
  await run("UPDATE blood_issues SET status = 'Fulfilled', updatedAt = ? WHERE id = ?", [now, id], db);
  return { success: true, message: `Blood issue fulfilled. ${issue.units} unit(s) of ${issue.bloodType} deducted from stock.` };
});
