"use client";

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { FlaskConical, Plus, Printer, Save, Trash2, Eraser, UserRound } from 'lucide-react';
import { useAuthStore } from '@/lib/store';
import { useDb, DbError, type Row } from '@/data/db';
import { ageOf, dateTimeOf, doctorsOf, fullName, patientOf, staffName } from '@/data/receptionActions';
import { todayStr } from '@/data/slots';
import {
  ATTENDANCE, NURSE_FORMS, addAllergy, addCertificate, blankDx, completeConsultation, encounterOf, isActive, latestVitals, medKey, prescriptionOfEncounter, removeAllergy, removeCertificate,
  saveAdvice, saveComplaint, saveDiagnosis, saveExamination, saveNurseAssessment, saveVitals, stopMedication, type Allergy, type Certificate, type Dx,
} from '@/data/consultation';
import { buildCertificatePdf, type BuiltDoc } from '@/data/patientPdf';
import { OrderTestModal } from '@/features/clinical/ClinicalForms';
import { myDoctorId } from '@/features/doctor/DoctorAppointments';
import PdfViewerDialog from '@/features/reception/PdfViewerDialog';
import { CompleteStep, PharmacyStep, PrescriptionStep } from '@/features/consultation/ConsultationWorkspace';

const errText = (e: unknown) => (e instanceof DbError ? e.message : e instanceof Error ? e.message : 'Something went wrong. Please try again.');
type Section = 'nurse' | 'vitals' | 'allergies' | 'meds' | 'complaint' | 'history' | 'diagnosis' | 'investigation' | 'prescription' | 'advice' | 'certificate';
const MENU: [Section, string][] = [['nurse', 'NURSE ASSESSMENT'], ['vitals', 'VITAL SIGN'], ['allergies', 'ALLERGIES'], ['meds', 'CURRENT MEDICATION'], ['complaint', 'PRESENTING COMPLAINT'], ['history', 'HISTORY AND EXAMINATION'],
  ['diagnosis', 'DIAGNOSIS'], ['investigation', 'INVESTIGATION/PROCEDURE'], ['prescription', 'PRESCRIPTION MEDICINE'], ['advice', 'ADVICE'], ['certificate', 'MEDICAL CERTIFICATE']];
const STEP_TO_SECTION: Record<string, Section> = { exam: 'history', diagnosis: 'diagnosis', prescription: 'prescription', complete: 'prescription', pharmacy: 'prescription' };
const dmy = (d?: string) => (d ? String(d).slice(0, 10).split('-').reverse().join('/') : '');
const COMPLAINTS = ['Fever', 'Cough', 'Headache', 'Abdominal pain', 'Chest pain', 'Shortness of breath', 'Vomiting', 'Diarrhoea', 'Sore throat', 'Body ache', 'Dizziness', 'Back pain', 'Skin rash'];

interface P { enc: Row; patient: Row; readOnly: boolean; notify: (m: string, bad?: boolean) => void; doctorName: string }

