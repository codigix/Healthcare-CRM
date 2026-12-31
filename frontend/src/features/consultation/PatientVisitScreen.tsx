"use client";

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Plus, Save, Trash2, Eraser, UserRound } from 'lucide-react';
import { useAuthStore } from '@/lib/store';
import { useDataLoading } from '@/data/serverStore';
import { useDb, update, create, DbError, type Row } from '@/data/db';
import { ageOf, dateTimeOf, doctorsOf, fullName, patientOf, staffName } from '@/data/receptionActions';
import { todayStr } from '@/data/slots';
import { FREQUENCIES, LAB_TESTS, RADIOLOGY_TESTS, orderTest } from '@/data/clinical';
import {
  ATTENDANCE, AVPU, isNurseUser, MOBILITY, NURSE_FORMS, triageScore, addAllergy, blankDx, completeConsultation, encounterOf, isActive, latestVitals, medKey, prescriptionOfEncounter, removeAllergy,
  saveComplaint, saveDiagnosis, saveExamination, saveNurseAssessment, saveVitals, stopMedication, addOwnMed, removeOwnMed, FOOD, ROUTES, ICD10, type Allergy, type Dx,
} from '@/data/consultation';
import { myDoctorId } from '@/features/doctor/DoctorAppointments';
import { CompleteStep, PharmacyStep } from '@/features/consultation/ConsultationWorkspace';
import { AdvicePanel, CertificatePanel, InvestigationPanel, RxPanel } from '@/features/consultation/VisitPanels';
import { Dialog } from '@/features/ipd/parts';
import { SearchSelect, type Opt } from '@/features/consultation/SearchSelect';
import { addDiagnosisName, diagnosisNames } from '@/data/diagnosisMaster';
import ConsultationList from '@/features/consultation/ConsultationList';
import QuickCheckup, { OrderTestDialog } from '@/features/consultation/QuickCheckup';
import TriageDialog from '@/features/consultation/TriageDialog';
import MedicalRecords, { REC_MENU, type RecSection } from '@/features/consultation/MedicalRecords';

const errText = (e: unknown) => (e instanceof DbError ? e.message : e instanceof Error ? e.message : 'Something went wrong. Please try again.');
type Section = 'nurse' | 'vitals' | 'allergies' | 'meds' | 'complaint' | 'history' | 'diagnosis' | 'investigation' | 'prescription' | 'advice' | 'certificate' | 'pharmacy' | 'complete';
const MENU: [Section, string][] = [['nurse', 'NURSE ASSESSMENT'], ['vitals', 'VITAL SIGN'], ['allergies', 'ALLERGIES'], ['meds', 'CURRENT MEDICATION'], ['complaint', 'PRESENTING COMPLAINT'], ['history', 'HISTORY AND EXAMINATION'],
  ['diagnosis', 'DIAGNOSIS'], ['investigation', 'INVESTIGATION/PROCEDURE'], ['prescription', 'PRESCRIPTION MEDICINE'], ['advice', 'ADVICE'], ['certificate', 'MEDICAL CERTIFICATE'], ['pharmacy', 'PDF & PHARMACY'], ['complete', 'COMPLETE VISIT']];
const STEP_TO_SECTION: Record<string, Section> = { exam: 'diagnosis', diagnosis: 'diagnosis', prescription: 'prescription', complete: 'complete', pharmacy: 'pharmacy' };
const dmy = (d?: string) => (d ? String(d).slice(0, 10).split('-').reverse().join('/') : '');
const COMPLAINTS = ['Fever', 'Cough', 'Headache', 'Abdominal pain', 'Chest pain', 'Shortness of breath', 'Vomiting', 'Diarrhoea', 'Sore throat', 'Body ache', 'Dizziness', 'Back pain', 'Skin rash'];

interface P { enc: Row; patient: Row; readOnly: boolean; notify: (m: string, bad?: boolean) => void; doctorName: string }

