"use client";
/**
 * OT Scheduling > Surgery Calendar: every booked surgery (OT requests with a schedule) on a week or month calendar.
 * Read-only view of the same OT data as OT Requests / Booking; the work itself (Surgery Form, Edit) stays there.
 */
import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { CalendarDays, ChevronLeft, ChevronRight, Clock, MapPin, Stethoscope, UserRound } from 'lucide-react';
import { useDb, type Row } from '@/data/db';
import { fullName, patientOf, staffName } from '@/data/receptionActions';
import { doctorsOf } from '@/data/receptionActions';
import { otDay, otEnd, otPriority, otRoomList, localDay } from '@/data/otIcu';
import { Dialog } from '@/features/ipd/parts';
import { useMounted } from '@/features/admin/ui';
import { ErBadge } from '@/features/common/ErBadge';
import { Badge } from './parts';
import { OtDetail, otStatus } from './OtRequestsPage';

const STATUS_COLOR: Record<string, string> = {
  'Scheduled': '#3a46b5', 'Pre-op Pending': '#d98a3a', 'Ready for Surgery': '#0f8a8a', 'In Progress': '#b3261e', 'Completed': '#1d7a43', 'Cancelled': '#8a94a0', 'Rejected': '#8a94a0',
};
const SHOWN = ['Scheduled', 'Pre-op Pending', 'Ready for Surgery', 'In Progress', 'Completed'];
const tm = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true }) : '');
const ymd = (d: Date) => localDay(d.toISOString());
const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const startOfWeek = (d: Date) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); const wd = (x.getDay() + 6) % 7; return addDays(x, -wd); }; // Monday
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export default function SurgeryCalendar() {
  const mounted = useMounted(); const db = useDb();
  const [view, setView] = useState<'week' | 'month'>('week');
  const [anchor, setAnchor] = useState(() => new Date());
  const [fl, setFl] = useState({ room: '', surgeon: '', status: '', closed: false });
  const [open, setOpen] = useState<Row | null>(null);

  const all = useMemo(() => (db.otRequests || []).filter((r) => r.scheduledAt), [db.otRequests]);
  if (!mounted) return <div className="evs"><p className="evs-hint">Loading...</p></div>;

  const rows = all.filter((r) => {
    const s = otStatus(r);
    if (!fl.closed && !SHOWN.includes(s)) return false;
    if (fl.status && s !== fl.status) return false;
    if (fl.room && r.otRoom !== fl.room) return false;
    if (fl.surgeon && r.surgeonId !== fl.surgeon) return false;
    return true;
  });
  const byDay = new Map<string, Row[]>();
  for (const r of rows) { const k = otDay(r); byDay.set(k, [...(byDay.get(k) || []), r]); }
  for (const v of byDay.values()) v.sort((a, b) => String(a.scheduledAt).localeCompare(String(b.scheduledAt)));

  const today = ymd(new Date());
  const weekStart = startOfWeek(anchor);
  const monthStart = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const gridStart = startOfWeek(monthStart);
  const days = view === 'week' ? Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)) : Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  const rangeFrom = ymd(days[0]); const rangeTo = ymd(days[days.length - 1]);
  const inRange = rows.filter((r) => otDay(r) >= rangeFrom && otDay(r) <= rangeTo && (view === 'week' || new Date(r.scheduledAt).getMonth() === anchor.getMonth()));
  const count = (s: string) => inRange.filter((r) => otStatus(r) === s).length;
  const waiting = (db.otRequests || []).filter((r) => ['Requested', 'Approved'].includes(String(r.status))).length;
  const title = view === 'week'
    ? `${days[0].toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })} - ${days[6].toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}`
    : anchor.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
  const move = (n: number) => setAnchor((a) => (view === 'week' ? addDays(a, 7 * n) : new Date(a.getFullYear(), a.getMonth() + n, 1)));

  const card = (r: Row, compact = false) => {
    const s = otStatus(r); const c = STATUS_COLOR[s] || '#3a4a5c'; const p = patientOf(db, r.patientId); const em = otPriority(r.priority) === 'Emergency';
    return (
      <button key={r.id} type="button" onClick={() => setOpen(r)} data-testid={`cal-ot-${r.otNo}`} title={`${r.otNo} · ${r.procedureDone || r.procedure} · ${fullName(p)}`}
        style={{ display: 'block', width: '100%', textAlign: 'left', background: '#fff', border: '1px solid #dfe6ee', borderLeft: `4px solid ${c}`, borderRadius: 4, padding: compact ? '3px 6px' : '6px 8px', marginBottom: 5, cursor: 'pointer', fontSize: compact ? 11 : 12, boxShadow: '0 1px 2px rgba(0,0,0,.05)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontWeight: 700, color: c }}><Clock size={compact ? 10 : 12} />{tm(r.scheduledAt)}{!compact && <span style={{ color: '#6b7785', fontWeight: 500 }}>- {tm(otEnd(r))}</span>}{em && <span style={{ marginLeft: 'auto', color: '#b3261e', fontSize: 10 }}>EMERGENCY</span>}</div>
        <div style={{ fontWeight: 600, color: '#1f2d3d', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.procedureDone || r.procedure}</div>
        {!compact && <>
          <div className="evs-sub" style={{ display: 'flex', alignItems: 'center', gap: 4 }}><UserRound size={11} />{fullName(p) || '-'}<ErBadge db={db} patientId={r.patientId} block={false} /></div>
          <div className="evs-sub" style={{ display: 'flex', alignItems: 'center', gap: 4 }}><MapPin size={11} />{r.otRoom || '-'}</div>
          <div className="evs-sub" style={{ display: 'flex', alignItems: 'center', gap: 4 }}><Stethoscope size={11} />{staffName(db, r.surgeonId) || '-'}</div>
          <div style={{ marginTop: 3 }}><Badge v={s} /></div>
        </>}
      </button>);
  };

  const navBtn: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', height: 28, minWidth: 28, padding: '0 8px', border: '1px solid #b9c4d1', background: '#fff', cursor: 'pointer', fontSize: 12 };
  return (
    <div className="evs" data-testid="ot-calendar">
      <h1 className="evs-h1">Surgery Calendar</h1>
      <div className="evs-bar" style={{ flexWrap: 'wrap', gap: 8 }}>
        <span className="flex items-center gap-1.5">
          <button type="button" style={navBtn} onClick={() => move(-1)} aria-label="Previous" data-testid="cal-prev"><ChevronLeft size={15} /></button>
          <button type="button" style={navBtn} onClick={() => setAnchor(new Date())} data-testid="cal-today">Today</button>
          <button type="button" style={navBtn} onClick={() => move(1)} aria-label="Next" data-testid="cal-next"><ChevronRight size={15} /></button>
          <b style={{ fontSize: 14, marginLeft: 6, display: 'inline-flex', alignItems: 'center', gap: 6 }}><CalendarDays size={16} />{title}</b>
        </span>
        <span className="flex items-center gap-1.5" style={{ marginLeft: 'auto' }}>
          {(['week', 'month'] as const).map((v) => <button key={v} type="button" onClick={() => setView(v)} data-testid={`cal-view-${v}`} style={{ ...navBtn, background: view === v ? '#1b6fb8' : '#fff', color: view === v ? '#fff' : '#33445a', borderColor: view === v ? '#1b6fb8' : '#b9c4d1', fontWeight: 600 }}>{v === 'week' ? 'Week' : 'Month'}</button>)}
        </span>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 8, padding: '10px 12px 2px' }}>
        {[['Booked in view', inRange.length, '#1b7fc7'], ['Scheduled', count('Scheduled') + count('Pre-op Pending'), '#3a46b5'], ['Ready for Surgery', count('Ready for Surgery'), '#0f8a8a'], ['In Progress', count('In Progress'), '#b3261e'], ['Completed', count('Completed'), '#1d7a43'], ['Waiting to schedule', waiting, '#d98a3a']].map(([l, v, c]) => (
          <div key={String(l)} style={{ background: '#fff', border: '1px solid #dfe6ee', borderLeft: `4px solid ${c}`, borderRadius: 6, padding: '6px 10px' }}>
            <div style={{ fontSize: 11, color: '#5b6876', fontWeight: 600 }}>{l}</div><div style={{ fontSize: 20, fontWeight: 700, color: String(c), lineHeight: 1.2 }}>{v}</div>
          </div>))}
      </div>

      <div className="flex items-center gap-2 flex-wrap" style={{ padding: '8px 12px' }}>
        <select value={fl.room} onChange={(e) => setFl({ ...fl, room: e.target.value })} data-testid="cal-f-room"><option value="">OT Room: All</option>{otRoomList(db).map((r) => <option key={r.id} value={r.name}>{r.name}</option>)}</select>
        <select value={fl.surgeon} onChange={(e) => setFl({ ...fl, surgeon: e.target.value })} data-testid="cal-f-surgeon"><option value="">Surgeon: All</option>{doctorsOf(db).map((d) => <option key={d.id} value={d.id}>{String(d.name)}</option>)}</select>
        <select value={fl.status} onChange={(e) => setFl({ ...fl, status: e.target.value })} data-testid="cal-f-status"><option value="">Status: All</option>{[...SHOWN, ...(fl.closed ? ['Cancelled'] : [])].map((s) => <option key={s}>{s}</option>)}</select>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, cursor: 'pointer' }}><input type="checkbox" checked={fl.closed} onChange={(e) => setFl({ ...fl, closed: e.target.checked, status: '' })} /> Show cancelled</label>
        <span className="flex items-center gap-3 flex-wrap" style={{ marginLeft: 'auto', fontSize: 11, color: '#5b6876' }}>
          {SHOWN.map((s) => <span key={s} className="flex items-center gap-1"><i style={{ width: 10, height: 10, background: STATUS_COLOR[s], display: 'inline-block', borderRadius: 2 }} />{s}</span>)}
        </span>
      </div>

      <div style={{ padding: '0 12px 14px', overflowX: 'auto' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(130px, 1fr))', border: '1px solid #cfd9e4', minWidth: 910 }} data-testid={`cal-${view}`}>
          {WEEKDAYS.map((w) => <div key={w} style={{ background: '#2f8fd8', color: '#fff', fontWeight: 700, fontSize: 12, padding: '6px 8px', textAlign: 'center' }}>{w}</div>)}
          {days.map((d) => {
            const k = ymd(d); const list = byDay.get(k) || []; const other = view === 'month' && d.getMonth() !== anchor.getMonth(); const isToday = k === today;
            const shown = view === 'month' ? list.slice(0, 3) : list;
            return (
              <div key={k} data-testid={`cal-day-${k}`} style={{ borderTop: '1px solid #dfe6ee', borderRight: '1px solid #eef2f6', background: isToday ? '#eef6ff' : other ? '#f7f9fb' : '#fff', minHeight: view === 'week' ? 380 : 118, padding: 6, opacity: other ? 0.6 : 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 5 }}>
                  <span style={{ fontWeight: 700, fontSize: 12.5, color: isToday ? '#fff' : '#33445a', background: isToday ? '#1b6fb8' : 'transparent', borderRadius: 10, padding: isToday ? '1px 7px' : 0 }}>{view === 'week' ? d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) : d.getDate()}</span>
                  {list.length > 0 && <span style={{ fontSize: 10.5, color: '#5b6876' }}>{list.length} OT</span>}
                </div>
                {shown.map((r) => card(r, view === 'month'))}
                {view === 'month' && list.length > 3 && <button type="button" className="evs-link" style={{ fontSize: 11 }} onClick={() => { setAnchor(d); setView('week'); }}>+{list.length - 3} more</button>}
                {view === 'week' && !list.length && <p className="evs-sub" style={{ textAlign: 'center', marginTop: 20 }}>No surgery</p>}
              </div>);
          })}
        </div>
        {!all.length && <p className="evs-hint" style={{ marginTop: 10 }}>No surgery is scheduled yet. Reception schedules OT requests in OT Management; booked surgeries appear here.</p>}
      </div>

      {open && <Dialog title={`OT ${open.otNo} · ${fullName(patientOf(db, open.patientId))}`} onClose={() => setOpen(null)} testid="cal-detail" width={900}>
        {(() => { const r = db.otRequests.find((x) => x.id === open.id) || open; return <OtDetail db={db} r={r} />; })()}
        <div className="flex justify-end gap-2" style={{ marginTop: 12 }}>
          <button type="button" className="ecl-ibtn" style={{ background: '#6b7785' }} onClick={() => setOpen(null)}><span>Close</span></button>
          <Link href="/ot/scheduling/booking" className="ecl-ibtn evs-save" data-testid="cal-open-booking"><span>Open in OT Requests / Booking</span></Link>
        </div>
      </Dialog>}
    </div>
  );
}
