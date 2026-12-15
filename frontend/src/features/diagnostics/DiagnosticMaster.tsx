"use client";
/**
 * Lab Master / Radiology Master: the list of tests (or scans) the department offers and the fee for each.
 * It uses the same Service master and General tariff as Administration, so the fee is picked up by OPD / IPD billing.
 */
import React, { useState } from 'react';
import { Search, X } from 'lucide-react';
import { useDb, create, update, type Row } from '@/data/db';
import { LAB_TESTS, RADIOLOGY_TESTS } from '@/data/clinical';
import { useMounted } from '@/features/admin/ui';

type Category = 'Laboratory' | 'Radiology';
const todayStr = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const money = (n: unknown) => (Number(n) > 0 ? `Rs. ${Number(n).toLocaleString('en-IN')}` : 'No fee set');
const msg = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong');

export default function DiagnosticMaster({ category }: { category: Category }) {
  const db = useDb();
  const mounted = useMounted();
  const rad = category === 'Radiology';
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState<Row | 'new' | null>(null);
  const [toast, setToast] = useState('');
  React.useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 5000); return () => clearTimeout(t); }, [toast]);

  if (!mounted) return <div className="py-16 text-center text-sm text-gray-400">Loading…</div>;

  const tariffOf = (id: string) => db.tariffs.filter((t) => t.serviceId === id && t.payerType === 'General' && String(t.status || 'Active') !== 'Inactive').sort((a, b) => String(b.effectiveFrom).localeCompare(String(a.effectiveFrom)))[0];
  const deptName = (id: unknown) => String(db.departments.find((d) => d.id === id)?.name || '');
  const services = db.services.filter((s) => s.category === category).sort((a, b) => String(a.name).localeCompare(String(b.name)));
  const needle = q.trim().toLowerCase();
  const list = services.filter((s) => !needle || [s.code, s.name, deptName(s.departmentId)].some((v) => String(v || '').toLowerCase().includes(needle)));
  const standard = (rad ? RADIOLOGY_TESTS : LAB_TESTS) as readonly string[];
  const missing = standard.filter((n) => !services.some((s) => String(s.name).toLowerCase() === n.toLowerCase()));
  const defaultDept = () => (db.departments.find((d) => String(d.name).toLowerCase().includes(rad ? 'radio' : 'lab') && d.status !== 'Inactive') || db.departments.find((d) => d.status !== 'Inactive'))?.id || '';
  const nextCode = () => { const p = rad ? 'RAD-' : 'LAB-'; const n = services.map((s) => Number(String(s.code).replace(/\D/g, '')) || 0); return `${p}${String(Math.max(0, ...n) + 1).padStart(3, '0')}`; };

  const addStandard = () => {
    try {
      let code = Number(nextCode().replace(/\D/g, ''));
      const dept = defaultDept();
      missing.forEach((name) => { create('services', { code: `${rad ? 'RAD-' : 'LAB-'}${String(code++).padStart(3, '0')}`, name, departmentId: dept, category, unit: 'per test', status: 'Active' }); });
      setToast(`${missing.length} standard ${rad ? 'scans' : 'tests'} added. Now set the fee for each one.`);
    } catch (e) { setToast(msg(e)); }
  };

  return (
    <div className="evd" data-testid={`diag-master-${category.toLowerCase()}`}>
      <h1 className="evs-h1">{rad ? 'Radiology Master' : 'Lab Master'}</h1>
      <div className="evs-bar" style={{ flexWrap: 'wrap', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, border: '1px solid #b9c4d1', background: '#fff', padding: '0 8px', height: 28 }}>
          <Search size={13} style={{ color: '#8a95a1', flexShrink: 0 }} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search code, name or department" style={{ border: 0, outline: 0, fontSize: 12, width: 280, background: 'transparent', color: '#2b3036' }} data-testid="master-q" />
        </div>
        <span style={{ fontSize: 11.5, color: '#6b7480' }}>
          {services.length} {rad ? 'scan' : 'test'}{services.length === 1 ? '' : 's'} · <b style={{ color: '#1d7a43' }}>{services.filter((s) => tariffOf(s.id)).length} with fee</b> · <b style={{ color: '#c62828' }}>{services.filter((s) => !tariffOf(s.id)).length} without fee</b>
        </span>
        <span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8 }}>
          {missing.length > 0 && <button type="button" className="inv-act" style={{ height: 28, fontSize: 12 }} onClick={addStandard} data-testid="master-add-standard">Add {missing.length} standard {rad ? 'scans' : 'tests'}</button>}
          <button type="button" className="inv-top" style={{ height: 28, fontSize: 12 }} onClick={() => setEdit('new')} data-testid="master-add">+ Add {rad ? 'Scan / Study' : 'Test'}</button>
        </span>
      </div>
      {toast && <div className="fixed top-20 right-6 z-[1000] max-w-md px-4 py-3 rounded-lg text-sm border shadow-xl bg-emerald-50 border-emerald-300 text-emerald-800" role="status">✓ {toast}</div>}
      <div className="evs-panel" style={{ padding: '10px 14px 18px', overflowX: 'auto' }}>
        <table className="evs-table" data-testid="master-table">
          <thead><tr>{['Code', rad ? 'Scan / Study' : 'Test', 'Department', 'Fee (General)', 'Status', 'Action'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>
            {list.length === 0 && <tr><td colSpan={6} style={{ textAlign: 'center', padding: 16 }}>No {rad ? 'scans' : 'tests'} yet. Use “+ Add” or “Add standard {rad ? 'scans' : 'tests'}”.</td></tr>}
            {list.map((s) => { const t = tariffOf(s.id); return (
              <tr key={s.id}>
                <td><b>{String(s.code)}</b></td><td>{String(s.name)}</td><td>{deptName(s.departmentId)}</td>
                <td style={{ color: t ? undefined : '#c62828', fontWeight: 600 }}>{money(t?.price)}</td>
                <td>{String(s.status || 'Active')}</td>
                <td><button type="button" className="inv-act" style={{ height: 26, fontSize: 11.5 }} onClick={() => setEdit(s)} data-testid={`master-edit-${s.id}`}>Edit</button></td>
              </tr>); })}
          </tbody>
        </table>
      </div>
      {edit && <MasterDialog key={edit === 'new' ? 'new' : (edit as Row).id} row={edit === 'new' ? null : edit} category={category} code={nextCode()} dept={defaultDept()} tariff={edit === 'new' ? undefined : tariffOf((edit as Row).id)}
        onClose={() => setEdit(null)} onDone={(m) => { setEdit(null); setToast(m); }} />}
    </div>
  );
}

