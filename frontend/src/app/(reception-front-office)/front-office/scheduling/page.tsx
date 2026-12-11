"use client";

import React, { useState } from 'react';
import { Stethoscope } from 'lucide-react';
import AdminCrud, { type AdminCrudProps } from '@/features/admin/AdminCrud';
import { useDb } from '@/data/db';
import { computeSlots, leaveOn, sessionsOn, todayStr, WEEKDAYS } from '@/data/slots';
import { deptName, doctorsOf } from '@/data/receptionActions';
import { useMounted } from '@/features/admin/ui';
import { Pill } from '@/features/reception/parts';

const docOpt = { col: 'staff' as const, label: (r: any) => `${r.name} (${r.specialization || r.designation})`, filter: (r: any) => r.staffType === 'Doctor' && String(r.status || 'Active') === 'Active' };
const docName = (db: any, id: string) => db.staff.find((s: any) => s.id === id)?.name || '';

const sessionsDef: Pick<AdminCrudProps, 'columns' | 'fields' | 'stats' | 'filters' | 'defaults'> = {
  columns: [
    { header: 'Doctor', value: (r, db) => docName(db, r.doctorId) }, { header: 'Department', value: (r, db) => deptName(db, db.staff.find((s: any) => s.id === r.doctorId)?.departmentId) }, { header: 'Day', key: 'weekday' },
    { header: 'Timing', value: (r) => `${r.startTime} - ${r.endTime}` }, { header: 'Minutes / patient', key: 'slotMinutes' },
    { header: 'Slots', value: (r) => { const a = Number(r.slotMinutes) || 15; const m = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)); return Math.floor((m(r.endTime) - m(r.startTime)) / a); } },
    { header: 'Room', key: 'room' }, { header: 'Status', key: 'status', render: (r) => <Pill value={r.status === 'Inactive' ? 'Closed' : 'Cleared'} /> },
  ],
  fields: [
    { name: 'doctorId', label: 'Doctor', type: 'select', required: true, from: docOpt },
    { name: 'weekday', label: 'Day', type: 'select', options: WEEKDAYS, required: true, half: true }, { name: 'room', label: 'OPD room', half: true, placeholder: 'e.g. OPD-3' },
    { name: 'startTime', label: 'Starts at', type: 'time', required: true, half: true }, { name: 'endTime', label: 'Ends at', type: 'time', required: true, half: true },
    { name: 'slotMinutes', label: 'Minutes per patient', type: 'number', required: true, half: true, min: 5, help: 'Slots are created from the start time at this interval.' },
    { name: 'maxPatients', label: 'Maximum patients (optional)', type: 'number', half: true, min: 1, help: 'Leave empty to allow every slot.' },
    { name: 'status', label: 'Status', type: 'select', options: ['Active', 'Inactive'], required: true, half: true },
  ],
  stats: [
    { label: 'OPD sessions', value: (r) => r.length, color: 'text-blue-400' }, { label: 'Doctors scheduled', value: (r) => new Set(r.map((x) => x.doctorId)).size, color: 'text-emerald-400' },
    { label: 'Doctors without OPD', value: (_r, db) => doctorsOf(db).filter((d) => !db.doctorSchedules.some((s) => s.doctorId === d.id)).length, color: 'text-amber-400' }, { label: 'Today\'s sessions', value: (r) => r.filter((x) => x.weekday === WEEKDAYS[(new Date().getDay() + 6) % 7]).length, color: 'text-indigo-400' },
  ],
  filters: [{ label: 'doctors', options: (db) => doctorsOf(db).map((d) => ({ value: d.id, label: d.name })), match: (r, v) => r.doctorId === v }, { label: 'days', options: WEEKDAYS, match: (r, v) => r.weekday === v }],
  defaults: () => ({ slotMinutes: 15, status: 'Active', room: 'OPD', weekday: 'Monday', startTime: '09:00', endTime: '12:00' }),
};

