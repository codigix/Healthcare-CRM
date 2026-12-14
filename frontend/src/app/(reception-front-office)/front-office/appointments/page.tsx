"use client";

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { CalendarCheck, Search } from 'lucide-react';
import { useDb, type Row } from '@/data/db';
import { cancelAppointment, checkIn, deptName, fullName, isWalkIn, markNoShow, patientOf, rescheduleAppointment, staffName, tokenLabel } from '@/data/receptionActions';
import { FREED, todayStr } from '@/data/slots';
import { fmtDate } from '@/data/actions';
import { useMounted } from '@/features/admin/ui';
import OutPatientVisitDialog from '@/features/reception/OutPatientVisitDialog';
import RegisteredPatientSearch from '@/features/reception/RegisteredPatientSearch';
import { Dialog, Stat } from '@/features/ipd/parts';
import { SearchSelect, SlotPicker, TokenSlip, doctorOptions, errMsg } from '@/features/reception/parts';

const STATUS_COLOR: Record<string, string> = { Booked: '#1e9bea', 'Checked-in': '#d98a3a', 'In consultation': '#6a1b9a', Completed: '#1d7a43', Cancelled: '#c62828', 'No-show': '#9aa3ad' };

function AppointmentList({ onSlip }: { onSlip: (a: Row) => void }) {
  const db = useDb();
  const [date, setDate] = useState(''); const [doctor, setDoctor] = useState(''); const [status, setStatus] = useState(''); const [q, setQ] = useState('');
  const [msg, setMsg] = useState<{ k: 'ok' | 'err'; t: string } | null>(null);
  const [cancelling, setCancelling] = useState<Row | null>(null); const [reason, setReason] = useState(''); const [cancelErr, setCancelErr] = useState('');
  const [moving, setMoving] = useState<Row | null>(null); const [newDate, setNewDate] = useState(''); const [newTime, setNewTime] = useState(''); const [moveErr, setMoveErr] = useState('');
  const [kind, setKind] = useState<'appt' | 'visit'>('appt'); // appointments (booked) and walk-in visits are kept apart
  const rows = useMemo(() => db.appointments.filter((a) => (kind === 'visit') === isWalkIn(a) && (!date || a.date === date) && (!doctor || a.doctorId === doctor) && (!status || a.status === status)
    && (!q.trim() || `${fullName(patientOf(db, a.patientId))} ${patientOf(db, a.patientId)?.uhid} ${tokenLabel(a.tokenNo)}`.toLowerCase().includes(q.trim().toLowerCase())))
    .sort((a, b) => `${b.date}${b.time}`.localeCompare(`${a.date}${a.time}`)), [db, date, doctor, status, q, kind]);
  const run = (fn: () => any, ok: string) => { try { fn(); setMsg({ k: 'ok', t: ok }); } catch (e) { setMsg({ k: 'err', t: errMsg(e) }); } };
  const stats: [string, number, string][] = [
    ['Today', db.appointments.filter((a) => !isWalkIn(a) && a.date === todayStr() && !FREED.includes(a.status)).length, '#1e9bea'],
    ['Upcoming', db.appointments.filter((a) => !isWalkIn(a) && a.date > todayStr() && a.status === 'Booked').length, '#d98a3a'],
    ['Completed', db.appointments.filter((a) => a.status === 'Completed').length, '#1d7a43'],
    ['Cancelled / no-show', db.appointments.filter((a) => FREED.includes(a.status)).length, '#c62828'],
  ];
  return (
    <>
      <div className="evs-info" style={{ marginTop: 0 }}>
        <span style={{ marginRight: 'auto', fontWeight: 700, fontSize: 13 }}>Appointments</span>
        {stats.map(([l, v, c]) => <Stat key={l} label={l} value={v} color={c} />)}
      </div>
      <div className="evs-bar" style={{ gap: 6, justifyContent: 'flex-start' }} data-testid="appt-kind">
        {([['appt', `Appointments (${db.appointments.filter((a) => !isWalkIn(a)).length})`], ['visit', `Walk-in Visits (${db.appointments.filter((a) => isWalkIn(a)).length})`]] as const).map(([k, l]) => (
          <button key={k} type="button" onClick={() => setKind(k)} className="inv-act" style={{ fontWeight: kind === k ? 700 : 400, background: kind === k ? '#1f8ee3' : undefined, color: kind === k ? '#fff' : undefined }}>{l}</button>
        ))}
      </div>
      <div className="evs-bar" style={{ gap: 8, flexWrap: 'wrap', justifyContent: 'flex-start' }}>
        <span className="flex items-center gap-2" style={{ border: '1px solid #b9c4d1', background: '#fff', padding: '0 8px', height: 28 }}>
          <Search size={13} style={{ color: '#8a95a1' }} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search patient, UHID or token" style={{ border: 0, outline: 0, fontSize: 12, width: 220, background: 'transparent' }} data-testid="appt-search" />
        </span>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={{ border: '1px solid #b9c4d1', background: '#fff', padding: '3px 8px', fontSize: 12, height: 28, borderRadius: 0 }} />
        <SearchSelect className="w-56" value={doctor} onChange={setDoctor} allLabel="All doctors" testId="appt-doctor-filter" options={doctorOptions(db).map((d) => ({ value: d.id, label: d.name }))} />
        <select value={status} onChange={(e) => setStatus(e.target.value)} style={{ border: '1px solid #b9c4d1', background: '#fff', padding: '3px 8px', fontSize: 12, height: 28, borderRadius: 0 }}><option value="">All statuses</option>{['Booked', 'Checked-in', 'In consultation', 'Completed', 'Cancelled', 'No-show'].map((s) => <option key={s}>{s}</option>)}</select>
        {(date || doctor || status || q) && <button type="button" className="evs-link" onClick={() => { setDate(''); setDoctor(''); setStatus(''); setQ(''); }}>Clear</button>}
        <span style={{ marginLeft: 'auto', fontSize: 11, color: '#6b7480' }}>{rows.length} {kind === 'visit' ? 'walk-in visit' : 'appointment'}{rows.length === 1 ? '' : 's'}</span>
      </div>
      {msg && <p className={`evs-note ${msg.k === 'err' ? 'bad' : 'ok'}`} role={msg.k === 'err' ? 'alert' : 'status'}>{msg.t}</p>}
      <div className="evs-panel" style={{ padding: '10px 14px 18px' }}>
        <table className="evs-table" data-testid="appt-table">
          <thead><tr>{['Date', 'Time', 'Token', 'Patient', 'Doctor', 'Type', 'Fee', 'Status', 'Action'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>
            {rows.map((a) => (
              <tr key={a.id}>
                <td style={{ whiteSpace: 'nowrap' }}>{fmtDate(a.date)}</td><td>{a.time}</td><td><b>{tokenLabel(a.tokenNo)}</b></td>
                <td>{fullName(patientOf(db, a.patientId))}<div className="evs-sub">{patientOf(db, a.patientId)?.uhid}</div></td>
                <td>{staffName(db, a.doctorId)}<div className="evs-sub">{deptName(db, a.departmentId)}</div></td>
                <td>{a.source === 'Walk-in' ? 'Walk-in' : a.visitType}</td>
                <td style={{ whiteSpace: 'nowrap' }} data-testid={`fee-${a.id}`}>{Number(a.fee) ? `Rs. ${Number(a.fee).toLocaleString('en-IN')}` : '-'}</td>
                <td><b style={{ color: STATUS_COLOR[a.status] || '#6b7480', fontSize: 11 }}>{a.status}</b></td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  <button type="button" className="inv-act" onClick={() => onSlip(a)}>Token</button>
                  {a.status === 'Booked' && a.date === todayStr() && <button type="button" className="inv-act" style={{ color: '#1d7a43', borderColor: '#8cc9a3' }} onClick={() => run(() => checkIn(a.id), `${tokenLabel(a.tokenNo)} checked in and sent to the OPD queue`)}>Check in</button>}
                  {a.status === 'Booked' && <button type="button" className="inv-act" onClick={() => { setMoving(a); setNewDate(a.date); setNewTime(''); setMoveErr(''); }}>Reschedule</button>}
                  {a.status === 'Booked' && a.date <= todayStr() && <button type="button" className="inv-act" onClick={() => run(() => markNoShow(a.id), 'Marked as no-show')}>No-show</button>}
                  {['Booked', 'Checked-in'].includes(a.status) && <button type="button" className="inv-act" style={{ color: '#c62828', borderColor: '#e3a3a0' }} onClick={() => { setCancelling(a); setReason(''); setCancelErr(''); }}>Cancel</button>}
                </td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={9} className="evs-none">No appointments match.</td></tr>}
          </tbody>
        </table>
      </div>
      {cancelling && (
        <Dialog title={`Cancel ${tokenLabel(cancelling.tokenNo)}`} onClose={() => setCancelling(null)} testid="appt-cancel" width={460}>
          <form noValidate onSubmit={(e) => { e.preventDefault(); try { cancelAppointment(cancelling.id, reason); setMsg({ k: 'ok', t: `${tokenLabel(cancelling.tokenNo)} cancelled. The slot is free again.` }); setCancelling(null); } catch (x) { setCancelErr(errMsg(x)); } }}>
            <label className="evs-f"><span>Reason <b style={{ color: '#c62828' }}>*</b></span><input value={reason} onChange={(e) => setReason(e.target.value)} data-testid="cancel-reason" /></label>
            {cancelErr && <p className="evs-note bad" role="alert">{cancelErr}</p>}
            <div className="flex justify-end gap-2" style={{ marginTop: 10 }}>
              <button type="button" className="inv-act" style={{ padding: '6px 14px' }} onClick={() => setCancelling(null)}>Keep appointment</button>
              <button type="submit" className="inv-top" style={{ background: '#c62828', borderColor: '#a31f1f' }}>Cancel appointment</button>
            </div>
          </form>
        </Dialog>
      )}
      {moving && (
        <Dialog title={`Reschedule ${tokenLabel(moving.tokenNo)} - ${fullName(patientOf(db, moving.patientId))}`} onClose={() => setMoving(null)} testid="appt-move" width={760}>
          <form noValidate onSubmit={(e) => { e.preventDefault(); if (!newTime) return setMoveErr('Choose a new time slot'); try { rescheduleAppointment(moving.id, newDate, newTime); setMsg({ k: 'ok', t: 'Appointment rescheduled' }); setMoving(null); } catch (x) { setMoveErr(errMsg(x)); } }}>
            <p className="evs-sub" style={{ marginBottom: 8 }}>{staffName(db, moving.doctorId)}, now on {fmtDate(moving.date)} at {moving.time}</p>
            <label className="evs-f" style={{ maxWidth: 360 }}><span>New date</span><input type="date" min={todayStr()} value={newDate} onChange={(e) => { setNewDate(e.target.value); setNewTime(''); }} /></label>
            <SlotPicker doctorId={moving.doctorId} date={newDate} value={newTime} onChange={setNewTime} ignoreApptId={moving.id} onJump={(d) => { setNewDate(d); setNewTime(''); }} />
            {moveErr && <p className="evs-note bad" role="alert">{moveErr}</p>}
            <div className="flex justify-end gap-2" style={{ marginTop: 10 }}>
              <button type="button" className="inv-act" style={{ padding: '6px 14px' }} onClick={() => setMoving(null)}>Cancel</button>
              <button type="submit" className="inv-top">Move appointment</button>
            </div>
          </form>
        </Dialog>
      )}
    </>
  );
}

function Inner() {
  const mounted = useMounted();
  const params = useSearchParams();
  const router = useRouter();
  const db = useDb();
  const [slip, setSlip] = useState<Row | null>(null);
  const [searching, setSearching] = useState(false);
  const [visitFor, setVisitFor] = useState<Row | null>(null); const [visitOpen, setVisitOpen] = useState(false);
  const [handled, setHandled] = useState(false);
  const wanted = params.get('patient') || '';
  // A link from the registration, profile or follow-up screens opens the Out-Patient Visit dialog for that patient.
  useEffect(() => { if (handled || !mounted || !wanted) return; const p = patientOf(db, wanted); if (p) { setVisitFor(p); setVisitOpen(true); } setHandled(true); }, [handled, mounted, wanted, db]);
  if (!mounted) return <div className="evs"><p className="evs-hint">Loading...</p></div>;
  const closeVisit = () => { setVisitOpen(false); setVisitFor(null); if (wanted) router.replace('/front-office/appointments'); };
  const slipActions = slip && slip.status === 'Booked' && slip.date === todayStr() ? (
    <button type="button" className="inv-act" style={{ padding: '6px 14px' }} data-testid="send-to-opd" onClick={() => { try { checkIn(slip.id); setSlip(null); } catch { /* shown in the list */ } }}>Patient is here: send to OPD</button>
  ) : null;
  return (
    <div className="evs" data-testid="appointments-page">
      <h1 className="evs-h1">Appointment Booking</h1>
      <div className="evs-bar" style={{ justifyContent: 'flex-start', gap: 8 }}>
        <button type="button" className="ecl-ibtn evs-save" onClick={() => setVisitOpen(true)} data-testid="book-new"><CalendarCheck size={14} /><span>Out-Patient Visit</span></button>
        <button type="button" className="inv-act" style={{ height: 30, padding: '0 12px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 6 }} onClick={() => setSearching(true)} data-testid="patient-search-open"><Search size={13} /> Registered Patient Search</button>
        <span className="evs-sub" style={{ marginLeft: 8 }}>Add a visit with the Out-Patient Visit button. This list shows all the visits and appointments, with check-in, reschedule and cancel.</span>
      </div>
      <AppointmentList onSlip={setSlip} />
      <TokenSlip appt={slip} onClose={() => setSlip(null)} actions={slipActions} />
      {searching && <RegisteredPatientSearch onClose={() => setSearching(false)} onSelect={(p) => { setSearching(false); setVisitFor(p); setVisitOpen(true); }} />}
      {visitOpen && <OutPatientVisitDialog key={visitFor?.id || 'none'} patient={visitFor} onSearch={() => setSearching(true)} onClose={closeVisit} initialDoctor={params.get('doctor') || ''} initialType={params.get('type') || 'New'} defaultType="New" />}
    </div>
  );
}

export default function AppointmentBookingPage() {
  return <Suspense fallback={<div className="evs"><p className="evs-hint">Loading...</p></div>}><Inner /></Suspense>;
}
