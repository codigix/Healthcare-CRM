/**
 * Masters other than items: categories, units, manufacturers, brands, vendors and warehouses.
 * Each save is validated here and recorded in the history (old -> new values).
 */
import { type Actor, type InvDb, type Rec, InvError, actorName, blank, byId, commit, logTo, must, nextCode, norm, nowIso, uid } from './store';

const hist = (d: InvDb, entity: string, recordId: string, action: string, changes: any[], user: Actor, note = '') =>
  d.history.push({ id: uid('his'), entity, recordId, action, changes, note, by: actorName(user), role: user?.role || '', at: nowIso() });
const diff = (before: Rec, after: Record<string, any>, labels: Record<string, string>) =>
  Object.keys(labels).filter((k) => JSON.stringify(before[k] ?? '') !== JSON.stringify(after[k] ?? ''))
    .map((k) => ({ field: k, label: labels[k], from: typeof before[k] === 'object' ? 'changed' : String(before[k] ?? '-') || '-', to: typeof after[k] === 'object' ? 'changed' : String(after[k] ?? '-') || '-' }));
const fail = (errors: Record<string, string>) => {
  const k = Object.keys(errors);
  if (k.length) throw new InvError(k.length === 1 ? errors[k[0]] : `Please correct the ${k.length} fields marked in red`);
};

// ================================================================ simple masters
export type SimpleKind = 'categories' | 'units' | 'manufacturers' | 'brands';
export const SIMPLE: Record<SimpleKind, { title: string; singular: string; prefix: string; fields: [string, string, boolean][]; usedBy: string }> = {
  categories: { title: 'Item Categories', singular: 'Category', prefix: 'CAT-', fields: [['code', 'Category Code', false], ['name', 'Category Name', true], ['description', 'Description', false]], usedBy: 'categoryId' },
  units: { title: 'Units of Measurement', singular: 'Unit', prefix: '', fields: [['code', 'Short Code', true], ['name', 'Unit Name', true]], usedBy: 'unitId' },
  manufacturers: { title: 'Manufacturers', singular: 'Manufacturer', prefix: 'MFR-', fields: [['code', 'Manufacturer Code', false], ['name', 'Manufacturer Name', true], ['country', 'Country', false]], usedBy: 'manufacturerId' },
  brands: { title: 'Brands', singular: 'Brand', prefix: '', fields: [['name', 'Brand Name', true], ['manufacturerId', 'Manufacturer', true]], usedBy: 'brandId' },
};
export const simpleNextCode = (d: InvDb, kind: SimpleKind) => (SIMPLE[kind].prefix ? nextCode(d[kind], 'code', SIMPLE[kind].prefix, 3) : '');
export const itemsUsing = (d: InvDb, kind: SimpleKind, id: string) => d.items.filter((i) => i[SIMPLE[kind].usedBy] === id).length;

export function validateSimple(d: InvDb, kind: SimpleKind, f: Record<string, string>, id?: string) {
  const e: Record<string, string> = {};
  for (const [k, label, req] of SIMPLE[kind].fields) if (req && blank(f[k]) && !(k === 'code' && SIMPLE[kind].prefix)) e[k] = `${label} is required`;
  const rows = d[kind].filter((r) => r.id !== id);
  if (!e.name && rows.some((r) => norm(r.name) === norm(f.name) && (kind !== 'brands' || r.manufacturerId === f.manufacturerId))) e.name = `This ${SIMPLE[kind].singular.toLowerCase()} already exists`;
  if (kind === 'units' && !e.code && rows.some((r) => norm(r.code) === norm(f.code))) e.code = 'This short code is already used';
  if (kind === 'units' && !e.code && !/^[A-Za-z]{1,6}$/.test(String(f.code).trim())) e.code = 'Short code: 1 to 6 letters';
  return e;
}
export function saveSimple(kind: SimpleKind, f: Record<string, string>, user: Actor, id?: string) {
  return commit((d) => {
    fail(validateSimple(d, kind, f, id));
    const def = SIMPLE[kind]; const data: Record<string, any> = {};
    for (const [k] of def.fields) data[k] = String(f[k] ?? '').trim();
    if (kind === 'units') data.code = data.code.toUpperCase();
    data.status = f.status || 'Active';
    const labels = Object.fromEntries([...def.fields.map(([k, l]) => [k, l]), ['status', 'Status']]);
    if (!id) {
      if (def.prefix) data.code = simpleNextCode(d, kind);
      const r: Rec = { id: uid(kind.slice(0, 3)), ...data, createdAt: nowIso(), createdBy: actorName(user) };
      d[kind].push(r); hist(d, kind, r.id, 'Created', [], user); return r;
    }
    const r = must(byId(d[kind], id), def.singular);
    if (data.status === 'Inactive' && r.status !== 'Inactive' && itemsUsing(d, kind, id) && kind !== 'units') { /* allowed: existing items keep it */ }
    const ch = diff(r, data, labels); if (!ch.length) throw new InvError('Nothing was changed');
    Object.assign(r, data, { updatedAt: nowIso(), updatedBy: actorName(user) }); hist(d, kind, r.id, 'Updated', ch, user); return r;
  });
}

