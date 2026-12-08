/**
 * Item Master: rules and actions. Every save is checked here, so the form and any later screen
 * (purchase, stock) follow the same rules. Every change is written to the history with old and new values.
 */
import { type Actor, type InvDb, type Rec, InvError, actorName, blank, byId, commit, nextCode, norm, nowIso, uid } from './store';

export const ITEM_TYPES = ['Medicine', 'Consumable', 'Surgical', 'Equipment', 'Stationery'] as const;
export const GST_RATES = [0, 5, 12, 18, 28];
export const ITEM_CODE_PREFIX = 'ITM-';

/** The editable fields of an item, in form order, with the label used in messages and in the history. */
export const ITEM_FIELDS: [string, string][] = [
  ['name', 'Item Name'], ['categoryId', 'Item Category'], ['itemType', 'Item Type'], ['genericName', 'Generic Name'],
  ['manufacturerId', 'Manufacturer'], ['brandId', 'Brand'], ['unitId', 'Unit of Measurement'], ['packSize', 'Pack Size'],
  ['hsnCode', 'HSN Code'], ['gstRate', 'GST %'], ['minStock', 'Minimum Stock'], ['maxStock', 'Maximum Stock'],
  ['reorderLevel', 'Reorder Level'], ['barcode', 'Barcode'], ['status', 'Status'],
];
const LABEL = Object.fromEntries(ITEM_FIELDS);
const NUMBER_FIELDS = ['packSize', 'gstRate', 'minStock', 'maxStock', 'reorderLevel'];

export type ItemForm = Record<string, string>;

export const emptyItemForm = (): ItemForm => ({
  name: '', categoryId: '', itemType: '', genericName: '', manufacturerId: '', brandId: '', unitId: '', packSize: '',
  hsnCode: '', gstRate: '12', minStock: '', maxStock: '', reorderLevel: '', barcode: '', status: 'Active',
});
export const itemToForm = (it: Rec): ItemForm =>
  Object.fromEntries(ITEM_FIELDS.map(([k]) => [k, it[k] === undefined || it[k] === null ? '' : String(it[k])]));

export const nextItemCode = (d: InvDb) => nextCode(d.items, 'code', ITEM_CODE_PREFIX);

/** EAN-13 check digit for a 12-digit number. */
const ean13 = (twelve: string) => {
  const s = twelve.split('').reduce((a, ch, i) => a + Number(ch) * (i % 2 ? 3 : 1), 0);
  return twelve + ((10 - (s % 10)) % 10);
};
/** A new in-house EAN-13 barcode (prefix 2 = for internal use) that no other item has. */
export function generateBarcode(d: InvDb): string {
  const used = new Set(d.items.map((i) => String(i.barcode || '')));
  for (let n = d.items.length + 1; ; n++) {
    const code = ean13(`2${String(Date.now()).slice(-5)}${String(n).padStart(6, '0')}`);
    if (!used.has(code)) return code;
  }
}

/** Checks the form and returns every problem as { field: message }. Empty object = valid. */
export function validateItem(d: InvDb, f: ItemForm, id?: string): Record<string, string> {
  const e: Record<string, string> = {};
  const req = (k: string) => { if (blank(f[k])) e[k] = `${LABEL[k]} is required`; };
  ['name', 'categoryId', 'itemType', 'manufacturerId', 'unitId', 'packSize', 'hsnCode', 'gstRate', 'minStock', 'maxStock', 'reorderLevel'].forEach(req);
  if (f.itemType === 'Medicine') req('genericName');

  const name = String(f.name || '').trim();
  if (name && name.length < 3) e.name = 'Item Name must have at least 3 characters';
  if (name && d.items.some((i) => i.id !== id && norm(i.name) === norm(name))) e.name = 'An item with this name already exists';

  if (!blank(f.packSize) && !(Number(f.packSize) > 0 && Number.isInteger(Number(f.packSize)))) e.packSize = 'Pack Size must be a whole number above 0';
  if (!blank(f.hsnCode) && !/^\d{4}(\d{2})?(\d{2})?$/.test(String(f.hsnCode).trim())) e.hsnCode = 'HSN Code must be 4, 6 or 8 digits';
  if (!blank(f.gstRate) && !GST_RATES.includes(Number(f.gstRate))) e.gstRate = 'Choose a GST slab';

  const num = (k: string) => (blank(f[k]) ? NaN : Number(f[k]));
  for (const k of ['minStock', 'maxStock', 'reorderLevel']) {
    if (!blank(f[k]) && !(Number.isInteger(num(k)) && num(k) >= 0)) e[k] = `${LABEL[k]} must be a whole number, 0 or more`;
  }
  const min = num('minStock'), max = num('maxStock'), rol = num('reorderLevel');
  if (!e.maxStock && !e.minStock && !isNaN(min) && !isNaN(max) && max <= min) e.maxStock = 'Maximum Stock must be more than Minimum Stock';
  if (!e.reorderLevel && !isNaN(rol) && !isNaN(min) && rol < min) e.reorderLevel = 'Reorder Level cannot be below Minimum Stock';
  if (!e.reorderLevel && !isNaN(rol) && !isNaN(max) && rol >= max) e.reorderLevel = 'Reorder Level must be below Maximum Stock';

  const bc = String(f.barcode || '').trim();
  if (bc && !/^[0-9A-Za-z-]{6,20}$/.test(bc)) e.barcode = 'Barcode: 6 to 20 letters or digits';
  if (bc && d.items.some((i) => i.id !== id && String(i.barcode || '') === bc)) e.barcode = 'This barcode is already used by another item';

  if (f.brandId) {
    const b = byId(d.brands, f.brandId);
    if (b && f.manufacturerId && b.manufacturerId && b.manufacturerId !== f.manufacturerId) e.brandId = 'This brand belongs to another manufacturer';
  }
  return e;
}

