"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { useAuthStore } from '@/lib/store';
import { useDb, type Row } from '@/data/db';
import { doctorsOf, fullName, patientOf, tokenLabel } from '@/data/receptionActions';
import { WEEKDAYS, addDays, leaveOn, sessionsOn, todayStr, weekdayOf } from '@/data/slots';
// Every day counts as an OPD day: a day with no saved session shows the default 09:00-17:00 hours.
const daySessions = (db: any, doctorId: string, d: string): any[] => { const s = sessionsOn(db, doctorId, d); return s.length ? s : [{ id: 'default', startTime: '09:00', endTime: '17:00' }]; };
import { useMounted } from '@/features/admin/ui';
import { SearchSelect } from '@/features/reception/parts';
import { Dialog } from '@/features/ipd/parts';
import { myDoctorId } from '@/features/doctor/DoctorAppointments';
import { visitProgress } from '@/data/visitLink';
import { workspaceHref } from './VisitLinkParts';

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
  const [detail, setDetail] = useState<Row | null>(null); // the visit shown in the view-only pop-up
  if (!mounted) return <div className="evs"><p className="evs-hint">Loading...</p></div>;

  const t = todayStr();
  const mine = myDoctorId(db, user);
  const doctorId = mine || pick;
  const doc = db.staff.find((s) => s.id === doctorId);
  const all = !doctorId; // no doctor picked: every doctor's visits are shown together
  const appts = all ? db.appointments : db.appointments.filter((a) => a.doctorId === doctorId);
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

  /** A visit with a consultation opens that consultation (the step it is at); a plain booking opens the patient record. Unfinished earlier visits are ringed in amber. */
  const Chip = ({ a, compact }: { a: Row; compact?: boolean }) => {
    const v = visitProgress(db, a); const open = v.enc ? workspaceHref(v) : '';
    const left = v.done.filter(Boolean).length;
    return (
      <button type="button" onClick={() => setDetail(a)} data-appt={a.id} data-incomplete={v.incomplete || v.missed ? '1' : undefined}
        title={`${fullName(patientOf(db, a.patientId))} · ${a.reason || a.visitType} · ${a.status}${v.enc ? ` · ${left}/5 steps done${v.tests.total ? ` · ${v.tests.ready}/${v.tests.total} test reports ready` : ''}` : ''}${v.incomplete ? ' · NOT COMPLETED' : v.missed ? ' · patient never arrived' : ''}`}
        className={`block w-full text-left px-2 py-1 rounded-lg border text-[11px] leading-tight font-medium ${chipCls(a.status)} ${v.incomplete || v.missed ? 'ring-2 ring-amber-400' : ''}`}>
        {v.incomplete || v.missed ? <b className="text-amber-500">! </b> : null}{compact ? '' : `${to12(a.time)} `}{fullName(patientOf(db, a.patientId))}{all && <span className="block text-[10px] opacity-80">{String(db.staff.find((s) => s.id === a.doctorId)?.name || '')}</span>}{v.tests.total > 0 && <span className="ml-1 opacity-70">· {v.tests.ready}/{v.tests.total} tests</span>}
      </button>
    );
  };
  const incompleteCount = appts.filter((a) => { const v = visitProgress(db, a); return v.incomplete || v.missed; }).length;

  const line = '1px solid #dbe3ec'; const head = { background: '#c9ddf1', color: '#243a55' };
  const VIEWS = ['day', 'week', 'month'] as const;
  return (
    <div className="evs" data-testid="doctor-calendar">
      <h1 className="evs-h1">Doctor Calendar</h1>
      <div className="evs-info">
        <span style={{ marginRight: 'auto', fontWeight: 700, fontSize: 13 }} className="flex items-center gap-2"><CalendarDays size={16} />Doctor Calendar <span className="evs-sub" style={{ fontWeight: 400 }}>{doc ? `${doc.name}${doc.specialization ? `, ${doc.specialization}` : ''} · other doctors' bookings are not shown` : 'all doctors'}</span></span>
        <span style={{ borderLeft: '4px solid #1e9bea', paddingLeft: 8 }}>In view: <b>{view === 'month' ? monthDays.filter((d) => monthOf(d) === monthOf(cursor)).reduce((n, d) => n + on(d).length, 0) : inRange.length}</b></span>
        <span style={{ borderLeft: '4px solid #f5b942', paddingLeft: 8 }}>Not completed: <b>{incompleteCount}</b></span>
      </div>
      <div className="evs-tabs" style={{ gridTemplateColumns: `repeat(${VIEWS.length}, minmax(0, 1fr))` }} role="tablist">
        {VIEWS.map((v) => <button key={v} role="tab" type="button" aria-selected={view === v} onClick={() => setView(v)} className={`evs-tab ${view === v ? 'on' : ''}`} data-testid={`cal-view-${v}`}>{v.toUpperCase()} VIEW</button>)}
      </div>
      <div className="evs-bar" style={{ flexWrap: 'wrap', gap: 8 }}>
        <span className="flex items-center gap-2">
          <button type="button" onClick={() => setCursor(t)} className="ecl-ibtn evs-save" style={{ height: 28 }} data-testid="cal-today">Today</button>
          <button type="button" onClick={() => step(-1)} className="ecl-ibtn" style={{ width: 30, height: 28 }} aria-label="Previous" data-testid="cal-prev"><ChevronLeft size={15} /></button>
          <button type="button" onClick={() => step(1)} className="ecl-ibtn" style={{ width: 30, height: 28 }} aria-label="Next" data-testid="cal-next"><ChevronRight size={15} /></button>
          <b style={{ fontSize: 14, color: '#0d3b6e', marginLeft: 4 }} data-testid="cal-title">{title}</b>
        </span>
        {!mine && <div style={{ width: 240 }}><SearchSelect value={pick || '__all'} onChange={(v: string) => setPick(v === '__all' ? '' : v)} placeholder="All doctors" testId="cal-doctor" options={[{ value: '__all', label: 'All doctors' }, ...doctorsOf(db).map((d) => ({ value: d.id, label: d.name }))]} /></div>}
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-1 evs-sub" style={{ padding: '6px 14px' }}>{LEGEND.map(([l, , col]) => <span key={l} className="flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-full" style={{ background: col }} />{l}</span>)}<span className="flex items-center gap-1.5" data-testid="cal-incomplete-legend"><i className="w-2.5 h-2.5 rounded-full ring-2 ring-amber-400" />Not completed{incompleteCount ? ` (${incompleteCount})` : ''}{incompleteCount ? <Link href="/doctor/appointments/today?view=incomplete" className="evs-link">review</Link> : null}</span><span className="flex items-center gap-1.5"><i className="w-2.5 h-2.5" style={{ background: '#e3f6ec' }} />OPD session hours</span></div>

      <div style={{ padding: '6px 10px 14px' }}>
      {view === 'month' ? (
        <div style={{ border: line }} data-testid="cal-month">
          <div className="grid grid-cols-7 text-xs font-semibold" style={head}>{WEEKDAYS.map((w) => <div key={w} className="px-3 py-2" style={{ borderLeft: line }}>{w.slice(0, 3).toUpperCase()}</div>)}</div>
          <div className="grid grid-cols-7">{monthDays.slice(0, monthRows * 7).map((d) => { const list = on(d); const other = monthOf(d) !== monthOf(cursor); const leave = leaveOn(db, doctorId, d); return (
            <div key={d} className="min-h-[104px] p-2" style={{ borderTop: line, borderLeft: line, background: d === t ? '#e9f4fd' : other ? '#f6f8fa' : '#fff' }} data-day={d}>
              <button type="button" onClick={() => { setCursor(d); setView('day'); }} className="text-xs font-semibold w-6 h-6 rounded-full" style={d === t ? { background: '#1b7fc7', color: '#fff' } : { color: other ? '#a0a8b2' : '#243a55' }}>{Number(d.slice(8))}</button>
              {leave && <span className="ml-1 text-[10px]" style={{ color: '#c62828' }}>Leave</span>}
              <div className="mt-1 space-y-1">{list.slice(0, 3).map((a) => <Chip key={a.id} a={a} />)}{list.length > 3 && <button type="button" onClick={() => { setCursor(d); setView('day'); }} className="evs-link">+{list.length - 3} more</button>}</div>
            </div>); })}</div>
        </div>
      ) : (
        <div style={{ border: line, overflowX: 'auto' }} data-testid="cal-grid">
          <div className="min-w-[760px]">
            <div className="grid" style={{ ...head, gridTemplateColumns: `72px repeat(${shownDays.length}, minmax(0, 1fr))` }}>
              <div />{shownDays.map((d) => { const leave = leaveOn(db, doctorId, d); const sess = daySessions(db, doctorId, d); return (
                <div key={d} className="px-3 py-2 text-center" style={{ borderLeft: line, background: d === t ? '#a9cdef' : undefined }}><p className="text-xs font-semibold">{weekdayOf(d).slice(0, 3).toUpperCase()}</p>
                  <p className="text-sm font-bold" style={d === t ? { display: 'inline-block', padding: '0 8px', borderRadius: 9999, background: '#1b7fc7', color: '#fff' } : undefined}>{Number(d.slice(8))}</p>
                  <p className="text-[10px]" style={{ color: leave ? '#c62828' : '#4a6280' }}>{leave ? 'On leave' : sess.length ? 'OPD day' : 'No OPD'}</p>
                  <p className="text-[11px] font-semibold" style={{ color: '#0d59a0', marginTop: 2 }} data-testid={`cal-count-${d}`}>{(() => { const k = on(d).filter((a) => !['Cancelled', 'No-show'].includes(a.status)).length; return k ? `${k} visit${k === 1 ? '' : 's'}` : 'No visits'; })()}</p></div>); })}
            </div>
            {hours.map((h) => { const hh = String(h).padStart(2, '0'); return (
              <div key={h} className="grid" style={{ borderTop: line, gridTemplateColumns: `72px repeat(${shownDays.length}, minmax(0, 1fr))` }}>
                <div className="px-2 py-2 text-[11px] text-right" style={{ color: '#6b7480', background: '#f6f8fa' }}>{to12(`${hh}:00`)}</div>
                {shownDays.map((d) => { const list = on(d).filter((a) => Number(String(a.time).slice(0, 2)) === h); const sess = daySessions(db, doctorId, d).some((s) => `${hh}:00` >= String(s.startTime).slice(0, 5) && `${hh}:00` < String(s.endTime)) && !leaveOn(db, doctorId, d);
                  return <div key={d} className="min-h-[52px] p-1 space-y-1" style={{ borderLeft: line, background: d === t ? '#f1f8fe' : sess ? '#f3fbf6' : '#fff' }}>{list.map((a) => <Chip key={a.id} a={a} />)}</div>; })}
              </div>); })}
          </div>
        </div>
      )}
      {view === 'day' && !on(cursor).length && <p className="evs-none">No appointments on this day.</p>}
      </div>
      {detail && (() => { const a = detail; const p = patientOf(db, a.patientId); const rows: [string, string][] = [['Patient', `${fullName(p)}${p?.uhid ? ` · ${p.uhid}` : ''}`], ['Doctor', String(db.staff.find((s) => s.id === a.doctorId)?.name || '-')], ['Date', String(a.date || '').split('-').reverse().join('/')], ['Time', a.time ? to12(a.time) : '-'], ['Token', tokenLabel(a.tokenNo)], ['Visit', String(a.reason || a.visitType || '-')], ['Type', a.source === 'Walk-in' ? 'Walk-in' : String(a.visitType || '-')], ['Status', String(a.status || '-')]];
        return <Dialog title="Visit Details" onClose={() => setDetail(null)} testid="cal-detail" width={520} center><table className="evs-table" data-testid="cal-detail-table"><tbody>{rows.map(([k, val]) => <tr key={k}><th style={{ width: 130, textAlign: 'left' }}>{k}</th><td>{val}</td></tr>)}</tbody></table></Dialog>; })()}
    </div>
  );
}
