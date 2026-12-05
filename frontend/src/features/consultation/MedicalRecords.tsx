"use client";

import React, { useMemo, useState } from 'react';
import { Plus, Save, Trash2, X } from 'lucide-react';
import { useDb, DbError, type Row } from '@/data/db';
import { dateTimeOf, patientOf, staffName } from '@/data/receptionActions';
import { todayStr } from '@/data/slots';
import { addHealthIssue, addImmunization, removeHealthIssue, removeImmunization, saveMedicalHistory, saveSocialHistory, setHealthIssueStatus, type HealthIssue, type Immunization } from '@/data/consultation';
import { viewPdf } from '@/data/prescriptionPdf';
import ReportViewer from '@/features/diagnostics/ReportViewer';

const errText = (e: unknown) => (e instanceof DbError ? e.message : e instanceof Error ? e.message : 'Something went wrong. Please try again.');
const dmy = (d?: string) => (d ? String(d).slice(0, 10).split('-').reverse().join('/') : '');
export type RecSection = 'allergies' | 'immunization' | 'health' | 'diagnosis' | 'medications' | 'tests' | 'medhist' | 'social' | 'visits' | 'clinical' | 'documents';
export const REC_MENU: [RecSection, string][] = [['allergies', 'Allergies'], ['immunization', 'Immunization'], ['health', 'Health Issue'], ['diagnosis', 'Diagnosis'], ['medications', 'Medications'], ['tests', 'Test Results'],
  ['medhist', 'Medical History'], ['social', 'Social History'], ['visits', 'Visit History'], ['clinical', 'Clinical History'], ['documents', 'Patient Document']];
interface P { patient: Row; readOnly: boolean; notify: (m: string, bad?: boolean) => void }
const F = ({ label, children }: { label: string; children: React.ReactNode }) => <label className="evs-f"><span>{label}</span><div>{children}</div></label>;

/** The patient's whole record across visits: the "Medical Records" tab. */
export default function MedicalRecords({ section, patient, readOnly, notify, allergies, meds, currentEncId, diagnosis }: P & { section: RecSection; allergies: React.ReactNode; meds: React.ReactNode; currentEncId?: string; diagnosis?: React.ReactNode }) {
  switch (section) {
    case 'allergies': return <>{allergies}</>;
    case 'medications': return <>{meds}</>;
    case 'immunization': return <Immunizations patient={patient} readOnly={readOnly} notify={notify} />;
    case 'health': return <HealthIssues patient={patient} readOnly={readOnly} notify={notify} />;
    case 'diagnosis': return diagnosis ? <>{diagnosis}<DiagnosisHistory patient={patient} title="Diagnosis History" /></> : <DiagnosisHistory patient={patient} />;
    case 'tests': return <TestResults patient={patient} />;
    case 'medhist': return <MedHistory patient={patient} readOnly={readOnly} notify={notify} />;
    case 'social': return <Social patient={patient} readOnly={readOnly} notify={notify} />;
    case 'visits': return <VisitHistory patient={patient} currentEncId={currentEncId} />;
    case 'clinical': return <ClinicalHistory patient={patient} />;
    case 'documents': return <Documents patient={patient} />;
  }
}

