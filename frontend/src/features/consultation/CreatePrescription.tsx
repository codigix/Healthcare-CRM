"use client";

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Eye, Lock, Plus, Save, Search, Trash2, UserRound, X } from 'lucide-react';
import { Dialog } from '@/features/ipd/parts';
import { useAuthStore } from '@/lib/store';
import { useDb, DbError, type Row } from '@/data/db';
import { ageOf, dateTimeOf, doctorsOf, fullName, patientOf } from '@/data/receptionActions';
import { isActive, prescriptionOfEncounter, saveExamination, startManualConsultation } from '@/data/consultation';
import { useMounted } from '@/features/admin/ui';
import { PatientSearchBox, errMsg } from '@/features/reception/parts';
import { myDoctorId } from '@/features/doctor/DoctorAppointments';
import { incompleteVisits, unsentPrescriptions } from '@/data/visitLink';
import { viewPdf } from '@/data/prescriptionPdf';
import { ProgressStrip } from '@/features/doctor/VisitLinkParts';
import { SearchSelect, type Opt } from '@/features/consultation/SearchSelect';
import { addDiagnosisName, diagnosisNames } from '@/data/diagnosisMaster';
import { blankDx, cancelPrescription, discardDraft, saveDiagnosis, type Dx } from '@/data/consultation';
import { RxPanel } from '@/features/consultation/VisitPanels';
import { OrderTestModal } from '@/features/clinical/ClinicalForms';

const errText = (e: unknown) => (e instanceof DbError ? e.message : e instanceof Error ? e.message : 'Something went wrong. Please try again.');
type Sec = 'exam' | 'diagnosis' | 'prescription';
const Row2 = ({ label, children }: { label: string; children: React.ReactNode }) => <label className="evs-f wide"><span>{label}</span><div>{children}</div></label>;

/** One-line diagnosis for the quick writer: pick the diagnosis name (ICD-10 filled in), + adds it. Saved like the full Diagnosis step
 *  (first = Primary, then Secondary; Provisional; New). The full form with all fields stays in Patient Visits. */
