"use client";

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, ClipboardCheck, Download, Eye, FileText, FlaskConical, Pencil, Plus, Printer, Trash2 } from 'lucide-react';
import { useAuthStore } from '@/lib/store';
import { useDb, getDb, DbError, type Row } from '@/data/db';
import { dateTimeOf, fullName, patientOf, staffName } from '@/data/receptionActions';
import { todayStr } from '@/data/slots';
import { FOOD, ROUTES, approvePrescription, blankLine, calcQuantity, cancelPrescription, completeConsultation, dispatchApproved, ensureDraft, newDraft, reviseApproved, saveDraft, stockFor, type Dx, type RxLine } from '@/data/consultation';
import { FREQUENCIES } from '@/data/clinical';
import { buildPrescriptionPdf, downloadPdf, printPdf, viewPdf } from '@/data/prescriptionPdf';
import { Alert, Field, Pill, btnGhost, btnPrimary, inputCls } from '@/features/reception/parts';

const card = 'bg-dark-secondary border border-gray-800 rounded-2xl';
const errText = (e: unknown) => (e instanceof DbError ? e.message : e instanceof Error ? e.message : 'Something went wrong. Please try again.');
const STATUS_TONE = (s: string) => (['CONSULTATION_COMPLETED', 'DISPENSED', 'Dispensed', 'Generated'].includes(s) ? 'Completed' : ['IN_CONSULTATION', 'EXAMINATION_COMPLETED', 'DIAGNOSIS_COMPLETED', 'Approved'].includes(s) ? 'In consultation' : ['Cancelled'].includes(s) ? 'Cancelled' : ['None'].includes(s) ? 'Registered' : 'Checked-in');


// ================================================================= step 1


// ================================================================= step 3
export function PrescriptionStep({ enc, rx, readOnly, wantNew, showNew = true, onOrder, onApproved }: { enc: Row; rx?: Row; readOnly: boolean; wantNew?: boolean; showNew?: boolean; onOrder: () => void; onApproved: (m: string) => void }) {
  const db = useDb();
  const created = useRef(false); const asked = useRef(false);
  useEffect(() => { if (!rx && !readOnly && enc.diagnosisSavedAt && !created.current) { created.current = true; try { ensureDraft(enc.id); } catch { /* shown by the empty state below */ } } }, [rx, readOnly, enc.id, enc.diagnosisSavedAt]);
  // Arrived through "Create Prescription": start a fresh draft instead of showing the previous prescription.
  useEffect(() => { if (wantNew && rx && rx.status !== 'Draft' && !readOnly && enc.diagnosisSavedAt && !asked.current) { asked.current = true; try { newDraft(enc.id); } catch { /* the approved view stays */ } } }, [wantNew, rx?.id, rx?.status, readOnly, enc.id, enc.diagnosisSavedAt]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!rx) return <div className={`${card} p-8 text-center text-sm text-gray-500`}>{readOnly ? 'No prescription was written for this consultation.' : 'Preparing the prescription draft...'}</div>;
  return rx.status === 'Draft' && !readOnly ? <DraftEditor key={rx.id} enc={enc} rx={rx} onOrder={onOrder} onApproved={onApproved} /> : <ApprovedView enc={enc} rx={rx} db={db} readOnly={readOnly} showNew={showNew} onRetryDone={onApproved} />;
}

