"use client";

import React, { useEffect, useMemo, useState } from 'react';
import { Eraser, PackagePlus, Pencil, Plus, RotateCcw, Save, Search, Trash2, X, Ban } from 'lucide-react';
import { useAuthStore } from '@/lib/store';
import { create, getDb, remove, update, useDb, DbError, type Row } from '@/data/db';
import { restockMedicine } from '@/data/consultation';
import { todayStr } from '@/data/slots';
import { fmtDate } from '@/data/actions';
import { useMounted } from '@/features/admin/ui';

const FORMS = ['Tablet', 'Capsule', 'Syrup', 'Injection', 'Inhaler', 'Sachet', 'Ointment', 'Drops', 'Other'];
const CATEGORIES = ['Analgesic / Antipyretic', 'Antibiotic', 'Cardiovascular', 'Antidiabetic', 'Gastrointestinal', 'Antihistamine / Allergy', 'Respiratory', 'Vitamin / Supplement', 'Neurological', 'Injection / IV', 'Other'];
const addDays = (d: string, n: number) => { const x = new Date(`${d}T00:00:00`); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
const errText = (e: unknown) => (e instanceof DbError ? e.message : e instanceof Error ? e.message : 'Something went wrong. Please try again.');

/** A usable expiry (YYYY-MM-DD); older saved data can hold a date without a year, which counts as not set. */
export const expiryOf = (m: Row) => (/^\d{4}-\d{2}-\d{2}$/.test(String(m.expiryDate || '')) ? String(m.expiryDate) : '');

/** Stock position of one medicine. */
export function stockState(m: Row): 'Expired' | 'Out of stock' | 'Low stock' | 'Expiring soon' | 'In stock' {
  const t = todayStr(); const exp = expiryOf(m);
  if (exp && exp < t) return 'Expired';
  if (Number(m.stock) <= 0) return 'Out of stock';
  if (Number(m.stock) <= Number(m.reorderLevel || 0)) return 'Low stock';
  if (exp && exp <= addDays(t, 30)) return 'Expiring soon';
  return 'In stock';
}
const STATES = ['In stock', 'Low stock', 'Out of stock', 'Expiring soon', 'Expired'];
const stateColor = (s: string) => (s === 'In stock' ? '#1d7a43' : s === 'Low stock' || s === 'Expiring soon' ? '#b26a00' : s === 'Inactive' ? '#6b7480' : '#b3261e');

/** Medicines still waiting in an open pharmacy order: these cannot be deleted. */
const openOrderUse = (db: ReturnType<typeof getDb>, name: string) => db.pharmacyOrders.filter((o) => !o.closed && o.status !== 'Cancelled' && o.status !== 'Dispensed' && (o.lines || []).some((l: Row) => String(l.medicine).trim().toLowerCase() === name.trim().toLowerCase())).length;

const F = ({ label, req, children }: { label: string; req?: boolean; children: React.ReactNode }) => <label className="evs-f"><span>{label}{req && <b style={{ color: '#c62828' }}> *</b>}</span><div>{children}</div></label>;
const blankMed = { name: '', generic: '', strength: '', form: 'Tablet', category: '', manufacturer: '', stock: '0', unitPrice: '0', reorderLevel: '20', status: 'Active', batchNo: '', expiryDate: '' };

function Dialog({ title, onClose, testid, width = 760, children }: { title: string; onClose: () => void; testid: string; width?: number; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-[95] flex items-start justify-center bg-black/40 p-4 pt-10 overflow-auto" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-label={title} className="ecl ecl-opv" style={{ width, maxWidth: '100%' }} data-testid={testid}>
        <div className="ecl-rps-head"><h2 style={{ fontSize: 14 }}>{title}</h2><button type="button" onClick={onClose} className="ecl-rps-close" aria-label="Close" data-testid={`${testid}-close`}><X size={14} strokeWidth={3} /></button></div>
        <div className="evs" style={{ margin: 0, minHeight: 0, padding: '12px 16px 16px', border: 0 }}>{children}</div>
      </div>
    </div>
  );
}

/** Add or edit one medicine. Stock on hand is set only when the medicine is added; afterwards it changes through Add Stock and dispensing so the ledger stays right. */
function MedicineForm({ edit, by, onClose, onDone }: { edit: Row | null; by: string; onClose: () => void; onDone: (m: string) => void }) {
  const [f, setF] = useState(() => (edit ? { ...blankMed, ...Object.fromEntries(Object.keys(blankMed).map((k) => [k, edit[k] === undefined || edit[k] === null ? '' : String(edit[k])])), expiryDate: expiryOf(edit) } : { ...blankMed }));
  const [err, setErr] = useState('');
  const set = (k: keyof typeof blankMed) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  const save = () => {
    setErr('');
    try {
      if (!f.name.trim()) throw new DbError('Enter the medicine name');
      if (!f.form) throw new DbError('Choose the form');
      if (!edit && !/^\d+$/.test(f.stock.trim())) throw new DbError('Opening stock must be a whole number, zero or more');
      if (f.unitPrice.trim() === '' || !(Number(f.unitPrice) >= 0)) throw new DbError('Enter the unit price (zero or more)');
      if (f.reorderLevel.trim() !== '' && !/^\d+$/.test(f.reorderLevel.trim())) throw new DbError('Reorder level must be a whole number');
      if (f.expiryDate && !edit && f.expiryDate < todayStr()) throw new DbError('The expiry date is already past');
      const data = { name: f.name.trim(), generic: f.generic.trim(), strength: f.strength.trim(), form: f.form, category: f.category, manufacturer: f.manufacturer.trim(), unitPrice: Number(f.unitPrice), reorderLevel: f.reorderLevel.trim() === '' ? 0 : Number(f.reorderLevel), status: f.status, batchNo: f.batchNo.trim(), expiryDate: f.expiryDate };
      if (edit) { update('medicineStock', String(edit.id), data); onDone(`${data.name} updated.`); }
      else {
        const row = create('medicineStock', { ...data, stock: Number(f.stock) });
        if (Number(f.stock) > 0) { try { create('stockLedger', { medicineId: row.id, medicineName: row.name, type: 'IN', quantity: Number(f.stock), balance: Number(f.stock), reference: 'Opening stock', by, at: new Date().toISOString() }); } catch { /* the medicine itself is saved */ } }
        onDone(`${data.name} added to the medicine list.`);
      }
      onClose();
    } catch (e) { setErr(errText(e)); }
  };
  return (
    <Dialog title={edit ? `Edit Medicine · ${edit.name}` : 'Add Medicine'} onClose={onClose} testid="med-form">
      {err && <p className="evs-note bad" role="alert" data-testid="med-error">{err}</p>}
      <h3>Medicine</h3>
      <div className="evs-grid2">
        <F label="Medicine name" req><input value={f.name} onChange={set('name')} placeholder="e.g. Paracetamol 500 mg" data-testid="med-name" /></F>
        <F label="Generic name"><input value={f.generic} onChange={set('generic')} placeholder="e.g. Paracetamol" data-testid="med-generic" /></F>
        <F label="Strength"><input value={f.strength} onChange={set('strength')} placeholder="e.g. 500 mg" data-testid="med-strength" /></F>
        <F label="Form" req><select value={f.form} onChange={set('form')} data-testid="med-formtype">{FORMS.map((x) => <option key={x}>{x}</option>)}</select></F>
        <F label="Category"><select value={f.category} onChange={set('category')} data-testid="med-category"><option value="">Select</option>{CATEGORIES.map((x) => <option key={x}>{x}</option>)}</select></F>
        <F label="Manufacturer"><input value={f.manufacturer} onChange={set('manufacturer')} data-testid="med-maker" /></F>
      </div>
      <h3 style={{ marginTop: 6 }}>Stock and price</h3>
      <div className="evs-grid2">
        <F label="Stock on hand" req={!edit}>{edit ? <span><b>{edit.stock}</b> <span className="evs-sub">(change with Add Stock)</span></span> : <input type="number" min={0} value={f.stock} onChange={set('stock')} data-testid="med-stock" />}</F>
        <F label="Unit price (Rs.)" req><input type="number" min={0} step="0.01" value={f.unitPrice} onChange={set('unitPrice')} data-testid="med-price" /></F>
        <F label="Reorder level"><input type="number" min={0} value={f.reorderLevel} onChange={set('reorderLevel')} data-testid="med-reorder" /></F>
        <F label="Status"><select value={f.status} onChange={set('status')} data-testid="med-status"><option>Active</option><option>Inactive</option></select></F>
        <F label="Batch no."><input value={f.batchNo} onChange={set('batchNo')} data-testid="med-batch" /></F>
        <F label="Expiry date"><input type="date" value={f.expiryDate} onChange={set('expiryDate')} data-testid="med-expiry" /></F>
      </div>
      <div className="flex justify-end gap-2" style={{ marginTop: 10 }}>
        <button type="button" className="ecl-ibtn evs-save" style={{ background: '#6b7480' }} onClick={onClose}><span>Cancel</span></button>
        {!edit && <button type="button" className="ecl-ibtn evs-save" style={{ background: '#6b7480' }} onClick={() => setF({ ...blankMed })} title="Clear"><Eraser size={14} /><span>Clear</span></button>}
        <button type="button" className="ecl-ibtn evs-save" onClick={save} data-testid="med-save"><Save size={14} /><span>{edit ? 'Save changes' : 'Add medicine'}</span></button>
      </div>
    </Dialog>
  );
}

function AddStock({ by, preset, onClose, onDone }: { by: string; preset: string; onClose: () => void; onDone: (m: string) => void }) {
  const db = useDb();
  const [id, setId] = useState(preset); const [qty, setQty] = useState(''); const [batch, setBatch] = useState(''); const [expiry, setExpiry] = useState(''); const [err, setErr] = useState('');
  const med = db.medicineStock.find((m) => m.id === id);
  const save = () => { setErr(''); try { if (!id) throw new DbError('Choose the medicine'); restockMedicine(id, Number(qty), by, { batchNo: batch.trim(), expiryDate: expiry }); onDone(`${qty} added to ${med?.name}. New stock: ${Number(med?.stock) + Number(qty)}.`); onClose(); } catch (e) { setErr(errText(e)); } };
  return (
    <Dialog title="Add Stock" onClose={onClose} testid="stock-form" width={620}>
      {err && <p className="evs-note bad" role="alert" data-testid="stock-error">{err}</p>}
      <F label="Medicine" req><select value={id} onChange={(e) => setId(e.target.value)} data-testid="stock-medicine"><option value="">Select</option>{db.medicineStock.filter((m) => m.status !== 'Inactive').map((m) => <option key={m.id} value={m.id}>{m.name} (in stock: {m.stock})</option>)}</select></F>
      <F label="Quantity received" req><input type="number" min={1} value={qty} onChange={(e) => setQty(e.target.value)} data-testid="stock-qty" /></F>
      <F label="Batch no."><input value={batch} onChange={(e) => setBatch(e.target.value)} data-testid="stock-batch" /></F>
      <F label="New expiry date"><input type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} data-testid="stock-expiry" /></F>
      <div className="flex justify-end gap-2" style={{ marginTop: 10 }}><button type="button" className="ecl-ibtn evs-save" style={{ background: '#6b7480' }} onClick={onClose}><span>Cancel</span></button><button type="button" className="ecl-ibtn evs-save" onClick={save} data-testid="stock-save"><PackagePlus size={14} /><span>Add stock</span></button></div>
    </Dialog>
  );
}

