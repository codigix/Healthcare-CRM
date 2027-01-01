"use client";

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, CheckCircle2, Download, Eye, FileText, FlaskConical, Plus, Printer, ScanLine, Search, X } from 'lucide-react';
import { useAuthStore } from '@/lib/store';
import { useDb, getDb, type Row } from '@/data/db';
import { ageOf, dateTimeOf, doctorsOf, fullName, patientOf, staffName } from '@/data/receptionActions';
import { LAB_TESTS, RADIOLOGY_TESTS } from '@/data/clinical';
import { LATERALITY, PREGNANCY, PRIORITIES, SPECIMEN, cancelOrder, createRequest, groupRequests, markReviewed, type Category, type RequestGroup } from '@/data/diagnostics';
import { buildRequestPdf } from '@/data/requestPdf';
import { downloadPdf, printPdf, viewPdf } from '@/data/prescriptionPdf';
import FileImage from '@/components/FileImage';
import { todayStr } from '@/data/slots';
import { isActive } from '@/data/consultation';
import { useMounted } from '@/features/admin/ui';
import { PatientSearchBox, Pill, errMsg, openDataUrl } from '@/features/reception/parts';
import { ErBadge } from '@/features/common/ErBadge';
import { myDoctorId } from '@/features/doctor/DoctorAppointments';

const tone = (s: string) => (s === 'Completed' ? 'Completed' : s === 'Cancelled' ? 'Cancelled' : s === 'Ordered' ? 'Checked-in' : 'In consultation');
const label = (s: string, cat: string) => (s === 'Ordered' ? (cat === 'Laboratory' ? 'Waiting for sample' : 'Waiting for scan') : s === 'Sample collected' ? 'Sample collected' : s === 'In process' ? (cat === 'Laboratory' ? 'In process' : 'Reporting') : s);
const prioTone = (p: string) => (p === 'STAT' ? 'Cancelled' : p === 'Urgent' ? 'Checked-in' : 'Registered');

// ================================================================= eClinic popup frame and numbered section
function EclModal({ title, onClose, width = 1100, children }: { title: string; onClose: () => void; width?: number; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-[95] flex items-start justify-center bg-black/40 p-4 pt-8 overflow-auto" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-label={title} className="ecl ecl-opv" style={{ width, maxWidth: '100%' }}>
        <div className="ecl-rps-head"><h2 style={{ fontSize: 14 }}>{title}</h2><button type="button" onClick={onClose} className="ecl-rps-close" aria-label="Close"><X size={14} strokeWidth={3} /></button></div>
        <div className="evs evs-panel" style={{ margin: 0, minHeight: 0, padding: '12px 16px 16px', border: 0 }}>{children}</div>
      </div>
    </div>
  );
}
const EclSection = ({ n, title, right, children }: { n: number; title: string; right?: React.ReactNode; children: React.ReactNode }) => (
  <div style={{ marginBottom: 12 }}>
    <h4 className="flex items-center justify-between" style={{ fontSize: 13, fontWeight: 700, color: '#0d3b6e', borderBottom: '2px solid #bad7f2', padding: '4px 0', margin: '4px 0 10px' }}><span>{n}. {title}</span>{right}</h4>
    {children}
  </div>
);

