"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import { Search } from 'lucide-react';
import { useAuthStore } from '@/lib/store';
import { useDb } from '@/data/db';
import { Dialog } from '@/features/ipd/parts';
import QuickCheckup from './QuickCheckup';
import { ApproveRxDialog } from './VisitPanels';
import { EmergencyAlert } from './EmergencyQueue';
import { ageOf, dateTimeOf, fullName, isWalkIn, patientOf, tokenLabel } from '@/data/receptionActions';
import { encounterOf, isActive, isNurseUser, reserveEncounterNo, startConsultation, waitsForDoctor } from '@/data/consultation';
import { todayStr } from '@/data/slots';
import { useMounted } from '@/features/admin/ui';
import { myDoctorId } from '@/features/doctor/DoctorAppointments';

const pretty = (s: string) => String(s).replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase());

const statusColor = (s: string): string => {
  if (['CONSULTATION_COMPLETED', 'DISPENSED', 'Dispensed', 'Generated', 'Completed'].includes(s)) return '#1d7a43';
  if (['IN_CONSULTATION', 'EXAMINATION_COMPLETED', 'DIAGNOSIS_COMPLETED', 'Approved', 'In consultation'].includes(s)) return '#1e9bea';
  if (s === 'Cancelled') return '#9aa3ad';
  if (s === 'None') return '#6b7480';
  return '#d98a3a';
};

const statusLabel = (s: string): string => {
  const map: Record<string, string> = {
    IN_CONSULTATION: 'In consultation', EXAMINATION_COMPLETED: 'Exam done',
    DIAGNOSIS_COMPLETED: 'Diagnosis done', PRESCRIPTION_DRAFT: 'Rx draft',
    PRESCRIPTION_APPROVED: 'Rx approved', PRESCRIPTION_GENERATED: 'Generated',
    SENT_TO_PHARMACY: 'Sent to pharmacy', PARTIALLY_DISPENSED: 'Part. dispensed',
    DISPENSED: 'Dispensed', CONSULTATION_COMPLETED: 'Completed',
  };
  return map[s] || pretty(s);
};

const NEXT: Record<string, string> = {
  IN_CONSULTATION: 'exam', EXAMINATION_COMPLETED: 'diagnosis', DIAGNOSIS_COMPLETED: 'prescription',
  PRESCRIPTION_DRAFT: 'prescription', PRESCRIPTION_APPROVED: 'pharmacy', PRESCRIPTION_GENERATED: 'pharmacy',
  SENT_TO_PHARMACY: 'pharmacy', PARTIALLY_DISPENSED: 'complete', DISPENSED: 'complete', CONSULTATION_COMPLETED: 'complete',
};

const Stat = ({ label, value, color }: { label: string; value: number; color: string }) => (
  <span style={{ borderLeft: `4px solid ${color}`, paddingLeft: 8 }}>{label}: <b>{value}</b></span>
);

