"use client";

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Eraser, Eye, Search } from 'lucide-react';
import { useAuthStore } from '@/lib/store';
import { useDb, type Row } from '@/data/db';
import { ageOf, deptName, fullName, patientOf, staffName } from '@/data/receptionActions';
import { isActive, latestVitals, prescriptionOfEncounter } from '@/data/consultation';
import { useMounted } from '@/features/admin/ui';
import { myDoctorId } from '@/features/doctor/DoctorAppointments';
import { Dialog } from '@/features/ipd/parts';

const dmy = (d?: string) => (d ? String(d).slice(0, 10).split('-').reverse().join('/') : '');
const STATUS: Record<string, string> = { CONSULTATION_COMPLETED: 'Visit Complete', IN_CONSULTATION: 'In consultation' };

/** eClinic "Visit History": every visit the doctor has seen, newest first. */
export default function VisitHistoryPage() {
  const db = useDb(); const mounted = useMounted(); const user = useAuthStore((s) => s.user); const mine = myDoctorId(db, user);
  const [q, setQ] = useState(''); const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [view, setView] = useState('');
  // only completed visits; visits still in consultation stay in Patient Visits
  const rows = useMemo(() => db.encounters.filter((e) => e.status === 'CONSULTATION_COMPLETED' && (!mine || e.doctorId === mine)).sort((a, b) => String(b.startedAt).localeCompare(String(a.startedAt))), [db.encounters, mine]);
  if (!mounted) return <div className="py-16 text-center text-sm text-gray-400">Loading...</div>;
  const n = q.trim().toLowerCase();
  const shown = rows.filter((e) => { const p = patientOf(db, e.patientId); const d = String(e.startedAt).slice(0, 10); return (!n || `${p ? fullName(p) : ''} ${p?.uhid || ''} ${e.encounterNo}`.toLowerCase().includes(n)) && (!from || d >= from) && (!to || d <= to); });
  return (
    <div className="evd" data-testid="visit-history-page">
      <h1 className="evs-h1">Visit History</h1>
      <div className="evd-filter"><div className="evd-row">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Reg. No. or patient name" data-testid="vhp-q" style={{ width: 230 }} />
        <label>From</label><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} style={{ width: 150 }} /><label>To</label><input type="date" value={to} onChange={(e) => setTo(e.target.value)} style={{ width: 150 }} />
        <span className="flex gap-1.5 ml-auto"><button type="button" className="ecl-ibtn" style={{ width: 38, height: 28 }} title="Search"><Search size={15} /></button><button type="button" className="ecl-ibtn" style={{ width: 38, height: 28 }} title="Clear" onClick={() => { setQ(''); setFrom(''); setTo(''); }}><Eraser size={15} /></button></span></div></div>
      <div style={{ overflowX: 'auto' }}><table className="evs-table evd-table" data-testid="vhp-table"><thead><tr>{['SN', 'Visit No.', 'Visit Date', 'Reg. No.', 'Patient Name', 'Doctor Name', 'Diagnosis', 'Status', ''].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{shown.map((e, i) => { const p = patientOf(db, e.patientId); const a = db.appointments.find((x) => x.id === e.appointmentId); return <tr key={e.id}><td>{i + 1}</td><td>{a?.visitNo || e.encounterNo}</td><td>{dmy(e.startedAt)}</td><td>{p?.uhid}</td><td>{p ? fullName(p) : ''}</td><td>{staffName(db, e.doctorId)}</td><td>{(e.diagnoses || []).map((d: any) => d.name).join('; ')}</td><td>{STATUS[e.status] || 'Doctor Seen'}</td>
          <td style={{ whiteSpace: 'nowrap' }}><button type="button" className="ecl-ibtn evs-save" style={{ height: 26, padding: '0 10px', fontSize: 12 }} onClick={() => setView(e.id)} data-testid={`vhp-view-${i + 1}`}><Eye size={13} /><span>View</span></button></td></tr>; })}
          {!shown.length && <tr><td colSpan={9} className="evs-none">No completed visit found.</td></tr>}</tbody></table></div>
      {view && db.encounters.some((x) => x.id === view) && <VisitView enc={db.encounters.find((x) => x.id === view)!} onClose={() => setView('')} />}
    </div>
  );
}

