/**
 * Pharmacy business rules (frontend only). One place for every rule, so every Pharmacy page behaves the same.
 *
 * Workflow: Doctor prescription -> Prescription Queue (main DB `pharmacyOrders`) -> availability check -> batch & expiry
 * verification -> dispensing (batch stock out of the Pharmacy Store, FEFO) -> pharmacy bill -> stock deduction.
 * Shortage: purchase request (Inventory PR, department Pharmacy) -> procurement review -> RFQ / quotations -> PO approval
 * -> goods receipt + QC -> GRN -> stock in the Pharmacy Store -> dispensing.
 *
 * Other modules are only used through their public functions:
 *   main DB:   getDb / create / update / remove / transaction, consultation.dispense / markUnavailable / stockFor
 *   inventory: commit + stockIn / stockOutBatch, savePR, saveAdjustment ...
 */
import { create as dbCreate, getDb, remove as dbRemove, transaction, update as dbUpdate, DbError, type Db, type Row } from '../db';
import { dispense as rxDispense, markUnavailable as rxMarkUnavailable, stockFor, patientLabel, ROUTES, FOOD } from '../consultation';
import { FREQUENCIES } from '../clinical';
import { type Actor, type InvDb, type Rec, InvError, actorName, addDays, blank, byId, commit, getInv, logTo, nextCode, norm, nowIso, round2, today } from '../inventory/store';
import { heldQty, isExpired, itemOf, onHand, stockIn, stockOutBatch } from '../inventory/stock';
import { GST_RATES } from '../inventory/items';
import { savePR, poPending } from '../inventory/procurement';
import { dispatchTransfer, receiveTransfer, saveAdjustment } from '../inventory/operations';
import { type PRec, type PhDb, PhError, getPh, phCommit, phNo, phUid } from './store';
import { phCan } from './roles';
import { getFin } from '../finance/store';

export type PhUser = { name: string; role: string; department?: string };
/** The Medicine Master row a prescription line refers to (same matching as the existing dispensing rule). */
export const rxMed = (db: Db, line: any) => stockFor(db, line as { medicine: string; generic?: string; strength?: string });

// ================================================================ constants
export const FORMS = ['Tablet', 'Capsule', 'Syrup', 'Injection', 'Infusion', 'Inhaler', 'Sachet', 'Ointment', 'Drops', 'Other'];
export const CATEGORIES = ['Analgesic / Antipyretic', 'Antibiotic', 'Cardiovascular', 'Antidiabetic', 'Gastrointestinal', 'Antihistamine / Allergy', 'Respiratory', 'Vitamin / Supplement', 'Neurological', 'Injection / IV', 'Psychotropic', 'Opioid Analgesic', 'Other'];
export const SCHEDULES = ['OTC', 'Schedule G', 'Schedule H', 'Schedule H1', 'Schedule X', 'NDPS'];
export const CONTROLLED = ['Schedule H1', 'Schedule X', 'NDPS'];
export const STORAGE = ['Room temperature (below 25 °C)', 'Cool place (8-15 °C)', 'Refrigerated (2-8 °C)', 'Protect from light and moisture'];
export const ID_PROOFS = ['Aadhaar Card', 'PAN Card', 'Driving Licence', 'Passport', 'Voter ID', 'Hospital UHID Card'];
export const PAY_MODES = ['Cash', 'Card', 'UPI', 'Insurance'];
export const RETURN_REASONS = ['Therapy changed by doctor', 'Adverse drug reaction', 'Patient discharged', 'Excess quantity', 'Wrong medicine dispensed', 'Other'];
export const RETURN_CONDITIONS = ['Resaleable', 'Damaged / Opened', 'Expired'];
export const MAX_DISCOUNT = 20;

export const isControlled = (meta?: Record<string, any>) => CONTROLLED.includes(meta?.schedule);
export const needsWitness = (meta?: Record<string, any>) => ['Schedule X', 'NDPS'].includes(meta?.schedule);
const fail = (e: Record<string, string>) => { const k = Object.keys(e); if (k.length) throw new PhError(k.length === 1 ? e[k[0]] : `Please correct the ${k.length} fields marked in red`); };
const whole = (v: any) => !blank(v) && Number.isInteger(Number(v));

// ================================================================ pharmacy store warehouse
/** The inventory warehouse that is the pharmacy's own store. */
export function pharmacyStore(inv: InvDb): Rec | undefined {
  return inv.warehouses.find((w) => w.status === 'Active' && w.type === 'Pharmacy Store' && w.department === 'Pharmacy')
    || inv.warehouses.find((w) => w.status === 'Active' && w.type === 'Pharmacy Store');
}
export function pharmacyStoreId(inv: InvDb): string {
  const w = pharmacyStore(inv);
  if (!w) throw new PhError('No active Pharmacy Store warehouse exists. Add one in Inventory > Warehouse Master (type "Pharmacy Store").');
  return w.id;
}
export const mainStoreId = (inv: InvDb) => inv.warehouses.find((w) => w.status === 'Active' && w.isMain === 'Yes')?.id || '';

// ================================================================ audit
export function audit(d: PhDb, user: Actor, area: string, action: string, ref = '', note = '') {
  d.audit.push({ id: phUid('aud'), at: nowIso(), by: actorName(user), role: user?.role || '', area, action, ref, note });
}

// ================================================================ medicine <-> inventory item link
export const medOf = (db: Db, id: string) => db.medicineStock.find((m) => m.id === id);
export const metaOf = (ph: PhDb, medId: string) => ph.meta[medId] || {};

const UNIT_BY_FORM: Record<string, string> = { Tablet: 'Tablet', Capsule: 'Capsule', Syrup: 'Bottle', Injection: 'Vial', Infusion: 'Bottle', Inhaler: 'Piece', Sachet: 'Pack', Ointment: 'Piece', Drops: 'Bottle', Other: 'Piece' };
const FORM_BY_UNIT: Record<string, string> = { Tablet: 'Tablet', Strip: 'Tablet', Capsule: 'Capsule', Vial: 'Injection', Ampoule: 'Injection', Bottle: 'Infusion' };
const unitIdFor = (inv: InvDb, form: string) => inv.units.find((u) => norm(u.name) === norm(UNIT_BY_FORM[form] || 'Piece'))?.id || inv.units[0]?.id || '';
const categoryIdFor = (inv: InvDb, form: string) => {
  const want = form === 'Injection' ? 'Injections' : form === 'Infusion' ? 'IV Fluids' : 'Tablets & Capsules';
  return inv.categories.find((c) => c.name === want)?.id || inv.categories[0]?.id || '';
};
function manufacturerIdFor(inv: InvDb, name: string): string {
  const n = String(name || '').trim(); if (!n) return '';
  const m = inv.manufacturers.find((x) => norm(x.name) === norm(n));
  if (m) return m.id;
  const rec = { id: `mfr_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, code: nextCode(inv.manufacturers, 'code', 'MFR-', 3), name: n, country: 'India', status: 'Active' };
  inv.manufacturers.push(rec); return rec.id;
}
const validDate = (s: any) => (/^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) ? String(s) : '');

/**
 * Links every Medicine Master row to an inventory item (creating the item when needed) and loads the opening stock of
 * unlinked medicines into the Pharmacy Store as a batch. Runs on every Pharmacy page; does nothing once all are linked.
 */
export function ensureLinks(user: Actor) {
  const db = getDb(); const ph = getPh(); const inv = getInv();
  const wh = pharmacyStore(inv)?.id; if (!wh) return;
  const todo = db.medicineStock.filter((m) => !ph.links[m.id] || !byId(inv.items, ph.links[m.id]));
  const linked = new Set(Object.values(ph.links));
  // Medicines bought through Inventory into the Pharmacy Store that the Medicine Master does not list yet.
  const bought = new Set(Object.values(ph.grnMoves || {}).flatMap((m) => m.itemIds || []));
  const orphans = inv.items.filter((i) => (i.itemType === 'Medicine' || bought.has(i.id)) && !linked.has(i.id) && !db.medicineStock.some((m) => norm(m.name) === norm(i.name))
    && inv.batches.some((b) => b.itemId === i.id && b.warehouseId === wh));
  if (!todo.length && !orphans.length) return;

  const newLinks: Record<string, string> = {}; const newMeta: Record<string, any> = {};
  if (orphans.length) {
    transaction((tx) => {
      for (const it of orphans) {
        const unit = byId(inv.units, it.unitId)?.name || ''; const bs = inv.batches.filter((b) => b.itemId === it.id && b.warehouseId === wh && b.qty > 0).sort((a, b) => String(a.expiryDate).localeCompare(String(b.expiryDate)));
        const price = bs.find((b) => b.mrp > 0)?.mrp || round2((bs[0]?.rate || 1) * 1.2);
        const r = tx.create('medicineStock', { name: it.name, generic: it.genericName || '', strength: '', form: FORM_BY_UNIT[unit] || 'Other', category: FORM_BY_UNIT[unit] === 'Injection' ? 'Injection / IV' : 'Other', manufacturer: byId(inv.manufacturers, it.manufacturerId)?.name || '', stock: onHand(inv, it.id, wh), unitPrice: price, reorderLevel: it.reorderLevel || 0, status: it.status === 'Active' ? 'Active' : 'Inactive', batchNo: bs[0]?.batchNo || '', expiryDate: bs[0]?.expiryDate || '' }) as Row;
        newLinks[r.id] = it.id; newMeta[r.id] = { schedule: 'Schedule H', mrp: price, rack: bs[0]?.location || '', storage: STORAGE[0] };
      }
    });
  }
  if (todo.length) {
    commit((d) => {
      for (const m of todo) {
        let it = d.items.find((i) => norm(i.name) === norm(m.name));
        if (!it) {
          const at = nowIso();
          it = { id: `itm_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`, code: nextCode(d.items, 'code', 'ITM-'), name: m.name, categoryId: categoryIdFor(d, m.form), itemType: 'Medicine', genericName: m.generic || m.name,
            manufacturerId: manufacturerIdFor(d, m.manufacturer), brandId: '', unitId: unitIdFor(d, m.form), packSize: 1, hsnCode: '30049099', gstRate: 12,
            minStock: Math.max(0, Math.floor(Number(m.reorderLevel || 0) / 2)), maxStock: Math.max(10, Number(m.reorderLevel || 0) * 5), reorderLevel: Number(m.reorderLevel || 0), barcode: '', status: m.status === 'Inactive' ? 'Inactive' : 'Active', createdAt: at, updatedAt: at, createdBy: actorName(user) };
          d.items.push(it);
          d.history.push({ id: `his_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, entity: 'item', recordId: it.id, action: 'Created', changes: [], note: `Linked from the Pharmacy Medicine Master (${m.name})`, by: actorName(user), role: user?.role || '', at });
        }
        const hasStock = d.batches.some((b) => b.itemId === it!.id && b.warehouseId === wh);
        if (!hasStock && Number(m.stock) > 0) {
          const price = Number(m.unitPrice) || 1;
          stockIn(d, { itemId: it.id, warehouseId: wh, batchNo: String(m.batchNo || `OPEN-${String(m.id).slice(-4).toUpperCase()}`), expiryDate: validDate(m.expiryDate) || addDays(today(), 365), qty: Number(m.stock), rate: round2(price * 0.75), mrp: price, location: '', source: 'Pharmacy opening stock' },
            { txnType: 'Opening Stock', refType: 'Opening', refNo: 'PHARMACY-OPENING', user, party: 'Pharmacy opening balance', department: 'Pharmacy' });
        }
        newLinks[m.id] = it.id;
        if (!ph.meta[m.id]) newMeta[m.id] = { schedule: m.category === 'Antibiotic' ? 'Schedule H1' : 'Schedule H', mrp: Number(m.unitPrice) || 0, rack: '', storage: STORAGE[0] };
      }
    });
  }
  phCommit((d) => {
    Object.assign(d.links, newLinks);
    for (const [k, v] of Object.entries(newMeta)) d.meta[k] = { ...v, ...(d.meta[k] || {}) };
    audit(d, user, 'Medicine Master', 'Medicines linked to pharmacy stock', '', `${Object.keys(newLinks).length} medicine(s)`);
  });
  syncMirror();
}

