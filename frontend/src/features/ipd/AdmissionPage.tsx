"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { BedDouble, Eraser, Save, UserPlus } from 'lucide-react';
import { useDb, type Row } from '@/data/db';
import { activeAdmission, doctorsOf, fullName, patientOf } from '@/data/receptionActions';
import { RELATIONS } from '@/data/lists';
import { ADMISSION_TYPES, PAYER_CATEGORIES, admissionNoOf, admitIpd, bedInfo, billingCategories, nextAdmissionNo, nowParts, type AdmitInput } from '@/data/ipd';
import { useMounted } from '@/features/admin/ui';
import { PatientSearchBox } from '@/features/reception/parts';
import BedStatusPage from './BedStatusPage';
import { BedPicker, Btn, Dialog, F, IpdPage, Note, Section, Stat, ageOf, errText, useIpdUser } from './parts';

const blank = (): Omit<AdmitInput, 'patientId'> => ({ ...(() => { const n = nowParts(); return { admissionDate: n.date, admissionTime: n.time }; })(), admissionType: 'Planned', bedId: '', departmentId: '', doctorId: '', billingCategory: '', payer: 'Private Cash', diagnosis: '', kinName: '', kinRelation: '', kinMobile: '', kinAddress: '', kinSuburb: '', kinPostalCode: '', kinCity: '', notes: '' });

/** Kin and payer come from the registration record, so the desk only checks them. */
const fromPatient = (p: Row) => ({ kinName: String(p.emergencyName || ''), kinRelation: String(p.emergencyRelation || ''), kinMobile: String(p.emergencyPhone || ''), kinAddress: String(p.kinAddress || (p.kinSame === 'Yes' ? p.address : '') || ''), kinSuburb: String(p.kinSuburb || (p.kinSame === 'Yes' ? p.suburb : '') || ''), kinPostalCode: String(p.kinCode || (p.kinSame === 'Yes' ? p.pincode : '') || ''), kinCity: String(p.kinCity || (p.kinSame === 'Yes' ? p.city : '') || ''), payer: PAYER_CATEGORIES.includes(String(p.payer)) ? String(p.payer) : 'Private Cash' });

/** True when the doctor's open Emergency request asks for an ICU bed: the bed picker then opens on the ICU ward. */
function icuNeeded(db: any, patientId?: string): boolean {
  if (!patientId) return false;
  return (db.ipdAdmissionRequests || []).some((x: Row) => x.patientId === patientId && (x.status === 'Pending' || x.status === 'Accepted') && /bed needed/.test(String(x.notes || ''))
    && !db.admissions.some((a: Row) => a.patientId === patientId && String(a.admittedAt || '') > String(x.requestedAt || '')));
}

/** The doctor's open admission request (Pending, or Accepted and not yet admitted) fills diagnosis, type, department and doctor. */
function fromRequest(db: any, patientId: string): Record<string, string> {
  const r = (db.ipdAdmissionRequests || [])
    .filter((x: Row) => x.patientId === patientId && (x.status === 'Pending' || x.status === 'Accepted')
      && !db.admissions.some((a: Row) => a.patientId === patientId && String(a.admittedAt || '') > String(x.requestedAt || '')))
    .sort((a: Row, b: Row) => String(b.requestedAt).localeCompare(String(a.requestedAt)))[0];
  if (!r) return {};
  const out: Record<string, string> = {};
  if (r.provisionalDiagnosis) out.diagnosis = String(r.provisionalDiagnosis);
  if (r.admissionType) out.admissionType = String(r.admissionType);
  if (r.departmentId) out.departmentId = String(r.departmentId);
  if (r.doctorId) out.doctorId = String(r.doctorId);
  return out;
}

