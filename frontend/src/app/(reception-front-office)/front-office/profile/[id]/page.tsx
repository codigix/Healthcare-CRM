"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, ChevronRight, FlaskConical, Pill as PillIcon, Plus, ListChecks, FileText, Pencil, Trash2, CalendarCheck, Star } from 'lucide-react';
import Modal from '@/components/UI/Modal';
import { useDb, update, remove, DbError, type Row } from '@/data/db';
import { ageOf, dateTimeOf, deptName, fullName, staffName, tokenLabel, activeAdmission, careStatus } from '@/data/receptionActions';
import { fmtDate } from '@/data/actions';
import { todayStr } from '@/data/slots';
import { useAuthStore } from '@/lib/store';
import { Panel, Tabs, useMounted } from '@/features/admin/ui';
import { openDataUrl } from '@/features/reception/parts';
import { careTimeline } from '@/data/clinical';
import { myDoctorId } from '@/features/doctor/DoctorAppointments';
import { OrderTestModal, ResultModal } from '@/features/clinical/ClinicalForms';
import { downloadPdf, printPdf, viewPdf } from '@/data/prescriptionPdf';
import PatientForm from '@/features/reception/PatientForm';
import { Alert, Pill, SmallBtn, Table, Td, Tr, btnGhost, btnPrimary } from '@/features/reception/parts';

const Row2 = ({ label, value }: { label: string; value?: React.ReactNode }) => (
  <div className="flex justify-between gap-4 py-1.5 border-b border-gray-800/60 last:border-0"><span className="text-sm text-gray-400">{label}</span><span className="text-sm text-gray-100 text-right">{value || '-'}</span></div>
);