// ================================================================ vendors
export const VENDOR_TYPES = ['Manufacturer', 'Distributor', 'Stockist', 'Importer', 'Service Provider'];
export const PAYMENT_TERMS: [string, number][] = [['Advance', 0], ['Immediate', 0], ['Net 15', 15], ['Net 30', 30], ['Net 45', 45], ['Net 60', 60], ['Net 90', 90]];
export const VENDOR_DOC_TYPES = ['GST Certificate', 'PAN Card', 'Drug Licence', 'Cancelled Cheque', 'MSME Certificate', 'ISO Certificate', 'Agreement / Rate Contract', 'Other'];
export const INDIAN_STATES = ['Andhra Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Odisha', 'Punjab', 'Rajasthan', 'Tamil Nadu', 'Telangana', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal'];
export const VENDOR_FIELDS: [string, string][] = [
  ['name', 'Vendor Name'], ['vendorType', 'Vendor Type'], ['contactPerson', 'Contact Person'], ['mobile', 'Mobile Number'], ['email', 'Email'], ['gstin', 'GSTIN'], ['pan', 'PAN'],
  ['address', 'Address'], ['city', 'City'], ['state', 'State'], ['pincode', 'PIN Code'], ['bankName', 'Bank Name'], ['accountHolder', 'Account Holder'], ['accountNo', 'Account Number'], ['ifsc', 'IFSC'],
  ['paymentTerms', 'Payment Terms'], ['creditDays', 'Credit Period (days)'], ['documents', 'Vendor Documents'],
];
export const emptyVendor = () => ({ name: '', vendorType: '', contactPerson: '', mobile: '', email: '', gstin: '', pan: '', address: '', city: '', state: 'Maharashtra', pincode: '', bankName: '', accountHolder: '', accountNo: '', ifsc: '', paymentTerms: 'Net 30', creditDays: '30', documents: [] as any[] });
export const vendorToForm = (v: Rec) => ({ ...emptyVendor(), ...Object.fromEntries(VENDOR_FIELDS.map(([k]) => [k, k === 'documents' ? (v.documents || []).map((x: any) => ({ ...x })) : String(v[k] ?? '')])) });
export const vendorUsable = (v?: Rec) => !!v && v.approval === 'Approved' && v.status === 'Active';
export const usableVendors = (d: InvDb) => d.vendors.filter(vendorUsable);

export function validateVendor(d: InvDb, f: any, id?: string) {
  const e: Record<string, string> = {}; const t = (k: string) => String(f[k] ?? '').trim();
  for (const k of ['name', 'vendorType', 'contactPerson', 'mobile', 'gstin', 'pan', 'address', 'city', 'state', 'pincode', 'bankName', 'accountHolder', 'accountNo', 'ifsc', 'paymentTerms']) if (!t(k)) e[k] = `${Object.fromEntries(VENDOR_FIELDS)[k]} is required`;
  const others = d.vendors.filter((v) => v.id !== id);
  if (t('name') && others.some((v) => norm(v.name) === norm(t('name')))) e.name = 'A vendor with this name already exists';
  if (t('mobile') && !/^[6-9]\d{9}$/.test(t('mobile'))) e.mobile = 'Enter a 10-digit mobile number starting with 6-9';
  if (t('email') && !/^\S+@\S+\.\S+$/.test(t('email'))) e.email = 'Enter a valid email';
  const gst = t('gstin').toUpperCase(); const pan = t('pan').toUpperCase();
  if (gst && !/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gst)) e.gstin = 'GSTIN must be 15 characters, e.g. 27AABCS1234F1Z5';
  else if (gst && others.some((v) => String(v.gstin).toUpperCase() === gst)) e.gstin = 'This GSTIN is already registered to another vendor';
  if (pan && !/^[A-Z]{5}\d{4}[A-Z]$/.test(pan)) e.pan = 'PAN must look like AABCS1234F';
  else if (gst && pan && !e.gstin && gst.slice(2, 12) !== pan) e.pan = 'PAN does not match the PAN inside the GSTIN (characters 3 to 12)';
  if (t('pincode') && !/^\d{6}$/.test(t('pincode'))) e.pincode = 'PIN code must be 6 digits';
  if (t('accountNo') && !/^\d{9,18}$/.test(t('accountNo'))) e.accountNo = 'Account number: 9 to 18 digits';
  if (t('ifsc') && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(t('ifsc').toUpperCase())) e.ifsc = 'IFSC must look like HDFC0001234';
  if (blank(f.creditDays) || !Number.isInteger(Number(f.creditDays)) || Number(f.creditDays) < 0 || Number(f.creditDays) > 180) e.creditDays = 'Credit period: 0 to 180 days';
  (f.documents || []).forEach((doc: any, i: number) => { if (!doc.type || !String(doc.number || doc.fileName || '').trim()) e[`doc${i}`] = 'Give the document type and its number or file'; });
  return e;
}
const vendorData = (f: any) => {
  const out: Record<string, any> = {};
  for (const [k] of VENDOR_FIELDS) out[k] = k === 'documents' ? (f.documents || []).map((x: any) => ({ type: x.type, number: String(x.number || '').trim(), validTill: x.validTill || '', fileName: x.fileName || '' })) : String(f[k] ?? '').trim();
  out.gstin = out.gstin.toUpperCase(); out.pan = out.pan.toUpperCase(); out.ifsc = out.ifsc.toUpperCase(); out.creditDays = Number(out.creditDays);
  return out;
};
/** New vendors start as "Pending Approval" and cannot be used in RFQs or POs until approved. Bank or GST changes send an approved vendor back for approval. */
export function saveVendor(f: any, user: Actor, id?: string) {
  return commit((d) => {
    fail(validateVendor(d, f, id));
    const data = vendorData(f);
    if (!id) {
      const v: Rec = { id: uid('ven'), code: nextCode(d.vendors, 'code', 'VEN-', 4), ...data, approval: 'Pending Approval', status: 'Active', rating: 0, createdAt: nowIso(), createdBy: actorName(user), log: [] };
      logTo(v, user, 'Created', 'Waiting for approval'); d.vendors.push(v); hist(d, 'vendor', v.id, 'Created', [], user); return v;
    }
    const v = must(byId(d.vendors, id), 'Vendor');
    const ch = diff(v, data, Object.fromEntries(VENDOR_FIELDS)); if (!ch.length) throw new InvError('Nothing was changed');
    const sensitive = ch.some((c) => ['gstin', 'pan', 'bankName', 'accountNo', 'ifsc', 'accountHolder'].includes(c.field));
    Object.assign(v, data, { updatedAt: nowIso(), updatedBy: actorName(user) });
    if (sensitive && v.approval === 'Approved') { v.approval = 'Pending Approval'; logTo(v, user, 'Updated', 'Bank / tax details changed: sent for re-approval'); }
    else logTo(v, user, 'Updated', ch.map((c) => c.label).join(', '));
    hist(d, 'vendor', v.id, 'Updated', ch, user); return v;
  });
}
export function decideVendor(id: string, approve: boolean, user: Actor, remarks: string) {
  return commit((d) => {
    const v = must(byId(d.vendors, id), 'Vendor');
    if (v.approval !== 'Pending Approval') throw new InvError(`This vendor is already ${v.approval}`);
    if (!approve && blank(remarks)) throw new InvError('Give the reason for rejecting the vendor');
    if (approve && !(v.documents || []).length) throw new InvError('Attach at least one vendor document (for example the GST certificate) before approval');
    if (approve && v.createdBy === actorName(user) && user?.role !== 'Inventory Admin') throw new InvError('The person who registered the vendor cannot approve it');
    v.approval = approve ? 'Approved' : 'Rejected'; v.approvedBy = actorName(user); v.approvedAt = nowIso();
    logTo(v, user, approve ? 'Approved' : 'Rejected', remarks); hist(d, 'vendor', v.id, approve ? 'Approved' : 'Rejected', [{ field: 'approval', label: 'Approval', from: 'Pending Approval', to: v.approval }], user, remarks);
  });
}
export function setVendorStatus(id: string, status: 'Active' | 'Inactive', user: Actor, reason: string) {
  return commit((d) => {
    const v = must(byId(d.vendors, id), 'Vendor');
    if (v.status === status) throw new InvError(`The vendor is already ${status}`);
    if (status === 'Inactive' && blank(reason)) throw new InvError('Give the reason for deactivating the vendor');
    if (status === 'Inactive' && d.pos.some((p) => p.vendorId === id && ['Approved', 'Sent to Vendor', 'Partially Received'].includes(p.status))) throw new InvError('This vendor has open purchase orders. Close or cancel them first.');
    v.status = status; logTo(v, user, status === 'Active' ? 'Activated' : 'Deactivated', reason);
    hist(d, 'vendor', v.id, status === 'Active' ? 'Activated' : 'Deactivated', [{ field: 'status', label: 'Status', from: status === 'Active' ? 'Inactive' : 'Active', to: status }], user, reason);
  });
}

