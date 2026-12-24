"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, XCircle, Eye } from 'lucide-react';
import { useDb } from '@/data/db';
import { fullName, patientOf } from '@/data/receptionActions';
import { admissionNoOf } from '@/data/ipd';
import { processDischargeRequest } from '@/data/ipdRequests';
import { useMounted } from '@/features/admin/ui';
import { IpdPage, Btn, Dialog, Note, Stat, errText, useIpdUser } from './parts';
import { ErBadge } from '@/features/common/ErBadge';
import type { Row } from '@/data/db';

const statusColor = (s: string) => s === 'Accepted' ? '#1d7a43' : s === 'Rejected' ? '#c62828' : '#d98a3a';

function ProcessDialog({ req, db, user, onClose, onDone }: { req: Row; db: ReturnType<typeof useDb>; user: ReturnType<typeof useIpdUser>; onClose: () => void; onDone: (m: string) => void }) {
  const [action, setAction] = useState<'Accepted' | 'Rejected'>('Accepted');
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  const p = patientOf(db, req.patientId);
  const a = db.admissions.find((x) => x.id === req.admissionId);

  const save = () => {
    setErr('');
    try {
      processDischargeRequest(req.id, action, note, user);
      onDone(`Discharge request ${action.toLowerCase()} for ${fullName(p)}.${action === 'Accepted' ? ' Proceed to Discharge to complete the process.' : ''}`);
    } catch (e) { setErr(errText(e)); }
  };

  return (
    <Dialog title={`Process Discharge Request — ${fullName(p)}`} onClose={onClose} testid="dis-req-process" width={600}>
      {err && <p className="evs-note bad" role="alert">{err}</p>}
      <div className="evs-note" style={{ marginBottom: 10 }}>
        <b>Patient:</b> {fullName(p)} · {p?.uhid}<br />
        <b>Admission:</b> {admissionNoOf(a)} · Ward: {a?.wardName} · Bed: {a?.bedNumber}<br />
        <b>Discharge type:</b> {req.dischargeType}<br />
        <b>Diagnosis:</b> {req.provisionalDiagnosis}
        {req.treatmentSummary && <><br /><b>Treatment summary:</b> {req.treatmentSummary}</>}
        {req.notes && <><br /><b>Notes:</b> {req.notes}</>}
        <br /><span className="evs-sub">Requested by {req.requestedBy} at {String(req.requestedAt).slice(0, 16).replace('T', ' ')}</span>
      </div>
      <div style={{ display: 'flex', gap: 16, marginBottom: 10 }}>
        {(['Accepted', 'Rejected'] as const).map((ac) => (
          <label key={ac} style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontWeight: action === ac ? 700 : 400 }}>
            <input type="radio" name="dis-action" value={ac} checked={action === ac} onChange={() => setAction(ac)} />
            <span style={{ color: statusColor(ac) }}>{ac}</span>
          </label>
        ))}
      </div>
      <label className="evs-f" style={{ display: 'block', marginBottom: 10 }}>
        <span>Note to doctor / nurse (optional)</span>
        <div><input value={note} onChange={(e) => setNote(e.target.value)} placeholder={action === 'Accepted' ? 'e.g. Proceed to discharge, bill is ready' : 'e.g. Pending lab results, discharge deferred'} style={{ width: '100%' }} /></div>
      </label>
      {action === 'Accepted' && a && (
        <p className="evs-note ok" style={{ margin: '0 0 10px' }}>
          After accepting, go to <Link href={`/ipd/discharge?adm=${a.id}`} className="evs-link">Discharge</Link> to complete the full discharge process.
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Btn color="#6b7480" onClick={onClose}><span>Cancel</span></Btn>
        <Btn color={action === 'Accepted' ? '#1d7a43' : '#c62828'} onClick={save} testid="dis-req-process-save">
          {action === 'Accepted' ? <CheckCircle2 size={14} /> : <XCircle size={14} />}
          <span>{action === 'Accepted' ? 'Accept request' : 'Reject request'}</span>
        </Btn>
      </div>
    </Dialog>
  );
}