export default function PatientProfilePage() {
  const { id } = useParams<{ id: string }>();
  const db = useDb();
  const mounted = useMounted();
  const router = useRouter();
  const role = useAuthStore((s) => s.user?.role);
  const readOnly = role === 'doctor' || role === 'nurse';
  const [editing, setEditing] = useState(false);
  const [orderOpen, setOrderOpen] = useState(false); const [resultFor, setResultFor] = useState<Row | null>(null);
  const authUser = useAuthStore((s) => s.user);
  const [msg, setMsg] = useState<{ k: 'ok' | 'err'; t: string } | null>(null);
  const p = db.patients.find((x) => x.id === id);
  if (!mounted) return <div className="py-16 text-center text-sm text-gray-400">Loading...</div>;
  if (!p) return <div className="space-y-4"><Alert kind="err">This patient was not found. The record may have been deleted.</Alert><Link href="/front-office/search" className={btnGhost}>Back to patient search</Link></div>;

  const visits = db.appointments.filter((a) => a.patientId === p.id).sort((a, b) => `${b.date}${b.time}`.localeCompare(`${a.date}${a.time}`));
  const docs = db.patientDocuments.filter((d) => d.patientId === p.id);
  const adms = db.admissions.filter((a) => a.patientId === p.id).sort((a, b) => String(b.admittedAt).localeCompare(String(a.admittedAt)));
  const fbs = db.feedback.filter((f) => f.patientId === p.id);
  const adm = activeAdmission(db, p.id);
  const inactive = (p.status || 'Active') === 'Inactive';

  const toggleStatus = () => { try { update('patients', p.id, { status: inactive ? 'Active' : 'Inactive' }); setMsg({ k: 'ok', t: `Patient marked ${inactive ? 'Active' : 'Inactive'}` }); } catch (e) { setMsg({ k: 'err', t: e instanceof DbError ? e.message : 'Could not update' }); } };
  const del = () => {
    if (!window.confirm(`Delete the record of ${fullName(p)} (${p.uhid})? This cannot be undone.`)) return;
    try { remove('patients', p.id); router.push('/front-office/search'); } catch (e) { setMsg({ k: 'err', t: e instanceof DbError ? e.message : 'Could not delete' }); }
  };
  const save = (v: Record<string, any>) => { try { update('patients', p.id, v); setEditing(false); setMsg({ k: 'ok', t: 'Profile updated' }); } catch (e) { return e instanceof DbError ? e.message : 'Could not save'; } };

  const overview = (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
      <Panel title="Personal">
        <Row2 label="Full name" value={fullName(p)} /><Row2 label="Gender" value={p.gender} /><Row2 label="Date of birth" value={`${fmtDate(p.dob)} (${ageOf(p.dob)})`} /><Row2 label="Blood group" value={p.bloodGroup} /><Row2 label="Marital status" value={p.maritalStatus} />
        <Row2 label="Religion" value={p.religion} /><Row2 label="Language" value={p.language} /><Row2 label="Occupation" value={p.occupation} />
      </Panel>
      <Panel title="Contact and address">
        <Row2 label="Mobile" value={p.phone} /><Row2 label="Alternate mobile" value={p.altPhone} /><Row2 label="Email" value={p.email} /><Row2 label="Address" value={[p.address, p.city, p.state, p.pincode].filter(Boolean).join(', ')} />
        <Row2 label="Emergency contact" value={p.emergencyName ? `${p.emergencyName} (${p.emergencyRelation || 'contact'}), ${p.emergencyPhone || ''}` : ''} />
      </Panel>
      <Panel title="Identification and registration">
        <Row2 label="UHID" value={p.uhid} /><Row2 label="MRN" value={p.mrn} /><Row2 label="ID proof" value={p.idProofType ? `${p.idProofType}: ${p.idProofNumber}` : ''} /><Row2 label="Registered on" value={dateTimeOf(p.registeredAt)} />
        <Row2 label="Registration type" value={p.registrationType} /><Row2 label="Referred by" value={p.referredBy} />
      </Panel>
      <Panel title="Insurance and notes">
        <Row2 label="Insurance" value={p.hasInsurance === 'Yes' ? `${p.insuranceProvider}, policy ${p.policyNumber}${p.policyValidTill ? `, valid till ${fmtDate(p.policyValidTill)}` : ''}` : 'No insurance'} /><Row2 label="Notes" value={p.notes} />
      </Panel>
    </div>
  );
  const visitsTab = (
    <Panel title={`${visits.length} visit${visits.length === 1 ? '' : 's'}`} actions={<Link href={`/front-office/appointments?patient=${p.id}`} className="text-xs text-blue-400">Book appointment</Link>}>
      <Table head={['Date', 'Time', 'Token', 'Doctor', 'Department', 'Type', 'Status']} empty="No visits yet.">
        {visits.map((a) => <Tr key={a.id}><Td>{fmtDate(a.date)}</Td><Td>{a.time}</Td><Td>{tokenLabel(a.tokenNo)}</Td><Td>{staffName(db, a.doctorId)}</Td><Td>{deptName(db, a.departmentId)}</Td><Td>{a.visitType}</Td><Td><Pill value={a.status} /></Td></Tr>)}
      </Table>
    </Panel>
  );
  const docsTab = (
    <Panel title={`${docs.length} document${docs.length === 1 ? '' : 's'}`} actions={<Link href={`/front-office/documents?patient=${p.id}`} className="text-xs text-blue-400">Manage documents</Link>}>
      <Table head={['Type', 'Title', 'File', 'Verified', '']} empty="No documents uploaded.">{docs.map((d) => <Tr key={d.id}><Td>{d.docType}</Td><Td>{d.title}</Td><Td>{d.fileData && String(d.fileData).startsWith('data:image') ? <button type="button" onClick={() => openDataUrl(d.fileData)} className="flex items-center gap-2 text-left" data-testid="doc-thumb"><img src={d.fileData} alt="" className="w-10 h-10 rounded-lg object-cover border border-gray-700" />{d.fileName}</button> : d.fileName}</Td><Td>{d.verified || 'No'}</Td><Td>{d.fileData ? <button type="button" className="text-blue-400 text-xs underline" onClick={() => openDataUrl(d.fileData)}>View</button> : <span className="text-xs text-gray-600">name only</span>}</Td></Tr>)}</Table>
    </Panel>
  );
  const admTab = (
    <Panel title={`${adms.length} admission${adms.length === 1 ? '' : 's'}`} actions={<Link href="/front-office/transfers" className="text-xs text-blue-400">Admit / transfer</Link>}>
      <Table head={['Admitted', 'Bed', 'Doctor', 'Reason', 'Status', 'Left']} empty="Never admitted.">
        {adms.map((a) => <Tr key={a.id}><Td>{dateTimeOf(a.admittedAt)}</Td><Td>{a.bedNumber} {a.wardName && `(${a.wardName})`}</Td><Td>{staffName(db, a.doctorId)}</Td><Td>{a.diagnosis}</Td><Td><Pill value={a.status} /></Td><Td>{dateTimeOf(a.dischargedAt)}</Td></Tr>)}
      </Table>
    </Panel>
  );
  const fbTab = (
    <Panel title={`${fbs.length} feedback`} actions={<Link href="/front-office/follow-up" className="text-xs text-blue-400">Add feedback</Link>}>
      <Table head={['Category', 'Rating', 'Comments']} empty="No feedback yet.">{fbs.map((f) => <Tr key={f.id}><Td>{f.category}</Td><Td><span className="text-amber-400"><Star size={13} className="inline -mt-0.5" /> {f.rating}/5</span></Td><Td>{f.comments}</Td></Tr>)}</Table>
    </Panel>
  );

  const upcoming = visits.filter((a) => ['Booked', 'Checked-in', 'In consultation'].includes(a.status) && a.date >= todayStr()).reverse();
  const history = visits.filter((a) => !upcoming.includes(a));
  const cs = careStatus(db, p);

  const isDoctor = role === 'doctor';
  const myId = myDoctorId(db, authUser);
  const rxs = db.prescriptions.filter((r) => r.patientId === p.id).sort((a, b) => String(b.issuedAt).localeCompare(String(a.issuedAt)));
  const orders = db.diagnosticOrders.filter((o) => o.patientId === p.id).sort((a, b) => String(b.orderedAt).localeCompare(String(a.orderedAt)));
  const timeline = careTimeline(db, p.id);
  const todayAppt = db.appointments.find((a) => a.patientId === p.id && a.date === todayStr() && (!myId || a.doctorId === myId) && ['Checked-in', 'In consultation', 'Booked'].includes(a.status));
  const clinicalCtx = { patientId: p.id, doctorId: myId, doctors: db.staff.filter((s) => s.staffType === 'Doctor').map((s) => ({ id: s.id, name: s.name })), appointmentId: todayAppt?.id };
  const TONE: Record<string, string> = { blue: 'bg-blue-500', teal: 'bg-[#5fd6d0]', amber: 'bg-amber-400', green: 'bg-emerald-500', red: 'bg-red-500', gray: 'bg-gray-400' };

  const timelineTab = (
    <section className="bg-dark-secondary border border-gray-800 rounded-2xl p-6" data-testid="care-timeline">
      <h2 className="text-base font-semibold text-white mb-1">Care timeline</h2>
      <p className="text-sm text-gray-500 mb-5">Every step done with this patient: registration, visits, consultation, prescriptions, tests and admissions.</p>
      <ol className="relative border-l-2 border-gray-800 ml-2 space-y-5">
        {timeline.map((e, i) => (
          <li key={i} className="ml-5" data-kind={e.kind}>
            <span className={`absolute -left-[7px] mt-1.5 w-3 h-3 rounded-full ring-4 ring-white ${TONE[e.tone]}`} />
            <p className="text-sm font-medium text-white">{e.title}</p>
            {e.detail && <p className="text-sm text-gray-500">{e.detail}</p>}
            <p className="text-xs text-gray-400 mt-0.5">{dateTimeOf(e.at)}</p>
          </li>))}
        {!timeline.length && <li className="ml-5 text-sm text-gray-500">Nothing recorded yet.</li>}
      </ol>
    </section>
  );
  const activeEnc = db.encounters.find((e) => e.patientId === p.id && e.status !== 'CONSULTATION_COMPLETED' && (!myId || e.doctorId === myId));
  const rxTab = (
    <div className="space-y-4" data-testid="rx-list">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-base font-semibold text-white">{rxs.filter((r) => r.status !== 'Draft' || isDoctor).length} prescription{rxs.length === 1 ? '' : 's'}</h2>
        {isDoctor && activeEnc && <Link href={`/doctor/consultation/workspace/${activeEnc.id}?step=prescription`} className={btnPrimary} data-testid="open-consultation"><Plus size={15} /> Open consultation ({activeEnc.encounterNo})</Link>}</div>
      {rxs.filter((r) => r.status !== 'Draft' || isDoctor).map((r) => { const o = db.pharmacyOrders.find((x) => x.prescriptionId === r.id); const st = r.status === 'Issued' ? 'Approved' : r.status; return (
        <section key={r.id} className="bg-dark-secondary border border-gray-800 rounded-2xl p-5" data-rx={r.id}>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3"><div><p className="font-semibold text-white">{r.rxNo || 'Draft prescription'} · {r.diagnosis}</p><p className="text-xs text-gray-500">{staffName(db, r.doctorId)} · {dateTimeOf(r.approvedAt || r.issuedAt || r.createdAt)}{r.encounterId ? ` · ${db.encounters.find((e) => e.id === r.encounterId)?.encounterNo || ''}` : ''}</p></div>
            <div className="flex flex-wrap items-center gap-2"><Pill value={st === 'Cancelled' ? 'Cancelled' : st === 'Draft' ? 'Checked-in' : 'Completed'} label={st} />{o && <Pill value={o.status === 'Dispensed' ? 'Completed' : o.status === 'Cancelled' ? 'Cancelled' : 'Checked-in'} label={`Pharmacy: ${o.status}`} />}</div></div>
          <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left">{['Medicine', 'Dosage', 'How often', 'Days', 'Qty', 'Note'].map((h) => <th key={h} className="px-3 py-2">{h}</th>)}</tr></thead>
            <tbody>{(r.items || []).map((m: any, i: number) => <tr key={i} className="border-b border-gray-800"><td className="px-3 py-2 text-white">{m.medicine}</td><td className="px-3 py-2">{m.dosage}</td><td className="px-3 py-2">{m.frequency}</td><td className="px-3 py-2">{m.duration}</td><td className="px-3 py-2">{m.quantity || '-'}</td><td className="px-3 py-2">{[m.food, m.notes].filter(Boolean).join(', ') || '-'}</td></tr>)}</tbody></table></div>
          {r.advice && <p className="text-sm text-gray-500 mt-3"><b className="text-white">Advice:</b> {r.advice}</p>}
          {r.pdfData && <div className="flex flex-wrap gap-2 mt-3"><button type="button" onClick={() => viewPdf(r.pdfData)} className={btnGhost} data-testid="profile-pdf-view">View PDF</button><button type="button" onClick={() => downloadPdf(r.pdfData, r.pdfFileName)} className={btnGhost} data-testid="profile-pdf-download">Download PDF</button><button type="button" onClick={() => printPdf(r.pdfData)} className={btnGhost}>Print</button></div>}
        </section>); })}
      {!rxs.length && <p className="text-sm text-gray-500 bg-dark-secondary border border-gray-800 rounded-2xl p-8 text-center">No prescription written yet.</p>}
    </div>
  );  const labTab = (
    <div className="space-y-4" data-testid="order-list">
      <div className="flex items-center justify-between"><h2 className="text-base font-semibold text-white">{orders.length} test{orders.length === 1 ? '' : 's'} (lab and radiology)</h2>
        {isDoctor && <button type="button" onClick={() => setOrderOpen(true)} className={btnPrimary} data-testid="order-test"><Plus size={15} /> Order test</button>}</div>
      {orders.map((o) => (
        <section key={o.id} className="bg-dark-secondary border border-gray-800 rounded-2xl p-5" data-order={o.id}>
          <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="font-semibold text-white">{o.testName}</p><p className="text-xs text-gray-500">{o.category} · ordered by {staffName(db, o.doctorId)} · {dateTimeOf(o.orderedAt)}{o.priority && o.priority !== 'Routine' ? ` · ${o.priority}` : ''}</p></div>
            <div className="flex items-center gap-2"><Pill value={o.status === 'Completed' ? 'Completed' : 'Pending'} label={o.status} />{o.status !== 'Completed' && isDoctor && <SmallBtn onClick={() => setResultFor(o)} data-testid={`add-result-${o.id}`}>Add result</SmallBtn>}</div></div>
          {o.notes && <p className="text-xs text-gray-500 mt-2">Reason: {o.notes}</p>}
          {o.status === 'Completed' && (
            <div className="mt-3 p-3 rounded-xl bg-[#f4f6f7] text-sm">
              <p className="text-white">{o.result || 'Report attached.'}</p>
              {o.fileData && <button type="button" onClick={() => openDataUrl(o.fileData)} className="mt-2 flex items-center gap-2 text-blue-400 underline text-xs">{String(o.fileData).startsWith('data:image') && <img src={o.fileData} alt="" className="w-12 h-12 rounded-lg object-cover" />}{o.fileName}</button>}
              <p className="text-xs text-gray-500 mt-1">Reported {dateTimeOf(o.completedAt)}</p>
            </div>)}
        </section>))}
      {!orders.length && <p className="text-sm text-gray-500 bg-dark-secondary border border-gray-800 rounded-2xl p-8 text-center">No lab or radiology test ordered yet.</p>}
    </div>
  );
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Link href={readOnly ? '/patients' : '/front-office/search'} className="w-10 h-10 rounded-xl bg-dark-secondary border border-gray-800 flex items-center justify-center text-white" aria-label="Back to patient list"><ArrowLeft size={18} /></Link>
        <div><p className="text-xs text-gray-500">Back to patient list</p><h1 className="text-2xl font-semibold text-white leading-tight">Patient Details</h1></div>
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_340px] gap-6">
        <div className="space-y-6 min-w-0">
          <section className="bg-dark-secondary border border-gray-800 rounded-2xl p-5 flex flex-wrap items-center gap-4">
            {p.photo
              ? <img src={p.photo} alt="" className="w-20 h-20 rounded-2xl object-cover" data-testid="profile-photo" />
              : <span className="w-20 h-20 rounded-2xl bg-[#a5f0ec] text-[#0e4f55] text-2xl font-semibold flex items-center justify-center">{[p.firstName, p.lastName].map((n: string) => n?.[0]).join('').toUpperCase()}</span>}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2"><h2 className="text-2xl font-semibold text-[#1f3a5f]">{fullName(p)}</h2><Pill value={p.status || 'Active'} />{p.isVip === 'Yes' && <Pill value="Upcoming" label="VIP" />}</div>
              <p className="text-sm text-gray-500 mt-1">Patient ID: <b className="text-white">{p.uhid}</b> · MRN {p.mrn} · {ageOf(p.dob)} / {p.gender}{p.bloodGroup ? ` · ${p.bloodGroup}` : ''}</p>
              <p className="text-sm mt-2 flex flex-wrap items-center gap-2"><span className="text-gray-500">Status:</span><span data-testid="care-status"><Pill value={cs.value} /></span>{cs.detail && <span className="text-xs text-gray-500">{cs.detail}</span>}<span className="text-xs text-gray-500">{p.patientType}</span></p>
            </div>
            {!readOnly && (<div className="ml-auto flex flex-wrap gap-2">
              <Link href={`/front-office/appointments?patient=${p.id}`} className={btnPrimary} data-testid="profile-book"><CalendarCheck size={16} /> Book appointment</Link>
              <button type="button" onClick={() => setEditing(true)} className={btnGhost} data-testid="profile-edit"><Pencil size={16} /> Edit data</button>
              <button type="button" onClick={toggleStatus} className={btnGhost}>{inactive ? 'Mark Active' : 'Mark Inactive'}</button>
              <button type="button" onClick={del} className="flex items-center gap-2 px-4 py-2 bg-red-500/10 border border-red-500/30 rounded-xl text-sm text-red-500 hover:bg-red-500/20" data-testid="profile-delete"><Trash2 size={16} /> Delete</button>
            </div>)}
          </section>
          {adm && <Alert kind="info">Admitted in {adm.wardName}, bed {adm.bedNumber} under {staffName(db, adm.doctorId)}</Alert>}
          {msg && <Alert kind={msg.k}>{msg.t}</Alert>}
          <Tabs tabs={[{ id: 'timeline', label: 'Care timeline', node: timelineTab }, { id: 'overview', label: 'Overview', node: overview }, { id: 'rx', label: `Prescriptions (${rxs.length})`, node: rxTab }, { id: 'lab', label: `Lab & Radiology (${orders.length})`, node: labTab }, { id: 'visits', label: `Visits (${visits.length})`, node: visitsTab }, { id: 'docs', label: `Documents (${docs.length})`, node: docsTab }, { id: 'adm', label: `Admissions (${adms.length})`, node: admTab }, { id: 'fb', label: `Feedback (${fbs.length})`, node: fbTab }]} />
        </div>

        <aside className="space-y-6">
          <section className="rounded-2xl p-5 text-white bg-[#1f3a5f] relative overflow-hidden" data-testid="member-card">
            <p className="text-sm font-semibold flex items-center gap-2 !text-white"><span className="w-6 h-6 rounded-md bg-[#a5f0ec] inline-block" />{db.hospitalProfile[0]?.name || 'Hospital'}</p>
            <p className="mt-6 inline-block px-3 py-1 bg-black/20 text-[#a5f0ec] italic font-bold tracking-wide !text-[#a5f0ec]">{p.isVip === 'Yes' ? 'VIP PATIENT' : p.hasInsurance === 'Yes' ? 'INSURED PATIENT' : 'PATIENT'}</p>
            <div className="flex items-end justify-between mt-8 text-xs !text-white"><span className="!text-white">{fullName(p)} | {p.uhid}</span><span className="!text-white">{p.policyValidTill ? `Valid till ${fmtDate(p.policyValidTill)}` : p.mrn}</span></div>
          </section>
          <section className="bg-dark-secondary border border-gray-800 rounded-2xl p-5">
            <div className="flex items-center justify-between mb-3"><h2 className="text-base font-semibold text-white">Health reports</h2><Link href={`/front-office/documents?patient=${p.id}`} className="text-xs text-blue-400">Manage</Link></div>
            <ul className="space-y-2">{docs.slice(0, 5).map((d) => (
              <li key={d.id} className="flex items-center gap-3 p-3 rounded-xl bg-[#f4f6f7]">
                {d.fileData && String(d.fileData).startsWith('data:image') ? <img src={d.fileData} alt="" className="w-9 h-9 rounded-lg object-cover shrink-0" /> : <span className="w-9 h-9 rounded-lg bg-[#a5f0ec] text-[#0e4f55] flex items-center justify-center shrink-0"><FileText size={16} /></span>}
                <div className="min-w-0 flex-1"><p className="text-sm text-white truncate">{d.title || d.fileName}</p><p className="text-xs text-gray-500">{d.docType}{d.fileSize ? ` · ${Math.max(1, Math.round(Number(d.fileSize) / 1024))} KB` : ''}</p></div>
                {d.fileData ? <button type="button" onClick={() => openDataUrl(d.fileData)} className="text-gray-500 hover:text-white" aria-label="Open"><ChevronRight size={16} /></button> : null}
              </li>))}{!docs.length && <li className="text-sm text-gray-500">No documents uploaded.</li>}</ul>
          </section>
          <section className="bg-dark-secondary border border-gray-800 rounded-2xl p-5">
            <h2 className="text-base font-semibold text-white mb-3">Appointment</h2>
            <p className="text-sm font-medium text-gray-500 mb-2">Upcoming</p>
            <ul className="space-y-2 mb-4">{upcoming.slice(0, 3).map((a) => (
              <li key={a.id} className="p-3 rounded-xl border border-gray-800"><div className="flex items-center justify-between"><span className="text-xs text-[#1f3a5f] font-medium">{a.reason || a.visitType}</span><Pill value={a.status} /></div>
                <p className="text-sm font-semibold text-white mt-1">{staffName(db, a.doctorId)}</p><p className="text-xs text-gray-500 mt-1">{fmtDate(a.date)} · {a.time}</p></li>))}{!upcoming.length && <li className="text-sm text-gray-500">No upcoming appointment.</li>}</ul>
            <p className="text-sm font-medium text-gray-500 mb-2">History</p>
            <ul className="space-y-2">{history.slice(0, 3).map((a) => (
              <li key={a.id} className="p-3 rounded-xl border border-gray-800"><div className="flex items-center justify-between"><span className="text-xs text-[#1f3a5f] font-medium">{a.reason || a.visitType}</span><Pill value={a.status} /></div>
                <p className="text-sm font-semibold text-white mt-1">{staffName(db, a.doctorId)}</p><p className="text-xs text-gray-500 mt-1">{fmtDate(a.date)} · {a.time}</p></li>))}{!history.length && <li className="text-sm text-gray-500">No past visits.</li>}</ul>
          </section>
        </aside>
      </div>
      {orderOpen && <OrderTestModal open onClose={() => setOrderOpen(false)} ctx={clinicalCtx} onDone={(m) => setMsg({ k: 'ok', t: m })} />}
      <ResultModal key={resultFor?.id || 'none'} order={resultFor} onClose={() => setResultFor(null)} onDone={(m) => setMsg({ k: 'ok', t: m })} />
      <Modal isOpen={editing} onClose={() => setEditing(false)} title={`Edit ${fullName(p)}`} size="5xl">
        <PatientForm initial={p} submitLabel="Save changes" onSubmit={save} onCancel={() => setEditing(false)} />
      </Modal>
    </div>
  );
}