// ================================================================= the standard request form
/** With `enc` the request is for that visit: its patient, doctor and diagnosis are filled in and the patient cannot be changed. */
export function RequestFormModal({ category, onClose, onDone, enc }: { category: Category; onClose: () => void; onDone: (m: string) => void; enc?: Row }) {
  const db = useDb(); const user = useAuthStore((s) => s.user);
  const mine = myDoctorId(db, user);
  const isLab = category === 'Laboratory';
  const [patient, setPatient] = useState<Row | null>((enc && patientOf(db, enc.patientId)) || null);
  const [doctorId, setDoctorId] = useState<string>(mine || enc?.doctorId || '');
  const [priority, setPriority] = useState('Routine'); const [date, setDate] = useState(todayStr()); const [point, setPoint] = useState('OPD lab');
  const [history, setHistory] = useState<string>(enc?.chiefComplaint || ''); const [dx, setDx] = useState<string>((enc?.diagnoses || []).map((d: any) => d.name).join('; ')); const [meds, setMeds] = useState(''); const [notes, setNotes] = useState('');
  const [picked, setPicked] = useState<string[]>([]); const [q, setQ] = useState(''); const [other, setOther] = useState(''); const [fasting, setFasting] = useState(false);
  const [body, setBody] = useState(''); const [side, setSide] = useState('Not applicable'); const [contrast, setContrast] = useState(''); const [preg, setPreg] = useState('Not applicable'); const [allergy, setAllergy] = useState(''); const [implants, setImplants] = useState('');
  const [numImages, setNumImages] = useState(''); const [machineRoom, setMachineRoom] = useState(''); const [positioningNotes, setPositioningNotes] = useState('');
  const [wardBed, setWardBed] = useState(''); const [patientContact, setPatientContact] = useState<string>((enc && patient?.phone) || ''); const [requiredByTime, setRequiredByTime] = useState(''); const [knownAllergies, setKnownAllergies] = useState(''); const [icdCode, setIcdCode] = useState('');
  const [declared, setDeclared] = useState(false); const [err, setErr] = useState(''); const [made, setMade] = useState<RequestGroup | null>(null); const [busy, setBusy] = useState(false);

  const catalogue = isLab ? LAB_TESTS : RADIOLOGY_TESTS;
  const shown = catalogue.filter((t) => !q.trim() || t.toLowerCase().includes(q.trim().toLowerCase()));
  const toggle = (t: string) => setPicked((x) => (x.includes(t) ? x.filter((y) => y !== t) : [...x, t]));
  const needsFast = picked.some((t) => SPECIMEN[t]?.fasting);
  const encounter = enc || (patient ? db.encounters.find((e) => e.patientId === patient.id && isActive(e) && (!mine || e.doctorId === mine)) : undefined);
  const appt = patient ? db.appointments.find((a) => a.patientId === patient.id && a.date === todayStr() && (!doctorId || a.doctorId === doctorId) && !['Cancelled', 'No-show'].includes(a.status)) : undefined;
  const female = patient?.gender === 'Female'; const age = patient ? parseInt(ageOf(patient.dob)) || 0 : 0; const askPreg = !isLab && female && age >= 12 && age <= 55;

  const pickPatient = (p: Row | null) => { setPatient(p); if (p) { const e = db.encounters.find((x) => x.patientId === p.id && isActive(x) && (!mine || x.doctorId === mine)); if (e && !dx) setDx((e.diagnoses || []).map((d: any) => d.name).join('; ')); if (e && !history) setHistory(e.chiefComplaint || ''); if (!patientContact && (p as any).phone) setPatientContact((p as any).phone); } };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      const tests = [...picked, ...(other.trim() ? [other.trim()] : [])];
      const rows = createRequest({ category, patientId: patient?.id || '', doctorId, appointmentId: encounter?.appointmentId || appt?.id, encounterId: encounter?.id, priority, requestedFor: date, clinicalHistory: history, provisionalDiagnosis: dx, relevantMedication: meds, notes, tests, fasting: fasting || needsFast, collectionPoint: point,
        wardBed, patientContact, requiredByTime, knownAllergies, icdCode,
        bodyPart: body, laterality: side, contrast, pregnant: askPreg ? preg : 'Not applicable', allergy, implants, numImages, machineRoom, positioningNotes, declared });
      const g = groupRequests(getDb().diagnosticOrders.filter((o) => o.requestNo === rows[0].requestNo))[0];
      setMade(g); onDone(`${g.requestNo} created: ${tests.length} ${isLab ? 'test' : 'stud'}${tests.length === 1 ? (isLab ? '' : 'y') : (isLab ? 's' : 'ies')} sent to the ${isLab ? 'laboratory' : 'radiology department'}.`);
    } catch (x) { setErr(errMsg(x)); } finally { setBusy(false); }
  };
  const pdf = async (mode: 'view' | 'download' | 'print') => { if (!made) return; try { const p = await buildRequestPdf(getDb(), groupRequests(getDb().diagnosticOrders.filter((o) => o.requestNo === made.requestNo))[0]); if (mode === 'view') viewPdf(p.dataUrl); else if (mode === 'download') downloadPdf(p.dataUrl, p.fileName); else printPdf(p.dataUrl); } catch (x) { setErr(errMsg(x)); } };

  if (made) return (
    <EclModal title={`${isLab ? 'Laboratory' : 'Radiology'} request created`} onClose={onClose} width={640}>
      <div className="text-center" style={{ padding: '8px 0' }} data-testid="request-made">
        <CheckCircle2 size={40} className="mx-auto" style={{ color: '#1d7a43' }} />
        <p style={{ fontSize: 22, fontWeight: 700, color: '#0d3b6e', margin: '6px 0' }} data-testid="made-no">{made.requestNo}</p>
        <p className="evs-sub" style={{ fontSize: 12.5, marginBottom: 12 }}>{made.tests.length} {isLab ? 'test(s)' : 'stud(ies)'} for {patient ? fullName(patient) : ''} were sent to the {isLab ? 'laboratory' : 'radiology department'}. The result and report will show on your Results page.</p>
        <div className="flex flex-wrap justify-center gap-2"><button type="button" onClick={() => pdf('view')} className="ecl-ibtn evs-save"><Eye size={14} /><span>View request form</span></button></div>
        {err && <p className="evs-note bad" role="alert">{err}</p>}
        <div style={{ marginTop: 12 }}><button type="button" onClick={onClose} className="ecl-ibtn evs-save" style={{ background: '#6b7480' }}>Close</button></div>
      </div>
    </EclModal>
  );

  const reqF = (l: string, node: React.ReactNode, req = false) => <label className="evs-f"><span>{l}{req && <b style={{ color: '#c62828' }}> *</b>}</span><div>{node}</div></label>;
  return (
    <EclModal title={isLab ? 'New laboratory test request' : 'New radiology imaging request'} onClose={onClose}>
      <form onSubmit={submit} noValidate data-testid="request-form">
        <EclSection n={1} title="Patient">
          {!enc && <PatientSearchBox value={patient} onChange={pickPatient} />}
          {patient && <p className="evs-note" style={{ margin: '8px 0 0' }}><b>{fullName(patient)}</b> · {patient.uhid} · {ageOf(patient.dob)} / {patient.gender}{patient.bloodGroup ? ` · ${patient.bloodGroup}` : ''}{encounter ? ` · linked to consultation ${encounter.encounterNo}` : appt ? " · linked to today's visit" : ' · no visit today'}</p>}
        </EclSection>

        <EclSection n={2} title="Request details">
          <div className="evs-grid2">
            {reqF('Priority', <select value={priority} onChange={(e) => setPriority(e.target.value)} data-testid="req-priority">{PRIORITIES.map((p) => <option key={p}>{p}</option>)}</select>, true)}
            {reqF('Required on', <input type="date" min={todayStr()} value={date} onChange={(e) => setDate(e.target.value)} data-testid="req-date" />, true)}
            {isLab && reqF('Collection point', <select value={point} onChange={(e) => setPoint(e.target.value)}>{['OPD lab', 'Ward bedside', 'Emergency', 'ICU', 'Operation theatre', 'Home collection'].map((p) => <option key={p}>{p}</option>)}</select>)}
            {reqF('Requesting doctor', mine ? <input readOnly className="evs-ro" value={staffName(db, mine)} /> : <select value={doctorId} onChange={(e) => setDoctorId(e.target.value)}><option value="">Select doctor</option>{doctorsOf(db).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>, true)}
            {isLab && (priority === 'STAT' || priority === 'Urgent') && reqF('Required by time', <input type="time" value={requiredByTime} onChange={(e) => setRequiredByTime(e.target.value)} data-testid="req-time" />)}
            {isLab && (point === 'Ward bedside' || point === 'Emergency' || point === 'ICU' || point === 'Operation theatre') && reqF('Ward / Bed no.', <input value={wardBed} onChange={(e) => setWardBed(e.target.value)} placeholder="e.g. Ward 3 / Bed 12" data-testid="req-ward" />, true)}
            {isLab && point === 'Home collection' && reqF('Patient contact phone', <input type="tel" value={patientContact} onChange={(e) => setPatientContact(e.target.value)} placeholder="Mobile number for collector" data-testid="req-contact" />, true)}
          </div>
        </EclSection>

        <EclSection n={3} title="Clinical information">
          {reqF('Clinical history / reason', <textarea rows={2} value={history} onChange={(e) => setHistory(e.target.value)} data-testid="req-history" placeholder="Symptoms, duration, what you want to rule out" />, true)}
          <div className="evs-grid2">
            {reqF('Provisional diagnosis', <input value={dx} onChange={(e) => setDx(e.target.value)} data-testid="req-dx" />, true)}
            {reqF('Current medication', <input value={meds} onChange={(e) => setMeds(e.target.value)} placeholder="Drugs currently taken" />)}
          </div>
        </EclSection>

        <EclSection n={4} title={isLab ? 'Tests required' : 'Studies required'} right={<span className="evs-sub">{picked.length} chosen</span>}>
          <div className="relative" style={{ maxWidth: 340, marginBottom: 8 }}><Search size={13} style={{ position: 'absolute', left: 8, top: 8, color: '#7a8592' }} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search the list" style={{ paddingLeft: 26 }} data-testid="req-search" /></div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3" style={{ gap: 6 }} data-testid="req-tests">{shown.map((t) => (
            <label key={t} className="flex items-start gap-2 cursor-pointer" style={{ padding: '6px 9px', fontSize: 12, border: `1px solid ${picked.includes(t) ? '#1b7fc7' : '#cfd8e3'}`, background: picked.includes(t) ? '#e8f2fd' : '#fff' }}><input type="checkbox" checked={picked.includes(t)} onChange={() => toggle(t)} style={{ marginTop: 2 }} data-test-name={t} />
              <span><span style={{ color: '#243a55', fontWeight: picked.includes(t) ? 600 : 400 }}>{t}</span>{isLab && SPECIMEN[t] && <span className="block evs-sub">{SPECIMEN[t].specimen}{SPECIMEN[t].fasting ? ' · fasting' : ''}</span>}</span></label>))}
            {!shown.length && <p className="evs-sub col-span-full">No match. Use "Other" below.</p>}</div>
          <div style={{ marginTop: 10 }}>{reqF(isLab ? 'Other test' : 'Other study', <input value={other} onChange={(e) => setOther(e.target.value)} placeholder="Not in the list" data-testid="req-other" />)}</div>
          {isLab && <label className="evs-chk" style={{ paddingLeft: 140 }}><input type="checkbox" checked={fasting || needsFast} disabled={needsFast} onChange={(e) => setFasting(e.target.checked)} />Patient must fast before the sample{needsFast ? ' (needed for a chosen test)' : ''}</label>}
        </EclSection>

        {!isLab && (
          <EclSection n={5} title="Imaging details">
            <div className="evs-grid2">
              {reqF('Body part / region', <input value={body} onChange={(e) => setBody(e.target.value)} data-testid="req-body" placeholder="e.g. Right knee" />, true)}
              {reqF('Laterality', <select value={side} onChange={(e) => setSide(e.target.value)}>{LATERALITY.map((p) => <option key={p}>{p}</option>)}</select>)}
              {reqF('Contrast needed', <select value={contrast} onChange={(e) => setContrast(e.target.value)} data-testid="req-contrast"><option value="">Select</option><option>No</option><option>Yes</option></select>, true)}
              {askPreg && reqF('Pregnancy status', <select value={preg} onChange={(e) => setPreg(e.target.value)} data-testid="req-preg">{PREGNANCY.map((p) => <option key={p}>{p}</option>)}</select>, true)}
              {reqF('Allergies', <input value={allergy} onChange={(e) => setAllergy(e.target.value)} placeholder="Contrast / drugs" />)}
              {reqF('Implants / pacemaker', <input value={implants} onChange={(e) => setImplants(e.target.value)} />)}
              {reqF('Number of images expected', <input type="number" min="0" value={numImages} onChange={(e) => setNumImages(e.target.value)} placeholder="e.g. 4" />)}
              {reqF('Preferred machine / room', <input value={machineRoom} onChange={(e) => setMachineRoom(e.target.value)} placeholder="e.g. CT room 1, MRI suite" />)}
            </div>
            {reqF('Positioning / special instructions', <textarea rows={2} value={positioningNotes} onChange={(e) => setPositioningNotes(e.target.value)} placeholder="Special positioning, breath-hold instructions, protocol notes…" />)}
          </EclSection>)}

        <EclSection n={isLab ? 5 : 6} title="Notes and confirmation">
          {reqF('Notes for the department', <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />)}
          <label className="flex items-start gap-2" style={{ padding: 10, border: '1px solid #cfd8e3', background: '#f5f8fc', fontSize: 12 }}><input type="checkbox" checked={declared} onChange={(e) => setDeclared(e.target.checked)} style={{ marginTop: 2 }} data-testid="req-declare" />I confirm that the patient and clinical details above are correct and that this {isLab ? 'test' : 'imaging'} is medically needed.</label>
        </EclSection>
        {err && <p className="evs-note bad" style={{ margin: '0 0 10px' }} role="alert" data-testid="req-error">{err}</p>}
        <div className="flex justify-end gap-2"><button type="button" onClick={onClose} className="ecl-ibtn evs-save" style={{ background: '#6b7480' }}>Cancel</button><button type="submit" disabled={busy} className="ecl-ibtn evs-save" style={{ opacity: busy ? 0.5 : 1 }} data-testid="req-submit">{isLab ? <FlaskConical size={14} /> : <ScanLine size={14} />}<span>Send request</span></button></div>
      </form>
    </EclModal>
  );
}

