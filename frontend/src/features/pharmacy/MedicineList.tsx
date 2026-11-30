"use client";

import React, { useState } from 'react';
import { PackagePlus, Pill as PillIcon } from 'lucide-react';
import Modal from '@/components/UI/Modal';
import AdminCrud, { type FieldDef } from '@/features/admin/AdminCrud';
import { useAuthStore } from '@/lib/store';
import { create, useDb, DbError, type Db, type Row } from '@/data/db';
import { restockMedicine } from '@/data/consultation';
import { todayStr } from '@/data/slots';
import { fmtDate } from '@/data/actions';
import { useMounted } from '@/features/admin/ui';
import { Field, SearchSelect, btnGhost, btnPrimary, inputCls } from '@/features/reception/parts';

const FORMS = ['Tablet', 'Capsule', 'Syrup', 'Injection', 'Inhaler', 'Sachet', 'Ointment', 'Drops', 'Other'];
const CATEGORIES = ['Analgesic / Antipyretic', 'Antibiotic', 'Cardiovascular', 'Antidiabetic', 'Gastrointestinal', 'Antihistamine / Allergy', 'Respiratory', 'Vitamin / Supplement', 'Neurological', 'Injection / IV', 'Other'];
const addDays = (d: string, n: number) => { const x = new Date(`${d}T00:00:00`); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };

/** Stock position of one medicine. */
export function stockState(m: Row): 'Expired' | 'Out of stock' | 'Low stock' | 'Expiring soon' | 'In stock' {
  const t = todayStr();
  if (m.expiryDate && m.expiryDate < t) return 'Expired';
  if (Number(m.stock) <= 0) return 'Out of stock';
  if (Number(m.stock) <= Number(m.reorderLevel || 0)) return 'Low stock';
  if (m.expiryDate && m.expiryDate <= addDays(t, 30)) return 'Expiring soon';
  return 'In stock';
}
const STATES = ['In stock', 'Low stock', 'Out of stock', 'Expiring soon', 'Expired'];
const stateCls = (s: string) => (s === 'In stock' ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20' : s === 'Low stock' || s === 'Expiring soon' ? 'bg-amber-500/10 text-amber-600 border-amber-500/20' : 'bg-red-500/10 text-red-500 border-red-500/20');

const fields: FieldDef[] = [
  { name: 'h1', label: 'Medicine', type: 'heading' },
  { name: 'name', label: 'Medicine name', required: true, half: true, placeholder: 'e.g. Paracetamol 500 mg', help: 'The name doctors prescribe. The pharmacy matches it when dispensing.' }, { name: 'generic', label: 'Generic name', half: true, placeholder: 'e.g. Paracetamol' },
  { name: 'strength', label: 'Strength', half: true, placeholder: 'e.g. 500 mg' }, { name: 'form', label: 'Form', type: 'select', options: FORMS, half: true },
  { name: 'category', label: 'Category', type: 'select', options: CATEGORIES, half: true }, { name: 'manufacturer', label: 'Manufacturer', half: true },
  { name: 'h2', label: 'Stock and price', type: 'heading' },
  { name: 'stock', label: 'Stock on hand', type: 'number', required: true, half: true, min: 0, lockOnEdit: true, help: 'Opening stock for a new medicine. Afterwards change it with Add Stock so the ledger stays correct.' }, { name: 'unitPrice', label: 'Unit price (Rs.)', type: 'number', required: true, half: true, min: 0 },
  { name: 'reorderLevel', label: 'Reorder level', type: 'number', half: true, min: 0, help: 'A warning shows at or below this quantity.' }, { name: 'status', label: 'Status', type: 'select', options: ['Active', 'Inactive'], required: true, half: true },
  { name: 'batchNo', label: 'Batch no.', half: true }, { name: 'expiryDate', label: 'Expiry date', type: 'date', half: true },
];

function AddStockModal({ onClose, onDone, by }: { onClose: () => void; onDone: (m: string) => void; by: string }) {
  const db = useDb();
  const [id, setId] = useState(''); const [qty, setQty] = useState(''); const [batch, setBatch] = useState(''); const [expiry, setExpiry] = useState(''); const [err, setErr] = useState('');
  const med = db.medicineStock.find((m) => m.id === id);
  const submit = (e: React.FormEvent) => {
    e.preventDefault(); setErr('');
    if (!id) return setErr('Choose the medicine');
    try { restockMedicine(id, Number(qty), by, { batchNo: batch.trim(), expiryDate: expiry }); onDone(`${qty} added to ${med?.name}. New stock: ${Number(med?.stock) + Number(qty)}.`); onClose(); }
    catch (x) { setErr(x instanceof DbError ? x.message : 'Could not add the stock'); }
  };
  return (
    <Modal isOpen onClose={onClose} title="Add stock" size="lg">
      <form onSubmit={submit} noValidate className="space-y-4" data-testid="stock-form">
        <Field label="Medicine" required half={false}><SearchSelect value={id} onChange={setId} placeholder="Search the medicine" testId="stock-medicine" options={db.medicineStock.map((m) => ({ value: m.id, label: `${m.name} (in stock: ${m.stock})` }))} /></Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Quantity received" required><input type="number" min={1} value={qty} onChange={(e) => setQty(e.target.value)} className={inputCls} data-testid="stock-qty" /></Field>
          <Field label="Batch no."><input value={batch} onChange={(e) => setBatch(e.target.value)} className={inputCls} data-testid="stock-batch" /></Field>
          <Field label="New expiry date" help="Leave empty to keep the current one"><input type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} className={inputCls} data-testid="stock-expiry" /></Field>
        </div>
        {err && <p className="text-sm text-red-500 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2" role="alert" data-testid="stock-error">{err}</p>}
        <div className="flex justify-end gap-3"><button type="button" onClick={onClose} className={btnGhost}>Cancel</button><button type="submit" className={btnPrimary} data-testid="stock-save">Add stock</button></div>
      </form>
    </Modal>
  );
}

