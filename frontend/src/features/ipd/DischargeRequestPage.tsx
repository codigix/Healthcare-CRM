"use client";

import React, { useState } from 'react';
import { Send, Eraser } from 'lucide-react';
import { useDb } from '@/data/db';
import { fullName, patientOf } from '@/data/receptionActions';
import { DISCHARGE_KINDS, admissionNoOf } from '@/data/ipd';
import { createDischargeRequest, cancelDischargeRequest } from '@/data/ipdRequests';
import { useMounted } from '@/features/admin/ui';
import { ErBadge } from '@/features/common/ErBadge';
import { AdmissionPicker, IpdPage, Btn, F, Note, Section, Stat, errText, useIpdUser } from './parts';

const blank = () => ({ dischargeType: 'Normal discharge', provisionalDiagnosis: '', treatmentSummary: '', notes: '' });

export default function DischargeRequestPage({ role }: { role?: string }) {
  const db = useDb();
  const mounted = useMounted();
  const user = useIpdUser();
  const [admId, setAdmId] = useState('');
  const [f, setF] = useState(blank);
  const [msg, setMsg] = useState<{ t: string; bad?: boolean } | null>(null);
  const [toast, setToast] = useState('');

  if (!mounted) return <div className="evs"><p className="evs-hint">Loading...</p></div>;

  const set = (k: keyof ReturnType<typeof blank>) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  const a = db.admissions.find((x) => x.id === admId && x.status === 'Admitted');
  const p = a ? patientOf(db, a.patientId) : null;

  const existingPending = a ? db.ipdDischargeRequests.find((r) => r.admissionId === a.id && r.status === 'Pending') : null;

  const submit = () => {
    setMsg(null);
    try {
      createDischargeRequest({ admissionId: admId, ...f }, user);
      setMsg(null);
      setToast(`Discharge request sent to reception for ${fullName(p!)} (${admissionNoOf(a!)}). The receptionist will process it.`);
      setTimeout(() => setToast(''), 6000);
      setAdmId('');
      setF(blank());
    } catch (e) { setMsg({ t: errText(e), bad: true }); }
  };

  const cancel = (id: string) => {
    try { cancelDischargeRequest(id, user); setToast('Discharge request cancelled.'); setTimeout(() => setToast(''), 6000); } catch (e) { setMsg({ t: errText(e), bad: true }); }
  };

  const myRequests = [...db.ipdDischargeRequests].sort((a, b) => String(b.requestedAt).localeCompare(String(a.requestedAt))).slice(0, 20);
  const pendingCount = db.ipdDischargeRequests.filter((r) => r.status === 'Pending').length;

  return (
    <IpdPage title="Request Patient Discharge" testid="dis-req"
      info={<><Stat label="Pending discharge requests" value={pendingCount} color="#d98a3a" /><Stat label="Admitted" value={db.admissions.filter((x) => x.status === 'Admitted').length} color="#1e9bea" /></>}>

      <div className="evs-bar" style={{ gap: 8 }}>
        <span className="flex items-center gap-2">
          <b>Admission No. <span style={{ color: '#c62828' }}>*</span></b>
          <AdmissionPicker db={db} value={admId} onChange={(v) => { setAdmId(v); setMsg(null); }} status="Admitted" testid="dis-req-adm" placeholder="Search admission no., patient name or UHID" />
        </span>
      </div>

      {toast && <div className="fixed top-20 right-6 z-[1000] max-w-md px-4 py-3 rounded-lg text-sm border shadow-xl bg-emerald-50 border-emerald-300 text-emerald-800" role="status" data-testid="dis-req-toast">✓ {toast} <button onClick={() => setToast('')} className="ml-2 underline text-xs">Dismiss</button></div>}
      <Note msg={msg} testid="dis-req" />

      {existingPending && (
        <p className="evs-note bad">A pending discharge request already exists for this patient. Cancel it below before creating a new one.</p>
      )}

      <div className="evs-panel" style={{ paddingTop: 8 }}>
        {a && p && (
          <div className="evs-note" style={{ margin: '0 0 10px' }}>
            <b>{admissionNoOf(a)}</b> · <b>{fullName(p)}</b><ErBadge db={db} patientId={a.patientId} block={false} /> · {p.uhid} · Ward: {a.wardName} · Bed: {a.bedNumber}
          </div>
        )}

        <Section title="Discharge Request Details">
          <div className="evs-grid3">
            <F label="Discharge type" req>
              <select value={f.dischargeType} onChange={set('dischargeType')}>
                {DISCHARGE_KINDS.map((k) => <option key={k}>{k}</option>)}
              </select>
            </F>
          </div>
          <F label="Discharge diagnosis" req wide>
            <input value={f.provisionalDiagnosis} onChange={set('provisionalDiagnosis')} placeholder="e.g. Recovered from acute gastroenteritis" />
          </F>
          <F label="Treatment summary" wide>
            <textarea rows={3} value={f.treatmentSummary} onChange={set('treatmentSummary')} placeholder="Summary of treatment given during the stay" />
          </F>
          <F label="Additional notes for reception" wide>
            <textarea rows={2} value={f.notes} onChange={set('notes')} placeholder="Any special instructions for the receptionist" />
          </F>
        </Section>

        <div className="flex justify-end gap-2">
          <Btn color="#6b7480" onClick={() => { setAdmId(''); setF(blank()); setMsg(null); }}><Eraser size={14} /><span>Clear</span></Btn>
          <Btn color="#c62828" onClick={submit} disabled={!a || !!existingPending} testid="dis-req-submit"><Send size={14} /><span>Send discharge request to reception</span></Btn>
        </div>
      </div>

      <Section title="Recent discharge requests">
        <table className="evs-table" data-testid="dis-req-list">
          <thead><tr>{['Patient', 'Admission', 'Type', 'Diagnosis', 'Requested', 'Status', 'Reception note', 'Action'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>
            {myRequests.map((r) => {
              const pt = patientOf(db, r.patientId);
              const adm = db.admissions.find((x) => x.id === r.admissionId);
              const statusColor = r.status === 'Accepted' ? '#1d7a43' : r.status === 'Rejected' ? '#c62828' : '#d98a3a';
              return (
                <tr key={r.id}>
                  <td><b>{fullName(pt)}</b><div className="evs-sub">{pt?.uhid}</div></td>
                  <td>{admissionNoOf(adm)}</td>
                  <td>{r.dischargeType}</td>
                  <td>{r.provisionalDiagnosis}</td>
                  <td style={{ whiteSpace: 'nowrap', fontSize: 11 }}>{String(r.requestedAt).slice(0, 16).replace('T', ' ')}<div className="evs-sub">{r.requestedBy}</div></td>
                  <td><b style={{ color: statusColor }}>{r.status}</b></td>
                  <td>{r.receptionNote || '-'}</td>
                  <td>{r.status === 'Pending' && <Btn small color="#c62828" onClick={() => cancel(r.id)} testid={`dis-req-cancel-${r.id}`}><span>Cancel</span></Btn>}</td>
                </tr>
              );
            })}
            {!myRequests.length && <tr><td colSpan={8} className="evs-none">No discharge requests yet.</td></tr>}
          </tbody>
        </table>
      </Section>
    </IpdPage>
  );
}