/** Keeps `medicineStock.stock` (shown to doctors) equal to the usable stock in the Pharmacy Store, with the next batch to issue. */
export function syncMirror() {
  const db = getDb(); const ph = getPh(); const inv = getInv();
  const wh = pharmacyStore(inv)?.id; if (!wh) return;
  const changes: [string, Record<string, any>][] = [];
  for (const m of db.medicineStock) {
    const itemId = ph.links[m.id]; if (!itemId || !byId(inv.items, itemId)) continue;
    const qty = onHand(inv, itemId, wh);
    const next = inv.batches.filter((b) => b.itemId === itemId && b.warehouseId === wh && b.status === 'Available' && b.qty > 0 && !isExpired(b)).sort((a, b) => String(a.expiryDate || '9999').localeCompare(String(b.expiryDate || '9999')))[0];
    const patch: Record<string, any> = {};
    if (Number(m.stock) !== qty) patch.stock = qty;
    if (next && (m.batchNo !== next.batchNo || m.expiryDate !== next.expiryDate)) { patch.batchNo = next.batchNo; patch.expiryDate = next.expiryDate; }
    if (Object.keys(patch).length) changes.push([m.id, patch]);
  }
  if (changes.length) transaction((tx) => { for (const [id, p] of changes) tx.update('medicineStock', id, p); });
}

// ================================================================ GRN received into another store -> Pharmacy Store
const pharmacyPrIds = (inv: InvDb) => new Set(inv.prs.filter((p) => p.department === 'Pharmacy').map((p) => p.id));
/** True when the GRN's purchase order was raised for a Pharmacy purchase request. */
export function isPharmacyGrn(inv: InvDb, g: Rec) {
  const po = byId(inv.pos, g.poId); const ids = pharmacyPrIds(inv);
  return !!po && (po.prIds || []).some((id: string) => ids.has(id));
}
/** Batches created by this GRN that are still sitting, usable, in the store the GRN was posted to. */
export function grnBatchesToMove(inv: InvDb, g: Rec) {
  if (g.status !== 'GRN Generated' || !g.grnNo) return [];
  const wh = pharmacyStore(inv)?.id; if (!wh || g.warehouseId === wh) return [];
  return inv.batches.filter((b) => b.source === g.grnNo && b.warehouseId === g.warehouseId && b.status === 'Available' && b.qty > 0 && !isExpired(b));
}
/** Pharmacy-side state of a GRN for the Goods Receipts list. */
export function grnPharmacyState(inv: InvDb, ph: PhDb, g: Rec): 'In Pharmacy' | 'Moved to Pharmacy' | 'To Move' | 'Not Moved' | '' {
  if (g.status !== 'GRN Generated') return '';
  if (g.warehouseId === pharmacyStore(inv)?.id) return 'In Pharmacy';
  if (ph.grnMoves?.[g.id]) return 'Moved to Pharmacy';
  return grnBatchesToMove(inv, g).length ? 'To Move' : 'Not Moved';
}
/**
 * Moves the accepted goods of a GRN from the store it was posted to (e.g. Central Warehouse) into the Pharmacy Store,
 * as a Stock Transfer dispatched and received at once (both legs go to the stock ledger).
 */
export function moveGrnToPharmacy(grnId: string, user: Actor) {
  const inv = getInv(); const g = byId(inv.grns, grnId); if (!g) throw new PhError('This goods receipt no longer exists');
  if (getPh().grnMoves?.[grnId]) throw new PhError(`${g.grnNo} was already moved to the Pharmacy Store`);
  const wh = pharmacyStoreId(inv);
  const bs = grnBatchesToMove(inv, g);
  if (!bs.length) throw new PhError(`Nothing from ${g.grnNo || g.receiptNo} is left in ${byId(inv.warehouses, g.warehouseId)?.name || 'that store'} to move`);
  const t = dispatchTransfer({ date: today(), fromWarehouseId: g.warehouseId, toWarehouseId: wh, remarks: `Goods of ${g.grnNo} (PO ${byId(inv.pos, g.poId)?.no || '-'}) bought for the Pharmacy`, lines: bs.map((b) => ({ itemId: b.itemId, batchId: b.id, qty: b.qty })) }, user) as Rec;
  receiveTransfer(t.id, user, actorName(user));
  const qty = bs.reduce((a, b) => a + b.qty, 0);
  phCommit((d) => {
    d.grnMoves = d.grnMoves || {};
    d.grnMoves[grnId] = { transferNo: t.no, at: nowIso(), by: actorName(user), itemIds: Array.from(new Set(bs.map((b) => b.itemId))), qty };
    audit(d, user, 'Purchase', 'GRN stock moved to Pharmacy Store', g.grnNo, `${qty} unit(s) by transfer ${t.no}`);
  });
  ensureLinks(user); syncMirror();
  return { transferNo: t.no, qty };
}
/** Goods bought on a Pharmacy purchase request belong in the Pharmacy Store: move any such GRN that landed elsewhere. */
export function autoMovePharmacyGrns(user: Actor): string[] {
  const inv = getInv(); const ph = getPh(); const done: string[] = [];
  if (!pharmacyStore(inv)) return done;
  for (const g of inv.grns) {
    if (ph.grnMoves?.[g.id] || !isPharmacyGrn(inv, g) || !grnBatchesToMove(inv, g).length) continue;
    try { const r = moveGrnToPharmacy(g.id, user); done.push(`${g.grnNo}: ${r.qty} moved by ${r.transferNo}`); } catch { /* shown on the GRN row; can be moved by hand */ }
  }
  return done;
}

// ================================================================ Medicine Master
export type MedForm = Record<string, string>;
export const emptyMed = (): MedForm => ({
  name: '', generic: '', strength: '', form: 'Tablet', category: '', manufacturer: '', schedule: 'Schedule H', unitPrice: '', mrp: '', hsnCode: '30049099', gstRate: '12',
  packSize: '10', minStock: '', reorderLevel: '', maxStock: '', rack: '', storage: STORAGE[0], status: 'Active', openingBatch: '', openingExpiry: '', openingQty: '', openingRate: '',
});
export function medToForm(db: Db, inv: InvDb, ph: PhDb, medId: string): MedForm {
  const m = medOf(db, medId); const it = byId(inv.items, ph.links[medId]); const mt = metaOf(ph, medId);
  const s = (v: any) => (v === undefined || v === null ? '' : String(v));
  return { ...emptyMed(), name: s(m?.name), generic: s(m?.generic), strength: s(m?.strength), form: s(m?.form) || 'Tablet', category: s(m?.category), manufacturer: s(m?.manufacturer), schedule: s(mt.schedule) || 'Schedule H',
    unitPrice: s(m?.unitPrice), mrp: s(mt.mrp || m?.unitPrice), hsnCode: s(it?.hsnCode) || '30049099', gstRate: s(it?.gstRate ?? 12), packSize: s(it?.packSize || 1), minStock: s(it?.minStock ?? ''), reorderLevel: s(m?.reorderLevel ?? it?.reorderLevel ?? ''),
    maxStock: s(it?.maxStock ?? ''), rack: s(mt.rack), storage: s(mt.storage) || STORAGE[0], status: s(m?.status) || 'Active' };
}

