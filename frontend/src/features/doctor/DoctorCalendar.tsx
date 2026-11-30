"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { useAuthStore } from '@/lib/store';
import { useDb, type Row } from '@/data/db';
import { doctorsOf, fullName, patientOf, tokenLabel } from '@/data/receptionActions';
import { WEEKDAYS, addDays, leaveOn, sessionsOn, todayStr, weekdayOf } from '@/data/slots';
import { useMounted } from '@/features/admin/ui';
import { Alert, SearchSelect } from '@/features/reception/parts';
import { myDoctorId } from '@/features/doctor/DoctorAppointments';

const card = 'bg-dark-secondary border border-gray-800 rounded-2xl';
const to12 = (t: string) => { if (!t || !t.includes(':')) return t || '-'; const [h, m] = t.split(':').map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`; };
const LEGEND: [string, string, string][] = [['Booked', 'bg-[#dbe7f7] border-[#b6cdee] text-[#1f3a5f]', '#7aa2d8'], ['Checked-in', 'bg-amber-50 border-amber-200 text-amber-700', '#f5b942'], ['In consultation', 'bg-[#1f3a5f] border-[#1f3a5f] text-white wn-tab-on', '#1f3a5f'], ['Completed', 'bg-[#e9fbfa] border-[#bfeeed] text-[#0e4f55]', '#5fd6d0'], ['Cancelled', 'bg-gray-100 border-gray-200 text-gray-400 line-through', '#c4c9cd'], ['No-show', 'bg-red-50 border-red-200 text-red-600', '#f28b82']];
const chipCls = (s: string) => (LEGEND.find((l) => l[0] === s) || LEGEND[0])[1];
const monthOf = (d: string) => d.slice(0, 7);

/** Calendar of the signed-in doctor's own appointments (day, week and month). Data comes from the hospital records saved in this browser. */
export default function DoctorCalendar() {
  const db = useDb();
  const mounted = useMounted();
  const user = useAuthStore((s) => s.user);
  const [view, setView] = useState<'day' | 'week' | 'month'>('week');
  const [cursor, setCursor] = useState(todayStr());
  const [pick, setPick] = useState('');
  if (!mounted) return <div className="py-16 text-center text-sm text-gray-400">Loading...</div>;

  const t = todayStr();
  const mine = myDoctorId(db, user);
  const doctorId = mine || pick;
  const doc = db.staff.find((s) => s.id === doctorId);
  const appts = db.appointments.filter((a) => a.doctorId === doctorId);
  const on = (d: string) => appts.filter((a) => a.date === d).sort((a, b) => String(a.time).localeCompare(String(b.time)));
  const idx = WEEKDAYS.indexOf(weekdayOf(cursor) as any);
  const weekStart = addDays(cursor, -idx);
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const first = `${monthOf(cursor)}-01`; const lead = WEEKDAYS.indexOf(weekdayOf(first) as any);
  const gridStart = addDays(first, -lead);
  const monthDays = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  const dim = new Date(Number(cursor.slice(0, 4)), Number(cursor.slice(5, 7)), 0).getDate();
  const monthRows = lead + dim > 35 ? 6 : 5;

  const step = (n: number) => setCursor(view === 'day' ? addDays(cursor, n) : view === 'week' ? addDays(cursor, 7 * n) : (() => { const d = new Date(Number(cursor.slice(0, 4)), Number(cursor.slice(5, 7)) - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`; })());
  const title = view === 'day' ? new Date(`${cursor}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
    : view === 'week' ? `${new Date(`${weekDays[0]}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} - ${new Date(`${weekDays[6]}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`
    : new Date(`${first}T00:00:00`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
  const shownDays = view === 'day' ? [cursor] : weekDays;
  const inRange = shownDays.flatMap((d) => on(d));

  const hourSet = new Set<number>(); for (let h = 8; h <= 18; h++) hourSet.add(h);
  appts.forEach((a) => { const h = Number(String(a.time).slice(0, 2)); if (!Number.isNaN(h) && shownDays.includes(a.date)) hourSet.add(h); });
  const hours = [...hourSet].sort((a, b) => a - b);

  const Chip = ({ a, compact }: { a: Row; compact?: boolean }) => (
    <Link href={`/front-office/profile/${a.patientId}`} title={`${fullName(patientOf(db, a.patientId))} · ${a.reason || a.visitType} · ${a.status}`} data-appt={a.id}
      className={`block px-2 py-1 rounded-lg border text-[11px] leading-tight font-medium truncate ${chipCls(a.status)}`}>{compact ? '' : `${to12(a.time)} `}{fullName(patientOf(db, a.patientId))}</Link>
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-2xl font-semibold text-white flex items-center gap-2"><CalendarDays size={24} className="text-blue-500" />Appointment Calendar</h1>
          <p className="text-sm text-gray-400 mt-1">{doc ? `Appointments of ${doc.name}${doc.specialization ? `, ${doc.specialization}` : ''}. Other doctors' bookings are not shown.` : 'Choose a doctor to see their calendar.'}</p></div>
        {!mine && <div className="w-64"><SearchSelect value={pick} onChange={setPick} placeholder="Select doctor" testId="cal-doctor" options={doctorsOf(db).map((d) => ({ value: d.id, label: d.name }))} /></div>}
      </div>
      {!mine && !pick && <Alert kind="info">This login is not linked to a doctor in Staff master. Pick a doctor above, or ask the administrator to link it.</Alert>}

      <div className={`${card} p-4 flex flex-wrap items-center gap-3`}>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setCursor(t)} className="px-3 py-2 rounded-xl border border-gray-700 text-sm" data-testid="cal-today">Today</button>
          <button type="button" onClick={() => step(-1)} className="p-2 rounded-xl border border-gray-700" aria-label="Previous" data-testid="cal-prev"><ChevronLeft size={16} /></button>
          <button type="button" onClick={() => step(1)} className="p-2 rounded-xl border border-gray-700" aria-label="Next" data-testid="cal-next"><ChevronRight size={16} /></button>
          <span className="text-base font-semibold text-white ml-1" data-testid="cal-title">{title}</span>
        </div>
        <div className="inline-flex p-1 rounded-2xl bg-gray-500/10 gap-1 ml-auto" role="tablist">{(['day', 'week', 'month'] as const).map((v) => <button key={v} role="tab" type="button" aria-selected={view === v} onClick={() => setView(v)} className={`px-4 py-1.5 text-sm font-medium rounded-xl capitalize ${view === v ? 'wn-tab-on bg-[#1f3a5f] text-white' : 'text-gray-400'}`} data-testid={`cal-view-${v}`}>{v}</button>)}</div>
        <div className="w-full flex flex-wrap gap-x-5 gap-y-1 text-xs text-gray-500">{LEGEND.map(([l, , col]) => <span key={l} className="flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-full" style={{ background: col }} />{l}</span>)}<span className="ml-auto">{view !== 'month' ? `${inRange.length} appointment${inRange.length === 1 ? '' : 's'} in view` : ''}</span></div>
      </div>

      {view === 'month' ? (
        <div className={`${card} overflow-hidden`} data-testid="cal-month">
          <div className="grid grid-cols-7 bg-[#f4f6f7] text-xs font-medium text-gray-500">{WEEKDAYS.map((w) => <div key={w} className="px-3 py-2">{w.slice(0, 3)}</div>)}</div>
          <div className="grid grid-cols-7">{monthDays.slice(0, monthRows * 7).map((d) => { const list = on(d); const other = monthOf(d) !== monthOf(cursor); const leave = leaveOn(db, doctorId, d); return (
            <div key={d} className={`min-h-[104px] p-2 border-t border-l border-gray-800 ${other ? 'bg-gray-500/5' : ''} ${d === t ? 'bg-[#e9fbfa]' : ''}`} data-day={d}>
              <button type="button" onClick={() => { setCursor(d); setView('day'); }} className={`text-xs font-semibold w-6 h-6 rounded-full ${d === t ? 'bg-[#1f3a5f] text-white wn-tab-on' : other ? 'text-gray-400' : 'text-white'}`}>{Number(d.slice(8))}</button>
              {leave && <span className="ml-1 text-[10px] text-red-500">Leave</span>}
              <div className="mt-1 space-y-1">{list.slice(0, 3).map((a) => <Chip key={a.id} a={a} />)}{list.length > 3 && <button type="button" onClick={() => { setCursor(d); setView('day'); }} className="text-[11px] text-blue-400">+{list.length - 3} more</button>}</div>
            </div>); })}</div>
        </div>
      ) : (
        <div className={`${card} overflow-x-auto`} data-testid="cal-grid">
          <div className="min-w-[760px]">
            <div className="grid bg-[#f4f6f7]" style={{ gridTemplateColumns: `72px repeat(${shownDays.length}, minmax(0, 1fr))` }}>
              <div />{shownDays.map((d) => { const leave = leaveOn(db, doctorId, d); const sess = sessionsOn(db, doctorId, d); return (
                <div key={d} className={`px-3 py-2 text-center border-l border-gray-800 ${d === t ? 'bg-[#e9fbfa]' : ''}`}><p className="text-xs text-gray-500">{weekdayOf(d).slice(0, 3)}</p>
                  <p className={`text-sm font-semibold ${d === t ? 'inline-block px-2 rounded-full bg-[#1f3a5f] text-white wn-tab-on' : 'text-white'}`}>{Number(d.slice(8))}</p>
                  <p className="text-[10px] text-gray-400">{leave ? 'On leave' : sess.length ? 'OPD day' : 'No OPD'}</p></div>); })}
            </div>
            {hours.map((h) => { const hh = String(h).padStart(2, '0'); return (
              <div key={h} className="grid border-t border-gray-800" style={{ gridTemplateColumns: `72px repeat(${shownDays.length}, minmax(0, 1fr))` }}>
                <div className="px-2 py-2 text-[11px] text-gray-400 text-right">{to12(`${hh}:00`)}</div>
                {shownDays.map((d) => { const list = on(d).filter((a) => Number(String(a.time).slice(0, 2)) === h); const sess = sessionsOn(db, doctorId, d).some((s) => `${hh}:00` >= String(s.startTime).slice(0, 5) && `${hh}:00` < String(s.endTime)) && !leaveOn(db, doctorId, d);
                  return <div key={d} className={`min-h-[52px] p-1 space-y-1 border-l border-gray-800 ${sess ? 'bg-emerald-500/5' : ''} ${d === t ? 'bg-[#e9fbfa]/40' : ''}`}>{list.map((a) => <Chip key={a.id} a={a} />)}</div>; })}
              </div>); })}
          </div>
        </div>
      )}
      {view === 'day' && !on(cursor).length && <p className="text-center text-sm text-gray-500">No appointments on this day.</p>}
    </div>
  );
}