function DraftEditor({ enc, rx, onOrder, onApproved }: { enc: Row; rx: Row; onOrder: () => void; onApproved: (m: string) => void }) {
  const db = useDb();
  const [items, setItems] = useState<(RxLine & { _manual?: boolean })[]>(rx.items?.length ? rx.items : [blankLine()]);
  const [advice, setAdvice] = useState(rx.advice || ''); const [inv, setInv] = useState(rx.investigationAdvice || ''); const [follow, setFollow] = useState(rx.followUpDate || '');
  const [confirm, setConfirm] = useState(false); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [saved, setSaved] = useState('');
  const dirty = useRef(false); const t = todayStr();
  const touch = () => { dirty.current = true; setSaved(''); };
  const setLine = (i: number, k: keyof RxLine, val: string) => { touch(); setItems((x) => x.map((l, j) => { if (j !== i) return l; const n = { ...l, [k]: val } as RxLine & { _manual?: boolean }; if (k === 'quantity') n._manual = true; if (!n._manual && ['dosage', 'frequency', 'duration'].includes(k)) { const q = calcQuantity(n); n.quantity = q ?? ''; } return n; })); };
  const pickMedicine = (i: number, name: string) => { const s = db.medicineStock.find((m) => m.name.toLowerCase() === name.trim().toLowerCase()); setItems((x) => x.map((l, j) => (j === i ? { ...l, medicine: name, ...(s ? { generic: s.generic || l.generic, strength: s.strength || l.strength } : {}) } : l))); touch(); };
  const payload = () => ({ items: items.map(({ _manual, ...l }) => l as RxLine), advice, investigationAdvice: inv, followUpDate: follow });
  const doSave = (quiet = false) => { try { saveDraft(rx.id, payload()); dirty.current = false; if (!quiet) setSaved('Draft saved'); return true; } catch (x) { if (!quiet) setErr(errText(x)); return false; } };
  useEffect(() => { const timer = setInterval(() => { if (dirty.current) doSave(true); }, 4000); return () => clearInterval(timer); }); // eslint-disable-line react-hooks/exhaustive-deps

  const approve = async () => {
    setErr(''); setBusy(true);
    try {
      if (!doSave()) return;
      const approved = approvePrescription(rx.id, confirm, useAuthStore.getState().user);
      try {
        const pdf = await buildPrescriptionPdf(getDb(), approved, 'a4');
        dispatchApproved(approved.id, { dataUrl: pdf.dataUrl, fileName: pdf.fileName, size: pdf.size });
        onApproved(`Prescription ${approved.rxNo} approved. The PDF was generated, attached to the patient record and sent to the pharmacy.`);
      } catch (x) { setErr(`Prescription ${approved.rxNo} is approved, but the PDF step failed: ${errText(x)} Use "Generate PDF and send to pharmacy" to retry.`); onApproved(`Prescription ${approved.rxNo} approved.`); }
    } catch (x) { setErr(errText(x)); } finally { setBusy(false); }
  };

  return (
    <div className={`${card} p-6 space-y-5`} data-testid="rx-editor">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-semibold text-white">Create prescription <span className="text-xs font-medium text-amber-600 ml-2 px-2 py-0.5 rounded bg-amber-50 border border-amber-200">Draft</span></h2>
        <p className="text-sm text-gray-500">Prepared from this consultation. Nothing is final until you review and approve it.</p></div>
        <button type="button" onClick={onOrder} className={btnGhost} data-testid="rx-order-test"><FlaskConical size={15} /> Order lab / radiology test</button></div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">{[['Patient', fullName(patientOf(db, enc.patientId))], ['UHID', patientOf(db, enc.patientId)?.uhid], ['Doctor', staffName(db, enc.doctorId)], ['Encounter', enc.encounterNo], ['Date', new Date().toLocaleDateString('en-GB')], ['Diagnosis', rx.diagnosis]].map(([k, val]) => <div key={String(k)} className={k === 'Diagnosis' ? 'col-span-2' : ''}><p className="text-[11px] text-gray-500">{k}</p><p className="text-white" data-testid={`rx-${String(k).toLowerCase()}`}>{val || '-'}</p></div>)}</div>

      <datalist id="med-list">{db.medicineStock.map((m) => <option key={m.id} value={m.name} />)}</datalist>
      <div className="space-y-3">
        <p className="text-sm font-medium text-gray-300">Medicines</p>
        {items.map((l, i) => { const s = l.medicine ? stockFor(db, l) : undefined; return (
          <div key={i} className="p-3 rounded-xl bg-[#f4f6f7] space-y-2" data-testid="rx-line">
            <div className="grid grid-cols-12 gap-2">
              <input list="med-list" value={l.medicine} onChange={(e) => pickMedicine(i, e.target.value)} placeholder="Medicine name" className={`${inputCls} col-span-12 md:col-span-4`} data-testid="rx-medicine" />
              <input value={l.generic} onChange={(e) => setLine(i, 'generic', e.target.value)} placeholder="Generic name" className={`${inputCls} col-span-6 md:col-span-3`} data-testid="rx-generic" />
              <input value={l.strength} onChange={(e) => setLine(i, 'strength', e.target.value)} placeholder="Strength" className={`${inputCls} col-span-6 md:col-span-2`} data-testid="rx-strength" />
              <input value={l.dosage} onChange={(e) => setLine(i, 'dosage', e.target.value)} placeholder="Dosage, e.g. 1 tablet" className={`${inputCls} col-span-6 md:col-span-3`} data-testid="rx-dosage" />
              <select value={l.route} onChange={(e) => setLine(i, 'route', e.target.value)} className={`${inputCls} col-span-6 md:col-span-2`} data-testid="rx-route">{ROUTES.map((r) => <option key={r}>{r}</option>)}</select>
              <select value={l.frequency} onChange={(e) => setLine(i, 'frequency', e.target.value)} className={`${inputCls} col-span-6 md:col-span-3`} data-testid="rx-frequency"><option value="">How often</option>{FREQUENCIES.map((f) => <option key={f}>{f}</option>)}</select>
              <input type="number" min={1} value={l.duration} onChange={(e) => setLine(i, 'duration', e.target.value)} placeholder="Days" className={`${inputCls} col-span-3 md:col-span-1`} data-testid="rx-days" />
              <input type="number" min={1} value={l.quantity} onChange={(e) => setLine(i, 'quantity', e.target.value)} placeholder="Qty" className={`${inputCls} col-span-3 md:col-span-2`} data-testid="rx-qty" title="Worked out from dosage, frequency and days. You can change it." />
              <select value={l.food} onChange={(e) => setLine(i, 'food', e.target.value)} className={`${inputCls} col-span-6 md:col-span-2`} data-testid="rx-food">{FOOD.map((f) => <option key={f} value={f}>{f || 'Food: any'}</option>)}</select>
              <input value={l.refills} onChange={(e) => setLine(i, 'refills', e.target.value)} placeholder="Refills" className={`${inputCls} col-span-6 md:col-span-1`} />
              <input value={l.notes} onChange={(e) => setLine(i, 'notes', e.target.value)} placeholder="Special instructions" className={`${inputCls} col-span-10 md:col-span-9`} />
              <button type="button" onClick={() => { touch(); setItems((x) => (x.length > 1 ? x.filter((_, j) => j !== i) : [blankLine()])); }} className="col-span-2 md:col-span-1 text-gray-400 hover:text-red-500 flex items-center justify-center" aria-label="Remove medicine"><Trash2 size={15} /></button>
            </div>
            {l.medicine && <p className="text-[11px] text-gray-500">{s ? <>Pharmacy stock: <b className={Number(s.stock) > 0 ? 'text-emerald-600' : 'text-red-500'}>{s.stock}</b> · Rs. {s.unitPrice} each</> : 'Not in the pharmacy stock list. The pharmacy may mark it unavailable.'}{!l._manual && calcQuantity(l) ? ` · quantity worked out as ${calcQuantity(l)}` : ''}</p>}
          </div>); })}
        <button type="button" onClick={() => { touch(); setItems((x) => [...x, blankLine()]); }} className={btnGhost} data-testid="rx-add"><Plus size={15} /> Add medicine</button>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Advice for the patient" half={false}><textarea rows={2} value={advice} onChange={(e) => { touch(); setAdvice(e.target.value); }} className={inputCls} data-testid="rx-advice" /></Field>
        <Field label="Investigation advice" half={false}><textarea rows={2} value={inv} onChange={(e) => { touch(); setInv(e.target.value); }} className={inputCls} placeholder="Tests to do before the next visit" data-testid="rx-inv" /></Field>
        <Field label="Follow-up date"><input type="date" min={new Date(Date.parse(`${t}T00:00:00`) + 86400000).toISOString().slice(0, 10)} value={follow} onChange={(e) => { touch(); setFollow(e.target.value); }} className={inputCls} data-testid="rx-followup" /></Field>
      </div>
      <label className="flex items-start gap-2 text-sm text-gray-300 p-3 rounded-xl border border-gray-700"><input type="checkbox" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} className="mt-0.5" data-testid="rx-confirm" />I have reviewed every medicine, dosage and quantity and I approve this prescription. My digital signature will be added.</label>
      {err && <p className="text-sm text-red-500 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2" role="alert" data-testid="step-error">{err}</p>}
      <div className="flex flex-wrap items-center justify-end gap-3">{saved && <span className="text-xs text-emerald-600" data-testid="draft-saved">{saved}</span>}
        <button type="button" onClick={() => doSave()} className={btnGhost} data-testid="rx-save-draft">Save draft</button>
        <button type="button" disabled={busy} onClick={approve} className={btnPrimary} data-testid="rx-approve"><ClipboardCheck size={16} /> {busy ? 'Approving...' : 'Approve and sign'}</button></div>
    </div>
  );
}