export function validateMed(db: Db, inv: InvDb, ph: PhDb, f: MedForm, id?: string): Record<string, string> {
  const e: Record<string, string> = {}; const t = (k: string) => String(f[k] ?? '').trim();
  const req: [string, string][] = [['name', 'Medicine Name'], ['generic', 'Generic Name'], ['strength', 'Strength'], ['form', 'Dosage Form'], ['category', 'Therapeutic Category'], ['manufacturer', 'Manufacturer'], ['schedule', 'Drug Schedule'], ['unitPrice', 'Selling Price'], ['mrp', 'MRP'], ['hsnCode', 'HSN Code'], ['gstRate', 'GST %'], ['packSize', 'Pack Size'], ['minStock', 'Minimum Stock'], ['reorderLevel', 'Reorder Level'], ['maxStock', 'Maximum Stock']];
  for (const [k, l] of req) if (!t(k)) e[k] = `${l} is required`;
  const name = t('name');
  if (name && name.length < 3) e.name = 'Medicine Name must have at least 3 characters';
  if (name && db.medicineStock.some((m) => m.id !== id && norm(m.name) === norm(name))) e.name = 'A medicine with this name already exists';
  const myItem = id ? ph.links[id] : '';
  if (name && !e.name && inv.items.some((i) => i.id !== myItem && i.itemType !== 'Medicine' && norm(i.name) === norm(name))) e.name = 'An inventory item (not a medicine) already uses this name';
  if (t('unitPrice') && !(Number(f.unitPrice) > 0)) e.unitPrice = 'Selling Price must be more than 0';
  if (t('mrp') && !(Number(f.mrp) > 0)) e.mrp = 'MRP must be more than 0';
  if (!e.unitPrice && !e.mrp && t('mrp') && Number(f.unitPrice) > Number(f.mrp)) e.unitPrice = 'Selling Price cannot be more than the MRP';
  if (t('hsnCode') && !/^\d{4}(\d{2})?(\d{2})?$/.test(t('hsnCode'))) e.hsnCode = 'HSN Code must be 4, 6 or 8 digits';
  if (t('gstRate') && !GST_RATES.includes(Number(f.gstRate))) e.gstRate = 'Choose a GST slab';
  if (t('packSize') && !(whole(f.packSize) && Number(f.packSize) > 0)) e.packSize = 'Pack Size must be a whole number above 0';
  for (const k of ['minStock', 'reorderLevel', 'maxStock']) if (t(k) && !(whole(f[k]) && Number(f[k]) >= 0)) e[k] = 'Must be a whole number, 0 or more';
  const mn = Number(f.minStock), ro = Number(f.reorderLevel), mx = Number(f.maxStock);
  if (!e.minStock && !e.maxStock && t('maxStock') && mx <= mn) e.maxStock = 'Maximum Stock must be more than Minimum Stock';
  if (!e.reorderLevel && t('reorderLevel') && (ro < mn || ro >= mx)) e.reorderLevel = 'Reorder Level must be between Minimum and Maximum Stock';
  if (!id && t('openingQty')) {
    if (!(whole(f.openingQty) && Number(f.openingQty) > 0)) e.openingQty = 'Opening quantity must be a whole number above 0';
    if (!t('openingBatch')) e.openingBatch = 'Batch No. is required for opening stock';
    if (!t('openingExpiry')) e.openingExpiry = 'Expiry Date is required for opening stock';
    else if (f.openingExpiry <= today()) e.openingExpiry = 'This batch is already expired';
    if (!(Number(f.openingRate) > 0)) e.openingRate = 'Purchase Rate is required';
    else if (t('mrp') && Number(f.openingRate) > Number(f.mrp)) e.openingRate = 'Purchase Rate cannot be more than the MRP';
  }
  return e;
}

/** Saves a medicine: the Medicine Master row (doctors prescribe from it), its inventory item (stock control) and pharmacy details. */
export function saveMedicine(f: MedForm, user: PhUser, id?: string): Row {
  const db0 = getDb(); const inv0 = getInv(); const ph0 = getPh();
  const wh = pharmacyStoreId(inv0);
  fail(validateMed(db0, inv0, ph0, f, id));
  const t = (k: string) => String(f[k] ?? '').trim();
  const data = { name: t('name'), generic: t('generic'), strength: t('strength'), form: t('form'), category: t('category'), manufacturer: t('manufacturer'), unitPrice: Number(f.unitPrice), reorderLevel: Number(f.reorderLevel), status: t('status') || 'Active' };
  let row: Row;
  if (id) row = dbUpdate('medicineStock', id, data) as Row;
  else row = dbCreate('medicineStock', { ...data, stock: 0, batchNo: '', expiryDate: '' }) as Row;
  let itemId = '';
  try {
    itemId = commit((d) => {
      const at = nowIso();
      const fields = { name: data.name, genericName: data.generic, categoryId: categoryIdFor(d, data.form), itemType: 'Medicine', manufacturerId: manufacturerIdFor(d, data.manufacturer), unitId: unitIdFor(d, data.form), packSize: Number(f.packSize), hsnCode: t('hsnCode'), gstRate: Number(f.gstRate), minStock: Number(f.minStock), reorderLevel: Number(f.reorderLevel), maxStock: Number(f.maxStock), status: data.status === 'Inactive' ? 'Inactive' : 'Active' };
      let it = id && ph0.links[id] ? byId(d.items, ph0.links[id]) : undefined;
      if (!it) it = d.items.find((i) => i.itemType === 'Medicine' && norm(i.name) === norm(data.name));
      if (it) {
        const changes = Object.entries(fields).filter(([k, v]) => String(it![k] ?? '') !== String(v)).map(([k, v]) => ({ field: k, label: k, from: String(it![k] ?? '-'), to: String(v) }));
        Object.assign(it, fields, { updatedAt: at, updatedBy: actorName(user) });
        if (changes.length) d.history.push({ id: `his_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, entity: 'item', recordId: it.id, action: 'Updated', changes, note: 'From the Pharmacy Medicine Master', by: actorName(user), role: user.role, at });
      } else {
        it = { id: `itm_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`, code: nextCode(d.items, 'code', 'ITM-'), ...fields, brandId: '', barcode: '', createdAt: at, updatedAt: at, createdBy: actorName(user) };
        d.items.push(it);
        d.history.push({ id: `his_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, entity: 'item', recordId: it.id, action: 'Created', changes: [], note: 'From the Pharmacy Medicine Master', by: actorName(user), role: user.role, at });
      }
      if (!id && t('openingQty')) {
        stockIn(d, { itemId: it.id, warehouseId: wh, batchNo: t('openingBatch').toUpperCase(), expiryDate: f.openingExpiry, qty: Number(f.openingQty), rate: Number(f.openingRate), mrp: Number(f.mrp), location: t('rack'), source: 'Opening stock' },
          { txnType: 'Opening Stock', refType: 'Medicine Master', refNo: data.name, user, party: 'Opening balance', department: 'Pharmacy' });
      }
      return it.id;
    });
  } catch (e) {
    if (!id) { try { dbRemove('medicineStock', row.id); } catch { /* keep the row; the next page load links it */ } }
    throw e;
  }
  phCommit((d) => {
    d.links[row.id] = itemId;
    d.meta[row.id] = { ...(d.meta[row.id] || {}), schedule: t('schedule'), mrp: Number(f.mrp), rack: t('rack'), storage: t('storage') };
    audit(d, user, 'Medicine Master', id ? 'Medicine updated' : 'Medicine added', data.name, `${t('schedule')} · Rs. ${data.unitPrice}${!id && t('openingQty') ? ` · opening ${f.openingQty} (batch ${t('openingBatch').toUpperCase()})` : ''}`);
  });
  syncMirror();
  return row;
}

export function setMedicineStatus(id: string, status: 'Active' | 'Inactive', user: PhUser, reason: string) {
  const db = getDb(); const m = medOf(db, id); if (!m) throw new PhError('This medicine no longer exists');
  if ((m.status || 'Active') === status) throw new PhError(`The medicine is already ${status}`);
  if (status === 'Inactive' && blank(reason)) throw new PhError('Give the reason for deactivating the medicine');
  const open = db.pharmacyOrders.filter((o) => !o.closed && o.status !== 'Cancelled' && (o.lines || []).some((l: Row) => rxMed(db, l)?.id === id && ['Pending', 'Partial'].includes(l.status)));
  if (status === 'Inactive' && open.length) throw new PhError(`${open.length} open prescription(s) still need this medicine. Dispense or close them first.`);
  dbUpdate('medicineStock', id, { status });
  const itemId = getPh().links[id];
  if (itemId) commit((d) => { const it = byId(d.items, itemId); if (it) { it.status = status; it.updatedAt = nowIso(); } });
  phCommit((d) => audit(d, user, 'Medicine Master', status === 'Active' ? 'Medicine activated' : 'Medicine deactivated', m.name, reason));
}

