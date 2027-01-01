"use client";

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Eraser, Pencil, Plus, Printer, Save, Send, Trash2, FlaskConical } from 'lucide-react';
import { useDb, getDb, DbError, type Row } from '@/data/db';
import { ageOf, dateTimeOf, doctorsOf, fullName, staffName } from '@/data/receptionActions';
import { todayStr } from '@/data/slots';
import { ADVICE_FLAGS, FOOD, ROUTES, approvePrescription, blankLine, calcQuantity, diagnosisText, dispatchApproved, ensureDraft, newDraft, discardDraft, isNurseUser, prescriptionOfEncounter, removeCertificate, saveAdvice, saveCertificate, saveDraft, sendForApproval, stockFor, takeBackFromApproval, waitsForDoctor, type Certificate, type RxLine } from '@/data/consultation';
import { FREQUENCIES, LAB_TESTS, RADIOLOGY_TESTS } from '@/data/clinical';
import { createRequest } from '@/data/diagnostics';
import { buildPrescriptionPdf } from '@/data/prescriptionPdf';
import { buildCertificatePdf } from '@/data/patientPdf';
import PdfViewerDialog from '@/features/reception/PdfViewerDialog';
import { PrescriptionStep } from '@/features/consultation/ConsultationWorkspace';
import { SearchSelect, type Opt } from '@/features/consultation/SearchSelect';
import { Dialog } from '@/features/ipd/parts';
import { useAuthStore } from '@/lib/store';

const errText = (e: unknown) => (e instanceof DbError ? e.message : e instanceof Error ? e.message : 'Something went wrong. Please try again.');
const dmy = (d?: string) => (d ? String(d).slice(0, 10).split('-').reverse().join('/') : '');
interface P { enc: Row; patient: Row; readOnly: boolean; notify: (m: string, bad?: boolean) => void; doctorName: string }
const F = ({ label, children, className = '' }: { label: string; children: React.ReactNode; className?: string }) => <label className={`evs-f2 ${className}`}><span>{label}</span><div>{children}</div></label>;
const IconBtns = ({ onAdd, onClear, addTitle = 'Add', testId }: { onAdd: () => void; onClear: () => void; addTitle?: string; testId: string }) => <span className="flex gap-1.5"><button type="button" className="ecl-ibtn" style={{ width: 36, height: 28 }} onClick={onAdd} title={addTitle} data-testid={`${testId}-add`}><Plus size={16} /></button><button type="button" className="ecl-ibtn" style={{ width: 36, height: 28 }} onClick={onClear} title="Clear" data-testid={`${testId}-clear`}><Eraser size={16} /></button></span>;
const UNITS = ['tablet', 'capsule', 'sachet', 'puff', 'ml', 'drop', 'unit'];
/** '' for an empty value (the seed uses '-' for no strength). */
const clean = (v: unknown) => { const s = String(v ?? '').trim(); return s === '-' ? '' : s; };
/** Usual dose unit and route from the medicine's name / form ('' = keep what is chosen). */
const unitOf = (s: string) => { const t = s.toLowerCase(); if (/cap/.test(t)) return 'capsule'; if (/tab/.test(t)) return 'tablet'; if (/sachet/.test(t)) return 'sachet'; if (/syrup|suspension|solution|\binj|injection|vial|infusion/.test(t)) return 'ml'; if (/drop/.test(t)) return 'drop'; if (/inhaler|puff|rotacap/.test(t)) return 'puff'; return ''; };
const routeOf = (s: string) => { const t = s.toLowerCase(); if (/\biv\b|infusion|vial/.test(t)) return 'Injection (IV)'; if (/\binj|injection|ampoule/.test(t)) return 'Injection (IM)'; if (/eye drop/.test(t)) return 'Eye drops'; if (/ear drop/.test(t)) return 'Ear drops'; if (/nasal/.test(t)) return 'Nasal'; if (/cream|ointment|gel|lotion/.test(t)) return 'Topical'; if (/inhaler|rotacap|respule/.test(t)) return 'Inhalation'; if (/tab|cap|syrup|suspension|sachet/.test(t)) return 'Oral'; return ''; };
const DUR = [['Day', 1], ['Week', 7], ['Month', 30]] as const;

