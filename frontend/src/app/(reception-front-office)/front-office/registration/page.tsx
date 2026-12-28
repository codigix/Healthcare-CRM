"use client";

import React, { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { CheckCircle2, UserPlus } from 'lucide-react';
import { useAuthStore } from '@/lib/store';
import { create, getDb, useDb, update, DbError, type Row } from '@/data/db';
import { toast } from '@/lib/toast';
import { todayStr } from '@/data/slots';
import { bookAppointment, convertEnquiry, findDuplicates, fullName, previewMrn, previewUhid, registerPatient, tokenLabel, type NewDoc } from '@/data/receptionActions';
import { PageHeader, Panel, useMounted } from '@/features/admin/ui';
import PatientForm, { emptyPatient } from '@/features/reception/PatientForm';
import { Alert, PatientSearchBox, btnGhost, btnPrimary } from '@/features/reception/parts';
import RegisteredPatientSearch from '@/features/reception/RegisteredPatientSearch';
import OutPatientVisitDialog from '@/features/reception/OutPatientVisitDialog';

/** A patient who is already registered: saves only the details that were changed on the form. */
function saveKnown(id: string, v: Record<string, any>, docs: NewDoc[]): Row {
  const p = getDb().patients.find((x) => x.id === id); if (!p) throw new DbError('This patient no longer exists');
  const changed = Object.fromEntries(Object.entries(v).filter(([k, x]) => !['id', 'uhid', 'mrn', 'patientType', 'createdAt', 'updatedAt', 'registeredAt'].includes(k) && String(x ?? '') !== String(p[k] ?? '') && !(k === 'hasInsurance' && x === 'No' && !p[k])));
  docs.forEach((d) => create('patientDocuments', { patientId: id, ...d, verified: 'No', notes: '' }));
  return Object.keys(changed).length ? update('patients', id, changed) : p;
}

function RegistrationInner() {
  const db = useDb();
  const router = useRouter();
  const userName = useAuthStore((s) => s.user?.name) || '';
  const [saved, setSaved] = useState('');
  const [found, setFound] = useState<Row | null>(null);
  const [searching, setSearching] = useState(false);
  const mounted = useMounted();
  const enquiryId = useSearchParams().get('enquiry') || '';
  const enquiry = db.enquiries.find((e) => e.id === enquiryId);
  const [values, setValues] = useState<Record<string, any>>({});
  const [confirmDifferent, setConfirmDifferent] = useState(false);
  const [old, setOld] = useState(false); // the saved patient was already registered
  const [done, setDone] = useState<Row | null>(null); const [visitFor, setVisitFor] = useState<Row | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [visitInfo, setVisitInfo] = useState<null | { no: number; token: string; doctor: string; date: string; time: string }>(null);

  const dups = useMemo(() => findDuplicates(db, values), [db, values]);
  const initial = useMemo(() => {
    const base: Record<string, any> = { ...emptyPatient() };
    if (enquiry) { const parts = String(enquiry.name).trim().split(/\s+/); base.firstName = parts[0] || ''; base.lastName = parts.slice(1).join(' '); base.phone = enquiry.phone; base.registrationType = 'Walk-in'; }
    return base;
  }, [enquiry?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!mounted) return <div className="py-16 text-center text-sm text-gray-400">Loading...</div>;

  if (done) {
    const tile = (label: string, value: React.ReactNode, big = false, testid?: string) => (
      <div style={{ flex: '1 1 150px', background: '#fff', border: '1px solid #cfd8e3', borderLeft: '3px solid #1e9bea', padding: '10px 14px', minWidth: 140 }}>
        <div style={{ fontSize: 11, color: '#6b7480', textTransform: 'uppercase', letterSpacing: '.04em' }}>{label}</div>
        <div style={{ fontSize: big ? 20 : 14, fontWeight: 700, color: '#0d3b6e', marginTop: 2 }} data-testid={testid}>{value || '-'}</div>
      </div>
    );
    return (
      <div className="evs" data-testid="registration-done-page">
        {visitFor && <OutPatientVisitDialog patient={visitFor} onClose={() => setVisitFor(null)} />}
        <h1 className="evs-h1">{old ? 'Patient saved' : 'Patient registered'}</h1>
        <div className="evs-info"><span style={{ marginRight: 'auto', fontWeight: 700, fontSize: 13 }}>Patient Registration · completed</span></div>
        <div className="evs-panel" style={{ padding: '22px 24px 26px' }} data-testid="registration-done">
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, background: '#eaf7ee', border: '1px solid #b7dfc3', padding: '14px 18px', marginBottom: 18 }}>
            <CheckCircle2 size={34} color="#1d7a43" />
            <div>
              <div style={{ fontSize: 16, fontWeight: 700, color: '#1d7a43' }}>{old ? 'Saved on the existing patient' : 'Patient registered successfully'}</div>
              <div style={{ fontSize: 13, color: '#33445a', marginTop: 2 }}>{fullName(done)} {old ? 'was already registered. No new UHID was made.' : 'now has a unique UHID and a patient profile.'}</div>
            </div>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginBottom: 14 }}>
            {tile('UHID', done.uhid, true, 'new-uhid')}
            {tile('MRN', done.mrn, true)}
            {tile('Gender', done.gender)}
            {tile('Mobile', done.phone)}
          </div>
          {visitInfo && (
            <div style={{ background: '#eef5fc', border: '1px solid #bad7f2', padding: '12px 16px', marginBottom: 14 }} data-testid="registration-visit">
              <div style={{ fontSize: 13, fontWeight: 700, color: '#0d3b6e', marginBottom: 6 }}>Patient visit saved</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 28px', fontSize: 13, color: '#33445a' }}>
                <span>Visit No.: <b>{visitInfo.no}</b></span><span>Token: <b>{visitInfo.token}</b></span><span>Doctor: <b>{visitInfo.doctor}</b></span><span>Date: <b>{visitInfo.date}</b></span><span>Time: <b>{visitInfo.time}</b></span>
              </div>
            </div>
          )}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'flex-end', paddingTop: 6, borderTop: '1px solid #e1e8f0', marginTop: 4 }}>
            <button type="button" className="ecl-ibtn evs-save" style={{ marginTop: 12 }} onClick={() => { setDone(null); setSaved(''); setValues({}); setConfirmDifferent(false); setVisitInfo(null); setFormKey((k) => k + 1); }}><span>Register another</span></button>
            {!visitInfo && <Link href={`/front-office/appointments?patient=${done.id}`} className="ecl-ibtn evs-save" style={{ marginTop: 12 }}><span>Book appointment</span></Link>}
            <Link href={`/front-office/profile/${done.id}`} className="ecl-ibtn evs-save" style={{ marginTop: 12, background: '#fff', color: '#0d59a0', border: '1px solid #0d59a0' }}><span style={{ color: '#0d59a0' }}>Open profile</span></Link>
            <Link href={`/front-office/documents?patient=${done.id}`} className="ecl-ibtn evs-save" style={{ marginTop: 12, background: '#fff', color: '#0d59a0', border: '1px solid #0d59a0' }}><span style={{ color: '#0d59a0' }}>Add documents</span></Link>
          </div>
        </div>
      </div>
    );
  }
  const onSubmit = (v: Record<string, any>, docs: NewDoc[], andNew: boolean | 'visit') => {
    try {
      const { __visit: visitDraft, __patientId: patientId, ...patientValues } = v as Record<string, any>;
      setVisitInfo(null);
      if (patientId && visitDraft && getDb().appointments.some((a) => a.patientId === patientId && a.doctorId === visitDraft.doctor && a.date === visitDraft.date && !['Completed', 'Cancelled', 'No-show'].includes(a.status))) return 'This patient already has an open visit with this doctor on this date. Choose another doctor or date, or untick Add Patient Visit.';
      const p = patientId ? saveKnown(patientId, patientValues, docs) : registerPatient(patientValues, docs);
      setOld(!!patientId); const word = patientId ? 'Patient saved' : 'Patient registered';
      if (visitDraft && visitDraft.doctor) {
        try {
          const later = visitDraft.date > todayStr();
          const a = bookAppointment({ patientId: p.id, doctorId: visitDraft.doctor, date: visitDraft.date, time: later ? visitDraft.time : undefined, visitType: visitDraft.type, source: later || visitDraft.type === 'New' ? 'Counter' : 'Walk-in', reason: String(visitDraft.desc || '').trim() } as any);
          const no = Math.max(0, ...db.appointments.map((x) => Number(x.visitNo) || 0)) + 1;
          update('appointments', a.id, { visitNo: no, time: visitDraft.time || a.time });
          setVisitInfo({ no, token: tokenLabel(a.tokenNo), doctor: db.staff.find((x) => x.id === visitDraft.doctor)?.name || '', date: String(visitDraft.date).split('-').reverse().join('/'), time: visitDraft.time || String(a.time || '') });
          toast.success(`${word}, visit saved. Visit No. ${no} · Token ${tokenLabel(a.tokenNo)}`);
        } catch (ve) { toast.error(`${word}, but the visit could not be saved: ${ve instanceof DbError ? ve.message : 'try Out-Patient Visit again'}`); }
      }
      if (enquiry) convertEnquiry(enquiry.id, p.id);
      if (andNew === 'visit') { setVisitFor(p); setDone(p); return; }
      if (andNew) { setSaved(`${fullName(p)} ${patientId ? 'saved' : 'registered'} with UHID ${p.uhid}. The form is ready for the next patient.`); setValues({}); setConfirmDifferent(false); }
      else setDone(p);
    } catch (e) { return e instanceof DbError ? e.message : 'Could not register the patient'; }
  };

  return (
    <div className="space-y-6">
      {saved && <Alert kind="ok"><span data-testid="saved-msg">{saved}</span></Alert>}
      {enquiry && <Alert kind="ok">Registering from enquiry of <b>{enquiry.name}</b> ({enquiry.phone}). The enquiry will be marked Converted.</Alert>}
      {searching && <RegisteredPatientSearch onClose={() => setSearching(false)} onSelect={(p) => { setSearching(false); router.push(`/front-office/profile/${p.id}`); }} />}
      <PatientForm key={`${formKey}-${enquiry?.id || ''}`} initial={initial} submitLabel="Save and generate UHID" onSubmit={onSubmit} onValues={setValues} showDocuments showSaveNew userName={userName} onSearchExisting={() => setSearching(true)} onCancel={() => router.push('/front-office')} />
    </div>
  );
}

export default function PatientRegistrationPage() {
  return <Suspense fallback={<div className="py-16 text-center text-sm text-gray-400">Loading...</div>}><RegistrationInner /></Suspense>;
}