// ================================================================ availability
export type LineAvail = {
  med?: Row; item?: Rec; meta: Record<string, any>; remaining: number; onHand: number; usableQty: number; central: number;
  eligible: Rec[]; shortExpiry: Rec[]; expired: Rec[]; quarantine: number; minExpiry: string;
  state: 'Dispensed' | 'Unavailable' | 'Not in Master' | 'Available' | 'Partial Stock' | 'Out of Stock';
};
/** Stock check of one prescription line: which batches may be dispensed (not expired, and not expiring before the course ends). */
export function lineAvailability(db: Db, inv: InvDb, ph: PhDb, line: Row): LineAvail {
  const remaining = Math.max(0, Number(line.prescribedQty || 0) - Number(line.dispensedQty || 0));
  const med = rxMed(db, line); const item = med ? byId(inv.items, ph.links[med.id]) : undefined; const meta = med ? metaOf(ph, med.id) : {};
  const wh = pharmacyStore(inv)?.id || '';
  const minExpiry = addDays(today(), Math.max(0, Number(line.duration) || 0));
  const bs = item ? inv.batches.filter((b) => b.itemId === item.id && b.warehouseId === wh && b.status === 'Available' && b.qty > 0).sort((a, b) => String(a.expiryDate || '9999').localeCompare(String(b.expiryDate || '9999'))) : [];
  const expired = bs.filter((b) => isExpired(b));
  const shortExpiry = bs.filter((b) => !isExpired(b) && b.expiryDate && b.expiryDate <= minExpiry);
  const eligible = bs.filter((b) => !isExpired(b) && (!b.expiryDate || b.expiryDate > minExpiry));
  const usableQty = eligible.reduce((a, b) => a + b.qty, 0);
  const oh = item ? onHand(inv, item.id, wh) : 0;
  const central = item ? onHand(inv, item.id) - oh : 0;
  const quarantine = item ? heldQty(inv, item.id, wh, 'Quarantine') : 0;
  const state: LineAvail['state'] = line.status === 'Dispensed' || remaining === 0 ? 'Dispensed' : line.status === 'Unavailable' ? 'Unavailable' : !med || !item ? 'Not in Master'
    : usableQty >= remaining ? 'Available' : usableQty > 0 ? 'Partial Stock' : 'Out of Stock';
  return { med, item, meta, remaining, onHand: oh, usableQty, central, eligible, shortExpiry, expired, quarantine, minExpiry, state };
}
export function orderAvailability(db: Db, inv: InvDb, ph: PhDb, o: Row): string {
  if (o.status === 'Cancelled') return 'Cancelled';
  if (o.closed || o.status === 'Dispensed') return 'Completed';
  const st = (o.lines || []).map((l: Row) => lineAvailability(db, inv, ph, l).state).filter((s: string) => !['Dispensed', 'Unavailable'].includes(s));
  if (!st.length) return 'Completed';
  if (st.every((s: string) => s === 'Available')) return 'All Available';
  if (st.some((s: string) => s === 'Available' || s === 'Partial Stock')) return 'Partly Available';
  return 'Not Available';
}

// ================================================================ dispensing
export type DispLine = { index: number; qty: number; batchId?: string };
export type CdCheck = { idProof: string; idNumber: string; witness: string };
const admissionOf = (db: Db, patientId: string) => db.admissions.find((a) => a.patientId === patientId && a.status === 'Admitted');
export const doctorName = (db: Db, id: string) => db.staff.find((s) => s.id === id)?.name || '-';

/**
 * Dispenses the entered quantities: checks batch and expiry, takes the stock out of the chosen batches (or FEFO),
 * records the dispensing on the prescription (existing pharmacy order, encounter and patient record), and raises the pharmacy bill.
 * Nothing is saved if any check fails.
 */
export function dispenseOrder(orderId: string, lines: DispLine[], user: PhUser, cd: Record<number, CdCheck>, counselling: string) {
  const db = getDb(); const inv = getInv(); const ph = getPh();
  const wh = pharmacyStoreId(inv);
  const o = db.pharmacyOrders.find((x) => x.id === orderId); if (!o) throw new PhError('This prescription is no longer in the queue');
  if (o.status === 'Cancelled') throw new PhError('This prescription was cancelled by the doctor, so nothing can be dispensed');
  if (o.closed) throw new PhError('This prescription is already completed');
  const rx = db.prescriptions.find((r) => r.id === o.prescriptionId);
  if (!rx || rx.status === 'Cancelled') throw new PhError('The prescription was cancelled or no longer exists');
  const todo = lines.filter((l) => Number(l.qty) > 0);
  if (!todo.length) throw new PhError('Enter a quantity to dispense for at least one medicine');

  type Plan = { l: DispLine; line: Row; av: LineAvail; allocs: { batchId: string; qty: number }[] };
  const plans: Plan[] = todo.map((l) => {
    const line = o.lines[l.index]; if (!line) throw new PhError('That medicine is not on this prescription');
    const name = line.medicine;
    if (!whole(l.qty) || l.qty < 1) throw new PhError(`${name}: quantity must be a whole number above 0`);
    const av = lineAvailability(db, inv, ph, line);
    if (line.status === 'Unavailable') throw new PhError(`${name} was marked unavailable`);
    if (l.qty > av.remaining) throw new PhError(`${name}: only ${av.remaining} still to dispense`);
    if (!av.med || !av.item) throw new PhError(`${name} is not in the Medicine Master, so it has no stock. Add it in Medicine Master or mark it unavailable.`);
    if (av.med.status === 'Inactive') throw new PhError(`${name} is inactive in the Medicine Master`);
    if (isControlled(av.meta)) {
      if (!phCan(user.role, 'cd.dispense')) throw new PhError(`${name} is a controlled drug (${av.meta.schedule}); only a Pharmacist or the Chief Pharmacist may dispense it`);
      const c = cd[l.index] || ({} as CdCheck);
      if (!c.idProof || blank(c.idNumber)) throw new PhError(`${name} (${av.meta.schedule}): record the patient / attendant ID proof and its number`);
      if (needsWitness(av.meta) && blank(c.witness)) throw new PhError(`${name} (${av.meta.schedule}): a witness is required`);
    }
    let allocs: { batchId: string; qty: number }[] = [];
    if (l.batchId) {
      const b = byId(inv.batches, l.batchId);
      if (!b || b.itemId !== av.item.id || b.warehouseId !== wh) throw new PhError(`${name}: the chosen batch is not in the Pharmacy Store`);
      if (isExpired(b)) throw new PhError(`${name}: batch ${b.batchNo} expired on ${b.expiryDate} and cannot be dispensed`);
      if (b.status !== 'Available') throw new PhError(`${name}: batch ${b.batchNo} is ${b.status}`);
      if (b.expiryDate && b.expiryDate <= av.minExpiry) throw new PhError(`${name}: batch ${b.batchNo} expires on ${b.expiryDate}, before the ${line.duration}-day course ends. Choose a later batch.`);
      if (l.qty > b.qty) throw new PhError(`${name}: only ${b.qty} in batch ${b.batchNo}. Choose "Auto (FEFO)" to use more than one batch.`);
      allocs = [{ batchId: b.id, qty: l.qty }];
    } else {
      if (l.qty > av.usableQty) throw new PhError(`${name}: only ${av.usableQty} usable in stock${av.shortExpiry.length || av.expired.length ? ' (expired and short-expiry batches are excluded)' : ''}. Raise a purchase request for the rest.`);
      let left = l.qty;
      for (const b of av.eligible) { if (!left) break; const q = Math.min(left, b.qty); allocs.push({ batchId: b.id, qty: q }); left -= q; }
    }
    return { l, line, av, allocs };
  });
  // Two lines of the same medicine must not need more than the stock.
  const need = new Map<string, number>();
  for (const p of plans) need.set(p.av.item!.id, (need.get(p.av.item!.id) || 0) + p.l.qty);
  for (const [itemId, q] of Array.from(need.entries())) { const free = onHand(inv, itemId, wh); if (q > free) throw new PhError(`${itemOf(inv, itemId)?.name}: ${q} needed, only ${free} in stock`); }

  syncMirror(); // the existing dispensing rule checks the medicine list stock
  const patient = patientLabel(db, o.patientId);
  const ctx = { txnType: 'Pharmacy Dispense', refType: 'Prescription', refNo: o.rxNo, user, party: patient, department: 'Pharmacy', remarks: `Patient ${patient}` };
  const taken = commit((d) => plans.map((p) => p.allocs.map((a) => { const b = byId(d.batches, a.batchId)!; const mrp = b.mrp; const out = stockOutBatch(d, a.batchId, a.qty, ctx, { status: 'Available' }); return { ...out, mrp, itemId: b.itemId, location: b.location }; })));
  try {
    rxDispense(orderId, plans.map((p) => ({ index: p.l.index, qty: p.l.qty })), actorName(user));
  } catch (e) {
    commit((d) => { for (const a of taken.flat()) stockIn(d, { itemId: a.itemId, warehouseId: wh, batchNo: a.batchNo, expiryDate: a.expiryDate, qty: a.qty, rate: a.rate, mrp: a.mrp, location: a.location, source: o.rxNo }, { txnType: 'Dispense Reversal', refType: 'Prescription', refNo: o.rxNo, user, remarks: 'Dispensing could not be recorded; stock put back' }); });
    throw e;
  }
  const order = getDb().pharmacyOrders.find((x) => x.id === orderId)!;
  const adm = admissionOf(db, o.patientId);
  const result = phCommit((d) => {
    const billLines = plans.map((p, i) => {
      const price = Number(p.line.priceOverride) > 0 ? Number(p.line.priceOverride) : Number(p.av.med!.unitPrice) || 0; const gst = Number(p.av.item!.gstRate) || 0; const amount = round2(p.l.qty * price); const taxable = round2(amount / (1 + gst / 100));
      return { index: p.l.index, medicineId: p.av.med!.id, itemId: p.av.item!.id, medicine: p.line.medicine, schedule: p.av.meta.schedule || '', qty: p.l.qty, unitPrice: price, mrp: Number(p.av.meta.mrp) || price, gstPct: gst, amount, taxable, gst: round2(amount - taxable),
        batches: taken[i].map((a) => ({ batchId: a.batchId, batchNo: a.batchNo, expiryDate: a.expiryDate, qty: a.qty, rate: a.rate })), cd: isControlled(p.av.meta) ? cd[p.l.index] : null };
    });
    const gross = round2(billLines.reduce((a, l) => a + l.amount, 0));
    const no = phNo(d, 'PHB');
    const dispNo = phNo(d, 'DSP');
    const bill: PRec = { id: phUid('phb'), no, date: today(), dispenseNo: dispNo, orderId, rxNo: o.rxNo, orderBillNo: order.billNo, patientId: o.patientId, doctorId: o.doctorId, encounterId: o.encounterId,
      patientType: adm ? 'IPD' : 'OPD', admissionId: adm?.id || '', admissionNo: adm?.admissionNo || '', lines: billLines, gross, discountPct: 0, discount: 0, net: gross, paid: 0, returned: 0, refunded: 0, balance: gross,
      payments: [], status: 'Unpaid', createdAt: nowIso(), createdBy: actorName(user), log: [] };
    logTo(bill, user, 'Bill raised', `Dispensing ${dispNo} · Rs. ${gross}`);
    const disp: PRec = { id: phUid('dsp'), no: dispNo, date: today(), at: nowIso(), orderId, rxNo: o.rxNo, patientId: o.patientId, doctorId: o.doctorId, prescriber: rx.signedBy || doctorName(db, o.doctorId), registrationNo: rx.registrationNo || '',
      lines: billLines, billId: bill.id, billNo: no, orderStatus: order.status, counselling: String(counselling || '').trim(), by: actorName(user), role: user.role };
    bill.dispenseId = disp.id;
    d.bills.push(bill); d.dispenses.push(disp);
    d.awaiting = d.awaiting.filter((w) => !(w.orderId === orderId && order.lines[w.index] && order.lines[w.index].status === 'Dispensed'));
    audit(d, user, 'Dispensing', 'Medicines dispensed', o.rxNo, `${dispNo} · bill ${no} · ${billLines.map((l) => `${l.medicine} × ${l.qty} (${l.batches.map((b) => b.batchNo).join('+')})`).join(', ')}`);
    for (const l of billLines) if (l.cd) audit(d, user, 'Controlled Drugs', 'Controlled drug dispensed', o.rxNo, `${l.medicine} × ${l.qty} · ID ${l.cd.idProof} ${l.cd.idNumber}${l.cd.witness ? ` · witness ${l.cd.witness}` : ''}`);
    return { bill, disp };
  });
  syncMirror();
  return result;
}