function ApprovedView({ enc, rx, db, readOnly, showNew = true, onRetryDone }: { enc: Row; rx: Row; db: ReturnType<typeof useDb>; readOnly: boolean; showNew?: boolean; onRetryDone: (m: string) => void }) {
  const [err, setErr] = useState(''); const [reason, setReason] = useState(''); const [cancelling, setCancelling] = useState(false); const [busy, setBusy] = useState(false);
  const retry = async () => { setErr(''); setBusy(true); try { const pdf = await buildPrescriptionPdf(getDb(), getDb().prescriptions.find((r) => r.id === rx.id)!, 'a4'); dispatchApproved(rx.id, { dataUrl: pdf.dataUrl, fileName: pdf.fileName, size: pdf.size }); onRetryDone('PDF generated and the prescription was sent to the pharmacy.'); } catch (x) { setErr(errText(x)); } finally { setBusy(false); } };
  const cancel = () => { setErr(''); try { cancelPrescription(rx.id, reason); setCancelling(false); } catch (x) { setErr(errText(x)); } };
  return (
    <div className={`${card} p-6 space-y-4`} data-testid="rx-approved">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-semibold text-white">Prescription {rx.rxNo || ''} <Pill value={STATUS_TONE(rx.status)} label={rx.status} /></h2>
        <p className="text-sm text-gray-500">{rx.status === 'Cancelled' ? `Cancelled: ${rx.cancelReason || ''}` : `Approved and signed by ${rx.signedBy} on ${dateTimeOf(rx.approvedAt)}.`}</p></div>
        {rx.status === 'Approved' && !readOnly && <button type="button" onClick={retry} disabled={busy} className={btnPrimary} data-testid="rx-retry">{busy ? 'Working...' : 'Generate PDF and send to pharmacy'}</button>}</div>
      <p className="text-sm"><b className="text-white">Diagnosis:</b> <span className="text-gray-400">{rx.diagnosis}</span></p>
      <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left">{['Medicine', 'Dosage', 'Route', 'How often', 'Days', 'Qty', 'Instructions'].map((h) => <th key={h} className="px-3 py-2">{h}</th>)}</tr></thead>
        <tbody>{(rx.items || []).map((m: any, i: number) => <tr key={i} className="border-b border-gray-800"><td className="px-3 py-2 text-white">{m.medicine}{m.strength ? ` ${m.strength}` : ''}{m.generic ? <span className="block text-[11px] text-gray-400">{m.generic}</span> : null}</td><td className="px-3 py-2">{m.dosage}</td><td className="px-3 py-2">{m.route}</td><td className="px-3 py-2">{m.frequency}</td><td className="px-3 py-2">{m.duration}</td><td className="px-3 py-2">{m.quantity}</td><td className="px-3 py-2">{[m.food, m.notes].filter(Boolean).join(', ') || '-'}</td></tr>)}</tbody></table></div>
      {rx.advice && <p className="text-sm text-gray-500"><b className="text-white">Advice:</b> {rx.advice}</p>}{rx.followUpDate && <p className="text-sm text-gray-500"><b className="text-white">Follow-up:</b> {rx.followUpDate}</p>}
      {err && <p className="text-sm text-red-500 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2" role="alert" data-testid="step-error">{err}</p>}
      {rx.status !== 'Cancelled' && !readOnly && (cancelling ? <div className="flex flex-wrap gap-2 items-center"><input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason for cancelling" className={`${inputCls} !w-72`} data-testid="cancel-reason" /><button type="button" onClick={cancel} className={btnPrimary} data-testid="cancel-confirm">Confirm cancel</button><button type="button" onClick={() => setCancelling(false)} className={btnGhost}>Keep</button></div>
        : <button type="button" onClick={() => setCancelling(true)} className="text-xs text-red-500 underline" data-testid="cancel-rx">Cancel this prescription</button>)}
      {rx.status !== 'Cancelled' && !readOnly && <button type="button" onClick={() => { setErr(''); try { reviseApproved(rx.id); } catch (x) { setErr(errText(x)); } }} className={btnGhost} data-testid="rx-edit"><Pencil size={15} /> Edit this prescription</button>}
      {showNew && rx.status !== 'Cancelled' && !readOnly && <button type="button" onClick={() => { try { newDraft(enc.id, rx.id); } catch (x) { setErr(errText(x)); } }} className={btnGhost} data-testid="rx-another"><Plus size={15} /> Write another prescription</button>}
      {showNew && rx.status === 'Cancelled' && !readOnly && <p className="text-sm text-gray-500">To prescribe again, open this step once more: a new draft is prepared from the diagnosis.</p>}
      {showNew && rx.status === 'Cancelled' && !readOnly && <button type="button" onClick={() => { try { ensureDraft(enc.id); } catch (x) { setErr(errText(x)); } }} className={btnGhost}>Write a new prescription</button>}
    </div>
  );
}