function QuickDiagnosis({ enc, readOnly, notify, doctorName }: { enc: Row; readOnly: boolean; notify: (m: string, bad?: boolean) => void; doctorName: string }) {
  const db = useDb(); const me = useAuthStore((s) => s.user);
  const list: (Dx & Record<string, any>)[] = enc.diagnoses || [];
  const [name, setName] = useState(''); const [icd, setIcd] = useState('');
  const [addNew, setAddNew] = useState<{ name: string; icd10: string } | null>(null);
  const opts = useMemo<Opt[]>(() => diagnosisNames(db).map((d) => ({ value: d.name, title: d.name, sub: [d.icd10 && `ICD-10 ${d.icd10}`, d.source === 'Added' ? `added${d.by ? ` by ${d.by}` : ''}` : d.source === 'Used before' ? 'used before' : ''].filter(Boolean).join(' · '), right: d.icd10, search: `${d.name} ${d.icd10}` })), [db]);
  const persist = (next: Dx[], ok: string) => { try { saveDiagnosis(enc.id, next); notify(ok); return true; } catch (e) { notify(errText(e), true); return false; } };
  const add = (n = name, c = icd) => {
    const v = n.trim(); if (!v) return notify('Select the diagnosis name.', true);
    if (list.some((d) => String(d.name).trim().toLowerCase() === v.toLowerCase())) return notify(`"${v}" is already added.`, true);
    const cat = list.length ? 'Secondary' : 'Primary';
    const dx = { ...blankDx(cat), type: cat, name: v, icd10: c, status: 'Provisional', notes: '', attendance: '', dxType: 'Provisional', drg: '', dxStatus: 'New', adverse: '', by: doctorName };
    if (persist([...list, dx], `${v} added.`)) { setName(''); setIcd(''); }
  };
  const saveNew = () => {
    if (!addNew) return;
    try { const r = addDiagnosisName(addNew.name, addNew.icd10, { name: me?.name || doctorName, role: String(me?.role || '') }); setAddNew(null); add(String(r.name), String(r.icd10 || '')); }
    catch (e) { notify(errText(e), true); }
  };
  return (<div data-testid="cr-dx">
    <h3>Diagnosis</h3>
    {!readOnly && <div className="flex items-center gap-2" style={{ maxWidth: 720 }}>
      <span style={{ width: 120, fontSize: 12.5, color: '#33445a' }}>Diagnosis Name <b style={{ color: '#d32f2f' }}>*</b></span>
      <div style={{ flex: 1 }}><SearchSelect value={name} options={opts} onChange={(v, o) => { if (v) add(v, o?.right || ''); else { setName(''); setIcd(''); } }} placeholder={list.length ? 'Select another diagnosis (optional)' : 'Select diagnosis (saved when picked)'} searchPlaceholder="Search diagnosis name or ICD-10 code..." emptyText="Type the diagnosis name." typedNote="use once, not saved to the list" addLabel="Add new diagnosis to the list" onAddNew={(t) => setAddNew({ name: t, icd10: '' })} testId="dx-name" /></div>
    </div>}
    {addNew && <div style={{ border: '1px solid #9cc3e6', background: '#f3f8fd', padding: '8px 10px', marginTop: 8, maxWidth: 720 }} data-testid="dx-new">
      <b style={{ fontSize: 12.5, color: '#1b4f80' }}>Add new diagnosis to the list</b> <span className="evs-sub">(then available in every prescription)</span>
      <div className="flex items-center gap-2" style={{ marginTop: 6 }}>
        <input autoFocus value={addNew.name} onChange={(e) => setAddNew({ ...addNew, name: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); saveNew(); } }} placeholder="Diagnosis name *" style={{ flex: 2 }} data-testid="dx-new-name" />
        <input value={addNew.icd10} onChange={(e) => setAddNew({ ...addNew, icd10: e.target.value.toUpperCase() })} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); saveNew(); } }} placeholder="ICD-10 (optional)" style={{ flex: 1 }} data-testid="dx-new-icd" />
        <button type="button" className="ecl-ibtn evs-save" onClick={saveNew} data-testid="dx-new-save"><Save size={15} /><span>Save &amp; add</span></button>
        <button type="button" className="ecl-ibtn" style={{ background: '#6b7785' }} onClick={() => setAddNew(null)}><span>Cancel</span></button>
      </div>
    </div>}
    <div className="flex flex-wrap gap-2" style={{ marginTop: 8 }} data-testid="dx-table">
      {list.map((d, i) => <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, border: '1px solid #b9d3ec', background: i === 0 ? '#e3f0fc' : '#f5f8fb', padding: '3px 8px', fontSize: 12.5 }}>
        <b>{d.name}</b>{d.icd10 && <span className="evs-sub">{d.icd10}</span>}<span className="evs-sub">· {d.type}</span>
        {!readOnly && <button type="button" onClick={() => persist(list.filter((_, j) => j !== i), 'Diagnosis removed.')} title="Remove" data-testid={`dx-del-${i}`}><X size={13} color="#d32f2f" /></button>}</span>)}
      {!list.length && <span className="evs-sub">No diagnosis yet. Pick one from the list above; it is saved straight away and the medicine form opens below.</span>}
    </div>
  </div>);
}

