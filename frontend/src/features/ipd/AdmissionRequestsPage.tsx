"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, XCircle, Eye } from 'lucide-react';
import { useDb } from '@/data/db';
import { deptName, fullName, patientOf, staffName } from '@/data/receptionActions';
import { processAdmissionRequest } from '@/data/ipdRequests';
import { useMounted } from '@/features/admin/ui';
import AdmissionPage from './AdmissionPage';
import { IpdPage, Btn, Dialog, Note, Section, Stat, errText, useIpdUser } from './parts';
import type { Row } from '@/data/db';

const urgencyColor = (u: string) => u === 'Emergency' ? '#c62828' : u === 'Urgent' ? '#d98a3a' : '#1d7a43';
const statusColor = (s: string) => s === 'Admitted' ? '#1e9bea' : s === 'Accepted' ? '#1d7a43' : s === 'Rejected' ? '#c62828' : '#d98a3a';

function ProcessDialog({ req, db, user, onClose, onDone }: { req: Row; db: ReturnType<typeof useDb>; user: ReturnType<typeof useIpdUser>; onClose: () => void; onDone: (m: string) => void }) {
  const [action, setAction] = useState<'Accepted' | 'Rejected'>('Accepted');
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  const p = patientOf(db, req.patientId);

  const save = () => {
    setErr('');
    try {
      processAdmissionRequest(req.id, action, note, user);
      onDone(`Request ${action.toLowerCase()} for ${fullName(p)}.${action === 'Accepted' ? ' Proceed to Patient Admission to complete the admission.' : ''}`);
    } catch (e) { setErr(errText(e)); }
  };

  return (
    <Dialog title={`Process Admission Request — ${fullName(p)}`} onClose={onClose} testid="adm-req-process" width={600}>
      {err && <p className="evs-note bad" role="alert">{err}</p>}
      <div className="evs-note" style={{ marginBottom: 10 }}>
        <b>Patient:</b> {fullName(p)} · {p?.uhid}<br />
        <b>Admission type:</b> {req.admissionType} · <b>Urgency:</b> <span style={{ color: urgencyColor(String(req.urgency)), fontWeight: 700 }}>{req.urgency}</span><br />
        <b>Department:</b> {deptName(db, req.departmentId)} · <b>Doctor:</b> {staffName(db, req.doctorId)}<br />
        <b>Diagnosis:</b> {req.provisionalDiagnosis}
        {req.notes && <><br /><b>Notes:</b> {req.notes}</>}
        <br /><span className="evs-sub">Requested by {req.requestedBy} at {String(req.requestedAt).slice(0, 16).replace('T', ' ')}</span>
      </div>
      <div style={{ display: 'flex', gap: 16, marginBottom: 10 }}>
        {(['Accepted', 'Rejected'] as const).map((a) => (
          <label key={a} style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontWeight: action === a ? 700 : 400 }}>
            <input type="radio" name="action" value={a} checked={action === a} onChange={() => setAction(a)} />
            <span style={{ color: statusColor(a) }}>{a}</span>
          </label>
        ))}
      </div>
      <label className="evs-f" style={{ display: 'block', marginBottom: 10 }}>
        <span>Note to doctor (optional)</span>
        <div><input value={note} onChange={(e) => setNote(e.target.value)} placeholder={action === 'Accepted' ? 'e.g. Bed allocated in Ward 2' : 'e.g. No beds available currently'} style={{ width: '100%' }} /></div>
      </label>
      {action === 'Accepted' && (
        <p className="evs-note ok" style={{ margin: '0 0 10px' }}>After accepting, go to <Link href={`/ipd/admission?patient=${req.patientId}`} className="evs-link">Patient Admission</Link> to complete the full admission process.</p>
      )}
      <div className="flex justify-end gap-2">
        <Btn color="#6b7480" onClick={onClose}><span>Cancel</span></Btn>
        <Btn color={action === 'Accepted' ? '#1d7a43' : '#c62828'} onClick={save} testid="adm-req-process-save">
          {action === 'Accepted' ? <CheckCircle2 size={14} /> : <XCircle size={14} />}
          <span>{action === 'Accepted' ? 'Accept request' : 'Reject request'}</span>
        </Btn>
      </div>
    </Dialog>
  );
}

