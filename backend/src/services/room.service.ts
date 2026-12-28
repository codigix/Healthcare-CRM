import { randomUUID } from 'crypto';
import { insert, one, rows, run, transaction, type Db } from '../config/database';
import { toDate } from '../utils/dates';
import { forCreate, requireFields, type Fields } from '../utils/fields';
import { badRequest, HttpError, notFound, type Query } from '../utils/http';
import { lockUnused } from '../utils/inUse';
import { Where } from '../utils/where';

const flag = { type: 'flag' } as const;
const ROOM_FIELDS: Fields = {
  roomNumber: {}, roomType: {}, department: {}, floor: {}, capacity: { type: 'number' }, pricePerDay: { type: 'number' }, status: { default: 'Available' },
  description: {}, television: flag, attachedBathroom: flag, airConditioning: flag, wheelchairAccessible: flag, wifi: flag, oxygenSupply: flag,
  telephone: flag, nursecallButton: flag, ventilator: flag, patientMonitor: flag, additionalNotes: {},
};
const ALLOTMENTS = 'SELECT ra.*, r.roomNumber, r.roomType, r.department FROM room_allotments ra LEFT JOIN rooms r ON r.id = ra.roomId';
const withRoom = (a: any) => ({ ...a, room: { id: a.roomId, roomNumber: a.roomNumber, roomType: a.roomType, department: a.department } });

export async function availableRooms() {
  const found = await rows("SELECT * FROM rooms WHERE status = 'Available' ORDER BY roomNumber LIMIT 10");
  if (!found.length) throw new HttpError(404, 'No rooms available right now', { rooms: [] });
  return { success: true, rooms: found };
}

export async function listRooms() {
  const found = await rows('SELECT * FROM rooms ORDER BY roomNumber');
  return { rooms: found, total: found.length };
}

export async function createRoom(body: any = {}) {
  requireFields(body, ['roomNumber', 'roomType', 'department', 'floor', 'capacity', 'pricePerDay'], 'Missing required fields');
  const id = randomUUID();
  const now = new Date();
  try {
    await insert('rooms', { id, ...forCreate(ROOM_FIELDS, body), createdAt: now, updatedAt: now });
  } catch (error: any) {
    throw error?.code === 'ER_DUP_ENTRY' ? badRequest(`Room ${body.roomNumber} already exists on ${body.floor} floor.`) : error;
  }
  return one('SELECT * FROM rooms WHERE id = ?', [id]);
}

export async function updateRoomStatus(id: string, body: any) {
  if (!body?.status) throw badRequest('Status is required');
  if (!(await run('UPDATE rooms SET status = ?, updatedAt = ? WHERE id = ?', [body.status, new Date(), id]))) throw notFound('Room not found');
  return one('SELECT * FROM rooms WHERE id = ?', [id]);
}

export async function removeRoom(id: string) {
  await transaction(async (db) => {
    await lockUnused('rooms', id, 'Room', [['room_allotments', 'roomId', 'patient allotment']], 'Change its status instead of deleting it.', db);
    await run('DELETE FROM rooms WHERE id = ?', [id], db);
  });
  return { message: 'Room deleted' };
}

export async function roomsByDepartment(department: string) {
  const found = await rows('SELECT * FROM rooms WHERE department = ? ORDER BY roomNumber', [department]);
  const allotments = found.length
    ? await rows('SELECT id, roomId, patientId, patientName, attendingDoctor, status, bed FROM room_allotments WHERE roomId IN (?)', [found.map((r) => r.id)])
    : [];
  const count = (status: string) => found.filter((r) => r.status === status).length;
  return {
    department, totalRooms: found.length, occupied: count('Occupied'), available: count('Available'),
    rooms: found.map((room) => ({
      ...room,
      roomAllotments: allotments.filter((a) => a.roomId === room.id).map(({ roomId: _roomId, ...a }) => a),
    })),
  };
}

export async function listAllotments(query: Query) {
  const where = new Where().equals('ra.patientId', query.patientId);
  return { allotments: (await rows(`${ALLOTMENTS} ${where} ORDER BY ra.createdAt DESC LIMIT 100`, where.params)).map(withRoom) };
}

/** Allotments with the patient still in the bed. */
const ACTIVE = "status NOT IN ('Discharged', 'Released')";
const isActive = (allotment: { status: string }) => !['Discharged', 'Released'].includes(allotment.status);

const findAllotment = async (id: string, db?: Db) => {
  const allotment = await one(`${ALLOTMENTS} WHERE ra.id = ?`, [id], db);
  if (!allotment) throw notFound('Room allotment not found');
  return allotment;
};
export const getAllotment = async (id: string) => withRoom(await findAllotment(id));

