"use client";
/**
 * OT Scheduling pages built on the OT Management data (read-only views; the work itself is done in OT Requests / Booking):
 *  - OT Availability: each OT room's day on a timeline, booked blocks and free slots of a chosen length.
 *  - Emergency OT: emergency OT requests, how long they wait, and which OT rooms are free now.
 *  - Surgery Queue: the day's surgeries as a queue board (Waiting -> Ready -> In OT -> Completed), with delays.
 */
import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, ChevronLeft, ChevronRight, Clock, MapPin, Stethoscope, UserRound } from 'lucide-react';
import { useDb, type Db, type Row } from '@/data/db';
import { fullName, patientOf, staffName } from '@/data/receptionActions';
import { OT_HOLDS_SLOT, localDay, otDay, otEnd, otPriority, otRoomList, type OtRoom } from '@/data/otIcu';
import { Dialog } from '@/features/ipd/parts';
import { useMounted } from '@/features/admin/ui';
import { ErBadge } from '@/features/common/ErBadge';
import { Badge } from './parts';
import { OtDetail, otStatus } from './OtRequestsPage';

// ---------------------------------------------------------------- shared
const STATUS_COLOR: Record<string, string> = {
  'Requested': '#d98a3a', 'Scheduled': '#3a46b5', 'Pre-op Pending': '#d98a3a', 'Ready for Surgery': '#0f8a8a', 'In Progress': '#b3261e', 'Completed': '#1d7a43', 'Cancelled': '#8a94a0', 'Rejected': '#8a94a0',
};
const tm = (iso?: string | number) => (iso ? new Date(iso).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true }) : '');
const dOnly = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '-');
const today = () => localDay(new Date().toISOString());
const shiftDay = (d: string, n: number) => { const x = new Date(`${d}T00:00:00`); x.setDate(x.getDate() + n); return localDay(x.toISOString()); };
const mins = (ms: number) => { const m = Math.max(0, Math.round(ms / 60000)); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`; };
/** Re-render every minute (clocks, delays, "free now"). */
const useNow = () => { const [n, setN] = useState(() => Date.now()); useEffect(() => { const t = setInterval(() => setN(Date.now()), 60000); return () => clearInterval(t); }, []); return n; };
/** Time a surgery takes in its room: actual times once started / done, else the booking. */
const span = (r: Row): [number, number] => {
  const s = new Date(r.startedAt || r.scheduledAt).getTime();
  const e = r.endedAt ? new Date(r.endedAt).getTime() : otStatus(r) === 'In Progress' ? Math.max(Date.now(), new Date(otEnd(r)).getTime()) : new Date(otEnd(r)).getTime();
  return [s, e];
};
const inRoom = (db: Db, room: string) => (db.otRequests || []).filter((r) => r.otRoom === room && r.scheduledAt && (OT_HOLDS_SLOT.includes(otStatus(r)) || otStatus(r) === 'Completed'));
const busyAt = (db: Db, room: string, t: number) => inRoom(db, room).find((r) => { const [s, e] = span(r); return s <= t && t < e && otStatus(r) !== 'Completed'; });

const Stats = ({ items }: { items: [string, React.ReactNode, string, (() => void)?, boolean?][] }) => (
  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 8, padding: '10px 12px 2px' }}>
    {items.map(([l, v, c, onClick, on]) => (
      <button key={l} type="button" onClick={onClick} disabled={!onClick} style={{ textAlign: 'left', background: on ? '#f4f8fd' : '#fff', border: '1px solid #dfe6ee', borderLeft: `4px solid ${c}`, borderRadius: 6, padding: '6px 10px', cursor: onClick ? 'pointer' : 'default', boxShadow: on ? `0 0 0 2px ${c}40` : 'none' }}>
        <div style={{ fontSize: 11, color: '#5b6876', fontWeight: 600 }}>{l}</div><div style={{ fontSize: 20, fontWeight: 700, color: c, lineHeight: 1.2 }}>{v}</div>
      </button>))}
  </div>);
const navBtn: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', height: 28, minWidth: 28, padding: '0 8px', border: '1px solid #b9c4d1', background: '#fff', cursor: 'pointer', fontSize: 12 };
const DayNav = ({ day, setDay }: { day: string; setDay: (d: string) => void }) => (
  <span className="flex items-center gap-1.5">
    <button type="button" style={navBtn} onClick={() => setDay(shiftDay(day, -1))} aria-label="Previous day" data-testid="day-prev"><ChevronLeft size={15} /></button>
    <button type="button" style={navBtn} onClick={() => setDay(today())} data-testid="day-today">Today</button>
    <button type="button" style={navBtn} onClick={() => setDay(shiftDay(day, 1))} aria-label="Next day" data-testid="day-next"><ChevronRight size={15} /></button>
    <input type="date" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} style={{ height: 28 }} data-testid="day-pick" />
    <b style={{ fontSize: 14, marginLeft: 4 }}>{new Date(`${day}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' })}</b>
  </span>);

