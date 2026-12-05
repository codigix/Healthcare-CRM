"use client";

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { CalendarCheck, Search } from 'lucide-react';
import Modal from '@/components/UI/Modal';
import { useDb, DbError, type Row } from '@/data/db';
import { cancelAppointment, checkIn, deptName, fullName, markNoShow, patientOf, rescheduleAppointment, staffName, tokenLabel } from '@/data/receptionActions';
import { FREED, todayStr } from '@/data/slots';
import { fmtDate } from '@/data/actions';
import { PageHeader, Panel, useMounted } from '@/features/admin/ui';
import OutPatientVisitDialog from '@/features/reception/OutPatientVisitDialog';
import RegisteredPatientSearch from '@/features/reception/RegisteredPatientSearch';
import { Alert, Field, PatientSearchBox, Pill, SearchSelect, SlotPicker, SmallBtn, Table, Td, TokenSlip, Tr, btnGhost, btnPrimary, doctorOptions, errMsg, inputCls } from '@/features/reception/parts';

function AppointmentList({ onSlip }: { onSlip: (a: Row) => void }) {
  const db = useDb();
  const [date, setDate] = useState(''); const [doctor, setDoctor] = useState(''); const [status, setStatus] = useState(''); const [q, setQ] = useState('');
  const [msg, setMsg] = useState<{ k: 'ok' | 'err'; t: string } | null>(null);
  const [cancelling, setCancelling] = useState<Row | null>(null); const [reason, setReason] = useState(''); const [cancelErr, setCancelErr] = useState('');
  const [moving, setMoving] = useState<Row | null>(null); const [newDate, setNewDate] = useState(''); const [newTime, setNewTime] = useState(''); const [moveErr, setMoveErr] = useState('');
  const rows = useMemo(() => db.appointments.filter((a) => (!date || a.date === date) && (!doctor || a.doctorId === doctor) && (!status || a.status === status)
    && (!q.trim() || `${fullName(patientOf(db, a.patientId))} ${patientOf(db, a.patientId)?.uhid} ${tokenLabel(a.tokenNo)}`.toLowerCase().includes(q.trim().toLowerCase())))
    .sort((a, b) => `${b.date}${b.time}`.localeCompare(`${a.date}${a.time}`)), [db, date, doctor, status, q]);
  const run = (fn: () => any, ok: string) => { try { fn(); setMsg({ k: 'ok', t: ok }); } catch (e) { setMsg({ k: 'err', t: errMsg(e) }); } };
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[['Today', db.appointments.filter((a) => a.date === todayStr() && !FREED.includes(a.status)).length, 'text-blue-400'], ['Upcoming', db.appointments.filter((a) => a.date > todayStr() && a.status === 'Booked').length, 'text-indigo-400'], ['Completed', db.appointments.filter((a) => a.status === 'Completed').length, 'text-emerald-400'], ['Cancelled / no-show', db.appointments.filter((a) => FREED.includes(a.status)).length, 'text-red-400']].map(([l, v, c]) => (
          <div key={String(l)} className="bg-dark-secondary rounded p-4 border border-gray-800"><p className="text-sm text-gray-400">{l}</p><p className={`text-2xl font-bold mt-2 ${c}`}>{v}</p></div>))}
      </div>
      <div className="flex flex-wrap gap-3">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search patient, UHID or token" className={`${inputCls} !w-64`} data-testid="appt-search" />
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={`${inputCls} !w-auto`} />
        <SearchSelect className="w-56" value={doctor} onChange={setDoctor} allLabel="All doctors" testId="appt-doctor-filter" options={doctorOptions(db).map((d) => ({ value: d.id, label: d.name }))} />
        <select value={status} onChange={(e) => setStatus(e.target.value)} className={`${inputCls} !w-auto`}><option value="">All statuses</option>{['Booked', 'Checked-in', 'In consultation', 'Completed', 'Cancelled', 'No-show'].map((s) => <option key={s}>{s}</option>)}</select>
        {(date || doctor || status || q) && <button type="button" className={btnGhost} onClick={() => { setDate(''); setDoctor(''); setStatus(''); setQ(''); }}>Clear</button>}
      </div>
      {msg && <Alert kind={msg.k}>{msg.t}</Alert>}
      <Panel title={`${rows.length} appointment${rows.length === 1 ? '' : 's'}`}>
        <Table head={['Date', 'Time', 'Token', 'Patient', 'Doctor', 'Type', 'Status', '']} empty="No appointments match.">
          {rows.map((a) => (
            <Tr key={a.id}>
              <Td>{fmtDate(a.date)}</Td><Td>{a.time}</Td><Td><b>{tokenLabel(a.tokenNo)}</b></Td><Td>{fullName(patientOf(db, a.patientId))}<span className="block text-xs text-gray-500">{patientOf(db, a.patientId)?.uhid}</span></Td>
              <Td>{staffName(db, a.doctorId)}<span className="block text-xs text-gray-500">{deptName(db, a.departmentId)}</span></Td><Td>{a.source === 'Walk-in' ? 'Walk-in' : a.visitType}</Td><Td><Pill value={a.status} /></Td>
              <Td className="whitespace-nowrap">
                <SmallBtn tone="gray" onClick={() => onSlip(a)}>Token</SmallBtn>
                {a.status === 'Booked' && a.date === todayStr() && <SmallBtn tone="green" onClick={() => run(() => checkIn(a.id), `${tokenLabel(a.tokenNo)} checked in and sent to the OPD queue`)}>Check in</SmallBtn>}
                {a.status === 'Booked' && <SmallBtn onClick={() => { setMoving(a); setNewDate(a.date); setNewTime(''); setMoveErr(''); }}>Reschedule</SmallBtn>}
                {a.status === 'Booked' && a.date <= todayStr() && <SmallBtn tone="gray" onClick={() => run(() => markNoShow(a.id), 'Marked as no-show')}>No-show</SmallBtn>}
                {['Booked', 'Checked-in'].includes(a.status) && <SmallBtn tone="red" onClick={() => { setCancelling(a); setReason(''); setCancelErr(''); }}>Cancel</SmallBtn>}
              </Td>
            </Tr>
          ))}
        </Table>
      </Panel>
      <Modal isOpen={!!cancelling} onClose={() => setCancelling(null)} title={cancelling ? `Cancel ${tokenLabel(cancelling.tokenNo)}` : ''} size="md">
        <form noValidate className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (!cancelling) return; try { cancelAppointment(cancelling.id, reason); setMsg({ k: 'ok', t: `${tokenLabel(cancelling.tokenNo)} cancelled. The slot is free again.` }); setCancelling(null); } catch (x) { setCancelErr(errMsg(x)); } }}>
          <Field label="Reason" required half={false}><input value={reason} onChange={(e) => setReason(e.target.value)} className={inputCls} data-testid="cancel-reason" /></Field>
          {cancelErr && <Alert kind="err">{cancelErr}</Alert>}
          <div className="flex justify-end gap-3"><button type="button" className={btnGhost} onClick={() => setCancelling(null)}>Keep appointment</button><button type="submit" className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-sm font-medium">Cancel appointment</button></div>
        </form>
      </Modal>
      <Modal isOpen={!!moving} onClose={() => setMoving(null)} title={moving ? `Reschedule ${tokenLabel(moving.tokenNo)} - ${fullName(patientOf(db, moving.patientId))}` : ''} size="2xl">
        {moving && (
          <form noValidate className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (!newTime) return setMoveErr('Choose a new time slot'); try { rescheduleAppointment(moving.id, newDate, newTime); setMsg({ k: 'ok', t: 'Appointment rescheduled' }); setMoving(null); } catch (x) { setMoveErr(errMsg(x)); } }}>
            <p className="text-sm text-gray-400">{staffName(db, moving.doctorId)}, now on {fmtDate(moving.date)} at {moving.time}</p>
            <Field label="New date" half={false}><input type="date" min={todayStr()} value={newDate} onChange={(e) => { setNewDate(e.target.value); setNewTime(''); }} className={`${inputCls} !w-auto`} /></Field>
            <SlotPicker doctorId={moving.doctorId} date={newDate} value={newTime} onChange={setNewTime} ignoreApptId={moving.id} onJump={(d) => { setNewDate(d); setNewTime(''); }} />
            {moveErr && <Alert kind="err">{moveErr}</Alert>}
            <div className="flex justify-end gap-3"><button type="button" className={btnGhost} onClick={() => setMoving(null)}>Cancel</button><button type="submit" className={btnPrimary}>Move appointment</button></div>
          </form>
        )}
      </Modal>
    </div>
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
  if (!mounted) return <div className="py-16 text-center text-sm text-gray-400">Loading...</div>;
  const closeVisit = () => { setVisitOpen(false); setVisitFor(null); if (wanted) router.replace('/front-office/appointments'); };
  const slipActions = slip && slip.status === 'Booked' && slip.date === todayStr() ? (
    <button type="button" className={btnGhost} data-testid="send-to-opd" onClick={() => { try { checkIn(slip.id); setSlip(null); } catch { /* shown in the list */ } }}>Patient is here: send to OPD</button>
  ) : null;
  return (
    <div className="space-y-4">
      <PageHeader icon={CalendarCheck} step="Step 7 · Appointments" title="Appointment Booking" description="Add a visit with the Out-Patient Visit button. This list shows all the visits and appointments, with check-in, reschedule and cancel." />
      <div className="flex flex-wrap gap-3">
        <button type="button" className={btnPrimary} onClick={() => setVisitOpen(true)} data-testid="book-new"><CalendarCheck size={16} /> Out-Patient Visit</button>
        <button type="button" className={btnGhost} onClick={() => setSearching(true)} data-testid="patient-search-open"><Search size={16} /> Registered Patient Search</button>
      </div>
      <AppointmentList onSlip={setSlip} />
      <TokenSlip appt={slip} onClose={() => setSlip(null)} actions={slipActions} />
      {searching && <RegisteredPatientSearch onClose={() => setSearching(false)} onSelect={(p) => { setSearching(false); setVisitFor(p); setVisitOpen(true); }} />}
      {visitOpen && <OutPatientVisitDialog key={visitFor?.id || 'none'} patient={visitFor} onSearch={() => setSearching(true)} onClose={closeVisit} initialDoctor={params.get('doctor') || ''} initialType={params.get('type') || 'New'} />}
    </div>
  );
}

export default function AppointmentBookingPage() {
  return <Suspense fallback={<div className="py-16 text-center text-sm text-gray-400">Loading...</div>}><Inner /></Suspense>;
}