/** eClinic "Patient Visits": the doctor's screen for one visit. Left menu of treatment sections, Medical Records and Consultation tabs. Everything is saved in the browser data against the encounter. */
export default function PatientVisitScreen({ id }: { id: string }) {
  const db = useDb(); const router = useRouter(); const params = useSearchParams(); const user = useAuthStore((s) => s.user);
  const enc = encounterOf(db, id);
  const [tab, setTab] = useState<'records' | 'consult'>('records');
  const [sec, setSec] = useState<Section>(STEP_TO_SECTION[params.get('step') || ''] || 'vitals');
  const [msg, setMsg] = useState<{ t: string; bad: boolean } | null>(null);
  const [release, setRelease] = useState(false);
  const [orderOpen, setOrderOpen] = useState(false);
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(null), 6000); return () => clearTimeout(t); }, [msg]);
  useEffect(() => { if (params.get('step') === 'complete' || params.get('step') === 'pharmacy') setTab('consult'); }, [params]);

  if (!enc) return <div className="evs-empty" data-testid="visit-missing">This visit was not found. It may have been removed. <Link href="/patients" className="underline">Back to the Visit Dashboard</Link></div>;
  const patient = patientOf(db, enc.patientId)!; const doctor = db.staff.find((s) => s.id === enc.doctorId);
  const mine = myDoctorId(db, user); const readOnly = !isActive(enc) || (!!mine && mine !== enc.doctorId);
  const rx = prescriptionOfEncounter(db, enc.id); const order = rx ? db.pharmacyOrders.find((o) => o.prescriptionId === rx.id) : undefined;
  const notify = (t: string, bad = false) => setMsg({ t, bad });
  const p: P = { enc, patient, readOnly, notify, doctorName: doctor?.name || user?.name || 'Doctor' };
  const a = ageOf(patient?.dob);

  const saveTop = () => {
    if (readOnly) return notify('This visit is read-only.', true);
    if (!release) return notify('Everything you enter is saved as you go. Tick Release to complete the visit.');
    try { completeConsultation(enc.id, { summaryNotes: enc.summaryNotes || enc.clinicalNotes || '', followUpDate: enc.followUpDate || rx?.followUpDate || '' }); router.push('/patients'); } catch (e) { notify(errText(e), true); }
  };

  return (
    <div className="evs" data-testid="visit-screen">
      <h1 className="evs-h1">Patient Visits</h1>
      <div className="evs-info" data-testid="visit-info"><span>Reg No.: <b>{patient?.uhid}</b></span><span>Name: <b>{fullName(patient)}</b></span><span>Age/Gender: <b>{a}/{String(patient?.gender || '')[0]}</b></span><span title={`Visit ${enc.encounterNo}`}><UserRound size={17} /></span></div>
      <div className="evs-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'records'} className={`evs-tab evs-tab-blue ${tab === 'records' ? 'on' : ''}`} onClick={() => setTab('records')} data-testid="tab-records">MEDICAL RECORDS</button>
        <button type="button" role="tab" aria-selected={tab === 'consult'} className={`evs-tab evs-tab-orange ${tab === 'consult' ? 'on' : ''}`} onClick={() => setTab('consult')} data-testid="tab-consult">CONSULTATION</button>
      </div>
      <div className="evs-bar"><span style={{ fontSize: 15 }}>Treatment Details</span>
        <span className="flex items-center gap-3"><label className="flex items-center gap-1.5 text-xs"><input type="checkbox" checked={release} onChange={(e) => setRelease(e.target.checked)} data-testid="release" disabled={readOnly} />Release</label>
          <button type="button" className="ecl-ibtn" style={{ width: 34, height: 28 }} title={release ? 'Save and release the patient' : 'Save'} onClick={saveTop} data-testid="visit-save"><Save size={16} /></button></span></div>
      {readOnly && <p className="evs-note">{enc.status === 'CONSULTATION_COMPLETED' ? 'This visit is complete. It is shown read-only.' : 'This visit belongs to another doctor. It is shown read-only.'}</p>}
      {msg && <p className={`evs-note ${msg.bad ? 'bad' : 'ok'}`} role={msg.bad ? 'alert' : 'status'} data-testid={msg.bad ? 'visit-error' : 'visit-flash'}>{msg.t}</p>}

      {tab === 'records' ? (
        <div className="evs-body">
          <nav className="evs-menu" data-testid="visit-menu">{MENU.map(([k, l]) => <button key={k} type="button" className={sec === k ? 'on' : ''} onClick={() => setSec(k)} data-testid={`menu-${k}`}>{l}</button>)}</nav>
          <section className="evs-panel" data-testid={`panel-${sec}`}>
            {sec === 'nurse' && <Nurse {...p} />}
            {sec === 'vitals' && <Vitals {...p} />}
            {sec === 'allergies' && <Allergies {...p} />}
            {sec === 'meds' && <Meds {...p} />}
            {sec === 'complaint' && <Complaint {...p} />}
            {sec === 'history' && <History {...p} onGo={setSec} />}
            {sec === 'diagnosis' && <Diagnosis {...p} />}
            {sec === 'investigation' && <Investigation {...p} onOrder={() => setOrderOpen(true)} />}
            {sec === 'prescription' && (enc.diagnosisSavedAt ? <div className="evs-light"><PrescriptionStep enc={enc} rx={rx} readOnly={readOnly} onOrder={() => setOrderOpen(true)} onApproved={(m) => notify(m)} /></div> : <p className="evs-hint">Save the diagnosis first. The prescription is prepared from it. <button type="button" className="underline" onClick={() => setSec('diagnosis')}>Open Diagnosis</button></p>)}
            {sec === 'advice' && <Advice {...p} />}
            {sec === 'certificate' && <Certificates {...p} />}
          </section>
        </div>
      ) : (
        <div className="evs-light evs-consult" data-testid="consult-tab">
          <PharmacyStep enc={enc} rx={rx} order={order} />
          <CompleteStep enc={enc} rx={rx} order={order} readOnly={readOnly} onDone={() => router.push('/patients')} />
        </div>
      )}
      {orderOpen && <OrderTestModal open onClose={() => setOrderOpen(false)} ctx={{ patientId: enc.patientId, doctorId: enc.doctorId, doctors: doctorsOf(db).map((d) => ({ id: d.id, name: d.name })), appointmentId: enc.appointmentId }} onDone={(m) => notify(m)} />}
    </div>
  );
}

