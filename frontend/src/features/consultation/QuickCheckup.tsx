"use client";

import React, { useState } from 'react';
import { Save, Send } from 'lucide-react';
import { useDb, update, create, DbError, type Row } from '@/data/db';
import { downloadPdf } from '@/data/prescriptionPdf';
import { addDays, todayStr } from '@/data/slots';
import { LAB_TESTS, RADIOLOGY_TESTS, orderTest } from '@/data/clinical';
import { blankDx, completeConsultation, discardDraft, isNurseUser, prescriptionOfEncounter, saveDiagnosis, saveVitals, sendForApproval, waitsForDoctor, type Dx } from '@/data/consultation';
import { CertificatePanel, RxPanel } from '@/features/consultation/VisitPanels';
import { RequestFormModal } from '@/features/diagnostics/Diagnostics';
import { Dialog } from '@/features/ipd/parts';
import { useAuthStore } from '@/lib/store';
import { cancelAdmissionRequest, createAdmissionRequest } from '@/data/ipdRequests';
import { ICU_TYPES } from '@/data/otIcu';

// Emergency visits only: triage colour and the next step. Admit / ICU / OT raise the existing IPD admission request (urgency Emergency) for reception.
export const TRIAGE = [['Red', '#d32f2f', 'Critical - immediate'], ['Yellow', '#f9a825', 'Urgent'], ['Green', '#2e7d32', 'Stable']] as const;
const DISPOSITIONS = ['Discharge home', 'Admit to IPD', 'Transfer to ICU', 'Emergency OT'] as const;

const errText = (e: unknown) => (e instanceof DbError ? e.message : e instanceof Error ? e.message : 'Something went wrong. Please try again.');

interface Props { enc: Row; patient: Row; readOnly: boolean; notify: (m: string, bad?: boolean) => void; doctorName: string; onDone: (message?: string) => void; renderVitals?: () => React.ReactNode; embedded?: boolean }