const leavesDef: Pick<AdminCrudProps, 'columns' | 'fields' | 'stats' | 'filters' | 'defaults'> = {
  columns: [
    { header: 'Doctor', value: (r, db) => docName(db, r.doctorId) }, { header: 'From', key: 'fromDate' }, { header: 'To', key: 'toDate' }, { header: 'Days', value: (r) => Math.round((new Date(r.toDate).getTime() - new Date(r.fromDate).getTime()) / 86400000) + 1 },
    { header: 'Reason', key: 'reason' }, { header: 'When', value: (r) => (r.toDate < todayStr() ? 'Past' : r.fromDate <= todayStr() ? 'On leave now' : 'Upcoming') },
  ],
  fields: [
    { name: 'doctorId', label: 'Doctor', type: 'select', required: true, from: docOpt }, { name: 'fromDate', label: 'From', type: 'date', required: true, half: true }, { name: 'toDate', label: 'To', type: 'date', required: true, half: true },
    { name: 'reason', label: 'Reason', half: true, placeholder: 'e.g. Conference, personal' },
  ],
  stats: [
    { label: 'Leave records', value: (r) => r.length, color: 'text-blue-400' }, { label: 'On leave now', value: (r) => r.filter((x) => x.fromDate <= todayStr() && x.toDate >= todayStr()).length, color: 'text-amber-400' },
    { label: 'Upcoming', value: (r) => r.filter((x) => x.fromDate > todayStr()).length, color: 'text-indigo-400' },
  ],
  filters: [{ label: 'doctors', options: (db) => doctorsOf(db).map((d) => ({ value: d.id, label: d.name })), match: (r, v) => r.doctorId === v }],
  defaults: () => ({ fromDate: todayStr(), toDate: todayStr() }),
};

