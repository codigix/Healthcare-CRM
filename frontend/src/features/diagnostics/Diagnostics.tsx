"use client";

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, CheckCircle2, Download, Eye, FileText, FlaskConical, Plus, Printer, ScanLine, Search } from 'lucide-react';
import Modal from '@/components/UI/Modal';
import { useAuthStore } from '@/lib/store';
import { useDb, DbError, getDb, type Row } from '@/data/db';
import { ageOf, dateTimeOf, doctorsOf, fullName, patientOf, staffName } from '@/data/receptionActions';
import { LAB_TESTS, RADIOLOGY_TESTS } from '@/data/clinical';
import { LATERALITY, PREGNANCY, PRIORITIES, SPECIMEN, cancelOrder, collectSample, completeOrder, createRequest, groupRequests, markReviewed, startProcessing, type Category, type RequestGroup } from '@/data/diagnostics';
import { buildRequestPdf } from '@/data/requestPdf';
import { downloadPdf, printPdf, viewPdf } from '@/data/prescriptionPdf';
import { todayStr } from '@/data/slots';
import { isActive } from '@/data/consultation';
import { useMounted } from '@/features/admin/ui';
import { Alert, Field, PatientSearchBox, Pill, SmallBtn, btnGhost, btnPrimary, errMsg, inputCls, openDataUrl } from '@/features/reception/parts';
import { myDoctorId } from '@/features/doctor/DoctorAppointments';

const card = 'bg-dark-secondary border border-gray-800 rounded-2xl';
const tone = (s: string) => (s === 'Completed' ? 'Completed' : s === 'Cancelled' ? 'Cancelled' : s === 'Ordered' ? 'Checked-in' : 'In consultation');
const label = (s: string, cat: string) => (s === 'Ordered' ? (cat === 'Laboratory' ? 'Waiting for sample' : 'Waiting for scan') : s === 'Sample collected' ? 'Sample collected' : s === 'In process' ? (cat === 'Laboratory' ? 'In process' : 'Reporting') : s);
const prioTone = (p: string) => (p === 'STAT' ? 'Cancelled' : p === 'Urgent' ? 'Checked-in' : 'Registered');

