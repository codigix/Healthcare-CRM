"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Minus, Plus, UserRound } from 'lucide-react';
import { useAuthStore } from '@/lib/store';
import { useDataLoading } from '@/data/serverStore';
import { useDb, type Row } from '@/data/db';
import { ageOf, dateTimeOf, fullName, patientOf, staffName } from '@/data/receptionActions';
import { acknowledgeVisit, saveNurseVitals } from '@/data/consultation';
import { Allergies, Diagnosis, Meds, Vitals } from '@/features/consultation/PatientVisitScreen';
import MedicalRecords, { Immunizations, REC_MENU, type RecSection } from '@/features/consultation/MedicalRecords';

type Tab = 'records' | 'history' | 'vitals' | 'meds' | 'rx';
const TABS: [Tab, string][] = [['records', 'MEDICAL RECORDS'], ['history', 'HISTORY'], ['vitals', 'VITALS'], ['meds', 'MEDICATION DETAILS'], ['rx', 'PRESCRIPTION MEDICINE']];

/** The nurse's "Patient Visits": vital signs, allergies and immunizations, history and medicines for one visit. Saved against the visit, before the doctor starts. */
export default function NurseVisitScreen({ id }: { id: string }) {
  const db = useDb(); const router = useRouter(); const user = useAuthStore((s) => s.user);
  const loading = useDataLoading();
  const appt = db.appointments.find((a) => a.id === id) ?? (loading ? ({ id: '' } as Row) : undefined); // the screen is drawn before the visit is here
  const [tab, setTab] = useState<Tab>('vitals'); const [sub, setSub] = useState<'vital' | 'allergy'>('vital'); const [rsec, setRsec] = useState<RecSection>('allergies');
  const [open, setOpen] = useState({ allergies: true, immunizations: false });
  const [msg, setMsg] = useState<{ t: string; bad: boolean } | null>(null); const [release, setRelease] = useState(false);
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(null), 6000); return () => clearTimeout(t); }, [msg]);
  const nurse = user?.name || 'Nurse';
  useEffect(() => { if (appt && !appt.nurseAckAt) { try { acknowledgeVisit(appt.id, nurse); } catch { /* shown on the dashboard */ } } }, [appt?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!appt) return <div className="evs-empty" data-testid="visit-missing">This visit was not found. <Link href="/nurse/visit-dashboard" className="underline">Back to the Visit Dashboard</Link></div>;
  const patient = patientOf(db, appt.patientId) ?? ({ id: '' } as Row);
  const notify = (t: string, bad = false) => setMsg({ t, bad });
  const readOnly = ['Completed', 'Cancelled', 'No-show'].includes(appt.status);
  const pseudo: Row = ({ id: '', patientId: appt.patientId, appointmentId: appt.id } as unknown) as Row;
  const p = { enc: pseudo, patient, readOnly, notify, doctorName: nurse };
  const rxs = db.prescriptions.filter((r) => r.patientId === patient.id && r.status !== 'Draft' && r.status !== 'Cancelled').sort((a, b) => String(b.issuedAt || b.createdAt).localeCompare(String(a.issuedAt || a.createdAt)));
  const Sec = ({ k, label, children }: { k: 'allergies' | 'immunizations'; label: string; children: React.ReactNode }) => (<div className="evs-acc"><button type="button" onClick={() => setOpen((o) => ({ ...o, [k]: !o[k] }))} data-testid={`acc-${k}`}>{open[k] ? <Minus size={12} /> : <Plus size={12} />} {label}</button>{open[k] && <div className="evs-acc-body">{children}</div>}</div>);

  return (
    <div className="evs" data-testid="visit-screen">
      <h1 className="evs-h1">Patient Visits</h1>
      <div className="evs-info" data-testid="visit-info"><span>Reg No.: <b>{patient?.uhid}</b></span><span>Name: <b>{fullName(patient)}</b></span><span>Age/Gender: <b>{ageOf(patient?.dob)}/{String(patient?.gender || '')[0]}</b></span><span title={`Doctor ${staffName(db, appt.doctorId)}`}><UserRound size={17} /></span></div>
      <div className="evs-tabs evs-tabs5" role="tablist">{TABS.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={tab === k} className={`evs-tab ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)} data-testid={`ntab-${k}`}>{l}</button>)}</div>
      {tab === 'vitals' && <div className="evs-subtabs"><button type="button" className={sub === 'allergy' ? 'on' : ''} onClick={() => setSub('allergy')} data-testid="sub-allergy">ALLERGIES/IMMUNIZATION</button><button type="button" className={sub === 'vital' ? 'on' : ''} onClick={() => setSub('vital')} data-testid="sub-vital">VITAL SIGN</button></div>}
      <div className="evs-bar"><span style={{ fontSize: 15 }}>{tab === 'vitals' ? (sub === 'vital' ? 'Vital Signs' : 'Allergies/Immunization') : TABS.find((t) => t[0] === tab)![1].replace(/^\w/, (c) => c)}</span>
        <span className="flex items-center gap-3"><label className="flex items-center gap-1.5 text-xs"><input type="checkbox" checked={release} onChange={(e) => setRelease(e.target.checked)} data-testid="release" />Release</label>
          <button type="button" className="ecl-ibtn" style={{ width: 34, height: 28 }} title="Done" onClick={() => (release ? router.push('/nurse/visit-dashboard') : notify('Everything you enter is saved as you go. Tick Release to return to the dashboard.'))} data-testid="visit-save">✓</button></span></div>
      {readOnly && <p className="evs-note">This visit is {appt.status.toLowerCase()}. It is shown read-only.</p>}
      {msg && <p className={`evs-note ${msg.bad ? 'bad' : 'ok'}`} role={msg.bad ? 'alert' : 'status'} data-testid={msg.bad ? 'visit-error' : 'visit-flash'}>{msg.t}</p>}
      <div className="evs-panel" style={{ padding: '10px 16px 18px' }} data-testid={`npanel-${tab}`}>
        {tab === 'vitals' && sub === 'vital' && <Vitals {...p} save={(v, by) => { saveNurseVitals(appt.id, v, by); }} />}
        {tab === 'vitals' && sub === 'allergy' && <><Sec k="allergies" label="Allergies"><Allergies {...p} /></Sec><Sec k="immunizations" label="Immunizations"><Immunizations patient={patient} readOnly={readOnly} notify={notify} /></Sec></>}
        {tab === 'records' && <div className="evs-body" style={{ padding: 0 }}><nav className="evs-menu" data-testid="records-menu">{REC_MENU.map(([k, l]) => <button key={k} type="button" className={rsec === k ? 'on' : ''} onClick={() => setRsec(k)} data-testid={`rec-${k}`}>{l}</button>)}</nav><section className="evs-panel"><MedicalRecords section={rsec} patient={patient} readOnly={readOnly} notify={notify} allergies={<Allergies {...p} />} meds={<Meds {...p} />} diagnosis={<Diagnosis {...p} enc={db.encounters.find((e) => e.appointmentId === appt.id) || pseudo} />} /></section></div>}
        {tab === 'history' && <MedicalRecords section="visits" patient={patient} readOnly notify={notify} allergies={null} meds={null} />}
        {tab === 'meds' && <Meds {...p} />}
        {tab === 'rx' && (<><h3>Prescription Medicine</h3><div style={{ overflowX: 'auto' }}><table className="evs-table" data-testid="nrx-table"><thead><tr>{['SN', 'Rx No.', 'Date', 'Medicine', 'Dosage', 'Frequency', 'Days', 'Qty', 'Doctor'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{rxs.flatMap((r) => (r.items || []).map((m: any, i: number) => ({ r, m, i }))).map(({ r, m, i }, n) => <tr key={`${r.id}-${i}`}><td>{n + 1}</td><td>{r.rxNo}</td><td>{dateTimeOf(r.issuedAt || r.createdAt)}</td><td>{m.medicine}{m.strength ? ` ${m.strength}` : ''}</td><td>{m.dosage}</td><td>{m.frequency}</td><td>{m.duration}</td><td>{m.quantity}</td><td>{staffName(db, r.doctorId)}</td></tr>)}
            {!rxs.length && <tr><td colSpan={9} className="evs-none">No prescription for this patient yet.</td></tr>}</tbody></table></div></>)}
      </div>
    </div>
  );
}
