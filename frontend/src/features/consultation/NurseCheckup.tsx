'use client';
import React, { useState } from 'react';
import { Save } from 'lucide-react';
import { useDb, DbError } from '@/data/db';
import { ageOf, fullName, patientOf } from '@/data/receptionActions';
import { saveNurseVitals } from '@/data/consultation';
import { Dialog } from '@/features/ipd/parts';

const Line = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div style={{ display: 'grid', gridTemplateColumns: '170px 1fr', alignItems: 'start', columnGap: 12, marginBottom: 12 }}>
    <span style={{ fontSize: 13, paddingTop: 7, color: '#334155' }}>{label}</span><div style={{ minWidth: 0 }}>{children}</div>
  </div>
);

/** Nurse checkup pop-up (like the doctor's Quick Checkup): vitals + a note, saved against the visit. */
export default function NurseCheckup({ appointmentId, nurseName, onClose, onSaved }: { appointmentId: string; nurseName: string; onClose: () => void; onSaved: (msg: string) => void }) {
  const db = useDb(); const a = db.appointments.find((x) => x.id === appointmentId); const p = a ? patientOf(db, a.patientId) : null;
  const old: any = db.vitals.find((v) => v.appointmentId === appointmentId) || {};
  const [sys, dia] = String(old.bp || '').split('/');
  const [f, setF] = useState({ sys: sys || '', dia: dia || '', temperature: String(old.temperature ?? ''), pulse: String(old.pulse ?? ''), spo2: String(old.spo2 ?? ''), weight: String(old.weight ?? ''), height: String(old.height ?? ''), comments: String(old.comments ?? '') });
  const [err, setErr] = useState('');
  const set = (k: string, v: string) => setF((x) => ({ ...x, [k]: v }));
  const num = (k: 'temperature' | 'pulse' | 'spo2' | 'weight' | 'height', label: string, unit: string) => (
    <Line label={`${label} (${unit})`}><input type="number" inputMode="decimal" value={f[k]} onChange={(e) => set(k, e.target.value)} data-testid={`nc-${k}`} style={{ width: 160 }} /></Line>
  );
  const save = () => {
    if ((f.sys && !f.dia) || (!f.sys && f.dia)) return setErr('Enter both blood pressure values (top and bottom).');
    try {
      saveNurseVitals(appointmentId, { bp: f.sys && f.dia ? `${f.sys}/${f.dia}` : '', pulse: f.pulse, temperature: f.temperature, spo2: f.spo2, respiratoryRate: String(old.respiratoryRate ?? ''), weight: f.weight, height: f.height, comments: f.comments } as any, nurseName);
      onSaved('Nurse checkup saved. The patient is ready for the doctor.');
    } catch (e) { setErr(e instanceof DbError ? e.message : 'Could not save the checkup.'); }
  };
  return (
    <Dialog title={`Nurse Checkup${p ? ` — ${fullName(p)}` : ''}`} onClose={onClose} testid="nurse-checkup" width={720} center>
      <div style={{ padding: 4 }}>
        {p && <p style={{ fontSize: 13, color: '#64748b', marginBottom: 14 }}>UHID {p.uhid} · {ageOf(p.dob)} · {p.gender}</p>}
        {err && <div className="evs-err" style={{ marginBottom: 10, color: '#b91c1c', fontSize: 13 }}>{err}</div>}
        <Line label="Blood Pressure (mmHg)"><span className="flex items-center gap-2"><input type="number" placeholder="Top" value={f.sys} onChange={(e) => set('sys', e.target.value)} data-testid="nc-sys" style={{ width: 80 }} />/<input type="number" placeholder="Bottom" value={f.dia} onChange={(e) => set('dia', e.target.value)} data-testid="nc-dia" style={{ width: 80 }} /></span></Line>
        {num('temperature', 'Temperature', '°F')}
        {num('pulse', 'Pulse', 'per min')}
        {num('spo2', 'SpO2', '%')}
        {num('weight', 'Weight', 'kg')}
        {num('height', 'Height', 'cm')}
        <Line label="Nurse notes"><textarea rows={3} value={f.comments} onChange={(e) => set('comments', e.target.value)} data-testid="nc-notes" style={{ width: '100%' }} /></Line>
        <div style={{ textAlign: 'right', marginTop: 8 }}><button type="button" className="ecl-ibtn evs-save" onClick={save} data-testid="nc-save"><Save size={16} /><span>Save Checkup</span></button></div>
      </div>
    </Dialog>
  );
}
