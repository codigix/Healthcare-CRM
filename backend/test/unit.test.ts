import assert from 'node:assert/strict';
import test from 'node:test';
import { config } from '../src/config/env';
import { shownPassword } from '../src/controllers/auth.controller';
import { isAdmin, isDoctor } from '../src/middleware/auth';
import { oneBedOnePatient } from '../src/services/bedGuard';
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

test('prescriptions: a nurse prepares them, only the doctor signs', () => {
  const now = { staff: [], prescriptions: [{ id: 'd', encounterId: 'e', status: 'Draft' }, { id: 's', encounterId: 'e', status: 'Generated' }] };
  const save = (department: string, row: object) => () => allowedOps({ id: '1', email: '', role: 'staff', department } as any, 'hospital-admin', [{ t: 'rows', k: 'prescriptions', up: [row as any], del: [] }], now);
  const nurse = 'Nursing & Patient Care';
  assert.throws(save(nurse, { id: 'd', encounterId: 'e', status: 'Approved' }), /Only the doctor/);
  assert.throws(save(nurse, { id: 'new', encounterId: 'e', status: 'Generated' }), /Only the doctor/);
  assert.throws(save(nurse, { id: 's', encounterId: 'e', status: 'Draft' }), /already approved/);
  assert.doesNotThrow(save(nurse, { id: 'd', encounterId: 'e', status: 'Draft', sentForApprovalAt: 'now' }));
  assert.doesNotThrow(save(nurse, { id: 's', encounterId: 'e', status: 'Cancelled' }));
  assert.doesNotThrow(save(nurse, { id: 'ward', encounterId: '', status: 'Generated' }));
  assert.doesNotThrow(save('Clinical Services', { id: 'd', encounterId: 'e', status: 'Approved' }));
});

test('store: counters never go down, other keys take the new value', () => {
  const after = applyPatch({ counters: { bill: 9 }, settings: { a: 9, b: 1 } }, [
    { t: 'keys', k: 'counters', up: { bill: 4, grn: 2 }, del: [] },
    { t: 'keys', k: 'settings', up: { a: 4 }, del: ['b'] },
  ]);
  assert.deepEqual(after, { counters: { bill: 9, grn: 2 }, settings: { a: 4 } });
});

