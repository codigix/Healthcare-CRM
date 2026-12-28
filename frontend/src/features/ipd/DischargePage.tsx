"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { FileText, LogOut, Save, Trash2 } from 'lucide-react';
import { getDb, useDb, type Row } from '@/data/db';
import { dateTimeOf, fullName, patientOf } from '@/data/receptionActions';
import { viewPdf } from '@/data/prescriptionPdf';
import { stayBill, stayCharges } from '@/data/finance/engine';
import { useFin } from '@/data/finance/store';
import { toast } from '@/lib/toast';
import { BILL_STATES, CONDITIONS, DISCHARGE_KINDS, admissionNoOf, bedStays, deleteDischargeDraft, deleteOldDischarge, dischargeBlockers, dischargeIpd, emptyDraft, nowParts, pendingWork, saveDischargeDraft, type DischargeDraft } from '@/data/ipd';
import { useMounted } from '@/features/admin/ui';
import { usePager } from '@/features/pharmacy/ui';
import { AdmissionCard, AdmissionPicker, Btn, Dialog, F, IpdPage, Note, Section, Stat, errText, money, useIpdUser } from './parts';
import { buildDischargeSummaryPdf } from './dischargePdf';

export const showSummary = async (admissionId: string, onErr: (m: string) => void) => { try { const r = await buildDischargeSummaryPdf(getDb(), admissionId); viewPdf(r.dataUrl); } catch (e) { onErr(errText(e)); } };