/** The prescription writer opened on this page for one visit: diagnosis name and medicines in one form (eClinic layout). */
function InlineWriter({ encId, onClose }: { encId: string; onClose: () => void }) {
  const db = useDb(); const user = useAuthStore((s) => s.user);
  const enc = db.encounters.find((e) => e.id === encId);
  const [msg, setMsg] = useState<{ t: string; bad: boolean } | null>(null); const [orderOpen, setOrderOpen] = useState(false);
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(null), 7000); return () => clearTimeout(t); }, [msg]);
  if (!enc) return <p className="evs-note bad">This visit no longer exists.</p>;
  const patient = patientOf(db, enc.patientId)!; const doctor = db.staff.find((s) => s.id === enc.doctorId);
  const mine = myDoctorId(db, user); const readOnly = !isActive(enc) || (!!mine && mine !== enc.doctorId);
  const notify = (t: string, bad = false) => setMsg({ t, bad });
  const p = { enc, patient, readOnly, notify, doctorName: doctor?.name || user?.name || 'Doctor' };
  const done: Record<Sec, boolean> = { exam: !!enc.examinationSavedAt, diagnosis: !!enc.diagnosisSavedAt, prescription: !!prescriptionOfEncounter(db, enc.id) && prescriptionOfEncounter(db, enc.id)!.status !== 'Draft' };
  const rx = prescriptionOfEncounter(db, enc.id);
  return (
    <div className="evs" style={{ margin: 0, minHeight: 0 }} data-testid="cr-writer">
      <div className="evs-info" data-testid="cr-info"><span>Reg No.: <b>{patient?.uhid}</b></span><span>Name: <b>{fullName(patient)}</b></span><span>Age/Gender: <b>{ageOf(patient?.dob)}/{String(patient?.gender || '')[0]}</b></span><span>Visit: <b>{enc.encounterNo}</b></span><span>Doctor: <b>{doctor?.name}</b></span>
        <span className="flex items-center gap-2" style={{ marginLeft: 'auto' }}><Link href={`/doctor/consultation/workspace/${enc.id}?step=${enc.diagnosisSavedAt ? 'prescription' : 'diagnosis'}`} className="evs-link" data-testid="cr-full-visit">Open full visit</Link><button type="button" className="ecl-ibtn" style={{ width: 30, height: 26 }} onClick={onClose} title="Close and choose another patient" data-testid="cr-close"><X size={15} /></button><UserRound size={17} /></span></div>
      <div className="evs-bar"><span style={{ fontSize: 15 }}>Prescription Details</span><span className="text-xs">{rx ? `${rx.rxNo || 'Draft'} · ${rx.status}` : 'No prescription yet'}</span></div>
      {readOnly && <p className="evs-note">{enc.status === 'CONSULTATION_COMPLETED' ? 'This visit is complete. It is shown read-only.' : 'This visit belongs to another doctor. It is shown read-only.'}</p>}
      {msg && <p className={`evs-note ${msg.bad ? 'bad' : 'ok'}`} role={msg.bad ? 'alert' : 'status'} data-testid={msg.bad ? 'cr-error' : 'cr-flash'}>{msg.t}</p>}
      {/* one form: 1. diagnosis name, 2. medicines (shown once a diagnosis is added) */}
      <section className="evs-panel" style={{ minHeight: 0 }} data-testid="cr-panel-prescription">
        <QuickDiagnosis enc={enc} readOnly={readOnly} notify={notify} doctorName={p.doctorName} />
        <div style={{ borderTop: '1px solid #dbe3ec', margin: '14px 0 6px' }} />
        {done.diagnosis && (enc.diagnoses || []).some((d: Row) => String(d?.name || '').trim()) ? <RxPanel {...p} onOrder={() => setOrderOpen(true)} />
          : <><h3>Prescription Medicine</h3><p className="evs-hint" data-testid="cr-rx-wait">Add the diagnosis name above. The medicine form opens here.</p></>}
        {done.prescription && <p className="evs-sub" style={{ marginTop: 12 }} data-testid="cr-next">The prescription is signed and sent to the pharmacy. Advice, certificate and completing the visit are in <Link href={`/doctor/consultation/workspace/${enc.id}?step=complete`} className="evs-link">Patient Visits</Link>.</p>}
      </section>
      {orderOpen && <OrderTestModal open onClose={() => setOrderOpen(false)} ctx={{ patientId: enc.patientId, doctorId: enc.doctorId, doctors: doctorsOf(db).map((d) => ({ id: d.id, name: d.name })), appointmentId: enc.appointmentId }} onDone={(m) => notify(m)} />}
    </div>
  );
}

type Tab = 'recent' | 'drafts' | 'earlier' | 'unsent' | 'progress';