test('beds: a bed is never given to a second patient, and stays occupied while someone is in it', () => {
  const inBed = (id: string, bedId: string, more = {}) => ({ id, bedId, bedNumber: bedId, status: 'Admitted', ...more });
  const beds = [{ id: 'B1', status: 'Occupied' }, { id: 'B2', status: 'Occupied' }, { id: 'B3', status: 'Available' }];
  const statusOf = (data: any, id: string) => data.beds.find((b: any) => b.id === id).status;
  const now = { admissions: [inBed('a', 'B1'), inBed('b', 'B2')], beds };
  const save = (from: any, admission: any, bed = {}) => oneBedOnePatient(from, applyPatch(from, [{ t: 'rows', k: 'admissions', up: [admission], del: [] }, { t: 'rows', k: 'beds', up: [bed].filter((b: any) => b.id), del: [] }]));

  assert.throws(() => save(now, inBed('c', 'B1')), /Bed B1 was just given to another patient/); // admission
  assert.throws(() => save(now, inBed('b', 'B1')), /just given/); // bed transfer
  assert.throws(() => save({ ...now, admissions: [inBed('a', 'B1'), inBed('b', 'B1', { status: 'Discharged' })] }, inBed('b', 'B1')), /just given/); // cancelled discharge
  assert.equal(save(now, inBed('c', 'B3'), { id: 'B3', status: 'Occupied' }).admissions.length, 3);
  assert.equal(statusOf(save(now, inBed('a', 'B3'), { id: 'B1', status: 'Cleaning' }), 'B1'), 'Cleaning');

  const shared = { admissions: [inBed('a', 'B1'), inBed('b', 'B1')], beds }; // from before this check
  assert.equal(save(shared, inBed('a', 'B1', { notes: 'x' })).admissions[0].notes, 'x');
  assert.equal(statusOf(save(shared, inBed('a', 'B3'), { id: 'B1', status: 'Cleaning' }), 'B1'), 'Occupied');
  assert.equal(statusOf(save(shared, inBed('a', 'B1', { status: 'Discharged' }), { id: 'B1', status: 'Cleaning' }), 'B1'), 'Occupied');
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
  assert.equal(visible(as('Clinical Services'), 'hospital-admin', hospital).patients.length, 1); // the shared department login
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

test('store: a lab report needs a collected sample, and a test is collected once', () => {
  const now = { ...hospital, diagnosticOrders: [{ id: 'l', category: 'Laboratory', status: 'Ordered' }, { id: 'c', category: 'Laboratory', status: 'Sample collected', sampleId: 'S1' }, { id: 'r', category: 'Radiology', status: 'Ordered' }] };
  const save = (row: object) => () => allowedOps(as('Admin'), 'hospital-admin', [{ t: 'rows', k: 'diagnosticOrders', up: [row as any], del: [] }], now);
  const lab = { category: 'Laboratory' };
  assert.throws(save({ ...lab, id: 'l', status: 'In process' }), { status: 400 });
  assert.throws(save({ ...lab, id: 'c', status: 'Sample collected', sampleId: 'S2' }), { status: 400 });
  save({ ...lab, id: 'l', status: 'Sample collected', sampleId: 'S2' })();
  save({ ...lab, id: 'c', status: 'In process', sampleId: 'S1' })();
  save({ ...lab, id: 'c', status: 'Sample collected', sampleId: 'S2', sampleRejections: [{ sampleNo: 'S1' }] })(); // collected again after a rejection
  save({ category: 'Radiology', id: 'r', status: 'In process' })();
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

test('login page: the demo password leaves this PC only when it is made public', () => {
  const from = (remoteAddress: string, headers = {}) => shownPassword({ headers, socket: { remoteAddress } } as any);
  Object.assign(config, { demoPassword: 'demo', publicDemoPassword: undefined });
  assert.equal(from('127.0.0.1'), 'demo');
  assert.equal(from('10.0.0.5'), undefined);
  assert.equal(from('127.0.0.1', { 'x-forwarded-for': '1.2.3.4' }), undefined);
  config.publicDemoPassword = 'public';
  assert.equal(from('127.0.0.1', { 'x-forwarded-for': '1.2.3.4' }), 'public');
});

// ---------------------------------------------------------------- one doctor's patients
const DR_A = { id: 'local-staff:A', email: 'a@x', role: 'doctor', department: 'Clinical Services', doctorId: 'A' };
const DR_B = { ...DR_A, id: 'local-staff:B', doctorId: 'B' };
/** P1 is a patient of A, P2 of B, P3 of both (admitted under B), P4 of nobody, P5 only has a cancelled appointment with A. */
const HOSPITAL = {
  staff: [{ id: 'A', name: 'Dr A' }], beds: [{ id: 'b1' }],
  patients: ['P1', 'P2', 'P3', 'P4', 'P5'].map((id) => (id === 'P2' ? { id, uhid: 'UHID-000007', firstName: 'Bo', lastName: 'Li', dob: '2000-01-01', phone: '1' } : { id })),
  appointments: [{ id: 'a1', patientId: 'P1', doctorId: 'A', plannedEncNo: 'ENC-2026-0001' }, { id: 'a2', patientId: 'P2', doctorId: 'B' }, { id: 'a3', patientId: 'P3', doctorId: 'A' },
    { id: 'a5', patientId: 'P5', doctorId: 'A', status: 'Cancelled' }],
  encounters: [{ id: 'e1', patientId: 'P1', doctorId: 'A' }, { id: 'e2', patientId: 'P2', doctorId: 'B', encounterNo: 'ENC-2026-0009' }, { id: 'e3', patientId: 'P3', doctorId: 'B' }],
  admissions: [{ id: 'd3', patientId: 'P3', doctorId: 'B' }],
  prescriptions: [{ id: 'r1', patientId: 'P1', doctorId: 'A', rxNo: 'RX-2026-0003' }, { id: 'r3', patientId: 'P3', doctorId: 'B', rxNo: 'RX-2026-0012' }],
  patientDocuments: [{ id: 'f1', patientId: 'P1' }, { id: 'f3', patientId: 'P3', prescriptionId: 'r3' }], vitals: [{ id: 'v2', patientId: 'P2' }, { id: 'v3', patientId: 'P3' }],
  ipdEvents: [{ id: 'i3', patientId: 'P3', admissionId: 'd3' }], enquiries: [{ id: 'q1' }],
};
const idsOf = (rows: any[]) => rows.map((r) => r.id);

test('a doctor sees only the own patients and records', () => {
  const a = visible(DR_A, 'hospital-admin', HOSPITAL); const b = visible(DR_B, 'hospital-admin', HOSPITAL);
  assert.deepEqual(['patients', 'appointments', 'encounters', 'admissions', 'prescriptions', 'patientDocuments', 'vitals', 'ipdEvents', 'enquiries', 'beds'].map((name) => idsOf(a[name])),
    [['P1', 'P3'], ['a1', 'a3'], ['e1'], [], ['r1'], ['f1'], ['v3'], [], [], ['b1']]);
  assert.deepEqual([idsOf(b.patients), idsOf(b.encounters), idsOf(b.admissions), idsOf(b.prescriptions)], [['P2', 'P3'], ['e2', 'e3'], ['d3'], ['r3']]);
  assert.deepEqual(a.lastNumbers, { 'ENC-2026': 9, 'RX-2026': 12, uhid: 7, mrn: 0 }); // hidden records keep their numbers
  assert.equal(HOSPITAL.patients.length, 5);
  assert.deepEqual(visible({ ...DR_A, doctorId: null }, 'hospital-admin', HOSPITAL).patients, []);
  for (const user of [{ ...DR_A, role: 'nurse', doctorId: null }, { ...DR_A, role: 'superadmin', department: 'Administration' }]) {
    assert.equal(visible(user, 'hospital-admin', HOSPITAL).patients.length, 5);
    assert.equal('lastNumbers' in visible(user, 'hospital-admin', HOSPITAL), false);
  }
  const bills = [{ id: 'x1', patientId: 'P1' }, { id: 'x2', patientId: 'P2' }]; const claims = [{ id: 'c1', billId: 'x1' }, { id: 'c2', billId: 'x2' }];
  const finance = visible(DR_A, 'finance', { bills, claims }, HOSPITAL);
  assert.deepEqual([idsOf(finance.bills), idsOf(finance.claims)], [['x1'], ['c1']]);
  assert.deepEqual(visible(DR_A, 'finance', { bills, claims }).bills, []);
});

test('a doctor cannot change, take over or delete records of another doctor', () => {
  const save = (k: string, up: any[], del: string[] = []) => () => allowedOps(DR_A, 'hospital-admin', [{ t: 'rows', k, up, del }], HOSPITAL);
  const refused: [string, any[], string[]?][] = [
    ['encounters', [{ id: 'e2', patientId: 'P2', doctorId: 'B', notes: 'x' }]], ['encounters', [{ id: 'e2', patientId: 'P2', doctorId: 'A' }]], ['encounters', [], ['e2']],
    ['patients', [{ id: 'P2', firstName: 'x' }]], ['patients', [{ id: 'new' }]], ['prescriptions', [{ id: 'new', patientId: 'P2', doctorId: 'A' }]],
    ['prescriptions', [{ id: 'new', patientId: 'P1', doctorId: 'B' }]], ['prescriptions', [{ id: 'r1', patientId: 'P2', doctorId: 'A' }]],
    ['appointments', [{ id: 'new', patientId: 'P4', doctorId: 'A' }]], ['ipdRounds', [{ id: 'new', patientId: 'P3', doctorId: 'A', admissionId: 'd3' }]],
    ['admissions', [{ id: 'new', patientId: 'P1', doctorId: 'A' }]],
  ];
  for (const [k, up, del] of refused) assert.throws(save(k, up, del), { status: 403 }, `${k} ${JSON.stringify(up)}`);
  assert.throws(() => allowedOps(DR_A, 'hospital-admin', [{ t: 'set', k: 'patients', v: [] }], HOSPITAL), { status: 403 });
  save('encounters', [{ id: 'e1', patientId: 'P1', doctorId: 'A', notes: 'x' }])();
  save('patients', [{ id: 'P1', allergies: 'x' }])();
  // a doctor may register a new patient for an admission request, but not a copy of a hidden one
  const fresh = { id: 'P9', uhid: 'UHID-000008', firstName: 'Al', lastName: 'Li', dob: '2000-01-01', phone: '1', registeredBy: 'Dr A' };
  save('patients', [fresh])();
  assert.throws(save('patients', [{ ...fresh, firstName: 'bo ' }]), { status: 400 });
  assert.throws(save('patients', [{ ...fresh, uhid: 'UHID-000007' }]), { status: 400 });
  const registered = { ...HOSPITAL, patients: [...HOSPITAL.patients, fresh] };
  assert.deepEqual([DR_A, DR_B].map((user) => idsOf(visible(user, 'hospital-admin', registered).patients).includes('P9')), [true, false]);
  const order = { id: 'new-order', patientId: 'P1', doctorId: 'A', prescriptionId: 'new-rx' };
  allowedOps(DR_A, 'hospital-admin', [{ t: 'rows', k: 'prescriptions', up: [{ id: 'new-rx', patientId: 'P1', doctorId: 'A' }], del: [] }, { t: 'rows', k: 'pharmacyOrders', up: [order], del: [] }], HOSPITAL);
  allowedOps(DR_B, 'hospital-admin', [{ t: 'rows', k: 'ipdRounds', up: [{ id: 'new', patientId: 'P3', doctorId: 'A', admissionId: 'd3' }], del: [] }], HOSPITAL); // a covering doctor
});