const OUTLINE: React.CSSProperties = { display: 'inline-block', width: 'auto', minWidth: 160, height: 34, padding: '0 18px', background: '#fff', border: '1px solid #1f8ee3', borderRadius: 3, color: '#1f8ee3', fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap', cursor: 'pointer' };
/** A titled block of the form: light-blue header, white body. */
const Block = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div style={{ border: '1px solid #cfe3f5', borderRadius: 4, marginBottom: 14, background: '#fff' }}>
    <div style={{ background: '#e8f3fc', padding: '7px 14px', fontWeight: 700, fontSize: 13, color: '#0f4c81', borderBottom: '1px solid #cfe3f5' }}>{title}</div>
    <div style={{ padding: '16px 16px 6px' }}>{children}</div>
  </div>
);
/** One aligned row: fixed-width label on the left, field on the right. */
const Line = ({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) => (
  <div style={{ display: 'grid', gridTemplateColumns: '170px 1fr', alignItems: 'start', columnGap: 12, marginBottom: 12 }}>
    <span style={{ fontSize: 13, paddingTop: 7, color: '#334155' }}>{label}{required && <b style={{ color: '#c62828' }}> *</b>}</span><div style={{ minWidth: 0 }}>{children}</div>
  </div>
);

export default function QuickCheckup({ enc, patient, readOnly, notify, doctorName, onDone, renderVitals, embedded = false }: Props) {
  const db = useDb(); const rx = prescriptionOfEncounter(db, enc.id);
  const initial = String(enc.summaryNotes || (enc.diagnoses || []).map((d: Dx) => d.name).filter(Boolean).join(', ') || '');
  const [notes, setNotes] = useState(initial);
  const [vit, setVit] = useState(false); const [cert, setCert] = useState(false);
  const [mode, setMode] = useState<'none' | 'upload' | 'type'>(readOnly ? (rx ? 'type' : enc.uploadedRx ? 'upload' : 'none') : rx?.status === 'Draft' && (rx.items || []).some((m: Row) => m.medicine) ? 'type' : 'none'); // new checkups open on No Prescription; a draft with medicines shows them; a finished visit shows what was saved
  const [file, setFile] = useState<{ name: string; data: string; size: number; type: string } | null>(null);
  const [fu, setFu] = useState<string>(String(enc.followUpDate || rx?.followUpDate || ''));
  const user = useAuthStore((s) => s.user);
  const waiting = isNurseUser(user) && waitsForDoctor(rx);
  const toDoctor = isNurseUser(user) && !waiting && mode === 'type' && rx?.status === 'Draft'; // medicines of a nurse go to the doctor first
  const [typing, setTyping] = useState(false);
  const fuBad = !readOnly && !!fu && fu <= todayStr();
  const isEr = db.appointments.find((a) => a.id === enc.appointmentId)?.visitType === 'Emergency';
  const [triage, setTriage] = useState<string>(String(enc.triage || ''));
  const [dispo, setDispo] = useState<string>(String(enc.erDisposition || 'Discharge home'));
  const [icuType, setIcuType] = useState<string>('ICU'); const [surgery, setSurgery] = useState('');
  const saveDx = () => { if (!(enc.diagnoses || []).length || notes.trim() !== initial) saveDiagnosis(enc.id, notes.trim() ? [{ ...blankDx(), name: notes.trim().slice(0, 300), status: 'Final' }] : []); };
  const pickMode = (m: 'none' | 'upload' | 'type') => { setMode(m); if (m === 'type') { try { saveDx(); } catch (e) { notify(errText(e), true); } } };
  const onFile = (f?: File) => {
    if (!f) return setFile(null);
    if (f.size > 3 * 1024 * 1024) { notify('The file is larger than 3 MB. Choose a smaller photo or PDF.', true); return; }
    const r = new FileReader(); r.onload = () => setFile({ name: f.name, data: String(r.result), size: f.size, type: f.type || 'application/octet-stream' }); r.readAsDataURL(f);
  };
  const send = () => {
    if (readOnly) return notify('This visit is read-only.', true);
    try {
      if (fuBad) throw new DbError('The follow-up date must be after today. Choose a later date or clear it.');
      if (toDoctor && typing) throw new DbError('A medicine is typed but not in the list yet. Add or update it first, or clear it.');
      if (isEr && !triage) throw new DbError('Choose the emergency priority (Red, Yellow or Green).');
      if (isEr && dispo !== 'Discharge home' && notes.trim().length < 3) throw new DbError('Type the diagnosis / checkup notes first: they go on the admission request.');
      if (isEr && dispo === 'Emergency OT' && surgery.trim().length < 3) throw new DbError('Type the surgery / procedure needed.');
      saveDx();
      if (isEr) {
        const already = db.ipdAdmissionRequests.some((r) => r.patientId === enc.patientId && ['Pending', 'Accepted'].includes(String(r.status)) && String(r.notes || '').includes(`(${enc.encounterNo})`));
        if (dispo !== 'Discharge home' && !already) {
          const need = dispo === 'Transfer to ICU' ? `${icuType} bed needed` : dispo === 'Emergency OT' ? `Emergency surgery needed: ${surgery.trim()}` : 'Admit to ward';
          createAdmissionRequest({ patientId: enc.patientId, admissionType: 'Emergency', departmentId: String(enc.departmentId || ''), doctorId: String(enc.doctorId || ''), urgency: 'Emergency',
            provisionalDiagnosis: notes.trim().slice(0, 300), notes: `From Emergency (${enc.encounterNo}), priority ${triage}: ${need}` }, user);
        }
        update('encounters', enc.id, { triage, erDisposition: dispo, erDispositionNote: dispo === 'Transfer to ICU' ? icuType : dispo === 'Emergency OT' ? surgery.trim() : '' });
      }
      if (toDoctor) {
        sendForApproval(rx!.id, String(user?.name || 'Nurse')); update('encounters', enc.id, { summaryNotes: notes.trim(), followUpDate: fu });
        const m = `Checkup saved. The prescription was sent to ${db.staff.find((s) => s.id === rx!.doctorId)?.name || 'the doctor'} for approval.`; notify(m); return onDone(m);
      }
      const draft = prescriptionOfEncounter(db, enc.id);
      if (draft && draft.status === 'Draft' && !waitsForDoctor(draft) && mode !== 'type') {
        if ((draft.items || []).some((m: any) => String(m?.medicine || '').trim())) throw new DbError('This visit has medicines typed but not approved. Choose Type Medicines to approve them, or remove them first.');
        discardDraft(draft.id); // an empty draft is only leftover: it should not block the checkup
      }
      if (mode === 'upload' && file) {
        create('patientDocuments', { patientId: enc.patientId, docType: 'Previous Prescriptions', title: `Prescription - ${enc.encounterNo}`, fileName: file.name, fileSize: file.size, fileData: file.data, fileType: file.type, verified: 'Yes', notes: `Encounter ${enc.encounterNo}` });
        update('encounters', enc.id, { uploadedRx: file.name });
      }
      completeConsultation(enc.id, { summaryNotes: notes.trim(), followUpDate: fu });
      notify(isEr && dispo !== 'Discharge home' ? `Checkup saved. Emergency admission request (${dispo}) sent to reception.` : 'Checkup saved and sent to reception.'); onDone();
    } catch (e) { notify(errText(e), true); }
  };
  const p = { enc, patient, readOnly, notify, doctorName };

  return (
    <section className={embedded ? '' : 'evs-panel'} data-testid="quick-checkup" style={embedded ? undefined : { maxWidth: 860, margin: '0 auto' }}>
      <div className="flex items-baseline justify-between" style={{ marginBottom: 12 }}>{embedded ? <span /> : <h3 style={{ margin: 0 }}>Quick Checkup</h3>}<span className="text-xs" style={{ color: '#64748b' }}>All fields are optional</span></div>

      {isEr && <div style={{ border: '1px solid #f3b4b4', borderLeft: '5px solid #d32f2f', borderRadius: 4, marginBottom: 14, background: '#fff' }} data-testid="qc-er">
        <div style={{ background: '#fdecea', padding: '7px 14px', fontWeight: 700, fontSize: 13, color: '#b71c1c', borderBottom: '1px solid #f3b4b4' }}>🚨 Emergency</div>
        <div style={{ padding: '16px 16px 6px' }}>
          <Line label="Emergency Priority *">
            <div className="flex gap-2 flex-wrap" style={{ paddingTop: 2 }}>
              {TRIAGE.map(([k, c, d]) => <button key={k} type="button" disabled={readOnly} onClick={() => setTriage(k)} data-testid={`qc-triage-${k}`}
                style={{ padding: '5px 14px', fontSize: 12.5, fontWeight: 700, borderRadius: 3, border: `2px solid ${c}`, background: triage === k ? c : '#fff', color: triage === k ? '#fff' : c, cursor: readOnly ? 'default' : 'pointer' }}>{k} · {d}</button>)}
            </div>
          </Line>
          <Line label="Next Step">
            <div className="flex gap-5 flex-wrap text-sm" style={{ paddingTop: 6 }}>
              {DISPOSITIONS.map((k) => <label key={k} className="flex items-center gap-1.5" style={{ whiteSpace: 'nowrap' }}><input type="radio" name="qc-dispo" checked={dispo === k} onChange={() => setDispo(k)} disabled={readOnly} data-testid={`qc-dispo-${k}`} />{k}</label>)}
            </div>
            {!readOnly && dispo === 'Transfer to ICU' && <div style={{ marginTop: 8 }}><select value={icuType} onChange={(e) => setIcuType(e.target.value)} data-testid="qc-icu-type" style={{ width: 200 }}>{ICU_TYPES.map((t) => <option key={t}>{t}</option>)}</select></div>}
            {!readOnly && dispo === 'Emergency OT' && <div style={{ marginTop: 8 }}><input value={surgery} onChange={(e) => setSurgery(e.target.value)} placeholder="Surgery / procedure needed" data-testid="qc-surgery" style={{ width: '100%' }} /></div>}
            {readOnly && enc.erDispositionNote && <div className="text-xs" style={{ marginTop: 6, color: '#475569' }}>{enc.erDispositionNote}</div>}
            {!readOnly && dispo !== 'Discharge home' && <p className="text-xs" style={{ marginTop: 6, color: '#b71c1c' }}>On save, an <b>Emergency admission request</b> goes to reception, who admits the patient and gives the bed{dispo === 'Transfer to ICU' ? ' (ICU bed)' : dispo === 'Emergency OT' ? '; book the OT from the admission' : ''}.</p>}
          </Line>
        </div>
      </div>}

      <Block title="1. Consultation">
        <Line label="Diagnosis / Checkup Notes"><textarea rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} onBlur={() => { if (mode === 'type' && notes.trim()) pickMode('type'); /* the open prescription follows the notes */ }} disabled={readOnly} placeholder="Type the diagnosis or checkup notes" data-testid="qc-notes" style={{ width: '100%', minHeight: 84 }} /></Line>
        <Line label="Vitals"><button type="button" style={OUTLINE} onClick={() => setVit(true)} data-testid="qc-vitals">Add vitals</button></Line>
      </Block>

      <Block title="2. Prescription">
        <Line label="Prescription">
          <div className="flex gap-6 flex-wrap text-sm" style={{ paddingTop: 6 }}>{([['upload', 'Upload Photo/PDF'], ['type', 'Type Medicines'], ['none', 'No Prescription']] as const).map(([k, l]) => <label key={k} className="flex items-center gap-1.5" style={{ whiteSpace: 'nowrap' }}><input type="radio" name="qc-rx" checked={mode === k} onChange={() => pickMode(k)} disabled={readOnly} data-testid={`qc-rx-${k}`} />{l}</label>)}</div>
          {mode === 'upload' && readOnly && <div style={{ marginTop: 8, fontSize: 13 }}>{enc.uploadedRx ? (() => { const d: any = db.patientDocuments.find((x) => x.patientId === enc.patientId && x.fileName === enc.uploadedRx); return d?.fileData ? <button type="button" onClick={() => downloadPdf(d.fileData, d.fileName)} style={{ color: '#1f8ee3', textDecoration: 'underline' }}>{enc.uploadedRx}</button> : <span>{enc.uploadedRx}</span>; })() : 'No file was uploaded.'}</div>}
          {mode === 'upload' && !readOnly && <div style={{ marginTop: 8 }}><input type="file" accept="image/*,application/pdf" onChange={(e) => onFile(e.target.files?.[0])} disabled={readOnly} data-testid="qc-file" /></div>}
          {mode === 'type' && <div style={{ marginTop: 8 }}><RxPanel {...p} onTyping={setTyping} /></div>}
        </Line>
        {/* always shown: a test can be ordered without a prescription */}
        <Line label="Tests">
          <VisitTests enc={{ ...enc, diagnoses: [{ name: notes.trim() }] }} readOnly={readOnly} notify={notify} />
        </Line>
      </Block>

      <Block title="3. Follow-up & Certificate">
        <Line label="Follow-up Date"><input type="date" value={fu} min={addDays(todayStr(), 1)} onChange={(e) => setFu(e.target.value)} disabled={readOnly} data-testid="qc-followup" style={{ width: 200, ...(fuBad ? { borderColor: '#c62828' } : {}) }} />{fuBad && <div role="alert" style={{ marginTop: 4, fontSize: 12, color: '#c62828' }} data-testid="qc-followup-bad">Choose a date after today, or <button type="button" onClick={() => setFu('')} style={{ textDecoration: 'underline' }} data-testid="qc-followup-clear">clear it</button>.</div>}</Line>
        <Line label="Medical Certificate"><button type="button" style={OUTLINE} onClick={() => setCert(true)} data-testid="qc-cert">Issue a certificate</button></Line>
      </Block>

      {!readOnly && <div style={{ textAlign: 'right' }}><button type="button" className="ecl-ibtn evs-save" onClick={send} disabled={waiting} data-testid="qc-send">{toDoctor ? <Send size={16} /> : <Save size={16} />}<span>{waiting ? "Waiting for doctor's approval" : toDoctor ? 'Save & Send to Doctor' : 'Save & Send to Reception'}</span></button></div>}

      {vit && <Dialog title="Vital Signs" onClose={() => setVit(false)} testid="qc-vitals-dialog" width={560} center><SimpleVitals enc={enc} readOnly={readOnly} notify={notify} doctorName={doctorName} onClose={() => setVit(false)} /></Dialog>}
      {cert && <Dialog title="Medical Certificate" onClose={() => setCert(false)} testid="qc-cert-dialog" width={900} center><CertificatePanel {...p} /></Dialog>}
    </section>
  );
}