// ================================================================ warehouses
export const WAREHOUSE_TYPES = ['Central Warehouse', 'Pharmacy Store', 'Sub Store', 'Department Store'];
export const DEPARTMENTS = ['IPD', 'OPD', 'OT', 'ICU', 'Emergency', 'Laboratory', 'Radiology', 'Pharmacy', 'Housekeeping', 'Administration'];
export const emptyWarehouse = () => ({ code: '', name: '', type: '', department: '', address: '', incharge: '', phone: '', isMain: 'No', status: 'Active', locations: [] as { code: string; description: string }[] });
export const warehouseToForm = (w: Rec) => ({ ...emptyWarehouse(), ...w, locations: (w.locations || []).map((l: any) => ({ ...l })) });
export const activeWarehouses = (d: InvDb) => d.warehouses.filter((w) => w.status === 'Active');
export const mainWarehouse = (d: InvDb) => d.warehouses.find((w) => w.isMain === 'Yes' && w.status === 'Active') || activeWarehouses(d)[0];

export function validateWarehouse(d: InvDb, f: any, id?: string) {
  const e: Record<string, string> = {}; const t = (k: string) => String(f[k] ?? '').trim();
  if (!t('code')) e.code = 'Warehouse Code is required'; else if (!/^[A-Z0-9-]{3,12}$/.test(t('code').toUpperCase())) e.code = 'Code: 3 to 12 letters, digits or -';
  if (!t('name')) e.name = 'Warehouse Name is required';
  if (!t('type')) e.type = 'Warehouse Type is required';
  if (['Sub Store', 'Department Store', 'Pharmacy Store'].includes(t('type')) && !t('department')) e.department = 'A sub / department store must belong to a department';
  if (!t('incharge')) e.incharge = 'Store In-charge is required';
  if (t('phone') && !/^[6-9]\d{9}$/.test(t('phone'))) e.phone = 'Enter a 10-digit mobile number';
  const others = d.warehouses.filter((w) => w.id !== id);
  if (t('code') && others.some((w) => norm(w.code) === norm(t('code')))) e.code = 'This code is already used';
  if (t('name') && others.some((w) => norm(w.name) === norm(t('name')))) e.name = 'A warehouse with this name already exists';
  const codes = (f.locations || []).map((l: any) => norm(l.code));
  (f.locations || []).forEach((l: any, i: number) => { if (!String(l.code || '').trim()) e[`loc${i}`] = 'Rack / shelf code is required'; else if (codes.indexOf(norm(l.code)) !== i) e[`loc${i}`] = 'Duplicate rack / shelf code'; });
  if (f.status === 'Inactive' && id && d.batches.some((b) => b.warehouseId === id && b.qty > 0)) e.status = 'This warehouse still holds stock. Transfer it out before deactivating.';
  return e;
}
export function saveWarehouse(f: any, user: Actor, id?: string) {
  return commit((d) => {
    fail(validateWarehouse(d, f, id));
    const data = { code: String(f.code).trim().toUpperCase(), name: String(f.name).trim(), type: f.type, department: f.department || '', address: String(f.address || '').trim(), incharge: String(f.incharge).trim(), phone: String(f.phone || '').trim(), isMain: f.isMain === 'Yes' ? 'Yes' : 'No', status: f.status || 'Active', locations: (f.locations || []).map((l: any) => ({ code: String(l.code).trim().toUpperCase(), description: String(l.description || '').trim() })) };
    if (data.isMain === 'Yes') d.warehouses.forEach((w) => { if (w.id !== id) w.isMain = 'No'; });
    const labels = { code: 'Code', name: 'Name', type: 'Type', department: 'Department', address: 'Address', incharge: 'In-charge', phone: 'Phone', isMain: 'Main receiving store', status: 'Status', locations: 'Rack / shelf locations' };
    if (!id) { const w = { id: uid('wh'), ...data, createdAt: nowIso(), createdBy: actorName(user) }; d.warehouses.push(w); hist(d, 'warehouse', w.id, 'Created', [], user); return w; }
    const w = must(byId(d.warehouses, id), 'Warehouse'); const ch = diff(w, data, labels); if (!ch.length) throw new InvError('Nothing was changed');
    Object.assign(w, data, { updatedAt: nowIso(), updatedBy: actorName(user) }); hist(d, 'warehouse', w.id, 'Updated', ch, user); return w;
  });
}

export const historyOf = (d: InvDb, entity: string, id: string) => d.history.filter((h) => h.entity === entity && h.recordId === id).sort((a, b) => String(b.at).localeCompare(String(a.at)));
