"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import { Plus, Search } from 'lucide-react';
import { useRouter } from 'next/navigation';
import Modal from '@/components/UI/Modal';
import { useAuthStore } from '@/lib/store';
import { useDb, type Db, type Row } from '@/data/db';
import { ageOf, dateTimeOf, fullName, patientOf, staffName } from '@/data/receptionActions';
import { isActive, startManualConsultation } from '@/data/consultation';
import { fmtDate } from '@/data/actions';
import { todayStr } from '@/data/slots';
import { useMounted } from '@/features/admin/ui';
import { Alert, PatientSearchBox, Pill, btnGhost, btnPrimary, errMsg, inputCls } from '@/features/reception/parts';
import { myDoctorId } from '@/features/doctor/DoctorAppointments';

export type RecordKind = 'examination' | 'clinical-notes' | 'diagnosis' | 'vitals' | 'treatment-plan' | 'follow-up';
const card = 'bg-dark-secondary border border-gray-800 rounded-2xl';
const clip = (s: any, n = 90) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n)}...` : t || '-'; };
const pretty = (s: string) => String(s).replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
const tone = (s: string) => (['CONSULTATION_COMPLETED', 'Confirmed', 'Generated', 'Dispensed', 'Booked'].includes(s) ? 'Completed' : ['IN_CONSULTATION', 'EXAMINATION_COMPLETED', 'DIAGNOSIS_COMPLETED', 'Approved', 'Upcoming'].includes(s) ? 'In consultation' : ['Cancelled', 'Overdue'].includes(s) ? 'Cancelled' : 'Checked-in');
const ADD_LABEL: Record<RecordKind, string> = { examination: 'Add examination', 'clinical-notes': 'Add clinical note', diagnosis: 'Add diagnosis', vitals: 'Add vital signs', 'treatment-plan': 'Add treatment plan', 'follow-up': 'Add follow-up advice' };
const STEP_FOR: Record<RecordKind, string> = { examination: 'exam', 'clinical-notes': 'exam', diagnosis: 'diagnosis', vitals: 'exam', 'treatment-plan': 'prescription', 'follow-up': 'complete' };

interface Cfg { title: string; blurb: string; head: string[]; empty: string; build: (db: Db, mine: string) => { id: string; at: string; patientId: string; encId?: string; cells: React.ReactNode[]; text: string }[] }
const encsOf = (db: Db, mine: string) => db.encounters.filter((e) => !mine || e.doctorId === mine);

const CFG: Record<RecordKind, Cfg> = {
  examination: {
    title: 'Patient Examination', blurb: 'Examinations recorded in your consultations. Open one to read or continue it.', head: ['Chief complaint', 'General', 'Systemic', 'Physical findings', 'Status'], empty: 'No examination recorded yet. It is the first step of every consultation.',
    build: (db, mine) => encsOf(db, mine).filter((e) => e.examinationSavedAt).map((e) => ({ id: e.id, at: String(e.examinationSavedAt), patientId: e.patientId, encId: e.id, text: `${e.chiefComplaint} ${e.generalExam} ${e.systemicExam} ${e.physicalFindings}`,
      cells: [clip(e.chiefComplaint, 60), clip(e.generalExam, 60), clip(e.systemicExam, 60), clip(e.physicalFindings, 70), <Pill key="s" value={tone(e.status)} label={pretty(e.status)} />] })),
  },
  'clinical-notes': {
    title: 'Clinical Notes', blurb: 'Clinical notes and observations written during consultations.', head: ['Clinical notes', 'Doctor observations', 'Consultation'], empty: 'No clinical notes yet. Write them in the examination step.',
    build: (db, mine) => encsOf(db, mine).filter((e) => e.clinicalNotes || e.observations || e.summaryNotes).map((e) => ({ id: e.id, at: String(e.examinationSavedAt || e.startedAt), patientId: e.patientId, encId: e.id, text: `${e.clinicalNotes} ${e.observations} ${e.summaryNotes}`,
      cells: [clip(e.clinicalNotes || e.summaryNotes, 120), clip(e.observations, 100), <Pill key="s" value={tone(e.status)} label={pretty(e.status)} />] })),
  },
  diagnosis: {
    title: 'Diagnosis', blurb: 'Every diagnosis you have recorded, one row each.', head: ['Type', 'Diagnosis', 'ICD-10', 'Status', 'Notes'], empty: 'No diagnosis recorded yet.',
    build: (db, mine) => encsOf(db, mine).flatMap((e) => (e.diagnoses || []).map((d: any, i: number) => ({ id: `${e.id}:${i}`, at: String(e.diagnosisSavedAt || e.startedAt), patientId: e.patientId, encId: e.id, text: `${d.name} ${d.icd10} ${d.notes}`,
      cells: [d.type, <b key="n" className="text-white">{d.name}</b>, d.icd10 || '-', <Pill key="s" value={tone(d.status)} label={d.status} />, clip(d.notes, 70)] }))),
  },
  vitals: {
    title: 'Vital Signs', blurb: 'Vital signs recorded for your patients, newest first.', head: ['BP', 'Pulse', 'Temp (°F)', 'SpO2', 'Resp.', 'Weight', 'Height', 'Recorded by'], empty: 'No vital signs recorded yet.',
    build: (db, mine) => { const ids = new Set(db.appointments.filter((a) => !mine || a.doctorId === mine).map((a) => a.patientId)); encsOf(db, mine).forEach((e) => ids.add(e.patientId));
      return db.vitals.filter((v) => ids.has(v.patientId)).map((v) => ({ id: v.id, at: String(v.recordedAt || v.createdAt), patientId: v.patientId, encId: db.encounters.find((e) => e.appointmentId === v.appointmentId)?.id, text: `${v.bp} ${v.pulse}`,
        cells: [v.bp || '-', v.pulse || '-', v.temperature || '-', v.spo2 ? `${v.spo2}%` : '-', v.respiratoryRate || '-', v.weight ? `${v.weight} kg` : '-', v.height ? `${v.height} cm` : '-', v.recordedBy || '-'] })); },
  },
  'treatment-plan': {
    title: 'Treatment Plan', blurb: 'The treatment given to each patient: medicines, advice, tests and follow-up, taken from the prescriptions.', head: ['Diagnosis', 'Medicines', 'Advice', 'Investigations', 'Follow-up', 'Prescription'], empty: 'No treatment plan yet. It is made when you write a prescription.',
    build: (db, mine) => db.prescriptions.filter((r) => (!mine || r.doctorId === mine) && r.status !== 'Cancelled').map((r) => ({ id: r.id, at: String(r.approvedAt || r.issuedAt || r.createdAt), patientId: r.patientId, encId: r.encounterId, text: `${r.diagnosis} ${(r.items || []).map((m: any) => m.medicine).join(' ')} ${r.advice}`,
      cells: [clip(r.diagnosis, 60), clip((r.items || []).map((m: any) => `${m.medicine}${m.duration ? ` (${m.duration}d)` : ''}`).join(', '), 90), clip(r.advice, 70), clip(r.investigationAdvice, 60), r.followUpDate ? fmtDate(r.followUpDate) : '-', <span key="p">{r.rxNo || 'Draft'} <Pill value={r.status === 'Draft' ? 'Checked-in' : 'Completed'} label={r.status === 'Issued' ? 'Approved' : r.status} /></span>] })),
  },
  'follow-up': {
    title: 'Follow-up Advice', blurb: 'Patients you asked to come back, and whether they have booked.', head: ['Follow-up date', 'Advice', 'Status'], empty: 'No follow-up advised yet. Set a follow-up date in the prescription or when completing a consultation.',
    build: (db, mine) => { const t = todayStr(); const out: ReturnType<Cfg['build']> = [];
      for (const e of encsOf(db, mine)) { const rx = db.prescriptions.find((r) => r.encounterId === e.id && r.status !== 'Cancelled'); const fu = e.followUpDate || rx?.followUpDate; if (!fu) continue;
        const booked = db.appointments.some((a) => a.patientId === e.patientId && a.doctorId === e.doctorId && a.date > String(e.startedAt).slice(0, 10) && !['Cancelled', 'No-show'].includes(a.status));
        const state = booked ? 'Booked' : fu < t ? 'Overdue' : fu === t ? 'Due today' : 'Upcoming';
        out.push({ id: e.id, at: String(e.completedAt || e.startedAt), patientId: e.patientId, encId: e.id, text: `${rx?.advice} ${e.summaryNotes}`, cells: [fmtDate(fu), clip(rx?.advice || e.summaryNotes || 'Review as advised', 110), <Pill key="s" value={tone(state)} label={state} />] }); }
      return out; },
  },
};

/** Pick a patient and start (or continue) their consultation at the step this list belongs to. */
function AddRecordModal({ kind, doctorId, onClose }: { kind: RecordKind; doctorId: string; onClose: () => void }) {
  const router = useRouter();
  const [patient, setPatient] = useState<Row | null>(null); const [reason, setReason] = useState(''); const [err, setErr] = useState(''); const [note, setNote] = useState('');
  const go = () => {
    setErr('');
    try { const r = startManualConsultation(patient?.id || '', doctorId, reason); setNote(r.how); router.push(`/doctor/consultation/workspace/${r.encounter.id}?step=${STEP_FOR[kind]}`); }
    catch (e) { setErr(errMsg(e)); }
  };
  return (
    <Modal isOpen onClose={onClose} title={`${CFG[kind].title}: choose the patient`} size="lg">
      <div className="space-y-4" data-testid="add-modal">
        <p className="text-sm text-gray-500">Search the registered patient. If they have an appointment with you today the consultation starts from it; otherwise an unscheduled visit is recorded. You then fill the steps in order: examination, diagnosis, prescription.</p>
        <PatientSearchBox value={patient} onChange={setPatient} />
        {patient && <label className="block"><span className="block text-sm font-medium text-gray-300 mb-1">Reason for the visit (shown as the chief complaint)</span><input value={reason} onChange={(e) => setReason(e.target.value)} className={inputCls} placeholder="e.g. Fever for 3 days" data-testid="add-reason" /></label>}
        {err && <Alert kind="err">{err}</Alert>}{note && <Alert kind="ok">{note}</Alert>}
        <div className="flex justify-end gap-3"><button type="button" onClick={onClose} className={btnGhost}>Cancel</button><button type="button" onClick={go} className={btnPrimary} data-testid="add-start">Start consultation</button></div>
      </div>
    </Modal>
  );
}
/** One page for each Consultation menu item: a list of that kind of record across all the doctor's patients. */
export default function ConsultationRecords({ kind }: { kind: RecordKind }) {
  const db = useDb();
  const mounted = useMounted();
  const user = useAuthStore((s) => s.user);
  const [q, setQ] = useState(''); const [date, setDate] = useState(''); const [adding, setAdding] = useState(false);
  const cfg = CFG[kind];
  if (!mounted) return <div className="py-16 text-center text-sm text-gray-400">Loading...</div>;

  const mine = myDoctorId(db, user);
  const all = cfg.build(db, mine).sort((a, b) => b.at.localeCompare(a.at));
  const list = all.filter((r) => (!date || r.at.slice(0, 10) === date) && (!q.trim() || `${fullName(patientOf(db, r.patientId))} ${patientOf(db, r.patientId)?.uhid} ${r.text}`.toLowerCase().includes(q.trim().toLowerCase())));

  return (
    <div className="space-y-5" data-testid={`records-${kind}`}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-2xl font-semibold text-white">{cfg.title}</h1><p className="text-sm text-gray-400 mt-1">{cfg.blurb}</p></div>
        <div className="flex flex-wrap gap-2"><button type="button" onClick={() => setAdding(true)} className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium bg-[#1f3a5f] text-white wn-tab-on" data-testid="add-record"><Plus size={16} />{ADD_LABEL[kind]}</button>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search patient, UHID or text" className="pl-9 pr-3 py-2 w-72 text-sm" data-testid="records-search" /></div>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="px-3 py-2 text-sm" aria-label="Date" />{date && <button type="button" onClick={() => setDate('')} className="text-xs underline text-gray-500">All dates</button>}
        <span className="ml-auto text-xs text-gray-500">{list.length} record{list.length === 1 ? '' : 's'}</span>
      </div>
      <div className={`${card} overflow-hidden`}><div className="overflow-x-auto"><table className="w-full text-sm" data-testid="records-table">
        <thead><tr className="text-left">{['Date', 'Patient', ...cfg.head, ''].map((h, i) => <th key={i} className="px-4 py-3">{h}</th>)}</tr></thead>
        <tbody>{list.map((r) => { const p = patientOf(db, r.patientId); const enc = r.encId ? db.encounters.find((e) => e.id === r.encId) : undefined; return (
          <tr key={r.id} className="border-b border-gray-800 align-top" data-record={r.id}>
            <td className="px-4 py-3 whitespace-nowrap">{dateTimeOf(r.at)}{enc && <span className="block text-xs text-gray-500">{enc.encounterNo}</span>}</td>
            <td className="px-4 py-3 min-w-[160px]"><Link href={`/front-office/profile/${r.patientId}`} className="text-white font-medium hover:underline">{fullName(p)}</Link><span className="block text-xs text-gray-500">{p?.uhid} · {p ? `${ageOf(p.dob)} / ${p.gender}` : ''}{enc ? ` · ${staffName(db, enc.doctorId)}` : ''}</span></td>
            {r.cells.map((c, i) => <td key={i} className="px-4 py-3 min-w-[90px] max-w-[320px]">{c}</td>)}
            <td className="px-4 py-3 text-right whitespace-nowrap">{enc ? <Link href={`/doctor/consultation/workspace/${enc.id}?step=${STEP_FOR[kind]}`} className="inline-flex px-3 py-1.5 rounded-lg text-xs font-medium bg-[#a5f0ec] text-[#0e4f55]">{isActive(enc) ? 'Open' : 'View'}</Link> : <Link href={`/front-office/profile/${r.patientId}`} className="text-xs text-blue-400 underline">Patient</Link>}</td>
          </tr>); })}
          {!list.length && <tr><td colSpan={cfg.head.length + 3} className="px-4 py-12 text-center text-gray-500">{all.length ? 'No record matches.' : cfg.empty}</td></tr>}</tbody></table></div></div>
      {adding && <AddRecordModal kind={kind} doctorId={mine} onClose={() => setAdding(false)} />}
      <p className="text-xs text-gray-400">To add a new record, start a consultation from <Link href="/doctor/appointments/today" className="underline">Today's Appointments</Link>. Each step is filled for the patient in that consultation.</p>
    </div>
  );
}