export default function DischargeRequestsPage() {
  const db = useDb();
  const mounted = useMounted();
  const user = useIpdUser();
  const [tab, setTab] = useState('Pending');
  const [process, setProcess] = useState<Row | null>(null);
  const [msg, setMsg] = useState<{ t: string; bad?: boolean } | null>(null);

  if (!mounted) return <div className="evs"><p className="evs-hint">Loading...</p></div>;

  const all = [...db.ipdDischargeRequests].sort((a, b) => String(b.requestedAt).localeCompare(String(a.requestedAt)));
  const list = all.filter((r) => tab === 'All' || r.status === tab);
  const pending = all.filter((r) => r.status === 'Pending').length;

  const TABS: [string, string][] = [
    ['Pending', `PENDING (${all.filter((r) => r.status === 'Pending').length})`],
    ['Accepted', `ACCEPTED (${all.filter((r) => r.status === 'Accepted').length})`],
    ['Rejected', `REJECTED (${all.filter((r) => r.status === 'Rejected').length})`],
    ['All', `ALL (${all.length})`],
  ];

  return (
    <IpdPage title="Discharge Requests from Doctors / Nurses" testid="dis-reqs" tabs={TABS} tab={tab} onTab={setTab}
      info={<><Stat label="Pending requests" value={pending} color="#d98a3a" /><Stat label="Admitted" value={db.admissions.filter((x) => x.status === 'Admitted').length} color="#1e9bea" /></>}>

      {pending > 0 && tab === 'Pending' && (
        <p className="evs-note bad" style={{ margin: '0 0 0' }}>
          {pending} discharge request{pending > 1 ? 's' : ''} waiting. Accept to proceed to Discharge, or reject with a note.
        </p>
      )}

      <Note msg={msg} testid="dis-reqs" />

      <div style={{ overflowX: 'auto', padding: '8px 10px 12px' }}>
        <table className="evs-table" data-testid="dis-reqs-table">
          <thead>
            <tr>{['Patient', 'Admission', 'Discharge type', 'Diagnosis', 'Requested by', 'At', 'Status', 'Note', 'Action'].map((h) => <th key={h}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {list.map((r) => {
              const p = patientOf(db, r.patientId);
              const a = db.admissions.find((x) => x.id === r.admissionId);
              return (
                <tr key={r.id}>
                  <td>
                    <Link href={`/front-office/profile/${r.patientId}`} className="evs-link" style={{ fontWeight: 600, fontSize: 12 }}>{fullName(p)}</Link><ErBadge db={db} patientId={r.patientId} block={false} />
                    <div className="evs-sub">{p?.uhid}</div>
                  </td>
                  <td>{admissionNoOf(a)}<div className="evs-sub">{a?.wardName} · {a?.bedNumber}</div></td>
                  <td>{r.dischargeType}</td>
                  <td>{r.provisionalDiagnosis}</td>
                  <td>{r.requestedBy}</td>
                  <td style={{ whiteSpace: 'nowrap', fontSize: 11 }}>{String(r.requestedAt).slice(0, 16).replace('T', ' ')}</td>
                  <td><b style={{ color: statusColor(String(r.status)) }}>{r.status}</b></td>
                  <td>{r.receptionNote || '-'}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    {r.status === 'Pending' && (
                      <Btn small onClick={() => setProcess(r)} testid={`dis-req-proc-${r.id}`}>
                        <Eye size={13} /><span>Process</span>
                      </Btn>
                    )}
                    {r.status === 'Accepted' && a && (
                      <Link href={`/ipd/discharge?adm=${a.id}`} className="ecl-ibtn evs-save" style={{ height: 26, fontSize: 11.5, background: '#c62828' }}>
                        <span>Discharge now</span>
                      </Link>
                    )}
                  </td>
                </tr>
              );
            })}
            {!list.length && <tr><td colSpan={9} className="evs-none">No {tab.toLowerCase()} discharge requests.</td></tr>}
          </tbody>
        </table>
      </div>

      {process && (
        <ProcessDialog req={process} db={db} user={user}
          onClose={() => setProcess(null)}
          onDone={(m) => { setProcess(null); setMsg({ t: m }); }} />
      )}
    </IpdPage>
  );
}
