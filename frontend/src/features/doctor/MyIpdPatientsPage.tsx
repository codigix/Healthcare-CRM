"use client";
/**
 * My IPD Patients: the admitted patients Reception assigned to the signed-in doctor. A login not linked to a doctor in Staff Master
 * is a common login and sees every doctor's admitted patients. Each row: Round (daily visit), Prescription (to pharmacy) and View.
 */
import React, { useState } from 'react';
import Link from 'next/link';
import { Eye, FlaskConical, Pill, Search, Stethoscope, X } from 'lucide-react';
import { DbError, useDb, type Row } from '@/data/db';
import { LAB_TESTS, RADIOLOGY_TESTS, orderTest } from '@/data/clinical';
import { icuTypeOf, inIcu, otIcuCan, otOfAdmission } from '@/data/otIcu';
import { useIpdUser } from '@/features/ipd/parts';
import { IcuRecommendDialog, OtRequestDialog } from '@/features/otIcu/parts';
import { dateTimeOf, doctorsOf, fullName, patientOf, staffName } from '@/data/receptionActions';
import { admissionNoOf } from '@/data/ipd';
import { actingDoctorFor, ipdPrescriptionsOf, latestRound, myIpdAdmissions } from '@/data/ipdRounds';
import { isNurseUser } from '@/data/consultation';
import { useAuthStore } from '@/lib/store';
import { useMounted } from '@/features/admin/ui';
import { myDoctorId } from '@/features/doctor/DoctorAppointments';
import { IpdRxModal, RoundModal } from '@/features/doctor/IpdQuickForms';

const TONE: Record<string, string> = { Stable: '#1b7fc7', Improving: '#2e9d57', Critical: '#d32f2f', Deteriorating: '#f39a38' };
const btn: React.CSSProperties = { height: 26, fontSize: 11.5, padding: '0 8px' };

