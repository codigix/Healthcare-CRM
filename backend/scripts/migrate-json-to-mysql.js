/**
 * Copies backend/data/store/*.json into the MySQL tables of json-to-mysql/schema.sql.
 * See docs/json-to-mysql/README.md for the mapping.
 *
 *   node scripts/migrate-json-to-mysql.js                              dry run: reads the JSON, never connects to a database
 *   node scripts/migrate-json-to-mysql.js --apply --env .env.local --database <name> --expect-host <hostname>
 *   optional: --source <folder>  --report <folder>
 *
 * Safety: only creates new tables and inserts new rows. It never drops, alters, updates or deletes. --apply refuses to run
 * unless the server's own hostname equals --expect-host. All rows go in as ONE transaction that is committed only when every
 * check passes. Running it again inserts nothing twice; a row that is already there with other content stops the run.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const root = path.resolve(__dirname, '..');
const M = JSON.parse(fs.readFileSync(path.join(__dirname, 'json-to-mysql', 'mapping.json'), 'utf8'));
const MODULES = ['hospital-admin', 'hr', 'inventory', 'finance', 'pharmacy'];
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
const APPLY = process.argv.includes('--apply');
const sha256 = (x) => crypto.createHash('sha256').update(x).digest('hex');
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isBlank = (v) => v === undefined || v === null || v === '';
const typeOf = (t, c) => M.tables[t].cols[c];
const q = (n) => `\`${n}\``;

// direct children of every mapped path, e.g. "hr.runs[]" -> ["id", "lines", ...]
const kids = {};
for (const p of Object.keys(M.paths)) { const m = p.match(/^(.*)\.([^.]+)$/); if (m && !/\[\]$/.test(p) && !p.endsWith('<key>')) (kids[m[1]] = kids[m[1]] || []).push(m[2]); }

// ---------------------------------------------------------------- values
function toDb(v, type, nullIfEmpty, where) {
  if (v === undefined || v === null) return null;
  const bad = () => { throw new Error(`${where}: ${JSON.stringify(v).slice(0, 80)} does not fit ${type}`); };
  if (/^(VARCHAR|CHAR|TEXT)/.test(type)) {
    if (typeof v !== 'string') bad();
    if (v === '' && nullIfEmpty) return null;
    const n = type.match(/\((\d+)\)/); if (n && [...v].length > +n[1]) bad();
    return v;
  }
  if (type === 'JSON') return JSON.stringify(v);
  if (v === '') return null;
  if (type === 'TINYINT(1)') { if (typeof v !== 'boolean') bad(); return v ? 1 : 0; }
  if (type === 'DATE') { if (!/^\d{4}-\d\d-\d\d$/.test(v) || Number.isNaN(Date.parse(v))) bad(); return v; }
  if (type === 'DATETIME(3)') { const d = new Date(v); if (Number.isNaN(+d) || d.toISOString() !== v) bad(); return v.replace('T', ' ').replace('Z', ''); }
  const n = Number(v); if (!Number.isFinite(n) || (typeof v !== 'number' && typeof v !== 'string')) bad();
  const scale = type === 'INT' || type === 'TINYINT' ? 0 : (type.match(/,(\d+)\)/) || [])[1];
  if (scale !== undefined && Number(n.toFixed(+scale)) !== n) bad();
  return n;
}
function fromDb(v, type) {
  if (v === null || v === undefined) return undefined;
  if (type === 'TINYINT(1)') return !!Number(v);
  if (type === 'DATETIME(3)') return `${v.replace(' ', 'T')}Z`;
  if (/^(INT|TINYINT|DECIMAL|DOUBLE|BIGINT)/.test(type)) return Number(v);
  return v;
}

// ---------------------------------------------------------------- JSON -> rows
function shred(source) {
  const rows = Object.fromEntries(Object.keys(M.tables).map((t) => [t, []]));
  const files = new Map();
  const put = (t, r) => { rows[t].push(r); return r; };
  const storeFile = (v) => {
    const m = v.match(/^data:([^,]*);base64,(.*)$/s); const buf = m && Buffer.from(m[2], 'base64');
    if (!m || buf.toString('base64') !== m[2]) throw new Error('a stored file is not a base64 data URL');
    const sha = sha256(v); const id = `${sha.slice(0, 8)}-${sha.slice(8, 12)}-${sha.slice(12, 16)}-${sha.slice(16, 20)}-${sha.slice(20, 32)}`;
    if (!files.has(id)) files.set(id, put('stored_files', { id, sha256: sha256(buf), mimeType: m[1], byteSize: buf.length, content: buf }));
    return id;
  };
  /** Fills `row` (of table t) from the object at path p. ctx: the record it belongs to. */
  function fill(o, p, t, row, ctx, extra) {
    for (const [f, v] of Object.entries(o)) {
      const fp = `${p}.${f}`; const m = M.paths[fp];
      if (v === undefined) continue;
      if (!m) { if (!extra) throw new Error(`${fp} is not in the mapping`); extra[f] = v; continue; }
      const where = `${ctx.id} ${fp}`;
      if (m.k === 'scalar') row[m.c] = toDb(v, m.y, m.n, where);
      else if (m.k === 'file') row[m.c] = isBlank(v) ? null : storeFile(v);
      else if (m.k === 'login') { if (!ctx.login) ctx.login = put(m.t, { staffId: ctx.id }); ctx.login[m.c] = toDb(v, m.y, m.n, where); }
      else if (v === null) continue;
      else if (m.k === 'obj') { if (!isObj(v)) throw new Error(`${where}: object expected`); fill(v, fp, t, row, ctx, null); }
      else if (m.k === 'taxded') for (const [name, amount] of Object.entries(v)) put(m.t, { parentId: ctx.id, lineSeq: ctx.seq, name, amount: toDb(amount, 'DECIMAL(14,2)', 0, where) });
      else if (m.k === 'cells') for (const [employeeId, week] of Object.entries(v)) week.forEach((s, dayIndex) => put(m.t, { rosterId: ctx.id, employeeId, dayIndex, shiftId: s === 'OFF' || s === '' ? null : s, isOff: s === 'OFF' ? 1 : 0 }));
      else if (m.k === 'dict') for (const [entryKey, x] of Object.entries(v)) {
        const r = put(m.t, { parentId: ctx.id, entryKey }); const one = M.paths[`${fp}.<key>`];
        if (one) r[one.c] = toDb(x, one.y, one.n, where); else fill(x, `${fp}.<key>`, m.t, r, ctx, null);
      }
      else if (m.k === 'log') v.forEach((x, seq) => {
        const r = put('record_logs', { module: p.split('.')[0], listName: f, recordId: ctx.id, seq }); const detail = {};
        for (const [g, y] of Object.entries(x)) {
          const c = (M.paths[`${fp}[].${g}`] || {}).c;
          if (!c || c === 'detail JSON') detail[g] = y; else r[c] = toDb(y, typeOf('record_logs', c), 0, where);
        }
        if (Object.keys(detail).length) r.detail = JSON.stringify(detail);
      });
      else if (m.k === 'list') v.forEach((x, seq) => {
        const r = put(m.t, 'lineSeq' in M.tables[m.t].cols ? { parentId: ctx.id, lineSeq: ctx.seq, seq } : { parentId: ctx.id, seq });
        const one = M.paths[`${fp}[]`];
        if (one) r[one.c] = toDb(x, one.y, one.n, where);
        else if ((M.paths[`${fp}[].<entry>`] || {}).k === 'snapshot') r.detail = JSON.stringify(x);
        else fill(x, `${fp}[]`, m.t, r, { id: ctx.id, seq }, null);
      });
      else throw new Error(`${fp}: unknown kind ${m.k}`);
    }
  }
  for (const [p, t] of Object.entries(M.collections)) {
    const [mod, name] = p.split('.');
    (source[mod].data[name] || []).forEach((rec, rowOrder) => {
      if (typeof rec.id !== 'string' || !rec.id) throw new Error(`${p}[${rowOrder}] has no id`);
      const row = put(t, { rowOrder }); const extra = {};
      fill(rec, `${p}[]`, t, row, { id: rec.id }, extra);
      if (Object.keys(extra).length) row.extra = JSON.stringify(extra);
    });
    // a new list, or a new non-list value, must not be lost silently
  }
  const special = { 'hr.counters': 1, 'hr.settings': 1, 'inventory.counters': 1, 'finance.counters': 1, 'pharmacy.counters': 1, 'pharmacy.links': 1, 'pharmacy.meta': 1, 'pharmacy.grnMoves': 1 };
  for (const mod of MODULES) {
    for (const k of Object.keys(source[mod].data)) if (!M.collections[`${mod}.${k}`] && !special[`${mod}.${k}`]) throw new Error(`${mod}.${k} is not in the mapping`);
    put('store_versions', { module: mod, version: source[mod].version, updatedAt: toDb(source[mod].updatedAt, 'DATETIME(3)') });
    for (const [counterKey, value] of Object.entries(source[mod].data.counters || {})) put('document_counters', { module: mod, counterKey, value: toDb(value, 'INT') });
  }
  for (const [section, data] of Object.entries(source.hr.data.settings)) put('hr_settings', { section, data: JSON.stringify(data) });
  const { links, meta, grnMoves } = source.pharmacy.data;
  for (const medicineId of new Set([...Object.keys(links), ...Object.keys(meta)])) {
    const { schedule, mrp, rack, storage, ...rest } = meta[medicineId] || {};
    if (Object.keys(rest).length) throw new Error(`pharmacy.meta.${medicineId}: ${Object.keys(rest)} is not in the mapping`);
    put('pharmacy_medicine_settings', { medicineId, itemId: links[medicineId] || null, schedule: toDb(schedule, 'VARCHAR(191)'), mrp: toDb(mrp, 'DECIMAL(14,2)'), rack: toDb(rack, 'VARCHAR(191)'), storage: toDb(storage, 'VARCHAR(191)') });
  }
  for (const [grnId, g] of Object.entries(grnMoves)) {
    put('pharmacy_grn_moves', { grnId, transferNo: g.transferNo, at: toDb(g.at, 'DATETIME(3)'), by: g.by, qty: toDb(g.qty, 'DECIMAL(14,4)') });
    g.itemIds.forEach((itemId, seq) => put('pharmacy_grn_move_items', { grnId, seq, itemId }));
  }
  return rows;
}

