"use client";

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { BedDouble, CalendarCheck, Eye, Search, Stethoscope, Users } from 'lucide-react';
import { useAuthStore } from '@/lib/store';
import { useDb } from '@/data/db';
import { ageOf, careStatus, fullName } from '@/data/receptionActions';
import { fmtDate } from '@/data/actions';
import { todayStr } from '@/data/slots';
import { GENDERS } from '@/data/lists';
import { useMounted } from '@/features/admin/ui';
import { Pill } from '@/features/reception/parts';

const PAGE = 15;
const card = 'bg-dark-secondary border border-gray-800 rounded-2xl';

/** Every registered patient, for the signed-in doctor. Data comes from the hospital records saved in this browser. */
export default function AllPatientsPage() {
  const db = useDb();
  const mounted = useMounted();
  const user = useAuthStore((s) => s.user);
  const [q, setQ] = useState(''); const [gender, setGender] = useState(''); const [status, setStatus] = useState(''); const [mine, setMine] = useState(false); const [page, setPage] = useState(1);
  const doctorId = user?.doctorId || '';
  const t = todayStr();

  const rows = useMemo(() => db.patients.map((p) => {
    const visits = db.appointments.filter((a) => a.patientId === p.id).sort((a, b) => `${b.date}${b.time}`.localeCompare(`${a.date}${a.time}`));
    const done = visits.filter((a) => a.status === 'Completed');
    const withMe = doctorId ? db.appointments.filter((a) => a.patientId === p.id && a.doctorId === doctorId).length + db.admissions.filter((a) => a.patientId === p.id && a.doctorId === doctorId).length : 0;
    return { p, care: careStatus(db, p), last: done[0]?.date || '', visits: visits.length, withMe };
  }), [db, doctorId]);

  if (!mounted) return <div className="py-16 text-center text-sm text-gray-400">Loading...</div>;

  const needle = q.trim().toLowerCase();
  const list = rows.filter((r) => (!needle || `${fullName(r.p)} ${r.p.uhid} ${r.p.mrn} ${r.p.phone}`.toLowerCase().includes(needle)) && (!gender || r.p.gender === gender) && (!status || r.care.value === status) && (!mine || r.withMe > 0))
    .sort((a, b) => String(b.p.registeredAt).localeCompare(String(a.p.registeredAt)));
  const pages = Math.max(1, Math.ceil(list.length / PAGE)); const cur = Math.min(page, pages); const shown = list.slice((cur - 1) * PAGE, cur * PAGE);
  const statuses = Array.from(new Set(rows.map((r) => r.care.value)));
  const tile = (icon: any, label: string, value: number, note: string) => { const Icon = icon; return <div className={`${card} p-5`}><div className="flex items-center gap-2 text-sm text-gray-400"><Icon size={16} />{label}</div><p className="text-3xl font-semibold text-white mt-3">{value}</p><p className="text-xs text-gray-500 mt-1">{note}</p></div>; };

  return (
    <div className="space-y-6">
      <div><h1 className="text-2xl font-semibold text-white flex items-center gap-2"><Users size={24} className="text-blue-500" />All Patients</h1>
        <p className="text-sm text-gray-400 mt-1">Every registered patient in the hospital. Open a profile to see history, documents and admissions.</p></div>

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4" data-testid="patient-tiles">
        {tile(Users, 'Registered patients', db.patients.length, `${db.patients.filter((p) => String(p.registeredAt).slice(0, 10) === t).length} registered today`)}
        {tile(CalendarCheck, 'Visits today', db.appointments.filter((a) => a.date === t && !['Cancelled', 'No-show'].includes(a.status)).length, 'across all doctors')}
        {tile(BedDouble, 'Admitted now', db.admissions.filter((a) => a.status === 'Admitted').length, 'in wards')}
        {tile(Stethoscope, doctorId ? 'My patients' : 'With a visit', doctorId ? rows.filter((r) => r.withMe > 0).length : rows.filter((r) => r.visits > 0).length, doctorId ? 'seen or admitted under you' : 'at least one appointment')}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Search name, UHID, MRN or mobile" className="pl-9 pr-3 py-2 w-72 text-sm" data-testid="patient-search" /></div>
        <select value={gender} onChange={(e) => { setGender(e.target.value); setPage(1); }} className="px-3 py-2 text-sm"><option value="">All genders</option>{GENDERS.map((g) => <option key={g}>{g}</option>)}</select>
        <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className="px-3 py-2 text-sm"><option value="">All statuses</option>{statuses.map((s) => <option key={s}>{s}</option>)}</select>
        {doctorId && <label className="flex items-center gap-2 text-sm text-gray-300"><input type="checkbox" checked={mine} onChange={(e) => { setMine(e.target.checked); setPage(1); }} data-testid="mine-only" /> Only my patients</label>}
        <span className="ml-auto text-xs text-gray-500">{list.length} patient{list.length === 1 ? '' : 's'}</span>
      </div>

      <div className={`${card} overflow-hidden`}>
        <div className="overflow-x-auto"><table className="w-full text-sm" data-testid="patients-table">
          <thead><tr className="text-left">{['', 'UHID', 'Patient', 'Age / sex', 'Blood', 'Mobile', 'Current status', 'Last visit', 'Visits', ''].map((h, i) => <th key={i} className="px-4 py-3">{h}</th>)}</tr></thead>
          <tbody>
            {shown.map(({ p, care, last, visits }) => (
              <tr key={p.id} className="border-b border-gray-800">
                <td className="px-4 py-3">{p.photo ? <img src={p.photo} alt="" className="w-9 h-9 rounded-full object-cover" /> : <span className="w-9 h-9 rounded-full bg-[#a5f0ec] text-[#0e4f55] text-xs font-semibold flex items-center justify-center">{[p.firstName, p.lastName].map((n: string) => (n || '')[0]).join('').toUpperCase()}</span>}</td>
                <td className="px-4 py-3 font-medium text-white">{p.uhid}</td>
                <td className="px-4 py-3 text-white">{fullName(p)}</td>
                <td className="px-4 py-3">{ageOf(p.dob)} / {p.gender}</td>
                <td className="px-4 py-3">{p.bloodGroup || '-'}</td>
                <td className="px-4 py-3">{p.phone}</td>
                <td className="px-4 py-3"><Pill value={care.value} />{care.detail && <span className="block text-xs text-gray-500 mt-0.5">{care.detail}</span>}</td>
                <td className="px-4 py-3">{last ? fmtDate(last) : '-'}</td>
                <td className="px-4 py-3">{visits}</td>
                <td className="px-4 py-3 text-right"><Link href={`/front-office/profile/${p.id}`} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#a5f0ec] text-[#0e4f55]" data-testid={`view-${p.uhid}`}><Eye size={13} /> View</Link></td>
              </tr>
            ))}
            {!shown.length && <tr><td colSpan={10} className="px-4 py-10 text-center text-gray-500">{db.patients.length ? 'No patient matches.' : 'No patients are registered yet.'}</td></tr>}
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