/** The admission request raised from this emergency visit (its note carries the encounter no.), newest first. */
export const erRequestOf = (db: any, enc: Row): Row | undefined => (db.ipdAdmissionRequests || [])
  .filter((r: Row) => r.patientId === enc.patientId && String(r.notes || '').includes(`(${enc.encounterNo})`))
  .sort((a: Row, b: Row) => String(b.requestedAt).localeCompare(String(a.requestedAt)))[0];

/**
 * Edit the emergency priority and next step of a finished emergency visit.
 * While reception has not acted, the old request is withdrawn and a new one raised; once accepted, the change is refused
 * (ICU / OT / discharge then go through the admission's own screens).
 */
export function EmergencyEditDialog({ enc, onClose, notify }: { enc: Row; onClose: () => void; notify: (m: string, bad?: boolean) => void }) {
  const db = useDb(); const user = useAuthStore((s) => s.user);
  const req = erRequestOf(db, enc);
  const [triage, setTriage] = useState<string>(String(enc.triage || ''));
  const [dispo, setDispo] = useState<string>(String(enc.erDisposition || 'Discharge home'));
  const [icuType, setIcuType] = useState<string>(enc.erDisposition === 'Transfer to ICU' && enc.erDispositionNote ? String(enc.erDispositionNote) : 'ICU');
  const [surgery, setSurgery] = useState<string>(enc.erDisposition === 'Emergency OT' ? String(enc.erDispositionNote || '') : '');
  const [dx, setDx] = useState<string>(String(enc.summaryNotes || (enc.diagnoses || []).map((d: Dx) => d.name).filter(Boolean).join(', ') || ''));
  const [err, setErr] = useState('');
  const save = () => {
    setErr('');
    try {
      if (!triage) throw new DbError('Choose the emergency priority (Red, Yellow or Green).');
      if (dispo === 'Emergency OT' && surgery.trim().length < 3) throw new DbError('Type the surgery / procedure needed.');
      if (dispo !== 'Discharge home' && dx.trim().length < 3) throw new DbError('Type the diagnosis (at least 3 characters): it goes on the admission request.');
      const note = dispo === 'Transfer to ICU' ? icuType : dispo === 'Emergency OT' ? surgery.trim() : '';
      const changed = dispo !== String(enc.erDisposition || 'Discharge home') || note !== String(enc.erDispositionNote || '') || triage !== String(enc.triage || '');
      if (req && req.status === 'Accepted' && changed && dispo !== String(enc.erDisposition || '')) throw new DbError('Reception has already accepted the admission request, so the next step cannot be changed here. Use Bed Transfer / ICU / OT / Discharge on the admission.');
      if (req && req.status === 'Pending' && changed) cancelAdmissionRequest(String(req.id), user); // withdraw the old request; a new one is raised below if still needed
      const stillOpen = req && req.status === 'Accepted';
      if (dispo !== 'Discharge home' && !stillOpen && (changed || !req || req.status === 'Rejected')) {
        const need = dispo === 'Transfer to ICU' ? `${icuType} bed needed` : dispo === 'Emergency OT' ? `Emergency surgery needed: ${surgery.trim()}` : 'Admit to ward';
        createAdmissionRequest({ patientId: enc.patientId, admissionType: 'Emergency', departmentId: String(enc.departmentId || ''), doctorId: String(enc.doctorId || ''), urgency: 'Emergency',
          provisionalDiagnosis: dx.trim().slice(0, 300), notes: `From Emergency (${enc.encounterNo}), priority ${triage}: ${need}` }, user);
      }
      update('encounters', enc.id, { triage, erDisposition: dispo, erDispositionNote: note });
      notify(dispo === 'Discharge home' ? `Saved: priority ${triage}, discharge home${req && req.status === 'Pending' ? '. The admission request was withdrawn.' : '.'}` : `Saved: priority ${triage}, ${dispo}. Emergency admission request sent to reception.`);
      onClose();
    } catch (e) { setErr(errText(e)); }
  };
  return (
    <Dialog title="Edit Emergency Priority & Next Step" onClose={onClose} testid="er-edit-dialog" width={760} center>
      {err && <p className="evs-note bad" role="alert">{err}</p>}
      <p className="text-xs" style={{ margin: '0 0 12px', color: '#475569' }}>
        Admission request: {req ? <b style={{ color: req.status === 'Pending' ? '#d98a3a' : req.status === 'Accepted' ? '#1d7a43' : '#9aa3ad' }}>{req.status === 'Rejected' && req.receptionNote === 'Cancelled by requester' ? 'Withdrawn' : req.status}</b> : <b>none</b>}{req?.notes ? ` · ${req.notes}` : ''}
      </p>
      <Line label="Emergency Priority *">
        <div className="flex gap-2 flex-wrap" style={{ paddingTop: 2 }}>
          {TRIAGE.map(([k, c, d]) => <button key={k} type="button" onClick={() => setTriage(k)} data-testid={`er-edit-triage-${k}`}
            style={{ padding: '5px 14px', fontSize: 12.5, fontWeight: 700, borderRadius: 3, border: `2px solid ${c}`, background: triage === k ? c : '#fff', color: triage === k ? '#fff' : c, cursor: 'pointer' }}>{k} · {d}</button>)}
        </div>
      </Line>
      <Line label="Next Step">
        <div className="flex gap-5 flex-wrap text-sm" style={{ paddingTop: 6 }}>
          {DISPOSITIONS.map((k) => <label key={k} className="flex items-center gap-1.5" style={{ whiteSpace: 'nowrap' }}><input type="radio" name="er-edit-dispo" checked={dispo === k} onChange={() => setDispo(k)} data-testid={`er-edit-dispo-${k}`} />{k}</label>)}
        </div>
        {dispo === 'Transfer to ICU' && <div style={{ marginTop: 8 }}><select value={icuType} onChange={(e) => setIcuType(e.target.value)} style={{ width: 200 }}>{ICU_TYPES.map((t) => <option key={t}>{t}</option>)}</select></div>}
        {dispo === 'Emergency OT' && <div style={{ marginTop: 8 }}><input value={surgery} onChange={(e) => setSurgery(e.target.value)} placeholder="Surgery / procedure needed" style={{ width: '100%' }} /></div>}
      </Line>
      {dispo !== 'Discharge home' && <Line label="Diagnosis *"><input value={dx} onChange={(e) => setDx(e.target.value)} placeholder="Goes on the admission request" style={{ width: '100%' }} data-testid="er-edit-dx" /></Line>}
      <div style={{ textAlign: 'right', marginTop: 8 }}><button type="button" className="ecl-ibtn evs-save" onClick={save} data-testid="er-edit-save"><Save size={16} /><span>Save Changes</span></button></div>
    </Dialog>
  );
}