/** Small Lab / Radiology order for an admitted patient, in the eClinic popup style (blue title bar, labelled rows). */
function IpdOrderTestDialog({ db, a, doctorId, onClose, onDone }: { db: any; a: Row; doctorId: string; onClose: () => void; onDone: (m: string) => void }) {
  const p = patientOf(db, a.patientId);
  const doctors = doctorsOf(db);
  const [category, setCategory] = useState('Laboratory'); const [priority, setPriority] = useState('Routine');
  const [test, setTest] = useState(''); const [notes, setNotes] = useState(''); const [doctor, setDoctor] = useState(doctorId); const [err, setErr] = useState('');
  const [items, setItems] = useState<{ category: string; test: string; priority: string; notes: string }[]>([]);
  const tests = category === 'Laboratory' ? LAB_TESTS : RADIOLOGY_TESTS;
  const f = (l: string, node: React.ReactNode, req = false) => <label className="evs-f"><span>{l}{req && <b style={{ color: '#c62828' }}> *</b>}</span><div>{node}</div></label>;
  const add = () => {
    setErr(''); const t = test.trim();
    if (!t) return setErr('Choose or type the test, then click Add');
    if (items.some((x) => x.category === category && x.test.toLowerCase() === t.toLowerCase())) return setErr(`${t} is already in the list`);
    setItems((x) => [...x, { category, test: t, priority, notes: notes.trim() }]); setTest(''); setNotes('');
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault(); setErr('');
    // a test typed but not yet added is ordered too
    const all = [...items]; const t = test.trim();
    if (t && !all.some((x) => x.category === category && x.test.toLowerCase() === t.toLowerCase())) all.push({ category, test: t, priority, notes: notes.trim() });
    if (!all.length) return setErr('Add at least one test');
    if (!doctor) return setErr('Select the ordering doctor');
    try {
      all.forEach((x) => orderTest({ patientId: a.patientId, doctorId: doctor, category: x.category, testName: x.test, priority: x.priority, notes: x.notes }));
      onDone(`${all.length} test${all.length === 1 ? '' : 's'} ordered for ${fullName(p)}: ${all.map((x) => x.test).join(', ')}`); onClose();
    } catch (x) { setErr(x instanceof DbError ? x.message : 'Something went wrong. Please try again.'); }
  };
  return (
    <div className="fixed inset-0 z-[95] flex items-start justify-center bg-black/40 p-4 pt-16 overflow-auto" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-label="Order lab or radiology test" className="ecl ecl-opv" style={{ width: 780, maxWidth: '100%' }}>
        <div className="ecl-rps-head"><h2 style={{ fontSize: 14 }}>Order lab / radiology test</h2><button type="button" onClick={onClose} className="ecl-rps-close" aria-label="Close"><X size={14} strokeWidth={3} /></button></div>
        <form onSubmit={submit} noValidate className="evs evs-panel" style={{ margin: 0, minHeight: 0, padding: '12px 16px 16px', border: 0 }} data-testid="myipd-order-form">
          <p className="evs-note" style={{ margin: '0 0 12px' }}>
            <b>{fullName(p)}</b> · {p?.uhid} · {p?.gender} · <b>{admissionNoOf(a)}</b> · {a.wardName || '-'} / Bed <b>{a.bedNumber || '-'}</b>
            {a.admissionType === 'Emergency' && <span style={{ marginLeft: 6, background: '#d32f2f', color: '#fff', fontSize: 10, fontWeight: 800, padding: '1px 6px' }}>EMERGENCY</span>}
          </p>
          <div className="evs-grid2">
            {f('Category', <select value={category} onChange={(e) => { setCategory(e.target.value); setTest(''); }} data-testid="myipd-order-cat"><option>Laboratory</option><option>Radiology</option></select>, true)}
            {f('Priority', <select value={priority} onChange={(e) => setPriority(e.target.value)} data-testid="myipd-order-prio"><option>Routine</option><option>Urgent</option><option>Emergency</option></select>)}
          </div>
          {!doctorId && f('Ordering doctor', <select value={doctor} onChange={(e) => setDoctor(e.target.value)}><option value="">Select doctor</option>{doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>, true)}
          {f(category === 'Laboratory' ? 'Test' : 'Study', <><input list="myipd-order-tests" value={test} onChange={(e) => setTest(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} placeholder="Type to search or choose from the list" data-testid="myipd-order-test" /><datalist id="myipd-order-tests">{tests.map((t) => <option key={t} value={t} />)}</datalist></>, true)}
          {f('Clinical notes', <div className="flex gap-2"><input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Why the test is needed" style={{ flex: 1 }} /><button type="button" className="ecl-ibtn evs-save" onClick={add} style={{ background: '#2e9d57', borderColor: '#2e9d57', whiteSpace: 'nowrap' }} data-testid="myipd-order-add"><span>+ Add</span></button></div>)}
          <table className="evs-table" style={{ marginTop: 10 }} data-testid="myipd-order-list">
            <thead><tr>{['SN', 'Category', 'Test / Study', 'Priority', 'Notes', ''].map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>
              {items.map((x, i) => (
                <tr key={`${x.category}-${x.test}`}>
                  <td>{i + 1}</td><td>{x.category}</td><td><b>{x.test}</b></td>
                  <td style={{ color: x.priority === 'Routine' ? undefined : '#c62828', fontWeight: x.priority === 'Routine' ? 400 : 700 }}>{x.priority}</td>
                  <td>{x.notes || '-'}</td>
                  <td><button type="button" onClick={() => setItems((l) => l.filter((_, j) => j !== i))} aria-label={`Remove ${x.test}`} style={{ color: '#c62828' }}><X size={14} /></button></td>
                </tr>))}
              {!items.length && <tr><td colSpan={6} className="evs-none">No test added yet. Choose a test and click + Add.</td></tr>}
            </tbody>
          </table>
          {err && <p className="evs-note" role="alert" style={{ margin: '8px 0 0', color: '#c62828', borderColor: '#f3b4b4', background: '#fff5f5' }}>{err}</p>}
          <div className="flex justify-end gap-2" style={{ marginTop: 14, borderTop: '1px solid #e3e9f0', paddingTop: 10 }}>
            <button type="button" className="ecl-ibtn" onClick={onClose}><span>Cancel</span></button>
            <button type="submit" className="ecl-ibtn evs-save" data-testid="myipd-order-save"><FlaskConical size={13} /><span>{items.length > 1 ? `Order ${items.length} tests` : 'Order test'}</span></button>
          </div>
        </form>
      </div>
    </div>
  );
}

/** OT / ICU: pick what to send to Reception (OT request, ICU transfer or ward transfer), then the existing request form opens. */
function IpdOtIcuDialog({ db, a, onClose, onDone }: { db: any; a: Row; onClose: () => void; onDone: (m: string) => void }) {
  const user = useIpdUser();
  const [kind, setKind] = useState<'' | 'ot' | 'toIcu' | 'toWard'>('');
  const p = patientOf(db, a.patientId);
  const icuNow = inIcu(db, a);
  const pendingIcu = db.icuRequests.find((r: Row) => r.admissionId === a.id && r.status === 'Recommended');
  const openOt = otOfAdmission(db, a.id).filter((r: Row) => !['Completed', 'Cancelled', 'Rejected'].includes(String(r.status)));
  const allowed = otIcuCan.request(user);
  if (kind === 'ot') return <OtRequestDialog db={db} a={a} user={user} onClose={onClose} onDone={onDone} />;
  if (kind) return <IcuRecommendDialog db={db} a={a} direction={kind === 'toIcu' ? 'To ICU' : 'To Ward'} user={user} onClose={onClose} onDone={onDone} />;
  const opt = (k: 'ot' | 'toIcu' | 'toWard', color: string, title: string, sub: string) => (
    <button type="button" onClick={() => setKind(k)} data-testid={`myipd-oticu-${k}`} style={{ display: 'block', width: '100%', textAlign: 'left', padding: '10px 12px', border: '1px solid #cfd8e3', borderLeft: `5px solid ${color}`, background: '#fff', marginBottom: 8 }}>
      <b style={{ color, fontSize: 13 }}>{title}</b><div className="evs-sub">{sub}</div>
    </button>);
  return (
    <div className="fixed inset-0 z-[95] flex items-start justify-center bg-black/40 p-4 pt-16 overflow-auto" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-label="OT / ICU request" className="ecl ecl-opv" style={{ width: 560, maxWidth: '100%' }}>
        <div className="ecl-rps-head"><h2 style={{ fontSize: 14 }}>OT / ICU request to Reception</h2><button type="button" onClick={onClose} className="ecl-rps-close" aria-label="Close"><X size={14} strokeWidth={3} /></button></div>
        <div className="evs evs-panel" style={{ margin: 0, minHeight: 0, padding: '12px 16px 16px', border: 0 }} data-testid="myipd-oticu-dialog">
          <p className="evs-note" style={{ margin: '0 0 12px' }}>
            <b>{fullName(p)}</b> · {p?.uhid} · <b>{admissionNoOf(a)}</b> · {a.wardName || '-'} / Bed <b>{a.bedNumber || '-'}</b>
            {icuNow && <> · <b style={{ color: '#b3261e' }}>In {icuTypeOf(db, a)} now</b></>}
            {a.admissionType === 'Emergency' && <span style={{ marginLeft: 6, background: '#d32f2f', color: '#fff', fontSize: 10, fontWeight: 800, padding: '1px 6px' }}>EMERGENCY</span>}
          </p>
          {!allowed && <p className="evs-note bad" style={{ margin: '0 0 10px' }}>OT requests and ICU transfers are raised by the doctor. Your login cannot send them.</p>}
          {allowed && <>
            {opt('ot', '#3a46b5', 'Request OT (surgery)', 'Procedure, reason, priority and planned date. Reception schedules the OT room and team.')}
            {!icuNow && !pendingIcu && opt('toIcu', '#b3261e', 'Request ICU Transfer', 'ICU type and reason. Reception allocates a free ICU bed.')}
            {icuNow && !pendingIcu && opt('toWard', '#d98a3a', 'Request Ward Transfer (out of ICU)', 'Patient is stable. Reception moves the patient back to a ward bed.')}
          </>}
          {pendingIcu && <p className="evs-note" style={{ margin: '0 0 8px' }}><b>{pendingIcu.reqNo}</b>: {pendingIcu.direction === 'To ICU' ? `transfer to ${pendingIcu.icuType}` : 'transfer to ward'} already sent, waiting for Reception.</p>}
          {openOt.length > 0 && <p className="evs-note" style={{ margin: '0 0 8px' }}>Open OT: {openOt.map((r: Row) => `${r.otNo} ${r.procedure} (${r.status})`).join(', ')}</p>}
          <div className="flex justify-between items-center" style={{ marginTop: 6, borderTop: '1px solid #e3e9f0', paddingTop: 10 }}>
            <Link href={`/front-office/profile/${a.patientId}?tab=otIcu&from=${encodeURIComponent('/doctor/ipd-patients')}`} className="evs-link" style={{ fontSize: 12 }}>Full OT / ICU history</Link>
            <button type="button" className="ecl-ibtn" onClick={onClose}><span>Close</span></button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function MyIpdPatientsPage() {
  const db = useDb(); const mounted = useMounted();
  const user = useAuthStore((s) => s.user);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<{ kind: 'round' | 'rx'; a: Row } | null>(null);
  const [ok, setOk] = useState('');
  const [diag, setDiag] = useState<Row | null>(null); // admission whose Lab / Radiology order dialog is open
  const [otIcu, setOtIcu] = useState<Row | null>(null); // admission whose OT / ICU request dialog is open
  if (!mounted) return <div className="evs"><p className="evs-hint">Loading...</p></div>;
  const me = myDoctorId(db, user);
  const all = !me; // common login: every doctor's admitted patients
  const nurse = isNurseUser(user); // rounds and OT / ICU requests are the doctor's; a prescription is saved under the chosen doctor with the nurse in enteredBy
  const enteredBy = String(user?.name || '');
  const needle = q.trim().toLowerCase();
  const admitted = myIpdAdmissions(db, me);
  const list = admitted
    .filter((a) => { const p = patientOf(db, a.patientId); return !needle || `${fullName(p)} ${admissionNoOf(a)} ${p?.uhid || ''} ${a.wardName || ''} ${a.bedNumber || ''} ${staffName(db, a.doctorId)}`.toLowerCase().includes(needle); })
    // Emergency admissions first, then newest first
    .sort((a, b) => Number(b.admissionType === 'Emergency') - Number(a.admissionType === 'Emergency') || String(b.admittedAt).localeCompare(String(a.admittedAt)));
  const heads = ['SN', 'Patient Name', 'IPD Number', ...(all ? ['Doctor'] : []), 'Ward', 'Bed', 'Admission Date', 'Latest Condition', 'Last Prescription', 'Action'];
  const done = (m: string) => { setOk(m); setTimeout(() => setOk(''), 6000); };
  return (
    <div className="evs" data-testid="my-ipd-patients">
      <h1 className="evs-h1">{all ? 'IPD Patients' : 'My IPD Patients'}</h1>
      <div className="evs-info"><span style={{ marginRight: 'auto', fontWeight: 700, fontSize: 13 }}>{nurse ? 'Nurse · Admitted patients of all doctors' : all ? 'Doctor · Admitted patients of all doctors' : 'Doctor · Admitted patients under my care'}</span><span style={{ borderLeft: '4px solid #d98a3a', paddingLeft: 8 }}>Admitted: <b>{admitted.length}</b></span></div>
      <div className="evs-bar">
        <span className="relative"><Search size={13} style={{ position: 'absolute', left: 7, top: 8, color: '#7a8592' }} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder={all ? 'Patient, IPD no., doctor, ward, bed' : 'Patient, IPD no., ward, bed'} style={{ paddingLeft: 24, width: 260 }} data-testid="myipd-q" /></span>
      </div>
      {ok && <p className="evs-note ok" role="status" style={{ margin: '8px 10px' }} data-testid="myipd-ok">✓ {ok}</p>}
      <div style={{ overflowX: 'auto', padding: '8px 10px 12px' }}>
        <table className="evs-table" data-testid="myipd-table">
          <thead><tr>{heads.map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>
            {list.map((a, i) => {
              const p = patientOf(db, a.patientId); const r = latestRound(db, a.id);
              const rx = ipdPrescriptionsOf(db, a.id)[0]; const o = rx && db.pharmacyOrders.find((x) => x.prescriptionId === rx.id);
              const no = admissionNoOf(a);
              return (
                <tr key={a.id} style={a.admissionType === 'Emergency' ? { background: '#fff5f5', boxShadow: 'inset 4px 0 0 #d32f2f' } : undefined}>
                  <td>{i + 1}</td>
                  <td><b>{fullName(p) || '-'}</b><div className="evs-sub">{p?.uhid} · {p?.gender}</div>{a.admissionType === 'Emergency' && <span style={{ display: 'inline-block', marginTop: 3, background: '#d32f2f', color: '#fff', fontSize: 10, fontWeight: 800, padding: '1px 6px' }}>EMERGENCY</span>}</td>
                  <td><b>{no}</b></td>
                  {all && <td>{staffName(db, a.doctorId) || '-'}</td>}
                  <td>{a.wardName || '-'}</td><td><b>{a.bedNumber}</b></td>
                  <td style={{ whiteSpace: 'nowrap' }}>{dateTimeOf(a.admittedAt)}</td>
                  <td>{r ? <><b style={{ color: TONE[String(r.condition)] }}>{r.condition}</b><div className="evs-sub">{dateTimeOf(r.at)}</div></> : <span className="evs-sub">Not visited yet</span>}</td>
                  <td>{rx ? <><b>{rx.rxNo}</b><div className="evs-sub">Pharmacy: {o?.status || '-'}</div></> : <span className="evs-sub">None</span>}</td>
                  <td>
                    <div className="flex gap-1" style={{ flexWrap: 'nowrap' }}>
                      {!nurse && <button type="button" className="ecl-ibtn evs-save" style={btn} onClick={() => setOpen({ kind: 'round', a })} data-testid={`myipd-round-${no}`}><Stethoscope size={13} /><span>Round</span></button>}
                      <button type="button" className="ecl-ibtn evs-save" style={{ ...btn, background: '#2e9d57', borderColor: '#2e9d57' }} onClick={() => setOpen({ kind: 'rx', a })} data-testid={`myipd-rx-${no}`}><Pill size={13} /><span>Prescription</span></button>
                      <Link href={`/front-office/profile/${a.patientId}?tab=rounds&from=${encodeURIComponent('/doctor/ipd-patients')}`} className="ecl-ibtn" style={btn} title="View patient" data-testid={`myipd-view-${no}`}><Eye size={13} /><span>View</span></Link>
                      {!nurse && <button type="button" className="ecl-ibtn" style={{ ...btn, background: '#7c3aed', borderColor: '#7c3aed', color: '#fff' }} onClick={() => setOtIcu(a)} title="Send OT / ICU request to Reception" data-testid={`myipd-oticu-${no}`}><span>OT / ICU</span></button>}
                      <button type="button" className="ecl-ibtn" style={{ ...btn, background: '#0e8a8a', borderColor: '#0e8a8a', color: '#fff', whiteSpace: 'nowrap' }} onClick={() => setDiag(a)} title="Order lab or radiology test" data-testid={`myipd-diag-${no}`}><FlaskConical size={13} /><span>Lab / Radiology</span></button>
                    </div>
                  </td>
                </tr>); })}
            {!list.length && <tr><td colSpan={heads.length} className="evs-none">{all ? 'No patient is admitted right now.' : 'No admitted patient is assigned to you right now.'}</td></tr>}
          </tbody>
        </table>
      </div>
      {open && (() => {
        const doc = actingDoctorFor(db, open.a, me);
        const P = { db, admission: open.a, doc, enteredBy, onClose: () => setOpen(null), onDone: done };
        return open.kind === 'round' ? <RoundModal key={`r${open.a.id}`} {...P} /> : <IpdRxModal key={`x${open.a.id}`} {...P} />;
      })()}
      {otIcu && <IpdOtIcuDialog key={otIcu.id} db={db} a={db.admissions.find((x) => x.id === otIcu.id) || otIcu} onClose={() => setOtIcu(null)} onDone={done} />}
      {diag && <IpdOrderTestDialog key={diag.id} db={db} a={diag} doctorId={me || diag.doctorId || ''} onClose={() => setDiag(null)} onDone={done} />}
    </div>
  );
}
