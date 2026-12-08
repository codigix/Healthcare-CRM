"use client";

import React, { useMemo, useState } from 'react';
import { Barcode, Download, Eraser, Eye, History, Pencil, Plus, Power, Search } from 'lucide-react';
import { useMounted } from '@/features/admin/ui';
import { type InvDb, type Rec, byId, nameOf, useInv } from '@/data/inventory/store';
import {
  GST_RATES, ITEM_TYPES, type ItemForm, emptyItemForm, generateBarcode, itemHistory, itemToForm, nextItemCode, saveItem, setItemStatus, validateItem,
} from '@/data/inventory/items';
import { Btn, Dialog, Fld, InvPage, InvStyles, Note, Section, Stat, StatusPill, dateTime, downloadCsv, errText, useInvUser } from './ui';

type Msg = { t: string; bad?: boolean } | null;

/** Options for a select: active records, plus the current value even if it was made inactive later. */
const opts = (rows: Rec[], current: string, label = (r: Rec) => r.name) =>
  rows.filter((r) => r.status !== 'Inactive' || r.id === current).map((r) => <option key={r.id} value={r.id}>{label(r)}</option>);

const unitName = (d: InvDb, id: string) => byId(d.units, id)?.name || 'unit';

// ---------------------------------------------------------------- dialogs
function HistoryDialog({ item, onClose }: { item: Rec; onClose: () => void }) {
  const d = useInv(); const rows = itemHistory(d, item.id);
  return (
    <Dialog title={`Item History · ${item.code} · ${item.name}`} onClose={onClose} testid="itm-history" width={920}>
      <p className="evs-sub" style={{ marginBottom: 8 }}>Every change to this item, newest first. Old and new values are kept for audit.</p>
      <table className="evs-table" data-testid="itm-history-table">
        <thead><tr>{['When', 'Action', 'What changed', 'Note / Reason', 'By'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>
          {rows.map((h) => (
            <tr key={h.id}>
              <td style={{ whiteSpace: 'nowrap' }}>{dateTime(h.at)}</td>
              <td><b style={{ color: h.action === 'Deactivated' ? '#c62828' : h.action === 'Created' ? '#1d7a43' : '#0d59a0' }}>{h.action}</b></td>
              <td>{h.changes?.length ? h.changes.map((c: any) => <div key={c.field}><b>{c.label}:</b> {c.from} <span style={{ color: '#7a8592' }}>→</span> {c.to}</div>) : <span className="evs-sub">-</span>}</td>
              <td>{h.note || '-'}</td>
              <td>{h.by}{h.role && <div className="evs-sub">{h.role}</div>}</td>
            </tr>
          ))}
          {!rows.length && <tr><td colSpan={5} className="evs-none">No history recorded.</td></tr>}
        </tbody>
      </table>
    </Dialog>
  );
}

function ViewDialog({ item, onClose, onEdit, onHistory }: { item: Rec; onClose: () => void; onEdit: () => void; onHistory: () => void }) {
  const d = useInv(); const it = byId(d.items, item.id) || item; const u = unitName(d, it.unitId);
  const cell = (k: string, v: React.ReactNode) => <div className="evs-f" style={{ marginBottom: 4 }}><span>{k}</span><b style={{ fontWeight: 600 }}>{v === '' || v === undefined || v === null ? '-' : v}</b></div>;
  return (
    <Dialog title={`Item ${it.code} · ${it.name}`} onClose={onClose} testid="itm-view" width={900}>
      <div style={{ background: '#f5f8fc', border: '1px solid #cfd8e3', padding: '10px 14px', marginBottom: 12 }}>
        <div className="evs-grid3">
          {cell('Item Code', it.code)}{cell('Item Name', it.name)}{cell('Status', <StatusPill status={it.status} />)}
          {cell('Item Type', it.itemType)}{cell('Item Category', nameOf(d.categories, it.categoryId))}{cell('Generic Name', it.genericName)}
          {cell('Manufacturer', nameOf(d.manufacturers, it.manufacturerId))}{cell('Brand', nameOf(d.brands, it.brandId))}{cell('Unit', u)}
          {cell('Pack Size', `${it.packSize} per ${u}`)}{cell('HSN Code', it.hsnCode)}{cell('GST %', `${it.gstRate}%`)}
          {cell('Minimum Stock', it.minStock)}{cell('Reorder Level', it.reorderLevel)}{cell('Maximum Stock', it.maxStock)}
          {cell('Barcode', <span style={{ fontFamily: 'monospace' }}>{it.barcode}</span>)}{cell('Created', `${dateTime(it.createdAt)} · ${it.createdBy || '-'}`)}{cell('Last updated', it.updatedBy ? `${dateTime(it.updatedAt)} · ${it.updatedBy}` : '-')}
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <Btn color="#6b7480" onClick={onClose}><span>Close</span></Btn>
        <Btn color="#5b4fc7" onClick={onHistory} testid="itm-view-history"><History size={14} /><span>View Item History</span></Btn>
        <Btn onClick={onEdit} testid="itm-view-edit"><Pencil size={14} /><span>Edit Item</span></Btn>
      </div>
    </Dialog>
  );
}

function StatusDialog({ item, onClose, onDone }: { item: Rec; onClose: () => void; onDone: (m: string) => void }) {
  const user = useInvUser(); const to = item.status === 'Active' ? 'Inactive' : 'Active';
  const [reason, setReason] = useState(''); const [err, setErr] = useState('');
  const go = () => { setErr(''); try { setItemStatus(item.id, to, user, reason); onDone(`${item.code} · ${item.name} is now ${to}.`); } catch (e) { setErr(errText(e)); } };
  return (
    <Dialog title={`${to === 'Inactive' ? 'Deactivate' : 'Activate'} item ${item.code}`} onClose={onClose} testid="itm-status" width={560}>
      {err && <p className="evs-note bad" role="alert" style={{ margin: '0 0 8px' }}>{err}</p>}
      <p style={{ marginBottom: 8 }}><b>{item.name}</b> will be marked <b>{to}</b>.{to === 'Inactive' ? ' It stays in all old records but cannot be chosen in new requests, orders or receipts.' : ' It can be used in new transactions again.'}</p>
      <Fld label={to === 'Inactive' ? 'Reason' : 'Note'} req={to === 'Inactive'}><input value={reason} onChange={(e) => setReason(e.target.value)} placeholder={to === 'Inactive' ? 'e.g. Discontinued by manufacturer' : 'Optional'} data-testid="itm-status-reason" /></Fld>
      <div className="flex justify-end gap-2" style={{ marginTop: 8 }}>
        <Btn color="#6b7480" onClick={onClose}><span>Cancel</span></Btn>
        <Btn color={to === 'Inactive' ? '#c62828' : '#1d7a43'} onClick={go} testid="itm-status-save"><Power size={14} /><span>{to === 'Inactive' ? 'Deactivate' : 'Activate'}</span></Btn>
      </div>
    </Dialog>
  );
}

// ---------------------------------------------------------------- page
export default function ItemMasterPage() {
  const d = useInv(); const mounted = useMounted(); const user = useInvUser();
  const [tab, setTab] = useState<'list' | 'entry'>('list');
  const [editId, setEditId] = useState('');
  const [form, setForm] = useState<ItemForm>(emptyItemForm);
  const [base, setBase] = useState<ItemForm>(emptyItemForm);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<Msg>(null);
  const [lastId, setLastId] = useState('');
  const [q, setQ] = useState(''); const [cat, setCat] = useState(''); const [type, setType] = useState(''); const [status, setStatus] = useState('Active');
  const [view, setView] = useState<Rec | null>(null); const [hist, setHist] = useState<Rec | null>(null); const [toggle, setToggle] = useState<Rec | null>(null);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return d.items.filter((it) => (!s || `${it.code} ${it.name} ${it.genericName} ${it.barcode} ${it.hsnCode} ${nameOf(d.brands, it.brandId)}`.toLowerCase().includes(s))
      && (!cat || it.categoryId === cat) && (!type || it.itemType === type) && (status === 'All' || it.status === status))
      .sort((a, b) => String(a.code).localeCompare(String(b.code)));
  }, [d, q, cat, type, status]);

  if (!mounted) return <div className="evs"><p className="evs-hint">Loading...</p></div>;

  const editing = editId ? byId(d.items, editId) : null;
  const dirty = JSON.stringify(form) !== JSON.stringify(base);
  const leaveForm = () => !dirty || window.confirm('Discard the changes you made to this item?');

  const openNew = () => { if (tab === 'entry' && !leaveForm()) return; const f = emptyItemForm(); setEditId(''); setForm(f); setBase(f); setErrors({}); setMsg(null); setTab('entry'); };
  const openEdit = (it: Rec) => { if (tab === 'entry' && !leaveForm()) return; const f = itemToForm(it); setEditId(it.id); setForm(f); setBase(f); setErrors({}); setMsg(null); setView(null); setTab('entry'); };
  const cancel = () => { if (!leaveForm()) return; setEditId(''); setForm(emptyItemForm()); setBase(emptyItemForm()); setErrors({}); setTab('list'); };
  const switchTab = (k: string) => { if (k === tab) return; if (k === 'list') { cancel(); return; } openNew(); };

  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const v = e.target.value;
    setForm((f) => {
      const next = { ...f, [k]: v };
      // A brand belongs to one manufacturer: changing the manufacturer clears a brand that no longer fits.
      if (k === 'manufacturerId' && f.brandId && byId(d.brands, f.brandId)?.manufacturerId !== v) next.brandId = '';
      return next;
    });
    setErrors((x) => { if (!x[k]) return x; const n = { ...x }; delete n[k]; return n; });
  };

  const save = () => {
    setMsg(null);
    const errs = validateItem(d, form, editId || undefined);
    setErrors(errs);
    const n = Object.keys(errs).length;
    if (n) { setMsg({ t: n === 1 ? Object.values(errs)[0] : `Please correct the ${n} fields marked in red.`, bad: true }); return; }
    try {
      const it = saveItem(form, user, editId || undefined);
      setMsg({ t: `Item ${it.code} · ${it.name} ${editId ? 'updated' : 'saved'}.` });
      setLastId(it.id); setEditId(''); setForm(emptyItemForm()); setBase(emptyItemForm()); setErrors({}); setTab('list');
    } catch (e) { setMsg({ t: errText(e), bad: true }); }
  };

  const exportList = () => downloadCsv('item-master', ['Item Code', 'Item Name', 'Item Type', 'Category', 'Generic Name', 'Manufacturer', 'Brand', 'Unit', 'Pack Size', 'HSN Code', 'GST %', 'Minimum Stock', 'Reorder Level', 'Maximum Stock', 'Barcode', 'Status'],
    list.map((it) => [it.code, it.name, it.itemType, nameOf(d.categories, it.categoryId), it.genericName, nameOf(d.manufacturers, it.manufacturerId), nameOf(d.brands, it.brandId), unitName(d, it.unitId), it.packSize, it.hsnCode, it.gstRate, it.minStock, it.reorderLevel, it.maxStock, it.barcode, it.status]));

  const filtered = !!(q || cat || type || status !== 'Active');
  const active = d.items.filter((i) => i.status === 'Active').length;
  const TABS: [string, string][] = [['list', `ITEM LIST (${d.items.length})`], ['entry', editing ? `EDIT ITEM · ${editing.code}` : 'NEW ITEM ENTRY']];
  const u = unitName(d, form.unitId);
  const brands = d.brands.filter((b) => !form.manufacturerId || b.manufacturerId === form.manufacturerId);

  return (
    <InvPage title="Item Master" section="Masters" testid="itm" tabs={TABS} tab={tab} onTab={switchTab}
      info={<><Stat label="Total items" value={d.items.length} color="#1e9bea" /><Stat label="Active" value={active} color="#1d7a43" /><Stat label="Inactive" value={d.items.length - active} color="#6b7480" /><Stat label="Medicines" value={d.items.filter((i) => i.itemType === 'Medicine').length} color="#d98a3a" /></>}>
      <InvStyles />
      <Note msg={msg} testid="itm" />

      {tab === 'list' && <>
        <div className="evs-bar" style={{ flexWrap: 'wrap', gap: 8 }}>
          <span className="flex flex-wrap items-center gap-2">
            <span className="relative"><Search size={13} style={{ position: 'absolute', left: 7, top: 8, color: '#7a8592' }} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Code, name, generic, brand, barcode, HSN" style={{ paddingLeft: 24, width: 270 }} data-testid="itm-q" /></span>
            <select value={cat} onChange={(e) => setCat(e.target.value)} style={{ width: 170 }} data-testid="itm-f-cat"><option value="">All categories</option>{d.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
            <select value={type} onChange={(e) => setType(e.target.value)} style={{ width: 130 }} data-testid="itm-f-type"><option value="">All types</option>{ITEM_TYPES.map((t) => <option key={t}>{t}</option>)}</select>
            <select value={status} onChange={(e) => setStatus(e.target.value)} style={{ width: 110 }} data-testid="itm-f-status">{['Active', 'Inactive', 'All'].map((s) => <option key={s}>{s}</option>)}</select>
            {filtered && <button type="button" className="ecl-ibtn" style={{ width: 34, height: 28 }} title="Clear filters" onClick={() => { setQ(''); setCat(''); setType(''); setStatus('Active'); }}><Eraser size={15} /></button>}
          </span>
          <span className="flex items-center gap-2">
            <Btn color="#3d4a5c" onClick={exportList} disabled={!list.length} testid="itm-export"><Download size={14} /><span>Export</span></Btn>
            <Btn onClick={openNew} testid="itm-new"><Plus size={14} /><span>New Item</span></Btn>
          </span>
        </div>
        <div style={{ overflowX: 'auto', padding: '8px 10px 12px' }}>
          <table className="evs-table" data-testid="itm-table">
            <thead><tr>{['SN', 'Item Code', 'Item Name', 'Category / Type', 'Manufacturer / Brand', 'UOM / Pack', 'HSN / GST', 'Min / Reorder / Max', 'Barcode', 'Status', 'Action'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>
              {list.map((it, i) => (
                <tr key={it.id} data-code={it.code} style={it.id === lastId ? { background: '#fff8e1' } : undefined}>
                  <td>{i + 1}</td>
                  <td><b>{it.code}</b></td>
                  <td><button type="button" className="evs-link" style={{ fontSize: 12, fontWeight: 600, textDecoration: 'none', textAlign: 'left' }} onClick={() => setView(it)}>{it.name}</button>{it.genericName && <div className="evs-sub">{it.genericName}</div>}</td>
                  <td>{nameOf(d.categories, it.categoryId)}<div className="evs-sub">{it.itemType}</div></td>
                  <td>{nameOf(d.manufacturers, it.manufacturerId)}<div className="evs-sub">{nameOf(d.brands, it.brandId)}</div></td>
                  <td>{unitName(d, it.unitId)}<div className="evs-sub">Pack of {it.packSize}</div></td>
                  <td>{it.hsnCode}<div className="evs-sub">GST {it.gstRate}%</div></td>
                  <td style={{ whiteSpace: 'nowrap' }}>{it.minStock} / <b>{it.reorderLevel}</b> / {it.maxStock}</td>
                  <td style={{ fontFamily: 'monospace', fontSize: 11 }}>{it.barcode || '-'}</td>
                  <td><StatusPill status={it.status} /></td>
                  <td style={{ whiteSpace: 'nowrap' }}><span className="inline-flex items-center gap-1.5">
                    <button type="button" className="ipd-ico" style={{ color: '#1b7fc7' }} onClick={() => setView(it)} title="View item" aria-label="View item" data-testid={`itm-view-${it.code}`}><Eye size={15} /></button>
                    <button type="button" className="ipd-ico" style={{ color: '#5b4fc7' }} onClick={() => openEdit(it)} title="Edit item" aria-label="Edit item" data-testid={`itm-edit-${it.code}`}><Pencil size={14} /></button>
                    <button type="button" className="ipd-ico" style={{ color: '#0d3b6e' }} onClick={() => setHist(it)} title="View item history" aria-label="View item history" data-testid={`itm-hist-${it.code}`}><History size={14} /></button>
                    <button type="button" className="ipd-ico" style={{ color: it.status === 'Active' ? '#c62828' : '#1d7a43' }} onClick={() => setToggle(it)} title={it.status === 'Active' ? 'Deactivate' : 'Activate'} aria-label={it.status === 'Active' ? 'Deactivate' : 'Activate'} data-testid={`itm-toggle-${it.code}`}><Power size={14} /></button>
                  </span></td>
                </tr>
              ))}
              {!list.length && <tr><td colSpan={11} className="evs-none">{d.items.length ? 'No item matches the filters.' : 'No item yet. Use New Item.'}</td></tr>}
            </tbody>
          </table>
          <p className="evs-sub" style={{ marginTop: 6 }}>Showing {list.length} of {d.items.length} items.</p>
        </div>
      </>}

      {tab === 'entry' && (
        <div style={{ padding: '6px 16px 16px' }} data-testid="itm-form">
          <Section title="Item Details">
            <div className="evs-grid3">
              <Fld label="Item Code" hint={editing ? 'Cannot be changed' : 'Auto-generated on save'}><input className="evs-ro" readOnly value={editing ? editing.code : nextItemCode(d)} data-testid="itm-code" /></Fld>
              <Fld label="Item Name" req error={errors.name}><input value={form.name} onChange={set('name')} placeholder="e.g. Dolo 650 Tablet" maxLength={120} data-testid="itm-name" /></Fld>
              <Fld label="Item Type" req error={errors.itemType}><select value={form.itemType} onChange={set('itemType')} data-testid="itm-type"><option value="">Select</option>{ITEM_TYPES.map((t) => <option key={t}>{t}</option>)}</select></Fld>
              <Fld label="Item Category" req error={errors.categoryId}><select value={form.categoryId} onChange={set('categoryId')} data-testid="itm-cat"><option value="">Select</option>{opts(d.categories, form.categoryId)}</select></Fld>
              <Fld label="Generic Name" req={form.itemType === 'Medicine'} error={errors.genericName} hint={form.itemType === 'Medicine' ? 'Salt and strength' : 'Optional for non-medicines'}><input value={form.genericName} onChange={set('genericName')} placeholder="e.g. Paracetamol 650 mg" data-testid="itm-generic" /></Fld>
              <Fld label="Status">
                <span className="flex items-center gap-4" style={{ paddingTop: 4 }}>
                  {['Active', 'Inactive'].map((s) => <label key={s} className="inline-flex items-center gap-1.5"><input type="radio" name="itm-status" checked={form.status === s} onChange={() => setForm((f) => ({ ...f, status: s }))} data-testid={`itm-status-${s}`} />{s}</label>)}
                </span>
              </Fld>
            </div>
          </Section>

          <Section title="Manufacturer & Packing">
            <div className="evs-grid3">
              <Fld label="Manufacturer" req error={errors.manufacturerId}><select value={form.manufacturerId} onChange={set('manufacturerId')} data-testid="itm-mfr"><option value="">Select</option>{opts(d.manufacturers, form.manufacturerId)}</select></Fld>
              <Fld label="Brand" error={errors.brandId} hint={form.manufacturerId ? `${brands.length} brand(s) of this manufacturer` : 'Choose the manufacturer first'}><select value={form.brandId} onChange={set('brandId')} disabled={!form.manufacturerId} data-testid="itm-brand"><option value="">{form.manufacturerId ? 'Select' : '-'}</option>{opts(brands, form.brandId)}</select></Fld>
              <Fld label="Unit of Measurement" req error={errors.unitId}><select value={form.unitId} onChange={set('unitId')} data-testid="itm-uom"><option value="">Select</option>{opts(d.units, form.unitId, (r) => `${r.name} (${r.code})`)}</select></Fld>
              <Fld label="Pack Size" req error={errors.packSize} hint={form.unitId ? `Quantity in one ${u.toLowerCase()}` : 'Quantity in one unit'}><input type="number" min={1} step={1} value={form.packSize} onChange={set('packSize')} placeholder="e.g. 15" data-testid="itm-pack" /></Fld>
            </div>
          </Section>

          <Section title="Tax Details">
            <div className="evs-grid3">
              <Fld label="HSN Code" req error={errors.hsnCode} hint="4, 6 or 8 digits"><input value={form.hsnCode} onChange={set('hsnCode')} inputMode="numeric" maxLength={8} placeholder="e.g. 30049099" data-testid="itm-hsn" /></Fld>
              <Fld label="GST %" req error={errors.gstRate}><select value={form.gstRate} onChange={set('gstRate')} data-testid="itm-gst"><option value="">Select</option>{GST_RATES.map((g) => <option key={g} value={String(g)}>{g}%</option>)}</select></Fld>
            </div>
          </Section>

          <Section title={`Stock Levels${form.unitId ? ` (in ${u})` : ''}`} right={<span className="evs-sub" style={{ fontWeight: 400 }}>Minimum ≤ Reorder Level &lt; Maximum. Stock at or below the reorder level raises a reorder alert.</span>}>
            <div className="evs-grid3">
              <Fld label="Minimum Stock" req error={errors.minStock}><input type="number" min={0} step={1} value={form.minStock} onChange={set('minStock')} data-testid="itm-min" /></Fld>
              <Fld label="Reorder Level" req error={errors.reorderLevel}><input type="number" min={0} step={1} value={form.reorderLevel} onChange={set('reorderLevel')} data-testid="itm-rol" /></Fld>
              <Fld label="Maximum Stock" req error={errors.maxStock}><input type="number" min={0} step={1} value={form.maxStock} onChange={set('maxStock')} data-testid="itm-max" /></Fld>
            </div>
          </Section>

          <Section title="Barcode">
            <div className="evs-grid3">
              <Fld label="Barcode" error={errors.barcode} hint="Scan the pack barcode, type it, or generate an in-house code">
                <span className="flex gap-2">
                  <input value={form.barcode} onChange={set('barcode')} placeholder="Scan or type" style={{ fontFamily: 'monospace' }} data-testid="itm-barcode" />
                  <button type="button" className="ecl-ibtn evs-save" style={{ height: 28, whiteSpace: 'nowrap' }} onClick={() => { setForm((f) => ({ ...f, barcode: generateBarcode(d) })); setErrors((x) => { const n = { ...x }; delete n.barcode; return n; }); }} data-testid="itm-barcode-gen"><Barcode size={14} /><span>Generate</span></button>
                </span>
              </Fld>
            </div>
          </Section>

          <div className="flex flex-wrap items-center justify-between gap-2" style={{ borderTop: '1px solid #dfe6ee', paddingTop: 10 }}>
            <span className="evs-sub">{editing ? <>Created {dateTime(editing.createdAt)} by {editing.createdBy || '-'}{editing.updatedBy ? <> · last updated {dateTime(editing.updatedAt)} by {editing.updatedBy}</> : null}</> : <>Fields marked <b style={{ color: '#c62828' }}>*</b> are required.</>}</span>
            <span className="flex gap-2">
              <Btn color="#6b7480" onClick={cancel} testid="itm-cancel"><span>Cancel</span></Btn>
              {editing && <Btn color="#5b4fc7" onClick={() => setHist(editing)} testid="itm-history-btn"><History size={14} /><span>View Item History</span></Btn>}
              <Btn onClick={save} testid="itm-save" disabled={!!editing && !dirty} title={editing && !dirty ? 'Nothing changed yet' : undefined}><span>{editing ? 'Update' : 'Save'}</span></Btn>
            </span>
          </div>
        </div>
      )}

      {view && <ViewDialog item={view} onClose={() => setView(null)} onEdit={() => openEdit(byId(d.items, view.id) || view)} onHistory={() => { setHist(view); setView(null); }} />}
      {hist && <HistoryDialog item={hist} onClose={() => setHist(null)} />}
      {toggle && <StatusDialog item={toggle} onClose={() => setToggle(null)} onDone={(m) => { setLastId(toggle.id); setToggle(null); setMsg({ t: m }); }} />}
    </InvPage>
  );
}
