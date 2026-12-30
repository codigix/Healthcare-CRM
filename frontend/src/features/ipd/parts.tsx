"use client";

import React from 'react';
import Link from 'next/link';
import { X } from 'lucide-react';
import { useAuthStore } from '@/lib/store';
import { DbError, type Db, type Row } from '@/data/db';
import { dateTimeOf, deptName, fullName, patientOf, staffName } from '@/data/receptionActions';
import { admissionNoOf, allBeds, bedInfo, billEstimate, losDays, occupantOf } from '@/data/ipd';
import { ErBadge } from '@/features/common/ErBadge';
import { SearchSelect } from '@/features/reception/parts';

export const useIpdUser = () => useAuthStore((s) => s.user) as { name?: string; role?: string; department?: string } | null;
export const errText = (e: unknown) => (e instanceof DbError ? e.message : e instanceof Error ? e.message : 'Something went wrong. Please try again.');
export const ageOf = (dob?: string) => { if (!dob) return ''; const d = new Date(dob); const n = new Date(); let y = n.getFullYear() - d.getFullYear(); if (n < new Date(n.getFullYear(), d.getMonth(), d.getDate())) y--; return `${y} y`; };
export const money = (n: any) => (n === '' || n === undefined || n === null ? '-' : `Rs. ${Number(n).toLocaleString('en-IN')}`);
export const fmtD = (iso?: string) => (iso ? new Date(iso.length === 10 ? `${iso}T00:00:00` : iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '-');

/** Page frame in the eClinic style: blue info strip, optional one-line tabs, then the body. */
export function IpdPage({ title, testid, info, tabs, tab, onTab, children }: { title: string; testid: string; info?: React.ReactNode; tabs?: [string, string][]; tab?: string; onTab?: (k: string) => void; children: React.ReactNode }) {
  return (
    <div className="evs" data-testid={testid}>
      <h1 className="evs-h1">{title}</h1>
      <div className="evs-info"><span style={{ marginRight: 'auto', fontWeight: 700, fontSize: 13 }}>In-Patient Management · {title}</span>{info}</div>
      {tabs && <div className="evs-tabs" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }} role="tablist">
        {tabs.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={tab === k} className={`evs-tab ${tab === k ? 'on' : ''}`} style={{ whiteSpace: 'nowrap' }} onClick={() => onTab?.(k)} data-testid={`${testid}-tab-${k}`}>{l}</button>)}
      </div>}
      {children}
    </div>
  );
}
export const Stat = ({ label, value, color }: { label: string; value: React.ReactNode; color: string }) => <span style={{ borderLeft: `4px solid ${color}`, paddingLeft: 8 }}>{label}: <b>{value}</b></span>;
export const Note = ({ msg, testid }: { msg: { t: string; bad?: boolean } | null; testid: string }) => (msg ? <p className={`evs-note ${msg.bad ? 'bad' : 'ok'}`} role={msg.bad ? 'alert' : 'status'} data-testid={`${testid}-${msg.bad ? 'error' : 'ok'}`}>{msg.t}</p> : null);
export const F = ({ label, req, children, wide }: { label: string; req?: boolean; children: React.ReactNode; wide?: boolean }) => (
  <label className="evs-f" style={wide ? { gridColumn: '1 / -1' } : undefined}><span>{label}{req && <b style={{ color: '#c62828' }}> *</b>}</span><div>{children}</div></label>
);
export const Btn = ({ children, onClick, color, testid, disabled, title, small }: { children: React.ReactNode; onClick: () => void; color?: string; testid?: string; disabled?: boolean; title?: string; small?: boolean }) => (
  <button type="button" className="ecl-ibtn evs-save" style={{ background: color, opacity: disabled ? 0.45 : 1, ...(small ? { height: 26, fontSize: 11.5 } : {}) }} onClick={onClick} disabled={disabled} title={title} data-testid={testid}>{children}</button>
);
export const Section = ({ title, children, right }: { title: string; children: React.ReactNode; right?: React.ReactNode }) => (
  <div style={{ marginBottom: 12 }}><h4 className="flex items-center justify-between" style={{ fontSize: 13, fontWeight: 700, color: '#0d3b6e', borderBottom: '2px solid #bad7f2', padding: '4px 0', margin: '8px 0 10px' }}><span>{title}</span>{right}</h4>{children}</div>
);

