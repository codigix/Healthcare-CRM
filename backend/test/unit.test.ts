import assert from 'node:assert/strict';
import test from 'node:test';
import { isAdmin, isDoctor } from '../src/middleware/auth';
import { applyPatch, isValidPatch, type Op } from '../src/services/store.service';
import { allowedOps, levelOf, requireActiveStaff, visible } from '../src/services/storeAccess';
import { ageOn } from '../src/utils/dates';
import { forCreate, forUpdate } from '../src/utils/fields';
import { paging } from '../src/utils/http';
import { lockUnused } from '../src/utils/inUse';
import { Where } from '../src/utils/where';

test('store: rows are merged by id, rows without an id are kept, the input is not changed', () => {
  const before = { list: [{ id: 1, a: 1 }, { note: 'no id' }, { note: 'no id either' }, { id: 2 }] };
  const after = applyPatch(before, [{ t: 'rows', k: 'list', up: [{ id: '1', a: 2 }, { id: 3 }], del: [2] }]);
  assert.deepEqual(after.list, [{ id: '1', a: 2 }, { note: 'no id' }, { note: 'no id either' }, { id: 3 }]);
  assert.equal(before.list.length, 4);
  assert.deepEqual(before.list[0], { id: 1, a: 1 });
});

test('store: counters never go down, other keys take the new value', () => {
  const after = applyPatch({ counters: { bill: 9 }, settings: { a: 9, b: 1 } }, [
    { t: 'keys', k: 'counters', up: { bill: 4, grn: 2 }, del: [] },
    { t: 'keys', k: 'settings', up: { a: 4 }, del: ['b'] },
  ]);
  assert.deepEqual(after, { counters: { bill: 9, grn: 2 }, settings: { a: 4 } });
});

test('store: unsafe or malformed patches are refused', () => {
  const refused = [null, {}, [null], [{ t: 'set', k: '__proto__', v: 1 }], [{ t: 'rows', k: 'x', up: [{}], del: [] }], [{ t: 'other', k: 'x', del: [] }],
    [{ t: 'keys', k: 'x', up: JSON.parse('{"__proto__":1}'), del: [] }]];
  for (const ops of refused) assert.equal(isValidPatch(ops), false);
  assert.equal(isValidPatch([]), true);
});

test('fields: unknown fields are dropped, defaults and empty values are applied', () => {
  const fields = { name: { keepOnEmpty: true }, notes: {}, qty: { type: 'number', default: 0 } } as const;
  assert.deepEqual(forCreate(fields, { name: 'A', isAdmin: true }), { name: 'A', notes: null, qty: 0 });
  assert.deepEqual(forUpdate(fields, { name: '', notes: '', qty: '7', id: 'x' }), { notes: '', qty: 7 });
  assert.throws(() => forUpdate(fields, { qty: 'abc' }), /must be a number/);
  assert.throws(() => forUpdate(fields, { name: { a: 1 } }), /must be text/);
});

test('where: values only travel as parameters', () => {
  const where = new Where().equals('a.status', "x' OR 1=1").equals('a.kind', '').search(['a.name', 'a.code'], 'z');
  assert.equal(String(where), 'WHERE 1=1 AND a.status = ? AND (a.name LIKE ? OR a.code LIKE ?)');
  assert.deepEqual(where.params, ["x' OR 1=1", '%z%', '%z%']);
});

test('paging, age and roles', () => {
  assert.deepEqual(paging({ page: '3', limit: '20' }), { page: 3, limit: 20, offset: 40 });
  assert.deepEqual(paging({ page: '-1', limit: 'abc' }), { page: 1, limit: 10, offset: 0 });
  assert.equal(ageOn(new Date(2000, 5, 15), new Date(2026, 5, 14)), 25);
  assert.equal(ageOn(new Date(2000, 5, 15), new Date(2026, 5, 15)), 26);
  assert.equal(isAdmin({ role: 'nurse', department: 'Super Admin' }), true);
  assert.equal(isAdmin({ role: 'nurse', department: null }), false);
  assert.equal(isDoctor({ id: '1', email: '', role: 'cardiology', doctorId: 'd' }), true);
});

const as = (department: string, id = 'u1') => ({ id, email: '', role: department.toLowerCase(), department });
const hospital = {
  patients: [{ id: 'p1' }], wards: [{ id: 'w1' }],
  staff: [{ id: 's1', name: 'A', status: 'Active', loginEmail: 'a@x', loginEnabled: 'Yes', passwordSalt: 'salt', passwordHash: 'hash' }, { id: 's2', name: 'B' }],
};

test('store access: each department reaches only its own modules', () => {
  const levels = (department: string) => ['hospital-admin', 'hr', 'inventory', 'finance', 'pharmacy'].map((m) => levelOf(as(department), m)?.[0] ?? '-').join('');
  assert.deepEqual(['Administration', 'Nursing', 'Pharmacy', 'Inventory', 'Finance', 'HR', 'CRM', ''].map(levels),
    ['wwwww', 'w-rrr', 'w-wrw', 'r-w--', 'r--wr', 'ww---', 'r----', 'r----']);
});