/** Rows for parents that other records point to but that are not in the JSON. They hold only the id and a legacy note. */
function addPlaceholders(rows) {
  const used = new Map();
  for (const [t, cols, to, ref, kind] of M.links) {
    if (kind !== 'in') continue;
    const have = new Set(rows[to].map((r) => r[ref[0]]));
    for (const r of rows[t]) { const v = r[cols[0]]; if (!isBlank(v) && !have.has(v)) { const k = `${to}|${v}`; used.set(k, (used.get(k) || 0) + 1); } }
  }
  const found = [...used.keys()].sort();
  for (const k of found) { const [t, id] = k.split('|'); rows[t].push({ id, isPlaceholder: 1, legacyNote: `MISSING - LEGACY: not in the source JSON; ${used.get(k)} record(s) in linked tables refer to it` }); }
  return found;
}

// ---------------------------------------------------------------- rows -> JSON (proves that nothing was lost)
function rebuild(rows) {
  const by = (t, keys) => { const m = new Map(); for (const r of rows[t]) { const k = keys.map((c) => r[c]).join('\u0000'); if (!m.has(k)) m.set(k, []); m.get(k).push(r); } return m; };
  const idx = {}; const find = (t, keys, vals) => { const k = `${t}:${keys}`; idx[k] = idx[k] || by(t, keys); return idx[k].get(vals.join('\u0000')) || []; };
  const files = new Map(rows.stored_files.map((f) => [f.id, `data:${f.mimeType};base64,${f.content.toString('base64')}`]));
  const json = (v) => (typeof v === 'string' ? JSON.parse(v) : v);
  const get = (r, c, y) => fromDb(r[c], y);
  const seqd = (a) => [...a].sort((x, y) => x.seq - y.seq);
  function read(p, t, row, ctx) {
    const o = {};
    for (const f of kids[p] || []) {
      const fp = `${p}.${f}`; const m = M.paths[fp]; let v;
      if (m.k === 'scalar') v = get(row, m.c, m.y);
      else if (m.k === 'file') v = row[m.c] ? files.get(row[m.c]) : undefined;
      else if (m.k === 'login') { const [r] = find(m.t, ['staffId'], [ctx.id]); v = r && get(r, m.c, m.y); }
      else if (m.k === 'obj') v = read(fp, t, row, ctx);
      else if (m.k === 'taxded') v = Object.fromEntries(find(m.t, ['parentId', 'lineSeq'], [ctx.id, ctx.seq]).map((r) => [r.name, Number(r.amount)]));
      else if (m.k === 'cells') { v = {}; for (const r of find(m.t, ['rosterId'], [ctx.id])) (v[r.employeeId] = v[r.employeeId] || [])[r.dayIndex] = Number(r.isOff) ? 'OFF' : r.shiftId || ''; }
      else if (m.k === 'dict') v = Object.fromEntries(find(m.t, ['parentId'], [ctx.id]).map((r) => { const one = M.paths[`${fp}.<key>`]; return [r.entryKey, one ? get(r, one.c, one.y) : read(`${fp}.<key>`, m.t, r, ctx)]; }));
      else if (m.k === 'log') v = seqd(find('record_logs', ['listName', 'recordId'], [f, ctx.id])).map((r) => {
        const x = {}; for (const g of kids[`${fp}[]`] || []) { const { c } = M.paths[`${fp}[].${g}`]; if (c && c !== 'detail JSON') x[g] = get(r, c, typeOf('record_logs', c)); }
        return Object.assign(x, r.detail ? json(r.detail) : {});
      });
      else if (m.k === 'list') {
        const deep = 'lineSeq' in M.tables[m.t].cols; const one = M.paths[`${fp}[]`];
        v = seqd(find(m.t, deep ? ['parentId', 'lineSeq'] : ['parentId'], deep ? [ctx.id, ctx.seq] : [ctx.id]))
          .map((r) => (one ? get(r, one.c, one.y) : (M.paths[`${fp}[].<entry>`] || {}).k === 'snapshot' ? json(r.detail) : read(`${fp}[]`, m.t, r, { id: ctx.id, seq: r.seq })));
      }
      if (v !== undefined) o[f] = v;
    }
    return o;
  }
  const out = Object.fromEntries(MODULES.map((m) => [m, {}]));
  for (const [p, t] of Object.entries(M.collections)) {
    const [mod, name] = p.split('.');
    out[mod][name] = rows[t].filter((r) => !Number(r.isPlaceholder || 0)).sort((a, b) => a.rowOrder - b.rowOrder)
      .map((r) => ({ ...read(`${p}[]`, t, r, { id: r.id }), ...(r.extra ? json(r.extra) : {}) }));
  }
  for (const r of rows.document_counters) (out[r.module].counters = out[r.module].counters || {})[r.counterKey] = r.value;
  out.hr.settings = Object.fromEntries(rows.hr_settings.map((r) => [r.section, json(r.data)]));
  const s = rows.pharmacy_medicine_settings;
  out.pharmacy.links = Object.fromEntries(s.filter((r) => r.itemId).map((r) => [r.medicineId, r.itemId]));
  out.pharmacy.meta = Object.fromEntries(s.map((r) => [r.medicineId, { schedule: r.schedule, mrp: get(r, 'mrp', 'DECIMAL'), rack: r.rack, storage: r.storage }]));
  out.pharmacy.grnMoves = Object.fromEntries(rows.pharmacy_grn_moves.map((g) => [g.grnId, { transferNo: g.transferNo, at: get(g, 'at', 'DATETIME(3)'), by: g.by, qty: Number(g.qty), itemIds: seqd(rows.pharmacy_grn_move_items.filter((i) => i.grnId === g.grnId)).map((i) => i.itemId) }]));
  return out;
}