export function Dialog({ title, onClose, testid, width = 820, center = false, children }: { title: string; onClose: () => void; testid: string; width?: number; center?: boolean; children: React.ReactNode }) {
  return (
    <div className={`fixed inset-0 z-[95] flex items-start ${center ? '' : 'pt-10'} justify-center bg-black/40 p-4 overflow-auto`} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-label={title} className={`ecl ecl-opv ${center ? 'my-auto max-h-full flex flex-col' : ''}`} style={{ width, maxWidth: '100%' }} data-testid={testid}>
        <div className="ecl-rps-head"><h2 style={{ fontSize: 14 }}>{title}</h2><button type="button" onClick={onClose} className="ecl-rps-close" aria-label="Close" data-testid={`${testid}-close`}><X size={14} strokeWidth={3} /></button></div>
        <div className="evs evs-panel" style={{ margin: 0, minHeight: 0, padding: '12px 16px 16px', border: 0, overflowY: center ? 'auto' : undefined }}>{children}</div>
      </div>
    </div>
  );
}

/** Search an admission by admission number, patient name or UHID. */
export function AdmissionPicker({ db, value, onChange, status, testid, placeholder }: { db: Db; value: string; onChange: (id: string) => void; status: 'Admitted' | 'Discharged'; testid: string; placeholder?: string }) {
  const opts = db.admissions.filter((a) => a.status === status).sort((a, b) => String(b.admittedAt).localeCompare(String(a.admittedAt)))
    .map((a) => { const p = patientOf(db, a.patientId); return { value: a.id, label: `${admissionNoOf(a)} · ${fullName(p)} · ${p?.uhid || ''} · ${a.bedNumber}` }; });
  return <div style={{ width: 460 }}><SearchSelect value={value} onChange={onChange} options={opts} placeholder={placeholder || 'Search admission no., patient name or UHID'} testId={testid} /></div>;
}

/** The patient and admission facts shown at the top of transfer and discharge. */
export function AdmissionCard({ db, a }: { db: Db; a: Row }) {
  const p = patientOf(db, a.patientId); const b = bedInfo(db, a.bedId);
  const cell = (k: string, v: React.ReactNode) => <div className="evs-f" style={{ marginBottom: 4 }}><span>{k}</span><b style={{ fontWeight: 600 }}>{v || '-'}</b></div>;
  return (
    <div style={{ background: '#f5f8fc', border: '1px solid #cfd8e3', padding: '10px 14px', marginBottom: 12 }} data-testid="adm-card">
      <div className="evs-grid3">
        {cell('Admission No.', admissionNoOf(a))}{cell('Patient', <><Link href={`/front-office/profile/${a.patientId}`} className="evs-link" style={{ fontSize: 12.5 }}>{fullName(p)}</Link><ErBadge db={db} patientId={a.patientId} block={false} /></>)}{cell('UHID / Reg. No.', p?.uhid)}
        {cell('Age / Gender', `${ageOf(p?.dob)} / ${p?.gender || '-'}`)}{cell('Admitted', dateTimeOf(a.admittedAt))}{cell('Stay', `${losDays(a)} day(s)`)}
        {cell('Ward / Bed', `${b?.ward?.name || a.wardName || '-'} / ${a.bedNumber}`)}{cell('Floor', b?.floor?.name)}{cell('Bed category', b?.category || a.bedCategory)}
        {cell('Doctor', staffName(db, a.doctorId))}{cell('Department', deptName(db, a.departmentId))}{cell('Payer / Billing', `${a.payer || p?.payer || '-'} / ${a.billingCategory || '-'}`)}
        {cell('Diagnosis', a.diagnosis)}{cell('Kin', a.kinName ? `${a.kinName}${a.kinMobile ? `, ${a.kinMobile}` : ''}` : p?.emergencyName)}{cell('Room charges so far', money(billEstimate(db, a)))}
      </div>
    </div>
  );
}

