"use client";

import React, { useState } from 'react';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import { useAuthStore } from '@/lib/store';
import { useDb, update } from '@/data/db';
import { doctorsOf } from '@/data/receptionActions';
import { myDoctorId } from '@/features/doctor/DoctorAppointments';
import { Dialog } from '@/features/ipd/parts';
import { SearchSelect } from '@/features/reception/parts';

const BLUE = '#1f5fa8';
const btn = (bg: string, fg = '#fff'): React.CSSProperties => ({ background: bg, color: fg, border: `1px solid ${bg}`, padding: '5px 12px', fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer' });
const input: React.CSSProperties = { border: '1px solid #9db7d5', padding: '6px 8px', width: '100%', fontSize: 14, background: '#fff' };
const hasFee = (d: any) => d.consultationFee !== '' && d.consultationFee != null;

// Doctor module: consultation fee of doctors (same value as Doctor & Staff Master) with Add / Edit / Delete.
export default function DoctorFee() {
  const db = useDb();
  const user = useAuthStore((s) => s.user);
  const mine = myDoctorId(db, user as any);
  const doctors = doctorsOf(db) as any[];
  const rows = mine ? doctors.filter((d) => d.id === mine) : doctors;
  const [form, setForm] = useState<{ id: string; fee: string; isNew: boolean } | null>(null);
  const [del, setDel] = useState<any>(null);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');

  const openAdd = () => { setErr(''); setMsg(''); setForm({ id: mine || (rows.find((d) => !hasFee(d)) || rows[0])?.id || '', fee: '', isNew: true }); };
  const openEdit = (d: any) => { setErr(''); setMsg(''); setForm({ id: d.id, fee: hasFee(d) ? String(d.consultationFee) : '', isNew: false }); };
  const save = () => {
    if (!form) return;
    const n = Number(form.fee);
    if (!form.id) { setErr('Select a doctor.'); return; }
    if (form.fee.trim() === '' || !Number.isFinite(n) || n < 0) { setErr('Enter a valid fee amount.'); return; }
    update('staff', form.id, { consultationFee: n });
    setForm(null); setMsg('Consultation fee saved. New appointments will use it.');
  };
  const remove = () => { if (!del) return; update('staff', del.id, { consultationFee: '' }); setDel(null); setMsg('Consultation fee deleted.'); };

  return (
    <div className="evs">
      {msg && <div className="evs-note mb-3">{msg}</div>}
      <div className="flex justify-end mb-3">
        <button style={btn(BLUE)} onClick={openAdd} data-testid="fee-add"><Plus size={14} /> Add Consultation Fee</button>
      </div>
      <table className="evs-table w-full">
        <thead><tr><th style={{ width: 50 }}>#</th><th>Doctor</th><th>Specialisation</th><th>Consultation Fee (Rs.)</th><th style={{ width: 210 }}>Action</th></tr></thead>
        <tbody>
          {rows.map((d, i) => (
            <tr key={d.id}>
              <td>{i + 1}</td>
              <td>{d.name}</td>
              <td>{d.specialization || '-'}</td>
              <td>{hasFee(d) ? `Rs. ${d.consultationFee}` : 'Not set'}</td>
              <td>
                <span className="inline-flex gap-2">
                  <button style={btn('#1f8ee3')} onClick={() => openEdit(d)}><Pencil size={13} /> Edit</button>
                  <button style={{ ...btn('#d9363e'), opacity: hasFee(d) ? 1 : 0.45, cursor: hasFee(d) ? 'pointer' : 'not-allowed' }} disabled={!hasFee(d)} onClick={() => setDel(d)}><Trash2 size={13} /> Delete</button>
                </span>
              </td>
            </tr>
          ))}
          {rows.length === 0 && <tr><td colSpan={5}>No doctors found.</td></tr>}
        </tbody>
      </table>

      {form && (
        <Dialog title={form.isNew ? 'Add Consultation Fee' : 'Edit Consultation Fee'} onClose={() => setForm(null)} testid="fee-dialog" width={520} center>
          <div className="space-y-3">
            {err && <div className="evs-note" style={{ color: '#b42318' }}>{err}</div>}
            <label className="block text-sm">Doctor
              <SearchSelect value={form.id} disabled={!form.isNew || !!mine} placeholder="Search doctor…" testId="fee-doctor"
                options={rows.map((d) => ({ value: d.id, label: `${d.name}${d.specialization ? ` - ${d.specialization}` : ''}` }))}
                onChange={(v) => setForm({ ...form, id: v, fee: String(doctors.find((d) => d.id === v)?.consultationFee ?? '') })} />
            </label>
            <label className="block text-sm">Consultation Fee (Rs.)
              <input type="number" min={0} autoFocus style={input} value={form.fee} onChange={(e) => setForm({ ...form, fee: e.target.value })} />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button style={btn('#fff', '#1f5fa8')} onClick={() => setForm(null)}>Cancel</button>
              <button style={btn(BLUE)} onClick={save}>Save</button>
            </div>
          </div>
        </Dialog>
      )}

      {del && (
        <Dialog title="Delete Consultation Fee" onClose={() => setDel(null)} testid="fee-delete" width={460} center>
          <p className="text-sm mb-4">Delete the consultation fee of <b>{del.name}</b> (Rs. {del.consultationFee})? Existing appointments keep their amount.</p>
          <div className="flex justify-end gap-2">
            <button style={btn('#fff', '#1f5fa8')} onClick={() => setDel(null)}>Cancel</button>
            <button style={btn('#d9363e')} onClick={remove}>Delete</button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