export function markLineUnavailable(orderId: string, index: number, note: string, user: PhUser) {
  if (blank(note)) throw new PhError('Write why the medicine cannot be supplied');
  const o = rxMarkUnavailable(orderId, index, note);
  phCommit((d) => { d.awaiting = d.awaiting.filter((w) => !(w.orderId === orderId && w.index === index)); audit(d, user, 'Prescription Queue', 'Marked unavailable', o.rxNo, `${o.lines[index]?.medicine}: ${note}`); });
  return o;
}

// ================================================================ purchase (shortage -> inventory procurement)
export type PurchaseLine = { itemId: string; qty: string | number; estRate: string | number; remarks?: string; orderId?: string; index?: number };
/** Raises a Purchase Request (Inventory procurement, department Pharmacy) and submits it for procurement review. */
export function raisePurchaseRequest(head: { priority: string; requiredDate: string; justification: string }, lines: PurchaseLine[], user: PhUser) {
  const clean = lines.filter((l) => l.itemId);
  const merged = new Map<string, PurchaseLine>();
  for (const l of clean) { const m = merged.get(l.itemId); if (m) m.qty = Number(m.qty) + Number(l.qty); else merged.set(l.itemId, { ...l }); }
  const pr = savePR({ date: today(), department: 'Pharmacy', requestId: '', requiredDate: head.requiredDate, priority: head.priority, justification: head.justification, attachments: [],
    lines: Array.from(merged.values()).map((l) => ({ itemId: l.itemId, qty: String(l.qty), estRate: String(l.estRate), remarks: l.remarks || '' })) }, user, true);
  phCommit((d) => {
    for (const l of clean) if (l.orderId !== undefined && l.index !== undefined) d.awaiting.push({ id: phUid('aw'), orderId: l.orderId, index: l.index, itemId: l.itemId, prId: pr.id, prNo: pr.no, at: nowIso(), by: actorName(user) });
    audit(d, user, 'Purchase Management', 'Purchase request raised', pr.no, `${pr.lines.length} medicine(s) · Rs. ${pr.estimate} · ${head.priority}`);
  });
  return pr;
}

/** Quantity of an item already on order for the pharmacy: open PRs not yet on a PO, plus pending quantity of open POs. */
export function onOrderQty(inv: InvDb, itemId: string, wh: string) {
  let q = 0;
  for (const p of inv.prs) if (p.department === 'Pharmacy' && ['Draft', 'Sent Back', 'Pending Approval', 'Approved', 'RFQ Created'].includes(p.status)) for (const l of p.lines) if (l.itemId === itemId) q += Number(l.qty);
  for (const po of inv.pos) {
    if (!['Draft', 'Approved', 'Sent to Vendor', 'Partially Received'].includes(po.status)) continue;
    const mine = po.warehouseId === wh || (po.prIds || []).some((id: string) => byId(inv.prs, id)?.department === 'Pharmacy');
    if (mine) po.lines.forEach((l: Rec, i: number) => { if (l.itemId === itemId) q += poPending(inv, po, i); });
  }
  return q;
}
/** Quantity still to dispense on open prescriptions, per medicine. */
export function pendingRxQty(db: Db, medId: string) {
  let q = 0;
  for (const o of db.pharmacyOrders) { if (o.closed || o.status === 'Cancelled') continue; for (const l of o.lines || []) if (['Pending', 'Partial'].includes(l.status) && rxMed(db, l)?.id === medId) q += Math.max(0, l.prescribedQty - l.dispensedQty); }
  return q;
}
export type StockRow = { med: Row; item: Rec; meta: Record<string, any>; avail: number; quarantine: number; expired: number; central: number; pendingRx: number; onOrder: number; value: number; state: string; suggest: number };
export function stockRows(db: Db, inv: InvDb, ph: PhDb): StockRow[] {
  const wh = pharmacyStore(inv)?.id || '';
  return db.medicineStock.map((m) => {
    const item = byId(inv.items, ph.links[m.id]); if (!item) return null;
    const avail = onHand(inv, item.id, wh); const quarantine = heldQty(inv, item.id, wh, 'Quarantine');
    const expired = inv.batches.filter((b) => b.itemId === item.id && b.warehouseId === wh && b.status === 'Available' && b.qty > 0 && isExpired(b)).reduce((a, b) => a + b.qty, 0);
    const central = onHand(inv, item.id) - avail; const pendingRx = pendingRxQty(db, m.id); const onOrder = onOrderQty(inv, item.id, wh);
    const value = inv.batches.filter((b) => b.itemId === item.id && b.warehouseId === wh && b.qty > 0).reduce((a, b) => a + b.qty * b.rate, 0);
    const free = avail - pendingRx;
    const state = avail <= 0 ? 'Out of Stock' : free < item.minStock ? 'Below Minimum' : free <= item.reorderLevel ? 'Reorder' : avail > item.maxStock ? 'Over Maximum' : 'OK';
    const projected = free + onOrder;
    const suggest = m.status !== 'Inactive' && projected <= item.reorderLevel ? Math.max(0, item.maxStock - projected) : 0;
    return { med: m, item, meta: metaOf(ph, m.id), avail, quarantine, expired, central, pendingRx, onOrder, value: round2(value), state, suggest };
  }).filter(Boolean) as StockRow[];
}

