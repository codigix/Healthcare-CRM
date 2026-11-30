"use client";

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Activity, ArrowRight, BedDouble, CalendarCheck, ChevronLeft, ChevronRight, ClipboardList, DoorOpen, FileText, Footprints, Fingerprint, HeartHandshake, ListOrdered, MessageSquare, Search, Stethoscope, Ticket, TrendingDown, TrendingUp, UserPlus, Users } from 'lucide-react';
import { useDb, type Row } from '@/data/db';
import { dateTimeOf, doctorsOf, followUps, fullName, minutesSince, patientOf, previewUhid, queueOrder, staffName, todaySummary, tokenLabel } from '@/data/receptionActions';
import { addDays, computeSlots, leaveOn, sessionsOn, todayStr } from '@/data/slots';
import { useMounted } from '@/features/admin/ui';
import { Pill } from '@/features/reception/parts';

const B = '/front-office';
const card = 'bg-dark-secondary border border-gray-800 rounded-2xl';
const DONUT = ['#1f3a5f', '#5fd6d0', '#a5f0ec', '#cfd8dc'];
const initials = (n: string) => n.replace(/^(Dr|Mr|Mrs|Ms)\.?\s+/i, '').split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase();
const dayName = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'short' });
const to12 = (t: string) => { if (!t) return ''; const [h, m] = t.split(':').map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`; };

function Avatar({ name, photo, size = 36 }: { name: string; photo?: string; size?: number }) {
  return photo
    ? <img src={photo} alt="" className="rounded-full object-cover shrink-0" style={{ width: size, height: size }} />
    : <span className="rounded-full bg-[#a5f0ec] text-[#0e4f55] font-semibold flex items-center justify-center shrink-0 text-xs" style={{ width: size, height: size }}>{initials(name)}</span>;
}

function Stat({ icon: Icon, label, value, delta, note, href }: { icon: any; label: string; value: React.ReactNode; delta?: number; note: string; href: string }) {
  const up = (delta ?? 0) >= 0;
  return (
    <Link href={href} className={`${card} p-5 block hover:shadow-md transition-shadow`}>
      <div className="flex items-center gap-2 text-sm text-gray-400"><Icon size={16} />{label}</div>
      <div className="flex items-end justify-between mt-3"><span className="text-3xl font-semibold text-white">{value}</span>
        {delta !== undefined && <span className={`pill inline-flex items-center gap-1 text-xs ${up ? 'text-emerald-500 bg-emerald-500/10' : 'text-red-500 bg-red-500/10'}`}>{up ? <TrendingUp size={12} /> : <TrendingDown size={12} />}{up ? '+' : ''}{delta}</span>}
      </div>
      <p className="text-xs text-gray-500 mt-2">{note}</p>
    </Link>
  );
}

export default function ReceptionDashboard() {
  const db = useDb();
  const mounted = useMounted();
  const t = todayStr();
  const [sel, setSel] = useState(t);
  const [month, setMonth] = useState(t.slice(0, 7));
  const [stripStart, setStripStart] = useState(addDays(t, -3));
  const [filter, setFilter] = useState('All');
  const s = useMemo(() => todaySummary(db), [db]);
  if (!mounted) return <div className="py-16 text-center text-sm text-gray-400">Loading...</div>;

  const yest = addDays(t, -1);
  const apptYest = db.appointments.filter((a) => a.date === yest && !['Cancelled', 'No-show'].includes(a.status)).length;
  const regYest = db.patients.filter((p) => String(p.registeredAt).slice(0, 10) === yest).length;
  const fu = followUps(db);
  const onDuty = doctorsOf(db).map((d) => {
    const sessions = sessionsOn(db, d.id, t); const leave = leaveOn(db, d.id, t); const slots = computeSlots(db, d.id, t);
    return { d, sessions, leave, free: slots.filter((x) => x.state === 'free').length, total: slots.length, waiting: db.appointments.filter((a) => a.doctorId === d.id && a.date === t && a.status === 'Checked-in').length };
  });
  const dutyList = onDuty.filter((x) => x.sessions.length || x.leave);
  const waitingNow = db.appointments.filter((a) => a.date === t && a.status === 'Checked-in').sort(queueOrder).slice(0, 5);

  // last 8 days chart
  const days = Array.from({ length: 8 }, (_, i) => addDays(t, i - 7));
  const bars = days.map((d) => { const a = db.appointments.filter((x) => x.date === d); return { d, booked: a.filter((x) => !['Cancelled', 'No-show'].includes(x.status)).length, done: a.filter((x) => x.status === 'Completed').length }; });
  const maxBar = Math.max(4, ...bars.map((b) => b.booked));
  // appointments by department (donut)
  const deptCount = new Map<string, number>();
  db.appointments.filter((a) => a.status !== 'Cancelled').forEach((a) => { const n = db.departments.find((d) => d.id === a.departmentId)?.name || 'Other'; deptCount.set(n, (deptCount.get(n) || 0) + 1); });
  const top = [...deptCount.entries()].sort((a, b) => b[1] - a[1]);
  const slices = [...top.slice(0, 3), ['Other departments', top.slice(3).reduce((n, x) => n + x[1], 0)] as [string, number]].filter((x) => x[1] > 0);
  const totalAppt = slices.reduce((n, x) => n + x[1], 0) || 1;
  let acc = 0; const R = 70, C = 2 * Math.PI * R;

  // appointment table for selected day
  const dayAppts = db.appointments.filter((a) => a.date === sel).sort((a, b) => String(a.time).localeCompare(String(b.time)));
  const shown = dayAppts.filter((a) => filter === 'All' || (filter === 'Confirmed' ? ['Booked', 'Checked-in', 'In consultation', 'Completed'].includes(a.status) : filter === 'Cancelled' ? ['Cancelled', 'No-show'].includes(a.status) : a.status === filter));
  const strip = Array.from({ length: 10 }, (_, i) => addDays(stripStart, i));

  // calendar
  const [y, m] = month.split('-').map(Number);
  const first = new Date(y, m - 1, 1); const lead = first.getDay(); const dim = new Date(y, m, 0).getDate();
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: dim }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)];
  const shiftMonth = (n: number) => { const d = new Date(y, m - 1 + n, 1); setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`); };
  const dayLoad = (d: string) => db.appointments.filter((a) => a.date === d && a.status !== 'Cancelled').length;
  const selDocs = onDuty.filter((x) => sessionsOn(db, x.d.id, sel).length);

  // recent activity
  const events: { at: string; text: string; icon: any }[] = [];
  db.patients.forEach((p) => events.push({ at: String(p.registeredAt), text: `${fullName(p)} registered with ${p.uhid}`, icon: UserPlus }));
  db.admissions.forEach((a) => { const p = patientOf(db, a.patientId); events.push({ at: String(a.admittedAt), text: `${fullName(p)} admitted to bed ${a.bedNumber}`, icon: BedDouble }); if (a.dischargedAt) events.push({ at: String(a.dischargedAt), text: `${fullName(p)} discharged from bed ${a.bedNumber}`, icon: DoorOpen }); });
  db.appointments.forEach((a) => { if (a.completedAt) events.push({ at: String(a.completedAt), text: `${fullName(patientOf(db, a.patientId))} finished the visit with ${staffName(db, a.doctorId)}`, icon: Stethoscope }); });
  const recent = events.filter((e) => e.at && e.at !== 'undefined').sort((a, b) => b.at.localeCompare(a.at)).slice(0, 6);

  const attention: { label: string; value: number | string; href: string; icon: any }[] = [
    { label: 'Open enquiries', value: s.enquiriesOpen, href: `${B}/enquiries`, icon: MessageSquare },
    { label: 'Follow-ups due or overdue', value: fu.filter((f) => f.state === 'Overdue' || f.state === 'Due today').length, href: `${B}/follow-up`, icon: HeartHandshake },
    { label: 'Beds waiting to be cleaned', value: s.bedsCleaning, href: `${B}/discharge`, icon: BedDouble },
    { label: 'Booked patients not yet arrived', value: s.expected, href: `${B}/queue`, icon: Ticket },
  ];
  const steps = [
    { n: 1, icon: MessageSquare, title: 'Patient Enquiry', metric: `${s.enquiriesOpen} open`, note: `${s.enquiriesToday} today`, href: `${B}/enquiries` },
    { n: 2, icon: Search, title: 'Check existing / new patient', metric: `${s.patients} patients`, note: 'Search before registering', href: `${B}/search` },
    { n: 3, icon: UserPlus, title: 'Patient Registration', metric: `${s.registeredToday} today`, note: 'New registrations', href: `${B}/registration` },
    { n: 4, icon: Fingerprint, title: 'Generate unique UHID', metric: previewUhid(db), note: 'Next UHID', href: `${B}/uhid` },
    { n: 5, icon: FileText, title: 'Create patient profile', metric: `${s.patients} profiles`, note: 'Profile, documents, history', href: `${B}/profile` },
    { n: 6, icon: Stethoscope, title: 'Select department & doctor', metric: `${onDuty.filter((x) => x.sessions.length && !x.leave).length} on duty`, note: 'Doctor scheduling', href: `${B}/scheduling` },
    { n: 7, icon: CalendarCheck, title: 'Book appointment', metric: `${s.appointments} today`, note: `${s.expected} still to arrive`, href: `${B}/appointments` },
    { n: 8, icon: Ticket, title: 'Generate token', metric: `${s.tokens} issued`, note: 'Token management', href: `${B}/tokens` },
    { n: 9, icon: ListOrdered, title: 'Send patient to OPD', metric: `${s.waiting} waiting`, note: `${s.inConsultation} with doctor`, href: `${B}/queue` },
    { n: 10, icon: HeartHandshake, title: 'Follow-up / feedback', metric: `${s.followUpsDue} due`, note: `Rating ${s.feedbackAvg}`, href: `${B}/follow-up` },
  ];

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_340px] gap-6">
      <div className="space-y-6 min-w-0">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div><h1 className="text-2xl font-semibold text-white flex items-center gap-2"><Users size={24} className="text-blue-500" />Reception Dashboard</h1>
            <p className="text-sm text-gray-400 mt-1">Patient entry point: enquiries, registration, appointments and the OPD queue.</p></div>
          <div className="flex flex-wrap gap-2">
            <Link href={`${B}/registration`} className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-xl text-sm font-medium"><UserPlus size={16} />Register patient</Link>
            <Link href={`${B}/appointments`} className="flex items-center gap-2 px-4 py-2 bg-dark-secondary border border-gray-700 rounded-xl text-sm text-white"><CalendarCheck size={16} />Add appointment</Link>
            <Link href={`${B}/walk-in`} className="flex items-center gap-2 px-4 py-2 bg-dark-secondary border border-gray-700 rounded-xl text-sm text-white"><Footprints size={16} />Walk-in</Link>
          </div>
        </div>

        <div className="grid grid-cols-2 xl:grid-cols-4 gap-4" data-testid="today-tiles">
          <Stat icon={Users} label="Total patients" value={s.patients} delta={s.registeredToday - regYest} note={`${s.registeredToday} registered today`} href={`${B}/search`} />
          <Stat icon={CalendarCheck} label="Appointments today" value={s.appointments} delta={s.appointments - apptYest} note={`${s.completed} completed, ${s.waiting} waiting, ${s.expected} to arrive`} href={`${B}/appointments`} />
          <Stat icon={Activity} label="Waiting in OPD" value={s.waiting} note={`${s.inConsultation} with the doctor, avg wait ${s.avgWait} min`} href={`${B}/queue`} />
          <Stat icon={BedDouble} label="Admitted now" value={s.admitted} note={`${s.bedsFree} beds free, ${s.bedsCleaning} being cleaned`} href={`${B}/transfers`} />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <section className={`${card} p-6 lg:col-span-3`}>
            <div className="flex items-center justify-between"><div><h2 className="text-base font-semibold text-white">Appointment overview</h2><p className="text-xs text-gray-500">Last 8 days</p></div>
              <div className="flex gap-4 text-xs text-gray-400"><span className="flex items-center gap-1"><i className="w-2 h-2 rounded-full bg-[#1f3a5f]" />Booked</span><span className="flex items-center gap-1"><i className="w-2 h-2 rounded-full bg-[#5fd6d0]" />Completed</span></div></div>
            <div className="mt-5 flex items-end gap-3 h-44" data-testid="appt-chart">
              {bars.map((b) => (
                <div key={b.d} className="flex-1 flex flex-col items-center gap-2 h-full justify-end" title={`${b.d}: ${b.booked} booked, ${b.done} completed`}>
                  <div className="flex items-end gap-1 w-full justify-center flex-1">
                    <div className="w-2.5 rounded-t-full bg-[#1f3a5f]" style={{ height: `${(b.booked / maxBar) * 100}%`, minHeight: b.booked ? 6 : 2 }} />
                    <div className="w-2.5 rounded-t-full bg-[#5fd6d0]" style={{ height: `${(b.done / maxBar) * 100}%`, minHeight: b.done ? 6 : 2 }} />
                  </div>
                  <span className={`text-[11px] ${b.d === t ? 'font-semibold text-white' : 'text-gray-500'}`}>{b.d.slice(8)} {dayName(b.d)}</span>
                </div>
              ))}
            </div>
          </section>
          <section className={`${card} p-6 lg:col-span-2`}>
            <h2 className="text-base font-semibold text-white">Visits by department</h2><p className="text-xs text-gray-500">All appointments</p>
            <div className="flex items-center justify-center my-3 relative">
              <svg width="170" height="170" viewBox="0 0 180 180" className="-rotate-90"><circle cx="90" cy="90" r={R} fill="none" stroke="#eef1f3" strokeWidth="22" />
                {slices.map(([n, c], i) => { const len = (c / totalAppt) * C; const el = <circle key={n} cx="90" cy="90" r={R} fill="none" stroke={DONUT[i]} strokeWidth="22" strokeDasharray={`${Math.max(0, len - 3)} ${C}`} strokeDashoffset={-acc} strokeLinecap="round" />; acc += len; return el; })}</svg>
              <div className="absolute text-center"><p className="text-xs text-gray-500">Overall</p><p className="text-2xl font-semibold text-white">{slices.length ? totalAppt : 0}</p></div>
            </div>
            <ul className="space-y-1.5 text-sm">{slices.map(([n, c], i) => <li key={n} className="flex items-center justify-between"><span className="flex items-center gap-2 text-gray-300"><i className="w-2.5 h-2.5 rounded-full" style={{ background: DONUT[i] }} />{n}</span><span className="text-white font-medium">{Math.round((c / totalAppt) * 100)}%</span></li>)}</ul>
          </section>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <section className={`${card} p-6 lg:col-span-3`}>
            <div className="flex items-center justify-between mb-2"><h2 className="text-base font-semibold text-white">Doctors' schedule</h2><Link href={`${B}/scheduling`} className="text-xs text-blue-400 flex items-center gap-1">Scheduling <ArrowRight size={12} /></Link></div>
            <ul className="divide-y divide-gray-800">
              {dutyList.map((x) => (
                <li key={x.d.id} className="flex items-center gap-3 py-3">
                  <Avatar name={x.d.name} />
                  <div className="min-w-0 flex-1"><p className="text-sm font-medium text-white truncate">{x.d.name}</p><p className="text-xs text-gray-500">{db.departments.find((d) => d.id === x.d.departmentId)?.name} · {x.waiting} waiting</p></div>
                  <div className="text-right"><span className={`inline-block text-xs px-2.5 py-0.5 rounded-full border ${x.leave ? 'border-red-400 text-red-500' : 'border-[#5fd6d0] text-[#1b8a8f] bg-[#e9fbfa]'}`}>{x.leave ? 'Unavailable' : 'Available'}</span>
                    <p className="text-[11px] text-gray-500 mt-1">{x.leave ? 'On leave' : x.sessions.map((q) => `${to12(q.startTime)} - ${to12(q.endTime)}`).slice(0, 1).join('')}{!x.leave && ` · ${x.free}/${x.total} free`}</p></div>
                </li>
              ))}
              {!dutyList.length && <li className="py-6 text-sm text-gray-500 text-center">No doctor has OPD today.</li>}
            </ul>
          </section>
          <section className={`${card} p-6 lg:col-span-2`}>
            <h2 className="text-base font-semibold text-white mb-3">Needs attention</h2>
            <ul className="space-y-2.5">{attention.map((a) => (
              <li key={a.label}><Link href={a.href} className="flex items-center gap-3 p-3 rounded-xl bg-[#f4f6f7] hover:bg-[#e9fbfa] transition-colors">
                <span className="w-9 h-9 rounded-lg bg-[#a5f0ec] text-[#0e4f55] flex items-center justify-center shrink-0"><a.icon size={17} /></span>
                <span className="flex-1 text-sm text-white">{a.label}</span><span className="text-sm font-semibold text-white">{a.value}</span><ArrowRight size={14} className="text-gray-400" /></Link></li>))}</ul>
            <h3 className="text-sm font-semibold text-white mt-5 mb-2">Waiting for the doctor</h3>
            <ul className="space-y-2 text-sm">{waitingNow.map((a) => <li key={a.id} className="flex justify-between"><span className="text-gray-300"><b className="text-white">{tokenLabel(a.tokenNo)}</b> {fullName(patientOf(db, a.patientId))}</span><span className="text-gray-500">{minutesSince(a.checkedInAt)} min</span></li>)}{!waitingNow.length && <li className="text-gray-500">Nobody is waiting.</li>}</ul>
          </section>
        </div>

        <section className={`${card} p-6`} data-testid="appt-table">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h2 className="text-base font-semibold text-white">Patient appointments</h2>
            <div className="inline-flex p-1 rounded-2xl bg-gray-500/10 gap-1">{['All', 'Confirmed', 'Booked', 'Cancelled'].map((f) => <button key={f} type="button" onClick={() => setFilter(f)} className={`px-3 py-1.5 text-xs rounded-xl ${filter === f ? 'wn-tab-on bg-[#1f3a5f] text-white' : 'text-gray-400'}`}>{f}</button>)}</div>
            <Link href={`${B}/appointments`} className="text-xs text-blue-400">View all</Link>
          </div>
          <div className="flex items-center gap-2 p-2 rounded-2xl bg-[#e9fbfa] mb-4">
            <button type="button" onClick={() => setStripStart(addDays(stripStart, -5))} className="p-1.5 text-gray-500"><ChevronLeft size={16} /></button>
            <div className="flex-1 grid grid-cols-5 sm:grid-cols-10 gap-1 text-center">{strip.map((d) => (
              <button key={d} type="button" onClick={() => { setSel(d); setMonth(d.slice(0, 7)); }} className={`py-1.5 rounded-xl text-xs ${d === sel ? 'wn-tab-on bg-[#1f3a5f] text-white' : 'text-gray-500 hover:bg-white/60'}`}><span className="block text-[10px] opacity-80">{dayName(d)}</span><span className="block text-sm font-semibold">{d.slice(8)}</span></button>))}</div>
            <button type="button" onClick={() => setStripStart(addDays(stripStart, 5))} className="p-1.5 text-gray-500"><ChevronRight size={16} /></button>
          </div>
          <div className="overflow-x-auto"><table className="w-full text-sm">
            <thead><tr className="text-left"><th className="px-3 py-2">Name</th><th className="px-3 py-2">Time</th><th className="px-3 py-2">Doctor</th><th className="px-3 py-2">Visit</th><th className="px-3 py-2">Token</th><th className="px-3 py-2">Status</th></tr></thead>
            <tbody>{shown.map((a) => { const p = patientOf(db, a.patientId); return (
              <tr key={a.id} className="border-b border-gray-800">
                <td className="px-3 py-3"><Link href={`${B}/profile/${a.patientId}`} className="flex items-center gap-2 text-white"><Avatar name={fullName(p)} photo={p?.photo} size={28} />{fullName(p)}</Link></td>
                <td className="px-3 py-3">{to12(a.time)}</td><td className="px-3 py-3">{staffName(db, a.doctorId)}</td><td className="px-3 py-3">{a.reason || a.visitType}</td><td className="px-3 py-3">{tokenLabel(a.tokenNo)}</td><td className="px-3 py-3"><Pill value={a.status} /></td>
              </tr>); })}
              {!shown.length && <tr><td colSpan={6} className="px-3 py-8 text-center text-gray-500">No appointments on this day.</td></tr>}</tbody>
          </table></div>
        </section>

        <section className={`${card} p-6`}>
          <h2 className="text-base font-semibold text-white mb-4">Patient flow: from enquiry to follow-up</h2>
          <ol className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3" data-testid="flow-steps">
            {steps.map((x) => (
              <li key={x.n}><Link href={x.href} data-step={x.n} className="block h-full p-3 rounded-xl bg-[#f4f6f7] hover:bg-[#e9fbfa] transition-colors">
                <div className="flex items-center gap-2 mb-2"><span className="w-6 h-6 rounded-full bg-[#a5f0ec] text-[#0e4f55] text-xs font-bold flex items-center justify-center">{x.n}</span><x.icon size={15} className="text-gray-400" /></div>
                <p className="text-sm font-medium text-white leading-tight">{x.title}</p><p className="text-lg font-semibold text-blue-400 mt-1">{x.metric}</p><p className="text-xs text-gray-500">{x.note}</p></Link></li>))}
          </ol>
        </section>
        <p className="text-xs text-gray-500 flex items-center gap-1.5"><ClipboardList size={13} /> Reception data is stored as JSON in this browser. Use Hospital Administration, Saved data, to download a backup.</p>
      </div>

      <aside className="space-y-6">
        <section className={`${card} p-5`}>
          <div className="flex items-center justify-between mb-3"><h2 className="text-base font-semibold text-white">{new Date(y, m - 1, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</h2>
            <div className="flex gap-1"><button type="button" onClick={() => shiftMonth(-1)} className="p-1.5 text-gray-500" aria-label="Previous month"><ChevronLeft size={16} /></button><button type="button" onClick={() => shiftMonth(1)} className="p-1.5 text-gray-500" aria-label="Next month"><ChevronRight size={16} /></button></div></div>
          <div className="grid grid-cols-7 gap-y-1 text-center text-xs">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <span key={d} className="text-gray-500 py-1">{d}</span>)}
            {cells.map((d, i) => d ? (
              <button key={d} type="button" onClick={() => setSel(d)} title={`${dayLoad(d)} appointment(s)`} className={`mx-auto w-8 h-8 rounded-lg text-sm relative ${d === sel ? 'wn-tab-on bg-[#1f3a5f] text-white' : d === t ? 'bg-[#a5f0ec] text-[#0e4f55]' : 'text-white hover:bg-[#e9fbfa]'}`}>{Number(d.slice(8))}{dayLoad(d) > 0 && d !== sel && <i className="absolute bottom-0.5 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-[#5fd6d0]" />}</button>
            ) : <span key={`e${i}`} />)}
          </div>
        </section>
        <section className={`${card} p-5`}>
          <div className="flex items-center justify-between mb-3"><h2 className="text-base font-semibold text-white">{new Date(`${sel}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</h2><Link href={`${B}/appointments`} className="w-8 h-8 rounded-lg bg-[#1f3a5f] !text-white flex items-center justify-center text-lg" aria-label="Book appointment">+</Link></div>
          <ul className="space-y-2">
            {dayAppts.slice(0, 6).map((a) => <li key={a.id} className="p-3 rounded-xl bg-[#e9fbfa]"><p className="text-sm font-medium text-white">{fullName(patientOf(db, a.patientId))}</p><p className="text-xs text-gray-500">{staffName(db, a.doctorId)} · {to12(a.time)}</p></li>)}
            {!dayAppts.length && <li className="text-sm text-gray-500 py-2">Nothing booked.{selDocs.length ? ` ${selDocs.length} doctor(s) have OPD.` : ''}</li>}
          </ul>
        </section>
        <section className={`${card} p-5`}>
          <h2 className="text-base font-semibold text-white mb-3">Recent activity</h2>
          <ul className="space-y-4">{recent.map((e, i) => (
            <li key={i} className="flex gap-3"><span className="w-9 h-9 rounded-full bg-[#a5f0ec] text-[#0e4f55] flex items-center justify-center shrink-0"><e.icon size={16} /></span>
              <div><p className="text-sm text-white leading-snug">{e.text}</p><p className="text-xs text-gray-500 mt-0.5">{dateTimeOf(e.at)}</p></div></li>))}
            {!recent.length && <li className="text-sm text-gray-500">No activity yet.</li>}</ul>
        </section>
      </aside>
    </div>
  );
}
void (null as unknown as Row);
