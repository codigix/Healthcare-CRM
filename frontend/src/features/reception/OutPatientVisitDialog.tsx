"use client";

import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Eraser, Save, Search, X, Plus, Minus } from 'lucide-react';
import { useDb, update, DbError, type Row } from '@/data/db';
import { bookAppointment, cancelAppointment, fullName, staffName, tokenLabel } from '@/data/receptionActions';
import { computeSlots, leaveOn, sessionsOn, todayStr, weekdayOf, type Slot } from '@/data/slots';
import { VISIT_TYPES } from '@/data/lists';
import { doctorOptions } from '@/features/reception/parts';
import PatientPicker from '@/features/reception/PatientPicker';
import { toast } from '@/lib/toast';

const dmy = (d?: string) => (d ? String(d).slice(0, 10).split('-').reverse().join('/') : '');

/** eClinic "Out-Patient Visit": add today's visit for a registered patient, see today's visits and the earlier ones. */
export default function OutPatientVisitDialog({ patient: given, onSearch, onClose, initialDoctor = '', initialType = 'New', inline = false }: { patient: Row | null; onSearch?: () => void; onClose: () => void; initialDoctor?: string; initialType?: string; inline?: boolean }) {
  const db = useDb();
  const today = todayStr();
  // The patient can be given by the caller or searched and picked here.
  const [patient, setPatient] = useState<Row | null>(given);
  useEffect(() => { setPatient(given); }, [given]);
  const [type, setType] = useState(VISIT_TYPES.includes(initialType) ? initialType : 'New'); const [desc, setDesc] = useState('');
  const [dept, setDept] = useState(() => (initialDoctor ? String(db.staff.find((s) => s.id === initialDoctor)?.departmentId || '') : '')); const [doctor, setDoctor] = useState(initialDoctor);
  const [date, setDate] = useState(todayStr()); const [time, setTime] = useState('');
  const [err, setErr] = useState(''); const [prevOpen, setPrevOpen] = useState(false);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented && !inline) onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose, inline]);

  const mine = useMemo(() => db.appointments.filter((a) => patient && a.patientId === patient.id).sort((x, y) => String(y.bookedAt || y.date).localeCompare(String(x.bookedAt || x.date))), [db.appointments, patient]);
  const todays = mine.filter((a) => a.date >= today && a.status !== 'Cancelled');
  const previous = mine.filter((a) => a.date < today || a.status === 'Cancelled');
  const depts = db.departments.filter((d) => doctorOptions(db, d.id).length);
  const doctors = doctorOptions(db, dept || undefined);
  const visitNo = (a: Row) => a.visitNo || String(a.id).slice(-4).toUpperCase();
  const deptOf = (a: Row) => String(db.departments.find((d) => d.id === a.departmentId)?.name || '').toUpperCase();

  const pickDept = (id: string) => { setDept(id); if (doctor && !doctorOptions(db, id || undefined).some((d) => d.id === doctor)) setDoctor(''); };
  const pickDoctor = (id: string) => { setDoctor(id); const d = db.staff.find((s) => s.id === id); if (d?.departmentId) setDept(d.departmentId); };
  const clear = () => { setType('New'); setDesc(''); setDept(''); setDoctor(''); setDate(today); setTime(''); setErr(''); };
  const pname = patient ? fullName(patient) : '';
  // The doctor's slots on the chosen date, by the same rule that checks the booking (schedule, leave, booked, passed, full).
  const slotInfo = useMemo(() => {
    const doc = db.staff.find((x) => x.id === doctor);
    if (!doc || !date) return { slots: [] as Slot[], free: 0, blocked: '' };
    const leave = leaveOn(db, doc.id, date);
    if (leave) return { slots: [] as Slot[], free: 0, blocked: `On leave on this date${leave.reason ? ` (${leave.reason})` : ''}` };
    if (!sessionsOn(db, doc.id, date).length) return { slots: [] as Slot[], free: 0, blocked: `No OPD schedule on ${weekdayOf(date)}` };
    const slots = computeSlots(db, doc.id, date);
    return { slots, free: slots.filter((x) => x.state === 'free').length, blocked: '' };
  }, [db, doctor, date]);
  // A chosen slot that is no longer free (doctor or date changed, or just booked) is cleared.
  useEffect(() => { if (time && !slotInfo.slots.some((x) => x.time === time && x.state === 'free')) setTime(''); }, [slotInfo, time]);
  const save = () => {
    setErr('');
    if (!patient) return setErr('Select the patient: type the name, UHID or mobile number in the Patient box and pick from the list.');
    if (!doctor) return setErr('Choose the doctor for this visit.');
    if (!date || date < today) return setErr('Choose today or a later date.');
    // Today with no time = walk-in now (token, checked in). A time (today later, or any later date) = booked appointment.
    const later = date > today || !!time;
    if (slotInfo.blocked) return setErr(`The doctor cannot see patients on this date: ${slotInfo.blocked}. Choose another date or doctor.`);
    if (date > today && !time) return setErr(slotInfo.free ? 'Choose a free slot in Time for a later date.' : 'The doctor has no free slot on this date. Choose another date or doctor.');
    if (todays.some((a) => a.date === date && a.doctorId === doctor && !['Completed', 'Cancelled'].includes(a.status))) return setErr('This patient already has an open visit with this doctor on this date.');
    try {
      const no = Math.max(0, ...db.appointments.map((a) => Number(a.visitNo) || 0)) + 1;
      const a = bookAppointment({ patientId: patient.id, doctorId: doctor, date, time: later ? time : undefined, visitType: type, source: later ? 'Counter' : 'Walk-in', reason: desc.trim() } as any);
      update('appointments', a.id, { visitNo: no }); // the visit number shown in the lists
      const tok = tokenLabel(a.tokenNo);
      toast.success(a.status === 'Checked-in' ? `Visit saved successfully. Visit No. ${no} · Token ${tok}` : `Appointment booked successfully. Visit No. ${no} · Token ${tok} · ${dmy(date)} ${time}`);
      clear();
    } catch (e) { const m = e instanceof DbError ? e.message : 'The visit could not be saved.'; setErr(m); toast.error(m); }
  };
  const remove = (a: Row) => { try { cancelAppointment(a.id, 'Visit removed from the registration screen'); } catch (e) { setErr(e instanceof DbError ? e.message : 'Could not remove the visit.'); } };

  return (
    <div className={inline ? '' : 'fixed inset-0 z-[95] flex items-start justify-center bg-black/40 p-4 pt-16 overflow-auto'} onMouseDown={(e) => { if (!inline && e.target === e.currentTarget) onClose(); }}>
      <div role={inline ? undefined : 'dialog'} aria-label="Out-Patient Visit" className="ecl ecl-opv" style={inline ? { width: '100%', maxWidth: '100%', boxShadow: 'none', border: '1px solid #b9d3ec' } : undefined} data-testid="opv">
        <div className="ecl-rps-head"><h2 style={{ fontSize: 14 }}>Out-Patient Visit</h2>{!inline && <button type="button" onClick={onClose} className="ecl-rps-close" aria-label="Close" data-testid="opv-close"><X size={14} strokeWidth={3} /></button>}</div>
        <div style={{ padding: '10px 14px 16px' }}>
          <div className="flex items-center justify-between" style={{ marginBottom: 8 }}>
            <div><span style={{ fontSize: 15 }}>Add Patient Visit</span><span style={{ fontSize: 12, color: '#6b7480', marginLeft: 12 }} data-testid="opv-patient">{patient ? `${pname} · ${patient.uhid}` : 'No patient selected'}</span></div>
            <div className="flex gap-1.5">{onSearch && <button type="button" className="ecl-ibtn" title="Search patient" onClick={onSearch} data-testid="opv-search"><Search size={17} /></button>}<button type="button" className="ecl-ibtn" title="Save visit" onClick={save} data-testid="opv-save"><Save size={17} /></button><button type="button" className="ecl-ibtn" title="Clear" onClick={clear} data-testid="opv-clear"><Eraser size={17} /></button></div>
          </div>
          <div style={{ marginBottom: 8 }}><label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#0d3b6e', marginBottom: 3 }}>Patient <span style={{ color: '#c62828' }}>*</span></label><PatientPicker patients={db.patients} value={patient} onChange={(p) => { setPatient(p); setErr(''); }} autoFocus={!given} testid="opv-pp" /></div>
          {err && <p role="alert" data-testid="opv-error" style={{ color: '#c62828', fontSize: 12, marginBottom: 6 }}>{err}</p>}
          <table className="ecl-ptable ecl-opv-form"><thead><tr><th>Visit Type</th><th>Description</th><th>Clinic/Department</th><th>Doctor/Nurse</th><th>Date</th><th>Time</th></tr></thead>
            <tbody><tr>
              <td><select value={type} onChange={(e) => setType(e.target.value)} data-testid="opv-type">{VISIT_TYPES.map((v) => <option key={v} value={v}>{v === 'New' ? 'General Visit' : v}</option>)}</select></td>
              <td><input value={desc} onChange={(e) => setDesc(e.target.value)} data-testid="opv-desc" /></td>
              <td><select value={dept} onChange={(e) => pickDept(e.target.value)} data-testid="opv-dept"><option value="">Select</option>{depts.map((d) => <option key={d.id} value={d.id}>{String(d.name).toUpperCase()}</option>)}</select></td>
              <td><select value={doctor} onChange={(e) => pickDoctor(e.target.value)} data-testid="opv-doctor"><option value="">Select</option>{doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></td>
              <td><input type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} data-testid="opv-date" /></td>
              <td><select value={time} onChange={(e) => setTime(e.target.value)} disabled={!doctor || !!slotInfo.blocked} title={slotInfo.blocked || (!doctor ? 'Choose the doctor first' : 'The doctor\'s slots on this date')} data-testid="opv-time">
                  <option value="">{date === today ? 'Walk-in now (token)' : doctor ? 'Select slot' : 'Choose doctor'}</option>
                  {slotInfo.slots.map((sl) => <option key={`${sl.sessionId}-${sl.time}`} value={sl.time} disabled={sl.state !== 'free'}>{sl.time}{sl.state === 'free' ? '' : sl.state === 'booked' ? ' · booked' : sl.state === 'past' ? ' · passed' : ' · list full'}</option>)}
                </select>
                <div style={{ fontSize: 10.5, color: slotInfo.blocked ? '#c62828' : date === today && !time ? '#1d7a43' : '#0d59a0', marginTop: 2 }} data-testid="opv-time-hint">{!doctor ? 'Choose the doctor to see slots' : slotInfo.blocked ? slotInfo.blocked : date === today && !time ? `Walk-in now · ${slotInfo.free} free slot(s) left today` : time ? (date === today ? 'Appointment later today' : 'Appointment slot') : `${slotInfo.free} free slot(s) · pick one *`}</div></td>
            </tr></tbody></table>

          <p style={{ fontSize: 14, margin: '14px 0 4px' }}>Today&apos;s and Upcoming Visits</p>
          <table className="ecl-ptable" data-testid="opv-today"><thead><tr>{['SN', 'Visit No.', 'Visit Date', 'Time', 'Patient Name', 'Clinic/Department', 'Doctor/Nurse Name', ''].map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
            <tbody>{todays.map((a, i) => <tr key={a.id}><td>{i + 1}</td><td>{visitNo(a)}</td><td>{dmy(a.date)}</td><td>{a.time || ''}</td><td>{pname}</td><td>{deptOf(a)}</td><td>{staffName(db, a.doctorId)}</td>
              <td>{['Booked', 'Checked-in'].includes(a.status) && <button type="button" title="Remove this visit" onClick={() => remove(a)} style={{ color: '#d32f2f' }} data-testid={`opv-del-${i}`}><X size={14} strokeWidth={3} /></button>}</td></tr>)}
              {!todays.length && <tr><td colSpan={8} style={{ textAlign: 'center', color: '#8a94a0', padding: '10px 0' }}>No visit added.</td></tr>}</tbody></table>

          <button type="button" onClick={() => setPrevOpen((o) => !o)} className="flex items-center gap-1.5" style={{ fontSize: 14, margin: '14px 0 4px' }} data-testid="opv-prev-toggle">{prevOpen ? <Minus size={13} /> : <Plus size={13} />}Previous Visits</button>
          {prevOpen && <table className="ecl-ptable" data-testid="opv-prev"><thead><tr>{['SN', 'Visit No.', 'Visit Date', 'Patient Name', 'Clinic/Department', 'Doctor/Nurse Name'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>{previous.map((a, i) => <tr key={a.id}><td>{i + 1}</td><td>{visitNo(a)}</td><td>{dmy(a.date)}</td><td>{pname}</td><td>{deptOf(a)}</td><td>{staffName(db, a.doctorId)}</td></tr>)}
              {!previous.length && <tr><td colSpan={6} style={{ textAlign: 'center', color: '#8a94a0', padding: '10px 0' }}>No earlier visits.</td></tr>}</tbody></table>}
        </div>
      </div>
    </div>
  );
}