/** The procurement chain of one pharmacy purchase request, stage by stage, with where to do the next step. */
export function prChain(inv: InvDb, pr: Rec, ph: PhDb = getPh()) {
  const wh = pharmacyStore(inv)?.id || '';
  const rfq = inv.rfqs.find((r) => r.prIds.includes(pr.id) && r.status !== 'Cancelled');
  const quotes = rfq ? inv.quotations.filter((q) => q.rfqId === rfq.id) : [];
  const po = inv.pos.find((o) => (o.prIds || []).includes(pr.id) && o.status !== 'Cancelled');
  const grns = po ? inv.grns.filter((g) => g.poId === po.id && g.status !== 'Cancelled') : [];
  const grnDone = grns.some((g) => g.status === 'GRN Generated');
  const posted = grns.filter((g) => g.status === 'GRN Generated');
  const toPharmacy = !po || po.warehouseId === wh || (posted.length > 0 && posted.every((g) => g.warehouseId === wh || ph.grnMoves?.[g.id]));
  const stages = [
    { k: 'Purchase Request', done: pr.status !== 'Draft', bad: pr.status === 'Cancelled', note: pr.no },
    { k: 'Procurement Review', done: ['Approved', 'RFQ Created', 'PO Created', 'Closed'].includes(pr.status), bad: pr.status === 'Rejected', note: pr.decidedBy ? `${pr.status === 'Rejected' ? 'Rejected' : 'Approved'} by ${pr.decidedBy}` : pr.status },
    { k: 'Vendor Quotations', done: !!po || quotes.length > 0, bad: false, note: rfq ? `${rfq.no} · ${quotes.length} quote(s)` : po && !po.rfqId ? 'Direct PO (rate contract)' : '-' },
    { k: 'PO Approval', done: !!po && po.status !== 'Draft', bad: false, note: po ? `${po.no} · ${po.status}` : '-' },
    { k: 'Goods Receipt & QC', done: grnDone, bad: false, note: grns.length ? grns.map((g) => `${g.receiptNo} ${g.status}`).join(', ') : '-' },
    { k: 'GRN & Stock Update', done: grnDone && toPharmacy, bad: false, note: grnDone ? (toPharmacy ? posted.map((g) => (ph.grnMoves?.[g.id] ? ` → Pharmacy ()` : g.grnNo)).join(', ') : 'Received in another store: move to Pharmacy') : '-' },
  ];
  let next: { label: string; href: string } | null = null;
  if (pr.status === 'Draft' || pr.status === 'Sent Back') next = { label: 'Edit & submit PR', href: '/inventory/procurement/requisition' };
  else if (pr.status === 'Pending Approval') next = { label: 'Procurement review', href: '/inventory/procurement/approval' };
  else if (pr.status === 'Approved') next = { label: 'Create RFQ', href: '/inventory/procurement/rfq' };
  // The link carries the record, so the real page opens with this request's RFQ / PO / receipt already selected.
  else if (rfq && !po) next = rfq.status === 'Quotations Received' ? { label: 'Compare & select vendor', href: `/inventory/procurement/comparison?rfq=${rfq.id}` } : rfq.status === 'Draft' ? { label: 'Send RFQ', href: '/inventory/procurement/rfq' } : { label: 'Enter quotations', href: `/inventory/procurement/quotations?rfq=${rfq.id}&from=pharmacy` };
  else if (po && po.status === 'Draft') next = { label: 'Approve PO', href: '/inventory/procurement/orders' };
  else if (po && po.status === 'Approved') next = { label: 'Send PO to vendor', href: '/inventory/procurement/orders' };
  else if (po && ['Sent to Vendor', 'Partially Received'].includes(po.status) && !grns.some((g) => ['Pending QC', 'Inspected'].includes(g.status))) next = { label: 'Receive goods', href: `/inventory/receiving/receipt?po=${po.id}` };
  else if (grns.some((g) => g.status === 'Pending QC')) next = { label: 'Quality inspection', href: `/inventory/receiving/inspection?grn=${grns.find((g) => g.status === 'Pending QC')!.id}` };
  else if (grns.some((g) => g.status === 'Inspected')) next = { label: 'Generate GRN', href: '/inventory/receiving/grn' };
  else if (grnDone && !toPharmacy) next = { label: 'Move GRN to Pharmacy', href: '/pharmacy/purchase/receipts' };
  return { rfq, quotes, po, grns, stages, next, done: stages.every((s) => s.done) };
}

// ================================================================ batches
export function quarantineBatch(batchId: string, qty: number, reason: string, user: PhUser) {
  if (blank(reason)) throw new PhError('Give the reason for the quarantine');
  commit((d) => {
    const b = byId(d.batches, batchId); if (!b) throw new InvError('This batch no longer exists');
    if (b.status !== 'Available') throw new InvError(`Batch ${b.batchNo} is ${b.status}`);
    if (!whole(qty) || qty < 1 || qty > b.qty) throw new InvError(`Quantity must be 1 to ${b.qty}`);
    const c = { txnType: 'Moved to Quarantine', refType: 'Pharmacy Batch', refNo: `QT-${b.batchNo || b.id.slice(-5)}`, user, department: 'Pharmacy', remarks: reason };
    stockOutBatch(d, b.id, qty, c, { allowExpired: true });
    stockIn(d, { itemId: b.itemId, warehouseId: b.warehouseId, batchNo: b.batchNo, expiryDate: b.expiryDate, mfgDate: b.mfgDate, qty, rate: b.rate, mrp: b.mrp, status: 'Quarantine', location: b.location, source: b.source }, { ...c, txnType: 'Quarantine (in)' });
  });
  phCommit((d) => audit(d, user, 'Batch Management', 'Batch quarantined', batchId, `${qty} · ${reason}`));
  syncMirror();
}
export function setBatchRack(batchId: string, rack: string, user: PhUser) {
  if (blank(rack)) throw new PhError('Enter the rack / bin location');
  const no = commit((d) => { const b = byId(d.batches, batchId); if (!b) throw new InvError('This batch no longer exists'); b.location = rack.trim().toUpperCase(); return b.batchNo; });
  phCommit((d) => audit(d, user, 'Batch Management', 'Rack location changed', no, rack.trim().toUpperCase()));
}

// ================================================================ billing
const billStatus = (b: PRec) => (b.status === 'Posted to IPD Bill' ? b.status : b.balance <= 0.004 ? (b.refundDue > 0.004 ? 'Refund Due' : 'Paid') : b.paid > 0 ? 'Partially Paid' : 'Unpaid');
function recalc(b: PRec) {
  b.net = round2(b.gross - b.discount);
  const due = round2(b.net - (b.returned || 0));
  b.balance = b.status === 'Posted to IPD Bill' ? 0 : round2(Math.max(0, due - b.paid));
  b.refundDue = round2(Math.max(0, b.paid - (b.refunded || 0) - due));
  b.status = billStatus(b);
}
const mustBill = (d: PhDb, id: string) => { const b = d.bills.find((x) => x.id === id); if (!b) throw new PhError('This bill no longer exists'); return b; };

/** The OPD / IPD bill of the hospital that carries this pharmacy bill as a charge line. */
const hospitalBillOf = (b: PRec) => getFin().bills.find((h) => h.status !== 'Cancelled' && (h.lines || []).some((l: PRec) => l.ref === `phb:${b.id}`));
/**
 * The pharmacy bill as it stands together with the hospital bill it is on: settled when that bill is paid, not collectable here before.
 * Worked out each time and never saved, so there is no second payment or receipt, and a cancelled hospital bill opens it again.
 */
export function withHospitalBill(b: PRec): PRec {
  const h = hospitalBillOf(b); const owed = b.status === 'Posted to IPD Bill' ? Number(b.postedAmount) : b.balance;
  if (!h || !(owed > 0.004)) return b;
  return h.status === 'Paid' ? { ...b, hospitalNo: h.no, hospitalPaid: owed, paid: round2(b.paid + owed), balance: 0, status: 'Paid' }
    : { ...b, hospitalNo: h.no, postedAmount: owed, balance: 0, status: `Posted to ${h.type} Bill` };
}
const notOnHospitalBill = (b: PRec) => { const h = hospitalBillOf(b); if (h) throw new PhError(`${b.no} is on hospital bill ${h.no}; it is paid at the billing desk with that bill`); };

