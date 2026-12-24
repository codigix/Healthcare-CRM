"use client";

import React, { useEffect, useMemo, useState } from 'react';
import { CalendarPlus, Eraser, MousePointerClick, Search, X } from 'lucide-react';
import { useDb, type Row } from '@/data/db';
import { careStatus, fullName } from '@/data/receptionActions';
import { ageParts } from '@/features/reception/RegistrationForm';

const EMPTY = { reg: '', name: '', dob: '', mobile: '', suburb: '', member: '', serial: '', old: '' };
const norm = (s: any) => String(s ?? '').toLowerCase();
const digits = (s: any) => String(s ?? '').replace(/\D/g, '');
const ageText = (p: Row) => { const a = ageParts(p.dob); if (!a) return '-'; return `${a.y > 0 ? `${a.y}Y` : a.m > 0 ? `${a.m}M` : `${a.d}D`}/${String(p.gender || '?')[0]}`; };
const dobText = (d?: string) => (d ? d.split('-').reverse().join('/') : '');

/** "Registered Patient Search": filter the registered patients, see who is admitted, an emergency or deceased, and pick one. */
export default function RegisteredPatientSearch({ onClose, onSelect, onBook, inline = false }: { onClose?: () => void; onSelect: (p: Row) => void; onBook?: (p: Row) => void; inline?: boolean }) {
  const db = useDb();
  const [f, setF] = useState({ ...EMPTY }); const [applied, setApplied] = useState({ ...EMPTY });
  const [size, setSize] = useState(10); const [page, setPage] = useState(1);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !inline) onClose?.(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);

  const rows = useMemo(() => {
    const a = applied;
    return db.patients.filter((p) => (!a.reg || norm(p.uhid).includes(norm(a.reg))) && (!a.name || norm(fullName(p)).includes(norm(a.name))) && (!a.dob || p.dob === a.dob)
      && (!a.mobile || digits(p.phone).includes(digits(a.mobile))) && (!a.suburb || norm(p.suburb || p.city).includes(norm(a.suburb))) && (!a.member || norm(p.policyNumber).includes(norm(a.member)))
      && (!a.serial || norm(p.idProofNumber).includes(norm(a.serial))) && (!a.old || norm(p.mrn).includes(norm(a.old))))
      .sort((x, y) => String(y.registeredAt).localeCompare(String(x.registeredAt)) || String(y.uhid).localeCompare(String(x.uhid)));
  }, [db.patients, applied]);

  const pages = Math.max(1, Math.ceil(rows.length / size)); const cur = Math.min(page, pages); const shown = rows.slice((cur - 1) * size, cur * size);
  const first = Math.max(1, Math.min(cur - 4, pages - 9)); const nums = Array.from({ length: Math.min(10, pages) }, (_, i) => first + i);
  // Emergency patient: registered as Emergency, an Emergency visit today or still open, or admitted as an Emergency admission.
  const emergencyIds = useMemo(() => {
    const today = new Date().toLocaleDateString('en-CA');
    const ids = new Set<string>();
    for (const a of db.appointments) if (a.visitType === 'Emergency' && (a.date === today || ['Checked-in', 'In consultation'].includes(String(a.status))) && !['Cancelled', 'No-show'].includes(String(a.status))) ids.add(String(a.patientId));
    for (const a of db.admissions) if (a.status === 'Admitted' && a.admissionType === 'Emergency') ids.add(String(a.patientId));
    return ids;
  }, [db.appointments, db.admissions]);
  const flag = (p: Row): 'dead' | 'emergency' | 'admitted' | 'discharged' | '' => { const c = careStatus(db, p); return c.value === 'Deceased' ? 'dead' : (p.patientType === 'Emergency' || emergencyIds.has(p.id)) ? 'emergency' : c.value === 'Admitted' ? 'admitted' : c.value === 'Discharged' ? 'discharged' : ''; };
  const search = () => { setApplied({ ...f }); setPage(1); };
  const clear = () => { setF({ ...EMPTY }); setApplied({ ...EMPTY }); setPage(1); };
  const inp = (k: keyof typeof EMPTY, type = 'text') => <input type={type} value={f[k]} onChange={(e) => setF((x) => ({ ...x, [k]: e.target.value }))} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); search(); } }} data-testid={`rps-${k}`} />;

  return (
    <div className="fixed inset-0 z-[97] flex items-start justify-center bg-black/40 p-4 pt-10 overflow-auto" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.(); }} style={inline ? { position: 'static', display: 'block', background: 'none', padding: 0, overflow: 'visible' } : undefined}>
      <div role={inline ? undefined : 'dialog'} aria-label="Registered Patient Search" className="ecl ecl-rps" data-testid="rps" style={inline ? { width: '100%', maxWidth: 'none', boxShadow: 'none' } : undefined}>
        <div className="ecl-rps-head"><h2>Registered Patient Search</h2>{!inline && <button type="button" onClick={onClose} className="ecl-rps-close" aria-label="Close" data-testid="rps-close"><X size={14} strokeWidth={3} /></button>}</div>
        <div className="ecl-body" style={{ paddingTop: 14 }}>
          <div className="ecl-grid ecl-rps-grid">
            <div className="ecl-f"><label className="ecl-l">Reg. No.</label><div className="ecl-c">{inp('reg')}</div></div>
            <div className="ecl-f"><label className="ecl-l">Patient Name</label><div className="ecl-c">{inp('name')}</div></div>
            <div className="ecl-f"><label className="ecl-l">DOB</label><div className="ecl-c">{inp('dob', 'date')}</div></div>
            <div className="ecl-f"><label className="ecl-l">Mobile No.</label><div className="ecl-c">{inp('mobile')}</div></div>
            <div className="ecl-f"><label className="ecl-l">Surburb</label><div className="ecl-c">{inp('suburb')}</div></div>
            <div className="ecl-f"><label className="ecl-l">Membership No.</label><div className="ecl-c">{inp('member')}</div></div>
            <div className="ecl-f"><label className="ecl-l">Serial No.</label><div className="ecl-c">{inp('serial')}</div></div>
            <div className="ecl-f"><label className="ecl-l">Page size</label><div className="ecl-c"><select value={size} onChange={(e) => { setSize(Number(e.target.value)); setPage(1); }} data-testid="rps-size">{[10, 25, 50].map((n) => <option key={n} value={n}>{n}</option>)}</select></div></div>
          </div>
          <div className="flex items-center justify-between flex-wrap gap-3" style={{ margin: '12px 0 8px' }}>
            <div className="flex items-center gap-6 text-sm" data-testid="rps-legend">
              <span className="ecl-key"><i style={{ background: '#fff200' }} />Admitted Patient</span>
              <span className="ecl-key"><i style={{ background: '#ff4d3d' }} />Emergency Patient</span>
              <span className="ecl-key"><i style={{ background: '#3f9c8a' }} />Expired Patient</span>
              <span className="ecl-key"><i style={{ background: '#7ed957' }} />Discharged Patient</span>
            </div>
            <div className="flex gap-1.5"><button type="button" className="ecl-ibtn" style={{ width: 50 }} title="Search" onClick={search} data-testid="rps-search"><Search size={18} /></button><button type="button" className="ecl-ibtn" style={{ width: 50 }} title="Clear" onClick={clear} data-testid="rps-clear"><Eraser size={18} /></button></div>
          </div>
          <div style={{ overflowX: 'auto', border: '1px solid #cfd8e3' }}>
            <table className="ecl-ptable" data-testid="rps-table">
              <thead><tr>{['Reg. No.', 'Patient Name', 'Age/Gender', 'DOB', 'Mobile No.', 'Surburb', 'Membership No.', ''].map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
              <tbody>
                {shown.map((p) => { const fl = flag(p); return (
                  <tr key={p.id} data-patient={p.id} onDoubleClick={() => onSelect(p)}>
                    <td className={fl ? `ecl-flag-${fl}` : ''} data-flag={fl}>{p.uhid}</td>
                    <td>{fullName(p)}</td><td>{ageText(p)}</td><td>{dobText(p.dob)}</td><td>{p.phone}</td><td>{p.suburb || p.city || ''}</td>
                    <td>{p.policyNumber || ''}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{onBook && <button type="button" className="ecl-pick" title="Book an appointment" onClick={() => onBook(p)} data-testid={`rps-book-${p.uhid}`}><CalendarPlus size={18} /></button>}<button type="button" className="ecl-pick" title="Select this patient" onClick={() => onSelect(p)} data-testid={`rps-pick-${p.uhid}`}><MousePointerClick size={18} /></button></td>
                  </tr>); })}
                {!shown.length && <tr><td colSpan={8} style={{ textAlign: 'center', padding: '26px 0', color: '#7b8794' }}>No registered patient matches.</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between flex-wrap gap-2" style={{ marginTop: 12 }}>
            <span style={{ fontSize: 12, color: '#6b7480' }} data-testid="rps-count">{rows.length} patient{rows.length === 1 ? '' : 's'}</span>
            <div className="flex gap-1" data-testid="rps-pages">
              {nums.map((n) => <button key={n} type="button" className={`ecl-pg ${n === cur ? 'ecl-pg-on' : ''}`} onClick={() => setPage(n)}>{n}</button>)}
              {cur < pages && <button type="button" className="ecl-pg" onClick={() => setPage(cur + 1)} aria-label="Next page">&gt;</button>}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