export async function createAllotment(body: any = {}) {
  requireFields(body, ['patientId', 'patientName', 'roomId', 'attendingDoctor', 'allotmentDate'], 'Missing required fields');
  const id = randomUUID();
  const now = new Date();
  await transaction(async (db) => {
    // Locked, so two people cannot take the same bed at the same moment.
    const room = await one('SELECT * FROM rooms WHERE id = ? FOR UPDATE', [body.roomId], db);
    if (!room) throw notFound('Room not found');
    const capacity = room.capacity || 1;
    const taken = await rows(`SELECT bed FROM room_allotments WHERE roomId = ? AND ${ACTIVE}`, [room.id], db);
    if (taken.length >= capacity) throw new HttpError(409, `Room ${room.roomNumber} is full (${capacity} bed(s)).`);
    // One screen sends the room number as the bed: that names no bed.
    if (body.bed && body.bed !== room.roomNumber && taken.some((a) => a.bed === body.bed)) throw new HttpError(409, `Bed ${body.bed} is already occupied.`);
    if (await one(`SELECT id FROM room_allotments WHERE patientId = ? AND ${ACTIVE} LIMIT 1`, [body.patientId], db)) {
      throw new HttpError(409, 'This patient already has a bed. Discharge the patient from it first.');
    }
    await insert('room_allotments', {
      id, patientId: body.patientId, patientName: body.patientName, patientPhone: body.patientPhone ?? null, roomId: body.roomId,
      attendingDoctor: body.attendingDoctor, emergencyContact: body.emergencyContact ?? null, specialRequirements: body.specialRequirements ?? null,
      allotmentDate: toDate(body.allotmentDate, 'allotmentDate'), expectedDischargeDate: toDate(body.expectedDischargeDate, 'expectedDischargeDate'),
      status: body.status || 'Occupied', paymentMethod: body.paymentMethod ?? null, insuranceDetails: body.insuranceDetails ?? null,
      additionalNotes: body.additionalNotes ?? null, bed: body.bed || null, createdAt: now, updatedAt: now,
    }, db);
    if (taken.length + 1 >= capacity) await run("UPDATE rooms SET status = 'Occupied', updatedAt = ? WHERE id = ?", [now, room.id], db);
    await run("UPDATE patients SET status = 'Admitted', updatedAt = ? WHERE id = ?", [now, body.patientId], db);
    if (body.recordId) await run("UPDATE records SET status = 'Admitted', updatedAt = ? WHERE id = ?", [now, body.recordId], db);
    else await moveAdmissionRequest(body.patientName, 'Pending Review', 'Admitted', db);
  });
  return findAllotment(id);
}

const moveAdmissionRequest = (patientName: string, from: string, to: string, db: Db) =>
  run("UPDATE records SET status = ?, updatedAt = ? WHERE patientName = ? AND type = 'Admission Request' AND status = ?", [to, new Date(), patientName, from], db);

/** The patient has left: patient active again and request closed (unless in another bed too), room free when it has a free bed. */
async function releaseRoom(allotment: any, db: Db) {
  if (!isActive(allotment)) return; // left before: the patient or the room may be in use again
  const now = new Date();
  if (!(await one(`SELECT id FROM room_allotments WHERE patientId = ? AND ${ACTIVE} LIMIT 1`, [allotment.patientId], db))) {
    await run("UPDATE patients SET status = 'Active', updatedAt = ? WHERE id = ?", [now, allotment.patientId], db);
    await moveAdmissionRequest(allotment.patientName, 'Admitted', 'Discharged', db);
  }
  const { n } = (await one(`SELECT COUNT(*) n FROM room_allotments WHERE roomId = ? AND ${ACTIVE}`, [allotment.roomId], db))!;
  await run("UPDATE rooms SET status = 'Available', updatedAt = ? WHERE id = ? AND (? = 0 OR (status = 'Occupied' AND ? < capacity))",
    [now, allotment.roomId, n, n], db);
}

export async function updateAllotment(id: string, body: any = {}) {
  await transaction(async (db) => {
    const allotment = await findAllotment(id, db);
    if (body.status && !isActive(allotment) && isActive(body)) throw badRequest('This patient was already discharged. Make a new allotment instead.');
    const changes: Record<string, unknown> = { updatedAt: new Date() };
    if (body.status) changes.status = body.status;
    if (body.expectedDischargeDate) changes.expectedDischargeDate = toDate(body.expectedDischargeDate, 'expectedDischargeDate');
    if (body.additionalNotes !== undefined) changes.additionalNotes = body.additionalNotes;
    await run('UPDATE room_allotments SET ? WHERE id = ?', [changes, id], db);
    if (body.status && !isActive(body)) await releaseRoom(allotment, db);
  });
  return findAllotment(id);
}

export async function removeAllotment(id: string) {
  await transaction(async (db) => {
    const allotment = await findAllotment(id, db);
    await run('DELETE FROM room_allotments WHERE id = ?', [id], db);
    await releaseRoom(allotment, db);
  });
  return { message: 'Room allotment deleted' };
}

const BED_ROWS = `SELECT r.id, r.roomNumber, r.roomType, r.department, r.floor,
  IF(ra.id IS NOT NULL AND r.status = 'Available', 'Occupied', r.status) status, r.capacity, ra.id allotmentId, ra.patientId, ra.patientName,
  ra.patientPhone, ra.attendingDoctor, ra.allotmentDate, ra.expectedDischargeDate, ra.bed, ra.paymentMethod
  FROM rooms r LEFT JOIN room_allotments ra ON ra.roomId = r.id AND ra.${ACTIVE}`;

function occupancy(beds: any[]) {
  const count = (...statuses: string[]) => beds.filter((b) => statuses.includes(b.status)).length;
  const occupied = count('Occupied');
  return {
    totalBeds: beds.length, occupied, available: count('Available'), reserved: count('Reserved'), outOfService: count('Out of Service', 'Maintenance'),
    occupancyRate: beds.length ? Math.round((occupied / beds.length) * 100) : 0,
  };
}

export async function bedOverview() {
  const beds = await rows(`${BED_ROWS} ORDER BY r.department, r.roomNumber`);
  const departments = [...new Set(beds.map((b) => b.department || 'General'))].map((department) => {
    const own = beds.filter((b) => (b.department || 'General') === department);
    return { department, rooms: own, ...occupancy(own) };
  });
  return { summary: occupancy(beds), departments, rooms: beds };
}

export const bedsByDepartment = async (department: string) =>
  ({ department, rooms: await rows(`${BED_ROWS} WHERE r.department = ? ORDER BY r.roomNumber`, [department]) });