/** "Create Prescription": the doctor's prescription list in tabs. The Create Prescription button opens a window: choose the patient,
 *  then write the prescription (complaint/examination, diagnosis, medicines) in the Patient Visits (eClinic) layout. Same visit records as Patient Visits. */
export default function CreatePrescription() {
  const db = useDb();
  const mounted = useMounted();
  const user = useAuthStore((s) => s.user);
  const [patient, setPatient] = useState<Row | null>(null); const [reason, setReason] = useState(''); const [err, setErr] = useState(''); const [note, setNote] = useState('');
  const [encId, setEncId] = useState(''); const [pickDoc, setPickDoc] = useState('');
  const [modal, setModal] = useState(false); const [tab, setTab] = useState<Tab>('recent'); const [q, setQ] = useState('');
  const [del, setDel] = useState<{ rx: Row; why: string } | null>(null); const [delErr, setDelErr] = useState('');
  const doDelete = () => { if (!del) return; try { cancelPrescription(del.rx.id, del.why); setNote(`Prescription ${del.rx.rxNo || ''} deleted. Its pharmacy order was cancelled too.`.replace('  ', ' ')); setDel(null); } catch (e) { setDelErr(errText(e)); } };
  if (!mounted) return <div className="py-16 text-center text-sm text-gray-400">Loading...</div>;

  const mine = myDoctorId(db, user);
  const open = (e: Row, how = '') => { setNote(how); setErr(''); setEncId(e.id); setModal(true); };
  const newOne = () => { setEncId(''); setPatient(null); setReason(''); setErr(''); setNote(''); setModal(true); };
  const close = () => { setModal(false); setEncId(''); setNote(''); setErr(''); };
  const start = () => { setErr(''); setNote(''); try { if (!mine && !pickDoc) throw new DbError('Choose the treating doctor'); const r = startManualConsultation(patient?.id || '', mine || pickDoc, reason); open(r.encounter, r.how); setPatient(null); setReason(''); } catch (e) { setErr(errMsg(e)); } };

  const needle = q.trim().toLowerCase();
  const hit = (patientId: string, ...extra: unknown[]) => { if (!needle) return true; const pt = patientOf(db, patientId); return [fullName(pt), pt?.uhid, pt?.phone, ...extra].some((v) => String(v || '').toLowerCase().includes(needle)); };
  const mineRx = db.prescriptions.filter((r) => !mine || r.doctorId === mine);
  const recent = mineRx.filter((r) => r.status !== 'Draft' && r.status !== 'Cancelled' && hit(r.patientId, r.rxNo, r.diagnosis)).sort((a, b) => String(b.approvedAt || b.createdAt).localeCompare(String(a.approvedAt || a.createdAt)));
  const drafts = mineRx.filter((r) => r.status === 'Draft' && hit(r.patientId, r.diagnosis)).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  const earlier = incompleteVisits(db, mine || undefined).filter((v) => v.enc && !v.done[2] && hit(v.appt.patientId, v.enc?.encounterNo));
  const approvedNotSent = unsentPrescriptions(db, mine || undefined).filter((r) => r.status === 'Approved' && hit(r.patientId, r.rxNo));
  const inProgress = db.encounters.filter((e) => isActive(e) && (!mine || e.doctorId === mine) && hit(e.patientId, e.encounterNo)).sort((a, b) => String(b.startedAt).localeCompare(String(a.startedAt)));
  const btn = (label: string, onClick: () => void, testid?: string) => <button type="button" className="ecl-ibtn evs-save" onClick={onClick} data-testid={testid}><span>{label}</span></button>;
  const TABS: [Tab, string, number][] = [['recent', 'Prescriptions', recent.length], ['drafts', 'Drafts', drafts.length], ['earlier', 'Earlier visits without Rx', earlier.length], ['unsent', 'Approved, not sent', approvedNotSent.length], ['progress', 'Visits in progress', inProgress.length]];
  const tone = (s: string) => (s === 'Generated' || s === 'Dispensed' ? '#1d7a43' : s === 'Cancelled' ? '#b3261e' : '#b26a00');

  return (
    <div className="evs" data-testid="create-rx-page">
      <h1 className="evs-h1">Create Prescription</h1>
      <div className="evs-bar"><span className="flex items-center gap-2" style={{ fontSize: 14 }}><span className="relative"><Search size={13} style={{ position: 'absolute', left: 7, top: 8, color: '#7a8592' }} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search patient, Reg No., Rx No." style={{ paddingLeft: 24, width: 260 }} data-testid="cr-search" /></span></span>
        <button type="button" className="ecl-ibtn evs-save" onClick={newOne} data-testid="create-open"><Plus size={15} /><span>Create Prescription</span></button></div>
      {note && !modal && <p className="evs-note ok" role="status" data-testid="create-note">{note}</p>}
      {del && <Dialog title={`Delete prescription ${del.rx.rxNo || ''}`} onClose={() => setDel(null)} testid="rx-del-dialog" width={520} center>
        <p style={{ fontSize: 12.5, margin: '0 0 8px' }}>Patient: <b>{fullName(patientOf(db, del.rx.patientId)) || '-'}</b> · Medicines: {(del.rx.items || []).filter((m: any) => m.medicine).map((m: any) => m.medicine).join(', ') || '-'}</p>
        <p className="evs-sub" style={{ margin: '0 0 8px' }}>It is removed from this list and its pharmacy order is cancelled. The record is kept (marked Cancelled) for the patient history.</p>
        <label className="evs-f2"><span>Reason <b style={{ color: '#d32f2f' }}>*</b></span><div><input autoFocus value={del.why} onChange={(e) => setDel({ ...del, why: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') doDelete(); }} placeholder="e.g. Wrong medicine / wrong patient" data-testid="rx-del-reason" /></div></label>
        {delErr && <p className="evs-note bad" style={{ marginTop: 8 }}>{delErr}</p>}
        <div className="flex justify-end gap-2" style={{ marginTop: 12 }}>
          <button type="button" className="ecl-ibtn" style={{ background: '#6b7785' }} onClick={() => setDel(null)}><span>Cancel</span></button>
          <button type="button" className="ecl-ibtn evs-save" style={{ background: '#c62828' }} onClick={doDelete} data-testid="rx-del-confirm"><Trash2 size={15} /><span>Delete</span></button>
        </div>
      </Dialog>}
      <div className="evs-tabs" role="tablist" style={{ marginTop: 8, gridTemplateColumns: `repeat(${TABS.length}, minmax(0, 1fr))` }} data-testid="cr-tabs">{TABS.map(([k, l, n]) => <button key={k} type="button" role="tab" aria-selected={tab === k} className={`evs-tab ${tab === k ? 'on' : ''}`} style={{ whiteSpace: 'nowrap', padding: '9px 6px' }} onClick={() => setTab(k)} data-testid={`cr-tab-${k}`}>{l.toUpperCase()} ({n})</button>)}</div>
      <div style={{ overflowX: 'auto', padding: '8px 10px 12px' }}>
        {tab === 'recent' && <table className="evs-table" data-testid="rx-recent"><thead><tr>{['Rx No.', 'Date', 'Patient', 'Reg No.', 'Diagnosis', 'Medicines', 'Status', 'Pharmacy', ''].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{recent.map((r) => { const e = db.encounters.find((x) => x.id === r.encounterId); const o = db.pharmacyOrders.find((x) => x.prescriptionId === r.id); return <tr key={r.id} data-rx={r.id}><td><b>{r.rxNo || '-'}</b></td><td>{dateTimeOf(r.approvedAt || r.createdAt)}</td><td>{fullName(patientOf(db, r.patientId))}</td><td>{patientOf(db, r.patientId)?.uhid}</td><td>{r.diagnosis || '-'}</td><td>{(r.items || []).filter((m: any) => m.medicine).map((m: any) => m.medicine).join(', ') || '-'}</td>
            <td><b style={{ color: tone(r.status) }}>{r.status === 'Generated' ? 'Signed & sent' : r.status}</b></td><td>{o ? o.status : 'Not sent'}</td>
            <td className="whitespace-nowrap">{r.pdfData && <button type="button" onClick={() => viewPdf(String(r.pdfData))} title="View PDF" className="p-1" data-testid={`rx-pdf-${r.id}`}><Eye size={15} color="#1b7fc7" /></button>}{e && <button type="button" className="evs-link" style={{ marginLeft: 6 }} onClick={() => open(e)} data-testid={`rx-open-${r.id}`}>Open</button>}
              {(() => { const given = !!o && ((o.lines || []).some((l: any) => Number(l.dispensedQty) > 0) || o.status === 'Dispensed'); return <button type="button" onClick={() => { if (!given) { setDel({ rx: r, why: '' }); setDelErr(''); } }} disabled={given} title={given ? 'Medicines already dispensed by the pharmacy, so it cannot be deleted' : 'Delete prescription'} style={{ marginLeft: 8, padding: 2, opacity: given ? 0.35 : 1, cursor: given ? 'not-allowed' : 'pointer', verticalAlign: 'middle' }} data-testid={`rx-del-${r.id}`}><Trash2 size={15} color="#d32f2f" /></button>; })()}</td></tr>; })}
            {!recent.length && <tr><td colSpan={9} className="evs-none">No prescription yet. Click Create Prescription to write one.</td></tr>}</tbody></table>}
        {tab === 'drafts' && <table className="evs-table" data-testid="draft-list"><thead><tr>{['Patient', 'Reg No.', 'Diagnosis', 'Medicines', 'Updated', ''].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{drafts.map((r) => { const e = db.encounters.find((x) => x.id === r.encounterId); return <tr key={r.id}><td>{fullName(patientOf(db, r.patientId))}</td><td>{patientOf(db, r.patientId)?.uhid}</td><td>{r.diagnosis || '-'}</td><td>{(r.items || []).filter((m: any) => m.medicine).length}</td><td>{dateTimeOf(r.updatedAt || r.createdAt)}</td><td className="whitespace-nowrap">{e && btn('Resume draft', () => open(e), `resume-draft-${r.id}`)}<button type="button" onClick={() => { if (window.confirm('Delete this draft prescription?')) { try { discardDraft(r.id); setNote('Draft deleted.'); } catch (x) { setNote(errText(x)); } } }} title="Delete draft" style={{ marginLeft: 8, padding: 2, verticalAlign: 'middle' }} data-testid={`draft-del-${r.id}`}><Trash2 size={15} color="#d32f2f" /></button></td></tr>; })}
            {!drafts.length && <tr><td colSpan={6} className="evs-none">No unfinished draft.</td></tr>}</tbody></table>}
        {tab === 'earlier' && <><p className="evs-sub" style={{ marginBottom: 6 }}>Visits from earlier days that were started and not completed.</p><table className="evs-table" data-testid="rx-earlier"><thead><tr>{['Patient', 'Visit', 'Started', 'Diagnosis', 'Progress', ''].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{earlier.map((v) => <tr key={v.appt.id} data-earlier={v.appt.id}><td>{fullName(patientOf(db, v.appt.patientId))}</td><td>{v.enc?.encounterNo}</td><td>{dateTimeOf(v.enc?.startedAt)}</td><td>{(v.enc?.diagnoses || []).map((d: any) => d.name).join(', ') || 'Not recorded'}</td><td><ProgressStrip v={v} compact /></td><td>{btn('Continue', () => open(v.enc!), `earlier-rx-${v.enc?.encounterNo}`)}</td></tr>)}
            {!earlier.length && <tr><td colSpan={6} className="evs-none">No earlier visit is waiting for a prescription.</td></tr>}</tbody></table></>}
        {tab === 'unsent' && <table className="evs-table" data-testid="rx-approved-unsent"><thead><tr>{['Patient', 'Rx No.', 'Diagnosis', 'Approved', ''].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{approvedNotSent.map((r) => { const e = db.encounters.find((x) => x.id === r.encounterId); return <tr key={r.id}><td>{fullName(patientOf(db, r.patientId))}</td><td>{r.rxNo}</td><td>{r.diagnosis || '-'}</td><td>{dateTimeOf(r.approvedAt)}</td><td>{e && <Link href={`/doctor/consultation/workspace/${e.id}?step=pharmacy`} className="ecl-ibtn evs-save"><span>Generate PDF and send</span></Link>}</td></tr>; })}
            {!approvedNotSent.length && <tr><td colSpan={5} className="evs-none">Nothing is waiting.</td></tr>}</tbody></table>}
        {tab === 'progress' && <table className="evs-table" data-testid="rx-in-progress"><thead><tr>{['Patient', 'Visit', 'Started', 'Diagnosis', ''].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{inProgress.map((e) => <tr key={e.id}><td>{fullName(patientOf(db, e.patientId))}</td><td>{e.encounterNo}</td><td>{dateTimeOf(e.startedAt)}</td><td>{(e.diagnoses || []).map((d: any) => d.name).join(', ') || 'Not recorded'}</td><td>{btn('Write prescription', () => open(e), `new-rx-${e.encounterNo}`)}</td></tr>)}
            {!inProgress.length && <tr><td colSpan={5} className="evs-none">No visit in progress.</td></tr>}</tbody></table>}
      </div>

      {modal && (
        <div className="fixed inset-0 z-[95] flex items-start justify-center bg-black/40 p-4 pt-8 overflow-auto" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
          <div role="dialog" aria-label="Create Prescription" className="ecl ecl-opv" style={{ width: 1180, maxWidth: '100%' }} data-testid="cr-modal">
            <div className="ecl-rps-head"><h2 style={{ fontSize: 14 }}>{encId ? 'Write Prescription' : 'Create Prescription'}</h2><button type="button" onClick={close} className="ecl-rps-close" aria-label="Close" data-testid="cr-modal-close"><X size={14} strokeWidth={3} /></button></div>
            <div style={{ padding: '10px 14px 16px' }}>
              {note && <p className="evs-note ok" role="status" data-testid="create-note">{note}</p>}
              {encId ? <InlineWriter encId={encId} onClose={close} /> : (
                <section className="evs" style={{ margin: 0, minHeight: 0, padding: 12 }} data-testid="create-rx">
                  <h3 style={{ marginBottom: 8 }}>Choose the patient</h3>
                  <PatientSearchBox value={patient} onChange={setPatient} />
                  <div style={{ marginTop: 8 }}>
                    {!mine && <Row2 label="Treating doctor"><select value={pickDoc} onChange={(e) => setPickDoc(e.target.value)} data-testid="create-doctor"><option value="">Select the doctor</option>{doctorsOf(db).map((d) => <option key={d.id} value={d.id}>{d.name}{d.specialization ? ` · ${d.specialization}` : ''}</option>)}</select></Row2>}
                    {!mine && <p className="evs-sub" style={{ margin: '0 0 6px' }} data-testid="create-unlinked">Your login is not linked to a doctor in Staff master, so choose the doctor this prescription is written for.</p>}
                    {patient && <Row2 label="Reason for the visit"><input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Only needed when there is no appointment today, e.g. Fever for 3 days" data-testid="create-reason" /></Row2>}
                  </div>
                  {err && <p className="evs-note bad" role="alert">{err}</p>}
                  <div className="flex justify-end gap-2" style={{ marginTop: 8 }}><button type="button" onClick={close} className="ecl-ibtn evs-save" style={{ background: '#6b7480' }}><span>Cancel</span></button><button type="button" onClick={start} className="ecl-ibtn evs-save" data-testid="create-start"><Save size={15} /><span>Start new prescription</span></button></div>
                  <p className="evs-sub" style={{ marginTop: 6 }}>Next: complaint and examination, diagnosis, then the medicines, in this window. If the patient already has a visit in progress with you, that visit is used.</p>
                </section>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}