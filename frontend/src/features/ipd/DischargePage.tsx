"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, Clock, FileText, LogOut, Save } from 'lucide-react';
import { getDb, useDb, type Row } from '@/data/db';
import { dateTimeOf, fullName, patientOf } from '@/data/receptionActions';
import { viewPdf } from '@/data/prescriptionPdf';
import { BILL_STATES, CLEARANCES, CONDITIONS, DISCHARGE_KINDS, admissionNoOf, bedStays, bedText, can, dischargeBlockers, dischargeIpd, emptyDraft, nowParts, pendingWork, saveDischargeDraft, setClearance, type DischargeDraft } from '@/data/ipd';
import { useMounted } from '@/features/admin/ui';
import { AdmissionCard, AdmissionPicker, Btn, F, IpdPage, Note, Section, Stat, errText, money, useIpdUser } from './parts';
import { buildDischargeSummaryPdf } from './dischargePdf';

export const showSummary = async (admissionId: string, onErr: (m: string) => void) => { try { const r = await buildDischargeSummaryPdf(getDb(), admissionId); viewPdf(r.dataUrl); } catch (e) { onErr(errText(e)); } };

function DischargeForm({ a, onMsg, onDone }: { a: Row; onMsg: (m: { t: string; bad?: boolean } | null) => void; onDone: (id: string) => void }) {
  const db = useDb(); const user = useIpdUser();
  const saved = emptyDraft(a);
  const [d, setD] = useState<DischargeDraft>(saved);
  const [when, setWhen] = useState(nowParts);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const dirty = (Object.keys(saved) as (keyof DischargeDraft)[]).some((k) => String(saved[k]) !== String(d[k]));
  const set = (k: keyof DischargeDraft) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setD((x) => ({ ...x, [k]: e.target.value }));
  const pend = pendingWork(db, a); const stays = bedStays(db, a); const room = stays.reduce((n, s) => n + s.amount, 0);
  const saveDraft = () => { const r = saveDischargeDraft(a.id, d, user); return r.revoked; };
  const onSave = () => { onMsg(null); try { const rev = saveDraft(); onMsg({ t: `Discharge details saved.${rev.length ? ` ${rev.join(' and ')} withdrawn because the details changed; give it again.` : ''}`, bad: rev.length > 0 }); } catch (e) { onMsg({ t: errText(e), bad: true }); } };
  const clear = (k: (typeof CLEARANCES)[number]['key'], on: boolean) => { onMsg(null); try { if (dirty) saveDraft(); setClearance(a.id, k, on, user, notes[k] || ''); onMsg({ t: `${CLEARANCES.find((c) => c.key === k)!.label} ${on ? 'given' : 'withdrawn'}.` }); } catch (e) { onMsg({ t: errText(e), bad: true }); } };
  const finish = () => { onMsg(null); try { if (dirty) saveDraft(); dischargeIpd(a.id, when, user); onDone(a.id); } catch (e) { onMsg({ t: errText(e), bad: true }); } };
  const blockers = dischargeBlockers(db, a, d); const cl = a.clearances || {};
  const normal = d.dischargeType === 'Normal discharge';
  return (
    <>
      {(pend.pharmacy.length > 0 || pend.lab.length > 0 || pend.radiology.length > 0) && (
        <div className="evs-note bad" style={{ margin: '0 0 10px' }} data-testid="dis-pending">
          <b>Open work of this stay:</b>{pend.pharmacy.length > 0 && <> {pend.pharmacy.length} pharmacy order(s) not dispensed;</>}
          {pend.lab.length > 0 && <> {pend.lab.length} lab test(s) pending ({pend.lab.map((t) => t.testName).join(', ')});</>}{pend.radiology.length > 0 && <> {pend.radiology.length} radiology study(ies) pending ({pend.radiology.map((t) => t.testName).join(', ')});</>}
          {' '}Pharmacy clearance needs every order dispensed or cancelled.</div>)}
      <Section title="Discharge Details" right={dirty ? <span style={{ color: '#b26a00', fontSize: 11 }} data-testid="dis-dirty">unsaved changes</span> : <span className="evs-sub">saved</span>}>
        <div className="evs-grid3">
          <F label="Discharge type" req><select value={d.dischargeType} onChange={set('dischargeType')} data-testid="dis-type">{DISCHARGE_KINDS.map((k) => <option key={k}>{k}</option>)}</select></F>
          <F label="Condition" req><select value={d.condition} onChange={set('condition')} data-testid="dis-condition">{CONDITIONS.map((k) => <option key={k}>{k}</option>)}</select></F>
          <F label="Follow-up date"><input type="date" value={d.followUpDate} onChange={set('followUpDate')} data-testid="dis-followup" /></F>
        </div>
        <F label="Discharge diagnosis" req wide><input value={d.diagnosis} onChange={set('diagnosis')} data-testid="dis-diagnosis" /></F>
        <F label="Treatment summary" req wide><textarea rows={3} value={d.treatmentSummary} onChange={set('treatmentSummary')} placeholder="Treatment given during the stay, procedures, response" data-testid="dis-treatment" /></F>
        <F label={`Discharge summary${normal ? ' *' : ''}`} wide><textarea rows={3} value={d.summary} onChange={set('summary')} placeholder="Course in hospital and condition at discharge" data-testid="dis-summary" /></F>
        <F label={`Discharge instructions${normal ? ' *' : ''}`} wide><textarea rows={3} value={d.instructions} onChange={set('instructions')} placeholder="Medicines, diet, activity, warning signs, when to return" data-testid="dis-instructions" /></F>
      </Section>
      <Section title="Final Bill Verification">
        <table className="evs-table" style={{ marginBottom: 8 }} data-testid="dis-stays"><thead><tr>{['Bed', 'From', 'To', 'Days', 'Rate / day', 'Amount'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{stays.map((s, i) => <tr key={i}><td>{bedText(db, s.bedId)}</td><td>{dateTimeOf(s.from)}</td><td>{dateTimeOf(s.to)}</td><td>{s.days}</td><td>{money(s.price)}</td><td>{money(s.amount)}</td></tr>)}
            <tr><td colSpan={5} style={{ textAlign: 'right' }}><b>Room charges (estimate)</b></td><td><b data-testid="dis-room-total">{money(room)}</b></td></tr></tbody></table>
        <div className="evs-grid3">
          <F label="Final bill amount (Rs.)"><input type="number" min={0} value={d.finalBill} onChange={set('finalBill')} placeholder={String(room)} data-testid="dis-bill" /></F>
          <F label="Bill status"><select value={d.billStatus} onChange={set('billStatus')} data-testid="dis-bill-status">{BILL_STATES.map((k) => <option key={k}>{k}</option>)}</select></F>
          <F label="Bill note"><input value={d.billNote} onChange={set('billNote')} placeholder="Receipt no., TPA approval no." /></F>
        </div>
        <p className="evs-sub">The final bill includes room, procedure, pharmacy and investigation charges from the billing desk. Room charges above are worked out from the bed stays.</p>
      </Section>
      <div className="flex justify-end" style={{ marginBottom: 6 }}><Btn onClick={onSave} color="#2e7d32" testid="dis-save"><Save size={14} /><span>Save discharge details</span></Btn></div>
      <Section title="Clearances">
        <table className="evs-table" data-testid="dis-clearances"><thead><tr>{['Clearance', 'Status', 'Note', 'Action'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{CLEARANCES.map((c) => { const g = cl[c.key]; const allowed = can.clear(user, c.key); const needed = c.key === 'doctor' || normal; return (
            <tr key={c.key} data-clear={c.key} data-state={g ? 'given' : 'pending'}>
              <td><b>{c.label}</b>{!needed && <div className="evs-sub">optional for this discharge type</div>}</td>
              <td>{g ? <span style={{ color: '#1d7a43' }}><CheckCircle2 size={13} style={{ display: 'inline' }} /> {g.by}, {dateTimeOf(g.at)}{g.note ? ` · ${g.note}` : ''}</span> : <span style={{ color: '#b26a00' }}><Clock size={13} style={{ display: 'inline' }} /> Pending {c.who}</span>}</td>
              <td>{!g && <input value={notes[c.key] || ''} onChange={(e) => setNotes((x) => ({ ...x, [c.key]: e.target.value }))} placeholder="optional note" style={{ width: '100%' }} />}</td>
              <td style={{ whiteSpace: 'nowrap' }}>{allowed ? <Btn small color={g ? '#6b7480' : undefined} onClick={() => clear(c.key, !g)} testid={`dis-clear-${c.key}`}><span>{g ? 'Withdraw' : 'Give clearance'}</span></Btn> : <span className="evs-sub">{c.who} only</span>}</td>
            </tr>); })}</tbody></table>
      </Section>
      <Section title="Discharge">
        <div className="evs-grid3">
          <F label="Discharge date" req><input type="date" value={when.date} max={nowParts().date} onChange={(e) => setWhen((x) => ({ ...x, date: e.target.value }))} data-testid="dis-date" /></F>
          <F label="Time" req><input type="time" value={when.time} onChange={(e) => setWhen((x) => ({ ...x, time: e.target.value }))} data-testid="dis-time" /></F>
          <div className="flex items-center justify-end gap-2" style={{ marginBottom: 8 }}>
            <Btn color="#6b7480" onClick={() => showSummary(a.id, (m) => onMsg({ t: m, bad: true }))} testid="dis-preview"><FileText size={14} /><span>Preview summary</span></Btn>
            <Btn color="#c62828" onClick={finish} disabled={blockers.length > 0} title={blockers.length ? `Still needed: ${blockers.join(', ')}` : 'Discharge and release the bed'} testid="dis-final"><LogOut size={14} /><span>Discharge &amp; release bed</span></Btn>
          </div>
        </div>
        {blockers.length > 0 ? <p className="evs-note bad" style={{ margin: 0 }} data-testid="dis-blockers">Still needed before discharge: {blockers.join(', ')}.</p> : <p className="evs-note ok" style={{ margin: 0 }} data-testid="dis-ready">Ready to discharge. Bed {a.bedNumber} will be released for cleaning.</p>}
      </Section>
    </>
  );
}

export default function DischargePage() {
  const db = useDb(); const mounted = useMounted(); const sp = useSearchParams();
  const [admId, setAdmId] = useState(sp.get('adm') || ''); const [msg, setMsg] = useState<{ t: string; bad?: boolean } | null>(null); const [done, setDone] = useState('');
  if (!mounted) return <div className="evs"><p className="evs-hint">Loading...</p></div>;
  const a = db.admissions.find((x) => x.id === admId && x.status === 'Admitted');
  const finished = db.admissions.find((x) => x.id === done);
  const recent = [...db.dischargeRegs].sort((x, y) => `${y.dischargeDate}${y.dischargeTime}`.localeCompare(`${x.dischargeDate}${x.dischargeTime}`)).slice(0, 10);
  return (
    <IpdPage title="Discharge" testid="ipd-discharge" info={<><Stat label="Admitted" value={db.admissions.filter((x) => x.status === 'Admitted').length} color="#d98a3a" /><Stat label="Discharged today" value={db.dischargeRegs.filter((r) => r.dischargeDate === nowParts().date).length} color="#1d7a43" /><Stat label="Beds to clean" value={db.beds.filter((b) => b.status === 'Cleaning').length} color="#2b9af3" /></>}>
      <div className="evs-bar" style={{ gap: 8 }}>
        <span className="flex items-center gap-2"><b>Admission No. <span style={{ color: '#c62828' }}>*</span></b><AdmissionPicker db={db} value={admId} onChange={(v) => { setAdmId(v); setMsg(null); setDone(''); }} status="Admitted" testid="dis-adm" /></span>
        <Link href="/ipd/discharge-cancellation" className="evs-link">Discharge cancellation</Link>
      </div>
      <Note msg={msg} testid="dis" />
      {finished && <p className="evs-note ok flex flex-wrap gap-4 items-center" data-testid="dis-done">{admissionNoOf(finished)}: {fullName(patientOf(db, finished.patientId))} discharged. Bed {finished.bedNumber} released for cleaning.
        <button type="button" className="evs-link" onClick={() => showSummary(finished.id, (m) => setMsg({ t: m, bad: true }))} data-testid="dis-summary-pdf">Discharge summary (PDF)</button><Link className="evs-link" href="/ipd/bed-status">Bed status</Link></p>}
      <div className="evs-panel" style={{ paddingTop: 10 }}>
        {a ? <><AdmissionCard db={db} a={a} /><DischargeForm key={a.id} a={a} onMsg={setMsg} onDone={(id) => { setDone(id); setAdmId(''); setMsg(null); }} /></>
          : <p className="evs-hint" data-testid="dis-empty">Search the admission number or patient to prepare the discharge.</p>}
        <Section title="Recent discharges">
          <table className="evs-table" data-testid="dis-recent"><thead><tr>{['Date', 'Admission', 'Patient', 'Type', 'Condition', 'Bill', 'Summary'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>{recent.map((r) => <tr key={r.id}><td style={{ whiteSpace: 'nowrap' }}>{r.dischargeDate} {r.dischargeTime}</td><td>{admissionNoOf(db.admissions.find((x) => x.id === r.admissionId))}</td><td>{fullName(patientOf(db, r.patientId))}</td><td>{r.dischargeType}</td><td>{r.condition}</td><td>{r.billStatus}{r.finalBill !== undefined && r.finalBill !== '' ? ` · ${money(r.finalBill)}` : ''}</td>
              <td><button type="button" className="evs-link" onClick={() => showSummary(r.admissionId, (m) => setMsg({ t: m, bad: true }))}>PDF</button></td></tr>)}
              {!recent.length && <tr><td colSpan={7} className="evs-none">No discharge yet.</td></tr>}</tbody></table>
        </Section>
      </div>
    </IpdPage>
  );
}