/** Lists every difference. Not counted: a missing field, null, "" and an empty list/object are the same; 5 and "5" are the same in number columns. */
function differences(a, b, p, out) {
  const none = (v) => isBlank(v) || (typeof v === 'object' && Object.values(v).every(none));
  if (none(a) && none(b)) return out;
  if (Array.isArray(a) && Array.isArray(b)) { if (a.length !== b.length) out.push(`${p}: ${a.length} / ${b.length} entries`); else a.forEach((x, i) => differences(x, b[i], `${p}[${(x && x.id) || i}]`, out)); return out; }
  if (isObj(a) && isObj(b)) { for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) differences(a[k], b[k], `${p}.${k}`, out); return out; }
  if (a === b || (typeof a !== typeof b && [a, b].every((v) => ['string', 'number'].includes(typeof v)) && !isBlank(a) && !isBlank(b) && Number(a) === Number(b))) return out;
  out.push(p); return out;
}

// ---------------------------------------------------------------- business checks, run on the JSON and on the data read back from MySQL
function businessChecks(S) {
  const h = S['hospital-admin']; const { hr } = S; const inv = S.inventory; const f = S.finance; const ph = S.pharmacy; const c = [];
  const n = (x) => Number(x) || 0; const sum = (a, k) => Math.round((a || []).reduce((s, x) => s + n(typeof k === 'function' ? k(x) : x[k]), 0) * 1e4) / 1e4;
  const far = (a, b, t = 0.011) => Math.abs(a - b) > t; const add = (area, name, expected, found) => c.push({ area, name, expected, found, ok: expected === found });
  const total = (area, name, v) => c.push({ area, name, expected: null, found: v, ok: true });
  const bk = (b) => [b.itemId, b.warehouseId, b.batchNo].join('|'); const net = {}; inv.ledger.forEach((l) => { net[bk(l)] = (net[bk(l)] || 0) + n(l.qtyIn) - n(l.qtyOut); });
  total('Hospital', 'Patients', h.patients.length); total('Hospital', 'Admissions', h.admissions.length); total('HR', 'Employees', hr.employees.length);
  add('Stock', 'Batch quantity = ledger in - out', sum(inv.batches, 'qty'), sum(inv.ledger, (l) => n(l.qtyIn) - n(l.qtyOut)));
  add('Stock', 'Batches that differ from their ledger', 0, inv.batches.filter((b) => far(net[bk(b)] || 0, b.qty)).length);
  add('Stock', 'GRN lines that do not add up', 0, inv.grns.flatMap((g) => g.lines).filter((l) => far(n(l.acceptedQty) + n(l.rejectedQty) + n(l.quarantineQty), n(l.receivedQty))).length);
  add('Stock', 'Purchase orders that do not add up', 0, inv.pos.filter((p) => far(p.taxable + p.tax + n(p.freight), p.total)).length);
  total('Stock', 'Ledger value', sum(inv.ledger, 'value')); total('Stock', 'Medicine stock (hospital list)', sum(h.medicineStock, 'stock'));
  total('Billing', 'Bills, net total', sum(f.bills, 'net')); total('Billing', 'Bills, paid total', sum(f.bills, 'paid')); total('Billing', 'Bills, balance total', sum(f.bills, 'balance'));
  add('Billing', 'Bills whose lines differ from net', 0, f.bills.filter((b) => far(sum(b.lines, 'amount'), b.net)).length);
  add('Billing', 'Bills whose balance is wrong (not cancelled)', 0, f.bills.filter((b) => b.status !== 'Cancelled' && far(b.net - b.paid + n(b.refunded), b.balance)).length);
  total('Billing', 'Pharmacy bills, net total', sum(ph.bills, 'net')); add('Billing', 'Pharmacy bills whose balance is wrong', 0, ph.bills.filter((b) => far(b.net - b.paid - n(b.returned) + n(b.refunded), b.balance)).length);
  const nos = new Set(f.payments.map((p) => p.no)); total('Payments', 'Payments, net total', sum(f.payments, 'amount')); total('Payments', 'Pharmacy receipts total', sum(ph.bills, (b) => sum(b.payments, 'amount')));
  add('Payments', 'Bills whose payments differ from paid', 0, f.bills.concat(ph.bills).filter((b) => far(sum(b.payments, 'amount'), b.paid)).length);
  add('Payments', 'Receipts missing from the payments list', 0, f.bills.flatMap((b) => b.payments || []).filter((p) => !nos.has(p.receiptNo)).length);
  total('Payments', 'Bank money in', sum(f.bankTxns, 'inAmt')); total('Payments', 'Bank money out', sum(f.bankTxns, 'outAmt'));
  add('Payments', 'Advances whose balance is wrong', 0, f.advances.filter((a) => far(a.amount - n(a.used) - n(a.refunded), a.balance)).length);
  add('Journals', 'Total debit = total credit', sum(f.journals, 'debit'), sum(f.journals, 'credit')); add('Journals', 'Journals whose lines do not balance', 0, f.journals.filter((j) => far(sum(j.lines, 'debit'), sum(j.lines, 'credit'), 0.004) || far(sum(j.lines, 'debit'), j.debit)).length);
  add('Payroll', 'One attendance record per employee and day', hr.attendance.length, new Set(hr.attendance.map((a) => a.employeeId + a.date)).size);
  for (const r of hr.runs) { const l = r.lines.filter((x) => !x.skipped); add('Payroll', `${r.month}: gross of the lines = run total`, sum(l, 'grossEarned'), r.totals.gross); add('Payroll', `${r.month}: net of the lines = run total`, sum(l, 'net'), r.totals.net); add('Payroll', `${r.month}: PF of the lines = run total`, sum(l, (x) => x.epf.employee + x.epf.vpf), r.totals.epfEe); add('Payroll', `${r.month}: TDS of the lines = run total`, sum(l, (x) => x.tax.tds), r.totals.tds); }
  add('Source data', 'HR employees whose staff record does not point back', 0, hr.employees.filter((e) => e.adminStaffId && (h.staff.find((s) => s.id === e.adminStaffId) || {}).hrEmployeeId !== e.id).length);
  const open = h.admissions.filter((a) => a.status === 'Admitted'); add('Source data', 'Open admissions whose bed is not Occupied', 0, open.filter((a) => (h.beds.find((b) => b.id === a.bedId) || {}).status !== 'Occupied').length);
  add('Source data', 'Occupied beds without an open admission', 0, h.beds.filter((b) => b.status === 'Occupied' && !open.some((a) => a.bedId === b.id)).length);
  return c;
}