// ================================================================= step 4
export function PharmacyStep({ enc, rx, order }: { enc: Row; rx?: Row; order?: Row }) {
  const [err, setErr] = useState(''); const [busy, setBusy] = useState('');
  if (!rx || rx.status === 'Draft') return <div className={`${card} p-8 text-center text-sm text-gray-500`}>Approve the prescription first. The PDF and the pharmacy order are created after approval.</div>;
  const compact = async () => { setBusy('compact'); setErr(''); try { const p = await buildPrescriptionPdf(getDb(), rx, 'compact'); viewPdf(p.dataUrl); } catch (x) { setErr(errText(x)); } finally { setBusy(''); } };
  const hasPdf = !!rx.pdfData;
  return (
    <div className="space-y-5" data-testid="pharmacy-step">
      <section className={`${card} p-6 space-y-3`}>
        <h2 className="text-lg font-semibold text-white flex items-center gap-2"><FileText size={18} className="text-blue-500" />Prescription PDF</h2>
        {hasPdf ? (<><p className="text-sm text-gray-500">{rx.pdfFileName} · {Math.max(1, Math.round(Number(rx.pdfSize) / 1024))} KB · generated {dateTimeOf(rx.pdfGeneratedAt)}. A copy is attached to the patient record.</p>
          <div className="flex flex-wrap gap-2"><button type="button" onClick={() => viewPdf(rx.pdfData)} className={btnPrimary} data-testid="pdf-view"><Eye size={15} /> View PDF</button><button type="button" onClick={() => downloadPdf(rx.pdfData, rx.pdfFileName)} className={btnGhost} data-testid="pdf-download"><Download size={15} /> Download PDF</button><button type="button" onClick={() => printPdf(rx.pdfData)} className={btnGhost} data-testid="pdf-print"><Printer size={15} /> Print</button><button type="button" disabled={busy === 'compact'} onClick={compact} className={btnGhost}>Compact (80 mm) print format</button></div></>) : <p className="text-sm text-gray-500">The PDF has not been generated yet. Go back to the Prescription step and use "Generate PDF and send to pharmacy".</p>}
        {err && <p className="text-sm text-red-500" role="alert">{err}</p>}
      </section>
      <section className={`${card} p-6`} data-testid="pharmacy-status">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3"><h2 className="text-lg font-semibold text-white">Pharmacy</h2>{order ? <Pill value={STATUS_TONE(order.status)} label={order.status} /> : <span className="text-sm text-gray-500">Not sent yet</span>}</div>
        {order ? (<><p className="text-sm text-gray-500 mb-3">Sent {dateTimeOf(order.sentAt)}{order.billNo ? ` · Bill ${order.billNo}: Rs. ${order.billAmount}` : ''}. The pharmacy verifies stock and dispenses; the status updates here by itself. <Link href="/prescriptions/history" className="underline" data-testid="open-rx-history">Open prescription history</Link></p>
          <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left">{['Medicine', 'Prescribed', 'Dispensed', 'Status'].map((h) => <th key={h} className="px-3 py-2">{h}</th>)}</tr></thead>
            <tbody>{order.lines.map((l: any, i: number) => <tr key={i} className="border-b border-gray-800"><td className="px-3 py-2 text-white">{l.medicine}</td><td className="px-3 py-2">{l.prescribedQty}</td><td className="px-3 py-2">{l.dispensedQty}</td><td className="px-3 py-2"><Pill value={l.status === 'Dispensed' ? 'Completed' : l.status === 'Unavailable' ? 'Cancelled' : 'Checked-in'} label={l.status === 'Pending' ? 'Waiting' : l.status} />{l.note && <span className="block text-[11px] text-gray-400">{l.note}</span>}</td></tr>)}</tbody></table></div></>) : <p className="text-sm text-gray-500">Once the PDF is generated the prescription goes to the pharmacy automatically.</p>}
      </section>
      <section className={`${card} p-6 flex flex-wrap items-center justify-between gap-3`}><div><h3 className="text-sm font-semibold text-white">Patient prescription copy</h3><p className="text-sm text-gray-500">{rx.pdfData ? 'Available in the patient\'s Prescription history and Documents.' : 'Will be attached when the PDF is generated.'}</p></div>
        <Link href={`/front-office/profile/${enc.patientId}`} className={btnGhost}>Open patient record</Link></section>
    </div>
  );
}