// ================================================================= request detail (doctor)
function Report({ o }: { o: Row }) {
  if (!o.fileData) return null;
  const isImg = String(o.fileData).startsWith('data:image');
  return (
    <div className="flex items-center gap-2 flex-wrap">
      {isImg && <FileImage src={o.fileData} className="w-10 h-10 rounded-lg object-cover" />}
      <button type="button" onClick={() => openDataUrl(o.fileData)} className="text-blue-400 underline text-xs text-left">{o.fileName || 'View report'}</button>
      <button type="button" onClick={() => downloadPdf(o.fileData, String(o.fileName || 'report.pdf'))} className="flex items-center gap-1 text-xs px-2 py-1 rounded" style={{ background: '#1d7a43', color: '#fff', fontWeight: 600 }}>
        <Download size={11} /> Download
      </button>
    </div>
  );
}

function RequestDetail({ g, onClose, canReview, reviewer }: { g: RequestGroup; onClose: () => void; canReview: boolean; reviewer: string }) {
  const db = useDb(); const [err, setErr] = useState(''); const [reason, setReason] = useState(''); const [cancelling, setCancelling] = useState('');
  const live = groupRequests(db.diagnosticOrders.filter((o) => (o.requestNo || `single-${o.id}`) === (g.tests[0].requestNo || `single-${g.tests[0].id}`)))[0] || g;
  const p = patientOf(db, live.patientId); const first = live.tests[0]; const isLab = live.category === 'Laboratory';
  const pdf = async (mode: 'view' | 'download' | 'print') => { try { const x = await buildRequestPdf(getDb(), live); if (mode === 'view') viewPdf(x.dataUrl); else if (mode === 'download') downloadPdf(x.dataUrl, x.fileName); else printPdf(x.dataUrl); } catch (e) { setErr(errMsg(e)); } };
  const prioColor = live.priority === 'STAT' ? '#c62828' : live.priority === 'Urgent' ? '#d98a3a' : '#1d7a43';
  const statusColor = live.status === 'Completed' ? '#1d7a43' : live.status === 'Cancelled' ? '#9aa3ad' : live.status === 'Ordered' ? '#d98a3a' : '#1e9bea';
  return (
    <EclModal title={`${isLab ? 'Laboratory' : 'Radiology'} Request — ${live.requestNo}`} onClose={onClose} width={900}>
      <div data-testid="request-detail" style={{ fontSize: 12.5 }}>
        {/* Patient + status bar */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, padding: '8px 0 10px', borderBottom: '1px solid #e3eaf2', marginBottom: 10 }}>
          <div>
            <span style={{ fontWeight: 700, fontSize: 14, color: '#0d3b6e' }}>{fullName(p)}</span>
            <span style={{ color: '#7a8592', marginLeft: 8 }}>{p?.uhid} · {p ? `${ageOf(p.dob)} / ${p.gender}` : ''}</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ background: prioColor, color: '#fff', borderRadius: 4, padding: '2px 10px', fontSize: 11, fontWeight: 700 }}>{live.priority}</span>
            <span style={{ background: statusColor, color: '#fff', borderRadius: 4, padding: '2px 10px', fontSize: 11, fontWeight: 700 }}>{live.status}</span>
            <span style={{ color: '#7a8592', fontSize: 11 }}>Ordered {dateTimeOf(live.orderedAt)} by {staffName(db, live.doctorId)}</span>
            <button type="button" onClick={() => pdf('view')} className="inv-act" style={{ height: 26, fontSize: 11.5 }} data-testid="detail-print"><Printer size={12} style={{ display: 'inline', marginRight: 3 }} />Request form</button>
          </div>
        </div>

        {/* Clinical summary */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px 20px', background: '#f8fafc', border: '1px solid #e3eaf2', borderRadius: 6, padding: '8px 12px', marginBottom: 10, fontSize: 12 }}>
          <div><span style={{ color: '#7a8592' }}>Clinical history: </span><b>{first.clinicalHistory || '-'}</b></div>
          <div><span style={{ color: '#7a8592' }}>Provisional diagnosis: </span><b>{first.provisionalDiagnosis || '-'}</b></div>
          {!isLab && first.bodyPart && <div><span style={{ color: '#7a8592' }}>Region: </span><b>{first.bodyPart}{first.laterality && first.laterality !== 'Not applicable' ? ` (${first.laterality})` : ''} · contrast {first.contrast}</b></div>}
          {first.notes && <div><span style={{ color: '#7a8592' }}>Notes: </span><b>{first.notes}</b></div>}
        </div>

        {/* Tests table */}
        <div style={{ overflowX: 'auto', marginBottom: 10 }}>
          <table className="evs-table">
            <thead>
              <tr>{[isLab ? 'Test / Specimen' : 'Study', 'Status', 'Progress', 'Result / Report', ''].map((h) => <th key={h}>{h}</th>)}</tr>
            </thead>
            <tbody>{live.tests.map((t) => (
              <tr key={t.id} data-order={t.id}>
                <td><b>{t.testName}</b>{isLab && t.specimen && <div className="evs-sub">{t.specimen}{t.fasting === 'Yes' ? ' · fasting' : ''}</div>}</td>
                <td><b style={{ color: t.status === 'Completed' ? '#1d7a43' : t.status === 'Cancelled' ? '#9aa3ad' : t.status === 'Ordered' ? '#d98a3a' : '#1e9bea' }}>{label(t.status, t.category)}</b></td>
                <td style={{ fontSize: 11, color: '#5a6473' }}>
                  {t.sampleId && <div>Sample {t.sampleId} · {dateTimeOf(t.collectedAt)}</div>}
                  {t.processingAt && <div>Started {dateTimeOf(t.processingAt)}</div>}
                  {t.completedAt && <div>Reported {dateTimeOf(t.completedAt)} by {t.reportedBy}</div>}
                  {t.cancelReason && <div style={{ color: '#c62828' }}>Cancelled: {t.cancelReason}</div>}
                  {!t.sampleId && !t.processingAt && !t.completedAt && !t.cancelReason && <span className="evs-sub">Waiting</span>}
                </td>
                <td style={{ minWidth: 220 }}>
                  {t.status === 'Completed' ? (
                    <div>
                      {t.abnormal && <div style={{ color: '#c62828', fontWeight: 600, fontSize: 11 }}>⚠ Abnormal result</div>}
                      <div style={{ fontSize: 12 }}>{t.result || 'See attached report.'}</div>
                      <Report o={t} />
                      {t.reviewedAt && <div style={{ fontSize: 11, color: '#1d7a43', marginTop: 2 }}>✓ Reviewed by {t.reviewedBy}</div>}
                    </div>
                  ) : <span className="evs-sub">—</span>}
                </td>
                <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                  {t.status === 'Completed' && canReview && !t.reviewedAt && (
                    <button type="button" className="inv-top" style={{ height: 26, fontSize: 11.5 }} onClick={() => { try { markReviewed(t.id, reviewer); } catch (e) { setErr(errMsg(e)); } }} data-testid={`review-${t.id}`}>Mark reviewed</button>
                  )}
                  {t.status === 'Ordered' && (cancelling === t.id
                    ? <span className="inline-flex gap-1"><input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason" style={{ width: 120 }} data-testid="cancel-reason" /><button type="button" className="inv-act" style={{ height: 26, fontSize: 11, color: '#c62828', borderColor: '#c62828' }} onClick={() => { try { cancelOrder(t.id, reason); setCancelling(''); setReason(''); } catch (e) { setErr(errMsg(e)); } }} data-testid="cancel-confirm">Confirm</button></span>
                    : <button type="button" className="inv-act" style={{ height: 26, fontSize: 11.5, color: '#c62828', borderColor: '#c62828' }} onClick={() => setCancelling(t.id)} data-testid={`cancel-${t.id}`}>Cancel</button>
                  )}
                </td>
              </tr>
            ))}</tbody>
          </table>
        </div>

        {err && <p className="evs-note bad" role="alert" data-testid="detail-error">{err}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => pdf('download')} className="inv-act" style={{ height: 30 }}><Download size={13} style={{ display: 'inline', marginRight: 4 }} />Download request form</button>
          {live.tests.some((t) => t.status === 'Completed' && t.fileData) && (
            <button type="button" onClick={() => { const t = live.tests.find((x) => x.status === 'Completed' && x.fileData); if (t) downloadPdf(t.fileData, String(t.fileName || 'report.pdf')); }} className="inv-top" style={{ height: 30, background: '#1d7a43', borderColor: '#1d7a43' }} data-testid="download-report">
              <Download size={13} style={{ display: 'inline', marginRight: 4 }} />Download report
            </button>
          )}
          <button type="button" onClick={onClose} className="inv-act" style={{ height: 30 }}>Close</button>
        </div>
      </div>
    </EclModal>
  );
}

