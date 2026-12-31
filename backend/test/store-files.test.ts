import assert from 'node:assert/strict';
import test from 'node:test';
import { limited } from '../src/config/database';
import { tablesOf, toDocument, toRows, fromDatabase, type Rows } from '../src/models/storeMapping';
import { applyPatch, compare, type Op } from '../src/services/store.service';
import { allowedOps, forBrowser, visible } from '../src/services/storeAccess';
import { findFile } from '../src/services/storeFiles';

const file = (text: string, type = 'application/pdf') => `data:${type};base64,${Buffer.from(text.repeat(50)).toString('base64')}`;
const login = (department: string, doctorId: string | null = null) => ({ id: doctorId ?? 'u', email: 'x', role: doctorId ? 'doctor' : department, department, doctorId });
const lab = login('laboratory');
const now = (): any => ({
  patients: [{ id: 'p1', firstName: 'A' }, { id: 'p2', firstName: 'B' }], staff: [{ id: 'd1', name: 'D1' }, { id: 'd2', name: 'D2' }],
  diagnosticOrders: [{ id: 'o1', patientId: 'p1', doctorId: 'd1', category: 'Radiology', status: 'In process', finalFileData: file('one'), fileData: '' },
    { id: 'o2', patientId: 'p2', doctorId: 'd2', category: 'Radiology', status: 'Completed', finalFileData: file('two'), fileData: file('two') }],
  patientDocuments: [{ id: 'f1', patientId: 'p1', title: 'ID', fileData: file('photo', 'image/png') }],
  prescriptions: [{ id: 'r1', patientId: 'p1', doctorId: 'd1', pdfData: file('rx') }, { id: 'r2', patientId: 'p2', doctorId: 'd2', pdfData: '' }],
});
const rowsOp = (k: string, ...up: any[]): Op => ({ t: 'rows', k, up, del: [] });
const hash = (reference: string) => reference.match(/ref=(\w+)/)![1];

test('files: the browser gets references, and the stored data is not touched', () => {
  const data = now(); const sent = forBrowser(lab, 'hospital-admin', data);
  assert.ok(!JSON.stringify(sent).includes(';base64,'));
  assert.match(sent.patientDocuments[0].fileData, /^data:image\/png;ref=[0-9a-f]{64};size=\d+,$/);
  assert.equal(sent.diagnosticOrders[0].fileData, '');
  assert.deepEqual(data, now());
  assert.equal(findFile(data, hash(sent.prescriptions[0].pdfData)), file('rx'));
});

test('files: editing every record with a file, or sending the report on, keeps each file exactly', () => {
  let data = now();
  for (const k of ['diagnosticOrders', 'patientDocuments', 'prescriptions']) {
    const sent = forBrowser(lab, 'hospital-admin', data);
    data = applyPatch(data, allowedOps(lab, 'hospital-admin', [rowsOp(k, ...sent[k].map((r: any) => ({ ...r, notes: 'edited' })))], data));
  }
  const old = now();
  for (const k of ['diagnosticOrders', 'patientDocuments', 'prescriptions']) assert.deepEqual(data[k], old[k].map((r: any) => ({ ...r, notes: 'edited' })));
  const order = forBrowser(lab, 'hospital-admin', data).diagnosticOrders[0];
  data = applyPatch(data, allowedOps(lab, 'hospital-admin', [rowsOp('diagnosticOrders', { ...order, fileData: order.finalFileData, status: 'Completed' })], data));
  assert.equal(data.diagnosticOrders[0].fileData, file('one'));
  // a whole list, a new file, and removing a file on purpose
  const all = forBrowser(lab, 'hospital-admin', data).patientDocuments;
  assert.equal((allowedOps(lab, 'hospital-admin', [{ t: 'set', k: 'patientDocuments', v: all }], data)[0] as any).v[0].fileData, file('photo', 'image/png'));
  assert.equal((allowedOps(lab, 'hospital-admin', [rowsOp('patientDocuments', { ...all[0], fileData: file('new') })], data)[0] as any).up[0].fileData, file('new'));
  assert.equal((allowedOps(lab, 'hospital-admin', [rowsOp('patientDocuments', { ...all[0], fileData: '' })], data)[0] as any).up[0].fileData, '');
});

test('files: a save of one edited record writes nothing to the file table', () => {
  const none: Rows = Object.fromEntries(tablesOf['hospital-admin'].map((t) => [t, []]));
  const reread = (rows: Rows): Rows => Object.fromEntries(Object.entries(rows).map(([t, list]) => [t, list.map((r) => fromDatabase(t, r))]));
  const before = reread(toRows('hospital-admin', now(), none)); const data = toDocument('hospital-admin', before);
  const doc = forBrowser(lab, 'hospital-admin', data).patientDocuments[0];
  const next = applyPatch(data, allowedOps(lab, 'hospital-admin', [rowsOp('patientDocuments', { ...doc, title: 'Aadhaar' })], data));
  const changes = compare(before, toRows('hospital-admin', next, before));
  assert.deepEqual(changes.map((c) => [c.table, c.remove.length, c.add.length, c.update.map((u) => u.columns)]), [[changes[0].table, 0, 0, [['title']]]]);
});

test('files: an unknown reference is refused, never stored', () => {
  const data = now(); const doc = forBrowser(lab, 'hospital-admin', data).patientDocuments[0];
  const replaced = applyPatch(data, [rowsOp('patientDocuments', { ...data.patientDocuments[0], fileData: file('other') })]);
  assert.throws(() => allowedOps(lab, 'hospital-admin', [rowsOp('patientDocuments', doc)], replaced), /changed or removed/);
  assert.throws(() => allowedOps(lab, 'hospital-admin', [rowsOp('patientDocuments', { ...doc, fileData: 'data:x;ref=1,' })], data), /changed or removed/);
});

test('files: a doctor and a department without patients reach no file of others', () => {
  const data = now(); const all = forBrowser(lab, 'hospital-admin', data);
  const mine = hash(all.prescriptions[0].pdfData); const others = hash(all.diagnosticOrders[1].fileData);
  const d1 = login('Clinical Services', 'd1');
  assert.ok(findFile(visible(d1, 'hospital-admin', data), mine));
  assert.equal(findFile(visible(d1, 'hospital-admin', data), others), undefined);
  for (const department of ['hr', 'inventory', 'facilities']) assert.equal(findFile(visible(login(department), 'hospital-admin', data), mine), undefined);
  assert.throws(() => allowedOps(d1, 'hospital-admin', [rowsOp('prescriptions', { ...all.prescriptions[0], pdfData: all.diagnosticOrders[1].fileData })], data), /changed or removed/);
});

test('database: a read that gets no answer ends with an error, and its connection is not used again', async () => {
  const seen: string[] = [];
  const pool = (query: () => Promise<any>): any => ({ getConnection: async () => ({ query, release: () => seen.push('release'), destroy: () => seen.push('destroy') }) });
  await assert.rejects(limited(pool(() => new Promise(() => {})), (db) => db.query('x') as any, 30), /did not answer/);
  await assert.rejects(limited(pool(async () => { throw new Error('sql'); }), (db) => db.query('x') as any, 30), /sql/);
  await assert.rejects(limited({ getConnection: () => new Promise(() => {}) } as any, async () => 1, 30), /did not answer/);
  assert.equal(await limited(pool(async () => 5), (db) => db.query('x') as any, 30), 5);
  assert.deepEqual(seen, ['destroy', 'destroy', 'release']);
});