function Availability() {
  const db = useDb();
  const [date, setDate] = useState(todayStr());
  const [dept, setDept] = useState('');
  const rows = doctorsOf(db).filter((d) => !dept || d.departmentId === dept).map((d) => {
    const leave = leaveOn(db, d.id, date); const sessions = sessionsOn(db, d.id, date); const slots = computeSlots(db, d.id, date);
    const free = slots.filter((s) => s.state === 'free').length;
    const state = leave ? 'On leave' : !sessions.length ? 'No OPD' : free === 0 ? 'Full' : 'Available';
    return { d, leave, sessions, free, total: slots.length, state };
  });
  return (
    <>
      <div className="evs-bar" style={{ gap: 8, justifyContent: 'flex-start' }}>
        <b>Who can see patients on a date</b>
        <span style={{ marginLeft: 'auto' }} />
        <select value={dept} onChange={(e) => setDept(e.target.value)} style={{ border: '1px solid #b9c4d1', background: '#fff', padding: '3px 8px', fontSize: 12, height: 28, borderRadius: 0 }}><option value="">All departments</option>{db.departments.filter((x) => doctorsOf(db).some((d) => d.departmentId === x.id)).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={{ border: '1px solid #b9c4d1', background: '#fff', padding: '3px 8px', fontSize: 12, height: 28, borderRadius: 0 }} data-testid="avail-date" />
      </div>
      <div className="evs-panel" style={{ padding: '10px 14px 18px' }}>
        <table className="evs-table">
          <thead><tr>{['Doctor', 'Department', 'OPD timing', 'Slots free', 'State'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>
            {rows.map((x) => (
              <tr key={x.d.id}><td>{x.d.name}</td><td>{deptName(db, x.d.departmentId)}</td><td>{x.sessions.map((s) => `${s.startTime}-${s.endTime}`).join(', ') || '-'}</td><td>{x.total ? `${x.free} / ${x.total}` : '-'}</td>
                <td><span data-state={x.state}><b style={{ fontSize: 11, color: x.state === 'Available' ? '#1d7a43' : x.state === 'Full' ? '#d98a3a' : x.state === 'On leave' ? '#c62828' : '#6b7480' }}>{x.state}</b></span></td></tr>
            ))}
            {!rows.length && <tr><td colSpan={5} className="evs-none">No doctors.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const pad = (n: number) => String(n).padStart(2, '0');

function DoctorCalendar() {
  const db = useDb();
  const docs = doctorsOf(db);
  const [docId, setDocId] = useState('');
  const [ym, setYm] = useState(() => { const t = new Date(); return { y: t.getFullYear(), m: t.getMonth() }; });
  const doc = docs.find((d) => d.id === docId) || docs[0];
  const first = new Date(ym.y, ym.m, 1); const lead = (first.getDay() + 6) % 7; const days = new Date(ym.y, ym.m + 1, 0).getDate();
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => `${ym.y}-${pad(ym.m + 1)}-${pad(i + 1)}`)];
  while (cells.length % 7) cells.push(null);
  const go = (d: number) => setYm((p) => { const n = new Date(p.y, p.m + d, 1); return { y: n.getFullYear(), m: n.getMonth() }; });
  // Free = not on leave and at least one open slot that day.
  const isFree = (ds: string) => !!doc && !leaveOn(db, doc.id, ds) && computeSlots(db, doc.id, ds).some((s) => s.state === 'free');
  const sty = { border: '1px solid #b9c4d1', background: '#fff', padding: '3px 8px', fontSize: 12, height: 28, borderRadius: 0 } as const;
  return (
    <>
      <div className="evs-bar" style={{ gap: 8, justifyContent: 'flex-start' }}>
        <b>Doctor calendar</b>
        <select value={doc?.id || ''} onChange={(e) => setDocId(e.target.value)} style={sty} data-testid="cal-doctor">{docs.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
        <span style={{ marginLeft: 'auto' }} />
        <button type="button" className="inv-act" onClick={() => go(-1)}>‹ Prev</button>
        <b style={{ minWidth: 130, textAlign: 'center' }}>{MONTHS[ym.m]} {ym.y}</b>
        <button type="button" className="inv-act" onClick={() => go(1)}>Next ›</button>
        <button type="button" className="inv-act" onClick={() => { const t = new Date(); setYm({ y: t.getFullYear(), m: t.getMonth() }); }}>Today</button>
      </div>
      <div className="evs-panel" style={{ padding: '10px 14px 14px' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', border: '1px solid #cfd8e3', borderRight: 0, borderBottom: 0 }} data-testid="doctor-calendar">
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((w) => <div key={w} style={{ background: '#cfe3f6', fontWeight: 700, fontSize: 12, padding: '6px 8px', borderRight: '1px solid #cfd8e3', borderBottom: '1px solid #cfd8e3', color: '#0d3b6e' }}>{w}</div>)}
          {cells.map((ds, i) => {
            const free = ds ? isFree(ds) : false;
            return (
              <div key={i} style={{ minHeight: 64, padding: '4px 8px', fontSize: 12, borderRight: '1px solid #cfd8e3', borderBottom: '1px solid #cfd8e3', background: !ds ? '#f6f8fb' : free ? '#eaf7ee' : '#fdecec', outline: ds === todayStr() ? '2px solid #0d59a0' : 'none', outlineOffset: -2 }}>
                {ds && <>
                  <div style={{ fontWeight: 700, color: '#0d3b6e' }}>{Number(ds.slice(8))}</div>
                  <div style={{ fontWeight: 600, fontSize: 11, color: free ? '#1d7a43' : '#c62828' }}>{free ? 'Free' : 'Not free'}</div>
                </>}
              </div>
            );
          })}
        </div>
        <div style={{ display: 'flex', gap: 16, fontSize: 11, marginTop: 8 }}><span style={{ color: '#1d7a43' }}>■ Free</span><span style={{ color: '#c62828' }}>■ Not free (leave or fully booked)</span></div>
      </div>
    </>
  );
}
export default function DoctorSchedulingPage() {
  const mounted = useMounted();
  const [tab, setTab] = useState('sessions');
  if (!mounted) return <div className="evs"><p className="evs-hint">Loading...</p></div>;
  const tabs = [
    { id: 'sessions', label: 'OPD sessions', node: <AdminCrud embedded collection="doctorSchedules" title="OPD sessions" singular="Session" icon={Stethoscope} {...sessionsDef} addLabel="Add session" description="A session is a doctor's OPD hours on one weekday. Sessions of the same doctor cannot overlap." emptyHint="Add an OPD session for each doctor so patients can be booked." /> },
    { id: 'leave', label: 'Leave', node: <AdminCrud embedded collection="doctorLeaves" title="Leave" singular="Leave" icon={Stethoscope} {...leavesDef} addLabel="Add leave" description="No appointments can be booked on a doctor's leave days. A leave cannot be added over booked appointments." /> },
    { id: 'availability', label: 'Availability', node: <Availability /> },
    { id: 'calendar', label: 'Doctor Calendar', node: <DoctorCalendar /> },
  ];
  const current = tabs.find((t) => t.id === tab) || tabs[0];
  return (
    <div className="evs evs-crud" data-testid="scheduling-page">
      <h1 className="evs-h1">Doctor Scheduling</h1>
      <div className="evs-info"><span style={{ marginRight: 'auto', fontWeight: 700, fontSize: 13 }}>Doctor Scheduling · OPD sessions, leave and availability</span></div>
      <div className="evs-tabs" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }} role="tablist">
        {tabs.map((t) => <button key={t.id} type="button" role="tab" aria-selected={t.id === current.id} className={`evs-tab ${t.id === current.id ? 'on' : ''}`} onClick={() => setTab(t.id)}>{t.label}</button>)}
      </div>
      <div className="evs-crud-body">{current.node}</div>
    </div>
  );
}
