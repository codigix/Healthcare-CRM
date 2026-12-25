import { randomUUID } from 'crypto';
import { z, type ZodType } from 'zod';
import { insert, one, rows, run, transaction, type Db } from '../config/database';
import { HttpError, notFound, type Query } from '../utils/http';
import { Where } from '../utils/where';

/** Profile, and the structure Branch > Building > Floor > Ward > Room > Bed. A level cannot be deleted while something is below it. */
const required = (label: string, max = 191) => z.string({ error: `${label} is required` }).trim().min(1, `${label} is required`).max(max);
const optional = (max = 191) => z.string().trim().max(max).nullish().transform((v) => v || null);
const code = (label: string) => required(label, 50).transform((v) => v.toUpperCase());
const status = z.enum(['Active', 'Inactive']).default('Active');
const optionalInt = (min: number, max = Number.MAX_SAFE_INTEGER) => z.literal('').transform(() => null).or(z.coerce.number().int().min(min).max(max)).nullish();

function validate(schema: ZodType, body: unknown): any {
  const result = schema.safeParse(body ?? {});
  if (result.success) return result.data;
  const issue = result.error.issues[0];
  throw new HttpError(400, issue.message, { field: issue.path.join('.') });
}

async function saving<T>(what: string, work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (error: any) {
    if (error?.code === 'ER_DUP_ENTRY') throw new HttpError(409, `A ${what} with the same code/number already exists`);
    if (error?.code === 'ER_ROW_IS_REFERENCED_2') throw new HttpError(409, `This ${what} is still in use and cannot be deleted`);
    if (error?.code === 'ER_NO_REFERENCED_ROW_2') throw new HttpError(400, `The selected parent for this ${what} does not exist`);
    throw error;
  }
}

interface Entity {
  table: string;
  label: string;
  schema: ZodType;
  select: string;
  filters: Record<string, string>;
  search: string[];
  orderBy: string;
  /** Things that must be gone before this can be deleted: SQL that counts them, and the message. */
  blockers: { sql: string; message: string }[];
}