// ---------------------------------------------------------------- prescription medicine (eClinic form + grid)
/** `direct`: the medicine form opens before a diagnosis is saved. `onTyping`: the page has its own send button for the nurse, and is told while a medicine in the form is not in the list yet. */
export function RxPanel({ enc, readOnly, notify, onOrder, adviceTextOnly, direct, onTyping }: P & { onOrder?: () => void; adviceTextOnly?: boolean; direct?: boolean; onTyping?: (typing: boolean) => void }) {
  const ready = direct || !!enc.diagnosisSavedAt;
  const db = useDb(); const rx = prescriptionOfEncounter(db, enc.id);
  const asked = useRef(false);
  useEffect(() => { if (rx) asked.current = false; if (!rx && !readOnly && ready && !asked.current) { asked.current = true; try { ensureDraft(enc.id); } catch { /* shown below */ } } }, [rx, readOnly, enc.id, ready]);
  if (!ready) return <p className="evs-hint">Save the diagnosis first. The prescription is prepared from it.</p>;
  if (!rx) return <p className="evs-hint">{readOnly ? 'No prescription was written in this visit.' : 'Preparing the prescription...'}</p>;
  // every prescription of this visit: the open draft on top, then the approved and cancelled ones, each with its own Edit and Cancel
  const mine = db.prescriptions.filter((r) => r.encounterId === enc.id).sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
  const draft = mine.find((r) => r.status === 'Draft'); const done = mine.filter((r) => r.status !== 'Draft').reverse(); const lastLive = done.find((r) => r.status !== 'Cancelled');
  return (<div data-testid="rx-panel">
    {draft && <RxDraft key={draft.id} enc={enc} rx={draft} readOnly={readOnly} notify={notify} onOrder={onOrder} adviceTextOnly={adviceTextOnly} onTyping={onTyping} />}
    {done.length > 0 && <>{draft && <h3 style={{ marginTop: 18 }}>Prescriptions of this visit</h3>}
      {done.map((r) => <div key={r.id} className="evs-light" style={{ marginTop: 10 }} data-testid="rx-card"><PrescriptionStep enc={enc} rx={r} readOnly={readOnly} showNew={false} onOrder={onOrder ?? (() => {})} onApproved={(m) => notify(m)} /></div>)}</>}
    {!draft && !readOnly && <div style={{ marginTop: 12 }}><button type="button" className="ecl-ibtn evs-save" onClick={() => { try { newDraft(enc.id, lastLive?.id); } catch (e) { notify(errText(e), true); } }} data-testid="rx-another"><Plus size={15} /><span>Write another prescription</span></button></div>}
  </div>);
}

/** Signs the draft, makes its PDF and sends it to the pharmacy. */
async function signAndSend(rxId: string, confirmed: boolean, user: Parameters<typeof approvePrescription>[2], notify: P['notify']) {
  const approved = approvePrescription(rxId, confirmed, user);
  try { const pdf = await buildPrescriptionPdf(getDb(), approved, 'a4'); dispatchApproved(approved.id, { dataUrl: pdf.dataUrl, fileName: pdf.fileName, size: pdf.size }); notify(`Prescription ${approved.rxNo} approved. The PDF was generated, attached to the patient record and sent to the pharmacy.`); }
  catch (x) { notify(`Prescription ${approved.rxNo} is approved, but the PDF step failed: ${errText(x)} Open the Consultation tab to retry.`, true); }
}