export function collectPayment(billId: string, p: { mode: string; amount: string | number; ref: string }, user: PhUser) {
  return phCommit((d) => {
    const b = mustBill(d, billId);
    if (b.status === 'Posted to IPD Bill') throw new PhError('This bill was posted to the in-patient bill; collect it at the IPD billing desk');
    notOnHospitalBill(b);
    if (!PAY_MODES.includes(p.mode)) throw new PhError('Choose the payment mode');
    const amt = round2(Number(p.amount));
    if (!(amt > 0)) throw new PhError('Amount must be more than 0');
    if (amt > b.balance + 0.004) throw new PhError(`Only Rs. ${b.balance.toFixed(2)} is due on this bill`);
    if (p.mode !== 'Cash' && blank(p.ref)) throw new PhError(`Enter the ${p.mode === 'Insurance' ? 'claim / authorisation' : 'transaction'} reference`);
    b.payments.push({ at: nowIso(), mode: p.mode, amount: amt, ref: String(p.ref || '').trim(), by: actorName(user) });
    b.paid = round2(b.paid + amt); recalc(b);
    logTo(b, user, 'Payment received', `${p.mode} Rs. ${amt}${p.ref ? ` · ${p.ref}` : ''}`);
    audit(d, user, 'Pharmacy Billing', 'Payment received', b.no, `${p.mode} Rs. ${amt}`);
    return b;
  });
}
export function applyDiscount(billId: string, pct: string | number, reason: string, user: PhUser) {
  return phCommit((d) => {
    const b = mustBill(d, billId);
    notOnHospitalBill(b);
    if (b.paid > 0 || b.status !== 'Unpaid') throw new PhError('A discount can only be given before any payment');
    const n = Number(pct);
    if (!(n >= 0 && n <= MAX_DISCOUNT)) throw new PhError(`Discount must be 0 to ${MAX_DISCOUNT}%`);
    if (n > 0 && blank(reason)) throw new PhError('Give the reason for the discount');
    b.discountPct = n; b.discount = round2(b.gross * n / 100); recalc(b);
    logTo(b, user, 'Discount applied', `${n}% (Rs. ${b.discount}) · ${reason}`);
    audit(d, user, 'Pharmacy Billing', 'Discount applied', b.no, `${n}% · ${reason}`);
    return b;
  });
}
/** In-patients: the pharmacy bill is added to the patient's IPD bill (settled at discharge) instead of being paid now. */
export function postToIpd(billId: string, user: PhUser) {
  const db = getDb();
  return phCommit((d) => {
    const b = mustBill(d, billId);
    const adm = admissionOf(db, b.patientId);
    if (!adm) throw new PhError('The patient is not admitted now, so the bill cannot go to an in-patient bill');
    if (b.status === 'Posted to IPD Bill') throw new PhError('Already posted to the in-patient bill');
    notOnHospitalBill(b);
    if (b.balance <= 0) throw new PhError('Nothing is due on this bill');
    b.postedAmount = b.balance; b.admissionId = adm.id; b.admissionNo = adm.admissionNo || ''; b.patientType = 'IPD'; b.status = 'Posted to IPD Bill'; recalc(b);
    logTo(b, user, 'Posted to IPD bill', `${adm.admissionNo || adm.id} · Rs. ${b.postedAmount}`);
    audit(d, user, 'Pharmacy Billing', 'Posted to IPD bill', b.no, `Rs. ${b.postedAmount}`);
    return b;
  });
}
export function recordRefund(billId: string, mode: string, ref: string, user: PhUser) {
  return phCommit((d) => {
    const b = mustBill(d, billId);
    if (!(b.refundDue > 0)) throw new PhError('No refund is due on this bill');
    if (!['Cash', 'Card', 'UPI'].includes(mode)) throw new PhError('Choose the refund mode');
    if (mode !== 'Cash' && blank(ref)) throw new PhError('Enter the refund transaction reference');
    const amt = b.refundDue; b.refunded = round2((b.refunded || 0) + amt);
    b.payments.push({ at: nowIso(), mode: `Refund (${mode})`, amount: -amt, ref: String(ref || '').trim(), by: actorName(user) }); recalc(b);
    logTo(b, user, 'Refund paid', `${mode} Rs. ${amt}`);
    audit(d, user, 'Pharmacy Billing', 'Refund paid', b.no, `${mode} Rs. ${amt}`);
    return b;
  });
}

// ================================================================ patient returns
/** Quantity of one batch of a bill line that can still be returned (pending and approved returns count). */
export function returnable(d: PhDb, bill: PRec, lineIdx: number, batchId: string) {
  const sold = bill.lines[lineIdx]?.batches.find((x: Rec) => x.batchId === batchId)?.qty || 0;
  const back = d.returns.filter((r) => r.billId === bill.id && r.status !== 'Rejected').reduce((a, r) => a + r.lines.filter((l: Rec) => l.line === lineIdx && l.batchId === batchId).reduce((s: number, l: Rec) => s + l.qty, 0), 0);
  return Math.max(0, sold - back);
}
export function createReturn(f: { billId: string; reason: string; remarks: string; lines: { line: number; batchId: string; qty: string | number; condition: string }[] }, user: PhUser) {
  return phCommit((d) => {
    const b = mustBill(d, f.billId);
    if (!f.reason) throw new PhError('Reason is required');
    if (f.reason === 'Other' && String(f.remarks || '').trim().length < 5) throw new PhError('Explain the reason in the remarks');
    const lines = f.lines.filter((l) => Number(l.qty) > 0).map((l) => {
      const bl = b.lines[l.line]; const bt = bl?.batches.find((x: Rec) => x.batchId === l.batchId);
      if (!bl || !bt) throw new PhError('A returned medicine is not on this bill');
      if (!whole(l.qty)) throw new PhError(`${bl.medicine}: quantity must be a whole number`);
      const can = returnable(d, b, l.line, l.batchId);
      if (Number(l.qty) > can) throw new PhError(`${bl.medicine} batch ${bt.batchNo}: only ${can} can be returned`);
      if (!RETURN_CONDITIONS.includes(l.condition)) throw new PhError(`${bl.medicine}: choose the condition`);
      if (bl.schedule && CONTROLLED.includes(bl.schedule) && l.condition === 'Resaleable') throw new PhError(`${bl.medicine} is a controlled drug: returned controlled drugs cannot go back to sale stock; mark it Damaged / Opened`);
      const unit = round2(bl.unitPrice * (1 - (b.discountPct || 0) / 100));
      return { line: l.line, medicine: bl.medicine, itemId: bl.itemId, batchId: bt.batchId, batchNo: bt.batchNo, expiryDate: bt.expiryDate, rate: bt.rate, qty: Number(l.qty), condition: l.condition, unitRefund: unit, amount: round2(unit * Number(l.qty)) };
    });
    if (!lines.length) throw new PhError('Enter the quantity returned for at least one medicine');
    const r: PRec = { id: phUid('ret'), no: phNo(d, 'PRN'), date: today(), billId: b.id, billNo: b.no, rxNo: b.rxNo, patientId: b.patientId, reason: f.reason, remarks: String(f.remarks || '').trim(), lines, amount: round2(lines.reduce((a, l) => a + l.amount, 0)), status: 'Pending Approval', createdAt: nowIso(), createdBy: actorName(user), log: [] };
    logTo(r, user, 'Return recorded', `Rs. ${r.amount}`); d.returns.push(r);
    audit(d, user, 'Medicine Returns', 'Patient return recorded', r.no, `${b.no} · Rs. ${r.amount}`);
    return r;
  });
}
export function decideReturn(id: string, approve: boolean, user: PhUser, remarks: string) {
  const ph = getPh(); const r = ph.returns.find((x) => x.id === id); if (!r) throw new PhError('This return no longer exists');
  if (r.status !== 'Pending Approval') throw new PhError(`This return is ${r.status}`);
  if (!approve && blank(remarks)) throw new PhError('Give the reason for rejecting');
  if (approve && r.createdBy === actorName(user) && user.role !== 'Chief Pharmacist') throw new PhError('The person who recorded the return cannot approve it');
  const inv = getInv(); const wh = pharmacyStoreId(inv);
  if (approve) {
    commit((d) => {
      for (const l of r.lines) {
        const good = l.condition === 'Resaleable' && !(l.expiryDate && l.expiryDate < today());
        stockIn(d, { itemId: l.itemId, warehouseId: wh, batchNo: l.batchNo, expiryDate: l.expiryDate, qty: l.qty, rate: l.rate, status: good ? 'Available' : 'Quarantine', source: r.no },
          { txnType: good ? 'Patient Return' : 'Patient Return (Quarantine)', refType: 'Medicine Return', refNo: r.no, user, party: patientLabel(getDb(), r.patientId), department: 'Pharmacy', remarks: `${r.reason} · ${l.condition}` });
      }
    });
  }
  phCommit((d) => {
    const x = d.returns.find((y) => y.id === id)!;
    x.status = approve ? 'Approved' : 'Rejected'; x.decidedBy = actorName(user); x.decidedAt = nowIso(); x.decisionRemarks = String(remarks || '').trim();
    logTo(x, user, approve ? 'Approved · stock updated' : 'Rejected', remarks);
    if (approve) { const b = mustBill(d, x.billId); b.returned = round2((b.returned || 0) + x.amount); recalc(b); logTo(b, user, 'Medicines returned', `${x.no} · Rs. ${x.amount}`); }
    audit(d, user, 'Medicine Returns', approve ? 'Return approved' : 'Return rejected', x.no, remarks);
  });
  syncMirror();
}

