"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import { Save, Eraser, Send } from 'lucide-react';
import { useDb } from '@/data/db';
import { doctorsOf, fullName, patientOf, activeAdmission, admissionNoOf } from '@/data/receptionActions';
import { ADMISSION_TYPES } from '@/data/ipd';
import { createAdmissionRequest, cancelAdmissionRequest } from '@/data/ipdRequests';
import { useMounted } from '@/features/admin/ui';
import { PatientSearchBox } from '@/features/reception/parts';
import { IpdPage, Btn, F, Note, Section, Stat, errText, useIpdUser } from '@/features/ipd/parts';
import type { Row } from '@/data/db';

const URGENCY = ['Routine', 'Urgent', 'Emergency'] as const;
type Urgency = (typeof URGENCY)[number];

const urgencyColor = (u: string) => u === 'Emergency' ? '#c62828' : u === 'Urgent' ? '#d98a3a' : '#1d7a43';

const blank = () => ({ admissionType: 'Planned', departmentId: '', doctorId: '', urgency: 'Routine' as Urgency, provisionalDiagnosis: '', notes: '' });

export default function IpdAdmissionRequestPage() {
  const db = useDb();
  const mounted = useMounted();
  const user = useIpdUser();
  const [patient, setPatient] = useState<Row | null>(null);
  const [f, setF] = useState(blank);
  const [msg, setMsg] = useState<{ t: string; bad?: boolean } | null>(null);
  const [toast, setToast] = useState('');

  if (!mounted) return <div className="evs"><p className="evs-hint">Loading...</p></div>;

  const set = (k: keyof ReturnType<typeof blank>) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  const pick = (p: Row | null) => { setPatient(p); setMsg(null); };
  const docs = doctorsOf(db).filter((d) => !f.departmentId || d.departmentId === f.departmentId);
  const already = patient ? activeAdmission(db, patient.id) : undefined;

  const pendingReqs = db.ipdAdmissionRequests.filter((r) => r.patientId === patient?.id && r.status === 'Pending');

  const submit = () => {
    setMsg(null);
    try {
      createAdmissionRequest({ patientId: patient?.id || '', ...f }, user);
      setMsg(null);
      setToast(`Admission request sent to reception for ${fullName(patient!)}. The receptionist will process it.`);
      setTimeout(() => setToast(''), 6000);
      setPatient(null);
      setF(blank());
    } catch (e) { setMsg({ t: errText(e), bad: true }); }
  };

  const cancel = (id: string) => {
    try { cancelAdmissionRequest(id, user); setToast('Request cancelled.'); setTimeout(() => setToast(''), 6000); } catch (e) { setMsg({ t: errText(e), bad: true }); }
  };

  // pending Emergency requests (e.g. raised from the Emergency Queue) first, then newest first
  const erFirst = (r: Row) => Number(r.status === 'Pending' && r.urgency === 'Emergency');
  const myRequests = [...db.ipdAdmissionRequests].sort((a, b) => erFirst(b) - erFirst(a) || String(b.requestedAt).localeCompare(String(a.requestedAt))).slice(0, 20);

  return (
    <IpdPage title="Request Patient Admission" testid="dr-adm-req"
      info={<><Stat label="My pending requests" value={db.ipdAdmissionRequests.filter((r) => r.status === 'Pending').length} color="#d98a3a" /><Stat label="Accepted today" value={db.ipdAdmissionRequests.filter((r) => r.status === 'Accepted' && String(r.processedAt).slice(0, 10) === new Date().toISOString().slice(0, 10)).length} color="#1d7a43" /></>}>

      <div className="evs-bar" style={{ flexWrap: 'wrap', gap: 8 }}>
        <span className="flex items-center gap-2" style={{ minWidth: 500 }}>
          <b style={{ whiteSpace: 'nowrap' }}>Patient <span style={{ color: '#c62828' }}>*</span></b>
          <div style={{ flex: 1 }} data-testid="dr-adm-patient"><PatientSearchBox value={patient} onChange={pick} placeholder="Search: name, UHID, MRN or mobile" /></div>
        </span>
        <Link href="/front-office/registration" className="ecl-ibtn evs-save" style={{ background: '#2e7d32' }}>+ Register new patient</Link>
      </div>

      {toast && <div className="fixed top-20 right-6 z-[1000] max-w-md px-4 py-3 rounded-lg text-sm border shadow-xl bg-emerald-50 border-emerald-300 text-emerald-800" role="status" data-testid="dr-adm-toast">✓ {toast} <button onClick={() => setToast('')} className="ml-2 underline text-xs">Dismiss</button></div>}
      <Note msg={msg} testid="dr-adm-req" />

      {already && (
        <p className="evs-note bad" data-testid="dr-adm-already">
          {fullName(patient!)} is already admitted ({admissionNoOf(already)}, bed {already.bedNumber}).
          A new admission request is not needed.
        </p>
      )}
      {pendingReqs.length > 0 && !already && (
        <p className="evs-note bad">
          A pending request already exists for {fullName(patient!)}. Cancel it below before creating a new one.
        </p>
      )}

      <div className="evs-panel" style={{ paddingTop: 8 }}>
        {patient && (
          <div className="evs-note" style={{ margin: '0 0 10px' }}>
            <b>{fullName(patient)}</b> · {patient.uhid} · {patient.gender} · {patient.phone}
          </div>
        )}

        <Section title="Admission Request Details">
          <div className="evs-grid3">
            <F label="Admission type" req>
              <select value={f.admissionType} onChange={set('admissionType')}>
                {ADMISSION_TYPES.map((t) => <option key={t}>{t}</option>)}
              </select>
            </F>
            <F label="Department" req>
              <select value={f.departmentId} onChange={(e) => setF((x) => ({ ...x, departmentId: e.target.value, doctorId: '' }))}>
                <option value="">Select department</option>
                {db.departments.filter((d) => String(d.status || 'Active') === 'Active').map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </F>
            <F label="Requesting / Treating Doctor">
              <select value={f.doctorId} onChange={set('doctorId')}>
                <option value="">Select doctor</option>
                {docs.map((d) => <option key={d.id} value={d.id}>{d.name}{d.specialization ? ` (${d.specialization})` : ''}</option>)}
              </select>
            </F>
            <F label="Urgency" req>
              <select value={f.urgency} onChange={set('urgency' as any)} style={{ color: urgencyColor(f.urgency), fontWeight: 600 }}>
                {URGENCY.map((u) => <option key={u} style={{ color: urgencyColor(u) }}>{u}</option>)}
              </select>
            </F>
          </div>
          <F label="Provisional diagnosis / reason for admission" req wide>
            <input value={f.provisionalDiagnosis} onChange={set('provisionalDiagnosis')} placeholder="e.g. Acute appendicitis, Fever with rigors" />
          </F>
          <F label="Additional notes for reception" wide>
            <textarea rows={2} value={f.notes} onChange={set('notes')} placeholder="Bed preference, special requirements, etc." />
          </F>
        </Section>

        <div className="flex justify-end gap-2">
          <Btn color="#6b7480" onClick={() => { setPatient(null); setF(blank()); setMsg(null); }}><Eraser size={14} /><span>Clear</span></Btn>
          <Btn onClick={submit} disabled={!!already || pendingReqs.length > 0 || !patient} testid="dr-adm-submit"><Send size={14} /><span>Send request to reception</span></Btn>
        </div>
      </div>

      <Section title="Recent admission requests">
        <table className="evs-table" data-testid="dr-adm-list">
          <thead><tr>{['Patient', 'Type', 'Urgency', 'Diagnosis', 'Requested', 'Status', 'Reception note', 'Action'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>
            {myRequests.map((r) => {
              const p = patientOf(db, r.patientId);
              const statusColor = r.status === 'Accepted' ? '#1d7a43' : r.status === 'Rejected' ? '#c62828' : '#d98a3a';
              return (
                <tr key={r.id} style={erFirst(r) ? { background: '#fff5f5', boxShadow: 'inset 4px 0 0 #c62828' } : undefined}>
                  <td><b>{fullName(p)}</b><div className="evs-sub">{p?.uhid}</div></td>
                  <td>{r.admissionType}</td>
                  <td><b style={{ color: urgencyColor(String(r.urgency)) }}>{r.urgency}</b></td>
                  <td>{r.provisionalDiagnosis}{r.notes && <div style={{ fontSize: 11, marginTop: 2, color: /ICU|surgery/i.test(String(r.notes)) ? '#c62828' : '#6b7480', fontWeight: /ICU|surgery/i.test(String(r.notes)) ? 700 : 400 }}>{r.notes}</div>}</td>
                  <td style={{ whiteSpace: 'nowrap', fontSize: 11 }}>{String(r.requestedAt).slice(0, 16).replace('T', ' ')}<div className="evs-sub">{r.requestedBy}</div></td>
                  <td><b style={{ color: statusColor }}>{r.status}</b></td>
                  <td>{r.receptionNote || '-'}</td>
                  <td>{r.status === 'Pending' && <Btn small color="#c62828" onClick={() => cancel(r.id)} testid={`dr-adm-cancel-${r.id}`}><span>Cancel</span></Btn>}</td>
                </tr>
              );
            })}
            {!myRequests.length && <tr><td colSpan={8} className="evs-none">No requests yet.</td></tr>}
          </tbody>
        </table>
      </Section>
    </IpdPage>
  );
}
