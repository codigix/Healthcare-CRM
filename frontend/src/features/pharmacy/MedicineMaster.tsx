"use client";

import React, { useMemo, useState } from 'react';
import { Ban, Download, Eye, Pencil, Plus, RotateCcw, Save } from 'lucide-react';
import { useMounted } from '@/features/admin/ui';
import { useDb, type Row } from '@/data/db';
import { useInv, byId, today } from '@/data/inventory/store';
import { isExpired, daysLeft } from '@/data/inventory/stock';
import { GST_RATES } from '@/data/inventory/items';
import { usePh } from '@/data/pharmacy/store';
import { CATEGORIES, FORMS, SCHEDULES, STORAGE, emptyMed, isControlled, medToForm, pharmacyStore, saveMedicine, setMedicineStatus, stockRows, validateMed, type MedForm } from '@/data/pharmacy/engine';
import {
  ActionDialog, Bar, Btn, Cell, Dialog, Fld, Footer, IconBtn, InfoBox, Loading, Note, PPBtn, PhPage, PhPill, Section, Stat, Table,
  dateTime, downloadCsv, errText, fmtDate, match, rs, usePager, usePhCan, usePhUser, type Msg,
} from './ui';

export default function MedicineMaster({ openNew = false, editId = '' }: { openNew?: boolean; editId?: string }) {
  const db = useDb(); const inv = useInv(); const ph = usePh(); const mounted = useMounted(); const user = usePhUser(); const can = usePhCan();
  const [q, setQ] = useState(''); const [cat, setCat] = useState(''); const [form, setForm] = useState(''); const [sch, setSch] = useState(''); const [lvl, setLvl] = useState(''); const [st, setSt] = useState('Active');
  const [msg, setMsg] = useState<Msg>(null);
  const [edit, setEdit] = useState<{ id: string } | null>(() => (openNew ? { id: '' } : editId ? { id: editId } : null));
  const [view, setView] = useState<Row | null>(null); const [act, setAct] = useState<Row | null>(null);
  const rows = useMemo(() => stockRows(db, inv, ph), [db, inv, ph]);
  const byMed = useMemo(() => new Map(rows.map((r) => [r.med.id, r])), [rows]);
  const list = useMemo(() => db.medicineStock.filter((m) => {
    const r = byMed.get(m.id); const meta = ph.meta[m.id] || {};
    return match(q, m.name, m.generic, m.strength, m.manufacturer, r?.item.code, meta.rack) && (!cat || m.category === cat) && (!form || m.form === form) && (!sch || meta.schedule === sch)
      && (!lvl || r?.state === lvl) && (!st || (m.status || 'Active') === st);
  }).sort((a, b) => String(a.name).localeCompare(String(b.name))), [db.medicineStock, byMed, ph.meta, q, cat, form, sch, lvl, st]);
  const pg = usePager(list);
  if (!mounted) return <Loading />;
  const active = rows.filter((r) => r.med.status !== 'Inactive');
  const csv = () => downloadCsv('medicine-master', ['Code', 'Medicine', 'Generic', 'Strength', 'Form', 'Category', 'Schedule', 'Manufacturer', 'Selling Price', 'MRP', 'GST %', 'HSN', 'Stock', 'Min', 'Reorder', 'Max', 'Rack', 'Status'],
    list.map((m) => { const r = byMed.get(m.id); const mt = ph.meta[m.id] || {}; return [r?.item.code || '', m.name, m.generic, m.strength, m.form, m.category, mt.schedule || '', m.manufacturer, m.unitPrice, mt.mrp || '', r?.item.gstRate ?? '', r?.item.hsnCode || '', r?.avail ?? m.stock, r?.item.minStock ?? '', r?.item.reorderLevel ?? m.reorderLevel, r?.item.maxStock ?? '', mt.rack || '', m.status || 'Active']; }));
  return (
    <PhPage title="Medicine Master" section="Medicines" testid="mm"
      info={<><Stat label="Medicines" value={active.length} color="#1e9bea" /><Stat label="Controlled" value={active.filter((r) => isControlled(r.meta)).length} color="#c62828" /><Stat label="Low / out of stock" value={active.filter((r) => ['Out of Stock', 'Below Minimum', 'Reorder'].includes(r.state)).length} color="#d98a3a" /></>}
      actions={<PPBtn perm="master.edit" onClick={() => setEdit({ id: '' })} testid="mm-add"><Plus size={14} /><span>Add Medicine</span></PPBtn>}>
      <Note msg={msg} testid="mm" />
      <Bar q={q} setQ={setQ} placeholder="Name, generic, code, manufacturer, rack" testid="mm" right={<Btn small onClick={csv}><Download size={13} /><span>CSV</span></Btn>}>
        <select value={cat} onChange={(e) => setCat(e.target.value)} data-testid="mm-cat"><option value="">All categories</option>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
        <select value={form} onChange={(e) => setForm(e.target.value)}><option value="">All forms</option>{FORMS.map((c) => <option key={c}>{c}</option>)}</select>
        <select value={sch} onChange={(e) => setSch(e.target.value)} data-testid="mm-sch"><option value="">All schedules</option>{SCHEDULES.map((c) => <option key={c}>{c}</option>)}</select>
        <select value={lvl} onChange={(e) => setLvl(e.target.value)}><option value="">All stock levels</option>{['OK', 'Reorder', 'Below Minimum', 'Out of Stock', 'Over Maximum'].map((c) => <option key={c}>{c}</option>)}</select>
        <select value={st} onChange={(e) => setSt(e.target.value)} data-testid="mm-status"><option value="">All statuses</option><option>Active</option><option>Inactive</option></select>
      </Bar>
      <Table testid="mm-table" head={['SN', 'Code', 'Medicine', 'Form', 'Category', 'Schedule', 'Manufacturer', 'Price / MRP', 'Stock', 'Rack', 'Status', 'Action']} empty={!list.length && (db.medicineStock.length ? 'No medicine matches the filter.' : 'No medicine yet. Add the medicines the pharmacy stocks; doctors prescribe from this list.')}>
        {pg.rows.map((m, i) => { const r = byMed.get(m.id); const mt = ph.meta[m.id] || {}; return (
          <tr key={m.id}><td>{pg.offset + i + 1}</td><td>{r?.item.code || '-'}</td><td><b>{m.name}</b><div className="evs-sub">{m.generic}{m.strength ? ` · ${m.strength}` : ''}</div></td><td>{m.form}</td><td>{m.category || '-'}</td>
            <td><PhPill status={mt.schedule || '-'} /></td><td>{m.manufacturer || '-'}</td><td className="num">{rs(m.unitPrice)}<div className="evs-sub">MRP {rs(mt.mrp || m.unitPrice)}</div></td>
            <td><b>{r ? r.avail : m.stock}</b>{r && <div><PhPill status={r.state} /></div>}</td><td>{mt.rack || '-'}</td><td><PhPill status={m.status || 'Active'} /></td>
            <td><span className="inline-flex gap-1.5"><IconBtn title="View" color="#1b7fc7" onClick={() => setView(m)} testid={`mm-view-${i}`}><Eye size={15} /></IconBtn>
              <IconBtn title="Edit" color="#0d59a0" disabled={!can('master.edit')} onClick={() => setEdit({ id: m.id })} testid={`mm-edit-${i}`}><Pencil size={14} /></IconBtn>
              <IconBtn title={m.status === 'Inactive' ? 'Activate' : 'Deactivate'} disabled={!can('master.edit')} color={m.status === 'Inactive' ? '#1d7a43' : '#c62828'} onClick={() => setAct(m)} testid={`mm-status-${i}`}>{m.status === 'Inactive' ? <RotateCcw size={14} /> : <Ban size={14} />}</IconBtn></span></td></tr>); })}
      </Table>
      {pg.pager}
      {edit && <MedicineForm id={edit.id} onClose={() => setEdit(null)} onSaved={(t) => { setMsg({ t }); setEdit(null); }} />}
      {view && <MedicineView med={view} onClose={() => setView(null)} onEdit={() => { setEdit({ id: view.id }); setView(null); }} />}
      {act && <ActionDialog title={`${act.status === 'Inactive' ? 'Activate' : 'Deactivate'} ${act.name}`} perm={undefined} confirm={act.status === 'Inactive' ? 'Activate' : 'Deactivate'} color={act.status === 'Inactive' ? '#1d7a43' : '#c62828'} onClose={() => setAct(null)} testid="mm-act"
        intro={<p>{act.status === 'Inactive' ? 'Doctors can prescribe the medicine again and it can be purchased.' : 'Doctors no longer see it in the list and it cannot be purchased. History and stock stay.'}</p>}
        fields={act.status === 'Inactive' ? [{ key: 'r', label: 'Remarks' }] : [{ key: 'r', label: 'Reason', req: true, type: 'textarea' }]}
        onSubmit={(v) => { setMedicineStatus(act.id, act.status === 'Inactive' ? 'Active' : 'Inactive', user, v.r); setMsg({ t: `${act.name} ${act.status === 'Inactive' ? 'activated' : 'deactivated'}.` }); setAct(null); }} />}
    </PhPage>
  );
}