const S = ({ t, children }: { t: string; children: React.ReactNode }) => (
  <div style={{ marginBottom: 12 }}><h4 style={{ fontSize: 13, fontWeight: 700, color: '#0d3b6e', borderBottom: '2px solid #bad7f2', padding: '4px 0', margin: '0 0 8px' }}>{t}</h4>{children}</div>
);
const KV = ({ items }: { items: [string, React.ReactNode][] }) => (
  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '6px 18px', fontSize: 12.5 }}>
    {items.map(([k, v]) => <div key={k}><span style={{ color: '#6b7480' }}>{k}: </span><b style={{ fontWeight: 600 }}>{v === '' || v === undefined || v === null ? '-' : v}</b></div>)}
  </div>
);
const Txt = ({ v }: { v?: string }) => (v ? <p style={{ fontSize: 12.5, whiteSpace: 'pre-wrap', margin: '0 0 4px' }}>{v}</p> : null);

/** Read-only view of one visit: patient, vitals, complaint & examination, diagnosis, prescription, investigations, advice. */
function VisitView({ enc: e, onClose }: { enc: Row; onClose: () => void }) {
  const db = useDb();
  const p = patientOf(db, e.patientId); const a = db.appointments.find((x) => x.id === e.appointmentId);
  const v = latestVitals(db, e.patientId, e.appointmentId); const vitals = v && v.appointmentId === e.appointmentId ? v : undefined;
  const rx = prescriptionOfEncounter(db, e.id);
  const order = rx ? db.pharmacyOrders.find((o) => o.prescriptionId === rx.id) : undefined;
  const tests = db.diagnosticOrders.filter((o) => (o.encounterId && o.encounterId === e.id) || (!o.encounterId && e.appointmentId && o.appointmentId === e.appointmentId));
  const exam: [string, string][] = [['General examination', e.generalExam], ['Systemic examination', e.systemicExam], ['Physical findings', e.physicalFindings], ['Observations', e.observations], ['Clinical notes', e.clinicalNotes]].filter(([, x]) => x) as [string, string][];
  return (
    <Dialog title={`Visit ${a?.visitNo || e.encounterNo} · ${p ? fullName(p) : ''}`} onClose={onClose} testid="vhp-dlg" width={1000}>
      <div className="evs-info" style={{ justifyContent: 'flex-start', margin: '-12px -16px 12px', gap: 20, flexWrap: 'wrap' }}>
        <span>{dmy(e.startedAt)}</span><span>Doctor: <b>{staffName(db, e.doctorId)}</b></span><span>Status: <b>{STATUS[e.status] || 'Doctor Seen'}</b></span>
      </div>
      <S t="Patient Details">
        <KV items={[['Name', p ? fullName(p) : ''], ['Reg. No. (UHID)', p?.uhid], ['Age / Gender', `${p?.dob ? ageOf(p.dob) : p?.age || '-'} / ${p?.gender || '-'}`], ['Mobile', p?.mobile || p?.phone], ['Blood group', p?.bloodGroup], ['Address', [p?.address, p?.city].filter(Boolean).join(', ')]]} />
      </S>
      <S t="Visit">
        <KV items={[['Visit No.', a?.visitNo || e.encounterNo], ['Encounter', e.encounterNo], ['Visit date', dmy(e.startedAt)], ['Department', deptName(db, e.departmentId)], ['Completed', e.completedAt ? dmy(e.completedAt) : ''], ['Follow-up', e.followUpDate ? dmy(e.followUpDate) : '']]} />
      </S>
      <S t="Vital Signs">
        {vitals ? <KV items={[['BP', vitals.bp], ['Pulse', vitals.pulse], ['Temperature (°F)', vitals.temperature], ['SpO2 (%)', vitals.spo2], ['Resp. rate', vitals.respiratoryRate], ['Weight (kg)', vitals.weight], ['Height (cm)', vitals.height], ['Triage', vitals.triage ? `${vitals.triage}${vitals.score !== '' ? ` (score ${vitals.score})` : ''}` : '']]} /> : <p className="evs-sub">No vitals recorded for this visit.</p>}
      </S>
      <S t="Complaint & Examination">
        <KV items={[['Chief complaint', e.chiefComplaint]]} />
        {exam.map(([k, x]) => <div key={k} style={{ marginTop: 6 }}><span style={{ color: '#6b7480', fontSize: 12 }}>{k}</span><Txt v={x} /></div>)}
        {(e.nurseAssessments || []).map((n: any, k: number) => <div key={k} style={{ marginTop: 6 }}><span style={{ color: '#6b7480', fontSize: 12 }}>Nurse: {n.form}</span><Txt v={n.text} /></div>)}
      </S>
      <S t="Diagnosis">
        {(e.diagnoses || []).length ? <table className="evs-table"><thead><tr><th>Diagnosis</th><th>ICD-10</th><th>Type</th><th>Notes</th></tr></thead>
          <tbody>{(e.diagnoses as any[]).map((d, k) => <tr key={k}><td><b>{d.name}</b></td><td>{d.icd10 || '-'}</td><td>{d.type || d.kind || '-'}</td><td>{d.notes || ''}</td></tr>)}</tbody></table> : <p className="evs-sub">No diagnosis recorded.</p>}
      </S>
      <S t={`Prescription${rx ? ` · ${rx.rxNo} (${rx.status})` : ''}`}>
        {rx && (rx.items || []).length ? <table className="evs-table"><thead><tr><th>#</th><th>Medicine</th><th>Dose</th><th>Route</th><th>Frequency</th><th>Duration</th><th>Qty</th><th>Food / Notes</th></tr></thead>
          <tbody>{(rx.items as any[]).map((m, k) => <tr key={k}><td>{k + 1}</td><td><b>{m.medicine}</b>{m.strength && !String(m.medicine).includes(m.strength) ? ` ${m.strength}` : ''}{m.generic ? <div className="evs-sub">{m.generic}</div> : null}</td><td>{m.dosage}</td><td>{m.route}</td><td>{m.frequency}</td><td>{m.duration}</td><td>{m.quantity}</td><td>{[m.food, m.notes].filter(Boolean).join(' · ')}</td></tr>)}</tbody></table> : <p className="evs-sub">No prescription for this visit.</p>}
        {order && <p className="evs-sub" style={{ marginTop: 4 }}>Pharmacy: <b>{order.status}</b>{order.billNo ? ` · Bill ${order.billNo}` : ''}</p>}
      </S>
      <S t="Investigations">
        {tests.length ? <table className="evs-table"><thead><tr><th>Test</th><th>Category</th><th>Ordered</th><th>Status</th><th>Result</th></tr></thead>
          <tbody>{tests.map((o) => <tr key={o.id}><td><b>{o.testName}</b></td><td>{o.category || '-'}</td><td>{dmy(o.orderedAt || o.createdAt)}</td><td>{o.status}</td><td style={{ whiteSpace: 'pre-wrap' }}>{o.result || '-'}</td></tr>)}</tbody></table> : <p className="evs-sub">No investigations ordered.</p>}
      </S>
      {(e.adviceText || e.investigationAdviceText || e.summaryNotes || rx?.advice) && <S t="Advice & Notes">
        {(e.adviceText || rx?.advice) && <><span style={{ color: '#6b7480', fontSize: 12 }}>Advice</span><Txt v={e.adviceText || rx?.advice} /></>}
        {e.investigationAdviceText && <><span style={{ color: '#6b7480', fontSize: 12 }}>Investigation advice</span><Txt v={e.investigationAdviceText} /></>}
        {e.summaryNotes && <><span style={{ color: '#6b7480', fontSize: 12 }}>Summary notes</span><Txt v={e.summaryNotes} /></>}
      </S>}
      <div className="evs-approve" style={{ justifyContent: 'flex-end', gap: 8 }}>
        <Link href={`/front-office/profile/${e.patientId}?from=${encodeURIComponent('/doctor/visit-history')}`} className="ecl-ibtn" style={{ height: 30, padding: '0 12px' }} data-testid="vhp-profile"><span>Full Patient Profile</span></Link>
        {isActive(e) && <Link href={`/doctor/consultation/workspace/${e.id}`} className="ecl-ibtn evs-save" style={{ height: 30, padding: '0 12px' }}><span>Continue Consultation</span></Link>}
        <button type="button" className="ecl-ibtn" style={{ height: 30, padding: '0 12px', background: '#6b7480', borderColor: '#6b7480', color: '#fff' }} onClick={onClose}>Close</button>
      </div>
    </Dialog>
  );
}