export const VACCINES = ['BCG', 'Fully Immunized', 'Hep B', 'IPV', 'LLIN - Children', 'LLIN-Pregnant Women', 'Measles Rubella 1', 'Measles Rubella 2 (at 18 Months)', 'Men A', 'OPV-1', 'OPV-2', 'OPV-3', 'OPV0', 'PCV-1', 'PCV-2', 'PCV-3', 'Rota virus-1', 'Rota virus-2', 'Tetanus', 'Other'];
export function Immunizations({ patient, readOnly, notify }: P) {
  const db = useDb(); const p = patientOf(db, patient.id)!; const list: Immunization[] = p.immunizations || [];
  const [f, setF] = useState({ vaccine: '', date: todayStr(), dose: '', notes: '' });
  const add = () => { try { addImmunization(p.id, f); setF({ vaccine: '', date: todayStr(), dose: '', notes: '' }); notify('Immunization recorded.'); } catch (e) { notify(errText(e), true); } };
  return (<><h3>Immunization</h3>
    {!readOnly && <div className="evs-grid3"><F label="Immunization"><select value={f.vaccine} onChange={(e) => setF({ ...f, vaccine: e.target.value })} data-testid="im-vaccine"><option value="">Select</option>{VACCINES.map((v) => <option key={v}>{v}</option>)}</select></F><F label="Given Date"><input type="date" max={todayStr()} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} data-testid="im-date" /></F><F label="Dose"><input value={f.dose} onChange={(e) => setF({ ...f, dose: e.target.value })} placeholder="e.g. Booster" data-testid="im-dose" /></F>
      <F label="Notes"><input value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></F><span /><div className="flex items-start"><button type="button" className="ecl-ibtn" style={{ width: 40 }} onClick={add} title="Add" data-testid="im-add"><Plus size={17} /></button></div></div>}
    <table className="evs-table" style={{ marginTop: 10 }} data-testid="im-table"><thead><tr><th>SN</th><th>Vaccine</th><th>Date</th><th>Dose</th><th>Notes</th><th /></tr></thead>
      <tbody>{list.map((x, i) => <tr key={x.id}><td>{i + 1}</td><td>{x.vaccine}</td><td>{dmy(x.date)}</td><td>{x.dose}</td><td>{x.notes}</td><td>{!readOnly && <button type="button" onClick={() => { try { removeImmunization(p.id, x.id); } catch (e) { notify(errText(e), true); } }} title="Remove"><Trash2 size={14} color="#d32f2f" /></button>}</td></tr>)}{!list.length && <tr><td colSpan={6} className="evs-none">No immunization recorded.</td></tr>}</tbody></table></>);
}

function HealthIssues({ patient, readOnly, notify }: P) {
  const db = useDb(); const p = patientOf(db, patient.id)!; const list: HealthIssue[] = p.healthIssues || [];
  const [f, setF] = useState({ issue: '', since: '', status: 'Active', notes: '' });
  const add = () => { try { addHealthIssue(p.id, f); setF({ issue: '', since: '', status: 'Active', notes: '' }); notify('Health issue recorded.'); } catch (e) { notify(errText(e), true); } };
  return (<><h3>Health Issue</h3>
    {!readOnly && <div className="evs-grid3"><F label="Health issue"><input value={f.issue} onChange={(e) => setF({ ...f, issue: e.target.value })} placeholder="e.g. Hypertension" data-testid="hi-issue" /></F><F label="Since"><input type="date" max={todayStr()} value={f.since} onChange={(e) => setF({ ...f, since: e.target.value })} /></F><F label="Status"><select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>{['Active', 'Resolved'].map((s) => <option key={s}>{s}</option>)}</select></F>
      <F label="Notes"><input value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></F><span /><div className="flex items-start"><button type="button" className="ecl-ibtn" style={{ width: 40 }} onClick={add} title="Add" data-testid="hi-add"><Plus size={17} /></button></div></div>}
    <table className="evs-table" style={{ marginTop: 10 }} data-testid="hi-table"><thead><tr><th>SN</th><th>Health issue</th><th>Since</th><th>Status</th><th>Notes</th><th /></tr></thead>
      <tbody>{list.map((x, i) => <tr key={x.id}><td>{i + 1}</td><td>{x.issue}</td><td>{dmy(x.since)}</td><td>{x.status}</td><td>{x.notes}</td><td style={{ whiteSpace: 'nowrap' }}>{!readOnly && <><button type="button" className="evs-link" onClick={() => setHealthIssueStatus(p.id, x.id, x.status === 'Active' ? 'Resolved' : 'Active')}>{x.status === 'Active' ? 'Mark resolved' : 'Reopen'}</button><button type="button" style={{ marginLeft: 8 }} onClick={() => { try { removeHealthIssue(p.id, x.id); } catch (e) { notify(errText(e), true); } }} title="Remove"><Trash2 size={14} color="#d32f2f" /></button></>}</td></tr>)}{!list.length && <tr><td colSpan={6} className="evs-none">No health issue recorded.</td></tr>}</tbody></table></>);
}