/** The doctor reads the medicines a nurse prepared and approves them with one click, or opens them for a change. */
export function ApproveRxDialog({ rx, patient, onClose, onEdit, onApproved }: { rx: Row; patient?: Row; onClose: () => void; onEdit: () => void; onApproved: (m: string) => void }) {
  const user = useAuthStore((s) => s.user); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const approve = async () => { setBusy(true); setErr(''); try { await signAndSend(rx.id, true, user, (m, bad) => (bad ? setErr(m) : onApproved(m))); } catch (x) { setErr(errText(x)); } finally { setBusy(false); } };
  return (
    <Dialog title="Approve Prescription" onClose={onClose} testid="rx-approve-dialog" width={760} center>
      {err && <p className="evs-note bad" role="alert" style={{ margin: '0 0 8px' }}>{err}</p>}
      <p style={{ fontSize: 13, margin: '0 0 4px' }}><b>{fullName(patient)}</b> <span className="evs-sub">{patient?.uhid} · {patient ? `${ageOf(patient.dob)} / ${patient.gender}` : ''}</span></p>
      <p className="evs-sub" style={{ margin: '0 0 8px' }}>Diagnosis: {rx.diagnosis || '-'} · Prepared by {rx.sentForApprovalBy || 'the nurse'}, {dateTimeOf(rx.sentForApprovalAt)}</p>
      <div style={{ overflowX: 'auto' }}><table className="evs-table" data-testid="rx-approve-items"><thead><tr>{['SN', 'Medicine', 'Dosage', 'Frequency', 'Duration', 'Route', 'Total Qty'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{(rx.items || []).filter((l: RxLine) => l.medicine).map((l: RxLine, i: number) => <tr key={i}><td>{i + 1}</td><td><b>{l.medicine}</b>{l.strength ? ` ${l.strength}` : ''}{(l.food || l.notes) && <div className="evs-sub">{[l.food, l.notes].filter(Boolean).join(' · ')}</div>}</td><td>{l.dosage}</td><td>{l.frequency}</td><td>{l.duration} day(s)</td><td>{l.route}</td><td>{l.quantity}</td></tr>)}</tbody></table></div>
      {rx.status === 'Draft' && <div className="evs-approve"><span>By approving, I confirm that I have reviewed every medicine, dosage and quantity. My digital signature will be added.</span>
        <button type="button" className="ecl-ibtn evs-save" style={{ background: '#6b7480' }} disabled={busy} onClick={onEdit} data-testid="rx-approve-edit"><Pencil size={15} /><span>Edit</span></button>
        <button type="button" className="ecl-ibtn evs-save" disabled={busy} onClick={approve} data-testid="rx-approve-now"><Save size={15} /><span>{busy ? 'Approving...' : 'Approve and sign'}</span></button></div>}
    </Dialog>
  );
}

/** A list that also offers the saved value when it is not one of the usual choices. */
const withSaved = (list: string[], v: string) => (v && !list.includes(v) ? [v, ...list] : list);
const blankForm = { medicine: '', dose: '', unit: 'tablet', frequency: '', days: '', durUnit: 'Day', food: '', route: 'Oral', notes: '' };
function RxDraft({ enc, rx, readOnly: closed, notify, onOrder, adviceTextOnly, onTyping }: { enc: Row; rx: Row; readOnly: boolean; notify: (m: string, bad?: boolean) => void; onOrder?: () => void; adviceTextOnly?: boolean; onTyping?: (typing: boolean) => void }) {
  const db = useDb(); const items: RxLine[] = (rx.items || []).filter((l: RxLine) => l.medicine);
  const user = useAuthStore((s) => s.user); const nurse = isNurseUser(user); const waiting = waitsForDoctor(rx);
  const readOnly = closed || (nurse && waiting); // what the doctor is reading does not change under them
  const [edit, setEdit] = useState<number | null>(null); // the medicine being changed in the form
  const [f, setF] = useState({ ...blankForm }); const [confirm, setConfirm] = useState(false); const [busy, setBusy] = useState(false);
  const [newMed, setNewMed] = useState<string | null>(null);
  const [showAdvice, setShowAdvice] = useState(!!(enc.adviceText || enc.followUpDate || (enc.adviceFlags || []).length));
  const set = (k: keyof typeof blankForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  const persist = (next: RxLine[], ok: string) => { try { saveDraft(rx.id, { items: next.length ? next : [blankLine()], advice: rx.advice || '', investigationAdvice: rx.investigationAdvice || '', followUpDate: rx.followUpDate || '' }); if (ok) notify(ok); return true; } catch (e) { notify(errText(e), true); return false; } };
  const typing = edit !== null || !!f.medicine;
  useEffect(() => { onTyping?.(typing); return () => onTyping?.(false); }, [typing]); // eslint-disable-line react-hooks/exhaustive-deps
  const clearForm = () => { setF({ ...blankForm }); setEdit(null); };
  const startEdit = (i: number) => {
    const l = items[i]; const [, dose = '', unit = ''] = String(l.dosage || '').trim().match(/^(\d+(?:\.\d+)?)\s*(.*)$/) || [];
    setF({ medicine: l.medicine, dose, unit: unit || 'tablet', frequency: l.frequency, days: String(l.duration || ''), durUnit: 'Day', food: l.food || '', route: l.route, notes: l.notes || '' }); setEdit(i);
  };
  const add = () => {
    if (!f.medicine.trim()) return notify('Enter the medicine.', true);
    if (!f.dose.trim()) return notify('Enter the dosage.', true);
    if (!f.frequency) return notify('Choose how often.', true);
    if (!(Number(f.days) > 0)) return notify('Enter the number of days.', true);
    const s = db.medicineStock.find((m) => m.name.toLowerCase() === f.medicine.trim().toLowerCase());
    const days = Math.round(Number(f.days) * (DUR.find((d) => d[0] === f.durUnit)?.[1] || 1));
    const old = edit === null ? undefined : items[edit]; const same = old?.medicine === f.medicine.trim();
    const line: RxLine = { ...blankLine(), ...old, medicine: f.medicine.trim(), generic: (same ? old?.generic : s?.generic) || '', strength: (same ? old?.strength : s?.strength) || '', dosage: `${f.dose.trim()} ${f.unit}`, route: f.route, frequency: f.frequency, duration: String(days), food: f.food, notes: f.notes.trim() };
    // a quantity typed by hand stays, unless the change makes it wrong
    if (!old || !same || old.dosage !== line.dosage || old.frequency !== line.frequency || String(old.duration) !== line.duration) line.quantity = calcQuantity(line) ?? '';
    if (persist(old ? items.map((l, j) => (j === edit ? line : l)) : [...items, line], old ? `${line.medicine} updated.${line.quantity ? '' : ' Enter the total quantity.'}` : `${line.medicine} added.`)) clearForm();
  };
  const del = (i: number) => persist(items.filter((_, j) => j !== i), 'Medicine removed.');
  const setQty = (i: number, v: string) => persist(items.map((l, j) => (j === i ? { ...l, quantity: v } : l)), '');
  const checkReady = () => {
    if (edit !== null) throw new DbError('A medicine is still being edited. Click Update medicine or Cancel first.');
    if (!items.length) throw new DbError('Add at least one medicine');
  };
  const send = () => { try { checkReady(); sendForApproval(rx.id, user?.name || 'Nurse'); notify(`Sent to ${staffName(db, rx.doctorId)} for approval.`); } catch (x) { notify(errText(x), true); } };
  const approve = async () => {
    setBusy(true);
    try {
      checkReady();
      await signAndSend(rx.id, confirm, user, notify);
    } catch (x) { notify(errText(x), true); } finally { setBusy(false); }
  };
  const stock = f.medicine ? stockFor(db, { ...blankLine(), medicine: f.medicine }) : undefined;
  // Medicine Master (pharmacy stock list), active only, A-Z
  const medOpts: Opt[] = (db.medicineStock || []).filter((m) => m.status !== 'Inactive').sort((a, b) => String(a.name).localeCompare(String(b.name))).map((m) => {
    const st = clean(m.strength); const name = String(m.name); const n = Number(m.stock) || 0;
    return { value: name, title: st && !name.toLowerCase().includes(st.toLowerCase()) ? `${name} ${st}` : name, sub: [clean(m.generic) && clean(m.generic).toLowerCase() !== name.toLowerCase() ? clean(m.generic) : '', clean(m.form)].filter(Boolean).join(' · '), right: n > 0 ? `Stock ${n}` : 'Out of stock', rightColor: n > 0 ? '#1d7a43' : '#c62828', search: `${name} ${m.generic || ''} ${m.strength || ''} ${m.form || ''}` };
  });
  const applyNewMed = () => { const n = (newMed || '').trim().replace(/\s+/g, ' '); if (n.length < 3) return notify('Enter the medicine name (at least 3 characters).', true); const m = db.medicineStock.find((x) => String(x.name).toLowerCase() === n.toLowerCase()); pickMed(m ? String(m.name) : n); setNewMed(null); };
  const pickMed = (v: string) => { const m = db.medicineStock.find((x) => String(x.name).toLowerCase() === v.toLowerCase()); const t = `${v} ${m?.form || ''}`; setF((x) => ({ ...x, medicine: v, unit: unitOf(t) || x.unit, route: routeOf(t) || x.route })); };
  return (<div data-testid="rx-editor">
    <h3>Prescription Medicine {!readOnly && onOrder && <button type="button" className="ecl-ibtn evs-save" onClick={onOrder} data-testid="rx-order-test"><FlaskConical size={15} /><span>Order lab / radiology test</span></button>}</h3>
    {waiting && !closed && <div className="evs-approve" style={{ margin: '0 0 10px', borderColor: '#f0cf95', background: '#fff8ea' }} role="status" data-testid="rx-waiting">
      <span>{nurse ? <>Waiting for approval by <b>{staffName(db, rx.doctorId)}</b></> : <>Prepared by <b>{rx.sentForApprovalBy || 'the nurse'}</b> and waiting for your approval</>} · sent {dateTimeOf(rx.sentForApprovalAt)}</span>
      {nurse && <button type="button" className="ecl-ibtn evs-save" onClick={() => { try { takeBackFromApproval(rx.id); notify('You can change the prescription now. Send it to the doctor again after that.'); } catch (x) { notify(errText(x), true); } }} data-testid="rx-take-back"><Pencil size={15} /><span>Take back to edit</span></button>}
    </div>}
    {!readOnly && <div className="evs-rxform">
      <F label="Medicine *" className="span2"><SearchSelect value={f.medicine} options={medOpts} onChange={pickMed} placeholder="Select medicine" searchPlaceholder="Search medicine, generic or strength..." emptyText={medOpts.length ? 'Type a medicine name.' : 'No medicines in the Medicine Master yet. Type the name.'} typedNote="not in the Medicine Master" addLabel="Add medicine not in the list" onAddNew={(t) => setNewMed(t)} testId="rx-medicine" /></F>
      {newMed !== null && <div className="span2" style={{ border: '1px solid #9cc3e6', background: '#f3f8fd', padding: '8px 10px' }} data-testid="rx-newmed">
        <F label="New Medicine *"><span className="flex gap-1.5"><input autoFocus value={newMed} onChange={(e) => setNewMed(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); applyNewMed(); } }} placeholder="Name with strength, e.g. Pantoprazole 40 mg tab" data-testid="rx-newmed-name" />
          <button type="button" className="ecl-ibtn evs-save" onClick={applyNewMed} data-testid="rx-newmed-use"><Plus size={15} /><span>Use</span></button>
          <button type="button" className="ecl-ibtn" style={{ background: '#6b7785' }} onClick={() => setNewMed(null)}><span>Cancel</span></button></span></F>
        <p className="evs-sub" style={{ margin: '4px 0 0' }}>Goes on this prescription only. The pharmacy adds it to the Medicine Master (with price and stock); until then it shows as not in stock.</p>
      </div>}
      {f.medicine && <p className="evs-stock span2">{stock ? <>Pharmacy stock: <b style={{ color: Number(stock.stock) > 0 ? '#1d7a43' : '#b3261e' }}>{stock.stock}</b> · Rs. {stock.unitPrice} each</> : 'Not in the pharmacy stock list. The pharmacy may mark it unavailable.'}</p>}
      <F label="Dosage"><span className="flex gap-1.5"><input type="number" min={0} step="0.5" value={f.dose} onChange={set('dose')} style={{ width: 80 }} data-testid="rx-dose" /><select value={f.unit} onChange={set('unit')} data-testid="rx-unit">{withSaved(UNITS, f.unit).map((u) => <option key={u}>{u}</option>)}</select></span></F>
      <F label="Frequency"><select value={f.frequency} onChange={set('frequency')} data-testid="rx-frequency"><option value="">Select</option>{withSaved(FREQUENCIES, f.frequency).map((x) => <option key={x}>{x}</option>)}</select></F>
      <F label="No. of Days"><span className="flex gap-1.5"><input type="number" min={1} value={f.days} onChange={set('days')} style={{ width: 80 }} data-testid="rx-days" /><select value={f.durUnit} onChange={set('durUnit')}>{DUR.map((d) => <option key={d[0]}>{d[0]}</option>)}</select></span></F>
      <F label="Food Relation"><select value={f.food} onChange={set('food')} data-testid="rx-food">{withSaved(FOOD, f.food).map((x) => <option key={x} value={x}>{x || 'Select'}</option>)}</select></F>
      <F label="Route"><select value={f.route} onChange={set('route')} data-testid="rx-route">{withSaved(ROUTES, f.route).map((x) => <option key={x}>{x}</option>)}</select></F><span />
      <F label="Instruction" className="span2"><input value={f.notes} onChange={set('notes')} data-testid="rx-notes" /></F>
      <div className="span2 flex justify-end">{edit === null ? <IconBtns onAdd={add} onClear={clearForm} addTitle="Add medicine" testId="rx" />
        : <span className="flex gap-1.5"><button type="button" className="ecl-ibtn evs-save" onClick={add} data-testid="rx-update"><Save size={15} /><span>Update medicine</span></button><button type="button" className="ecl-ibtn evs-save" style={{ background: '#6b7480' }} onClick={clearForm} data-testid="rx-edit-cancel"><span>Cancel</span></button></span>}</div>
    </div>}
    <div style={{ overflowX: 'auto' }}><table className="evs-table" data-testid="rx-table"><thead><tr>{['SN', 'Medicine', 'Dosage', 'Frequency', 'Duration', 'Route', 'Total Qty', ''].map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
      <tbody>{items.map((l, i) => <tr key={i} data-testid="rx-line" style={edit === i ? { background: '#fff8ea' } : undefined}><td>{i + 1}</td><td>{l.medicine}{l.strength ? ` ${l.strength}` : ''}{l.food ? <span className="evs-sub"> · {l.food}</span> : null}</td><td>{l.dosage}</td><td>{l.frequency}</td><td>{l.duration} day(s)</td><td>{l.route}</td>
        <td style={{ width: 90 }}>{readOnly ? l.quantity : <input type="number" min={1} value={l.quantity} onChange={(e) => setQty(i, e.target.value)} style={{ width: 70 }} data-testid={`rx-qty-${i}`} />}</td><td style={{ whiteSpace: 'nowrap' }}>{!readOnly && edit === null && <><button type="button" onClick={() => startEdit(i)} title="Edit" aria-label={`Edit ${l.medicine}`} style={{ marginRight: 10 }} data-testid={`rx-edit-${i}`}><Pencil size={14} color="#1b5fa8" /></button><button type="button" onClick={() => del(i)} title="Remove" data-testid={`rx-del-${i}`}><Trash2 size={14} color="#d32f2f" /></button></>}</td></tr>)}
        {!items.length && <tr><td colSpan={8} className="evs-none">No medicine added.</td></tr>}</tbody></table></div>
    <p className="evs-sub" style={{ margin: '8px 0 0' }}>Diagnosis: {rx.diagnosis || diagnosisText(enc.diagnoses || [])}</p>
    <div style={{ margin: '10px 0 4px', display: 'flex', justifyContent: 'flex-end' }}><label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, padding: 0, margin: 0, width: 'auto', cursor: 'pointer', color: '#33445a' }}><input type="checkbox" style={{ width: 13, height: 13, margin: 0 }} checked={showAdvice} onChange={(e) => setShowAdvice(e.target.checked)} data-testid="rx-add-advice" /> Add advice (optional)</label></div>
    {showAdvice && <div data-testid="rx-advice"><AdvicePanel enc={enc} readOnly={readOnly} notify={notify} textOnly={adviceTextOnly} /></div>}
    {!readOnly && <div className="evs-approve">{nurse ? <span>The doctor reviews and signs this prescription. Then it goes to the pharmacy.{onTyping && <> Click <b>Save &amp; Send to Doctor</b> below.</>}</span> : <label><input type="checkbox" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} data-testid="rx-confirm" /> I have reviewed every medicine, dosage and quantity and I approve this prescription. My digital signature will be added.</label>}
      {!readOnly && <button type="button" className="ecl-ibtn evs-save" style={{ background: '#c62828' }} onClick={() => { try { discardDraft(rx.id); notify('Draft discarded.'); } catch (x) { notify(errText(x), true); } }} data-testid="rx-discard"><Trash2 size={15} /><span>Discard draft</span></button>}
      {nurse ? !onTyping && <button type="button" className="ecl-ibtn evs-save" onClick={send} data-testid="rx-send-doctor"><Send size={15} /><span>Send to doctor</span></button>
        : <button type="button" className="ecl-ibtn evs-save" disabled={busy} onClick={approve} data-testid="rx-approve"><Save size={15} /><span>{busy ? 'Approving...' : 'Approve and sign'}</span></button>}</div>}
  </div>);
}