export default function AdmissionPage({ patientId, onDone }: { patientId?: string; onDone?: (message: string) => void } = {}) {
  const db = useDb(); const mounted = useMounted(); const user = useIpdUser(); const sp = useSearchParams();
  const [patient, setPatient] = useState<Row | null>(null);
  const [f, setF] = useState(blank);
  const [msg, setMsg] = useState<{ t: string; bad?: boolean } | null>(null);
  const [done, setDone] = useState<Row | null>(null);
  const [toast, setToast] = useState('');
  const [mapOpen, setMapOpen] = useState(false);
  const pid = patientId || sp.get('patient') || ''; const pbed = sp.get('bed') || '';
  React.useEffect(() => { // ?patient= from registration / profile, ?bed= from the bed map
    if (!mounted) return;
    const p = patientOf(db, pid); if (p) { setPatient(p); setF((x) => ({ ...x, ...fromPatient(p), ...fromRequest(db, p.id) })); }
    if (pbed) setF((x) => ({ ...x, bedId: pbed }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted, pid, pbed]);
  if (!mounted) return <div className="evs"><p className="evs-hint">Loading...</p></div>;
  const set = (k: keyof ReturnType<typeof blank>) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  const pick = (p: Row | null) => { setPatient(p); setMsg(null); setF((x) => ({ ...x, ...(p ? { ...fromPatient(p), ...fromRequest(db, p.id) } : {}) })); };
  const bi = bedInfo(db, f.bedId);
  const docs = doctorsOf(db).filter((d) => !f.departmentId || d.departmentId === f.departmentId);
  const cats = billingCategories(db);
  const already = patient ? activeAdmission(db, patient.id) : undefined;
  const free = db.beds.filter((b) => b.status === 'Available').length;
  const save = () => {
    setMsg(null);
    try {
      const r = admitIpd({ ...f, patientId: patient?.id || '', departmentId: f.departmentId || bi?.ward?.departmentId || '', billingCategory: f.billingCategory || cats[0] }, user);
      setDone(r); setMsg(null);
      const okText = `${admissionNoOf(r)}: ${fullName(patient!)} admitted to bed ${r.bedNumber} (${r.wardName}). The bed is now Occupied.`;
      if (onDone) onDone(okText); // opened as a module: the parent closes it and shows the success toast
      else { setToast(okText); setTimeout(() => setToast(''), 6000); }
      setPatient(null); setF(blank());
    } catch (e) { setMsg({ t: errText(e), bad: true }); }
  };

  return (
    <IpdPage title="Patient Admission" testid="ipd-admission" info={<><Stat label="Free beds" value={free} color="#1d7a43" /><Stat label="Admitted now" value={db.admissions.filter((a) => a.status === 'Admitted').length} color="#d98a3a" /><Stat label="Next admission no." value={nextAdmissionNo(db)} color="#1e9bea" /></>}>
      <div className="evs-bar" style={{ flexWrap: 'wrap', gap: 8 }}>
        <span className="flex items-center gap-2" style={{ minWidth: 520 }}><b style={{ whiteSpace: 'nowrap' }}>Patient Reg. No. <span style={{ color: '#c62828' }}>*</span></b><div style={{ flex: 1 }} data-testid="adm-patient"><PatientSearchBox value={patient} onChange={pick} placeholder="Search registered patient: name, UHID, MRN or mobile" /></div></span>
        <span className="flex gap-2"><Link href="/front-office/registration" className="ecl-ibtn evs-save" style={{ background: '#2e7d32' }} data-testid="adm-register-new"><UserPlus size={14} /><span>Register new patient</span></Link><Link href="/ipd/patients" className="ecl-ibtn evs-save" style={{ background: '#6b7480' }}><span>Admitted list</span></Link></span>
      </div>
      {toast && <div className="fixed top-20 right-6 z-[1000] max-w-md px-4 py-3 rounded-lg text-sm border shadow-xl bg-emerald-50 border-emerald-300 text-emerald-800" role="status" data-testid="adm-toast">✓ {toast} <button onClick={() => setToast('')} className="ml-2 underline text-xs">Dismiss</button></div>}
      <Note msg={msg} testid="adm" />
      {done && <p className="evs-note ok flex gap-4"><Link className="evs-link" href={`/ipd/patients?open=${done.id}`} data-testid="adm-done-view">View admission {admissionNoOf(done)}</Link><Link className="evs-link" href="/ipd/bed-status">Bed status</Link></p>}
      {already && <p className="evs-note bad" data-testid="adm-already">{fullName(patient!)} is already admitted ({admissionNoOf(already)}, bed {already.bedNumber}). Use <Link href={`/ipd/bed-transfer?adm=${already.id}`} className="evs-link">Bed Transfer</Link> to move the patient.</p>}

      <div className="evs-panel" style={{ paddingTop: 8 }}>
        {patient && <div className="evs-note" style={{ margin: '0 0 10px' }} data-testid="adm-patient-card"><b>{fullName(patient)}</b> · {patient.uhid}{patient.mrn ? ` · MRN ${patient.mrn}` : ''} · {ageOf(patient.dob)} / {patient.gender} · {patient.phone} · {[patient.address, patient.city].filter(Boolean).join(', ')}</div>}
        <Section title="Admission Details">
          <div className="evs-grid3">
            <F label="Admission No."><input readOnly className="evs-ro" value={nextAdmissionNo(db, Number(f.admissionDate.slice(0, 4)) || undefined)} data-testid="adm-no" /></F>
            <F label="Admission Date" req><input type="date" value={f.admissionDate} max={nowParts().date} onChange={set('admissionDate')} data-testid="adm-date" /></F>
            <F label="Time" req><input type="time" value={f.admissionTime} onChange={set('admissionTime')} data-testid="adm-time" /></F>
            <F label="Admission Type" req><select value={f.admissionType} onChange={set('admissionType')} data-testid="adm-type">{ADMISSION_TYPES.map((t) => <option key={t}>{t}</option>)}</select></F>
            <F label="Clinic / Department" req><select value={f.departmentId || bi?.ward?.departmentId || ''} onChange={(e) => setF((x) => ({ ...x, departmentId: e.target.value, doctorId: '' }))} data-testid="adm-dept"><option value="">Select</option>{db.departments.filter((d) => String(d.status || 'Active') === 'Active').map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></F>
            <F label="Admitting Doctor" req><select value={f.doctorId} onChange={set('doctorId')} data-testid="adm-doctor"><option value="">Select</option>{docs.map((d) => <option key={d.id} value={d.id}>{d.name}{d.specialization ? ` (${d.specialization})` : ''}</option>)}</select></F>
            <F label="Billing Category" req><select value={f.billingCategory || cats[0]} onChange={set('billingCategory')} data-testid="adm-billing">{cats.map((c) => <option key={c}>{c}</option>)}</select></F>
            <F label="Status"><input readOnly className="evs-ro" value="Active (on admission)" /></F>
          </div>
          <F label="Reason / provisional diagnosis" req wide><input value={f.diagnosis} onChange={set('diagnosis')} placeholder="e.g. Acute gastroenteritis with dehydration" data-testid="adm-diagnosis" /></F>
        </Section>
        <Section title="Bed Allocation" right={<button type="button" className="evs-link" onClick={() => setMapOpen(true)} data-testid="adm-open-map">open bed map</button>}>
          <BedPicker key={`${patient?.id || ''}-${icuNeeded(db, patient?.id)}`} db={db} value={f.bedId} onChange={(id) => setF((x) => ({ ...x, bedId: id }))} testid="adm-bed" preferWardType={icuNeeded(db, patient?.id) ? 'ICU' : undefined} />
        </Section>
        <div className="flex justify-end gap-2">
          <Btn color="#6b7480" onClick={() => { setPatient(null); setF(blank()); setMsg(null); }}><Eraser size={14} /><span>Clear</span></Btn>
          <Btn onClick={save} testid="adm-save" disabled={!!already}><Save size={14} /><span>Admit patient</span></Btn>
        </div>
        {bi && <p className="evs-sub" style={{ textAlign: 'right', marginTop: 4 }}><BedDouble size={12} style={{ display: 'inline' }} /> Bed {bi.bed.bedNumber} will be marked Occupied on save.</p>}
      </div>
      {mapOpen && <Dialog title="Bed Map" onClose={() => setMapOpen(false)} testid="adm-bed-map" width={1100}><BedStatusPage onAdmitHere={(id) => { setF((x) => ({ ...x, bedId: id })); setMapOpen(false); }} /></Dialog>}
    </IpdPage>
  );
}