function MasterDialog({ row, category, code, dept, tariff, onClose, onDone }: { row: Row | null; category: Category; code: string; dept: string; tariff?: Row; onClose: () => void; onDone: (m: string) => void }) {
  const db = useDb();
  const rad = category === 'Radiology';
  const [f, setF] = useState({ code: String(row?.code || code), name: String(row?.name || ''), departmentId: String(row?.departmentId || dept), fee: tariff ? String(tariff.price) : '', status: String(row?.status || 'Active') });
  const [err, setErr] = useState('');
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  const save = () => {
    setErr('');
    if (!f.name.trim()) return setErr(`Enter the ${rad ? 'scan / study' : 'test'} name`);
    if (!f.departmentId) return setErr('Choose the department');
    const fee = Number(f.fee);
    if (f.fee !== '' && (!isFinite(fee) || fee < 0)) return setErr('Enter a valid fee');
    try {
      const data = { code: f.code.trim().toUpperCase(), name: f.name.trim(), departmentId: f.departmentId, category, unit: row?.unit || 'per test', status: f.status };
      const svc = row ? update('services', row.id, data) : create('services', data);
      if (fee > 0) {
        if (tariff) { if (Number(tariff.price) !== fee) update('tariffs', tariff.id, { price: fee }); }
        else create('tariffs', { serviceId: svc.id, payerType: 'General', price: fee, effectiveFrom: todayStr(), status: 'Active' });
      }
      onDone(`${f.name.trim()} saved${fee > 0 ? ` with fee Rs. ${fee}` : ''}.`);
    } catch (e) { setErr(msg(e)); }
  };
  const row2 = (l: string, node: React.ReactNode) => <label className="evs-f"><span>{l}</span><div>{node}</div></label>;
  return (
    <div className="fixed inset-0 z-[95] flex items-start justify-center bg-black/40 p-4 pt-16 overflow-auto" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-label="Master entry" className="ecl ecl-opv" style={{ width: 560 }} data-testid="master-dialog">
        <div className="ecl-rps-head"><h2 style={{ fontSize: 14 }}>{row ? 'Edit' : 'Add'} {rad ? 'Scan / Study' : 'Test'}</h2><button type="button" onClick={onClose} className="ecl-rps-close" aria-label="Close"><X size={14} strokeWidth={3} /></button></div>
        <div style={{ padding: '10px 14px 16px', fontSize: 12.5 }}>
          {err && <p role="alert" style={{ color: '#c62828', fontSize: 12, marginBottom: 6 }}>{err}</p>}
          {row2('Code', <input className="inv-in" value={f.code} onChange={set('code')} data-testid="master-code" />)}
          {row2(rad ? 'Scan / Study name' : 'Test name', <input className="inv-in" value={f.name} onChange={set('name')} data-testid="master-name" />)}
          {row2('Department', <select className="inv-in" value={f.departmentId} onChange={set('departmentId')} data-testid="master-dept"><option value="">Select</option>{db.departments.filter((d) => d.status !== 'Inactive').map((d) => <option key={d.id} value={d.id}>{String(d.name)}</option>)}</select>)}
          {row2('Fee (Rs.)', <input className="inv-in" type="number" min={0} value={f.fee} onChange={set('fee')} placeholder="e.g. 350" data-testid="master-fee" />)}
          {row2('Status', <select className="inv-in" value={f.status} onChange={set('status')}><option>Active</option><option>Inactive</option></select>)}
          <p className="evs-sub" style={{ marginTop: 6 }}>This fee is the General price. It is the same service and price list as Administration, and billing uses it.</p>
          <div className="flex justify-end gap-2" style={{ marginTop: 10 }}><button type="button" className="inv-act" onClick={onClose}>Cancel</button><button type="button" className="inv-top" onClick={save} data-testid="master-save">Save</button></div>
        </div>
      </div>
    </div>
  );
}