export default function AdmissionRequestsPage() {
  const db = useDb();
  const mounted = useMounted();
  const user = useIpdUser();
  const [tab, setTab] = useState('Pending');
  const [process, setProcess] = useState<Row | null>(null);
  const [admit, setAdmit] = useState<Row | null>(null); const [toast, setToast] = useState('');
  const [msg, setMsg] = useState<{ t: string; bad?: boolean } | null>(null);

  if (!mounted) return <div className="evs"><p className="evs-hint">Loading...</p></div>;

  // pending Emergency requests first, then newest first
  const erFirst = (r: Row) => Number(r.status === 'Pending' && r.urgency === 'Emergency');
  const all = [...db.ipdAdmissionRequests].sort((a, b) => erFirst(b) - erFirst(a) || String(b.requestedAt).localeCompare(String(a.requestedAt)));
  // an accepted request is "Admitted" once the patient has been admitted after the request was made
  const st = (r: Row): string => (r.status === 'Accepted' && (r.admissionId || db.admissions.some((a) => a.patientId === r.patientId && String(a.admittedAt) >= String(r.requestedAt))) ? 'Admitted' : String(r.status));
  const list = all.filter((r) => tab === 'All' || st(r) === tab);
  const pending = all.filter((r) => r.status === 'Pending').length;

  const TABS: [string, string][] = [
    ['Pending', `PENDING (${all.filter((r) => st(r) === 'Pending').length})`],
    ['Accepted', `ACCEPTED (${all.filter((r) => st(r) === 'Accepted').length})`],
    ['Admitted', `ADMITTED (${all.filter((r) => st(r) === 'Admitted').length})`],
    ['Rejected', `REJECTED (${all.filter((r) => st(r) === 'Rejected').length})`],
    ['All', `ALL (${all.length})`],
  ];

  return (
    <IpdPage title="Admission Requests from Doctors" testid="adm-reqs" tabs={TABS} tab={tab} onTab={setTab}
      info={<><Stat label="Pending requests" value={pending} color="#d98a3a" /><Stat label="Free beds" value={db.beds.filter((b) => b.status === 'Available').length} color="#1d7a43" /></>}>

      {pending > 0 && tab === 'Pending' && (
        <p className="evs-note bad" style={{ margin: '0 0 0' }}>
          {pending} admission request{pending > 1 ? 's' : ''} waiting. Accept to proceed to Patient Admission, or reject with a note.
        </p>
      )}

      <Note msg={msg} testid="adm-reqs" />

      <div style={{ overflowX: 'auto', padding: '8px 10px 12px' }}>
        <table className="evs-table" data-testid="adm-reqs-table">
          <thead>
            <tr>{['Patient', 'Type', 'Urgency', 'Department', 'Doctor', 'Diagnosis', 'Requested by', 'At', 'Status', 'Note', 'Action'].map((h) => <th key={h}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {list.map((r) => {
              const p = patientOf(db, r.patientId);
              return (
                <tr key={r.id} style={erFirst(r) ? { background: '#fff5f5', boxShadow: 'inset 4px 0 0 #c62828' } : undefined}>
                  <td>
                    <Link href={`/front-office/profile/${r.patientId}`} className="evs-link" style={{ fontWeight: 600, fontSize: 12 }}>{fullName(p)}</Link>
                    <div className="evs-sub">{p?.uhid} · {p?.phone}</div>
                  </td>
                  <td>{r.admissionType}</td>
                  <td><b style={{ color: urgencyColor(String(r.urgency)) }}>{r.urgency}</b></td>
                  <td>{deptName(db, r.departmentId) || '-'}</td>
                  <td>{staffName(db, r.doctorId) || '-'}</td>
                  <td>{r.provisionalDiagnosis}{r.notes && <div style={{ fontSize: 11, marginTop: 2, color: /ICU|surgery/i.test(String(r.notes)) ? '#c62828' : '#6b7480', fontWeight: /ICU|surgery/i.test(String(r.notes)) ? 700 : 400 }}>{r.notes}</div>}</td>
                  <td>{r.requestedBy}</td>
                  <td style={{ whiteSpace: 'nowrap', fontSize: 11 }}>{String(r.requestedAt).slice(0, 16).replace('T', ' ')}</td>
                  <td><b style={{ color: statusColor(st(r)) }}>{st(r)}</b></td>
                  <td>{r.receptionNote || '-'}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    {r.status === 'Pending' && (
                      <Btn small onClick={() => setProcess(r)} testid={`adm-req-proc-${r.id}`}>
                        <Eye size={13} /><span>Process</span>
                      </Btn>
                    )}
                    {st(r) === 'Accepted' && (
                      <button type="button" onClick={() => setAdmit(r)} className="ecl-ibtn evs-save" style={{ height: 26, fontSize: 11.5, background: '#1d7a43' }} data-testid={`adm-req-admit-${r.id}`}>
                        <span>Admit now</span>
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
            {!list.length && <tr><td colSpan={11} className="evs-none">No {tab.toLowerCase()} requests.</td></tr>}
          </tbody>
        </table>
      </div>

      {admit && <Dialog title="Patient Admission" onClose={() => setAdmit(null)} testid="adm-req-admit-dialog" width={1100}><AdmissionPage patientId={String(admit.patientId)} onDone={(m) => { setAdmit(null); setToast(m); setTimeout(() => setToast(''), 6000); }} /></Dialog>}
      {toast && <div className="fixed top-20 right-6 z-[1000] max-w-md px-4 py-3 rounded-lg text-sm border shadow-xl bg-emerald-50 border-emerald-300 text-emerald-800" role="status" data-testid="adm-toast">✓ {toast} <button onClick={() => setToast('')} className="ml-2 underline text-xs">Dismiss</button></div>}

      {process && (
        <ProcessDialog req={process} db={db} user={user}
          onClose={() => setProcess(null)}
          onDone={(m) => { setProcess(null); setMsg({ t: m }); }} />
      )}
    </IpdPage>
  );
}
