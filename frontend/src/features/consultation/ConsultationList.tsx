"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import { Search } from 'lucide-react';
import { useAuthStore } from '@/lib/store';
import { useDb } from '@/data/db';
import { useRouter } from 'next/navigation';
import { ageOf, dateTimeOf, fullName, isWalkIn, patientOf, tokenLabel } from '@/data/receptionActions';
import { isActive, startConsultation } from '@/data/consultation';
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
  const router = useRouter(); const [wErr, setWErr] = useState('');
  const [view, setView] = useState<'all' | 'progress' | 'done'>('all');
  const [date, setDate] = useState('');

  if (!mounted) return <div className="evs"><p className="evs-hint">Loading...</p></div>;

  const t = todayStr();
  const mine = myDoctorId(db, user);
  const all = db.encounters
    .filter((e) => !mine || e.doctorId === mine)
    .sort((a, b) => String(b.startedAt).localeCompare(String(a.startedAt)));
  const rows = all.map((e) => ({
    e, p: patientOf(db, e.patientId),
    a: db.appointments.find((x) => x.id === e.appointmentId),
    rx: db.prescriptions.filter((r) => r.encounterId === e.id && r.status !== 'Cancelled')[0]
      || db.prescriptions.filter((r) => r.encounterId === e.id)[0],
  }));
  const list = rows.filter(({ e, p, rx }) =>
    (view === 'all' || (view === 'progress' ? isActive(e) : !isActive(e)))
    && (!date || String(e.startedAt).slice(0, 10) === date)
    && (!q.trim() || `${fullName(p)} ${p?.uhid} ${e.encounterNo} ${rx?.rxNo || ''} ${(e.diagnoses || []).map((d: any) => d.name).join(' ')}`.toLowerCase().includes(q.trim().toLowerCase()))
  );

  const walkIns = db.appointments.filter((a) => a.date === t && isWalkIn(a) && (!mine || a.doctorId === mine) && a.status === 'Checked-in' && !db.encounters.some((e) => e.appointmentId === a.id))
    .sort((a, b) => String(a.tokenNo).localeCompare(String(b.tokenNo), undefined, { numeric: true }));
  const startWalkIn = (id: string) => { setWErr(''); try { const enc = startConsultation(id); router.push(`/doctor/consultation/workspace/${enc.id}?step=exam`); } catch (e) { setWErr(e instanceof Error ? e.message : 'Could not start the checkup'); } };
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
        <Stat label="With pharmacy" value={withPharmacy} color="#9b59b6" />
      </div>

      {/* Tabs */}
      <div className="evs-tabs" style={{ gridTemplateColumns: 'repeat(3, minmax(0,1fr))' }} role="tablist">
        {([
          ['all', `All (${all.length})`],
          ['progress', `In progress (${inProgress})`],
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

      {/* Walk-in patients who are waiting and have no consultation yet */}
      {walkIns.length > 0 && (
        <div className="evs-panel" style={{ padding: '10px 14px 12px', marginBottom: 8 }} data-testid="walkin-waiting">
          <p style={{ fontWeight: 700, fontSize: 13, marginBottom: 6 }}>Walk-in patients waiting ({walkIns.length})</p>
          {wErr && <p className="evs-note bad" role="alert">{wErr}</p>}
          <table className="evs-table"><thead><tr>{['Token', 'Time', 'Patient', 'Reason', 'Status', ''].map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
            <tbody>{walkIns.map((a) => { const p = patientOf(db, a.patientId); return (
              <tr key={a.id}>
                <td><b>{tokenLabel(a.tokenNo)}</b></td><td>{a.time}</td>
                <td>{fullName(p)}<div className="evs-sub">{p?.uhid}</div></td><td>{a.reason || '-'}</td><td>{a.status}</td>
                <td style={{ textAlign: 'right' }}><button type="button" className="inv-top" style={{ fontSize: 11, padding: '3px 14px' }} onClick={() => startWalkIn(a.id)} data-testid={`walkin-start-${a.id}`}>Quick Checkup</button></td>
              </tr>); })}</tbody></table>
        </div>
      )}

      {/* Table */}
      <div className="evs-panel" style={{ padding: '10px 14px 18px' }}>
        <table className="evs-table" data-testid="consult-table">
          <thead>
            <tr>
              {['Encounter', 'Started', 'Patient', 'Diagnosis', 'Consultation', 'Prescription', 'Pharmacy', ''].map((h, i) => <th key={i}>{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {list.map(({ e, p, a, rx }) => (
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
                  {rx
                    ? <><b style={{ color: statusColor(rx.status), fontSize: 11 }}>{rx.status}</b><div className="evs-sub">{rx.rxNo || 'draft'}</div></>
                    : <span className="evs-sub">None</span>}
                </td>
                <td>
                  <b style={{ color: statusColor(e.pharmacyStatus), fontSize: 11 }}>
                    {e.pharmacyStatus === 'None' ? 'Not sent' : e.pharmacyStatus}
                  </b>
                </td>
                <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                  <Link
                    href={`/doctor/consultation/workspace/${e.id}?step=${isActive(e) ? NEXT[e.status] || 'exam' : 'complete'}`}
                    className="inv-top"
                    style={{
                      display: 'inline-flex', alignItems: 'center', fontSize: 11,
                      padding: '3px 14px', textDecoration: 'none',
                      ...(isActive(e) ? {} : { background: '#1d7a43', borderColor: '#155f32' }),
                    }}
                    data-testid={`open-${e.encounterNo}`}
                  >
                    {isActive(e) ? 'Quick Checkup' : 'View'}
                  </Link>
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