// ---------------------------------------------------------------- report
const report = []; const check = (area, name, expected, found, ok = String(expected) === String(found)) => { report.push({ area, name, expected, found, result: ok ? 'PASS' : 'FAIL' }); return ok; };
const failed = () => report.filter((r) => r.result === 'FAIL');
function writeReport(status, recordLog) {
  const width = Math.max(...report.map((r) => r.name.length));
  for (const r of report) console.log(`${r.result}  ${r.area.padEnd(12)} ${r.name.padEnd(width)}  ${r.expected} | ${r.found}`);
  console.log(`\n${status}: ${report.length - failed().length} passed, ${failed().length} failed`);
  const dir = arg('report'); if (!dir) return;
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'report.json'), JSON.stringify({ status, at: new Date().toISOString(), report }, null, 1));
  if (recordLog) fs.writeFileSync(path.join(dir, 'records.log'), recordLog.join('\n'));
}
/** Compares the data that went in with the data that comes out, field by field, and repeats the business checks on it. */
function compareData(source, rows) {
  const back = rebuild(rows);
  for (const m of MODULES) { const d = differences(source[m].data, back[m], m, []); check('Fields', `${m}: every field equals the JSON`, 0, d.length); d.slice(0, 5).forEach((x) => console.log('   differs:', x)); }
  const want = businessChecks(Object.fromEntries(MODULES.map((m) => [m, source[m].data]))); const got = businessChecks(back);
  want.forEach((w, i) => {
    const g = got[i]; const same = w.found === g.found && w.expected === g.expected;
    if (w.ok || w.area !== 'Source data') check(g.area, g.name, w.expected ?? w.found, g.found, same && g.ok);
    else check(g.area, `${g.name} (already so in the JSON, kept)`, w.found, g.found, same);
  });
}