/** The pharmacy's medicine master: search, add, edit, delete, add stock. Doctors and others see it read-only. */
export default function MedicineList() {
  const mounted = useMounted();
  const user = useAuthStore((s) => s.user);
  const [adding, setAdding] = useState(false); const [toast, setToast] = useState('');
  if (!mounted) return <div className="py-16 text-center text-sm text-gray-400">Loading...</div>;
  const dept = `${user?.department || ''} ${user?.role || ''}`.toLowerCase();
  const canManage = /pharm/.test(dept) || /admin/.test(dept);
  const say = (m: string) => { setToast(m); setTimeout(() => setToast(''), 6000); };

  return (
    <div className="space-y-4">
      {toast && <div className="fixed top-20 right-6 z-[100] max-w-md px-4 py-3 rounded-lg text-sm border shadow-xl bg-emerald-50 border-emerald-300 text-emerald-700" role="status" data-testid="med-toast">{toast}</div>}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-2xl font-semibold text-white flex items-center gap-2"><PillIcon size={24} className="text-blue-500" />Medicine List</h1>
          <p className="text-sm text-gray-400 mt-1">{canManage ? 'Manage the medicines in the pharmacy inventory. Doctors can prescribe only what is listed here.' : 'Medicines in the pharmacy inventory, with stock. Only the pharmacy can change them.'}</p></div>
        {canManage && <button type="button" onClick={() => setAdding(true)} className={btnGhost} data-testid="add-stock"><PackagePlus size={16} /> Add Stock</button>}
      </div>
      <AdminCrud embedded hideAdd={!canManage} collection="medicineStock" title="Medicines" singular="Medicine" icon={PillIcon} addLabel="Add New Medicine"
        description="Search by medicine or generic name. Stock turns amber at the reorder level and red when out of stock or expired."
        canEditRow={() => canManage} canDeleteRow={() => canManage}
        columns={[
          { header: 'Medicine', value: (r) => `${r.name} ${r.generic || ''}`, render: (r) => <span><b className="text-white">{r.name}</b>{r.generic && <span className="block text-xs text-gray-500">{r.generic}{r.strength ? `, ${r.strength}` : ''}</span>}</span> },
          { header: 'Category', key: 'category', render: (r) => <span>{r.category || '-'}</span> }, { header: 'Form', key: 'form' },
          { header: 'Stock', value: (r) => Number(r.stock), render: (r) => <span className={Number(r.stock) <= Number(r.reorderLevel || 0) ? 'text-red-500 font-semibold' : 'text-white font-medium'}>{r.stock}</span> },
          { header: 'Unit price', value: (r) => Number(r.unitPrice), render: (r) => <span>Rs. {r.unitPrice}</span> },
          { header: 'Expiry', value: (r) => r.expiryDate || '', render: (r) => <span>{r.expiryDate ? fmtDate(r.expiryDate) : '-'}{r.batchNo && <span className="block text-xs text-gray-500">Batch {r.batchNo}</span>}</span> },
          { header: 'Status', value: (r) => (r.status === 'Inactive' ? 'Inactive' : stockState(r)), render: (r) => { const s = r.status === 'Inactive' ? 'Inactive' : stockState(r); return <span className={`px-2 py-1 rounded text-xs font-medium border whitespace-nowrap ${s === 'Inactive' ? 'bg-gray-500/10 text-gray-400 border-gray-500/20' : stateCls(s)}`} data-state={s}>{s}</span>; } },
        ]}
        fields={fields}
        stats={[
          { label: 'Total medicines', value: (r) => r.length, color: 'text-blue-400' },
          { label: 'Low or out of stock', value: (r) => r.filter((m) => ['Low stock', 'Out of stock'].includes(stockState(m))).length, color: 'text-amber-400' },
          { label: 'Expiring within 30 days', value: (r) => r.filter((m) => stockState(m) === 'Expiring soon').length, color: 'text-red-400' },
          { label: 'Categories', value: (r) => new Set(r.map((m) => m.category).filter(Boolean)).size, color: 'text-indigo-400' },
        ]}
        filters={[
          { label: 'categories', options: (db: Db) => CATEGORIES.filter((c) => db.medicineStock.some((m) => m.category === c)).map((c) => ({ value: c, label: c })), match: (r, v) => r.category === v },
          { label: 'stock levels', options: STATES, match: (r, v) => r.status !== 'Inactive' && stockState(r) === v },
          { label: 'statuses', options: ['Active', 'Inactive'], match: (r, v) => (r.status || 'Active') === v },
        ]}
        defaults={() => ({ form: 'Tablet', status: 'Active', stock: 0, unitPrice: 0, reorderLevel: 20 })}
        beforeSave={(d) => ({ ...d, stock: Number(d.stock) || 0, unitPrice: Number(d.unitPrice) || 0, reorderLevel: d.reorderLevel === '' || d.reorderLevel === undefined ? 0 : Number(d.reorderLevel) })}
        afterSave={(row, isNew) => { if (isNew && Number(row.stock) > 0) { try { create('stockLedger', { medicineId: row.id, medicineName: row.name, type: 'IN', quantity: Number(row.stock), balance: Number(row.stock), reference: 'Opening stock', by: user?.name || 'Pharmacy', at: new Date().toISOString() }); } catch { /* the medicine itself is saved */ } } }}
        emptyHint="Add the medicines the pharmacy stocks. Doctors choose from this list when prescribing." />
      {adding && <AddStockModal by={user?.name || 'Pharmacy'} onClose={() => setAdding(false)} onDone={say} />}
    </div>
  );
}