const encsOf = (db: ReturnType<typeof useDb>, patientId: string) => db.encounters.filter((e) => e.patientId === patientId).sort((a, b) => String(b.startedAt).localeCompare(String(a.startedAt)));
const apptNo = (db: ReturnType<typeof useDb>, e: Row) => { const a = db.appointments.find((x) => x.id === e.appointmentId); return a?.visitNo || e.encounterNo; };

function DiagnosisHistory({ patient, title = 'Diagnosis' }: { patient: Row; title?: string }) {
  const db = useDb(); const rows = encsOf(db, patient.id).flatMap((e) => (e.diagnoses || []).map((d: any, i: number) => ({ e, d, i })));
  return (<><h3 style={title !== 'Diagnosis' ? { marginTop: 16 } : undefined}>{title}</h3><table className="evs-table" data-testid="dh-table"><thead><tr>{['SN', 'Visit No.', 'Visit Date', 'Diagnosis', 'ICD-10', 'Type', 'Category', 'Doctor'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
    <tbody>{rows.map(({ e, d, i }, n) => <tr key={`${e.id}-${i}`}><td>{n + 1}</td><td>{apptNo(db, e)}</td><td>{dmy(e.startedAt)}</td><td>{d.name}</td><td>{d.icd10}</td><td>{d.dxType || d.status}</td><td>{d.type}</td><td>{staffName(db, e.doctorId)}</td></tr>)}{!rows.length && <tr><td colSpan={8} className="evs-none">No diagnosis recorded yet.</td></tr>}</tbody></table></>);
}

function TestResults({ patient }: { patient: Row }) {
  const db = useDb(); const rows = db.diagnosticOrders.filter((o) => o.patientId === patient.id).sort((a, b) => String(b.orderedAt || b.createdAt).localeCompare(String(a.orderedAt || a.createdAt)));
  const [viewing, setViewing] = useState<Row | null>(null);
  return (<>{viewing && <ReportViewer dataUrl={String(viewing.fileData)} fileName={String(viewing.fileName || `${viewing.requestNo}-report.pdf`)} title={`${viewing.requestNo} · ${viewing.testName}`} onClose={() => setViewing(null)} />}<h3>Test Results</h3><table className="evs-table" data-testid="tr-table"><thead><tr>{['Visit Date', 'Request No.', 'Test', 'Category', 'Result', 'Report', 'Status'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
    <tbody>{rows.map((o) => <tr key={o.id}><td>{dmy(o.orderedAt || o.createdAt)}</td><td>{o.requestNo}</td><td>{o.testName}</td><td>{o.category}</td><td>{o.result ? (o.abnormal ? `${o.result} (abnormal)` : o.result) : ''}</td><td>{o.status === 'Completed' && o.fileData ? <button type="button" className="evs-link" onClick={() => setViewing(o)} data-testid={`tr-report-${o.id}`}>View / Download / Print</button> : ''}</td><td>{o.status}</td></tr>)}{!rows.length && <tr><td colSpan={7} className="evs-none">No test ordered for this patient.</td></tr>}</tbody></table></>);
}

function MedHistory({ patient, readOnly, notify }: P) {
  const db = useDb(); const p = patientOf(db, patient.id)!; const h = p.medicalHistory || {};
  const [f, setF] = useState({ past: h.past || '', surgical: h.surgical || '', family: h.family || '' });
  const save = () => { try { saveMedicalHistory(p.id, f); notify('Medical history saved.'); } catch (e) { notify(errText(e), true); } };
  const ta = (k: keyof typeof f, label: string) => <F label={label}><textarea rows={4} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} disabled={readOnly} data-testid={`mh-${k}`} /></F>;
  return (<><h3>Medical History {!readOnly && <button type="button" className="ecl-ibtn evs-save" onClick={save} data-testid="mh-save"><Save size={15} /><span>Save</span></button>}</h3>{ta('past', 'Past illnesses')}{ta('surgical', 'Past surgeries')}{ta('family', 'Family history')}</>);
}

function Social({ patient, readOnly, notify }: P) {
  const db = useDb(); const p = patientOf(db, patient.id)!; const s = p.socialHistory || {};
  const [f, setF] = useState({ smoking: s.smoking || 'Never', alcohol: s.alcohol || 'Never', tobacco: s.tobacco || 'Never', exercise: s.exercise || 'Occasional', notes: s.notes || '' });
  const save = () => { try { saveSocialHistory(p.id, f); notify('Social history saved.'); } catch (e) { notify(errText(e), true); } };
  const sel = (k: 'smoking' | 'alcohol' | 'tobacco' | 'exercise', label: string, opts: string[]) => <F label={label}><select value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} disabled={readOnly} data-testid={`sh-${k}`}>{opts.map((o) => <option key={o}>{o}</option>)}</select></F>;
  return (<><h3>Social History {!readOnly && <button type="button" className="ecl-ibtn evs-save" onClick={save} data-testid="sh-save"><Save size={15} /><span>Save</span></button>}</h3>
    <div className="evs-grid2">{sel('smoking', 'Smoking', ['Never', 'Former', 'Current'])}{sel('alcohol', 'Alcohol', ['Never', 'Occasional', 'Regular'])}{sel('tobacco', 'Tobacco chewing', ['Never', 'Former', 'Current'])}{sel('exercise', 'Exercise', ['None', 'Occasional', 'Regular'])}</div>
    <F label="Notes"><textarea rows={3} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} disabled={readOnly} /></F></>);
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (<div className="fixed inset-0 z-[95] flex items-start justify-center bg-black/40 p-4 pt-16 overflow-auto" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <div role="dialog" aria-label={title} className="ecl-opv" style={{ width: 640 }} data-testid="rec-modal"><div className="ecl-rps-head"><h2 style={{ fontSize: 14 }}>{title}</h2><button type="button" onClick={onClose} className="ecl-rps-close" aria-label="Close"><X size={14} strokeWidth={3} /></button></div><div style={{ padding: 16, fontSize: 12.5 }}>{children}</div></div></div>);
}

function VisitHistory({ patient, currentEncId }: { patient: Row; currentEncId?: string }) {
  const db = useDb(); const [view, setView] = useState<{ kind: 'summary' | 'discharge'; e: Row } | null>(null);
  const rows = encsOf(db, patient.id);
  const rxOf = (e: Row) => db.prescriptions.find((r) => r.encounterId === e.id && r.status !== 'Draft' && r.status !== 'Cancelled');
  const tests = (e: Row) => db.diagnosticOrders.filter((o) => o.encounterId === e.id || (o.appointmentId && o.appointmentId === e.appointmentId)).map((o) => o.testName).join(' | ');
  const adm = (e: Row) => db.admissions.find((a) => a.patientId === patient.id && a.dischargedAt);
  return (<><h3>Visit History</h3><div style={{ overflowX: 'auto' }}><table className="evs-table" data-testid="vh-table"><thead><tr>{['Visit No.', 'Visit Date', 'Doctor Name', 'Visit Summary', 'Prescription', 'Discharge Summary', 'Test Reports'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
    <tbody>{rows.map((e, i) => { const rx = rxOf(e); return <tr key={e.id}><td>{apptNo(db, e)}{e.id === currentEncId ? ' (this visit)' : ''}</td><td>{dmy(e.startedAt)}</td><td>{staffName(db, e.doctorId).toUpperCase()}</td>
      <td><button type="button" className="evs-link" onClick={() => setView({ kind: 'summary', e })} data-testid={`vh-summary-${i}`}>View</button></td>
      <td>{rx?.pdfData ? <button type="button" className="evs-link" onClick={() => viewPdf(rx.pdfData)} data-testid={`vh-rx-${i}`}>View</button> : <span style={{ color: '#9aa4b0' }}>{rx ? 'No PDF' : '-'}</span>}</td>
      <td>{adm(e) ? <button type="button" className="evs-link" onClick={() => setView({ kind: 'discharge', e })}>View</button> : <span style={{ color: '#9aa4b0' }}>-</span>}</td><td>{tests(e)}</td></tr>; })}
      {!rows.length && <tr><td colSpan={7} className="evs-none">No earlier visit.</td></tr>}</tbody></table></div>
    {view?.kind === 'summary' && <Modal title={`Visit Summary ${apptNo(db, view.e)}`} onClose={() => setView(null)}>
      <p><b>Doctor:</b> {staffName(db, view.e.doctorId)} · <b>Started:</b> {dateTimeOf(view.e.startedAt)}{view.e.completedAt ? <> · <b>Completed:</b> {dateTimeOf(view.e.completedAt)}</> : ''}</p>
      <p style={{ marginTop: 8 }}><b>Presenting complaint:</b> {view.e.chiefComplaint || '-'}</p>
      <p style={{ marginTop: 8 }}><b>Diagnosis:</b> {(view.e.diagnoses || []).map((d: any) => `${d.name}${d.icd10 ? ` (${d.icd10})` : ''}`).join('; ') || '-'}</p>
      <p style={{ marginTop: 8 }}><b>Examination:</b> {[view.e.generalExam, view.e.systemicExam, view.e.physicalFindings].filter(Boolean).join(' · ') || '-'}</p>
      <p style={{ marginTop: 8 }}><b>Advice:</b> {view.e.adviceText || '-'}{view.e.followUpDate ? ` · Follow-up ${dmy(view.e.followUpDate)}` : ''}</p>
      {(view.e.summaryNotes) && <p style={{ marginTop: 8 }}><b>Summary:</b> {view.e.summaryNotes}</p>}</Modal>}
    {view?.kind === 'discharge' && (() => { const a = adm(view.e)!; return <Modal title="Discharge Summary" onClose={() => setView(null)}><p><b>Admitted:</b> {dateTimeOf(a.admittedAt)} · <b>Discharged:</b> {dateTimeOf(a.dischargedAt)}</p><p style={{ marginTop: 8 }}>{a.dischargeSummary || a.notes || 'No discharge summary text was recorded.'}</p></Modal>; })()}
  </>);
}

function ClinicalHistory({ patient }: { patient: Row }) {
  const db = useDb(); const rows = useMemo(() => encsOf(db, patient.id), [db, patient.id]);
  return (<><h3>Clinical History</h3><div style={{ overflowX: 'auto' }}><table className="evs-table" data-testid="ch-table"><thead><tr>{['Visit Date', 'Complaint', 'General examination', 'Systemic examination', 'Clinical notes', 'Doctor'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
    <tbody>{rows.map((e) => <tr key={e.id}><td>{dmy(e.startedAt)}</td><td>{e.chiefComplaint}</td><td>{e.generalExam}</td><td>{e.systemicExam}</td><td>{e.clinicalNotes}</td><td>{staffName(db, e.doctorId)}</td></tr>)}{!rows.length && <tr><td colSpan={6} className="evs-none">No clinical history yet.</td></tr>}</tbody></table></div></>);
}

function Documents({ patient }: { patient: Row }) {
  const db = useDb(); const rows = db.patientDocuments.filter((d) => d.patientId === patient.id).sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  return (<><h3>Patient Document</h3><table className="evs-table" data-testid="pd-table"><thead><tr>{['SN', 'Type', 'Title', 'File', 'Added', ''].map((h) => <th key={h}>{h}</th>)}</tr></thead>
    <tbody>{rows.map((d, i) => <tr key={d.id}><td>{i + 1}</td><td>{d.docType}</td><td>{d.title}</td><td>{d.fileName}</td><td>{dateTimeOf(d.createdAt)}</td><td>{d.fileData ? <button type="button" className="evs-link" onClick={() => viewPdf(d.fileData)}>View</button> : ''}</td></tr>)}{!rows.length && <tr><td colSpan={6} className="evs-none">No document uploaded for this patient.</td></tr>}</tbody></table></>);
}
