"use client";

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Eraser, Search } from 'lucide-react';
import { useAuthStore } from '@/lib/store';
import { useDb } from '@/data/db';
import { fullName, patientOf, staffName } from '@/data/receptionActions';
import { useMounted } from '@/features/admin/ui';
import { myDoctorId } from '@/features/doctor/DoctorAppointments';

const dmy = (d?: string) => (d ? String(d).slice(0, 10).split('-').reverse().join('/') : '');
const STATUS: Record<string, string> = { CONSULTATION_COMPLETED: 'Visit Complete', IN_CONSULTATION: 'In consultation' };

/** eClinic "Visit History": every visit the doctor has seen, newest first. */
export default function VisitHistoryPage() {
  const db = useDb(); const mounted = useMounted(); const user = useAuthStore((s) => s.user); const mine = myDoctorId(db, user);
  const [q, setQ] = useState(''); const [from, setFrom] = useState(''); const [to, setTo] = useState('');
  const rows = useMemo(() => db.encounters.filter((e) => !mine || e.doctorId === mine).sort((a, b) => String(b.startedAt).localeCompare(String(a.startedAt))), [db.encounters, mine]);
  if (!mounted) return <div className="py-16 text-center text-sm text-gray-400">Loading...</div>;
  const n = q.trim().toLowerCase();
  const shown = rows.filter((e) => { const p = patientOf(db, e.patientId); const d = String(e.startedAt).slice(0, 10); return (!n || `${p ? fullName(p) : ''} ${p?.uhid || ''} ${e.encounterNo}`.toLowerCase().includes(n)) && (!from || d >= from) && (!to || d <= to); });
  return (
    <div className="evd" data-testid="visit-history-page">
      <h1 className="evs-h1">Visit History</h1>
      <div className="evd-filter"><div className="evd-row">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Reg. No. or patient name" data-testid="vhp-q" style={{ width: 230 }} />
        <label>From</label><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} style={{ width: 150 }} /><label>To</label><input type="date" value={to} onChange={(e) => setTo(e.target.value)} style={{ width: 150 }} />
        <span className="flex gap-1.5 ml-auto"><button type="button" className="ecl-ibtn" style={{ width: 38, height: 28 }} title="Search"><Search size={15} /></button><button type="button" className="ecl-ibtn" style={{ width: 38, height: 28 }} title="Clear" onClick={() => { setQ(''); setFrom(''); setTo(''); }}><Eraser size={15} /></button></span></div></div>
      <div style={{ overflowX: 'auto' }}><table className="evs-table evd-table" data-testid="vhp-table"><thead><tr>{['SN', 'Visit No.', 'Visit Date', 'Reg. No.', 'Patient Name', 'Doctor Name', 'Diagnosis', 'Status', ''].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{shown.map((e, i) => { const p = patientOf(db, e.patientId); const a = db.appointments.find((x) => x.id === e.appointmentId); return <tr key={e.id}><td>{i + 1}</td><td>{a?.visitNo || e.encounterNo}</td><td>{dmy(e.startedAt)}</td><td>{p?.uhid}</td><td>{p ? fullName(p) : ''}</td><td>{staffName(db, e.doctorId)}</td><td>{(e.diagnoses || []).map((d: any) => d.name).join('; ')}</td><td>{STATUS[e.status] || 'Doctor Seen'}</td>
          <td><Link href={`/doctor/consultation/workspace/${e.id}`} className="evd-ack">Open</Link></td></tr>; })}
          {!shown.length && <tr><td colSpan={9} className="evs-none">No visit found.</td></tr>}</tbody></table></div>
    </div>
  );
}