test('store access: patients and passwords stay on the server', () => {
  assert.deepEqual(visible(as('HR'), 'hospital-admin', hospital).patients, []);
  assert.equal(visible(as('Doctor'), 'hospital-admin', hospital).patients.length, 1);
  for (const who of ['Admin', 'Doctor', 'HR', 'CRM']) assert.doesNotMatch(JSON.stringify(visible(as(who), 'hospital-admin', hospital)), /"(salt|hash)"/);
  // the discharge page lists the charges of a bill; payments, insurer details and expenses stay hidden
  const charge = { ref: 'ot:1', name: 'OT', qty: 1, amount: 9 };
  const billed = { id: 'b', no: 'IPD/1', type: 'IPD', date: 'd', patientId: 'x', admissionId: 'a', payerType: 'General', status: 'Paid', net: 9, balance: 0 };
  assert.deepEqual(visible(as('Reception'), 'finance', { bills: [{ ...billed, insurer: 'I', policyNo: 'P1', payments: [{}], lines: [{ ...charge, rate: 9 }] }], claims: [{ id: 'c', billId: 'b', status: 'Approved', toPatient: false, policyNo: 'P1' }], expenses: [{ id: 'e' }], settings: { a: 1 } }),
    { bills: [{ ...billed, lines: [charge] }], claims: [{ id: 'c', billId: 'b', status: 'Approved', toPatient: false }], expenses: [], settings: {} });
  // medicines of a stay are listed without their lines; counter sales stay hidden
  assert.deepEqual(visible(as('Reception'), 'pharmacy', { bills: [{ id: 'c', status: 'Paid' }, { id: 'p', no: 'PHB/1', status: 'Posted to IPD Bill', patientId: 'x', admissionId: '', net: 5, postedAmount: 5, balance: 0, lines: [{ name: 'm' }] }], links: [], meta: {} }).bills,
    [{ id: 'p', no: 'PHB/1', status: 'Posted to IPD Bill', patientId: 'x', admissionId: '', net: 5, postedAmount: 5, balance: 0 }]);
  // the pharmacy sees only its own lines of a hospital bill, and no amounts
  assert.deepEqual(visible(as('Pharmacy'), 'finance', { bills: [{ id: 'b', no: 'IPD/1', type: 'IPD', status: 'Paid', net: 9, patientId: 'x', lines: [{ ref: 'phb:1', rate: 9 }, { ref: 'bed:a' }] }, { id: 'c', lines: [{ ref: 'apt:1' }] }], expenses: [{ id: 'e' }] }),
    { bills: [{ id: 'b', no: 'IPD/1', type: 'IPD', status: 'Paid', lines: [{ ref: 'phb:1' }] }], expenses: [] });
});

test('store access: only an administrator changes logins and masters', () => {
  const staff = (row: object): Op[] => [{ t: 'rows', k: 'staff', up: [row as any], del: [] }];
  const saved = (who: string, row: object) => (allowedOps(as(who), 'hospital-admin', staff(row), hospital)[0] as any).up[0];
  assert.deepEqual(saved('Doctor', { id: 's1', name: 'A2', loginEmail: 'evil@x', passwordHash: 'evil', passwordSalt: '***' }),
    { id: 's1', name: 'A2', loginEmail: 'a@x', loginEnabled: 'Yes', passwordSalt: 'salt', passwordHash: 'hash' });
  assert.deepEqual(saved('HR', { id: 'new', name: 'C', loginEnabled: 'Yes', passwordHash: 'evil' }), { id: 'new', name: 'C' });
  assert.equal(saved('Admin', { id: 's1', passwordSalt: '***', passwordHash: '***' }).passwordHash, 'hash');
  assert.equal(saved('Admin', { id: 's1', passwordSalt: 'n', passwordHash: 'new' }).passwordHash, 'new');
  const refused: [string, Op][] = [['Doctor', { t: 'set', k: 'staff', v: [] }], ['Doctor', { t: 'drop', k: 'wards' }], ['HR', { t: 'rows', k: 'patients', up: [], del: ['p1'] }], ['HR', { t: 'rows', k: 'staff', up: [], del: ['s1'] }]];
  for (const [who, op] of refused) assert.throws(() => allowedOps(as(who), 'hospital-admin', [op], hospital), /may not change/);
});

test('store access: a staff login stops when the administrator switches it off', () => {
  const nurse = as('Nursing', 'local-staff:s1');
  requireActiveStaff(nurse, hospital);
  for (const change of [{ loginEnabled: 'No' }, { status: 'Inactive' }]) assert.throws(() => requireActiveStaff(nurse, { staff: [{ ...hospital.staff[0], ...change }] }), /switched off/);
  assert.throws(() => requireActiveStaff(as('Nursing', 'local-staff:gone'), hospital), /switched off/);
});

test('delete: refused while other records belong to the row', async () => {
  const fake = (row: object | undefined, count: number) => ({ query: async (sql: string) => [sql.includes('COUNT') ? [{ n: count }] : row ? [row] : []] }) as any;
  const links: [string, string, string][] = [['appointments', 'doctorId', 'appointment']];
  await assert.rejects(lockUnused('doctors', '1', 'Doctor', links, 'Keep it.', fake({ id: '1' }, 2)), { status: 409, message: 'This doctor has 2 appointment(s). Keep it.' });
  await assert.rejects(lockUnused('doctors', '1', 'Doctor', links, 'Keep it.', fake(undefined, 0)), { status: 404 });
  assert.deepEqual(await lockUnused('doctors', '1', 'Doctor', links, 'Keep it.', fake({ id: '1' }, 0)), { id: '1' });
});