// ---------------------------------------------------------------- investigation / procedure
export function InvestigationPanel({ enc, patient, readOnly, notify, onOrder }: P & { onOrder: () => void }) {
  const db = useDb(); const [q, setQ] = useState(''); const [stat, setStat] = useState(false);
  const rows = db.diagnosticOrders.filter((o) => o.patientId === enc.patientId && (o.encounterId === enc.id || o.appointmentId === enc.appointmentId)).sort((a, b) => String(a.orderedAt || a.createdAt).localeCompare(String(b.orderedAt || b.createdAt)));
  const add = () => {
    const name = q.trim(); if (!name) return notify('Choose or type the investigation.', true);
    const lab = LAB_TESTS.find((t) => t.toLowerCase() === name.toLowerCase()); const rad = RADIOLOGY_TESTS.find((t) => t.toLowerCase() === name.toLowerCase());
    if (!lab && !rad) return notify('Pick the investigation from the list. For anything else use "Detailed request form".', true);
    if (rows.some((o) => o.testName === (lab || rad) && !['Cancelled', 'Completed'].includes(o.status))) return notify('This investigation is already ordered for this visit.', true);
    try {
      createRequest({ category: lab ? 'Laboratory' : 'Radiology', patientId: enc.patientId, doctorId: enc.doctorId, appointmentId: enc.appointmentId, encounterId: enc.id, priority: stat ? 'STAT' : 'Routine', requestedFor: todayStr(),
        clinicalHistory: enc.chiefComplaint || 'As per the visit', provisionalDiagnosis: diagnosisText(enc.diagnoses || []) || enc.chiefComplaint || 'Under evaluation', tests: [(lab || rad)!], declared: true,
        ...(rad ? { bodyPart: 'As per study', contrast: 'No', pregnant: patient.gender === 'Female' ? 'No' : 'Not applicable', laterality: 'Not applicable', allergy: '', implants: '' } : {}) } as any);
      setQ(''); setStat(false); notify(`${lab || rad} ordered.`);
    } catch (e) { notify(errText(e), true); }
  };
  return (<>
    <h3>Investigation/Procedure</h3>
    <p className="evs-sub" style={{ margin: '0 0 8px' }}>Each investigation is sent to the laboratory or radiology queue as soon as it is ordered. The status and the result appear here when the department updates it.</p>
    <datalist id="inv-list">{[...LAB_TESTS, ...RADIOLOGY_TESTS].map((t) => <option key={t} value={t} />)}</datalist>
    {!readOnly && <div className="evs-invform"><label>Investigation/Procedure</label><input list="inv-list" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} placeholder="Investigation/Procedure" data-testid="inv-input" />
      <label className="flex items-center gap-1.5"><span>STAT</span><input type="checkbox" checked={stat} onChange={(e) => setStat(e.target.checked)} data-testid="inv-stat" /></label>
      <span className="ml-auto flex items-center gap-3"><button type="button" className="evs-link" onClick={onOrder} data-testid="order-test">Detailed request form</button><IconBtns onAdd={add} onClear={() => { setQ(''); setStat(false); }} addTitle="Order" testId="inv" /></span></div>}
    <table className="evs-table" data-testid="inv-table"><thead><tr>{['SN', 'Investigation/Procedure', 'Result', 'Status', 'STAT', 'OT Required', 'Request'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{rows.map((o, i) => <tr key={o.id}><td>{i + 1}</td><td>{o.testName}<span className="evs-sub"> · {o.category} · {o.requestNo}</span></td><td>{o.result ? (o.abnormal ? `${o.result} (abnormal)` : o.result) : ''}</td><td>{o.status}</td><td>{o.priority === 'STAT' ? 'Yes' : ''}</td><td>No</td><td><Link className="evs-link" href={o.category === 'Radiology' ? '/doctor/orders/radiology' : '/doctor/orders/laboratory'} data-testid={`inv-open-${i}`}>{o.category === 'Radiology' ? 'Radiology queue' : 'Lab queue'}</Link></td></tr>)}
        {!rows.length && <tr><td colSpan={7} className="evs-none">No investigation ordered for this visit.</td></tr>}</tbody></table>
  </>);
}

// ---------------------------------------------------------------- advice
/** `textOnly` hides the follow-up date and the referrals; what is already saved for them stays as it is. */
export function AdvicePanel({ enc, readOnly, notify, textOnly }: Pick<P, 'enc' | 'readOnly' | 'notify'> & { textOnly?: boolean }) {
  const [f, setF] = useState({ advice: enc.adviceText || '', followUpDate: enc.followUpDate || '', flags: (enc.adviceFlags || []) as string[] });
  const min = new Date(Date.parse(`${todayStr()}T00:00:00`) + 86400000).toISOString().slice(0, 10);
  const toggle = (x: string) => setF((s) => ({ ...s, flags: s.flags.includes(x) ? s.flags.filter((y) => y !== x) : [...s.flags, x] }));
  const save = () => { try { saveAdvice(enc.id, { advice: f.advice, investigationAdvice: enc.investigationAdviceText || '', followUpDate: f.followUpDate, flags: f.flags }); notify('Advice saved.'); } catch (e) { notify(errText(e), true); } };
  const clear = () => setF((s) => (textOnly ? { ...s, advice: '' } : { advice: '', followUpDate: '', flags: [] }));
  return (<>
    <h3>Advice {!readOnly && <span className="flex gap-1.5"><button type="button" className="ecl-ibtn" style={{ width: 36, height: 28 }} onClick={save} title="Save" data-testid="advice-save"><Save size={16} /></button><button type="button" className="ecl-ibtn" style={{ width: 36, height: 28 }} onClick={clear} title="Clear" data-testid="advice-clear"><Eraser size={16} /></button></span>}</h3>
    <textarea rows={4} value={f.advice} onChange={(e) => setF({ ...f, advice: e.target.value })} disabled={readOnly} placeholder="Enter Advice" data-testid="advice-text" />
    {!textOnly && <div className="evs-advgrid">
      <div className="evs-box">
        <F label="Follow-up Date"><input type="date" min={min} value={f.followUpDate} onChange={(e) => setF({ ...f, followUpDate: e.target.value })} disabled={readOnly} data-testid="advice-follow" /></F>
        {ADVICE_FLAGS.map((x) => <label key={x} className="evs-chk"><input type="checkbox" checked={f.flags.includes(x)} onChange={() => toggle(x)} disabled={readOnly} data-testid={`flag-${x.replace(/\s+/g, '-').toLowerCase()}`} />{x}</label>)}
      </div>
      <div className="evs-box"><p className="evs-sub" style={{ margin: 0 }}>{f.flags.length || f.followUpDate ? 'Selected for this visit' : 'Nothing selected yet.'}</p>
        <ul style={{ margin: '6px 0 0 16px', listStyle: 'disc' }}>{f.followUpDate && <li>Follow-up on {dmy(f.followUpDate)}</li>}{f.flags.map((x) => <li key={x}>{x}</li>)}</ul></div>
    </div>}
  </>);
}

// ---------------------------------------------------------------- medical certificate
const TEMPLATES: Record<string, (p: { name: string; reg: string; age: string; gender: string; from: string; to: string; days: number; doctor: string }) => string> = {
  'Sick leave': (x) => `This is to certify that ${x.name} (Reg. No. ${x.reg}, ${x.age}, ${x.gender}) was examined by ${x.doctor} and is advised sick leave for ${x.days} day${x.days === 1 ? '' : 's'}, from ${x.from} to ${x.to}.`,
  'Fitness certificate': (x) => `This is to certify that ${x.name} (Reg. No. ${x.reg}, ${x.age}, ${x.gender}) was examined by ${x.doctor} on ${x.from} and is found medically fit to resume normal duties.`,
  'Medical certificate': (x) => `This is to certify that ${x.name} (Reg. No. ${x.reg}, ${x.age}, ${x.gender}) is under the treatment of ${x.doctor} from ${x.from} to ${x.to}. The patient needs rest and regular follow-up.`,
};
export function CertificatePanel({ enc, patient, readOnly, notify, doctorName }: P) {
  const db = useDb(); const list: Certificate[] = enc.certificates || [];
  const docs = doctorsOf(db);
  const blank = () => ({ id: '', type: '', authorizedId: enc.doctorId || '', fromDate: todayStr(), toDate: todayStr(), body: '', finalized: false });
  const [f, setF] = useState(blank()); const [view, setView] = useState<Certificate | null>(null);
  const days = Math.max(1, Math.round((Date.parse(f.toDate) - Date.parse(f.fromDate)) / 86400000) + 1) || 1;
  const make = (type: string, from = f.fromDate, to = f.toDate, authId = f.authorizedId) => { const t = TEMPLATES[type]; if (!t) return ''; const d = Math.max(1, Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1) || 1; return t({ name: fullName(patient), reg: patient.uhid, age: `${ageOf(patient.dob)}`, gender: patient.gender || '', from: dmy(from), to: dmy(to), days: d, doctor: staffName(db, authId) || doctorName }); };
  void days;
  const pickTemplate = (type: string) => setF((x) => ({ ...x, type, body: make(type, x.fromDate, x.toDate, x.authorizedId) }));
  const dates = (k: 'fromDate' | 'toDate', v: string) => setF((x) => { const n = { ...x, [k]: v }; return { ...n, body: n.type ? make(n.type, n.fromDate, n.toDate, n.authorizedId) : n.body }; });
  const save = () => { try { saveCertificate(enc.id, { id: f.id || undefined, type: f.type, fromDate: f.fromDate, toDate: f.toDate, remarks: '', body: f.body, authorizedId: f.authorizedId, finalized: f.finalized }, doctorName); notify(f.finalized ? 'Medical certificate finalized.' : 'Medical certificate saved.'); setF(blank()); } catch (e) { notify(errText(e), true); } };
  const edit = (c: Certificate) => setF({ id: c.id, type: c.type, authorizedId: c.authorizedId || enc.doctorId || '', fromDate: c.fromDate, toDate: c.toDate, body: c.body || '', finalized: !!c.finalized });
  const draftView = (): Certificate => ({ id: f.id || 'draft', type: f.type, fromDate: f.fromDate, toDate: f.toDate, remarks: '', body: f.body, authorizedId: f.authorizedId, finalized: f.finalized, issuedAt: new Date().toISOString(), issuedBy: doctorName });
  return (<>
    <h3>Medical Certificate</h3>
    <div className="evs-certbar">
      <label>Template</label><select value={f.type} onChange={(e) => pickTemplate(e.target.value)} disabled={readOnly} data-testid="cert-template" style={{ width: 170 }}><option value="">Select</option>{Object.keys(TEMPLATES).map((t) => <option key={t}>{t}</option>)}</select>
      <label>Authorized Dr.</label><select value={f.authorizedId} onChange={(e) => setF((x) => ({ ...x, authorizedId: e.target.value, body: x.type ? make(x.type, x.fromDate, x.toDate, e.target.value) : x.body }))} disabled={readOnly} data-testid="cert-doctor" style={{ width: 190 }}><option value="">Select</option>{docs.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
      <label className="flex items-center gap-1.5"><input type="checkbox" checked={f.finalized} onChange={(e) => setF((x) => ({ ...x, finalized: e.target.checked }))} disabled={readOnly} data-testid="cert-final" />Finalized</label>
      <span className="ml-auto flex gap-1.5"><button type="button" className="ecl-ibtn" style={{ width: 36, height: 28 }} onClick={save} disabled={readOnly} title="Save" data-testid="cert-save"><Save size={16} /></button><button type="button" className="ecl-ibtn" style={{ width: 36, height: 28 }} onClick={() => { if (!f.body.trim()) return notify('Choose a template first.', true); setView(draftView()); }} title="Print" data-testid="cert-print"><Printer size={16} /></button></span>
    </div>
    <div className="evs-certdates"><label>From</label><input type="date" value={f.fromDate} onChange={(e) => dates('fromDate', e.target.value)} disabled={readOnly} data-testid="cert-from" /><label>To</label><input type="date" value={f.toDate} onChange={(e) => dates('toDate', e.target.value)} disabled={readOnly} data-testid="cert-to" /></div>
    <textarea rows={9} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} disabled={readOnly || (!!f.id && list.find((c) => c.id === f.id)?.finalized)} placeholder="Select a template. The certificate text appears here and can be edited." data-testid="cert-body" style={{ marginTop: 10 }} />
    <table className="evs-table" style={{ marginTop: 12 }} data-testid="cert-table"><thead><tr><th>SN</th><th>Template</th><th>From</th><th>To</th><th>Authorized Dr.</th><th>Status</th><th /></tr></thead>
      <tbody>{list.map((c, i) => <tr key={c.id}><td>{i + 1}</td><td>{c.type}</td><td>{dmy(c.fromDate)}</td><td>{dmy(c.toDate)}</td><td>{staffName(db, c.authorizedId) || c.issuedBy}</td><td>{c.finalized ? 'Finalized' : 'Draft'}</td>
        <td style={{ whiteSpace: 'nowrap' }}><button type="button" onClick={() => setView(c)} title="Print" data-testid={`cert-print-${i}`}><Printer size={15} /></button>
          {!readOnly && !c.finalized && <button type="button" className="evs-link" style={{ marginLeft: 8 }} onClick={() => edit(c)} data-testid={`cert-edit-${i}`}>Edit</button>}
          {!readOnly && !c.finalized && <button type="button" style={{ marginLeft: 8 }} onClick={() => { try { removeCertificate(enc.id, c.id); } catch (e) { notify(errText(e), true); } }} title="Remove" data-testid={`cert-del-${i}`}><Trash2 size={14} color="#d32f2f" /></button>}</td></tr>)}
        {!list.length && <tr><td colSpan={7} className="evs-none">No certificate for this visit.</td></tr>}</tbody></table>
    {view && <PdfViewerDialog docName="MedicalCertificate" build={() => buildCertificatePdf(db, patient, view, staffName(db, view.authorizedId || enc.doctorId))} onClose={() => setView(null)} />}
  </>);
}