const ENTITIES: Record<string, Entity> = {
  branches: {
    table: 'branches', label: 'branch',
    schema: z.object({
      name: required('Branch name'), code: code('Branch code'), address: optional(500), city: optional(100), phone: optional(50), email: optional(),
      managerName: optional(), status,
    }),
    select: 'SELECT b.*, (SELECT COUNT(*) FROM buildings x WHERE x.branchId = b.id) buildingCount FROM branches b',
    filters: {}, search: ['b.name', 'b.code', 'b.city'], orderBy: 'b.name',
    blockers: [{ sql: 'SELECT COUNT(*) n FROM buildings WHERE branchId = ?', message: 'This branch has {n} building(s). Move or delete them first.' }],
  },
  buildings: {
    table: 'buildings', label: 'building',
    schema: z.object({
      branchId: required('Branch', 36), name: required('Building name'), code: code('Building code'),
      totalFloors: z.coerce.number().int().min(1, 'At least 1 floor').max(200), description: optional(500), status,
    }),
    select: `SELECT bl.*, br.name branchName, (SELECT COUNT(*) FROM floors f WHERE f.buildingId = bl.id) floorCount
      FROM buildings bl JOIN branches br ON br.id = bl.branchId`,
    filters: { branchId: 'bl.branchId' }, search: ['bl.name', 'bl.code'], orderBy: 'br.name, bl.name',
    blockers: [{ sql: 'SELECT COUNT(*) n FROM floors WHERE buildingId = ?', message: 'This building has {n} floor(s). Delete them first.' }],
  },
  floors: {
    table: 'floors', label: 'floor',
    schema: z.object({
      buildingId: required('Building', 36), name: required('Floor name'), floorNumber: z.coerce.number().int().min(-5).max(200),
      description: optional(500), status,
    }),
    select: `SELECT f.*, bl.name buildingName, br.name branchName, (SELECT COUNT(*) FROM wards w WHERE w.floorId = f.id) wardCount
      FROM floors f JOIN buildings bl ON bl.id = f.buildingId JOIN branches br ON br.id = bl.branchId`,
    filters: { buildingId: 'f.buildingId' }, search: ['f.name'], orderBy: 'bl.name, f.floorNumber',
    blockers: [{ sql: 'SELECT COUNT(*) n FROM wards WHERE floorId = ?', message: 'This floor has {n} ward(s). Move or delete them first.' }],
  },
  wards: {
    table: 'wards', label: 'ward',
    schema: z.object({
      floorId: required('Floor', 36), name: required('Ward name'), code: code('Ward code'),
      wardType: z.enum(['General', 'Private', 'Semi-Private', 'ICU', 'NICU', 'PICU', 'Emergency', 'Maternity', 'Isolation', 'Day Care']).default('General'),
      department: optional(), nurseInCharge: optional(), status,
    }),
    select: `SELECT w.*, f.name floorName, f.floorNumber, bl.name buildingName, (SELECT COUNT(*) FROM rooms r WHERE r.wardId = w.id) roomCount,
      (SELECT COUNT(*) FROM beds b JOIN rooms r ON r.id = b.roomId WHERE r.wardId = w.id) bedCount,
      (SELECT COUNT(*) FROM beds b JOIN rooms r ON r.id = b.roomId WHERE r.wardId = w.id AND b.status = 'Occupied') occupiedBeds
      FROM wards w JOIN floors f ON f.id = w.floorId JOIN buildings bl ON bl.id = f.buildingId`,
    filters: { floorId: 'w.floorId' }, search: ['w.name', 'w.code', 'w.department'], orderBy: 'f.floorNumber, w.name',
    blockers: [{ sql: 'SELECT COUNT(*) n FROM rooms WHERE wardId = ?', message: 'This ward has {n} room(s). Move or delete them first.' }],
  },
  rooms: {
    table: 'rooms', label: 'room',
    schema: z.object({
      wardId: required('Ward', 36), roomNumber: required('Room number', 50), roomType: required('Room type', 50), department: required('Department'),
      capacity: z.coerce.number().int().min(1, 'Capacity must be at least 1 bed').max(50), pricePerDay: z.coerce.number().min(0, 'Price cannot be negative'),
      status: z.enum(['Available', 'Occupied', 'Reserved', 'Maintenance', 'Out of Service']).default('Available'), description: optional(500),
    }),
    select: `SELECT r.id, r.roomNumber, r.roomType, r.department, r.floor, r.capacity, r.pricePerDay, r.status, r.description, r.wardId, w.name wardName,
      (SELECT COUNT(*) FROM beds b WHERE b.roomId = r.id) bedCount, (SELECT COUNT(*) FROM beds b WHERE b.roomId = r.id AND b.status = 'Occupied') occupiedBeds
      FROM rooms r LEFT JOIN wards w ON w.id = r.wardId`,
    filters: { wardId: 'r.wardId', status: 'r.status' }, search: ['r.roomNumber', 'r.department', 'r.roomType'], orderBy: 'CAST(r.floor AS SIGNED), r.roomNumber',
    blockers: [
      {
        sql: 'SELECT COUNT(*) n FROM room_allotments WHERE roomId = ?',
        message: 'This room has {n} patient allotment record(s). Set its status to "Out of Service" instead of deleting it.',
      },
      { sql: "SELECT COUNT(*) n FROM beds WHERE roomId = ? AND status = 'Occupied'", message: 'This room has {n} occupied bed(s).' },
    ],
  },
  beds: {
    table: 'beds', label: 'bed',
    schema: z.object({
      roomId: required('Room'), bedNumber: required('Bed number', 50),
      bedType: z.enum(['Standard', 'ICU', 'Pediatric', 'Electric', 'Bariatric', 'Cradle']).default('Standard'),
      status: z.enum(['Available', 'Occupied', 'Reserved', 'Maintenance', 'Cleaning']).default('Available'), notes: optional(500),
    }),
    select: `SELECT b.*, r.roomNumber, r.roomType, r.department, w.name wardName FROM beds b JOIN rooms r ON r.id = b.roomId LEFT JOIN wards w ON w.id = r.wardId`,
    filters: { roomId: 'b.roomId', wardId: 'r.wardId', status: 'b.status' }, search: ['b.bedNumber', 'r.roomNumber', 'r.department'],
    orderBy: 'CAST(r.floor AS SIGNED), r.roomNumber, b.bedNumber',
    blockers: [{ sql: "SELECT COUNT(*) n FROM beds WHERE id = ? AND status = 'Occupied'", message: 'This bed is occupied. Discharge or transfer the patient first.' }],
  },
};

const entityOf = (name: string): Entity => {
  if (!Object.hasOwn(ENTITIES, name)) throw notFound(`Unknown hospital structure: ${name}`);
  return ENTITIES[name];
};
const plain = (entity: Entity, id: string) => one('SELECT * FROM ?? WHERE id = ?', [entity.table, id]);

export const summary = () => one(`SELECT (SELECT COUNT(*) FROM branches) branches, (SELECT COUNT(*) FROM buildings) buildings,
  (SELECT COUNT(*) FROM floors) floors, (SELECT COUNT(*) FROM wards) wards, (SELECT COUNT(*) FROM rooms) rooms, (SELECT COUNT(*) FROM beds) beds,
  (SELECT COUNT(*) FROM beds WHERE status = 'Available') availableBeds, (SELECT COUNT(*) FROM beds WHERE status = 'Occupied') occupiedBeds`);

