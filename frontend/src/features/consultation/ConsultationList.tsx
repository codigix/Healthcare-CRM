"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import { ClipboardList, Search } from 'lucide-react';
import { useAuthStore } from '@/lib/store';
import { useDb } from '@/data/db';
import { ageOf, dateTimeOf, fullName, patientOf, tokenLabel } from '@/data/receptionActions';
import { isActive } from '@/data/consultation';
import { todayStr } from '@/data/slots';
import { useMounted } from '@/features/admin/ui';
import { Pill } from '@/features/reception/parts';
import { myDoctorId } from '@/features/doctor/DoctorAppointments';

const card = 'bg-dark-secondary border border-gray-800 rounded-2xl';
const pretty = (s: string) => String(s).replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
const tone = (s: string) => (['CONSULTATION_COMPLETED', 'DISPENSED', 'Dispensed', 'Generated'].includes(s) ? 'Completed' : ['IN_CONSULTATION', 'EXAMINATION_COMPLETED', 'DIAGNOSIS_COMPLETED', 'Approved'].includes(s) ? 'In consultation' : s === 'Cancelled' ? 'Cancelled' : s === 'None' ? 'Registered' : 'Checked-in');
const NEXT: Record<string, string> = { IN_CONSULTATION: 'exam', EXAMINATION_COMPLETED: 'diagnosis', DIAGNOSIS_COMPLETED: 'prescription', PRESCRIPTION_DRAFT: 'prescription', PRESCRIPTION_APPROVED: 'pharmacy', PRESCRIPTION_GENERATED: 'pharmacy', SENT_TO_PHARMACY: 'pharmacy', PARTIALLY_DISPENSED: 'complete', DISPENSED: 'complete', CONSULTATION_COMPLETED: 'complete' };