// ================================================================ controlled drugs
/** Book balance of a controlled drug in the Pharmacy Store (available + quarantine, expired included). */
export const cdBook = (inv: InvDb, itemId: string, wh: string) => inv.batches.filter((b) => b.itemId === itemId && b.warehouseId === wh && b.qty > 0).reduce((a, b) => a + b.qty, 0);
export function verifyControlled(f: { medId: string; physical: string | number; witness: string; remarks: string }, user: PhUser) {
  const ph = getPh(); const inv = getInv(); const wh = pharmacyStoreId(inv); const db = getDb();
  const med = medOf(db, f.medId); if (!med) throw new PhError('Choose the medicine');
  if (!isControlled(metaOf(ph, f.medId))) throw new PhError(`${med.name} is not a controlled drug`);
  const itemId = ph.links[f.medId]; if (!itemId) throw new PhError('This medicine has no stock record');
  if (!whole(f.physical) || Number(f.physical) < 0) throw new PhError('Physical count must be a whole number, 0 or more');
  if (blank(f.witness)) throw new PhError('A witness must countersign the count');
  if (norm(f.witness) === norm(user.name) || norm(f.witness) === norm(actorName(user))) throw new PhError('The witness must be another person');
  const book = cdBook(inv, itemId, wh); const physical = Number(f.physical); const variance = physical - book;
  if (variance !== 0 && String(f.remarks || '').trim().length < 5) throw new PhError('There is a difference: explain it in the remarks');
  let adjNo = '';
  if (variance !== 0) {
    const bs = inv.batches.filter((b) => b.itemId === itemId && b.warehouseId === wh && b.qty > 0).sort((a, b) => String(a.expiryDate).localeCompare(String(b.expiryDate)));
    const latest = [...inv.batches.filter((b) => b.itemId === itemId && b.warehouseId === wh)].sort((a, b) => String(b.receivedAt).localeCompare(String(a.receivedAt)))[0];
    if (variance > 0 && !latest) throw new PhError('There is no batch to add the excess to');
    const lines: any[] = []; let left = -variance;
    if (variance < 0) for (const b of bs) { if (!left) break; const q = Math.min(left, b.qty); lines.push({ mode: 'Decrease', batchId: b.id, itemId, batchNo: '', expiryDate: '', qty: String(q), rate: '' }); left -= q; }
    else lines.push({ mode: 'Increase', batchId: latest!.id, itemId, batchNo: '', expiryDate: '', qty: String(variance), rate: '' });
    const a = saveAdjustment({ date: today(), warehouseId: wh, reason: 'Physical Verification', remarks: `Controlled drug count ${med.name}: book ${book}, physical ${physical}. ${String(f.remarks).trim()}`, lines }, user, 'Controlled drug verification');
    adjNo = a.no;
  }
  return phCommit((d) => {
    const c: PRec = { id: phUid('cdv'), date: today(), at: nowIso(), medId: f.medId, itemId, medicine: med.name, schedule: metaOf(ph, f.medId).schedule, book, physical, variance, witness: f.witness.trim(), remarks: String(f.remarks || '').trim(), adjustmentNo: adjNo, by: actorName(user), role: user.role };
    d.cdChecks.push(c);
    audit(d, user, 'Controlled Drugs', variance ? 'Count with difference' : 'Count matched', med.name, `Book ${book}, physical ${physical}${adjNo ? ` · adjustment ${adjNo} raised` : ''} · witness ${c.witness}`);
    return c;
  });
}

// ================================================================ small helpers for pages
export const patientName = (db: Db, id: string) => patientLabel(db, id) || '-';
export { DbError };

// ================================================================ Prescription entered in the pharmacy (manual)
/**
 * A prescription the doctor gave on paper or verbally, entered by the pharmacy. It is stored exactly like a doctor's
 * prescription (a prescription record plus its pharmacy order, in the same JSON database), so it shows in the Prescription
 * Queue, is dispensed, billed and logged by the same steps, and appears on the patient's record. It is marked "entered in
 * the pharmacy" with who entered it.
 */
export { FREQUENCIES as RX_FREQUENCIES, ROUTES as RX_ROUTES, FOOD as RX_FOOD };
export type ManualRxLine = { medId: string; dosage: string; frequency: string; duration: string; route: string; food: string; quantity: string; notes: string; customName?: string };
export type ManualRxForm = { patientId: string; doctorId: string; diagnosis: string; rxDate: string; notes: string; lines: ManualRxLine[] };
export const emptyManualLine = (): ManualRxLine => ({ medId: '', dosage: '', frequency: '', duration: '', route: 'Oral', food: '', quantity: '', notes: '' });
export const emptyManualRx = (): ManualRxForm => ({ patientId: '', doctorId: '', diagnosis: '', rxDate: today(), notes: '', lines: [emptyManualLine()] });

const rxLineUsed = (l: ManualRxLine) => !!(l.medId || l.customName || l.dosage || l.frequency || l.duration || l.quantity);
/** Field errors keyed by field ('patientId', 'doctorId', 'diagnosis', 'rxDate', 'lines', or 'line0.dosage' ...). Empty when the form is valid. */
export function validateManualRx(db: Db, f: ManualRxForm): Record<string, string> {
  const e: Record<string, string> = {};
  if (!f.patientId) e.patientId = 'Select the patient'; else if (!db.patients.some((x) => x.id === f.patientId)) e.patientId = 'This patient no longer exists';
  if (!f.doctorId) e.doctorId = 'Select the prescribing doctor'; else if (!db.staff.some((s) => s.id === f.doctorId)) e.doctorId = 'This doctor no longer exists';
  if (blank(f.diagnosis)) e.diagnosis = 'Diagnosis is required';
  if (!f.rxDate) e.rxDate = 'Enter the date on the prescription'; else if (f.rxDate > today()) e.rxDate = 'The prescription date cannot be in the future';
  if (!f.lines.some(rxLineUsed)) e.lines = 'Add at least one medicine';
  const seen = new Set<string>();
  f.lines.forEach((l, i) => {
    if (!rxLineUsed(l)) return; // an untouched blank row is ignored
    const m = db.medicineStock.find((x) => x.id === l.medId);
    if (!l.medId && String(l.customName || '').trim()) { /* a medicine typed in by name (not in the Medicine Master) */ }
    else if (!l.medId) e[`line${i}.medId`] = 'Select the medicine';
    else if (!m) e[`line${i}.medId`] = 'This medicine is not in the Medicine Master';
    else if (m.status === 'Inactive') e[`line${i}.medId`] = `${m.name} is inactive in the Medicine Master`;
    else if (seen.has(l.medId)) e[`line${i}.medId`] = `${m.name} is listed twice`;
    seen.add(l.medId);
    if (blank(l.dosage)) e[`line${i}.dosage`] = 'Enter the dosage';
    if (blank(l.frequency)) e[`line${i}.frequency`] = 'Choose how often';
    if (blank(l.duration)) e[`line${i}.duration`] = 'Enter the days'; else if (!whole(l.duration) || Number(l.duration) < 1 || Number(l.duration) > 365) e[`line${i}.duration`] = 'Days: 1 to 365';
    if (blank(l.quantity)) e[`line${i}.quantity`] = 'Enter the quantity'; else if (!whole(l.quantity) || Number(l.quantity) < 1) e[`line${i}.quantity`] = 'Whole number above 0';
  });
  return e;
}

/** Next number for a prescription entered in the pharmacy: MRX-2026-0001 (separate from the doctors' RX numbers). */
const nextManualRxNo = (rows: Row[]) => {
  const y = new Date().getFullYear(); const re = new RegExp(`^MRX-${y}-(\\d+)$`); let max = 0;
  for (const r of rows) { const m = String(r.rxNo || '').match(re); if (m) max = Math.max(max, Number(m[1])); }
  return `MRX-${y}-${String(max + 1).padStart(4, '0')}`;
};

export function createManualPrescription(f: ManualRxForm, user: PhUser) {
  if (!phCan(user.role, 'queue.manage')) throw new PhError('Your role cannot add a prescription');
  const db = getDb();
  fail(validateManualRx(db, f));
  const doc = db.staff.find((s) => s.id === f.doctorId)!;
  const items = f.lines.filter(rxLineUsed).map((l) => { const m = db.medicineStock.find((x) => x.id === l.medId); return { medicine: m ? m.name : String(l.customName || '').trim(), generic: m?.generic || '', strength: m?.strength || '', dosage: l.dosage.trim(), route: l.route || 'Oral', frequency: l.frequency, duration: String(l.duration), quantity: Number(l.quantity), food: l.food || '', notes: String(l.notes || '').trim(), refills: '0' }; });
  let rx: Row | undefined; let order: Row | undefined;
  phCommit((d) => {
    transaction((tx) => {
      const rxNo = nextManualRxNo(getDb().prescriptions); const at = nowIso();
      rx = tx.create('prescriptions', { patientId: f.patientId, doctorId: doc.id, encounterId: '', appointmentId: '', status: 'Generated', rxNo, diagnosis: f.diagnosis.trim(), items, notes: String(f.notes || '').trim(), writtenOn: f.rxDate,
        approvedAt: at, issuedAt: at, pdfGeneratedAt: at, signedBy: doc.name, registrationNo: doc.registrationNo || '', pdfData: '', manual: true, enteredBy: actorName(user), enteredByRole: user.role, source: 'Entered in the pharmacy' });
      order = tx.create('pharmacyOrders', { prescriptionId: rx.id, rxNo, encounterId: '', patientId: f.patientId, doctorId: doc.id, status: 'Pending', closed: false, sentAt: at, billNo: '', billAmount: 0, dispensedAt: '', manual: true, enteredBy: actorName(user), writtenOn: f.rxDate,
        lines: items.map((m) => ({ medicine: m.medicine, generic: m.generic, strength: m.strength, dosage: m.dosage, frequency: m.frequency, duration: m.duration, route: m.route, food: m.food, notes: m.notes, prescribedQty: Number(m.quantity), dispensedQty: 0, unitPrice: 0, amount: 0, status: 'Pending', note: '' })) });
    });
    audit(d, user, 'Prescription', 'Prescription entered in the pharmacy', String(rx!.rxNo), `${patientLabel(db, f.patientId)} · ${doc.name} · ${items.length} medicine(s)`);
  });
  return { rx: rx!, order: order! };
}