// ================================================================= the standard request form
export function RequestFormModal({ category, onClose, onDone, presetPatientId = '' }: { category: Category; onClose: () => void; onDone: (m: string) => void; presetPatientId?: string }) {
  const db = useDb(); const user = useAuthStore((s) => s.user);
  const mine = myDoctorId(db, user);
  const isLab = category === 'Laboratory';
  const [patient, setPatient] = useState<Row | null>(presetPatientId ? patientOf(db, presetPatientId) || null : null);
  const [doctorId, setDoctorId] = useState(mine);
  const [priority, setPriority] = useState('Routine'); const [date, setDate] = useState(todayStr()); const [point, setPoint] = useState('OPD lab');
  const [history, setHistory] = useState(''); const [dx, setDx] = useState(''); const [meds, setMeds] = useState(''); const [notes, setNotes] = useState('');
  const [picked, setPicked] = useState<string[]>([]); const [q, setQ] = useState(''); const [other, setOther] = useState(''); const [fasting, setFasting] = useState(false);
  const [body, setBody] = useState(''); const [side, setSide] = useState('Not applicable'); const [contrast, setContrast] = useState(''); const [preg, setPreg] = useState('Not applicable'); const [allergy, setAllergy] = useState(''); const [implants, setImplants] = useState('');
  const [declared, setDeclared] = useState(false); const [err, setErr] = useState(''); const [made, setMade] = useState<RequestGroup | null>(null); const [busy, setBusy] = useState(false);

  const catalogue = isLab ? LAB_TESTS : RADIOLOGY_TESTS;
  const shown = catalogue.filter((t) => !q.trim() || t.toLowerCase().includes(q.trim().toLowerCase()));
  const toggle = (t: string) => setPicked((x) => (x.includes(t) ? x.filter((y) => y !== t) : [...x, t]));
  const needsFast = picked.some((t) => SPECIMEN[t]?.fasting);
  const encounter = patient ? db.encounters.find((e) => e.patientId === patient.id && isActive(e) && (!mine || e.doctorId === mine)) : undefined;
  const appt = patient ? db.appointments.find((a) => a.patientId === patient.id && a.date === todayStr() && (!doctorId || a.doctorId === doctorId) && !['Cancelled', 'No-show'].includes(a.status)) : undefined;
  const female = patient?.gender === 'Female'; const age = patient ? parseInt(ageOf(patient.dob)) || 0 : 0; const askPreg = !isLab && female && age >= 12 && age <= 55;

  const pickPatient = (p: Row | null) => { setPatient(p); if (p) { const e = db.encounters.find((x) => x.patientId === p.id && isActive(x) && (!mine || x.doctorId === mine)); if (e && !dx) setDx((e.diagnoses || []).map((d: any) => d.name).join('; ')); if (e && !history) setHistory(e.chiefComplaint || ''); } };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      const tests = [...picked, ...(other.trim() ? [other.trim()] : [])];
      const rows = createRequest({ category, patientId: patient?.id || '', doctorId, appointmentId: encounter?.appointmentId || appt?.id, encounterId: encounter?.id, priority, requestedFor: date, clinicalHistory: history, provisionalDiagnosis: dx, relevantMedication: meds, notes, tests, fasting: fasting || needsFast, collectionPoint: point,
        bodyPart: body, laterality: side, contrast, pregnant: askPreg ? preg : 'Not applicable', allergy, implants, declared });
      const g = groupRequests(getDb().diagnosticOrders.filter((o) => o.requestNo === rows[0].requestNo))[0];
      setMade(g); onDone(`${g.requestNo} created: ${tests.length} ${isLab ? 'test' : 'stud'}${tests.length === 1 ? (isLab ? '' : 'y') : (isLab ? 's' : 'ies')} sent to the ${isLab ? 'laboratory' : 'radiology department'}.`);
    } catch (x) { setErr(errMsg(x)); } finally { setBusy(false); }
  };
  const pdf = async (mode: 'view' | 'download' | 'print') => { if (!made) return; try { const p = await buildRequestPdf(getDb(), groupRequests(getDb().diagnosticOrders.filter((o) => o.requestNo === made.requestNo))[0]); if (mode === 'view') viewPdf(p.dataUrl); else if (mode === 'download') downloadPdf(p.dataUrl, p.fileName); else printPdf(p.dataUrl); } catch (x) { setErr(errMsg(x)); } };

  if (made) return (
    <Modal isOpen onClose={onClose} title={`${isLab ? 'Laboratory' : 'Radiology'} request created`} size="lg">
      <div className="space-y-4 text-center" data-testid="request-made">
        <CheckCircle2 size={44} className="mx-auto text-emerald-500" />
        <p className="text-2xl font-semibold text-[#1f3a5f]" data-testid="made-no">{made.requestNo}</p>
        <p className="text-sm text-gray-500">{made.tests.length} {isLab ? 'test(s)' : 'stud(ies)'} for {patient ? fullName(patient) : ''} were sent to the {isLab ? 'laboratory' : 'radiology department'}. The result and report will show on your Results page.</p>
        <div className="flex flex-wrap justify-center gap-2"><button type="button" onClick={() => pdf('view')} className={btnPrimary}><Eye size={15} /> View request form</button><button type="button" onClick={() => pdf('download')} className={btnGhost}><Download size={15} /> Download</button><button type="button" onClick={() => pdf('print')} className={btnGhost}><Printer size={15} /> Print</button></div>
        {err && <p className="text-sm text-red-500">{err}</p>}<button type="button" onClick={onClose} className={btnGhost}>Close</button>
      </div>
    </Modal>
  );

  return (
    <Modal isOpen onClose={onClose} title={isLab ? 'New laboratory test request' : 'New radiology imaging request'} size="5xl">
      <form onSubmit={submit} noValidate className="space-y-6" data-testid="request-form">
        <section className="space-y-3"><h3 className="text-sm font-semibold text-white">1. Patient</h3>
          <PatientSearchBox value={patient} onChange={pickPatient} />
          {patient && <p className="text-xs text-gray-500">{fullName(patient)} · {patient.uhid} · {ageOf(patient.dob)} / {patient.gender}{patient.bloodGroup ? ` · ${patient.bloodGroup}` : ''}{encounter ? ` · linked to consultation ${encounter.encounterNo}` : appt ? " · linked to today's visit" : ' · no visit today'}</p>}</section>

        <section className="space-y-3"><h3 className="text-sm font-semibold text-white">2. Request details</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Field label="Priority" required><select value={priority} onChange={(e) => setPriority(e.target.value)} className={inputCls} data-testid="req-priority">{PRIORITIES.map((p) => <option key={p}>{p}</option>)}</select></Field>
            <Field label="Required on" required><input type="date" min={todayStr()} value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} data-testid="req-date" /></Field>
            {isLab && <Field label="Collection point"><select value={point} onChange={(e) => setPoint(e.target.value)} className={inputCls}>{['OPD lab', 'Ward bedside', 'Emergency', 'Home collection'].map((p) => <option key={p}>{p}</option>)}</select></Field>}
            <Field label="Requesting doctor" required>{mine ? <input readOnly value={staffName(db, mine)} className={`${inputCls} opacity-70`} /> : <select value={doctorId} onChange={(e) => setDoctorId(e.target.value)} className={inputCls}><option value="">Select doctor</option>{doctorsOf(db).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>}</Field>
          </div></section>

        <section className="space-y-3"><h3 className="text-sm font-semibold text-white">3. Clinical information</h3>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Clinical history / reason for the request" required half={false}><textarea rows={2} value={history} onChange={(e) => setHistory(e.target.value)} className={inputCls} data-testid="req-history" placeholder="Symptoms, duration, what you want to rule out" /></Field>
            <Field label="Provisional diagnosis" required><input value={dx} onChange={(e) => setDx(e.target.value)} className={inputCls} data-testid="req-dx" /></Field>
            <Field label="Current medication / relevant history"><input value={meds} onChange={(e) => setMeds(e.target.value)} className={inputCls} /></Field>
          </div></section>

        <section className="space-y-3"><h3 className="text-sm font-semibold text-white">4. {isLab ? 'Tests required' : 'Studies required'} <span className="text-xs font-normal text-gray-500">({picked.length} chosen)</span></h3>
          <div className="relative max-w-sm"><Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search the list" className="pl-9 pr-3 py-2 w-full text-sm" data-testid="req-search" /></div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2" data-testid="req-tests">{shown.map((t) => (
            <label key={t} className={`flex items-start gap-2 px-3 py-2 rounded-xl border text-sm cursor-pointer ${picked.includes(t) ? 'border-[#5fd6d0] bg-[#e9fbfa]' : 'border-gray-700'}`}><input type="checkbox" checked={picked.includes(t)} onChange={() => toggle(t)} className="mt-0.5" data-test-name={t} />
              <span><span className="text-white">{t}</span>{isLab && SPECIMEN[t] && <span className="block text-[11px] text-gray-500">{SPECIMEN[t].specimen}{SPECIMEN[t].fasting ? ' · fasting' : ''}</span>}</span></label>))}
            {!shown.length && <p className="text-sm text-gray-500 col-span-full">No match. Use "Other" below.</p>}</div>
          <Field label={isLab ? 'Other test (not in the list)' : 'Other study (not in the list)'} half={false}><input value={other} onChange={(e) => setOther(e.target.value)} className={inputCls} data-testid="req-other" /></Field>
          {isLab && <label className="flex items-center gap-2 text-sm text-gray-300"><input type="checkbox" checked={fasting || needsFast} disabled={needsFast} onChange={(e) => setFasting(e.target.checked)} />Patient must fast before the sample{needsFast ? ' (needed for a chosen test)' : ''}</label>}</section>

        {!isLab && (
          <section className="space-y-3"><h3 className="text-sm font-semibold text-white">5. Imaging details</h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <Field label="Body part / region" required><input value={body} onChange={(e) => setBody(e.target.value)} className={inputCls} data-testid="req-body" placeholder="e.g. Right knee" /></Field>
              <Field label="Laterality"><select value={side} onChange={(e) => setSide(e.target.value)} className={inputCls}>{LATERALITY.map((p) => <option key={p}>{p}</option>)}</select></Field>
              <Field label="Contrast needed" required><select value={contrast} onChange={(e) => setContrast(e.target.value)} className={inputCls} data-testid="req-contrast"><option value="">Select</option><option>No</option><option>Yes</option></select></Field>
              {askPreg && <Field label="Pregnancy status" required><select value={preg} onChange={(e) => setPreg(e.target.value)} className={inputCls} data-testid="req-preg">{PREGNANCY.map((p) => <option key={p}>{p}</option>)}</select></Field>}
              <Field label="Allergies (contrast / drugs)"><input value={allergy} onChange={(e) => setAllergy(e.target.value)} className={inputCls} /></Field>
              <Field label="Implants / pacemaker"><input value={implants} onChange={(e) => setImplants(e.target.value)} className={inputCls} /></Field>
            </div></section>)}

        <Field label="Additional notes for the department" half={false}><textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className={inputCls} /></Field>
        <label className="flex items-start gap-2 text-sm text-gray-300 p-3 rounded-xl border border-gray-700"><input type="checkbox" checked={declared} onChange={(e) => setDeclared(e.target.checked)} className="mt-0.5" data-testid="req-declare" />I confirm that the patient and clinical details above are correct and that this {isLab ? 'test' : 'imaging'} is medically needed.</label>
        {err && <p className="text-sm text-red-500 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2" role="alert" data-testid="req-error">{err}</p>}
        <div className="flex justify-end gap-3"><button type="button" onClick={onClose} className={btnGhost}>Cancel</button><button type="submit" disabled={busy} className={btnPrimary} data-testid="req-submit">Send request</button></div>
      </form>
    </Modal>
  );
}