/** Every consultation (encounter) of the signed-in doctor: where it stands, its prescription and the pharmacy, with Open or Resume. */
export default function ConsultationList() {
  const db = useDb();
  const mounted = useMounted();
  const user = useAuthStore((s) => s.user);
  const [q, setQ] = useState(''); const [view, setView] = useState<'all' | 'progress' | 'done'>('all'); const [date, setDate] = useState('');
  if (!mounted) return <div className="py-16 text-center text-sm text-gray-400">Loading...</div>;

  const t = todayStr();
  const mine = myDoctorId(db, user);
  const all = db.encounters.filter((e) => !mine || e.doctorId === mine).sort((a, b) => String(b.startedAt).localeCompare(String(a.startedAt)));
  const rows = all.map((e) => ({ e, p: patientOf(db, e.patientId), a: db.appointments.find((x) => x.id === e.appointmentId), rx: db.prescriptions.filter((r) => r.encounterId === e.id && r.status !== 'Cancelled')[0] || db.prescriptions.filter((r) => r.encounterId === e.id)[0] }));
  const list = rows.filter(({ e, p, rx }) => (view === 'all' || (view === 'progress' ? isActive(e) : !isActive(e))) && (!date || String(e.startedAt).slice(0, 10) === date)
    && (!q.trim() || `${fullName(p)} ${p?.uhid} ${e.encounterNo} ${rx?.rxNo || ''} ${(e.diagnoses || []).map((d: any) => d.name).join(' ')}`.toLowerCase().includes(q.trim().toLowerCase())));
  const tile = (label: string, value: number, note: string) => <div className={`${card} p-5`}><p className="text-sm text-gray-400">{label}</p><p className="text-3xl font-semibold text-white mt-3">{value}</p><p className="text-xs text-gray-500 mt-1">{note}</p></div>;

  return (
    <div className="space-y-6">
      <div><h1 className="text-2xl font-semibold text-white flex items-center gap-2"><ClipboardList size={24} className="text-blue-500" />Consultations</h1>
        <p className="text-sm text-gray-400 mt-1">{mine ? 'Every consultation you have started.' : 'Every consultation.'} Each one has an Encounter ID that connects the examination, diagnosis, prescription, PDF and pharmacy.</p></div>

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4" data-testid="consult-tiles">
        {tile('In progress', all.filter(isActive).length, 'open now, can be resumed')}
        {tile('Completed today', all.filter((e) => !isActive(e) && String(e.completedAt).slice(0, 10) === t).length, 'finished by you')}
        {tile('Prescription drafts', all.filter((e) => e.rxStatus === 'Draft').length, 'waiting for your approval')}
        {tile('With the pharmacy', all.filter((e) => ['Pending', 'Partially dispensed'].includes(e.pharmacyStatus)).length, 'not fully dispensed yet')}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="inline-flex p-1 rounded-2xl bg-gray-500/10 gap-1" role="tablist">{([['all', 'All', all.length], ['progress', 'In progress', all.filter(isActive).length], ['done', 'Completed', all.filter((e) => !isActive(e)).length]] as const).map(([k, l, n]) => <button key={k} role="tab" type="button" aria-selected={view === k} onClick={() => setView(k)} className={`px-4 py-2 text-sm font-medium rounded-xl whitespace-nowrap ${view === k ? 'wn-tab-on bg-[#1f3a5f] text-white' : 'text-gray-400'}`} data-testid={`consult-view-${k}`}>{l} ({n})</button>)}</div>
        <div className="relative"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search patient, UHID, ENC, Rx or diagnosis" className="pl-9 pr-3 py-2 w-80 text-sm" data-testid="consult-search" /></div>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="px-3 py-2 text-sm" aria-label="Started on" />
        {date && <button type="button" onClick={() => setDate('')} className="text-xs underline text-gray-500">All dates</button>}
        <span className="ml-auto text-xs text-gray-500">{list.length} consultation{list.length === 1 ? '' : 's'}</span>
      </div>

      <div className={`${card} overflow-hidden`}><div className="overflow-x-auto"><table className="w-full text-sm" data-testid="consult-table">
        <thead><tr className="text-left">{['Encounter', 'Started', 'Patient', 'Diagnosis', 'Consultation', 'Prescription', 'Pharmacy', ''].map((h, i) => <th key={i} className="px-4 py-3">{h}</th>)}</tr></thead>
        <tbody>{list.map(({ e, p, a, rx }) => (
          <tr key={e.id} className="border-b border-gray-800" data-enc={e.id}>
            <td className="px-4 py-3 font-medium text-white whitespace-nowrap">{e.encounterNo}{a && <span className="block text-xs text-gray-500 font-normal">{tokenLabel(a.tokenNo)} · {a.visitType}</span>}</td>
            <td className="px-4 py-3 whitespace-nowrap">{dateTimeOf(e.startedAt)}</td>
            <td className="px-4 py-3 min-w-[170px]"><Link href={`/front-office/profile/${e.patientId}`} className="text-white hover:underline">{fullName(p)}</Link><span className="block text-xs text-gray-500">{p?.uhid} · {p ? `${ageOf(p.dob)} / ${p.gender}` : ''}</span></td>
            <td className="px-4 py-3 min-w-[160px]">{(e.diagnoses || []).length ? (e.diagnoses || []).map((d: any) => d.name).join(', ') : <span className="text-gray-400">Not recorded</span>}</td>
            <td className="px-4 py-3"><Pill value={tone(e.status)} label={pretty(e.status)} /></td>
            <td className="px-4 py-3">{rx ? <><Pill value={tone(rx.status)} label={rx.status} /><span className="block text-xs text-gray-500 mt-0.5">{rx.rxNo || 'draft'}</span></> : <span className="text-gray-400">None</span>}</td>
            <td className="px-4 py-3"><Pill value={tone(e.pharmacyStatus)} label={e.pharmacyStatus === 'None' ? 'Not sent' : e.pharmacyStatus} /></td>
            <td className="px-4 py-3 text-right whitespace-nowrap"><Link href={`/doctor/consultation/workspace/${e.id}?step=${isActive(e) ? NEXT[e.status] || 'exam' : 'complete'}`} className={`inline-flex px-3 py-1.5 rounded-lg text-xs font-medium ${isActive(e) ? 'bg-[#1f3a5f] text-white wn-tab-on' : 'bg-[#a5f0ec] text-[#0e4f55]'}`} data-testid={`open-${e.encounterNo}`}>{isActive(e) ? 'Resume' : 'Open'}</Link></td>
          </tr>))}
          {!list.length && <tr><td colSpan={8} className="px-4 py-12 text-center text-gray-500">{all.length ? 'No consultation matches.' : 'No consultation yet. Start one from Today\'s Appointments when reception has checked a patient in.'}</td></tr>}
        </tbody></table></div></div>
    </div>
  );
}
