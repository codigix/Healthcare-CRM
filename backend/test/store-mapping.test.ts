import assert from 'node:assert/strict';
import test from 'node:test';
import { compare } from '../src/services/store.service';
import { CannotStore, equal, fromDatabase, tables, tablesOf, toDocument, toRows, type Rows } from '../src/models/storeMapping';

const none = (module: string): Rows => Object.fromEntries(tablesOf[module].map((t) => [t, []]));
/** What MySQL would return for these rows. */
const reread = (rows: Rows): Rows => Object.fromEntries(Object.entries(rows).map(([t, list]) => [t, list.map((r) => fromDatabase(t, r))]));
const roundTrip = (module: string, data: any) => toDocument(module, reread(toRows(module, data, none(module))));

test('store mapping: values that do not fit their column come back exactly', () => {
  const departments = [
    { id: 'd1', name: 'Ward', code: '', headId: 'nobody', description: null, status: 'Active' },
    { id: 'd2', name: 'WARD ', code: 'x'.repeat(300), createdAt: 'yesterday', brandNew: { b: 1, a: [1, { z: null }] }, status: 5 },
    { id: 'd3', name: 'Lab', headId: 's1', createdAt: '2026-12-24T10:00:00.000Z' },
  ];
  const staff = [{ id: 's1', name: 'Asha', departmentId: 'd3', passwordHash: 'h', loginEmail: '' }];
  const back = roundTrip('hospital-admin', { departments, staff });
  assert.ok(equal(back.departments, departments));
  assert.ok(equal(back.staff, staff));
});

test('store mapping: links in the columns always lead to a record, and names stay unique', () => {
  const rows = toRows('hospital-admin', { departments: [{ id: 'd1', name: 'Ward', headId: 'nobody' }, { id: 'd2', name: 'ward' }] }, none('hospital-admin'));
  assert.deepEqual(rows.hms_departments.map((r) => [r.headId, r.name]), [[null, 'Ward'], [null, null]]);
});

test('store mapping: bill lines, payments and money keep every digit', () => {
  const bills = [{ id: 'b1', no: 'B/1', net: 10.555, paid: 5, lines: [{ name: 'X', amount: 10.55, qty: 0.33333333 }, { name: 'Y', amount: '3' }], payments: [{ amount: 5, mode: 'Cash' }] }];
  const back = roundTrip('finance', { bills, counters: { 'B/26-27': 7 } });
  assert.ok(equal(back.bills, bills));
  assert.deepEqual(back.counters, { 'B/26-27': 7 });
});

test('store mapping: only what changed is written, and removing a record does not renumber the rest', () => {
  const list = ['a', 'b', 'c'].map((id) => ({ id, name: id }));
  const before = toRows('inventory', { brands: list, counters: {} }, none('inventory'));
  const after = toRows('inventory', { brands: [list[0], { ...list[2], name: 'C2' }], counters: {} }, before);
  const [change, ...others] = compare(before, after);
  assert.equal(others.length, 0);
  assert.deepEqual(change.remove.map((r) => r.id), ['b']);
  assert.deepEqual(change.update.map((u) => [u.row.id, u.columns]), [['c', ['name']]]);
});

test('store mapping: data that would be lost is refused', () => {
  for (const data of [{ unknownList: [] }, { brands: [{ name: 'no id' }] }, { brands: [{ id: 'A' }, { id: 'a' }] }, { brands: {} }]) {
    assert.throws(() => toRows('inventory', data, none('inventory')), CannotStore);
  }
  assert.ok(tables.store_versions);
});