(async () => {
  // Read each file once: the checksum and the imported data are the same bytes.
  const dir = path.resolve(arg('source', path.join(root, 'data', 'store')));
  const source = {}; const sums = {};
  for (const m of MODULES) { const buf = fs.readFileSync(path.join(dir, `${m}.json`)); sums[m] = sha256(buf); source[m] = JSON.parse(buf.toString('utf8')); if (!isObj(source[m].data)) throw new Error(`${m}.json has no data`); }
  const rows = shred(source); const placeholders = addPlaceholders(rows);
  const total = Object.values(rows).reduce((a, r) => a + r.length, 0);
  console.log(`${dir}: ${total} rows for ${Object.values(rows).filter((r) => r.length).length} tables, ${placeholders.length} placeholders\n`);
  const agreed = check('Placeholders', 'Missing parents are exactly the approved list', M.placeholders.length, placeholders.length, JSON.stringify(placeholders) === JSON.stringify(M.placeholders));
  const unmapped = Object.values(rows).flat().filter((r) => r.extra).length; check('Fields', 'Records with a field that is not in the mapping', 0, unmapped);
  if (!agreed) { writeReport('STOPPED: the JSON changed since the mapping was approved'); process.exit(1); }
  if (!APPLY) { compareData(source, rows); writeReport('DRY RUN (no database used)'); process.exit(failed().length ? 1 : 0); }

  const env = require('dotenv').parse(fs.readFileSync(path.resolve(root, arg('env', '.env.local'))));
  const database = arg('database'); const host = arg('expect-host');
  if (!database || !host) throw new Error('--apply needs --database and --expect-host');
  const db = await require('mysql2/promise').createConnection({ host: env.DB_HOST, port: +env.DB_PORT || 3306, user: env.DB_USER, password: env.DB_PASSWORD, database, dateStrings: true, charset: 'utf8mb4_unicode_ci', connectTimeout: 15000 });
  const all = async (sql, p) => (await db.query(sql, p))[0];
  try {
    const [srv] = await all('SELECT @@hostname h, DATABASE() d'); if (srv.h !== host) throw new Error(`Connected to "${srv.h}", not "${host}". Nothing was changed.`);
    const [lock] = await all("SELECT GET_LOCK('medixpro-json-migration', 5) ok"); if (!lock.ok) throw new Error('Another migration is running');
    const mine = Object.keys(M.tables); const existing = (await all('SELECT TABLE_NAME t FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() ORDER BY 1')).map((r) => r.t);
    const others = existing.filter((t) => !mine.includes(t)); const ours = existing.filter((t) => mine.includes(t));
    if (ours.length && !ours.includes('migration_runs')) throw new Error(`Tables with the new names already exist: ${ours.join(', ')}. Nothing was changed.`);
    const colsOf = async () => { const o = {}; for (const r of await all('SELECT TABLE_NAME t, COLUMN_NAME c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE()')) (o[r.t] = o[r.t] || []).push(r.c); return o; };
    const sumsOf = async () => JSON.stringify(others.length ? await all(`CHECKSUM TABLE ${others.map(q).join(', ')}`) : []); const before = { cols: await colsOf(), sum: await sumsOf() };

    // New tables only. The file holds nothing but CREATE TABLE IF NOT EXISTS; forward references need the check switched off for this session.
    const ddl = fs.readFileSync(path.join(__dirname, 'json-to-mysql', 'schema.sql'), 'utf8').replace(/^--.*$/gm, '').split(/;\s*\n/).map((s) => s.trim()).filter(Boolean);
    if (ddl.length !== mine.length || ddl.some((s) => !s.startsWith('CREATE TABLE IF NOT EXISTS'))) throw new Error('schema.sql may only create the mapped tables');
    await db.query('SET SESSION foreign_key_checks = 0'); for (const s of ddl) await db.query(s);
    const now = await colsOf(); const wrong = mine.filter((t) => Object.keys(M.tables[t].cols).sort().join() !== [...(now[t] || [])].sort().join());
    if (!check('Schema', 'New tables with the mapped columns', mine.length, mine.length - wrong.length)) throw new Error(`Unexpected columns in ${wrong.join(', ')}`);

    const started = new Date(); const log = []; const stat = {}; const track = ['migration_runs', 'migration_failures'];
    const tables = mine.filter((t) => !track.includes(t)); const pkOf = (t, r) => M.tables[t].pk.map((c) => r[c]).join('|');
    const norm = (v, type) => (v === null || v === undefined ? null : type === 'LONGBLOB' ? sha256(v) : type === 'JSON' ? JSON.stringify(sortKeys(typeof v === 'string' ? JSON.parse(v) : v)) : /^(INT|TINYINT|DECIMAL|DOUBLE)/.test(type) ? Number(v) : v);
    const sortKeys = (v) => (Array.isArray(v) ? v.map(sortKeys) : isObj(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])])) : v);
    const same = (t, a, b) => Object.entries(M.tables[t].cols).every(([c, y]) => norm(a[c], y) === norm(b[c], y) || (c === 'isPlaceholder' && !Number(a[c] || 0) && !Number(b[c] || 0)));
    const track1 = async (status) => { for (const m of MODULES) { const s = stat[m] || {}; await db.query('INSERT INTO migration_runs SET ?', { id: crypto.randomUUID(), sourceFile: `${m}.json`, sourceSha256: sums[m], startedAt: started.toISOString().replace('T', ' ').replace('Z', ''), finishedAt: new Date().toISOString().replace('T', ' ').replace('Z', ''), processed: s.processed || 0, inserted: status === 'COMPLETED' ? s.inserted || 0 : 0, skipped: s.skipped || 0, failed: status === 'COMPLETED' ? 0 : failed().length || 1, status }); } };
    const moduleOf = {}; for (const [p, t] of Object.entries(M.paths).map(([p, m]) => [p, m.t])) if (t && !moduleOf[t]) moduleOf[t] = p.split('.')[0];
    const modOf = (t, r) => (r.module && MODULES.includes(r.module) ? r.module : moduleOf[t] || (t.startsWith('pharmacy') ? 'pharmacy' : t.startsWith('hr') ? 'hr' : 'hospital-admin'));

    await db.beginTransaction();
    try {
      for (const t of tables) {
        const cols = Object.keys(M.tables[t].cols); const have = new Map((await all(`SELECT * FROM ${q(t)}`)).map((r) => [pkOf(t, r), r])); const fresh = [];
        for (const r of rows[t]) {
          const s = (stat[modOf(t, r)] = stat[modOf(t, r)] || { processed: 0, inserted: 0, skipped: 0 }); s.processed++;
          const old = have.get(pkOf(t, r));
          if (!old) { fresh.push(r); s.inserted++; log.push(`${t}\t${pkOf(t, r)}\tinserted`); } else if (same(t, old, r)) { s.skipped++; log.push(`${t}\t${pkOf(t, r)}\tskipped, already there`); } else throw new Error(`${t} ${pkOf(t, r)} is already in MySQL with other content. Nothing is overwritten.`);
        }
        for (let i = 0; i < fresh.length; i += 200) await db.query(`INSERT INTO ${q(t)} (${cols.map(q).join(', ')}) VALUES ?`, [fresh.slice(i, i + 200).map((r) => cols.map((c) => (c === 'isPlaceholder' ? r[c] || 0 : r[c] ?? null)))]);
      }
      // ---- validation on what MySQL now holds, before the commit
      const stored = {}; let countBad = 0; let rowBad = 0;
      for (const t of tables) { stored[t] = await all(`SELECT * FROM ${q(t)}`); if (stored[t].length !== rows[t].length) { countBad++; console.log(`   ${t}: ${rows[t].length} expected, ${stored[t].length} found`); } const m = new Map(stored[t].map((r) => [pkOf(t, r), r])); rowBad += rows[t].filter((r) => !m.has(pkOf(t, r)) || !same(t, m.get(pkOf(t, r)), r)).length; }
      check('Counts', 'Tables whose row count differs', 0, countBad); check('Counts', 'Rows in MySQL', total, Object.values(stored).reduce((a, r) => a + r.length, 0)); check('Counts', 'Rows whose content differs', 0, rowBad);
      check('Placeholders', 'Placeholder rows', M.placeholders.length, Object.values(stored).flat().filter((r) => Number(r.isPlaceholder || 0)).length);
      const orphans = async (kinds) => { let bad = 0; let n = 0; for (const [t, c, to, ref, kind] of M.links) { if (!kinds.includes(kind) || track.includes(t)) continue; const [r] = await all(`SELECT COUNT(*) n, SUM(p.${q(ref[0])} IS NULL) bad FROM ${q(t)} c LEFT JOIN ${q(to)} p ON ${c.map((x, i) => `p.${q(ref[i])} = c.${q(x)}`).join(' AND ')} WHERE ${c.map((x) => `c.${q(x)} IS NOT NULL`).join(' AND ')}`); bad += Number(r.bad || 0); n += r.n; } return { bad, n }; };
      const inside = await orphans(['in', 'own']); check('Links', `Broken foreign keys (${inside.n} links checked)`, 0, inside.bad);
      const cross = await orphans(['cross']); const phIds = new Set(placeholders);
      const known = M.links.filter((l) => l[4] === 'cross').reduce((a, [t, c, to]) => { const ids = new Set(rows[to].map((r) => r.id)); return a + rows[t].filter((r) => !isBlank(r[c[0]]) && !ids.has(r[c[0]]) && !phIds.has(`${to}|${r[c[0]]}`)).length; }, 0);
      check('Links', `Links between modules without a parent (${cross.n} checked; known, documented)`, known, cross.bad);
      const [{ n: fks }] = await all('SELECT COUNT(*) n FROM information_schema.REFERENTIAL_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME IN (?)', [mine]); check('Schema', 'Foreign keys in place', M.links.filter((l) => l[4] !== 'cross').length, fks);
      compareData(source, stored);
      // totals added up by MySQL itself, independent of the code above
      const money = (a, k) => a.reduce((s, x) => s + Math.round(Number(x[k] || 0) * 100), 0) / 100; const d = Object.fromEntries(MODULES.map((m) => [m, source[m].data]));
      for (const [area, name, sql, want] of [
        ['Stock', 'SQL: quantity in batches', 'SELECT SUM(qty) v FROM inventory_batches', money(d.inventory.batches, 'qty')],
        ['Billing', 'SQL: bills net', `SELECT SUM(amount) v FROM ${q(M.collections['finance.bills'])}`, money(d.finance.bills, 'net')],
        ['Billing', 'SQL: bill lines', 'SELECT SUM(amount) v FROM invoice_items', money(d.finance.bills.flatMap((b) => b.lines), 'amount')],
        ['Billing', 'SQL: pharmacy bills net', 'SELECT SUM(net) v FROM pharmacy_bills', money(d.pharmacy.bills, 'net')],
        ['Payments', 'SQL: payments', 'SELECT SUM(amount) v FROM finance_payments', money(d.finance.payments, 'amount')],
        ['Journals', 'SQL: journal line debit', 'SELECT SUM(debit) v FROM finance_journals_lines', money(d.finance.journals, 'debit')],
        ['Journals', 'SQL: journal line credit', 'SELECT SUM(credit) v FROM finance_journals_lines', money(d.finance.journals, 'credit')],
        ['Payroll', 'SQL: net pay', 'SELECT SUM(net) v FROM hr_payroll_lines', money(d.hr.runs.map((r) => r.totals), 'net')],
      ]) check(area, name, want, Number((await all(sql))[0].v));
      const after = await colsOf(); check('Untouched', 'Existing tables whose columns changed', 0, others.filter((t) => JSON.stringify(after[t]) !== JSON.stringify(before.cols[t])).length);
      check('Untouched', `Existing tables (${others.length}) have the same content`, 'same', (await sumsOf()) === before.sum ? 'same' : 'changed');
      if (failed().length) throw new Error('A check failed');
      await track1('COMPLETED'); await db.commit();
    } catch (e) {
      await db.rollback(); await track1('ROLLED BACK').catch(() => {});
      await db.query('INSERT INTO migration_failures (jsonPath, recordId, reason) VALUES (NULL, NULL, ?)', [e.message]).catch(() => {});
      if (report.length) writeReport('ROLLED BACK: no rows were kept', log); throw e;
    }
    const s = Object.values(stat).reduce((a, x) => ({ i: a.i + x.inserted, k: a.k + x.skipped }), { i: 0, k: 0 });
    writeReport(`COMMITTED to ${database} on ${srv.h}: ${s.i} rows inserted, ${s.k} already there`, log);
  } finally { await db.end(); }
})().catch((e) => { console.error('\nMIGRATION STOPPED:', e.message); process.exit(1); });