/** eClinic "Patient Visits": the doctor's screen for one visit. Left menu of treatment sections, Medical Records and Consultation tabs. Everything is saved in the browser data against the encounter. */
export default function PatientVisitScreen({ id }: { id: string }) {
  const db = useDb(); const router = useRouter(); const params = useSearchParams(); const user = useAuthStore((s) => s.user);
  const loading = useDataLoading();
  const enc = encounterOf(db, id) ?? (loading ? ({ id: '' } as Row) : undefined); // the screen is drawn before the visit is here
  const [tab, setTab] = useState<'records' | 'consult'>('consult');
  const [sec, setSec] = useState<Section>(STEP_TO_SECTION[params.get('step') || ''] || 'vitals');
  const [rsec, setRsec] = useState<RecSection>('visits');
  const [msg, setMsg] = useState<{ t: string; bad: boolean } | null>(null);
  const [release, setRelease] = useState(false);
  const [orderOpen, setOrderOpen] = useState(false);
  const [detailed, setDetailed] = useState(false); // the old detailed screen is hidden: only the Quick Checkup form is shown
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(null), 6000); return () => clearTimeout(t); }, [msg]);

  const isNurse = isNurseUser(user);
  useEffect(() => { if (isNurse && enc?.appointmentId) router.replace(`/nurse/visit/${enc.appointmentId}`); }, [isNurse, enc?.appointmentId]); // eslint-disable-line react-hooks/exhaustive-deps
  if (isNurse && enc) return <div className="py-16 text-center text-sm text-gray-400">Opening the nurse visit...</div>;
  if (!enc) return <div className="evs-empty" data-testid="visit-missing">This visit was not found. It may have been removed. <Link href="/patients" className="underline">Back to the Visit Dashboard</Link></div>;
  const patient = patientOf(db, enc.patientId) ?? ({ id: '' } as Row); const doctor = db.staff.find((s) => s.id === enc.doctorId);
  const mine = myDoctorId(db, user); const readOnly = !loading && (!isActive(enc) || (!!mine && mine !== enc.doctorId));
  const rx = prescriptionOfEncounter(db, enc.id); const order = rx ? db.pharmacyOrders.find((o) => o.prescriptionId === rx.id) : undefined;
  const notify = (t: string, bad = false) => setMsg({ t, bad });
  const p: P = { enc, patient, readOnly, notify, doctorName: doctor?.name || user?.name || 'Doctor' };
  const a = ageOf(patient?.dob);

  const saveTop = () => {
    if (readOnly) return notify('This visit is read-only.', true);
    if (!release) return notify('Everything you enter is saved as you go. Tick Release to complete the visit.');
    try { completeConsultation(enc.id, { summaryNotes: enc.summaryNotes || enc.clinicalNotes || '', followUpDate: enc.followUpDate || rx?.followUpDate || '' }); router.push('/patients'); } catch (e) { notify(errText(e), true); }
  };

  if (tab === 'consult' && !detailed) return (<>
    <ConsultationList />
    <Dialog title="Quick Checkup" onClose={() => router.push('/doctor/consultations')} testid="quick-dialog" width={880} center>
      {msg && <p className={`evs-note ${msg.bad ? 'bad' : 'ok'}`} role={msg.bad ? 'alert' : 'status'} data-testid={msg.bad ? 'visit-error' : 'visit-flash'}>{msg.t}</p>}
      <QuickCheckup embedded {...p} onDone={() => router.push('/doctor/consultations')} />
    </Dialog>
  </>);

  return (
    <div className="evs" data-testid="visit-screen">
      <h1 className="evs-h1">Patient Visits</h1>
      <div className="evs-info" data-testid="visit-info"><span>Reg No.: <b>{patient?.uhid}</b></span><span>Name: <b>{fullName(patient)}</b></span><span>Age/Gender: <b>{a}/{String(patient?.gender || '')[0]}</b></span><span title={`Visit ${enc.encounterNo}`}><UserRound size={17} /></span></div>
      <div className="evs-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'records'} className={`evs-tab ${tab === 'records' ? 'on' : ''}`} onClick={() => setTab('records')} data-testid="tab-records">MEDICAL RECORDS</button>
        <button type="button" role="tab" aria-selected={tab === 'consult'} className={`evs-tab ${tab === 'consult' ? 'on' : ''}`} onClick={() => setTab('consult')} data-testid="tab-consult">CONSULTATION</button>
      </div>
      <div className="evs-bar"><span style={{ fontSize: 15 }}>{tab === 'records' ? 'Medical Records' : 'Treatment Details'}</span>
        <span className="flex items-center gap-3"><label className="flex items-center gap-1.5 text-xs"><input type="checkbox" checked={release} onChange={(e) => setRelease(e.target.checked)} data-testid="release" disabled={readOnly} />Release</label>
          <button type="button" className="ecl-ibtn" style={{ width: 34, height: 28 }} title={release ? 'Save and release the patient' : 'Save'} onClick={saveTop} data-testid="visit-save"><Save size={16} /></button></span></div>
      {readOnly && <p className="evs-note">{enc.status === 'CONSULTATION_COMPLETED' ? 'This visit is complete. It is shown read-only.' : 'This visit belongs to another doctor. It is shown read-only.'}</p>}
      {msg && <p className={`evs-note ${msg.bad ? 'bad' : 'ok'}`} role={msg.bad ? 'alert' : 'status'} data-testid={msg.bad ? 'visit-error' : 'visit-flash'}>{msg.t}</p>}

      {tab === 'records' ? (
        <div className="evs-body">
          <nav className="evs-menu" data-testid="records-menu">{REC_MENU.filter(([k]) => !['medhist', 'social', 'clinical', 'documents'].includes(k)).map(([k, l]) => <button key={k} type="button" className={rsec === k ? 'on' : ''} onClick={() => setRsec(k)} data-testid={`rec-${k}`}>{l}</button>)}</nav>
          <section className="evs-panel" data-testid={`rpanel-${rsec}`}><MedicalRecords section={rsec} patient={patient} readOnly={readOnly} notify={notify} currentEncId={enc.id} allergies={<Allergies {...p} />} meds={<Meds {...p} />} diagnosis={<Diagnosis {...p} />} /></section>
        </div>
      ) : !detailed ? (
        null
      ) : (
        <div className="evs-body">
          <nav className="evs-menu" data-testid="visit-menu"><button type="button" onClick={() => setDetailed(false)} data-testid="menu-quick" style={{ fontWeight: 700 }}>← QUICK CHECKUP</button>{MENU.filter(([k]) => k !== 'pharmacy' && k !== 'nurse' && k !== 'complaint' && k !== 'history' && k !== 'advice').map(([k, l]) => <button key={k} type="button" className={sec === k ? 'on' : ''} onClick={() => setSec(k)} data-testid={`menu-${k}`}>{l}</button>)}</nav>
          <section className="evs-panel" data-testid={`panel-${sec}`}>
            {sec === 'nurse' && <Nurse {...p} />}
            {sec === 'vitals' && <Vitals {...p} />}
            {sec === 'allergies' && <Allergies {...p} />}
            {sec === 'meds' && <Meds {...p} />}
            {sec === 'complaint' && <Complaint {...p} />}
            {sec === 'history' && <History {...p} onGo={setSec} />}
            {sec === 'diagnosis' && <Diagnosis {...p} />}
            {sec === 'investigation' && <InvestigationPanel {...p} onOrder={() => setOrderOpen(true)} />}
            {sec === 'prescription' && <RxPanel {...p} onOrder={() => setOrderOpen(true)} />}
            {sec === 'advice' && <AdvicePanel {...p} />}
            {sec === 'certificate' && <CertificatePanel {...p} />}
            {sec === 'pharmacy' && <div className="evs-light" data-testid="consult-tab"><PharmacyStep enc={enc} rx={rx} order={order} /></div>}
            {sec === 'complete' && <div className="evs-light"><CompleteStep enc={enc} rx={rx} order={order} readOnly={readOnly} onDone={() => router.push('/patients')} /></div>}
          </section>
        </div>
      )}
      {orderOpen && <OrderTestDialog enc={enc} onClose={() => setOrderOpen(false)} notify={(m, bad) => notify(m, bad)} />}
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

// ---------------------------------------------------------------- vital signs (shared by the doctor's and the nurse's visit screen)
const TRIAGE_BG: Record<string, string> = { RED: '#f08a80', ORANGE: '#f6a43a', YELLOW: '#fff200', GREEN: '#79c844' };
export function Vitals({ enc, patient, readOnly, notify, doctorName, save: saveFn }: P & { save?: (v: any, by: string) => void }) {
  const db = useDb(); const cur = latestVitals(db, enc.patientId, enc.appointmentId); const [triage, setTriage] = useState(false);
  const [sys, dia] = String(cur?.bp || '').split('/');
  const [f, setF] = useState<Record<string, string>>({ sys: sys || '', dia: dia || '', temperature: cur?.temperature || '', weight: cur?.weight || '', height: cur?.height || '', respiratoryRate: cur?.respiratoryRate || '', pulse: cur?.pulse || '', spo2: cur?.spo2 || '', sugarF: cur?.sugarF || '', sugarR: cur?.sugarR || '', urineOutput: cur?.urineOutput || '', avpu: cur?.avpu || '', trauma: cur?.trauma || '', mobility: cur?.mobility || '', oxygen: cur?.oxygen || '', comments: cur?.comments || '' });
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  const bmi = Number(f.weight) > 0 && Number(f.height) > 0 ? (Number(f.weight) / Math.pow(Number(f.height) / 100, 2)).toFixed(1) : '';
  const live = triageScore({ bp: f.sys ? `${f.sys}/${f.dia}` : '', pulse: f.pulse, temperature: f.temperature, respiratoryRate: f.respiratoryRate, avpu: f.avpu, trauma: f.trauma, mobility: f.mobility });
  const save = () => {
    try {
      const v = { bp: f.sys && f.dia ? `${f.sys}/${f.dia}` : '', pulse: f.pulse, temperature: f.temperature, spo2: f.spo2, respiratoryRate: f.respiratoryRate, weight: f.weight, height: f.height, sugarF: f.sugarF, sugarR: f.sugarR, urineOutput: f.urineOutput, avpu: f.avpu, trauma: f.trauma, mobility: f.mobility, oxygen: f.oxygen, comments: f.comments, bmi };
      if (saveFn) saveFn(v, doctorName); else saveVitals(enc.id, v as any, doctorName);
      notify('Vital signs saved.');
    } catch (e) { notify(errText(e), true); }
  };
  const clear = () => setF({ sys: '', dia: '', temperature: '', weight: '', height: '', respiratoryRate: '', pulse: '', spo2: '', sugarF: '', sugarR: '', urineOutput: '', avpu: '', trauma: '', mobility: '', oxygen: '', comments: '' });
  const inp = (k: string, label: string, ro = false) => <Row2 label={label}><input value={ro ? bmi : f[k]} onChange={set(k)} readOnly={ro} disabled={readOnly || ro} data-testid={`v-${k}`} /></Row2>;
  const sel = (k: string, label: string, opts: string[]) => <Row2 label={label}><select value={f[k]} onChange={set(k)} disabled={readOnly} data-testid={`v-${k}`}><option value="">Select</option>{opts.map((o) => <option key={o}>{o}</option>)}</select></Row2>;
  const all = db.vitals.filter((v) => v.patientId === patient.id).sort((a, b) => String(b.recordedAt).localeCompare(String(a.recordedAt)));
  return (<>
    <h3>Vital Signs <span className="flex items-center gap-2">{live && <button type="button" className="evs-score" style={{ background: TRIAGE_BG[live.color] }} onClick={() => setTriage(true)} title="Triage score. Click for the triage table" data-testid="v-live-score">Score {live.score} · {live.color}</button>}
      {!readOnly && <><button type="button" className="ecl-ibtn" style={{ width: 36, height: 28 }} onClick={save} title="Save" data-testid="vitals-save"><Save size={16} /></button><button type="button" className="ecl-ibtn" style={{ width: 36, height: 28 }} onClick={clear} title="Clear" data-testid="vitals-clear"><Eraser size={16} /></button></>}</span></h3>
    <div className="evs-grid3">{inp('sys', 'Systolic B.P.')}{inp('dia', 'Diastolic B.P.')}{inp('temperature', 'Temperature (°F)')}{inp('weight', 'Weight (Kg)')}{inp('height', 'Height (cm)')}{inp('bmi', 'BMI (Kg/m2)', true)}{inp('respiratoryRate', 'Respiratory Rate (/Min)')}{inp('pulse', 'Heart Rate (BPM)')}{inp('urineOutput', 'Urine Output')}{inp('sugarF', 'Blood Sugar(F)')}{inp('sugarR', 'Blood Sugar(R)')}{inp('spo2', 'SPO2')}
      {sel('avpu', 'AVPU', AVPU)}{sel('trauma', 'Trauma', ['No', 'Yes'])}{sel('mobility', 'Mobility', MOBILITY)}{sel('oxygen', 'Oxygen supplementation', ['No', 'Yes'])}</div>
    <Row2 label="Comments" wide><input value={f.comments} onChange={set('comments')} disabled={readOnly} data-testid="v-comments" /></Row2>
    <h3 style={{ marginTop: 14 }}>Current Vitals <button type="button" className="evs-link" style={{ background: 'none', border: 0, cursor: 'pointer' }} onClick={() => setTriage(true)} title="Open the triage score table" data-testid="normal-range">Normal Range</button></h3>
    <div style={{ overflowX: 'auto' }}><table className="evs-table" data-testid="vitals-table"><thead><tr>{['Visit Type', 'Score', 'Date & Time', 'SBP', 'DBP', 'Temp.', 'RR', 'HR', 'Urine OP', 'BS(F)', 'BS(R)', 'SPO2', 'AVPU', 'Trauma', 'Mobility', 'Vital Taken'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{all.map((v) => { const [s, d] = String(v.bp || '').split('/'); return <tr key={v.id}><td>Out-Patient</td><td style={{ background: v.triage ? TRIAGE_BG[v.triage] : undefined, textAlign: 'center', cursor: v.triage ? 'pointer' : 'default' }} onClick={() => v.triage && setTriage(true)} data-testid="vitals-score">{v.score !== undefined && v.score !== '' ? v.score : ''}</td><td>{dateTimeOf(v.recordedAt)}</td><td>{s}</td><td>{d}</td><td>{v.temperature}</td><td>{v.respiratoryRate}</td><td>{v.pulse}</td><td>{v.urineOutput}</td><td>{v.sugarF}</td><td>{v.sugarR}</td><td>{v.spo2}</td><td>{v.avpu}</td><td>{v.trauma}</td><td>{v.mobility}</td><td>{v.recordedBy}</td></tr>; })}{!all.length && <tr><td colSpan={16} className="evs-none">No records found.</td></tr>}</tbody></table></div>
    {triage && <TriageDialog onClose={() => setTriage(false)} score={live?.score ?? all[0]?.score} color={live?.color ?? all[0]?.triage} />}
  </>);
}

// ---------------------------------------------------------------- allergies
export function Allergies({ patient, readOnly, notify }: P) {
  const db = useDb(); const p = patientOf(db, patient.id) ?? patient; const list: Allergy[] = p.allergies || [];
  const [f, setF] = useState({ type: '', name: '', reaction: '', severity: 'Mild', since: '' });
  const add = () => { try { addAllergy(p.id, f); setF({ type: '', name: '', reaction: '', severity: 'Mild', since: '' }); notify('Allergy recorded.'); } catch (e) { notify(errText(e), true); } };
  return (<>
    <h3>Allergies</h3>
    {!readOnly && <div className="evs-grid3"><Row2 label="Allergy Type *"><select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })} data-testid="al-type"><option value="">Select</option>{['Drug', 'Food', 'Environmental', 'Insect', 'Other'].map((t) => <option key={t}>{t}</option>)}</select></Row2>
      <Row2 label="Allergen"><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. Penicillin" data-testid="al-name" /></Row2><Row2 label="Reaction"><input value={f.reaction} onChange={(e) => setF({ ...f, reaction: e.target.value })} placeholder="e.g. Rash" data-testid="al-reaction" /></Row2>
      <Row2 label="Severity"><select value={f.severity} onChange={(e) => setF({ ...f, severity: e.target.value })} data-testid="al-sev">{['Mild', 'Moderate', 'Severe'].map((s) => <option key={s}>{s}</option>)}</select></Row2><Row2 label="Since"><input type="date" max={todayStr()} value={f.since} onChange={(e) => setF({ ...f, since: e.target.value })} /></Row2>
      <div className="flex items-end gap-2"><button type="button" className="ecl-ibtn" style={{ width: 40 }} onClick={add} title="Add allergy" data-testid="al-add"><Plus size={17} /></button></div></div>}
    <table className="evs-table" style={{ marginTop: 12 }} data-testid="al-table"><thead><tr><th>SN</th><th>Allergy Type</th><th>Allergen</th><th>Reaction</th><th>Severity</th><th>Since</th><th /></tr></thead>
      <tbody>{list.map((a, i) => <tr key={a.id}><td>{i + 1}</td><td>{a.type || ''}</td><td>{a.name}</td><td>{a.reaction}</td><td>{a.severity}</td><td>{dmy(a.since)}</td><td>{!readOnly && <button type="button" onClick={() => { try { removeAllergy(p.id, a.id); } catch (e) { notify(errText(e), true); } }} title="Remove" data-testid={`al-del-${i}`}><Trash2 size={14} color="#d32f2f" /></button>}</td></tr>)}{!list.length && <tr><td colSpan={7} className="evs-none">No known allergies recorded.</td></tr>}</tbody></table>
  </>);
}
// ---------------------------------------------------------------- current medication
export function Meds({ patient, readOnly, notify }: P) {
  const db = useDb(); const p = patientOf(db, patient.id) ?? patient; const [show, setShow] = useState<'current' | 'previous'>('current'); const t = todayStr(); const stopped = p.stoppedMeds || {};
  const rows = useMemo(() => db.prescriptions.filter((r) => r.patientId === patient.id && r.status !== 'Draft' && r.status !== 'Cancelled').flatMap((r) => (r.items || []).map((m: any, i: number) => {
    const start = String(r.approvedAt || r.issuedAt || r.createdAt || '').slice(0, 10) || t; const end = new Date(Date.parse(`${start}T00:00:00`) + (Number(m.duration) || 0) * 86400000).toISOString().slice(0, 10);
    const key = medKey(r.id, i); const isStopped = !!stopped[key]; return { key, m, start, end, current: !isStopped && end >= t };
  })).sort((a, b) => b.start.localeCompare(a.start)), [db.prescriptions, patient.id, stopped, t]);
  const own = (p.ownMeds || []).map((o: any) => { const key = `own:${o.id}`; return { key, m: { medicine: o.medicine, strength: '', dosage: o.dosage, frequency: o.frequency, food: o.food, route: o.route }, start: o.start || t, end: o.end || '', current: !stopped[key] && (!o.end || o.end >= t), ownId: o.id as string }; });
  const all = [...rows.map((r) => ({ ...r, ownId: '' })), ...own].sort((a, b) => b.start.localeCompare(a.start));
  const shown = all.filter((x) => (show === 'current' ? x.current : !x.current));
  const blank = () => ({ medicine: '', dosage: '', frequency: '', food: '', route: 'Oral', start: todayStr(), end: '' });
  const [f, setF] = useState(blank());
  const add = () => { try { addOwnMed(p.id, f); setF(blank()); notify('Medicine added.'); } catch (e) { notify(errText(e), true); } };
  return (<>
    <div className="flex items-center justify-between"><h3>Current Medication</h3><span className="text-xs flex gap-4"><label><input type="radio" checked={show === 'current'} onChange={() => setShow('current')} data-testid="meds-current" /> Current Medication</label><label><input type="radio" checked={show === 'previous'} onChange={() => setShow('previous')} data-testid="meds-previous" /> Previous Medication</label></span></div>
    {!readOnly && <div className="evs-grid3" style={{ marginTop: 8 }} data-testid="meds-form">
      <Row2 label="Medicine"><input value={f.medicine} onChange={(e) => setF({ ...f, medicine: e.target.value })} placeholder="e.g. Metformin 500 mg" data-testid="med-name" /></Row2>
      <Row2 label="Dosage"><input value={f.dosage} onChange={(e) => setF({ ...f, dosage: e.target.value })} placeholder="e.g. 1 tablet" data-testid="med-dosage" /></Row2>
      <Row2 label="Frequency"><select value={f.frequency} onChange={(e) => setF({ ...f, frequency: e.target.value })} data-testid="med-frequency"><option value="">Select</option>{FREQUENCIES.map((x) => <option key={x}>{x}</option>)}</select></Row2>
      <Row2 label="Food Relation"><select value={f.food} onChange={(e) => setF({ ...f, food: e.target.value })} data-testid="med-food">{FOOD.map((x) => <option key={x} value={x}>{x || 'Select'}</option>)}</select></Row2>
      <Row2 label="Route"><select value={f.route} onChange={(e) => setF({ ...f, route: e.target.value })} data-testid="med-route">{ROUTES.map((x) => <option key={x}>{x}</option>)}</select></Row2>
      <Row2 label="Start Date"><input type="date" max={todayStr()} value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} data-testid="med-start" /></Row2>
      <Row2 label="End Date"><input type="date" min={f.start} value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} data-testid="med-end" /></Row2><span />
      <div className="flex gap-2 justify-end"><button type="button" className="ecl-ibtn" style={{ width: 40 }} onClick={add} title="Add medicine" data-testid="med-add"><Plus size={17} /></button><button type="button" className="ecl-ibtn" style={{ width: 40 }} onClick={() => setF(blank())} title="Clear" data-testid="med-clear"><Eraser size={17} /></button></div></div>}
    <div style={{ overflowX: 'auto', marginTop: 8 }}><table className="evs-table" data-testid="meds-table"><thead><tr>{['Medicine', 'Dosage', 'Frequency', 'Food Relation', 'Route', 'Prescribe Date', 'End Date', 'Stop'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{shown.map(({ key, m, start, end, current, ownId }) => <tr key={key}><td>{m.medicine}{m.strength ? ` ${m.strength}` : ''}</td><td>{m.dosage}</td><td>{m.frequency}</td><td>{m.food}</td><td>{m.route}</td><td>{dmy(start)}</td><td>{end ? dmy(end) : ''}</td>
        <td>{current && !readOnly && <button type="button" className="evs-stop" title="Stop this medicine" onClick={() => { try { stopMedication(patient.id, key); notify(`${m.medicine} stopped.`); } catch (e) { notify(errText(e), true); } }} data-testid={`stop-${key}`} />}{ownId && !readOnly && <button type="button" title="Delete this entry" style={{ marginLeft: 6 }} onClick={() => { try { removeOwnMed(patient.id, ownId); notify('Medicine removed.'); } catch (e) { notify(errText(e), true); } }} data-testid={`med-del-${ownId}`}><Trash2 size={14} color="#d32f2f" /></button>}</td></tr>)}
        {!shown.length && <tr><td colSpan={8} className="evs-none">{show === 'current' ? 'No current medication.' : 'No previous medication.'}</td></tr>}</tbody></table></div>
  </>);
}