const Row2 = ({ label, children, wide = false }: { label: string; children: React.ReactNode; wide?: boolean }) => <label className={`evs-f ${wide ? 'wide' : ''}`}><span>{label}</span><div>{children}</div></label>;
const SaveBtn = ({ onClick, label = 'Save', testId }: { onClick: () => void; label?: string; testId: string }) => <button type="button" className="ecl-ibtn evs-save" onClick={onClick} data-testid={testId} title={label}><Save size={16} /><span>{label}</span></button>;

// ---------------------------------------------------------------- nurse assessment
function Nurse({ enc, readOnly, notify }: P) {
  const [form, setForm] = useState(''); const [text, setText] = useState('');
  const saved: any[] = enc.nurseAssessments || [];
  const pick = (f: string) => { setForm(f); setText(saved.find((n) => n.form === f)?.text || ''); };
  const save = () => { try { saveNurseAssessment(enc.id, form, text); notify(`${form} saved.`); } catch (e) { notify(errText(e), true); } };
  return (<>
    <h3>Nurse Forms</h3>
    <div className="flex items-center gap-2 flex-wrap"><select value={form} onChange={(e) => pick(e.target.value)} data-testid="nurse-form" style={{ minWidth: 280 }}><option value="">Select</option>{NURSE_FORMS.map((f) => <option key={f}>{f}</option>)}</select>{!readOnly && form && <SaveBtn onClick={save} testId="nurse-save" />}</div>
    {form && <textarea rows={10} value={text} onChange={(e) => setText(e.target.value)} disabled={readOnly} placeholder={`${form} notes`} data-testid="nurse-text" style={{ marginTop: 10 }} />}
    {saved.length > 0 && <table className="evs-table" style={{ marginTop: 12 }}><thead><tr><th>Form</th><th>Saved</th><th>Note</th></tr></thead><tbody>{saved.map((n) => <tr key={n.form}><td>{n.form}</td><td>{dateTimeOf(n.savedAt)}</td><td>{String(n.text).slice(0, 90)}</td></tr>)}</tbody></table>}
  </>);
}

