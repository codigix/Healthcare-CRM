"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import DailyRounds from '@/features/doctor/DailyRounds';
import { ArrowLeft, CalendarCheck, FileText, Pencil, Plus, Power, Star, Trash2 } from 'lucide-react';
import Modal from '@/components/UI/Modal';
import { useDataLoading } from '@/data/serverStore';
import { useDb, update, create, remove, DbError, type Row } from '@/data/db';
import { ageOf, dateTimeOf, deptName, fullName, staffName, tokenLabel, activeAdmission, careStatus } from '@/data/receptionActions';
import { fmtDate } from '@/data/actions';
import FileImage from '@/components/FileImage';
import { todayStr } from '@/data/slots';
import { useAuthStore } from '@/lib/store';
import { useMounted } from '@/features/admin/ui';
import { openDataUrl } from '@/features/reception/parts';
import { careTimeline } from '@/data/clinical';
import { myDoctorId } from '@/features/doctor/DoctorAppointments';
import { actingDoctorFor } from '@/data/ipdRounds';
import PatientOtIcuTab from '@/features/otIcu/PatientOtIcuTab';
import { OrderTestModal, ResultModal } from '@/features/clinical/ClinicalForms';
import { downloadPdf, printPdf, viewPdf } from '@/data/prescriptionPdf';
import PatientForm from '@/features/reception/PatientForm';
import { Alert, Pill, SmallBtn } from '@/features/reception/parts';

const V = ({ label, value }: { label: string; value?: React.ReactNode }) => <div className="evp-f"><span>{label}</span><div className="evp-val">{value || ''}</div></div>;
const Sec = ({ title, children, right }: { title: string; children: React.ReactNode; right?: React.ReactNode }) => <><div className="evp-sec"><span>{title}</span>{right}</div>{children}</>;
const TONE: Record<string, string> = { blue: '#1b7fc7', teal: '#3f9c8a', amber: '#f39a38', green: '#2e9d57', red: '#d32f2f', gray: '#9aa4b0' };

/** Draws the page while the patient is loading; '-' where an empty field would show a default. */
const NOBODY = { id: '', status: '-', payer: '-', postalDifferent: 'Yes', postalAddress: '-' } as unknown as Row;

