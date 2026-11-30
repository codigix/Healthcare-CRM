"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import { CalendarCheck, CheckCircle2, ChevronLeft, ChevronRight, Clock, PlayCircle, Stethoscope, Users, XCircle } from 'lucide-react';
import { useAuthStore } from '@/lib/store';
import { useDb, type Db, type Row } from '@/data/db';
import { useRouter } from 'next/navigation';
import { doctorsOf, fullName, patientOf, queueOrder, tokenLabel } from '@/data/receptionActions';
import { encounterForAppointment, startConsultation } from '@/data/consultation';
import { addDays, todayStr } from '@/data/slots';
import { fmtDate } from '@/data/actions';
import { useMounted } from '@/features/admin/ui';
import { Alert, Pill, SearchSelect, SmallBtn, errMsg } from '@/features/reception/parts';

const card = 'bg-dark-secondary border border-gray-800 rounded-2xl';
const nice = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

/** The doctor record of the signed-in user: set when the login was created in Staff master, else matched by name. */
export function myDoctorId(db: Db, user?: { doctorId?: string; name?: string } | null): string {
  if (!user) return '';
  if (user.doctorId && db.staff.some((s) => s.id === user.doctorId)) return user.doctorId;
  return doctorsOf(db).find((d) => d.name.trim().toLowerCase() === String(user.name || '').trim().toLowerCase())?.id || '';
}