// ================================================================= doctor: the request list
export function DoctorRequests({ category }: { category: Category }) {
  const db = useDb(); const mounted = useMounted(); const user = useAuthStore((s) => s.user);
  const [adding, setAdding] = useState(false); const [open, setOpen] = useState(''); const [tab, setTab] = useState('all'); const [q, setQ] = useState(''); const [prio, setPrio] = useState(''); const [flash, setFlash] = useState('');
  const isLab = category === 'Laboratory';
  const mine = myDoctorId(db, user);
  const groups = useMemo(() => groupRequests(db.diagnosticOrders.filter((o) => o.category === category && (!mine || o.doctorId === mine))), [db.diagnosticOrders, category, mine]);
  if (!mounted) return <div className="evs"><p className="evs-hint">Loading...</p></div>;

  const t = todayStr();
  const ready = (g: RequestGroup) => g.tests.some((x) => x.status === 'Completed' && !x.reviewedAt);
  const list = groups.filter((g) => (tab === 'all' || (tab === 'waiting' ? g.status === 'Ordered' : tab === 'progress' ? g.status === 'In progress' : tab === 'ready' ? ready(g) : tab === 'done' ? g.status === 'Completed' : g.status === 'Cancelled')) && (!prio || g.priority === prio)
    && (!q.trim() || `${g.requestNo} ${fullName(patientOf(db, g.patientId))} ${patientOf(db, g.patientId)?.uhid} ${g.tests.map((x) => x.testName).join(' ')}`.toLowerCase().includes(q.trim().toLowerCase())));
  const tile = (l: string, v: number, note: string, color: string) => <span style={{ borderLeft: `4px solid ${color}`, paddingLeft: 8 }} title={note}>{l}: <b>{v}</b> <span className="evs-sub">{note}</span></span>;
  const openG = groups.find((g) => g.requestNo === open);
  const title = isLab ? 'Lab Test Requests' : 'Radiology Requests';
  const TABS = [['all', 'All'], ['waiting', isLab ? 'Waiting for sample' : 'Waiting for scan'], ['progress', 'In progress'], ['ready', 'Results ready'], ['done', 'Completed'], ['cancelled', 'Cancelled']] as const;
  const countOf = (k: string) => groups.filter((g) => k === 'all' || (k === 'waiting' ? g.status === 'Ordered' : k === 'progress' ? g.status === 'In progress' : k === 'ready' ? ready(g) : k === 'done' ? g.status === 'Completed' : g.status === 'Cancelled')).length;

  return (
    <div className="evs" data-testid="req-page">
      <h1 className="evs-h1">{title}</h1>
      <div className="evs-info" data-testid="req-tiles">
        <span style={{ marginRight: 'auto', fontWeight: 700, fontSize: 13 }} className="flex items-center gap-2">{isLab ? <FlaskConical size={16} /> : <ScanLine size={16} />}{title} <span className="evs-sub" style={{ fontWeight: 400 }}>{isLab ? 'blood work, panels and pathology' : 'X-ray, ultrasound, CT, MRI'}</span></span>
        {tile('Requests today', groups.filter((g) => String(g.orderedAt).slice(0, 10) === t).length, 'raised by you', '#1e9bea')}
        {tile(isLab ? 'Waiting for sample' : 'Waiting for scan', groups.filter((g) => g.status === 'Ordered').length, 'not started', '#b26a00')}
        {tile('In progress', groups.filter((g) => g.status === 'In progress').length, isLab ? 'being tested' : 'being reported', '#5b4fc7')}
        {tile('Results ready', groups.filter(ready).length, 'not reviewed', '#1d7a43')}
      </div>
      <div className="evs-tabs" style={{ gridTemplateColumns: `repeat(${TABS.length}, minmax(0, 1fr))` }} role="tablist">
        {TABS.map(([k, l]) => <button key={k} role="tab" type="button" aria-selected={tab === k} onClick={() => setTab(k)} className={`evs-tab ${tab === k ? 'on' : ''}`} style={{ whiteSpace: 'nowrap' }} data-testid={`tab-${k}`}>{l.toUpperCase()} ({countOf(k)})</button>)}
      </div>
      <div className="evs-bar" style={{ flexWrap: 'wrap', gap: 8 }}>
        <span className="flex flex-wrap items-center gap-2">
          <span className="relative"><Search size={13} style={{ position: 'absolute', left: 7, top: 8, color: '#7a8592' }} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search request, patient or test" style={{ paddingLeft: 24, width: 260 }} data-testid="req-find" /></span>
          <select value={prio} onChange={(e) => setPrio(e.target.value)} aria-label="Priority"><option value="">All priorities</option>{PRIORITIES.map((p) => <option key={p}>{p}</option>)}</select>
          <span className="evs-sub">{list.length} request{list.length === 1 ? '' : 's'}</span>
        </span>
        <button type="button" onClick={() => setAdding(true)} className="ecl-ibtn evs-save" data-testid="create-new"><Plus size={14} /><span>Create New</span></button>
      </div>
      {flash && <p className="evs-note ok" role="status"><span data-testid="req-flash">{flash}</span></p>}
      <div style={{ overflowX: 'auto', padding: '8px 10px 12px' }}><table className="evs-table" data-testid="req-table">
        <thead><tr>{['SN', 'Request', 'Date', 'Patient', isLab ? 'Tests' : 'Studies', 'Priority', 'Status', 'Action'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{list.map((g, i) => { const p = patientOf(db, g.patientId); const done = g.tests.filter((x) => x.status === 'Completed').length; return (
          <tr key={g.requestNo} data-req={g.requestNo}>
            <td>{i + 1}</td>
            <td style={{ whiteSpace: 'nowrap' }}><b>{g.requestNo}</b></td><td style={{ whiteSpace: 'nowrap' }}>{dateTimeOf(g.orderedAt)}</td>
            <td style={{ minWidth: 150 }}><Link href={`/front-office/profile/${g.patientId}`} className="evs-link" style={{ fontSize: 12, fontWeight: 600, textDecoration: 'none' }}>{fullName(p)}</Link><div className="evs-sub">{p?.uhid} · {p ? `${ageOf(p.dob)} / ${p.gender}` : ''}</div><ErBadge db={db} patientId={g.patientId} /></td>
            <td style={{ minWidth: 200 }}><div className="flex flex-wrap gap-1">{g.tests.map((x) => <span key={x.id} style={{ padding: '1px 6px', fontSize: 11, border: '1px solid', ...(x.status === 'Completed' ? (x.abnormal ? { background: '#fdeceb', borderColor: '#f3b8b4', color: '#b3261e' } : { background: '#e9f7ee', borderColor: '#b6e0c4', color: '#1d7a43' }) : x.status === 'Cancelled' ? { background: '#f1f3f5', borderColor: '#d9dee5', color: '#8a94a0', textDecoration: 'line-through' } : { background: '#fff', borderColor: '#cfd8e3', color: '#2f3b49' }) }}>{x.testName}</span>)}</div><div className="evs-sub" style={{ marginTop: 3 }}>{done} of {g.tests.length} reported</div></td>
            <td><Pill value={prioTone(g.priority)} label={g.priority} /></td>
            <td><Pill value={tone(g.status === 'In progress' ? 'In process' : g.status)} label={g.status === 'Ordered' ? (isLab ? 'Waiting for sample' : 'Waiting for scan') : g.status} />{ready(g) && <div className="evs-sub" style={{ color: '#1d7a43', marginTop: 3 }}>Result ready</div>}</td>
            <td style={{ whiteSpace: 'nowrap' }}><button type="button" onClick={() => setOpen(g.requestNo)} className="ecl-ibtn evs-save" style={{ height: 26, fontSize: 11.5, ...(ready(g) ? { background: '#2e7d32' } : {}) }} data-testid={`view-${g.requestNo}`}><Eye size={13} /><span>{ready(g) ? 'View result' : 'View'}</span></button></td>
          </tr>); })}
          {!list.length && <tr><td colSpan={8} className="evs-none">{groups.length ? 'No request matches.' : `No request yet. Press Create New to order ${isLab ? 'a test' : 'a study'}.`}</td></tr>}</tbody></table></div>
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
  if (!mounted) return <div className="evs"><p className="evs-hint">Loading...</p></div>;
  const mine = myDoctorId(db, user);
  const all = db.diagnosticOrders.filter((o) => o.category === category && o.status === 'Completed' && (!mine || o.doctorId === mine)).sort((a, b) => String(b.completedAt).localeCompare(String(a.completedAt)));
  const list = all.filter((o) => (view === 'all' || (view === 'new' ? !o.reviewedAt : !!o.abnormal)) && (!q.trim() || `${fullName(patientOf(db, o.patientId))} ${patientOf(db, o.patientId)?.uhid} ${o.testName} ${o.requestNo}`.toLowerCase().includes(q.trim().toLowerCase())));
  const title = isLab ? 'Lab Results' : 'Radiology Reports';
  const TABS = [['all', `ALL (${all.length})`], ['new', `NOT REVIEWED (${all.filter((o) => !o.reviewedAt).length})`], ['abnormal', `ABNORMAL (${all.filter((o) => o.abnormal).length})`]] as const;
  const stat = (l: string, v: number, color: string) => <span style={{ borderLeft: `4px solid ${color}`, paddingLeft: 8 }}>{l}: <b>{v}</b></span>;
  return (
    <div className="evs" data-testid="res-page">
      <h1 className="evs-h1">{title}</h1>
      <div className="evs-info">
        <span style={{ marginRight: 'auto', fontWeight: 700, fontSize: 13 }} className="flex items-center gap-2"><FileText size={16} />{title} <span className="evs-sub" style={{ fontWeight: 400 }}>sent back for your requests; mark each one reviewed once read</span></span>
        {stat('Reported', all.length, '#1e9bea')}{stat('Not reviewed', all.filter((o) => !o.reviewedAt).length, '#b26a00')}{stat('Abnormal', all.filter((o) => o.abnormal).length, '#c62828')}
      </div>
      <div className="evs-tabs" style={{ gridTemplateColumns: `repeat(${TABS.length}, minmax(0, 1fr))` }} role="tablist">
        {TABS.map(([k, l]) => <button key={k} role="tab" type="button" aria-selected={view === k} onClick={() => setView(k)} className={`evs-tab ${view === k ? 'on' : ''}`} style={{ whiteSpace: 'nowrap' }} data-testid={`res-${k}`}>{l}</button>)}
      </div>
      <div className="evs-bar" style={{ gap: 8 }}>
        <span className="relative"><Search size={13} style={{ position: 'absolute', left: 7, top: 8, color: '#7a8592' }} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search patient, test or request" style={{ paddingLeft: 24, width: 260 }} /></span>
        <span className="evs-sub">{list.length} result{list.length === 1 ? '' : 's'}</span>
      </div>
      {err && <p className="evs-note bad" role="alert">{err}</p>}
      <div style={{ overflowX: 'auto', padding: '8px 10px 12px' }}><table className="evs-table" data-testid="res-table">
        <thead><tr>{['SN', 'Reported', 'Patient', isLab ? 'Test' : 'Study', 'Result', 'Report', 'Review'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{list.map((o, i) => { const p = patientOf(db, o.patientId); return (
          <tr key={o.id} data-order={o.id} style={o.abnormal && !o.reviewedAt ? { background: '#fff6f5' } : undefined}>
            <td>{i + 1}</td>
            <td style={{ whiteSpace: 'nowrap' }}>{dateTimeOf(o.completedAt)}<div className="evs-sub">{o.requestNo}</div></td>
            <td style={{ minWidth: 150 }}><Link href={`/front-office/profile/${o.patientId}`} className="evs-link" style={{ fontSize: 12, fontWeight: 600, textDecoration: 'none' }}>{fullName(p)}</Link><div className="evs-sub">{p?.uhid}</div><ErBadge db={db} patientId={o.patientId} /></td>
            <td><b style={{ fontWeight: 600 }}>{o.testName}</b></td>
            <td style={{ maxWidth: 340, ...(o.abnormal ? { color: '#b3261e', fontWeight: 600 } : {}) }}>{o.abnormal && <AlertTriangle size={13} className="inline mr-1" />}{o.result || 'See the attached report.'}{o.reportedBy && <div className="evs-sub" style={{ fontWeight: 400 }}>by {o.reportedBy}</div>}</td>
            <td><Report o={o} /></td>
            <td style={{ whiteSpace: 'nowrap' }}>{o.reviewedAt ? <span style={{ color: '#1d7a43', fontSize: 11.5 }}><CheckCircle2 size={13} className="inline" /> Reviewed</span> : <button type="button" className="ecl-ibtn evs-save" style={{ height: 26, fontSize: 11.5, background: '#2e7d32' }} onClick={() => { try { markReviewed(o.id, staffName(db, mine) || user?.name || 'Doctor'); setErr(''); } catch (e) { setErr(errMsg(e)); } }} data-testid={`review-${o.id}`}><CheckCircle2 size={13} /><span>Mark reviewed</span></button>}</td>
          </tr>); })}
          {!list.length && <tr><td colSpan={7} className="evs-none">{all.length ? 'Nothing matches.' : 'No result yet. Results appear here when the department uploads them.'}</td></tr>}</tbody></table></div>
    </div>
  );
}

// ================================================================= department: work queue

