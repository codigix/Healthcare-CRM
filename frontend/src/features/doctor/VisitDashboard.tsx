"use client";

import React, { useEffect, useMemo, useState } from 'react';
import NurseCheckup from '@/features/consultation/NurseCheckup';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Eraser, Search } from 'lucide-react';
import { useAuthStore } from '@/lib/store';
import { useDb, DbError, type Row } from '@/data/db';
import { ageOf, careStatus, checkIn, deptName, doctorsOf, fullName, patientOf, staffName } from '@/data/receptionActions';
import { acknowledgeVisit, isNurseUser, encounterForAppointment, isActive, startConsultation } from '@/data/consultation';
import { todayStr } from '@/data/slots';
import { useMounted } from '@/features/admin/ui';
import { myDoctorId } from '@/features/doctor/DoctorAppointments';

type Stage = 'Booked' | 'New Patient' | 'Nurse Seen' | 'Doctor Seen' | 'Visit Complete';
// Booked = appointment made, patient not checked in yet; it moves to New Patient once the patient arrives.
const STAGES: Stage[] = ['Booked', 'New Patient', 'Nurse Seen', 'Doctor Seen', 'Visit Complete'];
const dmy = (d?: string) => (d ? String(d).slice(0, 10).split('-').reverse().join('/') : '');
const hm = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '');

