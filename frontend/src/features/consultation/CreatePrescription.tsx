"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Pill as PillIcon } from 'lucide-react';
import { useAuthStore } from '@/lib/store';
import { useDb, type Row } from '@/data/db';
import { dateTimeOf, fullName, patientOf } from '@/data/receptionActions';
import { isActive, startManualConsultation } from '@/data/consultation';
import { useMounted } from '@/features/admin/ui';
import { Alert, PatientSearchBox, Pill, btnPrimary, errMsg, inputCls } from '@/features/reception/parts';
import { myDoctorId } from '@/features/doctor/DoctorAppointments';

const card = 'bg-dark-secondary border border-gray-800 rounded-2xl';

/** "Create Prescription": pick the patient, get a fresh prescription draft. Earlier prescriptions are never reopened by mistake. */
export default function CreatePrescription() {
  const db = useDb();
  const mounted = useMounted();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const [patient, setPatient] = useState<Row | null>(null); const [reason, setReason] = useState(''); const [err, setErr] = useState(''); const [note, setNote] = useState('');
  if (!mounted) return <div className="py-16 text-center text-sm text-gray-400">Loading...</div>;

  const mine = myDoctorId(db, user);
  const stepFor = (e: Row) => (!e.examinationSavedAt ? 'exam' : !e.diagnosisSavedAt ? 'diagnosis' : 'prescription');
  const open = (e: Row, how = '') => {
    const step = stepFor(e);
    if (step !== 'prescription') setNote(`${how} A prescription is written after the examination and diagnosis, so the ${step === 'exam' ? 'examination' : 'diagnosis'} step opens first.`.trim());
    router.push(`/doctor/consultation/workspace/${e.id}?step=${step}${step === 'prescription' ? '&new=1' : ''}`);
  };
  const start = () => { setErr(''); setNote(''); try { const r = startManualConsultation(patient?.id || '', mine, reason); open(r.encounter, r.how); } catch (e) { setErr(errMsg(e)); } };

  const drafts = db.prescriptions.filter((r) => r.status === 'Draft' && (!mine || r.doctorId === mine)).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  const inProgress = db.encounters.filter((e) => isActive(e) && (!mine || e.doctorId === mine)).sort((a, b) => String(b.startedAt).localeCompare(String(a.startedAt)));

  return (
    <div className="space-y-6 max-w-5xl">
      <div><h1 className="text-2xl font-semibold text-white flex items-center gap-2"><PillIcon size={24} className="text-blue-500" />Create Prescription</h1>
        <p className="text-sm text-gray-400 mt-1">Choose the patient. A new prescription draft is prepared from the consultation. Earlier prescriptions stay in Prescription History.</p></div>

      <section className={`${card} p-6 space-y-4`} data-testid="create-rx">
        <h2 className="text-base font-semibold text-white">1. Choose the patient</h2>
        <PatientSearchBox value={patient} onChange={setPatient} />
        {patient && <label className="block"><span className="block text-sm font-medium text-gray-300 mb-1">Reason for the visit <span className="text-gray-400 font-normal">(only needed if there is no appointment today)</span></span><input value={reason} onChange={(e) => setReason(e.target.value)} className={inputCls} placeholder="e.g. Fever for 3 days" data-testid="create-reason" /></label>}
        {err && <Alert kind="err">{err}</Alert>}{note && <Alert kind="info">{note}</Alert>}
        <div className="flex justify-end"><button type="button" onClick={start} className={btnPrimary} data-testid="create-start">Start new prescription</button></div>
        <p className="text-xs text-gray-400">If the patient already has a consultation in progress with you, it opens and a blank prescription is added to it. The consultation never ends by itself.</p>
      </section>

      <section className={`${card} p-6`}>
        <h2 className="text-base font-semibold text-white mb-3">Drafts waiting for your approval ({drafts.length})</h2>
        <ul className="divide-y divide-gray-800" data-testid="draft-list">
          {drafts.map((r) => { const e = db.encounters.find((x) => x.id === r.encounterId); return (
            <li key={r.id} className="py-3 flex flex-wrap items-center justify-between gap-3"><div><p className="text-white font-medium">{fullName(patientOf(db, r.patientId))} <span className="text-gray-400 font-normal">({patientOf(db, r.patientId)?.uhid})</span></p><p className="text-xs text-gray-500">{r.diagnosis || 'No diagnosis'} · {(r.items || []).filter((m: any) => m.medicine).length} medicine(s) · {dateTimeOf(r.updatedAt || r.createdAt)}</p></div>
              <div className="flex items-center gap-2"><Pill value="Checked-in" label="Draft" />{e && <Link href={`/doctor/consultation/workspace/${e.id}?step=prescription`} className={btnPrimary}>Resume draft</Link>}</div></li>); })}
          {!drafts.length && <li className="py-6 text-center text-sm text-gray-500">No unfinished draft.</li>}
        </ul>
      </section>

      <section className={`${card} p-6`}>
        <h2 className="text-base font-semibold text-white mb-3">Consultations in progress ({inProgress.length})</h2>
        <ul className="divide-y divide-gray-800">
          {inProgress.map((e) => (
            <li key={e.id} className="py-3 flex flex-wrap items-center justify-between gap-3"><div><p className="text-white font-medium">{fullName(patientOf(db, e.patientId))} <span className="text-gray-400 font-normal">· {e.encounterNo}</span></p><p className="text-xs text-gray-500">{(e.diagnoses || []).map((d: any) => d.name).join(', ') || 'Diagnosis not recorded yet'}</p></div>
              <button type="button" onClick={() => open(e)} className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#a5f0ec] text-[#0e4f55]" data-testid={`new-rx-${e.encounterNo}`}>New prescription</button></li>))}
          {!inProgress.length && <li className="py-6 text-center text-sm text-gray-500">No consultation in progress.</li>}
        </ul>
      </section>
    </div>
  );
}