/** Appointments reception has booked for the signed-in doctor. 'today' lets the doctor call the next patient and finish visits. */
export default function DoctorAppointments({ mode: initialMode }: { mode: 'today' | 'upcoming' }) {
  const [mode, setMode] = useState<'today' | 'upcoming'>(initialMode);
  const db = useDb();
  const mounted = useMounted();
  const user = useAuthStore((s) => s.user);
  const [date, setDate] = useState('');
  const switchMode = (m: 'today' | 'upcoming') => { setMode(m); setDate(''); setStatus(''); };
  const [status, setStatus] = useState('');
  const [pickDoctor, setPickDoctor] = useState('');
  const [msg, setMsg] = useState<{ k: 'ok' | 'err'; t: string } | null>(null);
  const router = useRouter();
  if (!mounted) return <div className="py-16 text-center text-sm text-gray-400">Loading...</div>;

  const today = todayStr();
  const mine = myDoctorId(db, user);
  const doctorId = mine || pickDoctor;
  const day = mode === 'today' ? (date || today) : '';
  const isToday = day === today;
  const shift = (n: number) => setDate(addDays(day, n));

  const base = db.appointments.filter((a) => (!doctorId || a.doctorId === doctorId));
  const list = (mode === 'today' ? base.filter((a) => a.date === day) : base.filter((a) => a.date > today && (!date || a.date === date)))
    .filter((a) => !status || a.status === status)
    .sort((a, b) => (mode === 'today' ? 0 : a.date.localeCompare(b.date)) || (a.status === 'Checked-in' && b.status === 'Checked-in' ? queueOrder(a, b) : 0) || String(a.time).localeCompare(String(b.time)));
  const count = (s: string[]) => (mode === 'today' ? base.filter((a) => a.date === day) : base.filter((a) => a.date > today)).filter((a) => s.includes(a.status)).length;
  const inRoom = base.find((a) => a.date === today && a.status === 'In consultation');
  const nextUp = base.filter((a) => a.date === today && a.status === 'Checked-in').sort(queueOrder)[0];

  /** Starts (or reopens) the connected consultation for this appointment and opens its workspace. */
  const call = (a: Row) => { try { const enc = startConsultation(a.id); router.push(`/doctor/consultation/workspace/${enc.id}`); } catch (e) { setMsg({ k: 'err', t: errMsg(e) }); } };
  const tile = (icon: any, label: string, value: number, note: string, tone = 'text-white') => { const Icon = icon; return <div className={`${card} p-5`}><div className="flex items-center gap-2 text-sm text-gray-400"><Icon size={16} />{label}</div><p className={`text-3xl font-semibold mt-3 ${tone}`}>{value}</p><p className="text-xs text-gray-500 mt-1">{note}</p></div>; };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-2xl font-semibold text-white flex items-center gap-2"><CalendarCheck size={24} className="text-blue-500" />{mode === 'today' ? "Today's Appointments" : 'Upcoming Appointments'}</h1>
          <p className="text-sm text-gray-400 mt-1">{mine ? `Patients the reception has booked with ${db.staff.find((s) => s.id === mine)?.name}.` : 'Choose a doctor to see their appointments.'} {mode === 'today' ? 'Call the next patient in and finish the visit when done.' : 'Everything booked after today.'}</p></div>
        {!mine && <div className="w-64"><SearchSelect value={pickDoctor} onChange={setPickDoctor} allLabel="All doctors" testId="pick-doctor" options={doctorsOf(db).map((d) => ({ value: d.id, label: d.name }))} /></div>}
      </div>

      <div className="inline-flex p-1 rounded-2xl bg-gray-500/10 gap-1" role="tablist">{([['today', "Today's appointments"], ['upcoming', 'Upcoming appointments']] as const).map(([k, l]) => <button key={k} role="tab" type="button" aria-selected={mode === k} onClick={() => switchMode(k)} className={`px-4 py-2 text-sm font-medium rounded-xl whitespace-nowrap ${mode === k ? 'wn-tab-on bg-[#1f3a5f] text-white' : 'text-gray-400'}`} data-testid={`appt-view-${k}`}>{l}</button>)}</div>

      <div className="grid grid-cols-2 xl:grid-cols-5 gap-4" data-testid="appt-tiles">
        {tile(Users, 'Total', mode === 'today' ? base.filter((a) => a.date === day).length : base.filter((a) => a.date > today).length, mode === 'today' ? nice(day) : 'booked ahead')}
        {tile(Clock, 'Booked', count(['Booked']), 'not arrived yet', 'text-blue-500')}
        {tile(Stethoscope, 'Waiting', count(['Checked-in']), 'checked in at reception', 'text-amber-500')}
        {tile(PlayCircle, 'In consultation', count(['In consultation']), 'with the doctor now', 'text-indigo-500')}
        {tile(CheckCircle2, 'Completed', count(['Completed']), `${count(['Cancelled', 'No-show'])} cancelled or no-show`, 'text-emerald-500')}
      </div>

      {msg && <Alert kind={msg.k}>{msg.t}</Alert>}
      {mode === 'today' && isToday && (
        <div className={`${card} p-4 flex flex-wrap items-center justify-between gap-3`} data-testid="now-bar">
          <p className="text-sm text-gray-300">{inRoom ? <>Now with you: <b className="text-white">{tokenLabel(inRoom.tokenNo)} {fullName(patientOf(db, inRoom.patientId))}</b></> : nextUp ? <>Next in the queue: <b className="text-white">{tokenLabel(nextUp.tokenNo)} {fullName(patientOf(db, nextUp.patientId))}</b></> : (count(['Booked']) > 0 ? `${count(['Booked'])} booked patient${count(['Booked']) === 1 ? ' has' : 's have'} not been checked in at reception yet. They show as Waiting here once reception checks them in.` : 'Nobody is waiting right now.')}</p>
          {inRoom ? <button type="button" onClick={() => call(inRoom)} className="px-4 py-2 rounded-xl text-sm font-medium bg-[#1f3a5f] text-white" data-testid="complete-now">Open consultation</button>
            : nextUp ? <button type="button" onClick={() => call(nextUp)} className="px-4 py-2 rounded-xl text-sm font-medium bg-[#1f3a5f] text-white" data-testid="call-next-now">Start consultation</button> : null}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        {mode === 'today' ? (<>
          <button type="button" onClick={() => shift(-1)} className="p-2 rounded-xl border border-gray-700" aria-label="Previous day"><ChevronLeft size={16} /></button>
          <input type="date" value={day} onChange={(e) => e.target.value && setDate(e.target.value)} className="px-3 py-2 text-sm" aria-label="Date" data-testid="appt-date" />
          <button type="button" onClick={() => shift(1)} className="p-2 rounded-xl border border-gray-700" aria-label="Next day"><ChevronRight size={16} /></button>
          {!isToday && <button type="button" onClick={() => setDate('')} className="px-3 py-2 rounded-xl text-sm bg-[#1f3a5f] text-white">Today</button>}
        </>) : <input type="date" min={addDays(today, 1)} value={date} onChange={(e) => setDate(e.target.value)} className="px-3 py-2 text-sm" aria-label="Only this date" />}
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="px-3 py-2 text-sm"><option value="">All statuses</option>{['Booked', 'Checked-in', 'In consultation', 'Completed', 'Cancelled', 'No-show'].map((s) => <option key={s}>{s}</option>)}</select>
        {mode === 'upcoming' && date && <button type="button" onClick={() => setDate('')} className="text-xs underline text-gray-500">Show all dates</button>}
      </div>

      <div className={`${card} overflow-hidden`}>
        <div className="overflow-x-auto"><table className="w-full text-sm" data-testid="doctor-appt-table">
          <thead><tr className="text-left">{[...(mode === 'upcoming' ? ['Date'] : []), 'Token', 'Time', 'Patient', 'Doctor', 'Visit', 'Status', ''].map((h, i) => <th key={i} className="px-4 py-3">{h}</th>)}</tr></thead>
          <tbody>
            {list.map((a) => { const p = patientOf(db, a.patientId); return (
              <tr key={a.id} className="border-b border-gray-800" data-appt={a.id}>
                {mode === 'upcoming' && <td className="px-4 py-3">{fmtDate(a.date)}</td>}
                <td className="px-4 py-3 font-semibold text-white">{tokenLabel(a.tokenNo)}</td>
                <td className="px-4 py-3">{a.time || '-'}</td>
                <td className="px-4 py-3"><Link href={`/front-office/profile/${a.patientId}`} className="text-white font-medium hover:underline">{fullName(p)}</Link><span className="block text-xs text-gray-500">{p?.uhid} · {p?.gender}{p?.phone ? ` · ${p.phone}` : ''}</span></td>
                <td className="px-4 py-3">{db.staff.find((s) => s.id === a.doctorId)?.name}</td>
                <td className="px-4 py-3">{a.reason || a.visitType}<span className="block text-xs text-gray-500">{a.source === 'Walk-in' ? 'Walk-in' : a.visitType}</span></td>
                <td className="px-4 py-3"><Pill value={a.status} /></td>
                <td className="px-4 py-3 text-right whitespace-nowrap">
                  {mode === 'today' && isToday && a.status === 'Checked-in' && <SmallBtn onClick={() => call(a)} disabled={!!inRoom} title={inRoom ? 'Finish the current consultation first' : 'Start the consultation'} data-testid={`start-${a.id}`}>Start consultation</SmallBtn>}
                  {mode === 'today' && isToday && a.status === 'In consultation' && <SmallBtn tone="green" onClick={() => call(a)} data-testid={`open-${a.id}`}>{encounterForAppointment(db, a.id) ? 'Open consultation' : 'Start consultation'}</SmallBtn>}
                  {mode === 'today' && isToday && a.status === 'Booked' && <span className="text-xs text-gray-400" title="Reception checks the patient in when they arrive">Not checked in yet</span>}
                  {a.status === 'Cancelled' || a.status === 'No-show' ? <XCircle size={15} className="inline text-gray-400" /> : null}
                </td>
              </tr>); })}
            {!list.length && <tr><td colSpan={8} className="px-4 py-12 text-center text-gray-500">{mode === 'today' ? `No appointments booked for ${nice(day)}.` : 'No upcoming appointments.'} Reception books a patient with this doctor from Appointment Booking, and it appears here straight away.</td></tr>}
          </tbody>
        </table></div>
      </div>
    </div>
  );
}