/** Simple vitals for a normal checkup: BP, temperature, pulse, SpO2, weight, height. All optional. */
function SimpleVitals({ enc, readOnly, notify, doctorName, onClose }: { enc: Row; readOnly: boolean; notify: (m: string, bad?: boolean) => void; doctorName: string; onClose: () => void }) {
  const db = useDb(); const old: any = db.vitals.find((v) => v.appointmentId === enc.appointmentId) || {};
  const [sys, dia] = String(old.bp || '').split('/');
  const [f, setF] = useState({ sys: sys || '', dia: dia || '', temperature: String(old.temperature ?? ''), pulse: String(old.pulse ?? ''), spo2: String(old.spo2 ?? ''), weight: String(old.weight ?? ''), height: String(old.height ?? '') });
  const set = (k: string, v: string) => setF((x) => ({ ...x, [k]: v }));
  const num = (k: keyof typeof f, label: string, unit: string) => (
    <Line label={`${label} (${unit})`}><input type="number" inputMode="decimal" value={f[k]} onChange={(e) => set(k, e.target.value)} disabled={readOnly} data-testid={`sv-${k}`} style={{ width: 160 }} /></Line>
  );
  const save = () => {
    if ((f.sys && !f.dia) || (!f.sys && f.dia)) return notify('Enter both blood pressure values (top and bottom).', true);
    try {
      saveVitals(enc.id, { bp: f.sys && f.dia ? `${f.sys}/${f.dia}` : '', pulse: f.pulse, temperature: f.temperature, spo2: f.spo2, respiratoryRate: String(old.respiratoryRate ?? ''), weight: f.weight, height: f.height } as any, doctorName);
      notify('Vitals saved.'); onClose();
    } catch (e) { notify(errText(e), true); }
  };
  return (
    <div data-testid="simple-vitals">
      <Line label="Blood Pressure (mmHg)"><span className="flex items-center gap-2"><input type="number" placeholder="Top" value={f.sys} onChange={(e) => set('sys', e.target.value)} disabled={readOnly} data-testid="sv-sys" style={{ width: 80 }} />/<input type="number" placeholder="Bottom" value={f.dia} onChange={(e) => set('dia', e.target.value)} disabled={readOnly} data-testid="sv-dia" style={{ width: 80 }} /></span></Line>
      {num('temperature', 'Temperature', '°F')}
      {num('pulse', 'Pulse', 'per min')}
      {num('spo2', 'SpO2', '%')}
      {num('weight', 'Weight', 'kg')}
      {num('height', 'Height', 'cm')}
      {!readOnly && <div style={{ textAlign: 'right', marginTop: 8 }}><button type="button" className="ecl-ibtn evs-save" onClick={save} data-testid="sv-save"><Save size={16} /><span>Save Vitals</span></button></div>}
    </div>
  );
}
/** Order a lab or radiology test: eClinic-style pop-up with a searchable test list that also accepts typed text. */
/** The tests of one visit: ordered with the same full request forms as Lab & Radiology, and listed below the buttons. */
export function VisitTests({ enc, readOnly, notify }: { enc: Row; readOnly: boolean; notify: (m: string, bad?: boolean) => void }) {
  const db = useDb(); const [order, setOrder] = useState<'' | 'Laboratory' | 'Radiology'>('');
  const orderedTests = ((db as any).diagnosticOrders || []).filter((o: any) => o.appointmentId === enc.appointmentId && o.status !== 'Cancelled');
  const nTests = orderedTests.length;
  return (<>
    {!readOnly && <div className="flex flex-wrap gap-2">
      <button type="button" style={OUTLINE} onClick={() => setOrder('Laboratory')} data-testid="qc-lab">Lab Request</button>
      <button type="button" style={OUTLINE} onClick={() => setOrder('Radiology')} data-testid="qc-rad">Radiology Request</button></div>}
    {nTests > 0 ? <ul style={{ margin: '7px 0 0', paddingLeft: 18, fontSize: 12.5, color: '#334155' }} data-testid="qc-test-list">{orderedTests.map((o: any) => <li key={o.id}>{o.testName} <span style={{ color: '#6b7480' }}>· {o.category}{o.status ? ` · ${o.status}` : ''}</span></li>)}</ul> : readOnly && <div style={{ paddingTop: 7, fontSize: 12.5, color: '#6b7480' }}>No tests ordered</div>}
    {order && <RequestFormModal category={order} enc={enc} onClose={() => setOrder('')} onDone={notify} />}
  </>);
}