// ---------------------------------------------------------------- vital signs
function Vitals({ enc, patient, readOnly, notify, doctorName }: P) {
  const db = useDb(); const cur = latestVitals(db, enc.patientId, enc.appointmentId);
  const [sys, dia] = String(cur?.bp || '').split('/');
  const [f, setF] = useState<Record<string, string>>({ sys: sys || '', dia: dia || '', temperature: cur?.temperature || '', weight: cur?.weight || '', height: cur?.height || '', respiratoryRate: cur?.respiratoryRate || '', pulse: cur?.pulse || '', spo2: cur?.spo2 || '', sugarF: cur?.sugarF || '', sugarR: cur?.sugarR || '', comments: cur?.comments || '' });
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  const bmi = Number(f.weight) > 0 && Number(f.height) > 0 ? (Number(f.weight) / Math.pow(Number(f.height) / 100, 2)).toFixed(1) : '';
  const save = () => {
    try {
      if ((f.sys && !f.dia) || (!f.sys && f.dia)) throw new DbError('Enter both systolic and diastolic blood pressure');
      saveVitals(enc.id, { bp: f.sys && f.dia ? `${f.sys}/${f.dia}` : '', pulse: f.pulse, temperature: f.temperature, spo2: f.spo2, respiratoryRate: f.respiratoryRate, weight: f.weight, height: f.height, sugarF: f.sugarF, sugarR: f.sugarR, comments: f.comments, bmi } as any, doctorName);
      notify('Vital signs saved.');
    } catch (e) { notify(errText(e), true); }
  };
  const inp = (k: string, label: string, ro = false) => <Row2 label={label}><input value={ro ? bmi : f[k]} onChange={set(k)} readOnly={ro} disabled={readOnly || ro} data-testid={`v-${k}`} /></Row2>;
  const all = db.vitals.filter((v) => v.patientId === patient.id).sort((a, b) => String(b.recordedAt).localeCompare(String(a.recordedAt)));
  return (<>
    <h3>Vital Signs {!readOnly && <SaveBtn onClick={save} testId="vitals-save" />}</h3>
    <div className="evs-grid3">{inp('sys', 'Systolic B.P.')}{inp('dia', 'Diastolic B.P.')}{inp('temperature', 'Temperature (°F)')}{inp('weight', 'Weight (Kg)')}{inp('height', 'Height (cm)')}{inp('bmi', 'BMI (Kg/m2)', true)}{inp('respiratoryRate', 'Respiratory Rate (/Min)')}{inp('pulse', 'Heart Rate (BPM)')}{inp('spo2', 'SPO2')}{inp('sugarF', 'Blood Sugar(F)')}{inp('sugarR', 'Blood Sugar(R)')}</div>
    <Row2 label="Comments" wide><input value={f.comments} onChange={set('comments')} disabled={readOnly} data-testid="v-comments" /></Row2>
    <h3 style={{ marginTop: 14 }}>Current Vitals <span className="evs-link">Normal Range: BP 90-120 / 60-80, Pulse 60-100, SpO2 95-100</span></h3>
    <div style={{ overflowX: 'auto' }}><table className="evs-table" data-testid="vitals-table"><thead><tr>{['Visit Type', 'Date & Time', 'SBP', 'DBP', 'Temp.', 'RR', 'HR', 'SPO2', 'BS(F)', 'BS(R)', 'Vital Taken'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{all.map((v) => { const [s, d] = String(v.bp || '').split('/'); return <tr key={v.id}><td>Out-Patient</td><td>{dateTimeOf(v.recordedAt)}</td><td>{s}</td><td>{d}</td><td>{v.temperature}</td><td>{v.respiratoryRate}</td><td>{v.pulse}</td><td>{v.spo2}</td><td>{v.sugarF}</td><td>{v.sugarR}</td><td>{v.recordedBy}</td></tr>; })}{!all.length && <tr><td colSpan={11} className="evs-none">No vitals recorded yet.</td></tr>}</tbody></table></div>
  </>);
}

// ---------------------------------------------------------------- allergies
function Allergies({ patient, readOnly, notify }: P) {
  const db = useDb(); const p = patientOf(db, patient.id)!; const list: Allergy[] = p.allergies || [];
  const [f, setF] = useState({ name: '', reaction: '', severity: 'Mild', since: '' });
  const add = () => { try { addAllergy(p.id, f); setF({ name: '', reaction: '', severity: 'Mild', since: '' }); notify('Allergy recorded.'); } catch (e) { notify(errText(e), true); } };
  return (<>
    <h3>Allergies</h3>
    {!readOnly && <div className="evs-grid3"><Row2 label="Allergen"><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. Penicillin" data-testid="al-name" /></Row2><Row2 label="Reaction"><input value={f.reaction} onChange={(e) => setF({ ...f, reaction: e.target.value })} placeholder="e.g. Rash" data-testid="al-reaction" /></Row2>
      <Row2 label="Severity"><select value={f.severity} onChange={(e) => setF({ ...f, severity: e.target.value })} data-testid="al-sev">{['Mild', 'Moderate', 'Severe'].map((s) => <option key={s}>{s}</option>)}</select></Row2><Row2 label="Since"><input type="date" max={todayStr()} value={f.since} onChange={(e) => setF({ ...f, since: e.target.value })} /></Row2>
      <div className="flex items-end gap-2"><button type="button" className="ecl-ibtn" style={{ width: 40 }} onClick={add} title="Add allergy" data-testid="al-add"><Plus size={17} /></button></div></div>}
    <table className="evs-table" style={{ marginTop: 12 }} data-testid="al-table"><thead><tr><th>SN</th><th>Allergen</th><th>Reaction</th><th>Severity</th><th>Since</th><th /></tr></thead>
      <tbody>{list.map((a, i) => <tr key={a.id}><td>{i + 1}</td><td>{a.name}</td><td>{a.reaction}</td><td>{a.severity}</td><td>{dmy(a.since)}</td><td>{!readOnly && <button type="button" onClick={() => { try { removeAllergy(p.id, a.id); } catch (e) { notify(errText(e), true); } }} title="Remove" data-testid={`al-del-${i}`}><Trash2 size={14} color="#d32f2f" /></button>}</td></tr>)}{!list.length && <tr><td colSpan={6} className="evs-none">No known allergies recorded.</td></tr>}</tbody></table>
  </>);
}

// ---------------------------------------------------------------- current medication
function Meds({ patient, readOnly, notify }: P) {
  const db = useDb(); const p = patientOf(db, patient.id)!; const [show, setShow] = useState<'current' | 'previous'>('current'); const t = todayStr(); const stopped = p.stoppedMeds || {};
  const rows = useMemo(() => db.prescriptions.filter((r) => r.patientId === patient.id && r.status !== 'Draft' && r.status !== 'Cancelled').flatMap((r) => (r.items || []).map((m: any, i: number) => {
    const start = String(r.approvedAt || r.issuedAt || r.createdAt || '').slice(0, 10) || t; const end = new Date(Date.parse(`${start}T00:00:00`) + (Number(m.duration) || 0) * 86400000).toISOString().slice(0, 10);
    const key = medKey(r.id, i); const isStopped = !!stopped[key]; return { key, m, start, end, current: !isStopped && end >= t };
  })).sort((a, b) => b.start.localeCompare(a.start)), [db.prescriptions, patient.id, stopped, t]);
  const shown = rows.filter((x) => (show === 'current' ? x.current : !x.current));
  return (<>
    <div className="flex items-center justify-between"><h3>Current Medication</h3><span className="text-xs flex gap-4"><label><input type="radio" checked={show === 'current'} onChange={() => setShow('current')} data-testid="meds-current" /> Current Medication</label><label><input type="radio" checked={show === 'previous'} onChange={() => setShow('previous')} data-testid="meds-previous" /> Previous Medication</label></span></div>
    <div style={{ overflowX: 'auto' }}><table className="evs-table" data-testid="meds-table"><thead><tr>{['Medicine', 'Dosage', 'Frequency', 'Food Relation', 'Route', 'Prescribe Date', 'End Date', 'Stop'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{shown.map(({ key, m, start, end, current }) => <tr key={key}><td>{m.medicine}{m.strength ? ` ${m.strength}` : ''}</td><td>{m.dosage}</td><td>{m.frequency}</td><td>{m.food}</td><td>{m.route}</td><td>{dmy(start)}</td><td>{dmy(end)}</td>
        <td>{current && !readOnly && <button type="button" className="evs-stop" title="Stop this medicine" onClick={() => { try { stopMedication(patient.id, key); notify(`${m.medicine} stopped.`); } catch (e) { notify(errText(e), true); } }} data-testid={`stop-${key}`} />}</td></tr>)}
        {!shown.length && <tr><td colSpan={8} className="evs-none">{show === 'current' ? 'No current medication.' : 'No previous medication.'}</td></tr>}</tbody></table></div>
  </>);
}

// ---------------------------------------------------------------- presenting complaint
function Complaint({ enc, readOnly, notify }: P) {
  const db = useDb(); const appt = db.appointments.find((a) => a.id === enc.appointmentId);
  const [text, setText] = useState(enc.chiefComplaint || ''); const [q, setQ] = useState('');
  const add = () => { const v = q.trim(); if (!v) return; setText((t) => (t ? `${t}, ${v}` : v)); setQ(''); };
  const save = () => { try { saveComplaint(enc.id, text); notify('Presenting complaint saved.'); } catch (e) { notify(errText(e), true); } };
  return (<>
    <h3>Presenting Complaint {!readOnly && <SaveBtn onClick={save} testId="complaint-save" />}</h3>
    <datalist id="complaint-list">{COMPLAINTS.map((c) => <option key={c} value={c} />)}</datalist>
    {!readOnly && <div className="flex gap-2" style={{ marginBottom: 8 }}><input list="complaint-list" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} placeholder="Search Presenting Complaint" data-testid="complaint-search" /><button type="button" className="ecl-ibtn" style={{ width: 40 }} onClick={add} title="Add" data-testid="complaint-add"><Plus size={17} /></button></div>}
    <textarea rows={7} value={text} onChange={(e) => setText(e.target.value)} disabled={readOnly} placeholder="Presenting Complaint" data-testid="complaint-text" />
    <h4>Initial Complaint</h4><textarea rows={4} readOnly value={appt?.reason || ''} placeholder="Initial Complaint" className="evs-ro" data-testid="complaint-initial" />
  </>);
}

// ---------------------------------------------------------------- history and examination
function History({ enc, readOnly, notify, onGo }: P & { onGo: (s: Section) => void }) {
  const [f, setF] = useState({ generalExam: enc.generalExam || '', systemicExam: enc.systemicExam || '', physicalFindings: enc.physicalFindings || '', observations: enc.observations || '', clinicalNotes: enc.clinicalNotes || '' });
  const save = () => {
    if (!String(enc.chiefComplaint || '').trim()) { notify('Enter the presenting complaint first.', true); return onGo('complaint'); }
    try { saveExamination(enc.id, { chiefComplaint: enc.chiefComplaint, ...f }); notify('History and examination saved. Diagnosis is now open.'); } catch (e) { notify(errText(e), true); }
  };
  const ta = (k: keyof typeof f, label: string, rows = 3) => <Row2 label={label} wide><textarea rows={rows} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} disabled={readOnly} data-testid={`exam-${k}`} /></Row2>;
  return (<><h3>History and Examination {!readOnly && <SaveBtn onClick={save} testId="exam-save" />}</h3>{ta('generalExam', 'General examination')}{ta('systemicExam', 'Systemic examination')}{ta('physicalFindings', 'Physical findings')}{ta('observations', 'Doctor observations')}{ta('clinicalNotes', 'Clinical notes')}</>);
}

// ---------------------------------------------------------------- diagnosis
function Diagnosis({ enc, readOnly, notify, doctorName }: P) {
  const list: (Dx & Record<string, any>)[] = enc.diagnoses || [];
  const blank = () => ({ attendance: 'Emergency/Acute', dxType: 'Provisional', name: '', category: list.length ? 'Secondary' : 'Primary', drg: '', icd10: '', dxStatus: 'New', adverse: '' });
  const [f, setF] = useState(blank());
  useEffect(() => { setF((x) => ({ ...x, category: list.length ? x.category : 'Primary' })); }, [list.length]);
  const toDx = (x: any): Dx & Record<string, any> => ({ ...blankDx(x.category), type: x.category, name: x.name, icd10: x.icd10, status: x.dxType === 'Principal' ? 'Confirmed' : 'Provisional', notes: '', attendance: x.attendance, dxType: x.dxType, drg: x.drg, dxStatus: x.dxStatus, adverse: x.adverse, by: doctorName });
  const persist = (next: Dx[], ok: string) => { try { saveDiagnosis(enc.id, next); notify(ok); return true; } catch (e) { notify(errText(e), true); return false; } };
  const add = () => { if (!f.name.trim()) return notify('Enter the diagnosis.', true); if (persist([...list, toDx(f)], 'Diagnosis saved.')) setF({ ...blank(), category: 'Secondary' }); };
  const del = (i: number) => persist(list.filter((_, j) => j !== i), 'Diagnosis removed.');
  const sel = (k: string, opts: string[], blankOpt = false) => <select value={(f as any)[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} disabled={readOnly} data-testid={`dx-${k}`}>{blankOpt && <option value="">Select</option>}{opts.map((o) => <option key={o}>{o}</option>)}</select>;
  return (<>
    <h3>Diagnosis</h3>
    {!readOnly && <div className="evs-grid2">
      <Row2 label="Attendance">{sel('attendance', ATTENDANCE)}</Row2><span />
      <Row2 label="Type">{sel('dxType', ['Provisional', 'Principal'])}</Row2><Row2 label="Category">{sel('category', ['Primary', 'Secondary'])}</Row2>
      <Row2 label="Diagnosis"><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} data-testid="dx-name" /></Row2><span />
      <Row2 label="D-GRG Code"><input value={f.drg} onChange={(e) => setF({ ...f, drg: e.target.value })} data-testid="dx-drg" /></Row2><Row2 label="ICD-10"><input value={f.icd10} onChange={(e) => setF({ ...f, icd10: e.target.value })} placeholder="ICD-10" data-testid="dx-icd10" /></Row2>
      <Row2 label="Status of Diagnosis">{sel('dxStatus', ['New', 'Follow-up', 'Resolved'])}</Row2><Row2 label="Adverse Effect">{sel('adverse', ['None', 'Allergic reaction', 'Drug side effect'], true)}</Row2>
      <div className="flex gap-2 justify-end" style={{ gridColumn: '1 / -1' }}><button type="button" className="ecl-ibtn" style={{ width: 40 }} onClick={add} title="Add diagnosis" data-testid="dx-add"><Plus size={17} /></button><button type="button" className="ecl-ibtn" style={{ width: 40 }} onClick={() => setF(blank())} title="Clear" data-testid="dx-clear"><Eraser size={17} /></button></div></div>}
    <div style={{ overflowX: 'auto' }}><table className="evs-table" data-testid="dx-table"><thead><tr>{['SN', 'Attendance', 'Type', 'Category', 'Diagnosis', 'Visit Type', 'ICD-10', 'D-GRG Code', 'Status Of Diagnosis', 'Adverse Effect', 'User Name', ''].map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
      <tbody>{list.map((d, i) => <tr key={i}><td>{i + 1}</td><td>{d.attendance || ''}</td><td>{d.dxType || d.status}</td><td>{d.type}</td><td>{d.name}</td><td>Out-Patient</td><td>{d.icd10}</td><td>{d.drg || ''}</td><td>{d.dxStatus || ''}</td><td>{d.adverse || ''}</td><td>{d.by || ''}</td><td>{!readOnly && <button type="button" onClick={() => del(i)} title="Remove" data-testid={`dx-del-${i}`}><Trash2 size={14} color="#d32f2f" /></button>}</td></tr>)}
        {!list.length && <tr><td colSpan={12} className="evs-none">No diagnosis recorded.</td></tr>}</tbody></table></div>
  </>);
}

// ---------------------------------------------------------------- investigation / procedure
function Investigation({ enc, readOnly, onOrder }: P & { onOrder: () => void }) {
  const db = useDb(); const rows = db.diagnosticOrders.filter((o) => o.patientId === enc.patientId && (o.encounterId === enc.id || o.appointmentId === enc.appointmentId)).sort((a, b) => String(b.orderedAt || b.createdAt).localeCompare(String(a.orderedAt || a.createdAt)));
  return (<>
    <h3>Investigation / Procedure {!readOnly && <button type="button" className="ecl-ibtn evs-save" onClick={onOrder} data-testid="order-test"><FlaskConical size={16} /><span>Order lab / radiology test</span></button>}</h3>
    <table className="evs-table" data-testid="inv-table"><thead><tr>{['SN', 'Request No.', 'Category', 'Test', 'Priority', 'Status', 'Ordered'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{rows.map((o, i) => <tr key={o.id}><td>{i + 1}</td><td>{o.requestNo}</td><td>{o.category}</td><td>{o.testName}</td><td>{o.priority}</td><td>{o.status}</td><td>{dateTimeOf(o.orderedAt || o.createdAt)}</td></tr>)}{!rows.length && <tr><td colSpan={7} className="evs-none">No investigation ordered for this visit.</td></tr>}</tbody></table>
  </>);
}

// ---------------------------------------------------------------- advice
function Advice({ enc, readOnly, notify }: P) {
  const [f, setF] = useState({ advice: enc.adviceText || '', investigationAdvice: enc.investigationAdviceText || '', followUpDate: enc.followUpDate || '' });
  const save = () => { try { saveAdvice(enc.id, f); notify('Advice saved.'); } catch (e) { notify(errText(e), true); } };
  const min = new Date(Date.parse(`${todayStr()}T00:00:00`) + 86400000).toISOString().slice(0, 10);
  return (<><h3>Advice {!readOnly && <SaveBtn onClick={save} testId="advice-save" />}</h3>
    <Row2 label="Advice for the patient" wide><textarea rows={5} value={f.advice} onChange={(e) => setF({ ...f, advice: e.target.value })} disabled={readOnly} data-testid="advice-text" /></Row2>
    <Row2 label="Investigation advice" wide><textarea rows={3} value={f.investigationAdvice} onChange={(e) => setF({ ...f, investigationAdvice: e.target.value })} disabled={readOnly} placeholder="Tests to do before the next visit" data-testid="advice-inv" /></Row2>
    <Row2 label="Follow-up date"><input type="date" min={min} value={f.followUpDate} onChange={(e) => setF({ ...f, followUpDate: e.target.value })} disabled={readOnly} data-testid="advice-follow" /></Row2></>);
}

// ---------------------------------------------------------------- medical certificate
function Certificates({ enc, patient, readOnly, notify, doctorName }: P) {
  const db = useDb(); const [f, setF] = useState({ type: 'Sick leave', fromDate: todayStr(), toDate: todayStr(), remarks: '' }); const [view, setView] = useState<Certificate | null>(null);
  const list: Certificate[] = enc.certificates || [];
  const add = () => { try { addCertificate(enc.id, f, doctorName); notify('Medical certificate issued.'); setF({ ...f, remarks: '' }); } catch (e) { notify(errText(e), true); } };
  return (<>
    <h3>Medical Certificate</h3>
    {!readOnly && <div className="evs-grid3"><Row2 label="Type"><select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })} data-testid="cert-type">{['Sick leave', 'Fitness certificate', 'Medical certificate'].map((t) => <option key={t}>{t}</option>)}</select></Row2>
      <Row2 label="From"><input type="date" value={f.fromDate} onChange={(e) => setF({ ...f, fromDate: e.target.value })} data-testid="cert-from" /></Row2><Row2 label="To"><input type="date" value={f.toDate} onChange={(e) => setF({ ...f, toDate: e.target.value })} data-testid="cert-to" /></Row2>
      <Row2 label="Remarks" wide><input value={f.remarks} onChange={(e) => setF({ ...f, remarks: e.target.value })} data-testid="cert-remarks" /></Row2>
      <div className="flex items-end"><button type="button" className="ecl-ibtn" style={{ width: 40 }} onClick={add} title="Issue certificate" data-testid="cert-add"><Plus size={17} /></button></div></div>}
    <table className="evs-table" style={{ marginTop: 12 }} data-testid="cert-table"><thead><tr><th>SN</th><th>Type</th><th>From</th><th>To</th><th>Remarks</th><th>Issued</th><th /></tr></thead>
      <tbody>{list.map((c, i) => <tr key={c.id}><td>{i + 1}</td><td>{c.type}</td><td>{dmy(c.fromDate)}</td><td>{dmy(c.toDate)}</td><td>{c.remarks}</td><td>{dateTimeOf(c.issuedAt)}</td>
        <td style={{ whiteSpace: 'nowrap' }}><button type="button" onClick={() => setView(c)} title="Print" data-testid={`cert-print-${i}`}><Printer size={15} /></button>{!readOnly && <button type="button" style={{ marginLeft: 8 }} onClick={() => { try { removeCertificate(enc.id, c.id); } catch (e) { notify(errText(e), true); } }} title="Remove" data-testid={`cert-del-${i}`}><Trash2 size={14} color="#d32f2f" /></button>}</td></tr>)}
        {!list.length && <tr><td colSpan={7} className="evs-none">No certificate issued for this visit.</td></tr>}</tbody></table>
    {view && <PdfViewerDialog docName="MedicalCertificate" build={() => buildCertificatePdf(db, patient, view, staffName(db, enc.doctorId))} onClose={() => setView(null)} />}
  </>);
}