/** Add / Edit Medicine: the standard eClinic form, three sections, every required field marked, errors shown under each field. */
function MedicineForm({ id, onClose, onSaved }: { id: string; onClose: () => void; onSaved: (t: string) => void }) {
  const db = useDb(); const inv = useInv(); const ph = usePh(); const user = usePhUser();
  const [f, setF] = useState<MedForm>(() => (id ? medToForm(db, inv, ph, id) : emptyMed()));
  const [errs, setErrs] = useState<Record<string, string>>({}); const [err, setErr] = useState('');
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => { setF({ ...f, [k]: e.target.value }); if (errs[k]) setErrs({ ...errs, [k]: '' }); };
  const save = () => {
    setErr(''); const e = validateMed(db, inv, ph, f, id || undefined); setErrs(e);
    if (Object.keys(e).length) { setErr(`Please correct the ${Object.keys(e).length} field(s) marked in red.`); return; }
    try { const r = saveMedicine(f, user, id || undefined); onSaved(id ? `${r.name} updated.` : `${r.name} added to the Medicine Master${f.openingQty ? ` with ${f.openingQty} opening stock` : ''}.`); } catch (x) { setErr(errText(x)); }
  };
  const inp = (k: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => <input value={f[k]} onChange={set(k)} data-testid={`mf-${k}`} {...props} />;
  return (
    <Dialog title={id ? `Edit Medicine · ${f.name}` : 'Add Medicine'} onClose={onClose} testid="mf" width={980}>
      {err && <p className="evs-note bad" role="alert" data-testid="mf-error">{err}</p>}
      <Section title="Medicine Details">
        <div className="evs-grid3">
          <Fld label="Medicine Name" req error={errs.name}>{inp('name', { placeholder: 'e.g. Paracetamol 500 mg' })}</Fld>
          <Fld label="Generic Name" req error={errs.generic}>{inp('generic', { placeholder: 'e.g. Paracetamol' })}</Fld>
          <Fld label="Strength" req error={errs.strength}>{inp('strength', { placeholder: 'e.g. 500 mg' })}</Fld>
          <Fld label="Dosage Form" req error={errs.form}><select value={f.form} onChange={set('form')} data-testid="mf-form">{FORMS.map((x) => <option key={x}>{x}</option>)}</select></Fld>
          <Fld label="Therapeutic Category" req error={errs.category}><select value={f.category} onChange={set('category')} data-testid="mf-category"><option value="">Select</option>{CATEGORIES.map((x) => <option key={x}>{x}</option>)}</select></Fld>
          <Fld label="Manufacturer" req error={errs.manufacturer}>{inp('manufacturer', { placeholder: 'e.g. Cipla', list: 'mf-makers' })}<datalist id="mf-makers">{inv.manufacturers.map((m) => <option key={m.id} value={m.name} />)}</datalist></Fld>
          <Fld label="Drug Schedule" req error={errs.schedule} hint={isControlled({ schedule: f.schedule }) ? 'Controlled drug: ID proof is recorded at dispensing and it appears in the Controlled Drug register.' : undefined}><select value={f.schedule} onChange={set('schedule')} data-testid="mf-schedule">{SCHEDULES.map((x) => <option key={x}>{x}</option>)}</select></Fld>
          <Fld label="Status" req><select value={f.status} onChange={set('status')} data-testid="mf-status"><option>Active</option><option>Inactive</option></select></Fld>
        </div>
      </Section>
      <Section title="Price & Tax">
        <div className="evs-grid3">
          <Fld label="Selling Price (Rs.)" req error={errs.unitPrice} hint="Per unit, GST included. Used on the bill.">{inp('unitPrice', { type: 'number', min: 0, step: '0.01' })}</Fld>
          <Fld label="MRP (Rs.)" req error={errs.mrp}>{inp('mrp', { type: 'number', min: 0, step: '0.01' })}</Fld>
          <Fld label="GST %" req error={errs.gstRate}><select value={f.gstRate} onChange={set('gstRate')} data-testid="mf-gstRate">{GST_RATES.map((x) => <option key={x} value={x}>{x}%</option>)}</select></Fld>
          <Fld label="HSN Code" req error={errs.hsnCode}>{inp('hsnCode', { maxLength: 8 })}</Fld>
          <Fld label="Pack Size" req error={errs.packSize}>{inp('packSize', { type: 'number', min: 1 })}</Fld>
        </div>
      </Section>
      <Section title="Stock Control & Storage">
        <div className="evs-grid3">
          <Fld label="Minimum Stock" req error={errs.minStock}>{inp('minStock', { type: 'number', min: 0 })}</Fld>
          <Fld label="Reorder Level" req error={errs.reorderLevel} hint="A purchase is suggested at this level.">{inp('reorderLevel', { type: 'number', min: 0 })}</Fld>
          <Fld label="Maximum Stock" req error={errs.maxStock}>{inp('maxStock', { type: 'number', min: 0 })}</Fld>
          <Fld label="Rack / Bin" error={errs.rack}>{inp('rack', { placeholder: 'e.g. PH-01-A3' })}</Fld>
          <Fld label="Storage Condition"><select value={f.storage} onChange={set('storage')}>{STORAGE.map((x) => <option key={x}>{x}</option>)}</select></Fld>
        </div>
      </Section>
      {!id && <Section title="Opening Stock (optional)">
        <div className="evs-grid3">
          <Fld label="Batch No." error={errs.openingBatch}>{inp('openingBatch', { placeholder: 'As printed on the pack' })}</Fld>
          <Fld label="Expiry Date" error={errs.openingExpiry}>{inp('openingExpiry', { type: 'date', min: today() })}</Fld>
          <Fld label="Quantity" error={errs.openingQty}>{inp('openingQty', { type: 'number', min: 0 })}</Fld>
          <Fld label="Purchase Rate (Rs.)" error={errs.openingRate}>{inp('openingRate', { type: 'number', min: 0, step: '0.01' })}</Fld>
        </div>
        <p className="evs-sub">Stock after this is added only through purchase (GRN), transfer, returns or an approved stock adjustment, so the stock ledger stays complete.</p>
      </Section>}
      <Footer><Btn color="#6b7480" onClick={onClose}><span>Cancel</span></Btn>{!id && <Btn color="#6b7480" onClick={() => { setF(emptyMed()); setErrs({}); setErr(''); }}><span>Clear</span></Btn>}<PPBtn perm="master.edit" onClick={save} testid="mf-save"><Save size={14} /><span>{id ? 'Update Medicine' : 'Save Medicine'}</span></PPBtn></Footer>
    </Dialog>
  );
}

function MedicineView({ med, onClose, onEdit }: { med: Row; onClose: () => void; onEdit: () => void }) {
  const db = useDb(); const inv = useInv(); const ph = usePh();
  const m = db.medicineStock.find((x) => x.id === med.id) || med; const mt = ph.meta[m.id] || {}; const it = byId(inv.items, ph.links[m.id]); const wh = pharmacyStore(inv)?.id;
  const batches = it ? inv.batches.filter((b) => b.itemId === it.id && b.warehouseId === wh && b.qty > 0).sort((a, b) => String(a.expiryDate).localeCompare(String(b.expiryDate))) : [];
  const moves = it ? inv.ledger.filter((l) => l.itemId === it.id && l.warehouseId === wh).slice(-10).reverse() : [];
  return (
    <Dialog title={`Medicine · ${m.name}`} onClose={onClose} testid="mv" width={980}>
      <InfoBox>
        <Cell k="Item Code" v={it?.code} /><Cell k="Generic" v={`${m.generic || '-'} ${m.strength || ''}`} /><Cell k="Form" v={m.form} />
        <Cell k="Category" v={m.category} /><Cell k="Manufacturer" v={m.manufacturer} /><Cell k="Schedule" v={<PhPill status={mt.schedule || '-'} />} />
        <Cell k="Selling Price" v={rs(m.unitPrice)} /><Cell k="MRP" v={rs(mt.mrp || m.unitPrice)} /><Cell k="GST / HSN" v={it ? `${it.gstRate}% · ${it.hsnCode}` : '-'} />
        <Cell k="Min / Reorder / Max" v={it ? `${it.minStock} / ${it.reorderLevel} / ${it.maxStock}` : '-'} /><Cell k="Rack" v={mt.rack} /><Cell k="Storage" v={mt.storage} />
        <Cell k="Usable Stock" v={<b>{m.stock}</b>} /><Cell k="Status" v={<PhPill status={m.status || 'Active'} />} />
      </InfoBox>
      <Section title={`Batches in Pharmacy Store (${batches.length})`}>
        <table className="evs-table"><thead><tr>{['Batch', 'Expiry', 'Days Left', 'Qty', 'Cost', 'MRP', 'Rack', 'Status', 'Source'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{batches.map((b) => <tr key={b.id}><td><b>{b.batchNo || '-'}</b></td><td>{fmtDate(b.expiryDate)}</td><td>{b.expiryDate ? daysLeft(b) : '-'}</td><td>{b.qty}</td><td>{rs(b.rate)}</td><td>{rs(b.mrp)}</td><td>{b.location || '-'}</td><td><PhPill status={isExpired(b) ? 'Expired' : b.status} /></td><td>{b.source}</td></tr>)}
            {!batches.length && <tr><td colSpan={9} className="evs-none">No stock in the Pharmacy Store.</td></tr>}</tbody></table>
      </Section>
      <Section title="Recent Stock Movements">
        <table className="evs-table"><thead><tr>{['When', 'Transaction', 'Reference', 'Batch', 'In', 'Out', 'Balance', 'By'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{moves.map((l) => <tr key={l.id}><td>{dateTime(l.at)}</td><td>{l.txnType}</td><td>{l.refNo}</td><td>{l.batchNo}</td><td style={{ color: '#1d7a43' }}>{l.qtyIn || ''}</td><td style={{ color: '#c62828' }}>{l.qtyOut || ''}</td><td>{l.balance}</td><td>{l.by}</td></tr>)}
            {!moves.length && <tr><td colSpan={8} className="evs-none">No movement yet.</td></tr>}</tbody></table>
      </Section>
      <Footer left=""><Btn color="#6b7480" onClick={onClose}><span>Close</span></Btn><PPBtn perm="master.edit" onClick={onEdit}><Pencil size={13} /><span>Edit</span></PPBtn></Footer>
    </Dialog>
  );
}