// ================================================================= request detail (doctor)
function Report({ o }: { o: Row }) {
  return o.fileData ? <button type="button" onClick={() => openDataUrl(o.fileData)} className="flex items-center gap-2 text-blue-400 underline text-xs text-left">{String(o.fileData).startsWith('data:image') && <img src={o.fileData} alt="" className="w-10 h-10 rounded-lg object-cover" />}{o.fileName}</button> : null;
}

function RequestDetail({ g, onClose, canReview, reviewer }: { g: RequestGroup; onClose: () => void; canReview: boolean; reviewer: string }) {
  const db = useDb(); const [err, setErr] = useState(''); const [reason, setReason] = useState(''); const [cancelling, setCancelling] = useState('');
  const live = groupRequests(db.diagnosticOrders.filter((o) => (o.requestNo || `single-${o.id}`) === (g.tests[0].requestNo || `single-${g.tests[0].id}`)))[0] || g;
  const p = patientOf(db, live.patientId); const first = live.tests[0]; const isLab = live.category === 'Laboratory';
  const pdf = async (mode: 'view' | 'download' | 'print') => { try { const x = await buildRequestPdf(getDb(), live); if (mode === 'view') viewPdf(x.dataUrl); else if (mode === 'download') downloadPdf(x.dataUrl, x.fileName); else printPdf(x.dataUrl); } catch (e) { setErr(errMsg(e)); } };
  return (
    <Modal isOpen onClose={onClose} title={`${live.requestNo}: ${fullName(p)}`} size="5xl">
      <div className="space-y-4" data-testid="request-detail">
        <div className="flex flex-wrap items-center justify-between gap-2"><div className="text-sm text-gray-500">{p?.uhid} · {p ? `${ageOf(p.dob)} / ${p.gender}` : ''} · ordered {dateTimeOf(live.orderedAt)} by {staffName(db, live.doctorId)}</div>
          <div className="flex items-center gap-2"><Pill value={prioTone(live.priority)} label={live.priority} /><Pill value={tone(live.status === 'In progress' ? 'In process' : live.status)} label={live.status} />
            <button type="button" onClick={() => pdf('view')} className={btnGhost} data-testid="detail-print"><Printer size={14} /> Request form</button></div></div>
        <div className="grid grid-cols-2 gap-3 text-sm"><p><b className="text-white">Clinical history:</b> <span className="text-gray-500">{first.clinicalHistory || '-'}</span></p><p><b className="text-white">Provisional diagnosis:</b> <span className="text-gray-500">{first.provisionalDiagnosis || '-'}</span></p>
          {!isLab && <p><b className="text-white">Region:</b> <span className="text-gray-500">{first.bodyPart} {first.laterality && first.laterality !== 'Not applicable' ? `(${first.laterality})` : ''} · contrast {first.contrast}</span></p>}{first.notes && <p><b className="text-white">Notes:</b> <span className="text-gray-500">{first.notes}</span></p>}</div>
        <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left">{['Test', 'Status', 'Progress', 'Result / report', ''].map((h) => <th key={h} className="px-3 py-2">{h}</th>)}</tr></thead>
          <tbody>{live.tests.map((t) => (
            <tr key={t.id} className="border-b border-gray-800 align-top" data-order={t.id}>
              <td className="px-3 py-2 text-white">{t.testName}{isLab && t.specimen && <span className="block text-[11px] text-gray-400">{t.specimen}{t.fasting === 'Yes' ? ' · fasting' : ''}</span>}</td>
              <td className="px-3 py-2"><Pill value={tone(t.status)} label={label(t.status, t.category)} /></td>
              <td className="px-3 py-2 text-xs text-gray-500">{t.sampleId && <span className="block">Sample {t.sampleId} · {dateTimeOf(t.collectedAt)}</span>}{t.processingAt && <span className="block">Started {dateTimeOf(t.processingAt)}</span>}{t.completedAt && <span className="block">Reported {dateTimeOf(t.completedAt)} by {t.reportedBy}</span>}{t.cancelReason && <span className="block">Cancelled: {t.cancelReason}</span>}{!t.sampleId && !t.processingAt && !t.completedAt && !t.cancelReason && 'Waiting'}</td>
              <td className="px-3 py-2 min-w-[220px]">{t.status === 'Completed' ? (<div className="space-y-1"><p className={t.abnormal ? 'text-red-500 font-medium' : 'text-white'}>{t.abnormal && <AlertTriangle size={13} className="inline mr-1" />}{t.result || 'See the attached report.'}</p><Report o={t} />{t.reviewedAt && <p className="text-[11px] text-emerald-600">Reviewed by {t.reviewedBy}</p>}</div>) : <span className="text-gray-400">-</span>}</td>
              <td className="px-3 py-2 text-right whitespace-nowrap">{t.status === 'Completed' && canReview && !t.reviewedAt && <SmallBtn tone="green" onClick={() => { try { markReviewed(t.id, reviewer); } catch (e) { setErr(errMsg(e)); } }} data-testid={`review-${t.id}`}>Mark reviewed</SmallBtn>}
                {t.status === 'Ordered' && (cancelling === t.id ? <span className="inline-flex gap-1"><input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason" className={`${inputCls} !w-36 !py-1`} data-testid="cancel-reason" /><SmallBtn tone="red" onClick={() => { try { cancelOrder(t.id, reason); setCancelling(''); setReason(''); setErr(''); } catch (e) { setErr(errMsg(e)); } }} data-testid="cancel-confirm">Confirm</SmallBtn></span> : <SmallBtn tone="red" onClick={() => setCancelling(t.id)} data-testid={`cancel-${t.id}`}>Cancel</SmallBtn>)}</td>
            </tr>))}</tbody></table></div>
        {err && <p className="text-sm text-red-500" role="alert" data-testid="detail-error">{err}</p>}
        <div className="flex justify-end gap-2"><button type="button" onClick={() => pdf('download')} className={btnGhost}><Download size={14} /> Download form</button><button type="button" onClick={onClose} className={btnPrimary}>Close</button></div>
      </div>
    </Modal>
  );
}

// ================================================================= doctor: the request list
export function DoctorRequests({ category }: { category: Category }) {
  const db = useDb(); const mounted = useMounted(); const user = useAuthStore((s) => s.user);
  const [adding, setAdding] = useState(false); const [open, setOpen] = useState(''); const [tab, setTab] = useState('all'); const [q, setQ] = useState(''); const [prio, setPrio] = useState(''); const [flash, setFlash] = useState('');
  const isLab = category === 'Laboratory';
  const mine = myDoctorId(db, user);
  const groups = useMemo(() => groupRequests(db.diagnosticOrders.filter((o) => o.category === category && (!mine || o.doctorId === mine))), [db.diagnosticOrders, category, mine]);
  if (!mounted) return <div className="py-16 text-center text-sm text-gray-400">Loading...</div>;

  const t = todayStr();
  const ready = (g: RequestGroup) => g.tests.some((x) => x.status === 'Completed' && !x.reviewedAt);
  const list = groups.filter((g) => (tab === 'all' || (tab === 'waiting' ? g.status === 'Ordered' : tab === 'progress' ? g.status === 'In progress' : tab === 'ready' ? ready(g) : tab === 'done' ? g.status === 'Completed' : g.status === 'Cancelled')) && (!prio || g.priority === prio)
    && (!q.trim() || `${g.requestNo} ${fullName(patientOf(db, g.patientId))} ${patientOf(db, g.patientId)?.uhid} ${g.tests.map((x) => x.testName).join(' ')}`.toLowerCase().includes(q.trim().toLowerCase())));
  const tile = (l: string, v: number, note: string, c = 'text-white') => <div className={`${card} p-5`}><p className="text-sm text-gray-400">{l}</p><p className={`text-3xl font-semibold mt-3 ${c}`}>{v}</p><p className="text-xs text-gray-500 mt-1">{note}</p></div>;
  const openG = groups.find((g) => g.requestNo === open);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-2xl font-semibold text-white flex items-center gap-2">{isLab ? <FlaskConical size={24} className="text-blue-500" /> : <ScanLine size={24} className="text-blue-500" />}{isLab ? 'Lab Test Requests' : 'Radiology Requests'}</h1>
          <p className="text-sm text-gray-400 mt-1">{isLab ? 'Order blood work, panels and pathology tests.' : 'Order X-ray, ultrasound, CT, MRI and other imaging.'} The {isLab ? 'laboratory' : 'radiology department'} receives each request and uploads the report here.</p></div>
        <button type="button" onClick={() => setAdding(true)} className={btnPrimary} data-testid="create-new"><Plus size={16} /> Create New</button>
      </div>
      {flash && <Alert kind="ok"><span data-testid="req-flash">{flash}</span></Alert>}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4" data-testid="req-tiles">
        {tile('Requests today', groups.filter((g) => String(g.orderedAt).slice(0, 10) === t).length, 'raised by you')}
        {tile(isLab ? 'Waiting for sample' : 'Waiting for scan', groups.filter((g) => g.status === 'Ordered').length, 'not started yet', 'text-amber-500')}
        {tile('In progress', groups.filter((g) => g.status === 'In progress').length, isLab ? 'sample taken or being tested' : 'scan done or being reported', 'text-indigo-500')}
        {tile('Results ready', groups.filter(ready).length, 'not reviewed by you yet', 'text-emerald-600')}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <div className="inline-flex max-w-full overflow-x-auto p-1 rounded-2xl bg-gray-500/10 gap-1" role="tablist">{([['all', 'All'], ['waiting', 'Waiting'], ['progress', 'In progress'], ['ready', 'Results ready'], ['done', 'Completed'], ['cancelled', 'Cancelled']] as const).map(([k, l]) => <button key={k} role="tab" type="button" aria-selected={tab === k} onClick={() => setTab(k)} className={`px-3 py-2 text-sm font-medium rounded-xl whitespace-nowrap ${tab === k ? 'wn-tab-on bg-[#1f3a5f] text-white' : 'text-gray-400'}`} data-testid={`tab-${k}`}>{l}</button>)}</div>
        <div className="relative"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search request, patient or test" className="pl-9 pr-3 py-2 w-72 text-sm" data-testid="req-find" /></div>
        <select value={prio} onChange={(e) => setPrio(e.target.value)} className="px-3 py-2 text-sm"><option value="">All priorities</option>{PRIORITIES.map((p) => <option key={p}>{p}</option>)}</select>
        <span className="ml-auto text-xs text-gray-500">{list.length} request{list.length === 1 ? '' : 's'}</span>
      </div>
      <div className={`${card} overflow-hidden`}><div className="overflow-x-auto"><table className="w-full text-sm" data-testid="req-table">
        <thead><tr className="text-left">{['Request', 'Date', 'Patient', isLab ? 'Tests' : 'Studies', 'Priority', 'Status', ''].map((h, i) => <th key={i} className="px-4 py-3">{h}</th>)}</tr></thead>
        <tbody>{list.map((g) => { const p = patientOf(db, g.patientId); const done = g.tests.filter((x) => x.status === 'Completed').length; return (
          <tr key={g.requestNo} className="border-b border-gray-800 align-top" data-req={g.requestNo}>
            <td className="px-4 py-3 font-medium text-white whitespace-nowrap">{g.requestNo}</td><td className="px-4 py-3 whitespace-nowrap">{dateTimeOf(g.orderedAt)}</td>
            <td className="px-4 py-3 min-w-[160px]"><Link href={`/front-office/profile/${g.patientId}`} className="text-white hover:underline">{fullName(p)}</Link><span className="block text-xs text-gray-500">{p?.uhid} · {p ? `${ageOf(p.dob)} / ${p.gender}` : ''}</span></td>
            <td className="px-4 py-3 min-w-[200px]"><div className="flex flex-wrap gap-1">{g.tests.map((x) => <span key={x.id} className={`px-2 py-0.5 rounded-lg text-xs border ${x.status === 'Completed' ? (x.abnormal ? 'bg-red-50 border-red-200 text-red-600' : 'bg-[#e9fbfa] border-[#bfeeed] text-[#0e4f55]') : x.status === 'Cancelled' ? 'bg-gray-100 border-gray-200 text-gray-400 line-through' : 'bg-white border-gray-300 text-gray-700'}`}>{x.testName}</span>)}</div><span className="block text-[11px] text-gray-400 mt-1">{done} of {g.tests.length} reported</span></td>
            <td className="px-4 py-3"><Pill value={prioTone(g.priority)} label={g.priority} /></td>
            <td className="px-4 py-3"><Pill value={tone(g.status === 'In progress' ? 'In process' : g.status)} label={g.status === 'Ordered' ? (isLab ? 'Waiting for sample' : 'Waiting for scan') : g.status} />{ready(g) && <span className="block text-[11px] text-emerald-600 mt-1">Result ready</span>}</td>
            <td className="px-4 py-3 text-right whitespace-nowrap"><button type="button" onClick={() => setOpen(g.requestNo)} className="inline-flex px-3 py-1.5 rounded-lg text-xs font-medium bg-[#a5f0ec] text-[#0e4f55]" data-testid={`view-${g.requestNo}`}>{ready(g) ? 'View result' : 'View'}</button></td>
          </tr>); })}
          {!list.length && <tr><td colSpan={7} className="px-4 py-12 text-center text-gray-500">{groups.length ? 'No request matches.' : `No request yet. Press Create New to order ${isLab ? 'a test' : 'a study'}.`}</td></tr>}</tbody></table></div></div>
      {adding && <RequestFormModal category={category} onClose={() => setAdding(false)} onDone={setFlash} />}
      {openG && <RequestDetail g={openG} onClose={() => setOpen('')} canReview reviewer={staffName(db, mine) || user?.name || 'Doctor'} />}
    </div>
  );
}

// ================================================================= doctor: results and reports
export function DoctorResults({ category }: { category: Category }) {
  const db = useDb(); const mounted = useMounted(); const user = useAuthStore((s) => s.user);
  const [q, setQ] = useState(''); const [view, setView] = useState<'all' | 'new' | 'abnormal'>('all'); const [err, setErr] = useState('');
  const isLab = category === 'Laboratory';
  if (!mounted) return <div className="py-16 text-center text-sm text-gray-400">Loading...</div>;
  const mine = myDoctorId(db, user);
  const all = db.diagnosticOrders.filter((o) => o.category === category && o.status === 'Completed' && (!mine || o.doctorId === mine)).sort((a, b) => String(b.completedAt).localeCompare(String(a.completedAt)));
  const list = all.filter((o) => (view === 'all' || (view === 'new' ? !o.reviewedAt : !!o.abnormal)) && (!q.trim() || `${fullName(patientOf(db, o.patientId))} ${patientOf(db, o.patientId)?.uhid} ${o.testName} ${o.requestNo}`.toLowerCase().includes(q.trim().toLowerCase())));
  return (
    <div className="space-y-5">
      <div><h1 className="text-2xl font-semibold text-white flex items-center gap-2"><FileText size={24} className="text-blue-500" />{isLab ? 'Lab Results' : 'Radiology Reports'}</h1><p className="text-sm text-gray-400 mt-1">Results and reports sent back for your requests. Mark each one reviewed once you have read it.</p></div>
      <div className="flex flex-wrap items-center gap-3">
        <div className="inline-flex p-1 rounded-2xl bg-gray-500/10 gap-1" role="tablist">{([['all', `All (${all.length})`], ['new', `Not reviewed (${all.filter((o) => !o.reviewedAt).length})`], ['abnormal', `Abnormal (${all.filter((o) => o.abnormal).length})`]] as const).map(([k, l]) => <button key={k} role="tab" type="button" aria-selected={view === k} onClick={() => setView(k)} className={`px-4 py-2 text-sm font-medium rounded-xl whitespace-nowrap ${view === k ? 'wn-tab-on bg-[#1f3a5f] text-white' : 'text-gray-400'}`} data-testid={`res-${k}`}>{l}</button>)}</div>
        <div className="relative"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search patient, test or request" className="pl-9 pr-3 py-2 w-72 text-sm" /></div>
      </div>
      {err && <p className="text-sm text-red-500">{err}</p>}
      <div className={`${card} overflow-hidden`}><div className="overflow-x-auto"><table className="w-full text-sm" data-testid="res-table">
        <thead><tr className="text-left">{['Reported', 'Patient', 'Test', 'Result', 'Report', 'Review'].map((h) => <th key={h} className="px-4 py-3">{h}</th>)}</tr></thead>
        <tbody>{list.map((o) => { const p = patientOf(db, o.patientId); return (
          <tr key={o.id} className="border-b border-gray-800 align-top" data-order={o.id}>
            <td className="px-4 py-3 whitespace-nowrap">{dateTimeOf(o.completedAt)}<span className="block text-xs text-gray-500">{o.requestNo}</span></td>
            <td className="px-4 py-3 min-w-[150px]"><Link href={`/front-office/profile/${o.patientId}`} className="text-white hover:underline">{fullName(p)}</Link><span className="block text-xs text-gray-500">{p?.uhid}</span></td>
            <td className="px-4 py-3">{o.testName}</td>
            <td className={`px-4 py-3 max-w-[320px] ${o.abnormal ? 'text-red-500 font-medium' : ''}`}>{o.abnormal && <AlertTriangle size={13} className="inline mr-1" />}{o.result || 'See the attached report.'}<span className="block text-[11px] text-gray-400 font-normal">by {o.reportedBy}</span></td>
            <td className="px-4 py-3"><Report o={o} /></td>
            <td className="px-4 py-3">{o.reviewedAt ? <span className="text-xs text-emerald-600">Reviewed</span> : <SmallBtn tone="green" onClick={() => { try { markReviewed(o.id, staffName(db, mine) || user?.name || 'Doctor'); setErr(''); } catch (e) { setErr(errMsg(e)); } }} data-testid={`review-${o.id}`}>Mark reviewed</SmallBtn>}</td>
          </tr>); })}
          {!list.length && <tr><td colSpan={6} className="px-4 py-12 text-center text-gray-500">{all.length ? 'Nothing matches.' : 'No result yet. Results appear here when the department uploads them.'}</td></tr>}</tbody></table></div></div>
    </div>
  );
}

// ================================================================= department: work queue
function ResultModal({ o, onClose, onDone, by }: { o: Row; onClose: () => void; onDone: (m: string) => void; by: string }) {
  const [result, setResult] = useState(''); const [abnormal, setAbnormal] = useState(false); const [file, setFile] = useState<{ name: string; size: number; data: string } | null>(null); const [err, setErr] = useState('');
  const pick = (f?: File) => { if (!f) return; if (!['application/pdf', 'image/jpeg', 'image/png'].includes(f.type)) return setErr('Only PDF, JPG or PNG reports are allowed'); if (f.size > 1024 * 1024) return setErr('The report is larger than 1 MB. Browser storage is limited.'); const r = new FileReader(); r.onload = () => { setErr(''); setFile({ name: f.name, size: f.size, data: String(r.result) }); }; r.readAsDataURL(f); };
  const submit = (e: React.FormEvent) => { e.preventDefault(); setErr(''); try { completeOrder(o.id, { result, abnormal, fileName: file?.name, fileSize: file?.size, fileData: file?.data }, by); onDone(`${o.testName}: result saved and sent to the doctor`); onClose(); } catch (x) { setErr(errMsg(x)); } };
  return (
    <Modal isOpen onClose={onClose} title={`${o.category === 'Laboratory' ? 'Result' : 'Report'}: ${o.testName}`} size="lg">
      <form onSubmit={submit} noValidate className="space-y-4" data-testid="dept-result-form">
        <p className="text-sm text-gray-500">{o.requestNo} · {o.clinicalHistory}</p>
        <Field label={o.category === 'Laboratory' ? 'Result values / interpretation' : 'Findings and impression'} half={false}><textarea rows={5} value={result} onChange={(e) => setResult(e.target.value)} className={inputCls} data-testid="dept-result" /></Field>
        <label className="flex items-center gap-2 text-sm text-gray-300"><input type="checkbox" checked={abnormal} onChange={(e) => setAbnormal(e.target.checked)} data-testid="dept-abnormal" />Abnormal or critical: flag it for the doctor</label>
        <Field label="Upload the report" help="PDF, JPG or PNG, up to 1 MB" half={false}><input type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => pick(e.target.files?.[0])} className={inputCls} data-testid="dept-file" /></Field>
        {file && <p className="text-xs text-gray-500">Attached: {file.name}</p>}
        {err && <p className="text-sm text-red-500 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2" role="alert" data-testid="dept-error">{err}</p>}
        <div className="flex justify-end gap-3"><button type="button" onClick={onClose} className={btnGhost}>Cancel</button><button type="submit" className={btnPrimary} data-testid="dept-save">Save and send to doctor</button></div>
      </form>
    </Modal>
  );
}