// ---------------------------------------------------------------- presenting complaint
function Complaint({ enc, readOnly, notify }: P) {
  const db = useDb(); const appt = db.appointments.find((a) => a.id === enc.appointmentId);
  const [text, setText] = useState(enc.chiefComplaint || ''); const [q, setQ] = useState('');
  const add = () => { const v = q.trim(); if (!v) return; setText((t) => (t ? `${t}, ${v}` : v)); setQ(''); };
  const [initial, setInitial] = useState(appt?.reason || '');
  const save = () => { try { saveComplaint(enc.id, text); if (appt && initial.trim() !== String(appt.reason || '')) update('appointments', appt.id, { reason: initial.trim() }); notify('Presenting complaint saved.'); } catch (e) { notify(errText(e), true); } };
  return (<>
    <h3>Presenting Complaint {!readOnly && <SaveBtn onClick={save} testId="complaint-save" />}</h3>
    <datalist id="complaint-list">{COMPLAINTS.map((c) => <option key={c} value={c} />)}</datalist>
    {!readOnly && <div className="flex gap-2" style={{ marginBottom: 8 }}><input list="complaint-list" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} placeholder="Search Presenting Complaint" data-testid="complaint-search" /><button type="button" className="ecl-ibtn" style={{ width: 40 }} onClick={add} title="Add" data-testid="complaint-add"><Plus size={17} /></button></div>}
    <textarea rows={7} value={text} onChange={(e) => setText(e.target.value)} disabled={readOnly} placeholder="Presenting Complaint" data-testid="complaint-text" />
    <h4>Initial Complaint</h4><textarea rows={4} value={initial} onChange={(e) => setInitial(e.target.value)} disabled={readOnly} placeholder="Initial Complaint" data-testid="complaint-initial" />
  </>);
}