/** Patient Details in the same form style as the rest of the system: banner, tab strip, label-and-value sections and standard grids. */
export default function PatientProfilePage() {
  const { id } = useParams<{ id: string }>();
  const db = useDb();
  const mounted = useMounted();
  const router = useRouter();
  const role = useAuthStore((s) => s.user?.role);
  const readOnly = role === 'doctor' || role === 'nurse';
  const [editing, setEditing] = useState(false);
  const sp = useSearchParams();
  const [tab, setTab] = useState(sp.get('tab') === 'rounds' ? 'rounds' : sp.get('tab') === 'otIcu' ? 'otIcu' : 'timeline');
  // ?from=/doctor/ipd-patients: Back returns to the page that opened Patient Details (internal paths only); otherwise the usual list.
  const fromRaw = sp.get('from') || '';
  const fromPage = fromRaw.startsWith('/') && !fromRaw.startsWith('//') ? fromRaw : '';
  const backTo = fromPage || (role === 'doctor' || role === 'nurse' ? '/patients' : '/front-office/search');
  const [orderOpen, setOrderOpen] = useState(false); const [resultFor, setResultFor] = useState<Row | null>(null);
  const authUser = useAuthStore((s) => s.user);
  const [msg, setMsg] = useState<{ k: 'ok' | 'err'; t: string } | null>(null);
  const loading = useDataLoading();
  const p = db.patients.find((x) => x.id === id) ?? (loading ? NOBODY : undefined);
  if (!mounted) return <div className="py-16 text-center text-sm text-gray-400">Loading...</div>;
  if (!p) return <div className="space-y-4"><Alert kind="err">This patient was not found. The record may have been deleted.</Alert><Link href="/front-office/search" className="evd-link">Back to patient search</Link></div>;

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
  const save = (v: Record<string, any>, newDocs: { docType: string; title: string; fileName: string; fileSize: number; fileData: string }[] = []) => { try { update('patients', p.id, v); newDocs.forEach((d) => create('patientDocuments', { patientId: p.id, ...d, verified: 'No', notes: '' })); setEditing(false); setMsg({ k: 'ok', t: 'Profile updated' }); } catch (e) { return e instanceof DbError ? e.message : 'Could not save'; } };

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
  const activeEnc = db.encounters.find((e) => e.patientId === p.id && e.status !== 'CONSULTATION_COMPLETED' && (!myId || e.doctorId === myId));
  const dob = p.dob ? `${fmtDate(p.dob)} (${ageOf(p.dob)})` : '';

  const overview = (
    <div data-testid="overview">
      <Sec title="Personal Details"><div className="evp-grid">
        <V label="Title" value={p.title} /><V label="First Name" value={p.firstName} /><V label="Middle Name" value={p.middleName} /><V label="Last Name" value={p.lastName} /><V label="DOB / Age" value={dob} /><V label="Gender" value={p.gender} />
        <V label="Marital Status" value={p.maritalStatus} /><V label="Occupation" value={p.occupation} /><V label="Language" value={p.language} /><V label="Education Level" value={p.educationLevel} /><V label="Religion" value={p.religion} /><V label="Citizen" value={p.nationality} />
        <V label="Email Id" value={p.email} /><V label="Blood Group" value={p.bloodGroup} /><V label="ID Proof" value={p.idProofType && p.idProofType !== 'None' ? `${p.idProofType}: ${p.idProofNumber || ''}` : ''} />
      </div></Sec>
      <Sec title="Home Address"><div className="evp-grid">
        <V label="Address" value={p.address} /><V label="Suburb" value={p.suburb} /><V label="City" value={p.city} /><V label="Country" value={p.country} /><V label="State" value={p.state} /><V label="Code" value={p.pincode} />
        <V label="Telephone" value={p.phone} /><V label="Alt. Telephone" value={p.altPhone} /><V label="Postal Address" value={p.postalDifferent === 'Yes' ? p.postalAddress : 'Same as home address'} />
      </div></Sec>
      <Sec title="Next of Kin"><div className="evp-grid">
        <V label="Next of Kin Name" value={p.emergencyName} /><V label="Relation" value={p.emergencyRelation} /><V label="Telephone" value={p.emergencyPhone} />
        <V label="Address" value={p.kinAddress} /><V label="Suburb" value={p.kinSuburb} /><V label="City" value={p.kinCity} /><V label="Country" value={p.kinCountry} /><V label="Code" value={p.kinCode} />
      </div></Sec>
      <Sec title="Payer Information"><div className="evp-grid">
        <V label="Payer" value={p.payer || (p.hasInsurance === 'Yes' ? 'Insurance' : 'Private Cash')} /><V label="Insurer" value={p.insuranceProvider} /><V label="Policy No." value={p.policyNumber} /><V label="TPA" value={p.tpaName} /><V label="Valid Till" value={p.policyValidTill ? fmtDate(p.policyValidTill) : ''} />
      </div></Sec>
      <Sec title="Registration Details"><div className="evp-grid">
        <V label="Registration No." value={p.uhid} /><V label="MRN" value={p.mrn} /><V label="Registered On" value={dateTimeOf(p.registeredAt)} /><V label="Registration Type" value={p.registrationType} /><V label="Hospital Branch" value={db.branches.find((b) => b.id === p.branchId)?.name} /><V label="Registered By" value={p.registeredBy} />
        <V label="Referred By" value={p.referredBy} /><V label="Patient Type" value={p.patientType} /><V label="Notes" value={p.notes} />
      </div></Sec>
    </div>
  );

  const timelineTab = (
    <div data-testid="care-timeline">
      <Sec title="Care Timeline"><p className="evp-sub">Every step done with this patient: registration, visits, consultation, prescriptions, tests and admissions.</p>
        <ol className="evp-tl">{timeline.map((e, i) => (
          <li key={i} data-kind={e.kind}><span className="evp-dot" style={{ background: TONE[e.tone] || '#9aa4b0' }} /><div><p className="evp-tl-t">{e.title}</p>{e.detail && <p className="evp-sub">{e.detail}</p>}<p className="evp-sub" style={{ color: '#8a94a0' }}>{dateTimeOf(e.at)}</p></div></li>))}
          {!timeline.length && <li className="evp-sub">Nothing recorded yet.</li>}</ol></Sec>
    </div>
  );

  const rxTab = (
    <div data-testid="rx-list">
      <Sec title={`Prescriptions (${rxs.filter((r) => r.status !== 'Draft' || isDoctor).length})`} right={isDoctor && activeEnc ? <Link href={`/doctor/consultation/workspace/${activeEnc.id}?step=prescription`} className="evp-act" data-testid="open-consultation"><Plus size={13} /> Open visit ({activeEnc.encounterNo})</Link> : null}>
        {rxs.filter((r) => r.status !== 'Draft' || isDoctor).map((r) => { const o = db.pharmacyOrders.find((x) => x.prescriptionId === r.id); const st = r.status === 'Issued' ? 'Approved' : r.status; return (
          <div key={r.id} className="evp-card" data-rx={r.id}>
            <div className="evp-card-h"><span><b>{r.rxNo || 'Draft prescription'}</b> · {r.diagnosis} <span className="evp-sub">· {staffName(db, r.doctorId)} · {dateTimeOf(r.approvedAt || r.issuedAt || r.createdAt)}</span></span>
              <span className="flex gap-2 items-center"><Pill value={st === 'Cancelled' ? 'Cancelled' : st === 'Draft' ? 'Checked-in' : 'Completed'} label={st} />{o && <Pill value={o.status === 'Dispensed' ? 'Completed' : o.status === 'Cancelled' ? 'Cancelled' : 'Checked-in'} label={`Pharmacy: ${o.status}`} />}</span></div>
            <table className="evs-table"><thead><tr>{['SN', 'Medicine', 'Dosage', 'Frequency', 'Days', 'Qty', 'Note'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
              <tbody>{(r.items || []).map((m: any, i: number) => <tr key={i}><td>{i + 1}</td><td>{m.medicine}</td><td>{m.dosage}</td><td>{m.frequency}</td><td>{m.duration}</td><td>{m.quantity || ''}</td><td>{[m.food, m.notes].filter(Boolean).join(', ')}</td></tr>)}</tbody></table>
            {r.advice && <p className="evp-sub" style={{ margin: '6px 0 0' }}><b>Advice:</b> {r.advice}</p>}
            {r.pdfData && <div className="evp-links"><button type="button" onClick={() => viewPdf(r.pdfData)} data-testid="profile-pdf-view">View PDF</button><button type="button" onClick={() => downloadPdf(r.pdfData, r.pdfFileName)} data-testid="profile-pdf-download">Download PDF</button><button type="button" onClick={() => printPdf(r.pdfData)}>Print</button></div>}
          </div>); })}
        {!rxs.length && <p className="evs-none">No prescription written yet.</p>}
      </Sec>
    </div>
  );

  const labTab = (
    <div data-testid="order-list">
      <Sec title={`Lab and Radiology (${orders.length})`} right={isDoctor ? <button type="button" onClick={() => setOrderOpen(true)} className="evp-act" data-testid="order-test"><Plus size={13} /> Order test</button> : null}>
        <div style={{ overflowX: 'auto' }}><table className="evs-table"><thead><tr>{['SN', 'Test', 'Category', 'Ordered By', 'Ordered', 'Priority', 'Status', 'Result', ''].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{orders.map((o, i) => (
            <tr key={o.id} data-order={o.id}><td>{i + 1}</td><td>{o.testName}{o.notes ? <span className="evp-sub"> · {o.notes}</span> : null}</td><td>{o.category}</td><td>{staffName(db, o.doctorId)}</td><td>{dateTimeOf(o.orderedAt)}</td><td>{o.priority}</td><td><Pill value={o.status === 'Completed' ? 'Completed' : 'Pending'} label={o.status} /></td>
              <td>{o.status === 'Completed' ? <>{o.result || 'Report attached.'}{o.fileData && <button type="button" onClick={() => openDataUrl(o.fileData)} className="evd-link" style={{ marginLeft: 6 }}>{o.fileName || 'View'}</button>}</> : ''}</td>
              <td>{o.status !== 'Completed' && isDoctor && <SmallBtn onClick={() => setResultFor(o)} data-testid={`add-result-${o.id}`}>Add result</SmallBtn>}</td></tr>))}
            {!orders.length && <tr><td colSpan={9} className="evs-none">No lab or radiology test ordered yet.</td></tr>}</tbody></table></div>
      </Sec>
    </div>
  );

  const visitsTab = (
    <Sec title={`Visits (${visits.length})`} right={!readOnly ? <Link href={`/front-office/appointments?patient=${p.id}`} className="evp-act"><CalendarCheck size={13} /> Book appointment</Link> : null}>
      <table className="evs-table"><thead><tr>{['SN', 'Date', 'Time', 'Token', 'Doctor', 'Department', 'Type', 'Status'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{visits.map((a, i) => <tr key={a.id}><td>{i + 1}</td><td>{fmtDate(a.date)}</td><td>{a.time}</td><td>{tokenLabel(a.tokenNo)}</td><td>{staffName(db, a.doctorId)}</td><td>{deptName(db, a.departmentId)}</td><td>{a.visitType}</td><td><Pill value={a.status} /></td></tr>)}{!visits.length && <tr><td colSpan={8} className="evs-none">No visits yet.</td></tr>}</tbody></table>
    </Sec>
  );
  const docsTab = (
    <Sec title={`Documents (${docs.length})`} right={!readOnly ? <Link href={`/front-office/documents?patient=${p.id}`} className="evp-act">Manage documents</Link> : null}>
      <table className="evs-table"><thead><tr>{['SN', 'Type', 'Title', 'File', 'Verified', ''].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{docs.map((d, i) => <tr key={d.id}><td>{i + 1}</td><td>{d.docType}</td><td>{d.title}</td><td>{d.fileData && String(d.fileData).startsWith('data:image') ? <button type="button" onClick={() => openDataUrl(d.fileData)} className="flex items-center gap-2 text-left" data-testid="doc-thumb"><FileImage src={d.fileData} style={{ width: 34, height: 34, objectFit: 'cover', border: '1px solid #cfd8e3' }} />{d.fileName}</button> : d.fileName}</td><td>{d.verified || 'No'}</td><td>{d.fileData ? <button type="button" className="evd-link" onClick={() => openDataUrl(d.fileData)}>View</button> : <span style={{ color: '#9aa4b0' }}>name only</span>}</td></tr>)}{!docs.length && <tr><td colSpan={6} className="evs-none">No documents uploaded.</td></tr>}</tbody></table>
    </Sec>
  );
  const admTab = (
    <Sec title={`Admissions (${adms.length})`} right={!readOnly ? <Link href="/front-office/transfers" className="evp-act">Admit / transfer</Link> : null}>
      <table className="evs-table"><thead><tr>{['SN', 'Admitted', 'Bed', 'Doctor', 'Reason', 'Status', 'Left'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{adms.map((a, i) => <tr key={a.id}><td>{i + 1}</td><td>{dateTimeOf(a.admittedAt)}</td><td>{a.bedNumber} {a.wardName && `(${a.wardName})`}</td><td>{staffName(db, a.doctorId)}</td><td>{a.diagnosis}</td><td><Pill value={a.status} /></td><td>{dateTimeOf(a.dischargedAt)}</td></tr>)}{!adms.length && <tr><td colSpan={7} className="evs-none">Never admitted.</td></tr>}</tbody></table>
    </Sec>
  );
  const fbTab = (
    <Sec title={`Feedback (${fbs.length})`} right={!readOnly ? <Link href="/front-office/follow-up" className="evp-act">Add feedback</Link> : null}>
      <table className="evs-table"><thead><tr>{['SN', 'Category', 'Rating', 'Comments'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{fbs.map((f, i) => <tr key={f.id}><td>{i + 1}</td><td>{f.category}</td><td style={{ color: '#d98a0a', whiteSpace: 'nowrap' }}><Star size={12} style={{ display: 'inline', marginTop: -2 }} /> {f.rating}/5</td><td>{f.comments}</td></tr>)}{!fbs.length && <tr><td colSpan={4} className="evs-none">No feedback yet.</td></tr>}</tbody></table>
    </Sec>
  );

  // Daily Doctor Rounds: shown for patients who have an IPD admission. The current admission, else the latest one.
  const roundsAdm = adm || adms[0];
  // A common doctor login (not linked to a doctor) records the visit under the doctor Reception assigned to the admission.
  const roundsDoc = roundsAdm ? actingDoctorFor(db, roundsAdm, myId) : { id: '', name: '' };
  const roundsTab = roundsAdm ? <DailyRounds key={roundsAdm.id} admission={roundsAdm} doctorId={roundsDoc.id} doctorName={roundsDoc.name} enteredBy={String(authUser?.name || '')} canAdd={isDoctor && !!roundsDoc.id && roundsAdm.doctorId === roundsDoc.id} autoOpen={sp.get('tab') === 'rounds' && sp.get('new') === '1'} /> : null;

  const TABS: [string, string, React.ReactNode][] = [['timeline', 'Care Timeline', timelineTab], ['overview', 'Overview', overview], ...(roundsTab ? [['rounds', 'Daily Doctor Rounds', roundsTab] as [string, string, React.ReactNode]] : []), ['rx', `Prescriptions (${rxs.length})`, rxTab], ['lab', `Lab & Radiology (${orders.length})`, labTab], ['visits', `Visits (${visits.length})`, visitsTab], ['docs', `Documents (${docs.length})`, docsTab], ['adm', `Admissions (${adms.length})`, admTab], ...(adms.length ? [['otIcu', 'OT & ICU', <PatientOtIcuTab key="otIcu" db={db} patientId={p.id} />] as [string, string, React.ReactNode]] : []), ['fb', `Feedback (${fbs.length})`, fbTab]];

  return (
    <div data-testid="patient-profile">
      <h1 className="evs-h1">Patient Details</h1>
      {msg && <div style={{ marginBottom: 10 }}><Alert kind={msg.k}>{msg.t}</Alert></div>}
      {adm && <div style={{ marginBottom: 10 }}><Alert kind="info">Admitted in {adm.wardName}, bed {adm.bedNumber} under {staffName(db, adm.doctorId)}</Alert></div>}
      <div className="evp">
        <div className="evp-banner">
          <Link href={backTo} className="ecl-ibtn evp-back" aria-label="Back" title={fromPage ? 'Back' : 'Back to patient list'} data-testid="profile-back"><ArrowLeft size={16} /></Link>
          {p.photo ? <img src={p.photo} alt="" className="evp-photo" data-testid="profile-photo" /> : <span className="evp-photo evp-initials">{[p.firstName, p.lastName].map((n: string) => n?.[0]).join('').toUpperCase()}</span>}
          <div className="evp-id">
            <div className="flex flex-wrap items-center gap-2"><h2 className="evp-name">{fullName(p)}</h2><Pill value={p.status || 'Active'} />{p.isVip === 'Yes' && <Pill value="Upcoming" label="VIP" />}</div>
            <div className="evp-meta"><span>Reg. No.: <b>{p.uhid}</b></span><span>MRN: <b>{p.mrn}</b></span><span>Age/Gender: <b>{ageOf(p.dob)} / {p.gender}</b></span>{p.bloodGroup && <span>Blood: <b>{p.bloodGroup}</b></span>}<span>Mobile: <b>{p.phone}</b></span></div>
            <div className="evp-meta"><span className="flex items-center gap-1.5">Status: <span data-testid="care-status"><Pill value={cs.value} /></span>{cs.detail && <span className="evp-sub">{cs.detail}</span>}</span><span>Patient Type: <b>{p.patientType}</b></span><span>Payer: <b>{p.payer || (p.hasInsurance === 'Yes' ? 'Insurance' : 'Private Cash')}</b></span></div>
          </div>
          {!readOnly && (<div className="evp-actions">
            <Link href={`/front-office/appointments?patient=${p.id}`} className="ecl-ibtn evp-ib" title="Book appointment" data-testid="profile-book"><CalendarCheck size={17} /></Link>
            <button type="button" onClick={() => setEditing(true)} className="ecl-ibtn evp-ib" title="Edit data" data-testid="profile-edit"><Pencil size={17} /></button>
            <button type="button" onClick={toggleStatus} className="ecl-ibtn evp-ib" title={inactive ? 'Mark Active' : 'Mark Inactive'} data-testid="profile-status"><Power size={17} /></button>
            <button type="button" onClick={del} className="ecl-ibtn evp-ib evp-del" title="Delete" data-testid="profile-delete"><Trash2 size={17} /></button>
          </div>)}
        </div>
        <div className="evp-tabs" role="tablist">{TABS.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)} data-testid={`ptab-${k}`}>{l}</button>)}</div>
        <div className="evp-cols">
          <div className="evp-main" data-testid={`ppanel-${tab}`}>{TABS.find((t) => t[0] === tab)![2]}</div>
          <aside className="evp-side">
            <div className="evp-card" data-testid="member-card" style={{ background: '#17365c', color: '#fff', border: 0 }}>
              <p style={{ fontSize: 13, fontWeight: 600, color: '#fff' }}>{db.hospitalProfile[0]?.name || 'Hospital'}</p>
              <p style={{ margin: '14px 0 12px', display: 'inline-block', padding: '3px 12px', background: 'rgba(0,0,0,.25)', color: '#bad7f2', fontStyle: 'italic', fontWeight: 700, letterSpacing: '.05em' }}>{p.isVip === 'Yes' ? 'VIP PATIENT' : p.hasInsurance === 'Yes' ? 'INSURED PATIENT' : 'PATIENT'}</p>
              <div className="flex justify-between" style={{ fontSize: 11, color: '#fff' }}><span>{fullName(p)} | {p.uhid}</span><span>{p.policyValidTill ? `Valid till ${fmtDate(p.policyValidTill)}` : p.mrn}</span></div>
            </div>
            <div className="evp-panel"><div className="evp-ph"><span>Health Reports</span>{!readOnly && <Link href={`/front-office/documents?patient=${p.id}`}>Manage</Link>}</div>
              <ul className="evp-list">{docs.slice(0, 5).map((d) => (
                <li key={d.id}>{d.fileData && String(d.fileData).startsWith('data:image') ? <FileImage src={d.fileData} style={{ width: 28, height: 28, objectFit: 'cover' }} /> : <FileText size={18} color="#1b7fc7" />}
                  <div className="min-w-0 flex-1"><p style={{ fontSize: 12 }} className="truncate">{d.title || d.fileName}</p><p className="evp-sub">{d.docType}{d.fileSize ? ` · ${Math.max(1, Math.round(Number(d.fileSize) / 1024))} KB` : ''}</p></div>
                  {d.fileData ? <button type="button" onClick={() => openDataUrl(d.fileData)} className="evd-link" style={{ fontSize: 11 }}>View</button> : null}</li>))}{!docs.length && <li className="evp-sub">No documents uploaded.</li>}</ul></div>
            <div className="evp-panel"><div className="evp-ph"><span>Appointments</span></div>
              <p className="evp-subh">Upcoming</p><ul className="evp-list">{upcoming.slice(0, 3).map((a) => <li key={a.id}><div className="flex-1"><p style={{ fontSize: 12, fontWeight: 600 }}>{staffName(db, a.doctorId)}</p><p className="evp-sub">{fmtDate(a.date)} · {a.time} · {a.reason || a.visitType}</p></div><Pill value={a.status} /></li>)}{!upcoming.length && <li className="evp-sub">No upcoming appointment.</li>}</ul>
              <p className="evp-subh">History</p><ul className="evp-list">{history.slice(0, 3).map((a) => <li key={a.id}><div className="flex-1"><p style={{ fontSize: 12, fontWeight: 600 }}>{staffName(db, a.doctorId)}</p><p className="evp-sub">{fmtDate(a.date)} · {a.time} · {a.reason || a.visitType}</p></div><Pill value={a.status} /></li>)}{!history.length && <li className="evp-sub">No past visits.</li>}</ul></div>
          </aside>
        </div>
      </div>
      {orderOpen && <OrderTestModal open onClose={() => setOrderOpen(false)} ctx={clinicalCtx} onDone={(m) => setMsg({ k: 'ok', t: m })} />}
      <ResultModal key={resultFor?.id || 'none'} order={resultFor} onClose={() => setResultFor(null)} onDone={(m) => setMsg({ k: 'ok', t: m })} />
      <Modal isOpen={editing} onClose={() => setEditing(false)} title={`Edit ${fullName(p)}`} size="5xl">
        <PatientForm initial={p} submitLabel="Save changes" onSubmit={save} onCancel={() => setEditing(false)} />
      </Modal>
    </div>
  );
}