/** Floor -> ward -> bed category -> bed. Lists only beds that can take a patient (Available, or Reserved with the note shown). */
export function BedPicker({ db, value, onChange, exclude, testid, preferWardType }: { db: Db; value: string; onChange: (id: string) => void; exclude?: string; testid: string; preferWardType?: string }) {
  const [floor, setFloor] = React.useState(''); const [ward, setWard] = React.useState(''); const [cat, setCat] = React.useState('');
  const beds = allBeds(db).filter((i) => i.bed.id !== exclude);
  const free = beds.filter((i) => ['Available', 'Reserved'].includes(String(i.bed.status)) && !occupantOf(db, i.bed.id));
  // Optional: preselect the first ward of this type that has a free bed (e.g. ICU for an Emergency ICU request). Only when nothing is chosen yet.
  React.useEffect(() => {
    if (!preferWardType || ward || value) return;
    const hit = free.find((i) => String(i.ward?.wardType || '').toLowerCase() === preferWardType.toLowerCase());
    if (hit?.ward) { setFloor(hit.floor?.id || ''); setWard(hit.ward.id); }
  }, [preferWardType]); // eslint-disable-line react-hooks/exhaustive-deps
  // every active ward of Ward & Room Management is listed, also one without beds yet (its bed list then says no free bed)
  const activeWards = db.wards.filter((w) => String(w.status || 'Active') !== 'Inactive');
  const floorIds = new Set([...activeWards.map((w) => String(w.floorId || '')), ...beds.map((i) => String(i.floor?.id || ''))].filter(Boolean));
  const floors = db.floors.filter((f) => floorIds.has(f.id)).sort((a, b) => Number(a.floorNumber) - Number(b.floorNumber));
  const wards = activeWards.filter((w) => !floor || w.floorId === floor);
  const bedsIn = (wid: string) => free.filter((i) => i.ward?.id === wid).length;
  const cats = [...new Set(beds.filter((i) => (!floor || i.floor?.id === floor) && (!ward || i.ward?.id === ward)).map((i) => i.category).filter(Boolean))];
  const list = free.filter((i) => (!floor || i.floor?.id === floor) && (!ward || i.ward?.id === ward) && (!cat || i.category === cat));
  const sel = bedInfo(db, value);
  return (
    <div className="evs-grid2" data-testid={testid}>
      <F label="Floor"><select value={floor} onChange={(e) => { setFloor(e.target.value); setWard(''); onChange(''); }} data-testid={`${testid}-floor`}><option value="">All floors</option>{floors.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select></F>
      <F label="Ward"><select value={ward} onChange={(e) => { setWard(e.target.value); onChange(''); }} data-testid={`${testid}-ward`}><option value="">All wards</option>{wards.map((w) => <option key={w.id} value={w.id}>{w.name} ({w.wardType}) · {bedsIn(w.id)} free</option>)}</select></F>
      <F label="Bed category"><select value={cat} onChange={(e) => { setCat(e.target.value); onChange(''); }} data-testid={`${testid}-cat`}><option value="">All categories</option>{cats.map((c) => <option key={c}>{c}</option>)}</select></F>
      <F label="Bed No." req><select value={value} onChange={(e) => onChange(e.target.value)} data-testid={`${testid}-bed`}><option value="">{list.length ? `Select (${list.length} free)` : 'No free bed for this choice'}</option>
        {list.map((i) => <option key={i.bed.id} value={i.bed.id}>{i.bed.bedNumber} · {i.ward?.name} · {i.category} · Rs. {i.price}/day{i.bed.status === 'Reserved' ? ` · RESERVED: ${i.bed.reservedFor || ''}` : ''}</option>)}</select>
        {sel && <div className="evs-sub" style={{ marginTop: 3 }}>{sel.floor?.name} · {sel.ward?.name} · room {sel.room?.roomNumber} · {sel.category} · Rs. {sel.price}/day{sel.bed.status === 'Reserved' ? ` · reserved for ${sel.bed.reservedFor}` : ''}</div>}</F>
    </div>
  );
}