// ================================================================= step 5
export function CompleteStep({ enc, rx, order, readOnly, onDone }: { enc: Row; rx?: Row; order?: Row; readOnly: boolean; onDone: () => void }) {
  const [notes, setNotes] = useState(enc.summaryNotes || enc.clinicalNotes || ''); const [follow, setFollow] = useState(enc.followUpDate || rx?.followUpDate || ''); const [confirm, setConfirm] = useState(false); const [err, setErr] = useState('');
  const draft = rx?.status === 'Draft';
  const finish = () => { setErr(''); if (!confirm) return setErr('Tick the box to confirm that you want to complete this consultation'); try { completeConsultation(enc.id, { summaryNotes: notes, followUpDate: follow }); onDone(); } catch (x) { setErr(errText(x)); } };
  const row = (ok: boolean, label: string, detail: string) => <li className="flex items-center gap-2 text-sm"><span className={ok ? 'text-emerald-600' : 'text-gray-400'}>{ok ? <CheckCircle2 size={16} /> : <span className="inline-block w-4 h-4 rounded-full border border-gray-400" />}</span><span className="text-white">{label}</span><span className="text-gray-500">{detail}</span></li>;
  return (
    <div className={`${card} p-6 space-y-4`} data-testid="complete-step">
      <div><h2 className="text-lg font-semibold text-white">Complete consultation</h2><p className="text-sm text-gray-500">Completing is your decision. A prescription alone never completes the visit.</p></div>
      <ul className="space-y-2">{row(!!enc.examinationSavedAt, 'Examination', enc.examinationSavedAt ? 'saved' : 'not saved')}{row(!!enc.diagnosisSavedAt, 'Diagnosis', enc.diagnosisSavedAt ? (enc.diagnoses || []).map((d: Dx) => d.name).join(', ') : 'not saved')}
        {row(!!rx && rx.status !== 'Draft' && rx.status !== 'Cancelled', 'Prescription', rx ? `${rx.rxNo || 'draft'} · ${rx.status}` : 'none written (allowed)')}{row(!!order && order.status === 'Dispensed', 'Pharmacy', order ? order.status : 'not sent')}</ul>
      {draft && <Alert kind="warn">There is an unapproved prescription draft. Approve it, or cancel the draft, before completing.</Alert>}
      <div className="grid grid-cols-2 gap-4"><Field label="Consultation summary" half={false}><textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} disabled={readOnly} className={inputCls} data-testid="summary-notes" /></Field>
        <Field label="Follow-up date"><input type="date" value={follow} onChange={(e) => setFollow(e.target.value)} disabled={readOnly} className={inputCls} data-testid="complete-followup" /></Field></div>
      {!readOnly && <label className="flex items-center gap-2 text-sm text-gray-300"><input type="checkbox" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} data-testid="complete-confirm" />I confirm that this consultation is finished.</label>}
      {err && <p className="text-sm text-red-500 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2" role="alert" data-testid="step-error">{err}</p>}
      {!readOnly && <div className="flex justify-end"><button type="button" onClick={finish} className={btnPrimary} data-testid="complete-save">Complete consultation</button></div>}
      {enc.status === 'CONSULTATION_COMPLETED' && <Alert kind="ok">Completed on {dateTimeOf(enc.completedAt)}.</Alert>}
    </div>
  );
}