const clean = (f: ItemForm) => {
  const out: Record<string, any> = {};
  for (const [k] of ITEM_FIELDS) {
    const v = String(f[k] ?? '').trim();
    out[k] = NUMBER_FIELDS.includes(k) && v !== '' ? Number(v) : v;
  }
  if (out.itemType !== 'Medicine' && !out.genericName) out.genericName = '';
  return out;
};

/** What changed between the saved item and the new values, with readable names for linked records. */
function diff(d: InvDb, before: Rec, after: Record<string, any>) {
  const show = (k: string, v: any) => {
    if (v === '' || v === undefined || v === null) return '-';
    if (k === 'categoryId') return byId(d.categories, v)?.name || v;
    if (k === 'manufacturerId') return byId(d.manufacturers, v)?.name || v;
    if (k === 'brandId') return byId(d.brands, v)?.name || v;
    if (k === 'unitId') return byId(d.units, v)?.name || v;
    if (k === 'gstRate') return `${v}%`;
    return String(v);
  };
  return ITEM_FIELDS.filter(([k]) => String(before[k] ?? '') !== String(after[k] ?? ''))
    .map(([k, label]) => ({ field: k, label, from: show(k, before[k]), to: show(k, after[k]) }));
}

const log = (d: InvDb, recordId: string, action: string, changes: any[], user: Actor, note = '') =>
  d.history.push({ id: uid('his'), entity: 'item', recordId, action, changes, note, by: actorName(user), role: user?.role || '', at: nowIso() });

/** Save a new item (id empty) or update an existing one. Throws InvError listing the problems. */
export function saveItem(f: ItemForm, user: Actor, id?: string): Rec {
  return commit((d) => {
    const errors = validateItem(d, f, id);
    const keys = Object.keys(errors);
    if (keys.length) throw new InvError(keys.length === 1 ? errors[keys[0]] : `Please correct ${keys.length} fields marked in red`);
    const data = clean(f);
    const at = nowIso();
    if (!id) {
      const item = { id: uid('itm'), code: nextItemCode(d), ...data, createdAt: at, updatedAt: at, createdBy: actorName(user) };
      d.items.push(item);
      log(d, item.id, 'Created', [], user, `Item ${item.code} created`);
      return item;
    }
    const it = byId(d.items, id);
    if (!it) throw new InvError('This item no longer exists');
    const changes = diff(d, it, data);
    if (!changes.length) throw new InvError('Nothing was changed');
    Object.assign(it, data, { updatedAt: at, updatedBy: actorName(user) });
    const statusOnly = changes.length === 1 && changes[0].field === 'status';
    log(d, it.id, statusOnly ? (it.status === 'Active' ? 'Activated' : 'Deactivated') : 'Updated', changes, user);
    return it;
  });
}

/** Switch an item between Active and Inactive. An inactive item cannot be chosen in new requests or orders. */
export function setItemStatus(id: string, status: 'Active' | 'Inactive', user: Actor, reason: string) {
  return commit((d) => {
    const it = byId(d.items, id);
    if (!it) throw new InvError('This item no longer exists');
    if (it.status === status) throw new InvError(`The item is already ${status}`);
    if (status === 'Inactive' && blank(reason)) throw new InvError('Give a reason for making the item inactive');
    const changes = [{ field: 'status', label: 'Status', from: it.status, to: status }];
    Object.assign(it, { status, updatedAt: nowIso(), updatedBy: actorName(user) });
    log(d, it.id, status === 'Active' ? 'Activated' : 'Deactivated', changes, user, String(reason || '').trim());
  });
}

export const itemHistory = (d: InvDb, id: string) =>
  d.history.filter((h) => h.entity === 'item' && h.recordId === id).sort((a, b) => String(b.at).localeCompare(String(a.at)));