export function OrderTestDialog({ enc, onClose, notify }: { enc: Row; onClose: () => void; notify: (m: string, bad?: boolean) => void }) {
  const [category, setCategory] = useState('Laboratory'); const [priority, setPriority] = useState('Routine'); const [test, setTest] = useState(''); const [notes, setNotes] = useState(''); const [err, setErr] = useState(''); const [openL, setOpenL] = useState(false);
  const list: string[] = category === 'Laboratory' ? LAB_TESTS : RADIOLOGY_TESTS;
  const save = () => {
    if (!test.trim()) return setErr('Choose or type the test');
    try { orderTest({ patientId: enc.patientId, doctorId: enc.doctorId, appointmentId: enc.appointmentId, category, testName: test.trim(), priority, notes }); notify(`${category} test ordered: ${test.trim()}`); onClose(); } catch (e) { setErr(errText(e)); }
  };
  return (
    <Dialog title="Order Lab / Radiology Test" onClose={onClose} testid="order-dialog" width={720}>
      {err && <p className="evs-note bad" role="alert">{err}</p>}
      <Line label="Category" required><select value={category} onChange={(e) => { setCategory(e.target.value); setTest(''); }} data-testid="order-category" style={{ width: '100%' }}><option>Laboratory</option><option>Radiology</option></select></Line>
      <Line label="Priority"><select value={priority} onChange={(e) => setPriority(e.target.value)} style={{ width: '100%' }}><option>Routine</option><option>Urgent</option><option>Emergency</option></select></Line>
      <Line label="Test" required>
        <div style={{ position: 'relative' }}>
          <input value={test} onChange={(e) => { setTest(e.target.value); setOpenL(true); }} onFocus={() => setOpenL(true)} onBlur={() => setTimeout(() => setOpenL(false), 150)} placeholder="Search, select or type a test" autoComplete="off" data-testid="order-test-pick" style={{ width: '100%' }} />
          {openL && <div style={{ position: 'absolute', zIndex: 20, left: 0, right: 0, top: '100%', maxHeight: 200, overflowY: 'auto', background: '#fff', border: '1px solid #1f8ee3', boxShadow: '0 4px 10px rgba(0,0,0,.15)' }}>
            {list.filter((x) => x.toLowerCase().includes(test.trim().toLowerCase())).slice(0, 60).map((x) => <div key={x} onMouseDown={(e) => { e.preventDefault(); setTest(x); setOpenL(false); }} style={{ padding: '6px 10px', fontSize: 13, cursor: 'pointer', background: x === test ? '#e6f2fc' : undefined }}>{x}</div>)}
            {test.trim() && !list.some((x) => x.toLowerCase() === test.trim().toLowerCase()) && <div onMouseDown={(e) => { e.preventDefault(); setOpenL(false); }} style={{ padding: '6px 10px', fontSize: 13, cursor: 'pointer', color: '#1f8ee3' }}>Use &quot;{test.trim()}&quot;</div>}
          </div>}
        </div>
      </Line>
      <Line label="Clinical notes"><input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Why the test is needed" style={{ width: '100%' }} /></Line>
      <div className="flex justify-end gap-2" style={{ marginTop: 8 }}><button type="button" className="ecl-ibtn evs-save" style={{ background: '#6b7480' }} onClick={onClose}><span>Cancel</span></button><button type="button" className="ecl-ibtn evs-save" onClick={save} data-testid="order-save"><Save size={16} /><span>Order Test</span></button></div>
    </Dialog>
  );
}