/** Small surgery card (calendar style). */
function OtCard({ db, r, onOpen, extra }: { db: Db; r: Row; onOpen: (r: Row) => void; extra?: React.ReactNode }) {
  const s = otStatus(r); const c = STATUS_COLOR[s] || '#3a4a5c'; const em = otPriority(r.priority) === 'Emergency';
  return (
    <button type="button" onClick={() => onOpen(r)} data-testid={`otcard-${r.otNo}`}
      style={{ display: 'block', width: '100%', textAlign: 'left', background: '#fff', border: '1px solid #dfe6ee', borderLeft: `4px solid ${c}`, borderRadius: 4, padding: '7px 9px', marginBottom: 7, cursor: 'pointer', fontSize: 12, boxShadow: '0 1px 2px rgba(0,0,0,.05)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontWeight: 700, color: c }}><Clock size={12} />{r.scheduledAt ? `${tm(r.scheduledAt)} - ${tm(otEnd(r))}` : 'Not scheduled'}<span style={{ marginLeft: 'auto', color: '#33445a', fontWeight: 600 }}>{r.otNo}</span></div>
      <div style={{ fontWeight: 600, color: '#1f2d3d', marginTop: 2 }}>{r.procedureDone || r.procedure}{em && <span style={{ marginLeft: 6, color: '#b3261e', fontSize: 10, fontWeight: 700 }}>EMERGENCY</span>}</div>
      <div className="evs-sub" style={{ display: 'flex', alignItems: 'center', gap: 4 }}><UserRound size={11} />{fullName(patientOf(db, r.patientId)) || '-'} · {r.admissionNo}<ErBadge db={db} patientId={r.patientId} block={false} /></div>
      <div className="evs-sub" style={{ display: 'flex', alignItems: 'center', gap: 4 }}><MapPin size={11} />{r.otRoom || '-'}<Stethoscope size={11} style={{ marginLeft: 6 }} />{staffName(db, r.surgeonId) || staffName(db, r.doctorId) || '-'}</div>
      <div style={{ marginTop: 4, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}><Badge v={s} />{extra}</div>
    </button>);
}
function DetailDialog({ db, r, onClose }: { db: Db; r: Row; onClose: () => void }) {
  const live = db.otRequests.find((x) => x.id === r.id) || r;
  return (
    <Dialog title={`OT ${live.otNo} · ${fullName(patientOf(db, live.patientId))}`} onClose={onClose} testid="otb-detail" width={900}>
      <OtDetail db={db} r={live} />
      <div className="flex justify-end gap-2" style={{ marginTop: 12 }}>
        <button type="button" className="ecl-ibtn" style={{ background: '#6b7785' }} onClick={onClose}><span>Close</span></button>
        <Link href="/ot/scheduling/booking" className="ecl-ibtn evs-save" data-testid="otb-open-booking"><span>Open in OT Requests / Booking</span></Link>
      </div>
    </Dialog>);
}
const Loading = () => <div className="evs"><p className="evs-hint">Loading...</p></div>;

// ================================================================ OT Availability
const DAY_FROM = 6; const DAY_TO = 22; // timeline 06:00 - 22:00
export function OtAvailabilityPage() {
  const mounted = useMounted(); const db = useDb(); const now = useNow();
  const [day, setDay] = useState(today()); const [need, setNeed] = useState(60); const [open, setOpen] = useState<Row | null>(null);
  if (!mounted) return <Loading />;
  const rooms = otRoomList(db);
  const from = new Date(`${day}T${String(DAY_FROM).padStart(2, '0')}:00:00`).getTime(); const to = new Date(`${day}T${DAY_TO}:00:00`).getTime();
  const isToday = day === today();
  const pct = (t: number) => `${((Math.min(Math.max(t, from), to) - from) / (to - from)) * 100}%`;
  const plan = (room: OtRoom) => {
    const list = inRoom(db, room.name).filter((r) => otDay(r) === day).sort((a, b) => span(a)[0] - span(b)[0]);
    const free: [number, number][] = [];
    if (room.status === 'Available') {
      let cur = isToday ? Math.max(from, Math.ceil(now / 300000) * 300000) : from;
      for (const r of list) { const [s, e] = span(r); if (s - cur >= need * 60000) free.push([cur, s]); cur = Math.max(cur, e); }
      if (to - cur >= need * 60000) free.push([cur, to]);
    }
    return { list, free };
  };
  const plans = rooms.map((room) => ({ room, ...plan(room) }));
  const availNow = rooms.filter((r) => r.status === 'Available' && !busyAt(db, r.name, now)).length;
  const busyNow = rooms.filter((r) => busyAt(db, r.name, now)).length;
  const blocked = rooms.filter((r) => r.status !== 'Available').length;
  const bookedMin = plans.reduce((a, p) => a + p.list.reduce((b, r) => { const [s, e] = span(r); return b + Math.max(0, Math.min(e, to) - Math.max(s, from)); }, 0), 0) / 60000;
  const openMin = rooms.filter((r) => r.status === 'Available').length * (DAY_TO - DAY_FROM) * 60;
  const hours = Array.from({ length: DAY_TO - DAY_FROM + 1 }, (_, i) => DAY_FROM + i);

  return (
    <div className="evs" data-testid="ot-availability">
      <h1 className="evs-h1">OT Availability</h1>
      <div className="evs-bar" style={{ flexWrap: 'wrap', gap: 8 }}>
        <DayNav day={day} setDay={setDay} />
        <span className="flex items-center gap-2" style={{ marginLeft: 'auto', fontSize: 12 }}>Free slot of
          <select value={need} onChange={(e) => setNeed(Number(e.target.value))} data-testid="av-need">{[30, 60, 90, 120, 180, 240].map((m) => <option key={m} value={m}>{mins(m * 60000)}</option>)}</select></span>
      </div>
      <Stats items={[['OT rooms', rooms.length, '#1b7fc7'], [isToday ? 'Free right now' : 'Open for booking', isToday ? availNow : rooms.length - blocked, '#1d7a43'], ['In use now', isToday ? busyNow : '-', '#b3261e'], ['Not available', blocked, '#8a94a0'], ['Booked time', mins(bookedMin * 60000), '#3a46b5'], ['Utilisation', openMin ? `${Math.round((bookedMin / openMin) * 100)}%` : '-', '#d98a3a']]} />
      <div style={{ padding: '10px 12px 14px', overflowX: 'auto' }}>
        {!rooms.length && <p className="evs-hint">No OT room in the Rooms Master. Add a room with room type Operation Theatre, or in a ward named &quot;OT&quot; (Admin › Wards &amp; Rooms).</p>}
        {rooms.length > 0 && <div style={{ minWidth: 980, border: '1px solid #cfd9e4' }} data-testid="av-grid">
          <div style={{ display: 'grid', gridTemplateColumns: '190px 1fr 230px', background: '#2f8fd8', color: '#fff', fontWeight: 700, fontSize: 12 }}>
            <div style={{ padding: '6px 8px' }}>OT Room</div>
            <div style={{ position: 'relative', height: 28 }}>{hours.map((h) => <span key={h} style={{ position: 'absolute', left: pct(new Date(`${day}T${String(h).padStart(2, '0')}:00:00`).getTime()), top: 6, transform: 'translateX(-50%)', fontSize: 10.5, fontWeight: 600 }}>{h % 12 || 12}{h < 12 ? 'a' : 'p'}</span>)}</div>
            <div style={{ padding: '6px 8px' }}>Free slots ({mins(need * 60000)}+)</div>
          </div>
          {plans.map(({ room, list, free }) => {
            const busy = isToday ? busyAt(db, room.name, now) : undefined; const off = room.status !== 'Available';
            return (
              <div key={room.id} style={{ display: 'grid', gridTemplateColumns: '190px 1fr 230px', borderTop: '1px solid #dfe6ee', background: off ? '#f7f8fa' : '#fff' }} data-testid={`av-room-${room.name}`}>
                <div style={{ padding: '8px', borderRight: '1px solid #eef2f6' }}>
                  <b style={{ fontSize: 13 }}>{room.name}</b><div className="evs-sub">{room.ward || '-'}</div>
                  <div style={{ marginTop: 3 }}>{off ? <Badge v={room.status} /> : busy ? <Badge v="In Progress" /> : <Badge v="Available" />}</div>
                </div>
                <div style={{ position: 'relative', minHeight: 64, background: off ? 'repeating-linear-gradient(45deg,#f1f3f6,#f1f3f6 6px,#e7ebf0 6px,#e7ebf0 12px)' : undefined }}>
                  {hours.map((h) => <i key={h} style={{ position: 'absolute', top: 0, bottom: 0, left: pct(new Date(`${day}T${String(h).padStart(2, '0')}:00:00`).getTime()), borderLeft: '1px dashed #e3e9f0' }} />)}
                  {free.map(([s, e]) => <div key={s} title={`Free ${tm(s)} - ${tm(e)}`} style={{ position: 'absolute', top: 8, bottom: 8, left: pct(s), width: `calc(${pct(e)} - ${pct(s)})`, background: '#e9f7ee', border: '1px dashed #8fd0a8', borderRadius: 4 }} />)}
                  {list.map((r) => { const [s, e] = span(r); const c = STATUS_COLOR[otStatus(r)] || '#3a46b5'; return (
                    <button key={r.id} type="button" onClick={() => setOpen(r)} title={`${r.otNo} · ${tm(s)} - ${tm(e)} · ${r.procedureDone || r.procedure}`} data-testid={`av-block-${r.otNo}`}
                      style={{ position: 'absolute', top: 6, bottom: 6, left: pct(s), width: `calc(${pct(e)} - ${pct(s)})`, minWidth: 6, background: c, color: '#fff', borderRadius: 4, fontSize: 10.5, padding: '2px 5px', overflow: 'hidden', textAlign: 'left', cursor: 'pointer', lineHeight: 1.25 }}>
                      <b>{tm(s)}</b><div style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.procedureDone || r.procedure}</div></button>); })}
                  {isToday && now >= from && now <= to && <i title={`Now ${tm(now)}`} style={{ position: 'absolute', top: 0, bottom: 0, left: pct(now), borderLeft: '2px solid #d32f2f', zIndex: 2 }} />}
                </div>
                <div style={{ padding: '8px', borderLeft: '1px solid #eef2f6', fontSize: 12 }}>
                  {off ? <span className="evs-sub">Not bookable ({room.status}). Changed in the Rooms Master.</span>
                    : free.length ? free.map(([s, e]) => <div key={s} style={{ color: '#1d7a43', fontWeight: 600 }}>{tm(s)} - {tm(e)} <span className="evs-sub">({mins(e - s)})</span></div>)
                      : <span style={{ color: '#b3261e' }}>No free slot of {mins(need * 60000)} left</span>}
                </div>
              </div>);
          })}
        </div>}
        <div className="flex items-center gap-4 flex-wrap" style={{ marginTop: 8, fontSize: 11, color: '#5b6876' }}>
          <span className="flex items-center gap-1"><i style={{ width: 14, height: 10, background: '#e9f7ee', border: '1px dashed #8fd0a8', display: 'inline-block' }} />Free</span>
          {['Scheduled', 'Ready for Surgery', 'In Progress', 'Completed'].map((s) => <span key={s} className="flex items-center gap-1"><i style={{ width: 14, height: 10, background: STATUS_COLOR[s], display: 'inline-block' }} />{s}</span>)}
          <span className="flex items-center gap-1"><i style={{ width: 2, height: 12, background: '#d32f2f', display: 'inline-block' }} />Now</span>
          <span>Booking is done by Reception in OT Management (Schedule OT); this page shows the gaps to book into.</span>
        </div>
      </div>
      {open && <DetailDialog db={db} r={open} onClose={() => setOpen(null)} />}
    </div>);
}

// ================================================================ Emergency OT
export function EmergencyOtPage() {
  const mounted = useMounted(); const db = useDb(); const now = useNow();
  const [tab, setTab] = useState<'active' | 'done' | 'all'>('active'); const [open, setOpen] = useState<Row | null>(null);
  const all = useMemo(() => (db.otRequests || []).filter((r) => otPriority(r.priority) === 'Emergency').sort((a, b) => String(b.requestedAt).localeCompare(String(a.requestedAt))), [db.otRequests]);
  if (!mounted) return <Loading />;
  const s = (r: Row) => otStatus(r);
  const waiting = all.filter((r) => s(r) === 'Requested'); const booked = all.filter((r) => ['Scheduled', 'Pre-op Pending', 'Ready for Surgery'].includes(s(r)));
  const inOt = all.filter((r) => s(r) === 'In Progress'); const doneToday = all.filter((r) => s(r) === 'Completed' && r.endedAt && localDay(r.endedAt) === today());
  const list = tab === 'active' ? all.filter((r) => !['Completed', 'Cancelled', 'Rejected'].includes(s(r))) : tab === 'done' ? all.filter((r) => ['Completed', 'Cancelled', 'Rejected'].includes(s(r))) : all;
  const freeNow = otRoomList(db).filter((r) => r.status === 'Available' && !busyAt(db, r.name, now));
  const waitText = (r: Row) => { const until = r.scheduledAt && s(r) !== 'Requested' ? new Date(r.scheduledAt).getTime() : now; const ms = (s(r) === 'Requested' ? now : (r.scheduledOn ? new Date(r.scheduledOn).getTime() : until)) - new Date(r.requestedAt).getTime(); return mins(ms); };
  return (
    <div className="evs" data-testid="ot-emergency">
      <h1 className="evs-h1">Emergency OT</h1>
      {waiting.length > 0 && <div style={{ margin: '0 0 6px', background: '#fdecea', border: '1px solid #f3b3ad', borderLeft: '5px solid #b3261e', padding: '8px 12px', display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: '#8c1d18' }} role="alert" data-testid="em-alert">
        <AlertTriangle size={18} /><b>{waiting.length} emergency OT request{waiting.length > 1 ? 's' : ''} waiting to be scheduled.</b>
        <span>Longest wait: {mins(Math.max(...waiting.map((r) => now - new Date(r.requestedAt).getTime())))}</span>
        <Link href="/ot/scheduling/booking" className="evs-link" style={{ marginLeft: 'auto' }}>Open OT Requests / Booking</Link></div>}
      <div className="evs-bar" style={{ flexWrap: 'wrap', gap: 8 }}>
        <span style={{ fontSize: 13 }}>Emergency requests raised by doctors (priority <b>Emergency</b> in the OT request).</span>
        <span className="flex items-center gap-1.5" style={{ marginLeft: 'auto' }}>{([['active', 'Active'], ['done', 'Closed'], ['all', 'All']] as const).map(([k, l]) => <button key={k} type="button" onClick={() => setTab(k)} data-testid={`em-tab-${k}`} style={{ ...navBtn, background: tab === k ? '#1b6fb8' : '#fff', color: tab === k ? '#fff' : '#33445a', borderColor: tab === k ? '#1b6fb8' : '#b9c4d1', fontWeight: 600 }}>{l}</button>)}</span>
      </div>
      <Stats items={[['Waiting to schedule', waiting.length, '#b3261e'], ['Booked', booked.length, '#3a46b5'], ['In OT now', inOt.length, '#d98a3a'], ['Completed today', doneToday.length, '#1d7a43'], ['OT rooms free now', freeNow.length, '#0f8a8a']]} />
      <div style={{ padding: '8px 12px 0', display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', fontSize: 12 }}>
        <b>Free now:</b>{freeNow.length ? freeNow.map((r) => <span key={r.id} style={{ background: '#e9f7ee', border: '1px solid #8fd0a8', color: '#1d7a43', fontWeight: 600, padding: '2px 8px', borderRadius: 10 }}>{r.name}</span>) : <span style={{ color: '#b3261e' }}>No OT room is free right now. See OT Availability for the next gap.</span>}
        <Link href="/ot/scheduling/availability" className="evs-link" style={{ marginLeft: 'auto' }}>OT Availability</Link>
      </div>
      <div style={{ padding: '8px 12px 14px', overflowX: 'auto' }}>
        <table className="evs-table" data-testid="em-table">
          <thead><tr>{['Request', 'Patient', 'IPD / Ward', 'Procedure & Reason', 'Requested', 'Wait', 'OT Room & Time', 'Surgeon', 'Status', ''].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>
            {list.map((r) => { const p = patientOf(db, r.patientId); const a = db.admissions.find((x) => x.id === r.admissionId); const late = s(r) === 'Requested' && now - new Date(r.requestedAt).getTime() > 30 * 60000; return (
              <tr key={r.id} style={{ background: s(r) === 'Requested' ? '#fff5f5' : undefined, boxShadow: !['Completed', 'Cancelled', 'Rejected'].includes(s(r)) ? 'inset 4px 0 0 #b3261e' : undefined }} data-testid={`em-row-${r.otNo}`}>
                <td><b>{r.otNo}</b><div style={{ color: '#b3261e', fontWeight: 700, fontSize: 10.5 }}>EMERGENCY</div></td>
                <td><b>{fullName(p) || '-'}</b><div className="evs-sub">{p?.uhid}</div><ErBadge db={db} patientId={p?.id} /></td>
                <td><b>{r.admissionNo}</b><div className="evs-sub">{a ? `${a.wardName} · ${a.bedNumber}` : '-'}</div></td>
                <td><b>{r.procedureDone || r.procedure}</b><div className="evs-sub">{r.reason}</div></td>
                <td style={{ whiteSpace: 'nowrap' }}>{dOnly(r.requestedAt)}<div className="evs-sub">{tm(r.requestedAt)} · {staffName(db, r.doctorId)}</div></td>
                <td style={{ whiteSpace: 'nowrap', color: late ? '#b3261e' : '#33445a', fontWeight: late ? 700 : 500 }}>{waitText(r)}{s(r) === 'Requested' ? <div className="evs-sub">still waiting</div> : <div className="evs-sub">until booked</div>}</td>
                <td style={{ whiteSpace: 'nowrap' }}>{r.scheduledAt ? <><b>{r.otRoom}</b><div className="evs-sub">{dOnly(r.scheduledAt)} · {tm(r.scheduledAt)} - {tm(otEnd(r))}</div></> : <span className="evs-sub">Not booked</span>}</td>
                <td>{staffName(db, r.surgeonId) || '-'}</td>
                <td><Badge v={s(r)} />{(r.cancelReason || r.rejectReason) && <div className="evs-sub">{r.cancelReason || r.rejectReason}</div>}</td>
                <td style={{ whiteSpace: 'nowrap' }}><button type="button" className="ecl-ibtn evs-save" style={{ height: 26 }} onClick={() => setOpen(r)} data-testid={`em-view-${r.otNo}`}><span>View</span></button></td>
              </tr>); })}
            {!list.length && <tr><td colSpan={10} className="evs-none">{tab === 'active' ? 'No active emergency OT request.' : 'Nothing here.'}</td></tr>}
          </tbody>
        </table>
        <p className="evs-sub" style={{ marginTop: 8 }}>A doctor raises an emergency with <b>+ New OT Request</b> (priority Emergency). Reception books it first in OT Management; the OT team runs it with the Surgery Form.</p>
      </div>
      {open && <DetailDialog db={db} r={open} onClose={() => setOpen(null)} />}
    </div>);
}

// ================================================================ Surgery Queue
const LANES: [string, string, string[], string][] = [
  ['wait', 'Waiting (Scheduled / Pre-op)', ['Scheduled', 'Pre-op Pending'], '#3a46b5'],
  ['ready', 'Ready for Surgery', ['Ready for Surgery'], '#0f8a8a'],
  ['in', 'In OT now', ['In Progress'], '#b3261e'],
  ['done', 'Completed', ['Completed'], '#1d7a43'],
];
export function SurgeryQueuePage() {
  const mounted = useMounted(); const db = useDb(); const now = useNow();
  const [day, setDay] = useState(today()); const [room, setRoom] = useState(''); const [open, setOpen] = useState<Row | null>(null);
  if (!mounted) return <Loading />;
  const rows = (db.otRequests || []).filter((r) => r.scheduledAt && otDay(r) === day && (!room || r.otRoom === room) && LANES.some((l) => l[2].includes(otStatus(r))))
    .sort((a, b) => String(a.scheduledAt).localeCompare(String(b.scheduledAt)));
  const order = new Map(rows.map((r, i) => [r.id, i + 1]));
  const isToday = day === today();
  const note = (r: Row) => {
    const s = otStatus(r); const start = new Date(r.scheduledAt).getTime();
    if (s === 'In Progress') { const run = now - new Date(r.startedAt || r.scheduledAt).getTime(); const over = run - (Number(r.durationMin) || 60) * 60000; return <span style={{ fontSize: 10.5, fontWeight: 700, color: over > 0 ? '#b3261e' : '#0f8a8a' }}>Running {mins(run)}{over > 0 ? ` · over by ${mins(over)}` : ''}</span>; }
    if (s === 'Completed') return <span className="evs-sub">Done {tm(r.endedAt)}{r.startedAt ? ` · ${mins(new Date(r.endedAt).getTime() - new Date(r.startedAt).getTime())}` : ''}</span>;
    if (isToday && now > start) return <span style={{ fontSize: 10.5, fontWeight: 700, color: '#b3261e' }}>Late by {mins(now - start)}</span>;
    if (isToday) return <span className="evs-sub">Starts in {mins(start - now)}</span>;
    return null;
  };
  const next = otRoomList(db).map((rm) => ({ rm, cur: rows.find((r) => r.otRoom === rm.name && otStatus(r) === 'In Progress'), nxt: rows.find((r) => r.otRoom === rm.name && ['Scheduled', 'Pre-op Pending', 'Ready for Surgery'].includes(otStatus(r))) })).filter((x) => x.cur || x.nxt);
  const late = isToday ? rows.filter((r) => ['Scheduled', 'Pre-op Pending', 'Ready for Surgery'].includes(otStatus(r)) && now > new Date(r.scheduledAt).getTime()).length : 0;

  return (
    <div className="evs" data-testid="ot-queue">
      <h1 className="evs-h1">Surgery Queue</h1>
      <div className="evs-bar" style={{ flexWrap: 'wrap', gap: 8 }}>
        <DayNav day={day} setDay={setDay} />
        <select value={room} onChange={(e) => setRoom(e.target.value)} style={{ marginLeft: 'auto' }} data-testid="q-room"><option value="">OT Room: All</option>{otRoomList(db).map((r) => <option key={r.id} value={r.name}>{r.name}</option>)}</select>
      </div>
      <Stats items={[['In queue', rows.length, '#1b7fc7'], ...LANES.map(([, l, st, c]) => [l.split(' (')[0], rows.filter((r) => st.includes(otStatus(r))).length, c] as [string, number, string]), ['Running late', late, '#b3261e']]} />
      {next.length > 0 && <div style={{ padding: '8px 12px 0', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 8 }} data-testid="q-rooms">
        {next.map(({ rm, cur, nxt }) => (
          <div key={rm.id} style={{ border: '1px solid #cfe0f1', background: '#f5f9fe', padding: '6px 10px', fontSize: 12 }}>
            <b style={{ color: '#0d3b6e' }}>{rm.name}</b>
            <div>{cur ? <><span style={{ color: '#b3261e', fontWeight: 700 }}>In OT:</span> {cur.procedureDone || cur.procedure} · {fullName(patientOf(db, cur.patientId))}</> : <span style={{ color: '#1d7a43', fontWeight: 600 }}>Free now</span>}</div>
            {nxt && <div className="evs-sub">Next: {tm(nxt.scheduledAt)} · {nxt.procedure} · {fullName(patientOf(db, nxt.patientId))} ({otStatus(nxt)})</div>}
          </div>))}
      </div>}
      <div style={{ padding: '10px 12px 14px', overflowX: 'auto' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(230px, 1fr))', gap: 10, minWidth: 960 }} data-testid="q-board">
          {LANES.map(([k, label, st, c]) => { const lane = rows.filter((r) => st.includes(otStatus(r))); return (
            <div key={k} style={{ background: '#f4f7fa', border: '1px solid #dfe6ee', minHeight: 360 }} data-testid={`q-lane-${k}`}>
              <div style={{ background: c, color: '#fff', fontWeight: 700, fontSize: 12.5, padding: '7px 10px', display: 'flex', justifyContent: 'space-between' }}><span>{label}</span><span>{lane.length}</span></div>
              <div style={{ padding: 8 }}>
                {lane.map((r) => <div key={r.id} style={{ position: 'relative' }}>
                  <span style={{ position: 'absolute', left: -4, top: -4, zIndex: 1, background: '#0d3b6e', color: '#fff', fontSize: 10, fontWeight: 700, borderRadius: 9, minWidth: 18, height: 18, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>#{order.get(r.id)}</span>
                  <OtCard db={db} r={r} onOpen={setOpen} extra={note(r)} /></div>)}
                {!lane.length && <p className="evs-sub" style={{ textAlign: 'center', marginTop: 24 }}>None</p>}
              </div>
            </div>); })}
        </div>
        {!rows.length && <p className="evs-hint" style={{ marginTop: 10 }}>No surgery booked for this day{room ? ` in ${room}` : ''}.</p>}
        <p className="evs-sub" style={{ marginTop: 8 }}>The queue moves by itself as the OT team uses the Surgery Form (checklist, start, complete) in OT Requests / Booking. #1, #2 ... is the order of the day by booked time.</p>
      </div>
      {open && <DetailDialog db={db} r={open} onClose={() => setOpen(null)} />}
    </div>);
}
