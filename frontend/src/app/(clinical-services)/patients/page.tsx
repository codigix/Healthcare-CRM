"use client";

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { BedDouble, CalendarCheck, Eye, Search, Stethoscope, Users } from 'lucide-react';
import { useAuthStore } from '@/lib/store';
import { useDb } from '@/data/db';
import { myDoctorId } from '@/features/doctor/DoctorAppointments';
import { ageOf, careStatus, fullName } from '@/data/receptionActions';
import { fmtDate } from '@/data/actions';
import { todayStr } from '@/data/slots';
import { GENDERS } from '@/data/lists';
import { useMounted } from '@/features/admin/ui';
import { Alert, Pill, SearchSelect } from '@/features/reception/parts';
import { doctorsOf } from '@/data/receptionActions';

const PAGE = 15;
const card = 'bg-dark-secondary border border-gray-800 rounded-2xl';

/** The signed-in doctor's own patients: everyone they have an appointment with or have admitted. Data comes from the hospital records saved in this browser. */
export default function AllPatientsPage() {
  const db = useDb();
  const mounted = useMounted();
  const user = useAuthStore((s) => s.user);
  const [q, setQ] = useState(''); const [gender, setGender] = useState(''); const [status, setStatus] = useState(''); const [page, setPage] = useState(1); const [view, setView] = useState<'all' | 'today' | 'returning'>('all'); const [pick, setPick] = useState('');
  const mine = myDoctorId(db, user);
  const doctorId = mine || pick;
  const doc = db.staff.find((s) => s.id === doctorId);
  const t = todayStr();

  const rows = useMemo(() => {
    if (!doctorId) return [];
    const mineAppts = db.appointments.filter((a) => a.doctorId === doctorId && a.status !== 'Cancelled');
    const ids = new Set<string>([...mineAppts.map((a) => a.patientId), ...db.admissions.filter((a) => a.doctorId === doctorId).map((a) => a.patientId)]);
    return db.patients.filter((p) => ids.has(p.id)).map((p) => {
      const visits = mineAppts.filter((a) => a.patientId === p.id).sort((a, b) => `${b.date}${b.time}`.localeCompare(`${a.date}${a.time}`));
      const done = visits.filter((a) => a.status === 'Completed');
      const admitted = db.admissions.filter((a) => a.patientId === p.id && a.doctorId === doctorId && a.status === 'Admitted').length;
      return { p, care: careStatus(db, p), last: done[0]?.date || '', visits: visits.length, admitted, todayMine: visits.some((a) => a.date === t && a.status !== 'No-show'), returning: done.length >= 1 && visits.length >= 2 };
    });
  }, [db, doctorId, t]);

  if (!mounted) return <div className="py-16 text-center text-sm text-gray-400">Loading...</div>;

  const needle = q.trim().toLowerCase();
  const list = rows.filter((r) => (!needle || `${fullName(r.p)} ${r.p.uhid} ${r.p.mrn} ${r.p.phone}`.toLowerCase().includes(needle)) && (!gender || r.p.gender === gender) && (!status || r.care.value === status) && (view === 'all' || (view === 'today' ? r.todayMine : r.returning)))
    .sort((a, b) => Number(b.todayMine) - Number(a.todayMine) || b.last.localeCompare(a.last) || String(b.p.registeredAt).localeCompare(String(a.p.registeredAt)));
  const pages = Math.max(1, Math.ceil(list.length / PAGE)); const cur = Math.min(page, pages); const shown = list.slice((cur - 1) * PAGE, cur * PAGE);
  const statuses = Array.from(new Set(rows.map((r) => r.care.value)));
  const tile = (icon: any, label: string, value: number, note: string) => { const Icon = icon; return <div className={`${card} p-5`}><div className="flex items-center gap-2 text-sm text-gray-400"><Icon size={16} />{label}</div><p className="text-3xl font-semibold text-white mt-3">{value}</p><p className="text-xs text-gray-500 mt-1">{note}</p></div>; };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-2xl font-semibold text-white flex items-center gap-2"><Users size={24} className="text-blue-500" />All Patients</h1>
        <p className="text-sm text-gray-400 mt-1">{doc ? `Patients of ${doc.name}: everyone you have an appointment with or have admitted. Other doctors' patients are not shown.` : 'Choose a doctor to see their patients.'}</p></div>
        {!mine && <div className="w-64"><SearchSelect value={pick} onChange={(v) => { setPick(v); setPage(1); }} placeholder="Select doctor" testId="pick-doctor" options={doctorsOf(db).map((d) => ({ value: d.id, label: d.name }))} /></div>}</div>
      {!doctorId && <Alert kind="info">This login is not linked to a doctor in Staff master. Pick a doctor above, or ask the administrator to link it.</Alert>}

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4" data-testid="patient-tiles">
        {tile(Users, 'My patients', rows.length, 'seen, booked or admitted under you')}
        {tile(CalendarCheck, 'Visits today', rows.filter((r) => r.todayMine).length, 'your appointments today')}
        {tile(BedDouble, 'Admitted under you', rows.filter((r) => r.admitted > 0).length, 'currently in wards')}
        {tile(Stethoscope, 'Returning patients', rows.filter((r) => r.returning).length, 'came back to you')}
      </div>

      <div className="inline-flex max-w-full overflow-x-auto p-1 rounded-2xl bg-gray-500/10 gap-1" role="tablist">
        {([['all', 'All patients', rows.length], ['today', "Today's patients", rows.filter((r) => r.todayMine).length], ['returning', 'Returning patients', rows.filter((r) => r.returning).length]] as const).map(([k, l, n]) => (
          <button key={k} role="tab" type="button" aria-selected={view === k} onClick={() => { setView(k); setPage(1); }} className={`px-4 py-2 text-sm font-medium rounded-xl whitespace-nowrap ${view === k ? 'wn-tab-on bg-[#1f3a5f] text-white' : 'text-gray-400'}`} data-testid={`view-${k}`}>{l} ({n})</button>))}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Search name, UHID, MRN or mobile" className="pl-9 pr-3 py-2 w-72 text-sm" data-testid="patient-search" /></div>
        <select value={gender} onChange={(e) => { setGender(e.target.value); setPage(1); }} className="px-3 py-2 text-sm"><option value="">All genders</option>{GENDERS.map((g) => <option key={g}>{g}</option>)}</select>
        <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className="px-3 py-2 text-sm"><option value="">All statuses</option>{statuses.map((s) => <option key={s}>{s}</option>)}</select>
        <span className="ml-auto text-xs text-gray-500">{list.length} patient{list.length === 1 ? '' : 's'}</span>
      </div>

      <div className={`${card} overflow-hidden`}>
        <div className="overflow-x-auto"><table className="w-full text-sm" data-testid="patients-table">
          <thead><tr className="text-left">{['', 'UHID', 'Patient', 'Age / sex', 'Blood', 'Mobile', 'Current status', 'Last visit', 'Visits', ''].map((h, i) => <th key={i} className="px-4 py-3">{h}</th>)}</tr></thead>
          <tbody>
            {shown.map(({ p, care, last, visits }) => (
              <tr key={p.id} className="border-b border-gray-800">
                <td className="px-4 py-3">{p.photo ? <img src={p.photo} alt="" className="w-9 h-9 rounded-full object-cover" /> : <span className="w-9 h-9 rounded-full bg-[#a5f0ec] text-[#0e4f55] text-xs font-semibold flex items-center justify-center">{[p.firstName, p.lastName].map((n: string) => (n || '')[0]).join('').toUpperCase()}</span>}</td>
                <td className="px-4 py-3 font-medium text-white whitespace-nowrap">{p.uhid}</td>
                <td className="px-4 py-3 text-white min-w-[160px]">{fullName(p)}</td>
                <td className="px-4 py-3 whitespace-nowrap">{ageOf(p.dob)} / {p.gender}</td>
                <td className="px-4 py-3">{p.bloodGroup || '-'}</td>
                <td className="px-4 py-3 whitespace-nowrap">{p.phone}</td>
                <td className="px-4 py-3"><Pill value={care.value} />{care.detail && <span className="block text-xs text-gray-500 mt-0.5">{care.detail}</span>}</td>
                <td className="px-4 py-3">{last ? fmtDate(last) : '-'}</td>
                <td className="px-4 py-3">{visits}</td>
                <td className="px-4 py-3 text-right"><Link href={`/front-office/profile/${p.id}`} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#a5f0ec] text-[#0e4f55]" data-testid={`view-${p.uhid}`}><Eye size={13} /> View</Link></td>
              </tr>
            ))}
            {!shown.length && <tr><td colSpan={10} className="px-4 py-10 text-center text-gray-500">{rows.length ? 'No patient matches.' : doctorId ? 'No patient has been booked or admitted with you yet. Reception books patients with you from Appointment Booking.' : 'Select a doctor first.'}</td></tr>}
          </tbody>
        </table></div>
        <div className="flex items-center justify-between px-4 py-3 text-xs text-gray-500">
          <span>Showing {list.length ? (cur - 1) * PAGE + 1 : 0} to {Math.min(cur * PAGE, list.length)} of {list.length}</span>
          <div className="flex items-center gap-2"><button type="button" disabled={cur <= 1} onClick={() => setPage(cur - 1)} className="px-3 py-1.5 rounded-lg border border-gray-700 disabled:opacity-40">Previous</button><span>Page {cur} of {pages}</span><button type="button" disabled={cur >= pages} onClick={() => setPage(cur + 1)} className="px-3 py-1.5 rounded-lg border border-gray-700 disabled:opacity-40">Next</button></div>
        </div>
      </div>
    </div>
  );
}
