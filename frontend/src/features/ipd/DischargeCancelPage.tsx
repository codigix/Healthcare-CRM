"use client";

import React, { useState } from 'react';
import { RotateCcw, ShieldAlert } from 'lucide-react';
import { useDb } from '@/data/db';
import { dateTimeOf, fullName, patientOf } from '@/data/receptionActions';
import { admissionNoOf, bedInfo, can, cancelDischarge, occupantOf } from '@/data/ipd';
import { useMounted } from '@/features/admin/ui';
import { AdmissionCard, AdmissionPicker, BedPicker, Btn, F, IpdPage, Note, Section, Stat, errText, fmtD, money, useIpdUser } from './parts';

export default function DischargeCancelPage() {
  const db = useDb(); const mounted = useMounted(); const user = useIpdUser();
  const [admId, setAdmId] = useState(''); const [reason, setReason] = useState(''); const [alt, setAlt] = useState('');
  const [msg, setMsg] = useState<{ t: string; bad?: boolean } | null>(null);
  if (!mounted) return <div className="evs"><p className="evs-hint">Loading...</p></div>;
  const allowed = can.cancelDischarge(user);
  const a = db.admissions.find((x) => x.id === admId && x.status === 'Discharged');
  const reg = a ? db.dischargeRegs.find((r) => r.admissionId === a.id) : undefined;
  const bed = a ? bedInfo(db, a.bedId) : undefined;
  const bedFree = !!bed && ['Available', 'Cleaning'].includes(String(bed.bed.status)) && !occupantOf(db, bed.bed.id);
  const hist = db.ipdEvents.filter((e) => e.type === 'Discharge cancelled').sort((x, y) => String(y.at).localeCompare(String(x.at)));
  const go = () => {
    setMsg(null);
    try { cancelDischarge(admId, reason, user, bedFree ? '' : alt); setMsg({ t: `Discharge of ${admissionNoOf(a)} cancelled. The patient is admitted again in bed ${db.beds.find((b) => b.id === (bedFree ? a!.bedId : alt))?.bedNumber}.` }); setAdmId(''); setReason(''); setAlt(''); }
    catch (e) { setMsg({ t: errText(e), bad: true }); }
  };
  return (
    <IpdPage title="Discharge Cancellation" testid="ipd-cancel" info={<><Stat label="Discharged admissions" value={db.admissions.filter((x) => x.status === 'Discharged').length} color="#1d7a43" /><Stat label="Cancellations" value={hist.length} color="#c62828" /></>}>
      <div className="evs-bar" style={{ gap: 8 }}>
        <span className="flex items-center gap-2"><b>Discharged Admission <span style={{ color: '#c62828' }}>*</span></b><AdmissionPicker db={db} value={admId} onChange={(v) => { setAdmId(v); setMsg(null); setAlt(''); }} status="Discharged" testid="cx-adm" placeholder="Search discharged admission no., patient or UHID" /></span>
      </div>
      {!allowed && <p className="evs-note bad flex items-center gap-2" data-testid="cx-denied"><ShieldAlert size={14} /> Only an administrator or medical records may cancel a discharge. You can look up discharges here, but not cancel them.</p>}
      <Note msg={msg} testid="cx" />
      <div className="evs-panel" style={{ paddingTop: 10 }}>
        {a && reg ? <>
          <AdmissionCard db={db} a={a} />
          <Section title="Discharge to be cancelled">
            <table className="evs-table" data-testid="cx-discharge"><thead><tr>{['Discharged', 'Type', 'Condition', 'Diagnosis', 'Bill', 'Recorded by'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
              <tbody><tr><td>{fmtD(reg.dischargeDate)} {reg.dischargeTime}</td><td>{reg.dischargeType}</td><td>{reg.condition}</td><td>{reg.diagnosis || '-'}</td><td>{reg.billStatus}{reg.finalBill !== undefined && reg.finalBill !== '' ? ` · ${money(reg.finalBill)}` : ''}</td><td>{reg.by || '-'}</td></tr></tbody></table>
          </Section>
          <Section title="Restore">
            {bedFree ? <p className="evs-note ok" style={{ margin: '0 0 8px' }} data-testid="cx-bed-ok">The original bed {a.bedNumber} is free ({bed!.bed.status}); the patient goes back to it.</p>
              : <><p className="evs-note bad" style={{ margin: '0 0 8px' }} data-testid="cx-bed-taken">The original bed {a.bedNumber} is now {occupantOf(db, a.bedId) ? `occupied by ${admissionNoOf(occupantOf(db, a.bedId))}` : String(bed?.bed.status || 'not available').toLowerCase()}. Choose another free bed.</p>
                <BedPicker db={db} value={alt} onChange={setAlt} testid="cx-bed" /></>}
            <F label="Cancellation reason" req wide><textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why the discharge is being reversed (kept in the audit trail)" data-testid="cx-reason" disabled={!allowed} /></F>
            <div className="flex justify-end"><Btn color="#c62828" onClick={go} disabled={!allowed} testid="cx-save"><RotateCcw size={14} /><span>Cancel discharge &amp; restore admission</span></Btn></div>
          </Section>
        </> : <p className="evs-hint" data-testid="cx-empty">Search a discharged admission. The discharge is reversed only after the checks pass: no newer admission of the patient and a free bed.</p>}
        <Section title="Cancellation history (audit)">
          <table className="evs-table" data-testid="cx-history"><thead><tr>{['When', 'Admission', 'Patient', 'Discharge cancelled', 'Reason', 'By'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>{hist.map((e) => { const ad = db.admissions.find((x) => x.id === e.admissionId); return <tr key={e.id}><td style={{ whiteSpace: 'nowrap' }}>{dateTimeOf(e.at)}</td><td>{admissionNoOf(ad)}</td><td>{fullName(patientOf(db, e.patientId))}</td><td>{e.data?.discharge ? `${e.data.discharge.dischargeType}, ${fmtD(e.data.discharge.dischargeDate)}` : '-'}{e.data?.bedChanged ? ` · bed ${e.data.bedChanged.from} -> ${e.data.bedChanged.to}` : ''}</td><td>{e.reason}</td><td>{e.by}</td></tr>; })}
              {!hist.length && <tr><td colSpan={6} className="evs-none">No discharge has been cancelled.</td></tr>}</tbody></table>
        </Section>
      </div>
    </IpdPage>
  );
}