/** eClinic "Visit Dashboard": the doctor's visits for a day, grouped as New Patient, Nurse Seen, Doctor Seen and Visit Complete. */
export default function VisitDashboard() {
  const db = useDb(); const router = useRouter(); const mounted = useMounted(); const user = useAuthStore((s) => s.user);
  const isNurse = isNurseUser(user); const mine = isNurse ? '' : myDoctorId(db, user);
  const [by, setBy] = useState('reg'); const [q, setQ] = useState(''); const [doctor, setDoctor] = useState(''); const [ptype, setPtype] = useState('Out Patient'); const [date, setDate] = useState(todayStr()); const [stage, setStage] = useState<Stage | ''>(''); const [err, setErr] = useState('');
  const [nurseAppt, setNurseAppt] = useState(''); const [toast, setToast] = useState('');
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 6000); return () => clearTimeout(t); }, [toast]);

  const rows = useMemo(() => db.appointments.filter((a) => a.date === date && !['Cancelled', 'No-show'].includes(a.status) && (mine ? a.doctorId === mine : !doctor || a.doctorId === doctor)).map((a) => {
    const enc = encounterForAppointment(db, a.id); const p = patientOf(db, a.patientId);
    const nurse = db.vitals.some((v) => v.appointmentId === a.id) || !!a.nurseAckAt;
    const st: Stage = a.status === 'Booked' && !enc ? 'Booked' : enc && !isActive(enc) ? 'Visit Complete' : a.status === 'Completed' ? 'Visit Complete' : enc || a.status === 'In consultation' ? 'Doctor Seen' : nurse ? 'Nurse Seen' : 'New Patient';
    return { a, enc, p, st };
  }).filter((r) => r.p).sort((x, y) => `${y.a.date}${y.a.checkedInAt || y.a.bookedAt || ''}`.localeCompare(`${x.a.date}${x.a.checkedInAt || x.a.bookedAt || ''}`)), [db, date, mine, doctor]);

  if (!mounted) return <div className="py-16 text-center text-sm text-gray-400">Loading...</div>;
  const needle = q.trim().toLowerCase();
  const match = (r: (typeof rows)[number]) => !needle || (by === 'reg' ? String(r.p!.uhid).toLowerCase().includes(needle) : by === 'name' ? fullName(r.p!).toLowerCase().includes(needle) : String(r.p!.phone).includes(needle.replace(/\D/g, '') || '§'));
  const typeOk = (r: (typeof rows)[number]) => (ptype === 'In Patient' ? careStatus(db, r.p!).value === 'Admitted' : ptype === 'Out Patient' ? true : true);
  const base = rows.filter((r) => match(r) && typeOk(r));
  const count = (s: Stage) => base.filter((r) => r.st === s).length;
  const shown = base.filter((r) => !stage || r.st === stage);

  const open = (r: (typeof rows)[number]) => {
    setErr('');
    try { if (isNurse) { acknowledgeVisit(r.a.id, user?.name || 'Nurse'); setNurseAppt(r.a.id); return; }
      const enc = r.enc || startConsultation(r.a.id); router.push(`/doctor/consultation/workspace/${enc.id}`); } catch (e) { setErr(e instanceof DbError ? e.message : 'The visit could not be opened.'); }
  };
  // Same check-in as reception: the booked patient joins the OPD queue as a New Patient.
  const arrived = (id: string) => { setErr(''); try { checkIn(id); } catch (e) { setErr(e instanceof DbError ? e.message : 'Could not check the patient in.'); } };
  const clear = () => { setBy('reg'); setQ(''); setDoctor(''); setPtype('Out Patient'); setStage(''); setDate(todayStr()); setErr(''); };
  const doctorName = mine ? staffName(db, mine) : '';

  return (
    <div className="evd" data-testid="visit-dashboard">
      <h1 className="evs-h1">Visit Dashboard</h1>
      {toast && <div role="status" data-testid="nurse-toast" style={{ position: 'fixed', top: 16, right: 16, zIndex: 1000, background: '#16a34a', color: '#fff', padding: '10px 16px', borderRadius: 6, boxShadow: '0 4px 12px rgba(0,0,0,.2)', fontSize: 14 }}>{toast}</div>}
      {nurseAppt && <NurseCheckup appointmentId={nurseAppt} nurseName={user?.name || 'Nurse'} onClose={() => setNurseAppt('')} onSaved={(m) => { setNurseAppt(''); setToast(m); }} />}
      <div className="evd-filter">
        <div className="evd-row">
          <select value={by} onChange={(e) => setBy(e.target.value)} data-testid="vd-by" style={{ width: 150 }}><option value="reg">Reg. No.</option><option value="name">Patient Name</option><option value="mobile">Mobile No.</option></select>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Patient Search By" data-testid="vd-q" style={{ width: 190 }} />
          <label>Doctor</label>
          {mine ? <select disabled value={mine} data-testid="vd-doctor" style={{ width: 210 }}><option value={mine}>{doctorName}</option></select>
            : <select value={doctor} onChange={(e) => setDoctor(e.target.value)} data-testid="vd-doctor" style={{ width: 210 }}><option value="">All</option>{doctorsOf(db).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>}
          <label>Patient Type</label>
          <select value={ptype} onChange={(e) => setPtype(e.target.value)} data-testid="vd-type" style={{ width: 150 }}><option>Out Patient</option><option>In Patient</option></select>
          <label>Date</label><input type="date" value={date} onChange={(e) => setDate(e.target.value || todayStr())} data-testid="vd-date" style={{ width: 150 }} />
          <span className="flex gap-1.5 ml-auto"><button type="button" className="ecl-ibtn" style={{ width: 38, height: 28 }} title="Search" data-testid="vd-search"><Search size={15} /></button><button type="button" className="ecl-ibtn" style={{ width: 38, height: 28 }} title="Clear" onClick={clear} data-testid="vd-clear"><Eraser size={15} /></button></span>
        </div>
        <div className="evd-tiles" data-testid="vd-tiles">{STAGES.map((s) => <button key={s} type="button" className={`evd-tile ${stage === s ? 'on' : ''}`} onClick={() => setStage(stage === s ? '' : s)} data-testid={`tile-${s.replace(/\s/g, '-').toLowerCase()}`}>{s} ({count(s)})</button>)}</div>
      </div>
      {err && <p className="evs-note bad" role="alert" data-testid="vd-error">{err}</p>}
      <div style={{ overflowX: 'auto' }}>
        <table className="evs-table evd-table" data-testid="vd-table">
          <thead><tr>{['SN', 'Visit No.', 'Date & Time', 'Clinic/Department', 'Reg. No.', 'Patient Name', 'Age', 'Assigned User', 'Diagnosis', 'Prescription', 'Status', 'Visit Complete Date time', 'Remarks', 'Acknowledge'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>
            {shown.map((r, i) => (
              <tr key={r.a.id} data-visit={r.a.id} data-stage={r.st}>
                <td>{i + 1}</td><td className={r.st !== 'Visit Complete' ? 'evd-vno' : ''}>{r.a.visitNo || String(r.a.id).slice(-4).toUpperCase()}</td>
                <td>{dmy(r.a.date)} {hm(r.a.checkedInAt) || r.a.time}</td><td>{deptName(db, r.a.departmentId).toUpperCase()}</td><td>{String(r.p!.uhid).replace(/^UHID-0*/, '')}</td>
                <td><Link href={`/front-office/profile/${r.p!.id}`} className="evd-link">{fullName(r.p!)}</Link></td><td>{ageOf(r.p!.dob)}/{String(r.p!.gender || '?')[0]}</td><td>{staffName(db, r.a.doctorId)}</td>
                <td style={{ minWidth: 130 }}>{(r.enc?.diagnoses || []).length ? (r.enc!.diagnoses as any[]).map((d: any) => d.name).filter(Boolean).join(', ') : <span style={{ color: '#9aa5b1' }}>-</span>}</td>
                <td style={{ whiteSpace: 'nowrap' }}>{(() => { const rx = r.enc ? db.prescriptions.find((x) => x.encounterId === r.enc!.id && x.status !== 'Cancelled') : undefined; return rx ? <><b style={{ fontSize: 11, color: rx.status === 'Draft' ? '#d98a3a' : '#1d7a43' }}>{rx.status === 'Generated' ? 'Sent' : rx.status}</b><div style={{ fontSize: 10.5, color: '#6b7480' }}>{rx.rxNo || 'draft'}</div></> : <span style={{ color: '#9aa5b1' }}>-</span>; })()}</td>
                <td>{r.st === 'Booked' ? <span className="evd-booked" style={{ color: '#b26a00', fontWeight: 600 }} data-testid={`vd-booked-${r.a.id}`}>Booked · not arrived</span> : r.st === 'Doctor Seen' ? 'Doctor Seen' : r.st === 'Nurse Seen' ? 'Nurse Seen' : r.st === 'Visit Complete' ? 'Visit Complete' : 'New Patient'}</td>
                <td>{r.enc?.completedAt ? `${dmy(r.enc.completedAt)} ${hm(r.enc.completedAt)}` : ''}</td><td>{r.a.reason || ''}</td>
                <td>{r.st === 'Booked' ? (r.a.date === todayStr() ? <button type="button" className="evd-ack" onClick={() => arrived(r.a.id)} title="The patient is here: check in and move to New Patient" data-testid={`arrive-${r.a.id}`}>Mark Arrived</button> : <span style={{ color: '#6b7480' }}>Appointment</span>) : <>{isNurse && <span style={{ marginRight: 8 }} data-testid={`ackstate-${r.a.id}`}>{r.a.nurseAckAt ? 'Acknowledged' : 'Unacknowledged'}</span>}{!isNurse && !r.enc && r.st === 'Visit Complete' ? <Link href={`/front-office/profile/${r.p!.id}`} className="evd-ack" data-testid={`ack-${r.a.id}`}>View</Link> : <button type="button" className="evd-ack" onClick={() => open(r)} data-testid={`ack-${r.a.id}`}>{isNurse ? (r.a.nurseAckAt ? 'Open' : 'Acknowledge') : r.enc ? (r.st === 'Visit Complete' ? 'View' : 'Open') : 'Acknowledge'}</button>}</>}</td>
              </tr>))}
            {!shown.length && <tr><td colSpan={14} className="evs-none">{mine || doctor ? 'No visit for this day. Reception adds a visit from Registration, Out-Patient Visit.' : 'No visit for this day.'}</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
