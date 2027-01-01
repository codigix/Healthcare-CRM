"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import { CalendarCheck, CheckCircle2, ChevronLeft, ChevronRight, Clock, PlayCircle, Stethoscope, Users, XCircle } from 'lucide-react';
import { useAuthStore } from '@/lib/store';
import { useDb, type Db, type Row } from '@/data/db';
import { useRouter, useSearchParams } from 'next/navigation';
import { doctorsOf, fullName, isWalkIn, patientOf, queueOrder, tokenLabel } from '@/data/receptionActions';
import { encounterForAppointment, encounterOf, isActive, startConsultation } from '@/data/consultation';
import { Dialog } from '@/features/ipd/parts';
import QuickCheckup from '@/features/consultation/QuickCheckup';
import { addDays, todayStr } from '@/data/slots';
import { fmtDate } from '@/data/actions';
import { useMounted } from '@/features/admin/ui';
import { Pill, SearchSelect, errMsg } from '@/features/reception/parts';
import { closeMissed, incompleteVisits, missedVisits, visitProgress } from '@/data/visitLink';
import { ProgressStrip, ReportActions, ResumeLink } from './VisitLinkParts';


const nice = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

/** The doctor record of the signed-in user: set when the login was created in Staff master, else matched by name. */
export function myDoctorId(db: Db, user?: { doctorId?: string; name?: string } | null): string {
  if (!user) return '';
  if (user.doctorId && db.staff.some((s) => s.id === user.doctorId)) return user.doctorId;
  return doctorsOf(db).find((d) => d.name.trim().toLowerCase() === String(user.name || '').trim().toLowerCase())?.id || '';
}