function DischargeForm({ a, onMsg, onSaved, onDone }: { a: Row; onMsg: (m: { t: string; bad?: boolean } | null) => void; onSaved: () => void; onDone: (id: string) => void }) {
  const db = useDb(); const user = useIpdUser(); useFin(); // follows payments taken while the page is open
  const saved = emptyDraft(a);
  const [d, setD] = useState<DischargeDraft>(saved);
  const [when, setWhen] = useState(nowParts);
  const dirty = (Object.keys(saved) as (keyof DischargeDraft)[]).some((k) => String(saved[k]) !== String(d[k]));
  const set = (k: keyof DischargeDraft) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setD((x) => ({ ...x, [k]: e.target.value }));
  const pend = pendingWork(db, a); const stays = bedStays(db, a); const room = stays.reduce((n, s) => n + s.amount, 0);
  const bill = stayBill(db, a); const charges = stayCharges(db, a);
  // Paid at the billing desk: the bill details are filled in, and saved with the form or the discharge.
  useEffect(() => {
    if (bill?.owed) setD((x) => (x.billStatus === 'Cleared' ? { ...x, billStatus: 'Pending' } : x));
    if (bill?.settled) setD((x) => (x.billStatus === 'Cleared' ? x : { ...x, billStatus: 'Cleared', finalBill: String(bill.net), billNote: x.billNote || bill.nos }));
  }, [bill?.settled, bill?.owed, bill?.net, bill?.nos]);
  const saveDraft = () => saveDischargeDraft(a.id, d, user);
  const onSave = () => { onMsg(null); try { saveDraft(); toast.success(`Discharge details of ${fullName(patientOf(db, a.patientId))} saved.`); onSaved(); } catch (e) { onMsg({ t: errText(e), bad: true }); } };
  const finish = () => { onMsg(null); try { if (dirty) saveDraft(); dischargeIpd(a.id, when, user); toast.success(`${fullName(patientOf(db, a.patientId))} discharged.`); onDone(a.id); } catch (e) { onMsg({ t: errText(e), bad: true }); } };
  const blockers = dischargeBlockers(db, a, d);
  return (
    <>
      {(pend.pharmacy.length > 0 || pend.lab.length > 0 || pend.radiology.length > 0) && (
        <div className="evs-note bad" style={{ margin: '0 0 10px' }} data-testid="dis-pending">
          <b>Open work of this stay:</b>{pend.pharmacy.length > 0 && <> {pend.pharmacy.length} pharmacy order(s) not dispensed;</>}
          {pend.lab.length > 0 && <> {pend.lab.length} lab test(s) pending ({pend.lab.map((t) => t.testName).join(', ')});</>}{pend.radiology.length > 0 && <> {pend.radiology.length} radiology study(ies) pending ({pend.radiology.map((t) => t.testName).join(', ')});</>}
          {' '}A normal discharge needs every pharmacy order dispensed or cancelled.</div>)}
      <Section title="Discharge Details" right={dirty ? <span style={{ color: '#b26a00', fontSize: 11 }} data-testid="dis-dirty">unsaved changes</span> : <span className="evs-sub">saved</span>}>
        <div className="evs-grid3">
          <F label="Discharge type" req><select value={d.dischargeType} onChange={set('dischargeType')} data-testid="dis-type">{DISCHARGE_KINDS.map((k) => <option key={k}>{k}</option>)}</select></F>
          <F label="Condition" req><select value={d.condition} onChange={set('condition')} data-testid="dis-condition">{CONDITIONS.map((k) => <option key={k}>{k}</option>)}</select></F>
          <F label="Follow-up date"><input type="date" value={d.followUpDate} onChange={set('followUpDate')} data-testid="dis-followup" /></F>
        </div>
        <F label="Discharge diagnosis" req wide><input value={d.diagnosis} onChange={set('diagnosis')} data-testid="dis-diagnosis" /></F>
        <F label="Treatment summary" wide><textarea rows={3} value={d.treatmentSummary} onChange={set('treatmentSummary')} placeholder="Treatment given during the stay, procedures, response" data-testid="dis-treatment" /></F>
        <F label="Discharge summary" wide><textarea rows={3} value={d.summary} onChange={set('summary')} placeholder="Course in hospital and condition at discharge" data-testid="dis-summary" /></F>
        <F label="Discharge instructions" wide><textarea rows={3} value={d.instructions} onChange={set('instructions')} placeholder="Medicines, diet, activity, warning signs, when to return" data-testid="dis-instructions" /></F>
      </Section>
      <Section title="Final Bill Verification">
        <table className="evs-table" style={{ marginBottom: 8 }} data-testid="dis-charges"><thead><tr>{['Type', 'Description', 'Bill No.', 'Qty', 'Amount', 'Status'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{charges.map((c, i) => <tr key={i}><td>{c.type}</td><td>{c.name}</td><td>{c.no || '-'}</td><td>{c.qty}</td><td>{money(c.amount)}</td><td style={{ color: c.status === 'Paid' ? '#1d7a43' : '#c62828' }}>{c.status}</td></tr>)}
            {!charges.length && <tr><td colSpan={6} className="evs-none">No charge yet.</td></tr>}
            {['OPD', 'IPD'].map((t) => { const of = charges.filter((c) => c.type === t); return of.length > 0 && <tr key={t}><td colSpan={4} style={{ textAlign: 'right' }}><b>{t} total</b></td><td colSpan={2}><b data-testid={`dis-total-${t}`}>{money(Math.round(of.reduce((n, c) => n + c.amount, 0) * 100) / 100)}</b></td></tr>; })}</tbody></table>
        {bill && <p className={`evs-note ${bill.settled ? 'ok' : 'bad'}`} style={{ margin: '0 0 8px' }} data-testid="dis-billing">
          {bill.settled ? <><b>Paid.</b> Room and all other charges are settled in IPD Billing: {bill.nos}, {money(bill.net)}.</>
            : <><b>Not settled in IPD Billing.</b> {bill.nos}: {money(bill.net)} billed, {money(bill.due)} due.{bill.unbilled.length > 0 && <> Not billed yet: {bill.unbilled.join(', ')}.</>}</>}</p>}
        <div className="evs-grid3">
          <F label="Final bill amount (Rs.)"><input type="number" min={0} value={d.finalBill} onChange={set('finalBill')} placeholder={String(room)} data-testid="dis-bill" /></F>
          <F label="Bill status"><select value={d.billStatus} onChange={set('billStatus')} data-testid="dis-bill-status">{BILL_STATES.map((k) => <option key={k} disabled={k === 'Cleared' && !!bill?.owed}>{k}</option>)}</select></F>
          <F label="Bill note"><input value={d.billNote} onChange={set('billNote')} placeholder="Receipt no., TPA approval no." /></F>
        </div>
        <p className="evs-sub">The final bill amount is the IPD total. OPD charges are billed separately and listed here for checking. Amounts of billed charges include GST.</p>
      </Section>
      <div className="flex justify-end" style={{ marginBottom: 6 }}><Btn onClick={onSave} color="#2e7d32" testid="dis-save"><Save size={14} /><span>Save discharge details</span></Btn></div>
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
  const db = useDb(); const mounted = useMounted(); const sp = useSearchParams(); const user = useIpdUser();
  const [del, setDel] = useState<{ open: boolean; id: string; name: string } | null>(null); const [delErr, setDelErr] = useState('');
  const remove = () => { try { if (del!.open) deleteDischargeDraft(del!.id, user); else deleteOldDischarge(del!.id, user); toast.success(del!.open ? 'Discharge details deleted. The patient is still admitted.' : 'Discharge deleted.'); setDel(null); } catch (e) { setDelErr(errText(e)); } };
  const [admId, setAdmId] = useState(sp.get('adm') || ''); const [msg, setMsg] = useState<{ t: string; bad?: boolean } | null>(null); const [done, setDone] = useState('');
  const [tab, setTab] = useState('done');
  // Pending: patients whose details are saved (an admission starts with an empty draft). Discharges: newest first.
  const pending = db.admissions.filter((x) => x.status === 'Admitted' && x.dischargeDraft?.dischargeType).map((x) => ({ open: true, x, r: x.dischargeDraft as Row }));
  const discharges = [...db.dischargeRegs].sort((x, y) => `${y.dischargeDate}${y.dischargeTime}`.localeCompare(`${x.dischargeDate}${x.dischargeTime}`)).map((r) => ({ open: false, x: db.admissions.find((y) => y.id === r.admissionId), r }));
  const list: { open: boolean; x?: Row; r: Row }[] = tab === 'pending' ? pending : discharges;
  const pg = usePager(list);
  if (!mounted) return <div className="evs"><p className="evs-hint">Loading...</p></div>;
  const a = db.admissions.find((x) => x.id === admId && x.status === 'Admitted');
  const finished = db.admissions.find((x) => x.id === done);
  return (
    <IpdPage title="Discharge" testid="ipd-discharge" tabs={[['done', `DISCHARGES (${discharges.length})`], ['pending', `PENDING (${pending.length})`]]} tab={tab} onTab={(k) => { setTab(k); setAdmId(''); setMsg(null); setDone(''); }} info={<><Stat label="Admitted" value={db.admissions.filter((x) => x.status === 'Admitted').length} color="#d98a3a" /><Stat label="Discharged today" value={db.dischargeRegs.filter((r) => r.dischargeDate === nowParts().date).length} color="#1d7a43" /><Stat label="Beds to clean" value={db.beds.filter((b) => b.status === 'Cleaning').length} color="#2b9af3" /></>}>
      <div className="evs-bar" style={{ gap: 8 }}>
        <span className="flex items-center gap-2"><b>Admission No. <span style={{ color: '#c62828' }}>*</span></b><AdmissionPicker db={db} value={admId} onChange={(v) => { setAdmId(v); setMsg(null); setDone(''); }} status="Admitted" testid="dis-adm" /></span>
        <Link href="/ipd/discharge-cancellation" className="evs-link">Discharge cancellation</Link>
      </div>
      <Note msg={msg} testid="dis" />
      {finished && <p className="evs-note ok flex flex-wrap gap-4 items-center" data-testid="dis-done">{admissionNoOf(finished)}: {fullName(patientOf(db, finished.patientId))} discharged. Bed {finished.bedNumber} released for cleaning.
        <button type="button" className="evs-link" onClick={() => showSummary(finished.id, (m) => setMsg({ t: m, bad: true }))} data-testid="dis-summary-pdf">Discharge summary (PDF)</button><Link className="evs-link" href="/ipd/bed-status">Bed status</Link></p>}
      <div className="evs-panel" style={{ paddingTop: 10 }}>
        {a && <><AdmissionCard db={db} a={a} /><DischargeForm key={a.id} a={a} onMsg={setMsg} onSaved={() => { setTab('pending'); setAdmId(''); setMsg(null); window.scrollTo({ top: 0 }); }} onDone={(id) => { setTab('done'); setDone(id); setAdmId(''); setMsg(null); }} /></>}
        {!a && <Section title={tab === 'pending' ? 'Pending discharges' : 'Discharged patients'}>
          <table className="evs-table" data-testid="dis-list"><thead><tr>{['SN', 'Admission No.', 'Patient', 'Bed', 'Discharge Date', 'Type', 'Condition', 'Bill', 'Status', 'Action'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>{pg.rows.map(({ open, x, r }, i) => { const left = open ? dischargeBlockers(db, x!, emptyDraft(x)) : []; const id = String(x?.id || r.admissionId);
              const delBtn = <Btn small color="#c62828" title="Delete" onClick={() => { setDelErr(''); setDel({ open, id: open ? id : r.id, name: [admissionNoOf(x) || r.admissionNo, fullName(patientOf(db, x?.patientId || r.patientId))].filter(Boolean).join(' · ') || `the discharge of ${r.dischargeDate}, bed ${r.bedNumber}` }); }} testid={`dis-del-${open ? id : r.id}`}><Trash2 size={12} /><span>Delete</span></Btn>; return <tr key={open ? id : r.id}>
              <td>{pg.offset + i + 1}</td><td>{admissionNoOf(x) || r.admissionNo || '-'}</td><td>{fullName(patientOf(db, x?.patientId || r.patientId)) || '-'}</td><td>{x?.bedNumber || r.bedNumber || '-'}</td>
              <td style={{ whiteSpace: 'nowrap' }}>{open ? '-' : `${r.dischargeDate} ${r.dischargeTime}`}</td><td>{r.dischargeType}</td><td>{r.condition}</td>
              <td>{open && left.length && r.billStatus === 'Cleared' ? 'Pending' : r.billStatus}{r.finalBill !== undefined && r.finalBill !== '' ? ` · ${money(r.finalBill)}` : ''}</td>
              <td>{open ? <><b style={{ color: left.length ? '#c62828' : '#b26a00' }}>{left.length ? 'Pending' : 'Ready to discharge'}</b>{left.length > 0 && <div className="evs-sub">{left.join(', ')}</div>}</> : <b style={{ color: '#1d7a43' }}>Discharged</b>}</td>
              <td>{open ? <span className="inline-flex gap-1.5"><Btn small onClick={() => { setAdmId(id); setMsg(null); setDone(''); }} testid={`dis-open-${id}`}><span>Open</span></Btn>{delBtn}</span>
                : x ? <button type="button" className="evs-link" onClick={() => showSummary(id, (m) => setMsg({ t: m, bad: true }))}>PDF</button> : delBtn}</td></tr>; })}
              {!list.length && <tr><td colSpan={10} className="evs-none">{tab === 'pending' ? 'No pending discharge.' : 'No discharge yet.'}</td></tr>}</tbody></table>
          <div style={{ marginTop: 10 }}>{pg.pager}</div>
        </Section>}
        {del && <Dialog title={del.open ? 'Delete discharge details' : 'Delete discharge'} onClose={() => setDel(null)} testid="dis-del" width={460} center>
          <Note msg={delErr ? { t: delErr, bad: true } : null} testid="dis-del" />
          <p style={{ margin: '0 0 12px' }}>{del.open ? <>Delete the saved discharge details of <b>{del.name}</b>? The patient stays admitted; the bed and the bills do not change.</> : <>Delete <b>{del.name}</b> from the discharge list?</>}</p>
          <div className="flex justify-end gap-2"><Btn color="#6b7480" onClick={() => setDel(null)}><span>Cancel</span></Btn><Btn color="#c62828" onClick={remove} testid="dis-del-yes"><Trash2 size={13} /><span>Delete</span></Btn></div>
        </Dialog>}
      </div>
    </IpdPage>
  );
}