/** Every consultation (encounter) of the signed-in doctor in the ecl/evs style. */
export default function ConsultationList() {
  const db = useDb();
  const mounted = useMounted();
  const user = useAuthStore((s) => s.user);
  const [q, setQ] = useState('');
  const [wErr, setWErr] = useState('');
  const [qcEnc, setQcEnc] = useState(''); const [qcMsg, setQcMsg] = useState<{ bad: boolean; t: string } | null>(null); const [okMsg, setOkMsg] = useState('');
  const [apprRx, setApprRx] = useState(''); // the prescription the doctor is approving
  const [view, setView] = useState<'all' | 'progress' | 'done'>('all');
  const [date, setDate] = useState('');

  // each waiting walk-in gets its Encounter No. as soon as it is listed (the same number is used when the checkup starts)
  React.useEffect(() => {
    if (!mounted) return;
    const day = todayStr();
    db.appointments.filter((a) => a.date === day && isWalkIn(a) && a.status === 'Checked-in' && !a.plannedEncNo && !db.encounters.some((e) => e.appointmentId === a.id))
      .forEach((a) => { try { reserveEncounterNo(a.id); } catch { /* listed without a number */ } });
  }, [mounted, db.appointments, db.encounters]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!mounted) return <div className="evs"><p className="evs-hint">Loading...</p></div>;

  const t = todayStr(); const nurse = isNurseUser(user);
  const mine = myDoctorId(db, user);
  const all = db.encounters
    .filter((e) => !mine || e.doctorId === mine)
    .sort((a, b) => String(b.startedAt).localeCompare(String(a.startedAt)));
  const rows = all.map((e) => ({
    e, p: patientOf(db, e.patientId),
    a: db.appointments.find((x) => x.id === e.appointmentId),
    rx: db.prescriptions.filter((r) => r.encounterId === e.id && r.status !== 'Cancelled')[0]
      || db.prescriptions.filter((r) => r.encounterId === e.id)[0],
    waiting: db.prescriptions.find((r) => r.encounterId === e.id && waitsForDoctor(r)),
  }));
  if (!nurse) rows.sort((a, b) => Number(!!b.waiting) - Number(!!a.waiting)); // the doctor sees what needs a signature first
  const list = rows.filter(({ e, p, rx }) =>
    (view === 'all' || (view === 'progress' ? isActive(e) : !isActive(e)))
    && (!date || String(e.startedAt).slice(0, 10) === date)
    && (!q.trim() || `${fullName(p)} ${p?.uhid} ${e.encounterNo} ${rx?.rxNo || ''} ${(e.diagnoses || []).map((d: any) => d.name).join(' ')}`.toLowerCase().includes(q.trim().toLowerCase()))
  );

  const walkIns = db.appointments.filter((a) => a.date === t && isWalkIn(a) && (!mine || a.doctorId === mine) && a.status === 'Checked-in' && !db.encounters.some((e) => e.appointmentId === a.id))
    // emergency visits first, then by token
    .sort((a, b) => Number(b.visitType === 'Emergency') - Number(a.visitType === 'Emergency') || String(a.tokenNo).localeCompare(String(b.tokenNo), undefined, { numeric: true }));
  // waiting walk-ins sit in the same list as the consultations (All / In progress), so a newly sent visit is always visible
  const showWaiting = view === 'done' ? [] : walkIns.filter((a) => (!date || a.date === date) && (!q.trim() || `${fullName(patientOf(db, a.patientId))} ${patientOf(db, a.patientId)?.uhid} ${a.reason || ''}`.toLowerCase().includes(q.trim().toLowerCase())));
  const startWalkIn =(id: string) => { setWErr(''); try { const enc = startConsultation(id); setQcMsg(null); setQcEnc(String(enc.id)); } catch (e) { setWErr(e instanceof Error ? e.message : 'Could not start the checkup'); } };
  const inProgress = all.filter(isActive).length;
  const completedToday = all.filter((e) => !isActive(e) && String(e.completedAt).slice(0, 10) === t).length;
  const rxDrafts = all.filter((e) => e.rxStatus === 'Draft').length;
  const withPharmacy = all.filter((e) => ['Pending', 'Partially dispensed'].includes(e.pharmacyStatus)).length;

  return (
    <div className="evs" data-testid="consult-list">
      <h1 className="evs-h1">Consultations</h1>

      {/* Top info strip */}
      <div className="evs-info">
        <span style={{ marginRight: 'auto', fontWeight: 700, fontSize: 13 }}>Patient Visits · Consultations</span>
        <Stat label="In progress" value={inProgress} color="#d98a3a" />
        <Stat label="Completed today" value={completedToday} color="#1d7a43" />
        <Stat label="Rx drafts" value={rxDrafts} color="#1e9bea" />
        <Stat label="Waiting for doctor" value={rows.filter((r) => r.waiting).length} color="#c62828" />
        <Stat label="With pharmacy" value={withPharmacy} color="#9b59b6" />
      </div>
      <EmergencyAlert />

      {/* Tabs */}
      <div className="evs-tabs" style={{ gridTemplateColumns: 'repeat(3, minmax(0,1fr))' }} role="tablist">
        {([
          ['all', `All (${all.length + walkIns.length})`],
          ['progress', `In progress (${inProgress + walkIns.length})`],
          ['done', `Completed (${all.filter((e) => !isActive(e)).length})`],
        ] as const).map(([k, l]) => (
          <button key={k} role="tab" type="button" aria-selected={view === k}
            onClick={() => setView(k)} className={`evs-tab ${view === k ? 'on' : ''}`}
            data-testid={`consult-view-${k}`}>{l}
          </button>
        ))}
      </div>

      {/* Filter bar */}
      <div className="evs-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, border: '1px solid #b9c4d1', background: '#fff', padding: '0 8px', height: 28 }}>
          <Search size={13} style={{ color: '#8a95a1', flexShrink: 0 }} />
          <input value={q} onChange={(e) => setQ(e.target.value)}
            placeholder="Search patient, UHID, ENC, Rx or diagnosis"
            style={{ border: 0, outline: 0, fontSize: 12, width: 300, background: 'transparent', color: '#2b3036' }}
            data-testid="consult-search" />
        </div>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)}
          style={{ border: '1px solid #b9c4d1', background: '#fff', padding: '3px 8px', fontSize: 12, height: 28, borderRadius: 0 }}
          aria-label="Started on" />
        {date && <button type="button" onClick={() => setDate('')} style={{ fontSize: 11, color: '#1b5fa8', textDecoration: 'underline' }}>All dates</button>}
        <span style={{ marginLeft: 'auto', fontSize: 11, color: '#6b7480' }}>{list.length} consultation{list.length === 1 ? '' : 's'}</span>
      </div>

      {okMsg && <div className="fixed top-20 right-6 z-[1000] max-w-md px-4 py-3 rounded-lg text-sm border shadow-xl bg-emerald-50 border-emerald-300 text-emerald-800" role="status" data-testid="qc-toast">✓ {okMsg} <button onClick={() => setOkMsg('')} className="ml-2 underline text-xs">Dismiss</button></div>}
      {apprRx && (() => { const r = db.prescriptions.find((x) => x.id === apprRx); return r && <ApproveRxDialog rx={r} patient={patientOf(db, r.patientId) || undefined} onClose={() => setApprRx('')} onEdit={() => { setApprRx(''); setQcMsg(null); setQcEnc(r.encounterId); }} onApproved={(m) => { setApprRx(''); setOkMsg(m); setTimeout(() => setOkMsg(''), 6000); }} />; })()}
      {qcEnc && (() => { const e = encounterOf(db, qcEnc); const pt = e ? patientOf(db, e.patientId) : null; if (!e || !pt) return null; return <Dialog title="Quick Checkup" onClose={() => { setQcEnc(''); setQcMsg(null); }} testid="quick-dialog" width={880} center>{qcMsg && <p className={`evs-note ${qcMsg.bad ? 'bad' : 'ok'}`} role={qcMsg.bad ? 'alert' : 'status'}>{qcMsg.t}</p>}<QuickCheckup embedded enc={e} patient={pt} readOnly={!isActive(e)} notify={(m, bad) => setQcMsg({ bad: !!bad, t: m })} doctorName={String(user?.name || 'Doctor')} onDone={(m) => { setQcEnc(''); setQcMsg(null); setOkMsg(m || 'Checkup saved and sent to reception.'); setTimeout(() => setOkMsg(''), 6000); }} /></Dialog>; })()}

      {/* Table */}
      <div className="evs-panel" style={{ padding: '10px 14px 18px' }}>
        <table className="evs-table" data-testid="consult-table">
          <thead>
            <tr>
              {['Encounter', 'Started', 'Patient', 'Diagnosis', 'Consultation', 'Prescription', 'Pharmacy', ''].map((h, i) => <th key={i}>{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {wErr && <tr><td colSpan={8}><p className="evs-note bad" role="alert" style={{ margin: 0 }}>{wErr}</p></td></tr>}
            {showWaiting.map((a) => { const p = patientOf(db, a.patientId); return (
              <tr key={`w-${a.id}`} data-walkin={a.id} style={a.visitType === 'Emergency' ? { background: '#fff5f5', boxShadow: 'inset 4px 0 0 #d32f2f' } : undefined}>
                <td style={{ whiteSpace: 'nowrap' }}><b>{a.plannedEncNo || '…'}</b><div className="evs-sub">{tokenLabel(a.tokenNo)} · {a.visitType === 'Emergency' ? <b style={{ color: '#fff', background: '#d32f2f', padding: '0 5px', fontSize: 10 }}>EMERGENCY</b> : 'Walk-in'}</div></td>
                <td style={{ whiteSpace: 'nowrap', fontSize: 11 }}>{a.date} {a.time}</td>
                <td style={{ minWidth: 170 }}>
                  <Link href={`/front-office/profile/${a.patientId}`} style={{ color: '#1b5fa8', textDecoration: 'underline' }}>{fullName(p)}</Link>
                  <div className="evs-sub">{p?.uhid} · {p ? `${ageOf(p.dob)} / ${p.gender}` : ''}</div>
                </td>
                <td><span className="evs-sub">{a.reason || 'Not recorded'}</span></td>
                <td><b style={{ color: '#d98a3a', fontSize: 11 }}>Waiting</b></td>
                <td><span className="evs-sub">None</span></td>
                <td><b style={{ fontSize: 11 }}>Not sent</b></td>
                <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                  <button type="button" className="inv-top" style={{ fontSize: 11, padding: '3px 14px' }} onClick={() => startWalkIn(a.id)} data-testid={`walkin-start-${a.id}`}>Quick Checkup</button>
                </td>
              </tr>); })}
            {list.map(({ e, p, a, rx, waiting }) => (
              <tr key={e.id} data-enc={e.id}>
                <td style={{ whiteSpace: 'nowrap' }}>
                  <b>{e.encounterNo}</b>
                  {a && <div className="evs-sub">{tokenLabel(a.tokenNo)} · {a.visitType}</div>}
                </td>
                <td style={{ whiteSpace: 'nowrap', fontSize: 11 }}>{dateTimeOf(e.startedAt)}</td>
                <td style={{ minWidth: 170 }}>
                  <Link href={`/front-office/profile/${e.patientId}`} style={{ color: '#1b5fa8', textDecoration: 'underline' }}>{fullName(p)}</Link>
                  <div className="evs-sub">{p?.uhid} · {p ? `${ageOf(p.dob)} / ${p.gender}` : ''}</div>
                </td>
                <td style={{ minWidth: 160 }}>
                  {(e.diagnoses || []).length
                    ? (e.diagnoses || []).map((d: any) => d.name).join(', ')
                    : <span className="evs-sub">Not recorded</span>}
                </td>
                <td>
                  <b style={{ color: statusColor(e.status), fontSize: 11 }}>{statusLabel(e.status)}</b>
                </td>
                <td>
                  {waiting ? <b style={{ color: '#c62828', fontSize: 11 }}>{nurse ? 'Waiting for doctor' : 'Needs your approval'}</b> : rx
                    ? <><b style={{ color: statusColor(rx.status), fontSize: 11 }}>{rx.status}</b><div className="evs-sub">{rx.rxNo || 'draft'}</div></>
                    : <span className="evs-sub">None</span>}
                </td>
                <td>
                  <b style={{ color: statusColor(e.pharmacyStatus), fontSize: 11 }}>
                    {e.pharmacyStatus === 'None' ? 'Not sent' : e.pharmacyStatus}
                  </b>
                </td>
                <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                  {waiting && !nurse && isActive(e) && <button type="button" className="inv-top" style={{ fontSize: 11, padding: '3px 14px', marginRight: 6, background: '#1d7a43', borderColor: '#155f32' }} onClick={() => setApprRx(waiting.id)} data-testid={`approve-${e.encounterNo}`}>Approve Rx</button>}
                  <button
                    type="button"
                    onClick={() => { setQcMsg(null); setQcEnc(e.id); }}
                    className="inv-top"
                    style={{
                      display: 'inline-flex', alignItems: 'center', fontSize: 11,
                      padding: '3px 14px', textDecoration: 'none',
                      ...(isActive(e) ? {} : { background: '#1d7a43', borderColor: '#155f32' }),
                    }}
                    data-testid={`open-${e.encounterNo}`}
                  >
                    {isActive(e) ? 'Quick Checkup' : 'View'}
                  </button>
                </td>
              </tr>
            ))}
            {!list.length && (
              <tr>
                <td colSpan={8} className="evs-none">
                  {all.length
                    ? 'No consultation matches the filter.'
                    : "No consultation yet. Start one from Today's Appointments when reception has checked a patient in."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
