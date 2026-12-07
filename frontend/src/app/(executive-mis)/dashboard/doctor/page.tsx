"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import { Activity, AlertCircle, BedDouble, CalendarDays, Timer, Calendar, CheckCircle2, ClipboardList, Clock, IndianRupee, Stethoscope, TrendingUp, Users } from 'lucide-react';
import { useAuthStore } from '@/lib/store';
import { useDb, type Row } from '@/data/db';
import { useRouter } from 'next/navigation';
import { startConsultation, encounterForAppointment } from '@/data/consultation';
import { doctorsOf, followUps, fullName, patientOf, queueOrder, tokenLabel } from '@/data/receptionActions';
import { WEEKDAYS, addDays, computeSlots, leaveOn, sessionsOn, todayStr, weekdayOf } from '@/data/slots';
import { fmtDate } from '@/data/actions';
import { Tabs, useMounted } from '@/features/admin/ui';
import { Alert, Pill, SmallBtn, errMsg } from '@/features/reception/parts';
import { myDoctorId } from '@/features/doctor/DoctorAppointments';
import { incompleteVisits, missedVisits, reportsReady, unsentPrescriptions } from '@/data/visitLink';
import { ProgressStrip, ResumeLink } from '@/features/doctor/VisitLinkParts';

const card = 'bg-dark-secondary border border-gray-800 rounded-2xl';
const to12 = (t: string) => { if (!t || !t.includes(':')) return t || '-'; const [h, m] = t.split(':').map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`; };
const initials = (n: string) => n.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase();

function Stat({ icon: Icon, label, value, note, tone, href }: { icon: any; label: string; value: React.ReactNode; note: string; tone: string; href: string }) {
  return (
    <Link href={href} className={`${card} p-5 block hover:shadow-md transition-shadow`}>
      <div className="flex items-center gap-3"><span className={`w-10 h-10 rounded-xl flex items-center justify-center ${tone}`}><Icon size={20} /></span><span className="text-sm text-gray-400">{label}</span></div>
      <p className="text-3xl font-semibold text-white mt-4">{value}</p><p className="text-xs text-gray-500 mt-1">{note}</p>
    </Link>
  );
}

/** The signed-in doctor's own dashboard. All numbers come from the hospital records saved in this browser. */
export default function DoctorDashboard() {
  const db = useDb();
  const mounted = useMounted();
  const user = useAuthStore((s) => s.user);
  const [msg, setMsg] = useState<{ k: 'ok' | 'err'; t: string } | null>(null);
  const router = useRouter();
  if (!mounted) return <div className="py-16 text-center text-sm text-gray-400">Loading...</div>;

  const t = todayStr();
  const mine = myDoctorId(db, user);
  const me = db.staff.find((s) => s.id === mine);
  const own = (a: Row) => !mine || a.doctorId === mine;
  const appts = db.appointments.filter(own);
  const today = appts.filter((a) => a.date === t).sort((a, b) => String(a.time).localeCompare(String(b.time)));
  const live = today.filter((a) => !['Cancelled', 'No-show'].includes(a.status));
  const waiting = today.filter((a) => a.status === 'Checked-in').sort(queueOrder);
  const inRoom = today.find((a) => a.status === 'In consultation');
  const upcoming = appts.filter((a) => a.date > t && a.date <= addDays(t, 14) && a.status === 'Booked').sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
  const admitted = db.admissions.filter((a) => a.status === 'Admitted' && (!mine || a.doctorId === mine));
  const fus = followUps(db).filter((f) => own(f.appointment) && f.state !== 'Booked');
  const fuDue = fus.filter((f) => f.state === 'Overdue' || f.state === 'Due today');

  const patientMap = new Map<string, { id: string; visits: number; last: string }>();
  appts.filter((a) => a.status !== 'Cancelled').forEach((a) => { const e = patientMap.get(a.patientId) || { id: a.patientId, visits: 0, last: '' }; e.visits++; if (a.status === 'Completed' && a.date > e.last) e.last = a.date; patientMap.set(a.patientId, e); });
  db.admissions.filter((a) => !mine || a.doctorId === mine).forEach((a) => { if (!patientMap.has(a.patientId)) patientMap.set(a.patientId, { id: a.patientId, visits: 0, last: '' }); });
  const myPatients = [...patientMap.values()].filter((x) => patientOf(db, x.id)).sort((a, b) => b.last.localeCompare(a.last));

  const carried = incompleteVisits(db, mine || undefined); const missed = missedVisits(db, mine || undefined); const unsent = unsentPrescriptions(db, mine || undefined); const ready = reportsReady(db, mine || undefined);
  const call = (a: Row) => { try { const enc = startConsultation(a.id); router.push(`/doctor/consultation/workspace/${enc.id}`); } catch (e) { setMsg({ k: 'err', t: errMsg(e) }); } };
  const revenue = db.appointments.filter((a) => a.status === 'Completed').reduce((n, a) => n + (Number(a.fee) || 0), 0);

  // ---- today's overview, agenda, last 7 days, week
  const sessionsToday = mine ? sessionsOn(db, mine, t) : [];
  const leaveToday = mine ? leaveOn(db, mine, t) : null;
  const slotsToday = mine ? computeSlots(db, mine, t) : [];
  const freeToday = slotsToday.filter((x) => x.state === 'free').length;
  const flow = [['Booked', today.filter((a) => a.status === 'Booked').length, '#cfd8dc'], ['Waiting', waiting.length, '#ffc857'], ['With you', inRoom ? 1 : 0, '#1f3a5f'], ['Completed', today.filter((a) => a.status === 'Completed').length, '#5fd6d0'], ['Cancelled / no-show', today.filter((a) => ['Cancelled', 'No-show'].includes(a.status)).length, '#f28b82']] as [string, number, string][];
  const flowTotal = flow.reduce((n, x) => n + x[1], 0) || 1;
  const waits = waiting.map((a) => Math.max(0, Math.round((Date.now() - new Date(a.checkedInAt || Date.now()).getTime()) / 60000)));
  const avgWait = waits.length ? Math.round(waits.reduce((n, x) => n + x, 0) / waits.length) : 0;
  const days7 = Array.from({ length: 7 }, (_, i) => addDays(t, i - 6));
  const bars = days7.map((d) => { const a = appts.filter((x) => x.date === d); return { d, booked: a.filter((x) => !['Cancelled', 'No-show'].includes(x.status)).length, done: a.filter((x) => x.status === 'Completed').length }; });
  const maxBar = Math.max(3, ...bars.map((b) => b.booked));
  const mix = (['New', 'Follow-up', 'Walk-in', 'Emergency'] as const).map((k) => [k, appts.filter((a) => a.visitType === k && a.status !== 'Cancelled').length] as [string, number]).filter((x) => x[1] > 0);
  const mixTotal = mix.reduce((n, x) => n + x[1], 0) || 1; const MIXC = ['#1f3a5f', '#5fd6d0', '#a5f0ec', '#f28b82'];
  const startH = Math.min(8, ...sessionsToday.map((s) => Number(String(s.startTime).slice(0, 2))), ...today.map((a) => Number(String(a.time).slice(0, 2)) || 8));
  const endH = Math.max(18, ...sessionsToday.map((s) => Number(String(s.endTime).slice(0, 2)) + 1), ...today.map((a) => (Number(String(a.time).slice(0, 2)) || 8) + 1));
  const hours = Array.from({ length: Math.max(1, endH - startH) }, (_, i) => startH + i);
  const monday = addDays(t, -WEEKDAYS.indexOf(weekdayOf(t) as any));
  const week = Array.from({ length: 7 }, (_, i) => addDays(monday, i)).map((d) => ({ d, name: weekdayOf(d), sessions: mine ? sessionsOn(db, mine, d) : [], leave: mine ? leaveOn(db, mine, d) : null, slots: mine ? computeSlots(db, mine, d) : [], booked: appts.filter((a) => a.date === d && !['Cancelled', 'No-show'].includes(a.status)).length }));
  const R = 52, CIRC = 2 * Math.PI * R; let acc = 0;

  const overview = (
    <div className="space-y-6" data-testid="today-overview">
      <section className={`${card} p-6`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h3 className="text-base font-semibold text-white flex items-center gap-2"><Activity size={18} className="text-blue-500" />Today's overview</h3>
            <p className="text-sm text-gray-500">{new Date(`${t}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}{leaveToday ? ' · you are on leave' : sessionsToday.length ? ` · OPD ${sessionsToday.map((s) => `${to12(s.startTime)} - ${to12(s.endTime)}`).join(', ')}` : mine ? ' · no OPD scheduled' : ''}</p></div>
          <div className="flex gap-3 text-sm"><span className="px-3 py-1.5 rounded-xl bg-[#e9fbfa] text-[#0e4f55] flex items-center gap-1.5"><Timer size={14} />Avg wait {avgWait} min</span>{mine && !leaveToday && <span className="px-3 py-1.5 rounded-xl bg-[#f4f6f7] text-gray-300">{freeToday} of {slotsToday.length} slots free</span>}</div>
        </div>
        <div className="mt-5 flex h-4 rounded-full overflow-hidden bg-gray-500/10" data-testid="flow-bar">{flow.map(([l, n, col]) => n > 0 && <div key={l} title={`${l}: ${n}`} style={{ width: `${(n / flowTotal) * 100}%`, background: col }} />)}</div>
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-gray-500">{flow.map(([l, n, col]) => <span key={l} className="flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-full" style={{ background: col }} />{l} <b className="text-white">{n}</b></span>)}</div>
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <section className={`${card} p-6 xl:col-span-2`}>
          <div className="flex items-center justify-between"><div><h3 className="text-base font-semibold text-white">My visits, last 7 days</h3><p className="text-xs text-gray-500">Booked and completed</p></div>
            <div className="flex gap-4 text-xs text-gray-500"><span className="flex items-center gap-1"><i className="w-2 h-2 rounded-full bg-[#1f3a5f]" />Booked</span><span className="flex items-center gap-1"><i className="w-2 h-2 rounded-full bg-[#5fd6d0]" />Completed</span></div></div>
          <div className="mt-5 flex items-end gap-3 h-40" data-testid="visit-chart">{bars.map((b) => (
            <div key={b.d} className="flex-1 flex flex-col items-center gap-2 h-full justify-end" title={`${b.d}: ${b.booked} booked, ${b.done} completed`}>
              <div className="flex items-end gap-1 w-full justify-center flex-1"><div className="w-3 rounded-t-full bg-[#1f3a5f]" style={{ height: `${(b.booked / maxBar) * 100}%`, minHeight: b.booked ? 6 : 2 }} /><div className="w-3 rounded-t-full bg-[#5fd6d0]" style={{ height: `${(b.done / maxBar) * 100}%`, minHeight: b.done ? 6 : 2 }} /></div>
              <span className={`text-[11px] ${b.d === t ? 'font-semibold text-white' : 'text-gray-500'}`}>{b.d.slice(8)} {weekdayOf(b.d).slice(0, 3)}</span></div>))}</div>
        </section>
        <section className={`${card} p-6`}>
          <h3 className="text-base font-semibold text-white">Visit types</h3><p className="text-xs text-gray-500">All my appointments</p>
          <div className="flex items-center justify-center my-3 relative">
            <svg width="140" height="140" viewBox="0 0 140 140" className="-rotate-90"><circle cx="70" cy="70" r={R} fill="none" stroke="#eef1f3" strokeWidth="18" />
              {mix.map(([k, n], i) => { const len = (n / mixTotal) * CIRC; const el = <circle key={k} cx="70" cy="70" r={R} fill="none" stroke={MIXC[i % 4]} strokeWidth="18" strokeDasharray={`${Math.max(0, len - 3)} ${CIRC}`} strokeDashoffset={-acc} strokeLinecap="round" />; acc += len; return el; })}</svg>
            <div className="absolute text-center"><p className="text-2xl font-semibold text-white">{mix.reduce((n, x) => n + x[1], 0)}</p><p className="text-[11px] text-gray-500">visits</p></div>
          </div>
          <ul className="space-y-1 text-sm">{mix.map(([k, n], i) => <li key={k} className="flex justify-between"><span className="flex items-center gap-2 text-gray-300"><i className="w-2.5 h-2.5 rounded-full" style={{ background: MIXC[i % 4] }} />{k}</span><b className="text-white">{n}</b></li>)}{!mix.length && <li className="text-gray-500 text-center">No visits yet.</li>}</ul>
        </section>
      </div>

      <section className={`${card} p-6`}>
        <h3 className="text-base font-semibold text-white mb-4">Today's agenda</h3>
        <ol className="divide-y divide-gray-800" data-testid="agenda">
          {hours.map((h) => { const hh = String(h).padStart(2, '0'); const inSession = sessionsToday.some((s) => `${hh}:00` >= String(s.startTime).slice(0, 5).replace(/:\d\d$/, ':00') && `${hh}:00` < String(s.endTime)); const list = today.filter((a) => Number(String(a.time).slice(0, 2)) === h); return (
            <li key={h} className="flex gap-4 py-2.5 min-h-[44px]"><span className="w-16 text-xs text-gray-500 pt-1 shrink-0">{to12(`${hh}:00`)}</span>
              <div className="flex-1 flex flex-wrap items-center gap-2">
                {list.map((a) => <Link key={a.id} href={`/front-office/profile/${a.patientId}`} className={`px-3 py-1.5 rounded-xl text-xs font-medium border ${a.status === 'In consultation' ? 'bg-[#1f3a5f] text-white border-[#1f3a5f] wn-tab-on' : a.status === 'Completed' ? 'bg-[#e9fbfa] border-[#bfeeed] text-[#0e4f55]' : a.status === 'Checked-in' ? 'bg-amber-50 border-amber-200 text-amber-700' : ['Cancelled', 'No-show'].includes(a.status) ? 'bg-gray-100 border-gray-200 text-gray-400 line-through' : 'bg-white border-gray-300 text-gray-700'}`}>{to12(a.time)} · {fullName(patientOf(db, a.patientId))}</Link>)}
                {!list.length && <span className={`text-xs ${inSession ? 'text-emerald-600' : 'text-gray-300'}`}>{inSession ? 'OPD hours, free' : ''}</span>}
              </div></li>); })}
        </ol>
      </section>
    </div>
  );

  const weekTab = !mine ? <Alert kind="info">Link this login to a doctor in Staff master to see your weekly OPD schedule.</Alert> : (
    <section className={`${card} p-6`}>
      <h3 className="text-base font-semibold text-white flex items-center gap-2"><CalendarDays size={18} className="text-blue-500" />My week</h3>
      <p className="text-sm text-gray-500 mb-4">OPD hours set by reception in Doctor Scheduling, with bookings and free slots.</p>
      <div className="overflow-x-auto"><table className="w-full text-sm" data-testid="week-table"><thead><tr className="text-left">{['Day', 'Date', 'OPD hours', 'Booked', 'Free slots', 'Status'].map((h) => <th key={h} className="px-3 py-2">{h}</th>)}</tr></thead>
        <tbody>{week.map((w) => { const free = w.slots.filter((x) => x.state === 'free').length; return (
          <tr key={w.d} className={`border-b border-gray-800 ${w.d === t ? 'bg-[#e9fbfa]' : ''}`}><td className="px-3 py-3 font-medium text-white">{w.name}{w.d === t && <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-[#1f3a5f] text-white wn-tab-on">Today</span>}</td><td className="px-3 py-3">{fmtDate(w.d)}</td>
            <td className="px-3 py-3">{w.leave ? '-' : w.sessions.length ? w.sessions.map((s) => `${to12(s.startTime)} - ${to12(s.endTime)}`).join(', ') : 'No OPD'}</td><td className="px-3 py-3">{w.booked}</td><td className="px-3 py-3">{w.leave || !w.sessions.length ? '-' : `${free} / ${w.slots.length}`}</td>
            <td className="px-3 py-3">{w.leave ? <Pill value="Overdue" label="On leave" /> : w.sessions.length ? <Pill value="Completed" label="OPD day" /> : <span className="text-gray-400 text-xs">Off</span>}</td></tr>); })}</tbody></table></div>
    </section>
  );
  const schedule = (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
      <section className={`${card} p-6`}>
        <div className="flex items-center justify-between mb-1"><h3 className="text-base font-semibold text-white">Today's schedule</h3><Link href="/doctor/appointments/today" className="text-xs text-blue-400">Open full list</Link></div>
        <p className="text-sm text-gray-500 mb-4">{live.length} appointment{live.length === 1 ? '' : 's'} today{waiting.length ? `, ${waiting.length} waiting` : ''}.</p>
        <ul className="space-y-3" data-testid="today-schedule">
          {today.map((a) => { const p = patientOf(db, a.patientId); return (
            <li key={a.id} className="flex items-center gap-3 p-3 rounded-xl bg-[#f4f6f7]" data-appt={a.id}>
              <span className="w-11 h-11 rounded-full bg-[#a5f0ec] text-[#0e4f55] font-semibold text-sm flex items-center justify-center shrink-0">{initials(fullName(p) || '?')}</span>
              <div className="min-w-0 flex-1"><Link href={`/front-office/profile/${a.patientId}`} className="font-semibold text-white hover:underline truncate block">{fullName(p)}</Link>
                <p className="text-xs text-gray-500 flex items-center gap-1"><Clock size={12} />{to12(a.time)} · {tokenLabel(a.tokenNo)} · {a.reason || a.visitType}</p></div>
              <Pill value={a.status} />
              {a.status === 'Checked-in' && <SmallBtn onClick={() => call(a)} disabled={!!inRoom}>Start consultation</SmallBtn>}
              {a.status === 'In consultation' && <SmallBtn tone="green" onClick={() => call(a)}>{encounterForAppointment(db, a.id) ? 'Open consultation' : 'Start consultation'}</SmallBtn>}
            </li>); })}
          {!today.length && <li className="text-sm text-gray-500 py-6 text-center">No appointments booked for today.</li>}
        </ul>
      </section>
      <section className={`${card} p-6`}>
        <div className="flex items-center justify-between mb-1"><h3 className="text-base font-semibold text-white">Upcoming appointments</h3><Link href="/doctor/appointments/upcoming" className="text-xs text-blue-400">See all</Link></div>
        <p className="text-sm text-gray-500 mb-4">Booked for the next two weeks.</p>
        <ul className="space-y-3">
          {upcoming.slice(0, 8).map((a) => (
            <li key={a.id} className="p-3 rounded-xl border border-gray-800 flex items-center justify-between gap-3">
              <div><p className="font-semibold text-white">{fullName(patientOf(db, a.patientId))}</p><p className="text-xs text-gray-500 mt-0.5">{fmtDate(a.date)} at {to12(a.time)} · {a.reason || a.visitType}</p></div>
              <Pill value={a.status} />
            </li>))}
          {!upcoming.length && <li className="text-sm text-gray-500 py-6 text-center">Nothing booked ahead.</li>}
        </ul>
      </section>
    </div>
  );

  const patientsTab = (
    <section className={`${card} p-6`}>
      <h3 className="text-base font-semibold text-white mb-4">{mine ? 'My patients' : 'Patients'} ({myPatients.length})</h3>
      {myPatients.length === 0 ? <p className="text-center py-10 text-gray-500"><Users className="mx-auto mb-3" size={40} />No patients yet.</p> : (
        <div className="overflow-x-auto"><table className="w-full text-sm" data-testid="my-patients"><thead><tr className="text-left">{['Name', 'UHID', 'Mobile', 'Visits', 'Last completed visit', ''].map((h, i) => <th key={i} className="px-3 py-2">{h}</th>)}</tr></thead>
          <tbody>{myPatients.map((x) => { const p = patientOf(db, x.id)!; return (
            <tr key={x.id} className="border-b border-gray-800"><td className="px-3 py-3 text-white font-medium">{fullName(p)}</td><td className="px-3 py-3">{p.uhid}</td><td className="px-3 py-3">{p.phone}</td><td className="px-3 py-3">{x.visits}</td><td className="px-3 py-3">{x.last ? fmtDate(x.last) : '-'}</td>
              <td className="px-3 py-3 text-right"><Link href={`/front-office/profile/${p.id}`} className="text-blue-400 text-xs underline">Open profile</Link></td></tr>); })}</tbody></table></div>)}
    </section>
  );

  const tasksTab = (
    <div className="space-y-6" data-testid="tasks-tab">
    <section className={`${card} p-6`} data-testid="task-incomplete">
      <div className="flex items-center justify-between mb-1"><h3 className="text-base font-semibold text-white">Incomplete visits ({carried.length + missed.length})</h3><Link href="/doctor/appointments/today?view=incomplete" className="text-xs text-blue-400">Open the full list</Link></div>
      <p className="text-sm text-gray-500 mb-4">Earlier visits that were started but not completed, and bookings the patient never attended.</p>
      <ul className="space-y-3">{carried.slice(0, 6).map((v) => (
        <li key={v.appt.id} className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl border border-gray-800" data-task-visit={v.appt.id}>
          <div><p className="font-semibold text-white">{fullName(patientOf(db, v.appt.patientId))}</p><p className="text-xs text-gray-500 mt-0.5">{fmtDate(v.appt.date)} · {tokenLabel(v.appt.tokenNo)} · {v.ageDays} day{v.ageDays === 1 ? '' : 's'} ago · {v.appt.reason || v.appt.visitType}</p></div>
          <ProgressStrip v={v} compact />
          {v.enc ? <ResumeLink v={v} /> : <SmallBtn onClick={() => call(v.appt)}>Start consultation</SmallBtn>}
        </li>))}
        {missed.slice(0, 3).map((v) => <li key={v.appt.id} className="flex items-center justify-between gap-3 p-4 rounded-xl border border-gray-800"><div><p className="font-semibold text-white">{fullName(patientOf(db, v.appt.patientId))}</p><p className="text-xs text-gray-500 mt-0.5">{fmtDate(v.appt.date)} · booked, never arrived</p></div><Pill value="Overdue" label="Missed" /></li>)}
        {!carried.length && !missed.length && <li className="text-sm text-gray-500 py-6 text-center">No incomplete visit.</li>}</ul>
    </section>
    <section className={`${card} p-6`} data-testid="task-rx">
      <h3 className="text-base font-semibold text-white mb-1">Prescriptions to finish ({unsent.length})</h3>
      <p className="text-sm text-gray-500 mb-4">Drafts waiting for your approval, and approved prescriptions whose PDF has not gone to the pharmacy.</p>
      <ul className="space-y-3">{unsent.slice(0, 6).map((r) => { const e = db.encounters.find((x) => x.id === r.encounterId); return (
        <li key={r.id} className="flex items-center justify-between gap-3 p-4 rounded-xl border border-gray-800"><div><p className="font-semibold text-white">{fullName(patientOf(db, r.patientId))}</p><p className="text-xs text-gray-500 mt-0.5">{r.rxNo || 'Draft'} · {r.diagnosis || 'No diagnosis'} · {(r.items || []).filter((m: any) => m.medicine).length} medicine(s)</p></div>
          <div className="flex items-center gap-2"><Pill value={r.status === 'Draft' ? 'Checked-in' : 'In consultation'} label={r.status === 'Draft' ? 'Draft' : 'Approved, not sent'} />{e && <Link href={`/doctor/consultation/workspace/${e.id}?step=${r.status === 'Draft' ? 'prescription' : 'pharmacy'}`} className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#1f3a5f] text-white wn-tab-on">{r.status === 'Draft' ? 'Resume' : 'Send to pharmacy'}</Link>}</div></li>); })}
        {!unsent.length && <li className="text-sm text-gray-500 py-6 text-center">Nothing waiting.</li>}</ul>
    </section>
    <section className={`${card} p-6`} data-testid="task-reports">
      <div className="flex items-center justify-between mb-1"><h3 className="text-base font-semibold text-white">Test reports ready ({ready.length})</h3><Link href="/diagnostics/patient-reports/laboratory" className="text-xs text-blue-400">Open reports</Link></div>
      <p className="text-sm text-gray-500 mb-4">Results that came back for tests you ordered in the last 7 days.</p>
      <ul className="space-y-2">{ready.slice(0, 8).map((o) => <li key={o.id} className="flex items-center justify-between gap-3 text-sm"><span className="text-white">{fullName(patientOf(db, o.patientId))} <span className="text-gray-500">· {o.testName}</span></span><Link href={o.category === 'Radiology' ? '/diagnostics/patient-reports/radiology' : '/diagnostics/patient-reports/laboratory'} className="text-xs text-blue-400 underline">{o.category} report</Link></li>)}
        {!ready.length && <li className="text-sm text-gray-500 py-6 text-center">No new result.</li>}</ul>
    </section>
    <section className={`${card} p-6`}>
      <h3 className="text-base font-semibold text-white mb-1">Follow-ups to review ({fus.length})</h3>
      <p className="text-sm text-gray-500 mb-4">Patients you asked to come back who have not booked yet.</p>
      <ul className="space-y-3">{fus.map((f) => (
        <li key={f.appointment.id} className="flex items-start justify-between gap-3 p-4 rounded-xl border border-gray-800">
          <div className="flex gap-3"><span className="w-9 h-9 rounded-lg bg-red-500/10 text-red-500 flex items-center justify-center"><AlertCircle size={16} /></span>
            <div><p className="font-semibold text-white">{fullName(patientOf(db, f.appointment.patientId))}</p><p className="text-xs text-gray-500 mt-1">Follow-up on {fmtDate(f.appointment.followUpDate)} · last visit {fmtDate(f.appointment.date)}</p></div></div>
          <Pill value={f.state} />
        </li>))}{!fus.length && <li className="text-sm text-gray-500 py-8 text-center"><ClipboardList className="mx-auto mb-2" size={36} />No pending follow-ups.</li>}</ul>
    </section>
    </div>
  );

  const statsTab = (
    <div className="grid grid-cols-2 xl:grid-cols-3 gap-4" data-testid="hospital-stats">
      {[['Doctors', doctorsOf(db).length, Stethoscope], ['Patients', db.patients.length, Users], ['All appointments', db.appointments.length, Calendar], ['Waiting to be seen (booked)', db.appointments.filter((a) => a.status === 'Booked').length, Clock], ['Admitted now', db.admissions.filter((a) => a.status === 'Admitted').length, BedDouble], ['Consultation fees (completed)', `Rs. ${revenue.toLocaleString('en-IN')}`, IndianRupee]].map(([l, v, I]: any) => (
        <div key={l} className={`${card} p-5`}><div className="flex items-center justify-between"><div><p className="text-sm text-gray-400">{l}</p><p className="text-3xl font-semibold text-white mt-2">{v}</p></div><span className="w-10 h-10 rounded-xl bg-[#a5f0ec] text-[#0e4f55] flex items-center justify-center"><I size={20} /></span></div></div>))}
    </div>
  );

  return (
    <div className="space-y-6">
      <div><h1 className="text-3xl font-semibold text-white">Welcome back, {me?.name || user?.name || 'Doctor'}</h1>
        <p className="text-sm text-gray-400 mt-1">Here's what's happening with your patients today.{me ? ` ${me.designation}${me.specialization ? `, ${me.specialization}` : ''}.` : ''}</p></div>
      {!mine && <Alert kind="info">This login is not linked to a doctor in Staff master, so the numbers below cover every doctor. Ask the administrator to link it from Hospital Administration, Doctor & Staff Master.</Alert>}
      {msg && <Alert kind={msg.k}>{msg.t}</Alert>}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4" data-testid="doctor-tiles">
        <Stat icon={Calendar} label="Appointments today" value={live.length} note={`${waiting.length} waiting, ${live.filter((a) => a.status === 'Completed').length} completed`} tone="bg-blue-500/10 text-blue-500" href="/doctor/appointments/today" />
        <Stat icon={CheckCircle2} label="With you now" value={inRoom ? tokenLabel(inRoom.tokenNo) : '-'} note={inRoom ? fullName(patientOf(db, inRoom.patientId)) : waiting[0] ? `Next: ${tokenLabel(waiting[0].tokenNo)}` : 'Nobody in the room'} tone="bg-emerald-500/10 text-emerald-500" href="/doctor/appointments/today" />
        <Stat icon={Users} label="My patients" value={myPatients.length} note={`${admitted.length} admitted under you`} tone="bg-amber-500/10 text-amber-500" href="/patients" />
        <Stat icon={ClipboardList} label="Follow-ups to review" value={fus.length} note={`${fuDue.length} due or overdue`} tone="bg-purple-500/10 text-purple-500" href="/dashboard/doctor" />
        <Stat icon={AlertCircle} label="Incomplete visits" value={carried.length} note={`${missed.length} booking${missed.length === 1 ? '' : 's'} never attended`} tone="bg-amber-500/10 text-amber-500" href="/doctor/appointments/today?view=incomplete" />
        <Stat icon={ClipboardList} label="Prescriptions to finish" value={unsent.length} note={`${unsent.filter((r) => r.status === 'Draft').length} draft, ${unsent.filter((r) => r.status === 'Approved').length} approved not sent`} tone="bg-indigo-500/10 text-indigo-500" href="/prescriptions/create" />
        <Stat icon={Activity} label="Test reports ready" value={ready.length} note="lab and radiology, last 7 days" tone="bg-emerald-500/10 text-emerald-500" href="/diagnostics/patient-reports/laboratory" />
      </div>

      <Tabs tabs={[{ id: 'overview', label: 'Today\'s overview', node: overview }, { id: 'schedule', label: 'Schedule', node: schedule }, { id: 'week', label: 'My week', node: weekTab }, { id: 'patients', label: 'Patients', node: patientsTab }, { id: 'tasks', label: 'Tasks', node: tasksTab }, { id: 'stats', label: 'Hospital stats', node: statsTab }]} />
    </div>
  );
}
void TrendingUp;