// ---------------------------------------------------------------- history and examination
function History({ enc, readOnly, notify, onGo }: P & { onGo: (s: Section) => void }) {
  const [f, setF] = useState({ generalExam: enc.generalExam || '', systemicExam: enc.systemicExam || '', physicalFindings: enc.physicalFindings || '', observations: enc.observations || '', clinicalNotes: enc.clinicalNotes || '' });
  const save = () => {
    try { saveExamination(enc.id, { chiefComplaint: enc.chiefComplaint, ...f }); notify('History and examination saved. Diagnosis is now open.'); } catch (e) { notify(errText(e), true); }
  };
  const ta = (k: keyof typeof f, label: string, rows = 3) => <Row2 label={label} wide><textarea rows={rows} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} disabled={readOnly} data-testid={`exam-${k}`} /></Row2>;
  return (<><h3>History and Examination {!readOnly && <SaveBtn onClick={save} testId="exam-save" />}</h3>{ta('generalExam', 'General examination')}{ta('systemicExam', 'Systemic examination')}{ta('physicalFindings', 'Physical findings')}{ta('observations', 'Doctor observations')}{ta('clinicalNotes', 'Clinical notes')}</>);
}

// ---------------------------------------------------------------- diagnosis
export function Diagnosis({ enc, readOnly, notify, doctorName }: P) {
  const list: (Dx & Record<string, any>)[] = enc.diagnoses || [];
  const blank = () => ({ attendance: 'Emergency/Acute', dxType: 'Provisional', name: '', category: list.length ? 'Secondary' : 'Primary', drg: '', icd10: '', dxStatus: 'New', adverse: '' });
  const [f, setF] = useState(blank());
  useEffect(() => { setF((x) => ({ ...x, category: list.length ? x.category : 'Primary' })); }, [list.length]);
  const toDx = (x: any): Dx & Record<string, any> => ({ ...blankDx(x.category), type: x.category, name: x.name, icd10: x.icd10, status: x.dxType === 'Principal' ? 'Confirmed' : 'Provisional', notes: '', attendance: x.attendance, dxType: x.dxType, drg: x.drg, dxStatus: x.dxStatus, adverse: x.adverse, by: doctorName });
  const persist = (next: Dx[], ok: string) => { try { saveDiagnosis(enc.id, next); notify(ok); return true; } catch (e) { notify(errText(e), true); return false; } };
  const add = () => { if (!enc.id) return notify('The diagnosis can be saved once the doctor starts this visit.', true); if (!f.name.trim()) return notify('Select the diagnosis.', true); if (persist([...list, toDx(f)], 'Diagnosis saved.')) setF({ ...blank(), category: 'Secondary' }); };
  const del = (i: number) => persist(list.filter((_, j) => j !== i), 'Diagnosis removed.');
  const sel = (k: string, opts: string[], blankOpt = false) => <select value={(f as any)[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} disabled={readOnly} data-testid={`dx-${k}`}>{blankOpt && <option value="">Select</option>}{opts.map((o) => <option key={o}>{o}</option>)}</select>;
  // diagnosis list: built-in ICD-10 list + names added by doctors / nurses + names used on earlier visits
  const db = useDb(); const me = useAuthStore((s) => s.user);
  const dxOpts = useMemo<Opt[]>(() => diagnosisNames(db).map((d) => ({ value: d.name, title: d.name, sub: [d.icd10 && `ICD-10 ${d.icd10}`, d.source === 'Added' ? `added${d.by ? ` by ${d.by}` : ''}` : d.source === 'Used before' ? 'used before' : ''].filter(Boolean).join(' · '), right: d.icd10, search: `${d.name} ${d.icd10}` })), [db]);
  const [addDx, setAddDx] = useState<{ name: string; icd10: string } | null>(null);
  const saveNewDx = () => {
    if (!addDx) return;
    try { const r = addDiagnosisName(addDx.name, addDx.icd10, { name: me?.name || doctorName, role: String(me?.role || '') }); setF((x) => ({ ...x, name: r.name, icd10: r.icd10 || '' })); setAddDx(null); notify(`"${r.name}" added to the diagnosis list and selected.`); }
    catch (e) { notify(errText(e), true); }
  };
  const icdOpts = useMemo<Opt[]>(() => ICD10.map(([c, n]) => ({ value: c, title: c, sub: n, search: `${c} ${n}` })), []);
  const pickDx = (v: string, o?: Opt) => setF((x) => ({ ...x, name: v, icd10: v ? (o?.right || (v === x.name ? x.icd10 : '')) : '' }));
  const pickIcd = (v: string) => { const hit = ICD10.find(([c]) => c.toLowerCase() === v.toLowerCase()); setF((x) => ({ ...x, icd10: v, name: x.name.trim() || !hit ? x.name : hit[1] })); };
  return (<>
    <h3>Diagnosis</h3>
    {!readOnly && <div className="evs-grid2">
      <Row2 label="Attendance">{sel('attendance', ATTENDANCE)}</Row2><span />
      <Row2 label="Type">{sel('dxType', ['Provisional', 'Principal'])}</Row2><Row2 label="Category">{sel('category', ['Primary', 'Secondary'])}</Row2>
      <Row2 label="Diagnosis *"><SearchSelect value={f.name} options={dxOpts} onChange={pickDx} placeholder="Select diagnosis" searchPlaceholder="Search diagnosis name or ICD-10 code..." emptyText="Type the diagnosis name." typedNote="use once, not saved to the list" addLabel="Add new diagnosis to the list" onAddNew={(t) => setAddDx({ name: t, icd10: '' })} testId="dx-name" /></Row2><span />
      {addDx && <div style={{ gridColumn: '1 / -1', border: '1px solid #9cc3e6', background: '#f3f8fd', padding: '10px 12px' }} data-testid="dx-new">
        <b style={{ fontSize: 12.5, color: '#1b4f80' }}>Add new diagnosis to the list</b> <span className="evs-sub">(doctor or nurse; it is then available in every prescription)</span>
        <div className="evs-grid2" style={{ marginTop: 8 }}>
          <Row2 label="Diagnosis Name *"><input autoFocus value={addDx.name} onChange={(e) => setAddDx({ ...addDx, name: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); saveNewDx(); } }} placeholder="e.g. Acute Gastritis" data-testid="dx-new-name" /></Row2>
          <Row2 label="ICD-10 Code"><input value={addDx.icd10} onChange={(e) => setAddDx({ ...addDx, icd10: e.target.value.toUpperCase() })} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); saveNewDx(); } }} placeholder="Optional, e.g. K29.1" data-testid="dx-new-icd" /></Row2>
        </div>
        <div className="flex gap-2 justify-end" style={{ marginTop: 8 }}>
          <button type="button" className="ecl-ibtn" style={{ background: '#6b7785' }} onClick={() => setAddDx(null)} data-testid="dx-new-cancel"><span>Cancel</span></button>
          <button type="button" className="ecl-ibtn evs-save" onClick={saveNewDx} data-testid="dx-new-save"><Save size={15} /><span>Save &amp; select</span></button>
        </div>
      </div>}
      <Row2 label="D-GRG Code"><input value={f.drg} onChange={(e) => setF({ ...f, drg: e.target.value })} data-testid="dx-drg" /></Row2><Row2 label="ICD-10"><SearchSelect value={f.icd10} options={icdOpts} display={f.icd10 ? <><b>{f.icd10}</b>{icdOpts.find((o) => o.value === f.icd10) && <span className="evs-sub"> · {icdOpts.find((o) => o.value === f.icd10)?.sub}</span>}</> : undefined} onChange={pickIcd} placeholder="Filled from the diagnosis, or pick" searchPlaceholder="Search ICD-10 code or name..." typedNote="code not in the list" testId="dx-icd10" /></Row2>
      <Row2 label="Status of Diagnosis">{sel('dxStatus', ['New', 'Follow-up', 'Resolved'])}</Row2><Row2 label="Adverse Effect">{sel('adverse', ['None', 'Allergic reaction', 'Drug side effect'], true)}</Row2>
      <div className="flex gap-2 justify-end" style={{ gridColumn: '1 / -1' }}><button type="button" className="ecl-ibtn" style={{ width: 40 }} onClick={add} title="Add diagnosis" data-testid="dx-add"><Plus size={17} /></button><button type="button" className="ecl-ibtn" style={{ width: 40 }} onClick={() => setF(blank())} title="Clear" data-testid="dx-clear"><Eraser size={17} /></button></div></div>}
    <div style={{ overflowX: 'auto' }}><table className="evs-table" data-testid="dx-table"><thead><tr>{['SN', 'Attendance', 'Type', 'Category', 'Diagnosis', 'Visit Type', 'ICD-10', 'D-GRG Code', 'Status Of Diagnosis', 'Adverse Effect', 'User Name', ''].map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
      <tbody>{list.map((d, i) => <tr key={i}><td>{i + 1}</td><td>{d.attendance || ''}</td><td>{d.dxType || d.status}</td><td>{d.type}</td><td>{d.name}</td><td>Out-Patient</td><td>{d.icd10}</td><td>{d.drg || ''}</td><td>{d.dxStatus || ''}</td><td>{d.adverse || ''}</td><td>{d.by || ''}</td><td>{!readOnly && <button type="button" onClick={() => del(i)} title="Remove" data-testid={`dx-del-${i}`}><Trash2 size={14} color="#d32f2f" /></button>}</td></tr>)}
        {!list.length && <tr><td colSpan={12} className="evs-none">No diagnosis recorded.</td></tr>}</tbody></table></div>
  </>);
}