const PROFILE = z.object({
  name: required('Hospital name'), registrationNo: optional(100), type: optional(100),
  email: z.string().trim().email('Enter a valid email').or(z.literal('')).nullish().transform((v) => v || null),
  phone: optional(50), website: optional(), address: optional(500), city: optional(100), state: optional(100), pincode: optional(20), gstNumber: optional(50),
  establishedYear: optionalInt(1800, 2100), totalBedCapacity: optionalInt(0),
});
export const profile = async () => (await one('SELECT * FROM hospital_profile ORDER BY createdAt LIMIT 1')) ?? null;

export async function saveProfile(body: unknown) {
  const data = validate(PROFILE, body);
  const current = await profile();
  if (current) await run('UPDATE hospital_profile SET ? WHERE id = ?', [{ ...data, updatedAt: new Date() }, current.id]);
  else await insert('hospital_profile', { id: randomUUID(), ...data });
  return profile();
}

export async function list(name: string, query: Query) {
  const entity = entityOf(name);
  const where = new Where();
  for (const [parameter, column] of Object.entries(entity.filters)) where.equals(column, query[parameter]);
  where.search(entity.search, query.search);
  return rows(`${entity.select} ${where} ORDER BY ${entity.orderBy}`, where.params);
}

/** A room shows the floor number of its ward. */
async function floorOfWard(wardId: string, db: Db) {
  const ward = await one('SELECT f.floorNumber FROM wards w JOIN floors f ON f.id = w.floorId WHERE w.id = ?', [wardId], db);
  if (!ward) throw new HttpError(400, 'The selected ward does not exist');
  return String(ward.floorNumber);
}

/** Gives the room exactly `capacity` beds: adds the missing ones, removes surplus free ones. */
async function matchBedsToCapacity(roomId: string, room: any, db: Db) {
  const beds = await rows('SELECT id, bedNumber, status FROM beds WHERE roomId = ? ORDER BY createdAt, bedNumber', [roomId], db);
  const taken = new Set(beds.map((b) => b.bedNumber));
  for (let missing = room.capacity - beds.length, n = 1; missing > 0; n++) {
    const bedNumber = `${room.roomNumber}-B${n}`;
    if (taken.has(bedNumber)) continue;
    await insert('beds', { id: randomUUID(), roomId, bedNumber, bedType: room.roomType === 'ICU' ? 'ICU' : 'Standard', status: 'Available' }, db);
    missing--;
  }
  const surplus = beds.length - room.capacity;
  if (surplus > 0) {
    const free = beds.filter((b) => b.status === 'Available').slice(-surplus).map((b) => b.id);
    if (free.length) await run('DELETE FROM beds WHERE id IN (?)', [free], db);
  }
}

export async function create(name: string, body: unknown) {
  const entity = entityOf(name);
  const data = validate(entity.schema, body);
  const id = randomUUID();
  await saving(entity.label, transaction(async (db) => {
    if (name !== 'rooms') return insert(entity.table, { id, ...data }, db);
    await insert('rooms', { id, ...data, floor: await floorOfWard(data.wardId, db), updatedAt: new Date() }, db);
    await matchBedsToCapacity(id, data, db);
  }));
  return plain(entity, id);
}

export async function update(name: string, id: string, body: unknown) {
  const entity = entityOf(name);
  const data = validate(entity.schema, body);
  await saving(entity.label, transaction(async (db) => {
    const changes: Record<string, unknown> = { ...data, updatedAt: new Date() };
    if (name === 'rooms') {
      changes.floor = await floorOfWard(data.wardId, db);
      const inUse = await one("SELECT COUNT(*) n FROM beds WHERE roomId = ? AND status <> 'Available'", [id], db);
      if (data.capacity < inUse.n) throw new HttpError(409, `Capacity cannot be lower than the ${inUse.n} bed(s) currently in use`);
    }
    if (!(await run('UPDATE ?? SET ? WHERE id = ?', [entity.table, changes, id], db))) throw notFound(`${entity.label} not found`);
    if (name === 'rooms') await matchBedsToCapacity(id, data, db);
  }));
  return plain(entity, id);
}

export async function remove(name: string, id: string) {
  const entity = entityOf(name);
  for (const { sql, message } of entity.blockers) {
    const { n } = await one(sql, [id]);
    if (n > 0) throw new HttpError(409, message.replace('{n}', n));
  }
  if (!(await saving(entity.label, run('DELETE FROM ?? WHERE id = ?', [entity.table, id])))) throw notFound(`${entity.label} not found`);
  return { success: true };
}