/** Medicine List (eClinic style): search and filter, add, edit, remove (make Inactive), restore, delete and add stock. */
export default function MedicineList() {
  const db = useDb();
  const mounted = useMounted();
  const user = useAuthStore((s) => s.user);
  const [q, setQ] = useState(''); const [cat, setCat] = useState(''); const [lvl, setLvl] = useState(''); const [st, setSt] = useState('Active');
  const [form, setForm] = useState<{ edit: Row | null } | null>(null); const [stock, setStock] = useState<string | null>(null);
  const [del, setDel] = useState<Row | null>(null); const [msg, setMsg] = useState<{ t: string; bad: boolean } | null>(null);
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(null), 6000); return () => clearTimeout(t); }, [msg]);
  const list = useMemo(() => {
    const n = q.trim().toLowerCase();
    return db.medicineStock.filter((m) => (!n || `${m.name} ${m.generic || ''} ${m.manufacturer || ''} ${m.batchNo || ''}`.toLowerCase().includes(n)) && (!cat || m.category === cat) && (!lvl || (m.status !== 'Inactive' && stockState(m) === lvl)) && (!st || (m.status || 'Active') === st))
      .sort((a, b) => String(a.name).localeCompare(String(b.name)));
  }, [db.medicineStock, q, cat, lvl, st]);
  if (!mounted) return <div className="py-16 text-center text-sm text-gray-400">Loading...</div>;
  const dept = `${user?.department || ''} ${user?.role || ''}`.toLowerCase();
  const canManage = /pharm|admin|doctor|clinic/.test(dept);
  const by = user?.name || 'Staff';
  const say = (t: string, bad = false) => setMsg({ t, bad });
  const active = db.medicineStock.filter((m) => m.status !== 'Inactive');
  const setStatus = (m: Row, status: 'Active' | 'Inactive') => { try { update('medicineStock', String(m.id), { status }); say(status === 'Inactive' ? `${m.name} marked Inactive (removed from the active list and Add Stock). Use Restore to bring it back.` : `${m.name} restored to the list.`); } catch (e) { say(errText(e), true); } };
  const doDelete = (m: Row) => {
    try {
      const open = openOrderUse(getDb(), String(m.name));
      if (open) throw new DbError(`${m.name} is in ${open} open pharmacy order(s), so it cannot be deleted. Use Remove instead.`);
      remove('medicineStock', String(m.id)); say(`${m.name} deleted.`);
    } catch (e) { say(errText(e), true); }
    setDel(null);
  };
  const stat = (label: string, n: number, color: string) => <span style={{ borderLeft: `4px solid ${color}`, paddingLeft: 8 }}>{label}: <b>{n}</b></span>;

  return (
    <div className="evs" data-testid="medicine-list">
      <h1 className="evs-h1">Medicine List</h1>
      <div className="evs-info" data-testid="med-stats">{stat('Total medicines', db.medicineStock.length, '#1e9bea')}{stat('Active', active.length, '#1d7a43')}{stat('Low or out of stock', active.filter((m) => ['Low stock', 'Out of stock'].includes(stockState(m))).length, '#b26a00')}{stat('Expiring within 30 days', active.filter((m) => stockState(m) === 'Expiring soon').length, '#c62828')}{stat('Removed (inactive)', db.medicineStock.length - active.length, '#6b7480')}</div>
      <div className="evs-bar" style={{ flexWrap: 'wrap', gap: 8 }}>
        <span className="flex flex-wrap items-center gap-2">
          <span className="relative"><Search size={13} style={{ position: 'absolute', left: 7, top: 8, color: '#7a8592' }} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Medicine, generic, maker or batch" style={{ paddingLeft: 24, width: 240 }} data-testid="med-q" /></span>
          <select value={cat} onChange={(e) => setCat(e.target.value)} data-testid="med-f-cat"><option value="">All categories</option>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
          <select value={lvl} onChange={(e) => setLvl(e.target.value)} data-testid="med-f-level"><option value="">All stock levels</option>{STATES.map((c) => <option key={c}>{c}</option>)}</select>
          <select value={st} onChange={(e) => setSt(e.target.value)} data-testid="med-f-status"><option value="">All statuses</option><option>Active</option><option value="Inactive">Inactive (removed)</option></select>
          {(q || cat || lvl || st !== 'Active') && <button type="button" className="ecl-ibtn" style={{ width: 34, height: 28 }} title="Clear filters" onClick={() => { setQ(''); setCat(''); setLvl(''); setSt('Active'); }}><Eraser size={15} /></button>}
        </span>
        {canManage && <span className="flex gap-2"><button type="button" className="ecl-ibtn evs-save" style={{ background: '#2e7d32' }} onClick={() => setStock('')} data-testid="add-stock"><PackagePlus size={14} /><span>Add Stock</span></button><button type="button" className="ecl-ibtn evs-save" onClick={() => setForm({ edit: null })} data-testid="med-add"><Plus size={14} /><span>Add Medicine</span></button></span>}
      </div>
      {msg && <p className={`evs-note ${msg.bad ? 'bad' : 'ok'}`} role={msg.bad ? 'alert' : 'status'} data-testid={msg.bad ? 'med-alert' : 'med-toast'}>{msg.t}</p>}
      {!canManage && <p className="evs-note">Shown read-only. Only pharmacy, doctors and administrators can change the medicine list.</p>}
      <div style={{ overflowX: 'auto', padding: '8px 10px 12px' }}>
        <table className="evs-table" data-testid="med-table"><thead><tr>{['SN', 'Medicine', 'Category', 'Form', 'Stock', 'Unit price', 'Expiry / Batch', 'Status', ...(canManage ? ['Action'] : [])].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{list.map((m, i) => { const s = m.status === 'Inactive' ? 'Inactive' : stockState(m); return (
            <tr key={m.id} data-med={m.name} style={m.status === 'Inactive' ? { background: '#f3f3f3', color: '#7a8592' } : undefined}>
              <td>{i + 1}</td><td><b>{m.name}</b>{(m.generic || m.strength) && <div className="evs-sub">{[m.generic, m.strength].filter(Boolean).join(', ')}</div>}{m.manufacturer && <div className="evs-sub">{m.manufacturer}</div>}</td>
              <td>{m.category || '-'}</td><td>{m.form || '-'}</td>
              <td><b style={{ color: Number(m.stock) <= Number(m.reorderLevel || 0) ? '#b3261e' : undefined }}>{m.stock}</b><div className="evs-sub">reorder at {m.reorderLevel || 0}</div></td>
              <td>Rs. {m.unitPrice}</td><td>{expiryOf(m) ? fmtDate(expiryOf(m)) : m.expiryDate ? <span className="evs-sub" style={{ color: '#b26a00' }} title="The saved expiry has no year. Use Edit to set it.">Not set (edit)</span> : '-'}{m.batchNo && <div className="evs-sub">Batch {m.batchNo}</div>}</td>
              <td><b style={{ color: stateColor(s) }} data-state={s}>{s}</b></td>
              {canManage && <td className="whitespace-nowrap">
                <button type="button" className="evs-link" onClick={() => setForm({ edit: m })} data-testid={`med-edit-${m.name}`} title="Edit"><Pencil size={13} style={{ display: 'inline' }} /> Edit</button>
                {m.status !== 'Inactive' && <><button type="button" className="evs-link" style={{ marginLeft: 10 }} onClick={() => setStock(String(m.id))} data-testid={`med-stock-${m.name}`}>+ Stock</button>
                  <button type="button" className="evs-link" style={{ marginLeft: 10, color: '#b26a00' }} onClick={() => setStatus(m, 'Inactive')} data-testid={`med-remove-${m.name}`} title="Mark Inactive: hidden from the active list and Add Stock (can be restored)"><Ban size={13} style={{ display: 'inline' }} /> Remove</button></>}
                {m.status === 'Inactive' && <button type="button" className="evs-link" style={{ marginLeft: 10, color: '#1d7a43' }} onClick={() => setStatus(m, 'Active')} data-testid={`med-restore-${m.name}`}><RotateCcw size={13} style={{ display: 'inline' }} /> Restore</button>}
                <button type="button" className="evs-link" style={{ marginLeft: 10, color: '#c62828' }} onClick={() => setDel(m)} data-testid={`med-del-${m.name}`} title="Delete for good"><Trash2 size={13} style={{ display: 'inline' }} /> Delete</button>
              </td>}
            </tr>); })}
            {!list.length && <tr><td colSpan={canManage ? 9 : 8} className="evs-none">{db.medicineStock.length ? 'No medicine matches.' : 'No medicine yet. Add the medicines the pharmacy stocks; doctors choose from this list when prescribing.'}</td></tr>}</tbody></table>
        <p className="evs-sub" style={{ marginTop: 6 }}>{list.length} of {db.medicineStock.length} medicine(s). Remove marks a medicine Inactive (hidden from the active list, kept for history); Delete is only possible for a medicine with no stock movements and no open pharmacy order.</p>
      </div>
      {form && <MedicineForm edit={form.edit} by={by} onClose={() => setForm(null)} onDone={(m) => say(m)} />}
      {stock !== null && <AddStock by={by} preset={stock} onClose={() => setStock(null)} onDone={(m) => say(m)} />}
      {del && <Dialog title={`Delete ${del.name}?`} onClose={() => setDel(null)} testid="med-del-confirm" width={480}>
        <p style={{ marginBottom: 10 }}>This deletes the medicine for good. A medicine with stock movements or in an open pharmacy order cannot be deleted; use <b>Remove</b> to make it Inactive instead.</p>
        <div className="flex justify-end gap-2"><button type="button" className="ecl-ibtn evs-save" style={{ background: '#6b7480' }} onClick={() => setDel(null)}><span>Keep</span></button><button type="button" className="ecl-ibtn evs-save" style={{ background: '#c62828' }} onClick={() => doDelete(del)} data-testid="med-del-yes"><Trash2 size={14} /><span>Delete</span></button></div>
      </Dialog>}
    </div>
  );
}