/** Appointments reception has booked for the signed-in doctor. 'today' lets the doctor call the next patient and finish visits. */
export default function DoctorAppointments({ mode: initialMode }: { mode: 'today' | 'upcoming' }) {
  const sp = useSearchParams();
  const [mode, setMode] = useState<'today' | 'upcoming' | 'incomplete'>(initialMode) // the Incomplete visits tab is hidden;
  const db = useDb();
  const mounted = useMounted();
  const user = useAuthStore((s) => s.user);
  const [date, setDate] = useState('');
  const switchMode = (m: 'today' | 'upcoming' | 'incomplete') => { setMode(m); setDate(''); setStatus(''); };
  const [status, setStatus] = useState('');
  const [pickDoctor, setPickDoctor] = useState('');
  const [msg, setMsg] = useState<{ k: 'ok' | 'err'; t: string } | null>(null);
  const [qcEnc, setQcEnc] = useState(''); const [qcMsg, setQcMsg] = useState<{ bad: boolean; t: string } | null>(null);
  const router = useRouter();
  if (!mounted) return <div className="evs"><p className="evs-hint">Loading...</p></div>;

  const today = todayStr();
  const mine = myDoctorId(db, user);
  const doctorId = mine || pickDoctor;
  const day = mode === 'today' ? (date || today) : '';
  const isToday = day === today;
  const shift = (n: number) => setDate(addDays(day, n));

  const base = db.appointments.filter((a) => (!doctorId || a.doctorId === doctorId) && !isWalkIn(a)); // walk-in visits are on the Visit Dashboard
  const walkInsToday = db.appointments.filter((a) => a.date === today && isWalkIn(a) && (!doctorId || a.doctorId === doctorId) && !['Cancelled', 'No-show'].includes(a.status)).length;
  const list = (mode === 'today' ? base.filter((a) => a.date === day) : base.filter((a) => a.date > today && (!date || a.date === date)))
    .filter((a) => !status || a.status === status)
    .sort((a, b) => (mode === 'today' ? 0 : a.date.localeCompare(b.date)) || (a.status === 'Checked-in' && b.status === 'Checked-in' ? queueOrder(a, b) : 0) || String(a.time).localeCompare(String(b.time)));
  const count = (s: string[]) => (mode === 'today' ? base.filter((a) => a.date === day) : base.filter((a) => a.date > today)).filter((a) => s.includes(a.status)).length;
  const inRoom = base.find((a) => a.date === today && a.status === 'In consultation');
  const carried = incompleteVisits(db, doctorId); const missed = missedVisits(db, doctorId);
  const unfinished = [...carried, ...missed].sort((a, b) => `${a.appt.date}${a.appt.time}`.localeCompare(`${b.appt.date}${b.appt.time}`));
  const shownUnfinished = unfinished.filter((v) => !status || v.appt.status === status);
  const closeIt = (id: string) => { try { closeMissed(id); setMsg({ k: 'ok', t: 'The missed booking was closed as No-show.' }); } catch (e) { setMsg({ k: 'err', t: errMsg(e) }); } };
  const say = (t: string, bad = false) => setMsg({ k: bad ? 'err' : 'ok', t });
  const nextUp = base.filter((a) => a.date === today && a.status === 'Checked-in').sort(queueOrder)[0];

  /** Starts (or reopens) the connected consultation for this appointment and opens its workspace. */
  const call = (a: Row) => { try { const enc = startConsultation(a.id); setQcEnc(enc.id); } catch (e) { setMsg({ k: 'err', t: errMsg(e) }); } };
  const tile = (icon: any, label: string, value: number, note: string, color = '#1e9bea') => { const Icon = icon; return <span style={{ borderLeft: `4px solid ${color}`, paddingLeft: 8 }} title={note} className="inline-flex items-center gap-1.5"><Icon size={13} />{label}: <b>{value}</b> <span className="evs-sub">{note}</span></span>; };
  const Btn = ({ children, onClick, color, title, disabled, testId }: { children: React.ReactNode; onClick: () => void; color?: string; title?: string; disabled?: boolean; testId?: string }) => (
    <button type="button" className="ecl-ibtn evs-save" style={{ height: 26, fontSize: 11.5, background: color, opacity: disabled ? 0.45 : 1 }} onClick={onClick} title={title} disabled={disabled} data-testid={testId}>{children}</button>
  );
  const heading = mode === 'today' ? "Today's Appointments" : mode === 'upcoming' ? 'Upcoming Appointments' : 'Incomplete Visits';
  const TABS = [['today', "Today's appointments"], ['upcoming', 'Upcoming appointments']] as const; // Incomplete visits tab hidden

  return (
    <div className="evs" data-testid="doctor-appointments">
      <h1 className="evs-h1">{heading}</h1>
      <div className="evs-info" data-testid="appt-tiles">
        <span style={{ marginRight: 'auto', fontWeight: 700, fontSize: 13 }} className="flex items-center gap-2"><CalendarCheck size={16} />{heading} <span className="evs-sub" style={{ fontWeight: 400 }}>{mine ? db.staff.find((s) => s.id === mine)?.name : 'choose a doctor'}{mode === 'today' ? ` · ${nice(day)}` : ''}</span></span>
        {mode === 'incomplete' ? (<>
          {tile(PlayCircle, 'Unfinished visits', carried.length, 'started, not completed', '#b26a00')}
          {tile(Clock, 'Never arrived', missed.length, 'booked on an earlier day', '#1e9bea')}
          {tile(Stethoscope, 'Need a prescription', carried.filter((v) => !v.done[2]).length, 'no approved prescription yet', '#5b4fc7')}
          {tile(CheckCircle2, 'Test reports ready', carried.reduce((n, v) => n + v.tests.ready, 0), `${carried.reduce((n, v) => n + v.tests.pending, 0)} still pending`, '#1d7a43')}
        </>) : (<>
          {tile(Users, 'Total', mode === 'today' ? base.filter((a) => a.date === day).length : base.filter((a) => a.date > today).length, mode === 'today' ? 'on this day' : 'booked ahead', '#0d3b6e')}
          {tile(Clock, 'Booked', count(['Booked']), 'not arrived yet', '#1e9bea')}
          {tile(Stethoscope, 'Waiting', count(['Checked-in']), 'checked in', '#b26a00')}
          {tile(PlayCircle, 'In consultation', count(['In consultation']), 'with the doctor', '#5b4fc7')}
          {tile(CheckCircle2, 'Completed', count(['Completed']), `${count(['Cancelled', 'No-show'])} cancelled / no-show`, '#1d7a43')}
        </>)}
      </div>
      <div className="evs-tabs" style={{ gridTemplateColumns: `repeat(${TABS.length}, minmax(0, 1fr))` }} role="tablist">
        {TABS.map(([k, l]) => <button key={k} role="tab" type="button" aria-selected={mode === k} onClick={() => switchMode(k)} className={`evs-tab ${mode === k ? 'on' : ''}`} style={{ whiteSpace: 'nowrap' }} data-testid={`appt-view-${k}`}>{l.toUpperCase()}</button>)}
      </div>

      <div className="evs-bar" style={{ flexWrap: 'wrap', gap: 8 }}>
        <span className="flex flex-wrap items-center gap-2">
          {mode === 'today' ? (<>
            <button type="button" onClick={() => shift(-1)} className="ecl-ibtn" style={{ width: 30, height: 28 }} aria-label="Previous day"><ChevronLeft size={15} /></button>
            <input type="date" value={day} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="Date" data-testid="appt-date" />
            <button type="button" onClick={() => shift(1)} className="ecl-ibtn" style={{ width: 30, height: 28 }} aria-label="Next day"><ChevronRight size={15} /></button>
            {!isToday && <button type="button" onClick={() => setDate('')} className="ecl-ibtn evs-save" style={{ height: 28 }}>Today</button>}
          </>) : mode === 'upcoming' ? <><span className="evs-sub">Only date</span><input type="date" min={addDays(today, 1)} value={date} onChange={(e) => setDate(e.target.value)} aria-label="Only this date" /></> : null}
          <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status"><option value="">All statuses</option>{['Booked', 'Checked-in', 'In consultation', 'Completed', 'Cancelled', 'No-show'].map((s) => <option key={s}>{s}</option>)}</select>
          {mode === 'upcoming' && date && <button type="button" onClick={() => setDate('')} className="evs-link">Show all dates</button>}
        </span>
        {!mine && <div style={{ width: 240 }}><SearchSelect value={pickDoctor} onChange={setPickDoctor} allLabel="All doctors" testId="pick-doctor" options={doctorsOf(db).map((d) => ({ value: d.id, label: d.name }))} /></div>}
      </div>

      {msg && <p className={`evs-note ${msg.k === 'err' ? 'bad' : 'ok'}`} role={msg.k === 'err' ? 'alert' : 'status'}>{msg.t}</p>}
      {mode === 'today' && walkInsToday > 0 && <p className="evs-note" data-testid="walkin-note">{walkInsToday} walk-in patient{walkInsToday === 1 ? '' : 's'} today {walkInsToday === 1 ? 'is' : 'are'} on the <Link href="/patients" className="evs-link">Visit Dashboard</Link>.</p>}
      {mode === 'today' && isToday && (
        <div className="evs-note flex flex-wrap items-center justify-between gap-3" data-testid="now-bar" style={{ background: inRoom ? '#efeafc' : nextUp ? '#fff6e5' : undefined, borderColor: inRoom ? '#cfc3f3' : nextUp ? '#f1d39c' : undefined }}>
          <span>{inRoom ? <>Now with you: <b>{tokenLabel(inRoom.tokenNo)} {fullName(patientOf(db, inRoom.patientId))}</b></> : nextUp ? <>Next in the queue: <b>{tokenLabel(nextUp.tokenNo)} {fullName(patientOf(db, nextUp.patientId))}</b></> : (count(['Booked']) > 0 ? `${count(['Booked'])} booked patient${count(['Booked']) === 1 ? ' has' : 's have'} not been checked in at reception yet. They show as Waiting here once reception checks them in.` : 'Nobody is waiting right now.')}</span>
          {inRoom ? <Btn onClick={() => call(inRoom)} color="#5b4fc7" testId="complete-now">Open consultation</Btn>
            : nextUp ? <Btn onClick={() => call(nextUp)} testId="call-next-now"><PlayCircle size={13} />Start consultation</Btn> : null}
        </div>
      )}
      {mode !== 'today' || isToday ? null : <p className="evs-note">{nice(day)}. Only today's patients can be called in; unfinished visits of this day can be resumed.</p>}
      {mode === 'incomplete' && <p className="evs-note">Visits from earlier days that were started but never completed, and bookings where the patient never arrived.</p>}

      <div style={{ overflowX: 'auto', padding: '8px 10px 12px' }}>
        {mode === 'incomplete' ? (
        <table className="evs-table" data-testid="incomplete-table">
          <thead><tr>{['SN', 'Visit date', 'Token', 'Patient', 'Doctor', 'Reason', 'Status', 'Progress', 'Action'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>
            {shownUnfinished.map((v, i) => { const a = v.appt; const p = patientOf(db, a.patientId); return (
              <tr key={a.id} data-appt={a.id} data-kind={v.missed ? 'missed' : 'incomplete'}>
                <td>{i + 1}</td>
                <td style={{ whiteSpace: 'nowrap' }}>{fmtDate(a.date)}<div className="evs-sub" style={{ color: '#b26a00' }}>{v.ageDays} day{v.ageDays === 1 ? '' : 's'} ago</div></td>
                <td><b>{tokenLabel(a.tokenNo)}</b></td>
                <td><Link href={`/front-office/profile/${a.patientId}`} className="evs-link" style={{ fontSize: 12, fontWeight: 600, textDecoration: 'none' }}>{fullName(p)}</Link><div className="evs-sub">{p?.uhid} · {p?.gender}{p?.phone ? ` · ${p.phone}` : ''}</div></td>
                <td>{db.staff.find((s) => s.id === a.doctorId)?.name}</td>
                <td>{a.reason || a.visitType}</td>
                <td><Pill value={a.status} />{v.missed && <div className="evs-sub">patient never arrived</div>}</td>
                <td style={{ minWidth: 150 }}>{v.missed ? <span className="evs-sub">Not started</span> : <ProgressStrip v={v} />}</td>
                <td style={{ whiteSpace: 'nowrap' }}><span className="inline-flex items-center gap-1.5">
                  {!v.missed && (v.enc ? <ResumeLink v={v} /> : <Btn onClick={() => call(a)} testId={`resume-${a.id}`}>Quick Checkup</Btn>)}
                  {!v.missed && <ReportActions encId={v.enc?.id} by={String(user?.name || 'Doctor')} onMsg={say} />}
                  {v.missed && <Btn onClick={() => closeIt(a.id)} color="#6b7480" testId={`close-${a.id}`}>Close as no-show</Btn>}
                </span></td>
              </tr>); })}
            {!shownUnfinished.length && <tr><td colSpan={9} className="evs-none" data-testid="incomplete-none">No incomplete visit. Every earlier visit was completed or closed.</td></tr>}
          </tbody>
        </table>
        ) : (
        <table className="evs-table" data-testid="doctor-appt-table">
          <thead><tr>{['SN', ...(mode === 'upcoming' ? ['Date'] : []), 'Token', 'Time', 'Patient', 'Doctor', 'Visit', 'Status', 'Progress', 'Action'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>
            {list.map((a, i) => { const p = patientOf(db, a.patientId); const v = visitProgress(db, a); return (
              <tr key={a.id} data-appt={a.id} style={a.status === 'In consultation' && isToday ? { background: '#f4f1fd' } : undefined}>
                <td>{i + 1}</td>
                {mode === 'upcoming' && <td style={{ whiteSpace: 'nowrap' }}>{fmtDate(a.date)}</td>}
                <td><b>{tokenLabel(a.tokenNo)}</b></td>
                <td>{a.time || '-'}</td>
                <td><Link href={`/front-office/profile/${a.patientId}`} className="evs-link" style={{ fontSize: 12, fontWeight: 600, textDecoration: 'none' }}>{fullName(p)}</Link><div className="evs-sub">{p?.uhid} · {p?.gender}{p?.phone ? ` · ${p.phone}` : ''}</div></td>
                <td>{db.staff.find((s) => s.id === a.doctorId)?.name}</td>
                <td>{a.reason || a.visitType}<div className="evs-sub">{a.source === 'Walk-in' ? 'Walk-in' : a.visitType}</div></td>
                <td><Pill value={a.status} /></td>
                <td style={{ minWidth: 150 }}>{v.enc ? <span className="inline-flex items-center gap-2 text-[11px] text-gray-500" data-testid={`progress-${a.id}`}><span style={{ width: 28, height: 8, borderRadius: 4, background: v.done[4] ? '#5fd6d0' : '#fbbf24' }} />{v.done[4] ? 'Quick Checkup done' : 'Quick Checkup pending'}</span> : <span className="evs-sub">{['Booked'].includes(String(a.status)) ? 'Not arrived' : '-'}</span>}</td>
                <td style={{ whiteSpace: 'nowrap' }}><span className="inline-flex items-center gap-1.5">
                  {mode === 'today' && isToday && a.status === 'Checked-in' && <Btn onClick={() => call(a)} disabled={!!inRoom} title={inRoom ? 'Finish the current consultation first' : 'Start the consultation'} testId={`start-${a.id}`}>Quick Checkup</Btn>}
                  {mode === 'today' && isToday && a.status === 'In consultation' && <Btn onClick={() => call(a)} color="#2e7d32" testId={`open-${a.id}`}>Quick Checkup</Btn>}
                  {mode === 'today' && !isToday && v.incomplete && (v.enc ? <ResumeLink v={v} /> : <Btn onClick={() => call(a)} testId={`resume-${a.id}`}>Quick Checkup</Btn>)}
                  {mode === 'today' && isToday && a.status === 'Booked' && <span className="evs-sub" title="Reception checks the patient in when they arrive">Not checked in yet</span>}
                  {a.status === 'Completed' && v.enc && <button type="button" onClick={() => setQcEnc(v.enc.id)} className="ecl-ibtn" style={{ background: '#1d7a43', borderColor: '#155f32', display: 'inline-flex', alignItems: 'center', fontSize: 11, padding: '3px 14px', width: 'auto' }} data-testid={`view-${a.id}`}>View</button>}
                  {v.enc && <ReportActions encId={v.enc.id} by={String(user?.name || 'Doctor')} onMsg={say} />}
                  {a.status === 'Cancelled' || a.status === 'No-show' ? <XCircle size={15} className="inline text-gray-400" /> : null}
                </span></td>
              </tr>); })}
            {!list.length && <tr><td colSpan={mode === 'upcoming' ? 10 : 9} className="evs-none">{mode === 'today' ? `No appointments booked for ${nice(day)}.` : 'No upcoming appointments.'} Reception books a patient with this doctor from Appointment Booking, and it appears here straight away.</td></tr>}
          </tbody>
        </table>
        )}
      </div>
      {qcEnc && (() => { const e = encounterOf(db, qcEnc); const pt = e ? patientOf(db, e.patientId) : null; if (!e || !pt) return null; return <Dialog title="Quick Checkup" onClose={() => { setQcEnc(''); setQcMsg(null); }} testid="quick-dialog" width={880} center>{qcMsg && <p className={`evs-note ${qcMsg.bad ? 'bad' : 'ok'}`} role={qcMsg.bad ? 'alert' : 'status'}>{qcMsg.t}</p>}<QuickCheckup embedded enc={e} patient={pt} readOnly={!isActive(e)} notify={(m, bad) => setQcMsg({ bad: !!bad, t: m })} doctorName={String(user?.name || 'Doctor')} onDone={(m) => { setQcEnc(''); setQcMsg(null); say(m || 'Checkup saved and sent to reception.'); }} /></Dialog>; })()}
    </div>
  );
}
