"use client";

import React, { useState } from 'react';
import { Save, X } from 'lucide-react';
import { useDb, remove, DbError } from '@/data/db';
import { addSignerStaff } from '@/data/resultMgmt';
import { ageOf, doctorsOf, fullName } from '@/data/receptionActions';
import { LATERALITY, PREGNANCY, PRIORITIES, SPECIMEN } from '@/data/diagnostics';
import { LAB_TESTS, RADIOLOGY_TESTS } from '@/data/clinical';
import { createManualRadiologyOrder, createManualLabOrder, LAB_PANELS } from '@/data/labFlow';

const msg = (e: unknown) => (e instanceof DbError ? e.message : e instanceof Error ? e.message : 'Something went wrong. Please try again.');



/** "+ New Lab Order": the lab desk books tests without a doctor's request (walk-in, outside prescription, health check-up).
 *  Patient by UHID, tests or panels, specimen (shown from the test), priority, fasting and clinical notes. It gets the next LAB number
 *  and appears under New Order, then follows the same workflow as a doctor's request. */
export function NewLabOrderDialog({ by, onClose, onDone }: { by: string; onClose: () => void; onDone: (requestNo: string) => void }) {
  const db = useDb(); const doctors = doctorsOf(db);
  const [pq, setPq] = useState(''); const [patientId, setPatientId] = useState(''); const [tests, setTests] = useState<string[]>([]);
  const [f, setF] = useState({ doctorId: '', externalReferrer: '', priority: 'Routine', requestedFor: '', fasting: false, collectionPoint: 'OPD lab', clinicalHistory: '', provisionalDiagnosis: '', notes: '' });
  const [err, setErr] = useState(''); const [newDoc, setNewDoc] = useState('');
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  const p = db.patients.find((x) => x.id === patientId);
  const needle = pq.trim().toLowerCase();
  const matches = needle.length < 2 ? [] : db.patients.filter((x) => x.status !== 'Inactive' && [fullName(x), x.uhid, x.phone, x.mobile].some((v) => String(v || '').toLowerCase().includes(needle))).slice(0, 8);
  const toggle = (t: string, on: boolean) => setTests((x) => (on ? (x.includes(t) ? x : [...x, t]) : x.filter((y) => y !== t)));
  const panelOn = (k: string) => LAB_PANELS[k].every((t) => tests.includes(t));
  const needsFasting = tests.some((t) => SPECIMEN[t]?.fasting);
  const busyTests = new Set(db.diagnosticOrders.filter((o) => o.patientId === patientId && ['Ordered', 'Sample collected', 'In process'].includes(o.status)).map((o) => String(o.testName)));
  const save = () => {
    setErr('');
    if (!patientId) return setErr('Search the patient by UHID and choose the patient');
    if (!tests.length) return setErr('Choose at least one test or panel');
    if (!f.doctorId) return setErr('Choose the referring doctor, or choose Add new doctor and type the name');
    let newId = '';
    try {
      let doctorId = f.doctorId;
      if (doctorId === '__new') { newId = addSignerStaff({ name: newDoc, designation: 'Consultant', phone: '', department: 'Laboratory' }, by).id; doctorId = newId; }
      const made = createManualLabOrder({ patientId, doctorId, externalReferrer: f.externalReferrer, priority: f.priority, requestedFor: f.requestedFor, tests, fasting: f.fasting || needsFasting, collectionPoint: f.collectionPoint, clinicalHistory: f.clinicalHistory, provisionalDiagnosis: f.provisionalDiagnosis, notes: f.notes }, by);
      onDone(String(made[0]?.requestNo || ''));
    } catch (e) { if (newId) remove('staff', newId); setErr(msg(e)); }
  };
  const row = (l: string, node: React.ReactNode) => <label className="evs-f"><span>{l}</span><div>{node}</div></label>;
  const cls = 'inv-in';
  return (
    <div className="fixed inset-0 z-[95] flex items-start justify-center bg-black/40 p-4 pt-10 overflow-auto" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-label="New Lab Order" className="ecl ecl-opv" style={{ width: 960 }} data-testid="lab-order-dialog">
        <div className="ecl-rps-head"><h2 style={{ fontSize: 14 }}>New Lab Order</h2><button type="button" onClick={onClose} className="ecl-rps-close" aria-label="Close" data-testid="lab-order-close"><X size={14} strokeWidth={3} /></button></div>
        <div style={{ padding: '10px 14px 16px', fontSize: 12.5 }}>
          <p className="evs-sub" style={{ marginBottom: 8 }}>A manual order made at the laboratory (walk-in, outside prescription, health check-up). It gets its own LAB number linked to the patient&apos;s UHID, appears under New Order and follows the same steps: acknowledge, sample collection, dispatch to lab, processing, result entry, verification, finalization and report dispatch. After dispatch the report appears in this patient&apos;s Test Results.</p>
          {err && <p role="alert" data-testid="lab-order-error" style={{ color: '#c62828', fontSize: 12, marginBottom: 6 }}>{err}</p>}
          <div style={{ marginBottom: 8 }}>
            {p ? <div className="flex flex-wrap items-center gap-x-5 gap-y-1" style={{ background: '#eef6fd', padding: '6px 10px', border: '1px solid #c9ddf1' }} data-testid="lab-order-patient">
                <b>{fullName(p)}</b><span>UHID: <b>{p.uhid}</b></span><span>{ageOf(p.dob)} / {String(p.gender || '')}</span>{p.phone || p.mobile ? <span>Phone: {p.phone || p.mobile}</span> : null}{p.bloodGroup ? <span>Blood group: {p.bloodGroup}</span> : null}<span>{p.payer || 'Cash'}</span>
                <button type="button" className="inv-act ml-auto" onClick={() => { setPatientId(''); setPq(''); setTests([]); }}>Change</button></div>
              : <div>{row('Patient UHID', <input className={cls} value={pq} onChange={(e) => setPq(e.target.value)} placeholder="Type UHID (e.g. UHID-000016), name or phone" data-testid="lab-order-pq" />)}
                {matches.length > 0 && <div style={{ border: '1px solid #b9c4d1', background: '#fff', maxHeight: 200, overflow: 'auto' }}>{matches.map((m) => <button key={m.id} type="button" className="block w-full text-left hover:bg-blue-50" style={{ padding: '5px 10px', borderBottom: '1px solid #eef1f4' }} onClick={() => setPatientId(m.id)} data-testid={`lab-order-pick-${m.id}`}><b>{m.uhid}</b> · {fullName(m)} · {ageOf(m.dob)} / {String(m.gender || '')}</button>)}</div>}
                {needle.length >= 2 && !matches.length && <p className="evs-sub">No registered patient found. Register the patient at the front office first.</p>}</div>}
          </div>
          <div style={{ marginBottom: 6 }}><b>Panels</b> <span className="evs-sub">(one tick adds all its tests)</span>
            <div className="flex flex-wrap gap-x-4 gap-y-1" style={{ marginTop: 3 }} data-testid="lab-order-panels">{Object.keys(LAB_PANELS).map((k) => <label key={k} className="flex items-center gap-1" title={LAB_PANELS[k].join(', ')}><input type="checkbox" checked={panelOn(k)} onChange={(e) => LAB_PANELS[k].forEach((t) => toggle(t, e.target.checked))} data-testid={`lab-panel-${k}`} /> {k}</label>)}</div></div>
          <div style={{ marginBottom: 8 }}><b>Tests</b> <span className="evs-sub">(specimen shown for each)</span>
            <div className="grid" style={{ gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gap: '2px 14px', marginTop: 3 }} data-testid="lab-order-tests">{LAB_TESTS.map((t) => <label key={t} className="flex items-center gap-1" style={busyTests.has(t) ? { color: '#9aa3ad' } : undefined} title={busyTests.has(t) ? 'Already ordered for this patient and not finished' : undefined}><input type="checkbox" checked={tests.includes(t)} onChange={(e) => toggle(t, e.target.checked)} data-testid={`lab-test-${t}`} /> {t} <span className="evs-sub">· {SPECIMEN[t]?.specimen || 'As per lab'}{SPECIMEN[t]?.fasting ? ' · fasting' : ''}{busyTests.has(t) ? ' · pending' : ''}</span></label>)}</div></div>
          {tests.length > 0 && <p className="evs-sub" style={{ marginBottom: 6 }} data-testid="lab-order-summary">Selected {tests.length} test{tests.length === 1 ? '' : 's'}. Specimens: {[...new Set(tests.map((t) => SPECIMEN[t]?.specimen || 'As per lab'))].join(', ')}.{needsFasting ? ' Fasting is needed (8–12 hours).' : ''}</p>}
          <div className="evs-grid3" style={{ gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: '4px 18px' }}>
            {row('Referring doctor', <select className={cls} value={f.doctorId} onChange={set('doctorId')} data-testid="lab-order-doctor"><option value="">Select</option><option value="__new">+ Add new doctor (type name)</option>{doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>)}
            {f.doctorId === '__new' ? row('New doctor name', <input className={cls} value={newDoc} onChange={(e) => setNewDoc(e.target.value)} placeholder="e.g. Dr. Neha Bhosale" data-testid="lab-order-newdoc" />) : row('Outside referrer', <input className={cls} value={f.externalReferrer} onChange={set('externalReferrer')} placeholder="Optional: outside doctor or clinic" data-testid="lab-order-external" />)}
            {row('Priority', <select className={cls} value={f.priority} onChange={set('priority')} data-testid="lab-order-priority">{PRIORITIES.map((x) => <option key={x}>{x}</option>)}</select>)}
            {row('Collection date', <input className={cls} type="date" value={f.requestedFor} onChange={set('requestedFor')} data-testid="lab-order-date" />)}
            {row('Fasting', <label className="flex items-center gap-2"><input type="checkbox" checked={f.fasting || needsFasting} disabled={needsFasting} onChange={(e) => setF((x) => ({ ...x, fasting: e.target.checked }))} data-testid="lab-order-fasting" /> {needsFasting ? 'Required by the selected tests' : 'Patient should come fasting'}</label>)}
            {row('Collection point', <select className={cls} value={f.collectionPoint} onChange={set('collectionPoint')} data-testid="lab-order-point">{['OPD lab', 'Ward', 'Emergency', 'Home collection'].map((x) => <option key={x}>{x}</option>)}</select>)}
            {row('Clinical history', <textarea className={cls} rows={2} value={f.clinicalHistory} onChange={set('clinicalHistory')} style={{ width: '100%', border: '1px solid #b9c4d1', padding: '4px 8px' }} data-testid="lab-order-history" />)}
            {row('Provisional diagnosis', <textarea className={cls} rows={2} value={f.provisionalDiagnosis} onChange={set('provisionalDiagnosis')} style={{ width: '100%', border: '1px solid #b9c4d1', padding: '4px 8px' }} data-testid="lab-order-diagnosis" />)}
          </div>
          {row('Clinical notes', <input className={cls} value={f.notes} onChange={set('notes')} placeholder="e.g. on anticoagulants, sample after 2 pm" data-testid="lab-order-notes" />)}
          <div className="flex justify-end gap-2" style={{ marginTop: 10 }}><button type="button" className="inv-act" onClick={onClose}>Cancel</button><button type="button" className="inv-top" onClick={save} data-testid="lab-order-save"><Save size={13} style={{ display: 'inline', marginRight: 4 }} />Create Order</button></div>
        </div>
      </div>
    </div>
  );
}

/** "+ New Radiology Order": the radiology desk books a study without a doctor's request (walk-in or outside referral).
 *  The order gets the next RAD number and then follows the same workflow as a doctor's request. */
export function NewRadiologyOrderDialog({ by, onClose, onDone }: { by: string; onClose: () => void; onDone: (requestNo: string) => void }) {
  const db = useDb(); const doctors = doctorsOf(db);
  const [pq, setPq] = useState(''); const [patientId, setPatientId] = useState(''); const [tests, setTests] = useState<string[]>([]);
  const [f, setF] = useState({ doctorId: '', externalReferrer: '', priority: 'Routine', requestedFor: '', bodyPart: '', laterality: 'Not applicable', contrast: 'No', pregnant: '', allergy: '', implants: '', clinicalHistory: '', provisionalDiagnosis: '', notes: '' });
  const [err, setErr] = useState(''); const [newDoc, setNewDoc] = useState('');
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  const p = db.patients.find((x) => x.id === patientId);
  const needle = pq.trim().toLowerCase();
  const matches = needle.length < 2 ? [] : db.patients.filter((x) => x.status !== 'Inactive' && [fullName(x), x.uhid, x.phone, x.mobile].some((v) => String(v || '').toLowerCase().includes(needle))).slice(0, 8);
  const female = String(p?.gender || '').toLowerCase().startsWith('f');
  const save = () => {
    setErr('');
    if (!patientId) return setErr('Choose the patient');
    if (!f.doctorId) return setErr('Choose the referring doctor, or choose Add new doctor and type the name');
    let newId = '';
    try {
      let doctorId = f.doctorId;
      if (doctorId === '__new') { newId = addSignerStaff({ name: newDoc, designation: 'Consultant', phone: '', department: 'Radiology' }, by).id; doctorId = newId; }
      const made = createManualRadiologyOrder({ patientId, doctorId, externalReferrer: f.externalReferrer, priority: f.priority, requestedFor: f.requestedFor, tests, bodyPart: f.bodyPart, laterality: f.laterality, contrast: f.contrast, pregnant: female ? f.pregnant : 'Not applicable', allergy: f.allergy, implants: f.implants, clinicalHistory: f.clinicalHistory, provisionalDiagnosis: f.provisionalDiagnosis, notes: f.notes }, by);
      onDone(String(made[0]?.requestNo || ''));
    } catch (e) { if (newId) remove('staff', newId); setErr(msg(e)); }
  };
  const row = (l: string, node: React.ReactNode) => <label className="evs-f"><span>{l}</span><div>{node}</div></label>;
  const cls = 'inv-in';
  return (
    <div className="fixed inset-0 z-[95] flex items-start justify-center bg-black/40 p-4 pt-10 overflow-auto" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-label="New Radiology Order" className="ecl ecl-opv" style={{ width: 900 }} data-testid="rad-order-dialog">
        <div className="ecl-rps-head"><h2 style={{ fontSize: 14 }}>New Radiology Order</h2><button type="button" onClick={onClose} className="ecl-rps-close" aria-label="Close" data-testid="rad-order-close"><X size={14} strokeWidth={3} /></button></div>
        <div style={{ padding: '10px 14px 16px', fontSize: 12.5 }}>
          <p className="evs-sub" style={{ marginBottom: 8 }}>A manual order made at the radiology desk (walk-in or outside referral). It gets its own RAD number and follows the same steps: acknowledgement, scan, report entry, verification, finalization and dispatch. After dispatch the report appears in this patient&apos;s Test Results.</p>
          {err && <p role="alert" data-testid="rad-order-error" style={{ color: '#c62828', fontSize: 12, marginBottom: 6 }}>{err}</p>}
          <div style={{ marginBottom: 8 }}>
            {p ? <div className="flex items-center gap-3" style={{ background: '#eef6fd', padding: '6px 10px', border: '1px solid #c9ddf1' }} data-testid="rad-order-patient"><b>{fullName(p)}</b><span>{p.uhid}</span><span>{ageOf(p.dob)} / {String(p.gender || '')}</span><button type="button" className="inv-act ml-auto" onClick={() => { setPatientId(''); setPq(''); }}>Change</button></div>
              : <div style={{ position: 'relative' }}>{row('Patient', <input className={cls} value={pq} onChange={(e) => setPq(e.target.value)} placeholder="Type name, UHID or phone (at least 2 letters)" data-testid="rad-order-pq" />)}
                {matches.length > 0 && <div style={{ border: '1px solid #b9c4d1', background: '#fff', maxHeight: 200, overflow: 'auto' }}>{matches.map((m) => <button key={m.id} type="button" className="block w-full text-left hover:bg-blue-50" style={{ padding: '5px 10px', borderBottom: '1px solid #eef1f4' }} onClick={() => setPatientId(m.id)} data-testid={`rad-order-pick-${m.id}`}><b>{fullName(m)}</b> · {m.uhid} · {ageOf(m.dob)} / {String(m.gender || '')}</button>)}</div>}
                {needle.length >= 2 && !matches.length && <p className="evs-sub">No registered patient found. Register the patient at the front office first.</p>}</div>}
          </div>
          <div style={{ marginBottom: 8 }}><b>Studies</b> <span className="evs-sub">(tick one or more)</span>
            <div className="flex flex-wrap gap-x-4 gap-y-1" style={{ marginTop: 4 }} data-testid="rad-order-tests">{RADIOLOGY_TESTS.map((t) => <label key={t} className="flex items-center gap-1"><input type="checkbox" checked={tests.includes(t)} onChange={(e) => setTests((x) => (e.target.checked ? [...x, t] : x.filter((y) => y !== t)))} /> {t}</label>)}</div></div>
          <div className="evs-grid3" style={{ gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: '4px 18px' }}>
            {row('Referring doctor', <select className={cls} value={f.doctorId} onChange={set('doctorId')} data-testid="rad-order-doctor"><option value="">Select</option><option value="__new">+ Add new doctor (type name)</option>{doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>)}
            {f.doctorId === '__new' ? row('New doctor name', <input className={cls} value={newDoc} onChange={(e) => setNewDoc(e.target.value)} placeholder="e.g. Dr. Neha Bhosale" data-testid="rad-order-newdoc" />) : row('Outside referrer', <input className={cls} value={f.externalReferrer} onChange={set('externalReferrer')} placeholder="Optional: outside doctor or clinic" data-testid="rad-order-external" />)}
            {row('Priority', <select className={cls} value={f.priority} onChange={set('priority')} data-testid="rad-order-priority">{PRIORITIES.map((x) => <option key={x}>{x}</option>)}</select>)}
            {row('Scan date', <input className={cls} type="date" value={f.requestedFor} onChange={set('requestedFor')} data-testid="rad-order-date" />)}
            {row('Body part / region', <input className={cls} value={f.bodyPart} onChange={set('bodyPart')} placeholder="e.g. Chest, Head, Left knee" data-testid="rad-order-bodypart" />)}
            {row('Side', <select className={cls} value={f.laterality} onChange={set('laterality')} data-testid="rad-order-side">{LATERALITY.map((x) => <option key={x}>{x}</option>)}</select>)}
            {row('Contrast needed', <select className={cls} value={f.contrast} onChange={set('contrast')} data-testid="rad-order-contrast"><option>No</option><option>Yes</option></select>)}
            {female ? row('Pregnancy', <select className={cls} value={f.pregnant} onChange={set('pregnant')} data-testid="rad-order-pregnant"><option value="">Select</option>{PREGNANCY.map((x) => <option key={x}>{x}</option>)}</select>) : <span />}
            {row('Allergy', <input className={cls} value={f.allergy} onChange={set('allergy')} placeholder="e.g. Contrast allergy, None" data-testid="rad-order-allergy" />)}
            {row('Implants / metal', <input className={cls} value={f.implants} onChange={set('implants')} placeholder="e.g. Pacemaker, None" data-testid="rad-order-implants" />)}
            {row('Clinical history', <textarea className={cls} rows={2} value={f.clinicalHistory} onChange={set('clinicalHistory')} style={{ width: '100%', border: '1px solid #b9c4d1', padding: '4px 8px' }} data-testid="rad-order-history" />)}
            {row('Provisional diagnosis', <textarea className={cls} rows={2} value={f.provisionalDiagnosis} onChange={set('provisionalDiagnosis')} style={{ width: '100%', border: '1px solid #b9c4d1', padding: '4px 8px' }} data-testid="rad-order-diagnosis" />)}
          </div>
          {row('Notes', <input className={cls} value={f.notes} onChange={set('notes')} data-testid="rad-order-notes" />)}
          <div className="flex justify-end gap-2" style={{ marginTop: 10 }}><button type="button" className="inv-act" onClick={onClose}>Cancel</button><button type="button" className="inv-top" onClick={save} data-testid="rad-order-save"><Save size={13} style={{ display: 'inline', marginRight: 4 }} />Create Order</button></div>
        </div>
      </div>
    </div>
  );
}