export function DepartmentQueue({ category }: { category: Category }) {
  const db = useDb(); const mounted = useMounted(); const user = useAuthStore((s) => s.user);
  const [tab, setTab] = useState<'waiting' | 'progress' | 'done'>('waiting'); const [q, setQ] = useState(''); const [flash, setFlash] = useState<{ k: 'ok' | 'err'; t: string } | null>(null); const [entering, setEntering] = useState<Row | null>(null);
  const isLab = category === 'Laboratory'; const by = user?.name || (isLab ? 'Lab technician' : 'Radiographer');
  if (!mounted) return <div className="py-16 text-center text-sm text-gray-400">Loading...</div>;
  const rank = (p: string) => (p === 'STAT' ? 0 : p === 'Urgent' ? 1 : 2);
  const all = db.diagnosticOrders.filter((o) => o.category === category);
  const bucket = (o: Row) => (o.status === 'Ordered' ? 'waiting' : ['Sample collected', 'In process'].includes(o.status) ? 'progress' : 'done');
  const list = all.filter((o) => bucket(o) === tab && (!q.trim() || `${o.requestNo} ${fullName(patientOf(db, o.patientId))} ${patientOf(db, o.patientId)?.uhid} ${o.testName}`.toLowerCase().includes(q.trim().toLowerCase())))
    .sort((a, b) => (tab === 'done' ? String(b.completedAt || b.cancelledAt).localeCompare(String(a.completedAt || a.cancelledAt)) : rank(a.priority) - rank(b.priority) || String(a.orderedAt).localeCompare(String(b.orderedAt))));
  const run = (fn: () => void, ok: string) => { try { fn(); setFlash({ k: 'ok', t: ok }); } catch (e) { setFlash({ k: 'err', t: errMsg(e) }); } };
  const count = (b: string) => all.filter((o) => bucket(o) === b).length;

  return (
    <div className="space-y-5">
      <div><h1 className="text-2xl font-semibold text-white flex items-center gap-2">{isLab ? <FlaskConical size={24} className="text-blue-500" /> : <ScanLine size={24} className="text-blue-500" />}{isLab ? 'Laboratory Requests' : 'Radiology Requests'}</h1>
        <p className="text-sm text-gray-400 mt-1">{isLab ? 'Requests from doctors. Collect the sample, run the test, enter the result and upload the report.' : 'Imaging requests from doctors. Do the scan, enter the findings and upload the report.'} STAT and urgent requests come first.</p></div>
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4" data-testid="dept-tiles">{[[isLab ? 'Waiting for sample' : 'Waiting for scan', count('waiting'), 'text-amber-500'], ['In progress', count('progress'), 'text-indigo-500'], ['Completed', count('done'), 'text-emerald-600'], ['STAT / urgent open', all.filter((o) => rank(o.priority) < 2 && ['Ordered', 'Sample collected', 'In process'].includes(o.status)).length, 'text-red-500']].map(([l, n, c]: any) => <div key={l} className={`${card} p-5`}><p className="text-sm text-gray-400">{l}</p><p className={`text-3xl font-semibold mt-3 ${c}`}>{n}</p></div>)}</div>
      {flash && <Alert kind={flash.k}><span data-testid="dept-flash">{flash.t}</span></Alert>}
      <div className="flex flex-wrap items-center gap-3">
        <div className="inline-flex p-1 rounded-2xl bg-gray-500/10 gap-1" role="tablist">{([['waiting', isLab ? 'Waiting for sample' : 'Waiting for scan'], ['progress', 'In progress'], ['done', 'Completed']] as const).map(([k, l]) => <button key={k} role="tab" type="button" aria-selected={tab === k} onClick={() => setTab(k)} className={`px-4 py-2 text-sm font-medium rounded-xl whitespace-nowrap ${tab === k ? 'wn-tab-on bg-[#1f3a5f] text-white' : 'text-gray-400'}`} data-testid={`dtab-${k}`}>{l} ({count(k)})</button>)}</div>
        <div className="relative"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search request, patient or test" className="pl-9 pr-3 py-2 w-72 text-sm" data-testid="dept-find" /></div>
      </div>
      <div className={`${card} overflow-hidden`}><div className="overflow-x-auto"><table className="w-full text-sm" data-testid="dept-table">
        <thead><tr className="text-left">{['Request', 'Priority', 'Patient', isLab ? 'Test and specimen' : 'Study', 'Ordered by', 'Status', ''].map((h, i) => <th key={i} className="px-4 py-3">{h}</th>)}</tr></thead>
        <tbody>{list.map((o) => { const p = patientOf(db, o.patientId); return (
          <tr key={o.id} className="border-b border-gray-800 align-top" data-order={o.id}>
            <td className="px-4 py-3 font-medium text-white whitespace-nowrap">{o.requestNo || '-'}<span className="block text-xs text-gray-400 font-normal">{dateTimeOf(o.orderedAt)}</span></td>
            <td className="px-4 py-3"><Pill value={prioTone(o.priority)} label={o.priority || 'Routine'} /></td>
            <td className="px-4 py-3 min-w-[160px] text-white">{fullName(p)}<span className="block text-xs text-gray-500">{p?.uhid} · {p ? `${ageOf(p.dob)} / ${p.gender}` : ''}</span></td>
            <td className="px-4 py-3 min-w-[180px]">{o.testName}{isLab ? <span className="block text-xs text-gray-500">{o.specimen}{o.fasting === 'Yes' ? ' · fasting needed' : ''}{o.sampleId ? ` · ${o.sampleId}` : ''}</span> : <span className="block text-xs text-gray-500">{o.bodyPart}{o.laterality && o.laterality !== 'Not applicable' ? ` (${o.laterality})` : ''} · contrast {o.contrast}{o.pregnant === 'Yes' ? ' · PREGNANT' : ''}</span>}<span className="block text-xs text-gray-400">{o.clinicalHistory}</span></td>
            <td className="px-4 py-3">{staffName(db, o.doctorId)}</td>
            <td className="px-4 py-3"><Pill value={tone(o.status)} label={label(o.status, o.category)} />{o.abnormal && <span className="block text-[11px] text-red-500">Abnormal</span>}</td>
            <td className="px-4 py-3 text-right whitespace-nowrap">
              {o.status === 'Ordered' && isLab && <SmallBtn tone="green" onClick={() => run(() => collectSample(o.id, by), `Sample collected for ${o.testName}`)} data-testid={`collect-${o.id}`}>Collect sample</SmallBtn>}
              {o.status === 'Ordered' && !isLab && <SmallBtn tone="green" onClick={() => run(() => startProcessing(o.id, by), `${o.testName} scan started`)} data-testid={`start-${o.id}`}>Start scan</SmallBtn>}
              {o.status === 'Sample collected' && <SmallBtn tone="green" onClick={() => run(() => startProcessing(o.id, by), `${o.testName} is being tested`)} data-testid={`process-${o.id}`}>Start testing</SmallBtn>}
              {['Sample collected', 'In process'].includes(o.status) && <SmallBtn onClick={() => setEntering(o)} data-testid={`enter-${o.id}`}>{isLab ? 'Enter result' : 'Enter report'}</SmallBtn>}
              {o.status === 'Completed' && <Report o={o} />}
            </td>
          </tr>); })}
          {!list.length && <tr><td colSpan={7} className="px-4 py-12 text-center text-gray-500">Nothing here. Requests from doctors arrive by themselves.</td></tr>}</tbody></table></div></div>
      {entering && <ResultModal key={entering.id} o={entering} by={by} onClose={() => setEntering(null)} onDone={(m) => setFlash({ k: 'ok', t: m })} />}
    </div>
  );
}
