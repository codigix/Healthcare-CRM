"use client";
/**
 * My IPD Patients: the admitted patients Reception assigned to the signed-in doctor. A login not linked to a doctor in Staff Master
 * is a common login and sees every doctor's admitted patients. Each row: Round (daily visit), Prescription (to pharmacy) and View.
 */
import React, { useState } from 'react';
import Link from 'next/link';
import { Eye, Pill, Search, Stethoscope } from 'lucide-react';
import { useDb, type Row } from '@/data/db';
import { dateTimeOf, fullName, patientOf, staffName } from '@/data/receptionActions';
import { admissionNoOf } from '@/data/ipd';
import { actingDoctorFor, ipdPrescriptionsOf, latestRound, myIpdAdmissions } from '@/data/ipdRounds';
import { useAuthStore } from '@/lib/store';
import { useMounted } from '@/features/admin/ui';
import { myDoctorId } from '@/features/doctor/DoctorAppointments';
import { IpdRxModal, RoundModal } from '@/features/doctor/IpdQuickForms';

const TONE: Record<string, string> = { Stable: '#1b7fc7', Improving: '#2e9d57', Critical: '#d32f2f', Deteriorating: '#f39a38' };
const btn: React.CSSProperties = { height: 26, fontSize: 11.5, padding: '0 8px' };

export default function MyIpdPatientsPage() {
  const db = useDb(); const mounted = useMounted();
  const user = useAuthStore((s) => s.user);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<{ kind: 'round' | 'rx'; a: Row } | null>(null);
  const [ok, setOk] = useState('');
  if (!mounted) return <div className="evs"><p className="evs-hint">Loading...</p></div>;
  const me = myDoctorId(db, user);
  const all = !me; // common login: every doctor's admitted patients
  const enteredBy = String(user?.name || '');
  const needle = q.trim().toLowerCase();
  const admitted = myIpdAdmissions(db, me);
  const list = admitted
    .filter((a) => { const p = patientOf(db, a.patientId); return !needle || `${fullName(p)} ${admissionNoOf(a)} ${p?.uhid || ''} ${a.wardName || ''} ${a.bedNumber || ''} ${staffName(db, a.doctorId)}`.toLowerCase().includes(needle); })
    .sort((a, b) => String(b.admittedAt).localeCompare(String(a.admittedAt)));
  const heads = ['SN', 'Patient Name', 'IPD Number', ...(all ? ['Doctor'] : []), 'Ward', 'Bed', 'Admission Date', 'Latest Condition', 'Last Prescription', 'Action'];
  const done = (m: string) => { setOk(m); setTimeout(() => setOk(''), 6000); };
  return (
    <div className="evs" data-testid="my-ipd-patients">
      <h1 className="evs-h1">{all ? 'IPD Patients' : 'My IPD Patients'}</h1>
      <div className="evs-info"><span style={{ marginRight: 'auto', fontWeight: 700, fontSize: 13 }}>{all ? 'Doctor · Admitted patients of all doctors' : 'Doctor · Admitted patients under my care'}</span><span style={{ borderLeft: '4px solid #d98a3a', paddingLeft: 8 }}>Admitted: <b>{admitted.length}</b></span></div>
      <div className="evs-bar">
        <span className="relative"><Search size={13} style={{ position: 'absolute', left: 7, top: 8, color: '#7a8592' }} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder={all ? 'Patient, IPD no., doctor, ward, bed' : 'Patient, IPD no., ward, bed'} style={{ paddingLeft: 24, width: 260 }} data-testid="myipd-q" /></span>
      </div>
      {ok && <p className="evs-note ok" role="status" style={{ margin: '8px 10px' }} data-testid="myipd-ok">✓ {ok}</p>}
      <div style={{ overflowX: 'auto', padding: '8px 10px 12px' }}>
        <table className="evs-table" data-testid="myipd-table">
          <thead><tr>{heads.map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>
            {list.map((a, i) => {
              const p = patientOf(db, a.patientId); const r = latestRound(db, a.id);
              const rx = ipdPrescriptionsOf(db, a.id)[0]; const o = rx && db.pharmacyOrders.find((x) => x.prescriptionId === rx.id);
              const no = admissionNoOf(a);
              return (
                <tr key={a.id}>
                  <td>{i + 1}</td>
                  <td><b>{fullName(p) || '-'}</b><div className="evs-sub">{p?.uhid} · {p?.gender}</div></td>
                  <td><b>{no}</b></td>
                  {all && <td>{staffName(db, a.doctorId) || '-'}</td>}
                  <td>{a.wardName || '-'}</td><td><b>{a.bedNumber}</b></td>
                  <td style={{ whiteSpace: 'nowrap' }}>{dateTimeOf(a.admittedAt)}</td>
                  <td>{r ? <><b style={{ color: TONE[String(r.condition)] }}>{r.condition}</b><div className="evs-sub">{dateTimeOf(r.at)}</div></> : <span className="evs-sub">Not visited yet</span>}</td>
                  <td>{rx ? <><b>{rx.rxNo}</b><div className="evs-sub">Pharmacy: {o?.status || '-'}</div></> : <span className="evs-sub">None</span>}</td>
                  <td>
                    <div className="flex gap-1" style={{ flexWrap: 'nowrap' }}>
                      <button type="button" className="ecl-ibtn evs-save" style={btn} onClick={() => setOpen({ kind: 'round', a })} data-testid={`myipd-round-${no}`}><Stethoscope size={13} /><span>Round</span></button>
                      <button type="button" className="ecl-ibtn evs-save" style={{ ...btn, background: '#2e9d57', borderColor: '#2e9d57' }} onClick={() => setOpen({ kind: 'rx', a })} data-testid={`myipd-rx-${no}`}><Pill size={13} /><span>Prescription</span></button>
                      <Link href={`/front-office/profile/${a.patientId}?tab=rounds&from=${encodeURIComponent('/doctor/ipd-patients')}`} className="ecl-ibtn" style={btn} title="View patient" data-testid={`myipd-view-${no}`}><Eye size={13} /><span>View</span></Link>
                      <Link href={`/front-office/profile/${a.patientId}?tab=otIcu&from=${encodeURIComponent('/doctor/ipd-patients')}`} className="ecl-ibtn" style={{ ...btn, background: '#7c3aed', borderColor: '#7c3aed', color: '#fff' }} title="Request OT / ICU transfer" data-testid={`myipd-oticu-${no}`}><span>OT / ICU</span></Link>
                    </div>
                  </td>
                </tr>); })}
            {!list.length && <tr><td colSpan={heads.length} className="evs-none">{all ? 'No patient is admitted right now.' : 'No admitted patient is assigned to you right now.'}</td></tr>}
          </tbody>
        </table>
      </div>
      {open && (() => {
        const doc = actingDoctorFor(db, open.a, me);
        const P = { db, admission: open.a, doc, enteredBy, onClose: () => setOpen(null), onDone: done };
        return open.kind === 'round' ? <RoundModal key={`r${open.a.id}`} {...P} /> : <IpdRxModal key={`x${open.a.id}`} {...P} />;
      })()}
    </div>
  );
}
