"use client";

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, CheckCircle2, Circle, Contact, Download, Eye, FileStack, HeartPulse, Fingerprint, MapPin, Paperclip, ShieldCheck, ClipboardCheck, Trash2, UserRound } from 'lucide-react';
import { useDb } from '@/data/db';
import { ageOf, previewMrn, previewUhid, type NewDoc } from '@/data/receptionActions';
import { todayStr } from '@/data/slots';
import { BLOOD_GROUPS, COUNTRIES, DOC_TYPES, GENDERS, ID_PROOFS, INSURERS, LANGUAGES, MARITAL_STATUS, NATIONALITIES, REGISTRATION_TYPES, RELATIONS, STATES, TITLES } from '@/data/lists';
import { fmtDate } from '@/data/actions';
import { Alert, Field, Pill, btnGhost, btnPrimary, inputCls, openDataUrl } from './parts';


const META: Record<string, { icon: any; hint: string }> = {
  'Patient photo': { icon: Camera, hint: 'A clear face photo helps staff identify the patient at the desk.' },
  'A. Personal information': { icon: UserRound, hint: 'Name, gender and date of birth. The age is worked out for you.' },
  'B. Contact information': { icon: MapPin, hint: 'How to reach the patient and where they live.' },
  'C. Emergency contact': { icon: Contact, hint: 'Who to call in an emergency.' },
  'D. Identification and insurance': { icon: Fingerprint, hint: 'ID proof, insurer and TPA details.' },
  'E. Document uploads': { icon: FileStack, hint: 'ID, insurance card, old reports. Saved with the patient.' },
  'E. Registration information': { icon: ClipboardCheck, hint: 'Issued automatically when you save.' },
  'Registration information': { icon: ClipboardCheck, hint: 'Issued automatically when you save.' },
};
const anchor = (t: string) => `sec-${t.slice(0, 1).toLowerCase()}`;
/** A form section: round icon badge, title, one-line hint, soft divider. */
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const m = META[title] || { icon: HeartPulse, hint: '' }; const Icon = m.icon;
  return (
    <section id={anchor(title)} className="bg-dark-secondary border border-gray-800 rounded-2xl overflow-hidden scroll-mt-4">
      <div className="flex items-center gap-3 px-6 py-4 bg-gradient-to-r from-[#e9fbfa] to-transparent border-b border-gray-800">
        <span className="w-10 h-10 rounded-xl bg-[#a5f0ec] text-[#0e4f55] flex items-center justify-center shrink-0"><Icon size={20} /></span>
        <div><h2 className="text-base font-semibold text-white leading-tight">{title}</h2>{m.hint && <p className="text-xs text-gray-500 mt-0.5">{m.hint}</p>}</div>
      </div>
      <div className="p-6">{children}</div>
    </section>
  );
}
export const emptyPatient = () => ({
  title: 'Mr.', firstName: '', middleName: '', lastName: '', gender: '', dob: '', bloodGroup: '', maritalStatus: '', nationality: 'Indian', language: 'Marathi',
  phone: '', altPhone: '', email: '', address: '', address2: '', country: 'India', state: 'Maharashtra', city: '', pincode: '',
  emergencyName: '', emergencyRelation: '', emergencyPhone: '',
  idProofType: '', idProofNumber: '', insuranceProvider: '', policyNumber: '', tpaName: '',
  registrationType: 'Self', branchId: '', status: 'Active', photo: '',
  patientType: 'OPD', isVip: 'No', hasInsurance: 'No', referredBy: '', occupation: '', religion: '', policyValidTill: '', notes: '',
});

export const PHOTO_TYPES = ['image/jpeg', 'image/png'];
const PHOTO_MAX = 2 * 1024 * 1024;
const DOC_MAX = 1024 * 1024;
const DOC_ACCEPT = ['application/pdf', 'image/jpeg', 'image/png'];

const readAsDataUrl = (f: File) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(new Error('read')); r.readAsDataURL(f); });
/** Shrinks the photo to at most 400 px so it stays small in browser storage. */
const shrink = (dataUrl: string) => new Promise<string>((res) => {
  const img = new Image();
  img.onload = () => { const k = Math.min(1, 400 / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); const x = c.getContext('2d'); if (!x) return res(dataUrl); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', 0.85)); };
  img.onerror = () => res(dataUrl); img.src = dataUrl;
});
const kb = (n: number) => `${Math.max(1, Math.round(n / 1024))} KB`;

type Errs = Record<string, string>;
export function validatePatient(v: Record<string, any>): Errs {
  const e: Errs = {}; const s = (k: string) => String(v[k] ?? '').trim(); const dg = (k: string) => s(k).replace(/\D/g, '');
  if (!s('firstName')) e.firstName = 'First name is required'; else if (!/^[A-Za-z .'-]+$/.test(s('firstName'))) e.firstName = 'Use letters only';
  if (!s('lastName')) e.lastName = 'Last name is required'; else if (!/^[A-Za-z .'-]+$/.test(s('lastName'))) e.lastName = 'Use letters only';
  if (!s('gender')) e.gender = 'Gender is required';
  if (!s('dob')) e.dob = 'Date of birth is required'; else if (s('dob') > todayStr()) e.dob = 'Date of birth cannot be in the future'; else if (s('dob') < '1900-01-01') e.dob = 'Enter a valid date of birth';
  const mob = (k: string, req: boolean, label: string) => { if (!s(k)) { if (req) e[k] = `${label} is required`; } else if (!/^[6-9]\d{9}$/.test(dg(k)) || dg(k).length !== 10) e[k] = '10 digits, starting with 6, 7, 8 or 9'; };
  mob('phone', true, 'Mobile number'); mob('altPhone', false, ''); mob('emergencyPhone', false, '');
  if (s('email') && !/^\S+@\S+\.\S+$/.test(s('email'))) e.email = 'Enter a valid email address';
  if (s('pincode') && !/^\d{6}$/.test(s('pincode'))) e.pincode = 'PIN code must be 6 digits';
  if (s('idProofType') && !s('idProofNumber')) e.idProofNumber = 'Enter the identification number';
  if (s('idProofType') === 'Aadhaar Card' && s('idProofNumber') && dg('idProofNumber').length !== 12) e.idProofNumber = 'Aadhaar number must be 12 digits';
  if (s('idProofNumber') && !s('idProofType')) e.idProofType = 'Choose the identification type';
  if ((s('policyNumber') || s('tpaName')) && !s('insuranceProvider')) e.insuranceProvider = 'Choose the insurance provider';
  if (s('insuranceProvider') && !s('policyNumber')) e.policyNumber = 'Enter the policy number';
  return e;
}

/** Patient registration / edit form. The page decides what happens on submit. Documents are collected here and handed to the page. */
export default function PatientForm({ initial, submitLabel, onSubmit, onValues, onCancel, showDocuments = false, showSaveNew = false, userName = '' }: {
  initial?: Record<string, any>; submitLabel: string; userName?: string; showDocuments?: boolean; showSaveNew?: boolean;
  onSubmit: (values: Record<string, any>, docs: NewDoc[], andNew: boolean) => string | void; onValues?: (v: Record<string, any>) => void; onCancel?: () => void;
}) {
  const db = useDb();
  const start = useMemo(() => { const m = { ...emptyPatient(), ...(initial || {}) }; if (!m.branchId) m.branchId = db.branches[0]?.id || ''; return m; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [v, setV] = useState<Record<string, any>>(start);
  const [errs, setErrs] = useState<Errs>({});
  const [error, setError] = useState('');
  const [photoErr, setPhotoErr] = useState('');
  const [docs, setDocs] = useState<(NewDoc & { addedOn: string })[]>([]);
  const [dCat, setDCat] = useState(DOC_TYPES[0]); const [dName, setDName] = useState(''); const [dFile, setDFile] = useState<File | null>(null); const [dErr, setDErr] = useState('');
  const fileRef = useRef<HTMLInputElement>(null); const photoRef = useRef<HTMLInputElement>(null);
  const isNew = !initial?.uhid;
  useEffect(() => { onValues?.(v); }, [v]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => { const val = e.target.value; setV((x) => ({ ...x, [k]: val })); if (errs[k]) setErrs((x) => { const n = { ...x }; delete n[k]; return n; }); };
  const sel = (k: string, list: string[], blankLabel = 'Select') => (
    <select value={v[k] ?? ''} onChange={set(k)} className={inputCls}><option value="">{blankLabel}</option>{list.map((o) => <option key={o} value={o}>{o}</option>)}</select>
  );
  const text = (k: string, type = 'text', placeholder = '', extraProps: Record<string, any> = {}) => <input type={type} value={v[k] ?? ''} onChange={set(k)} placeholder={placeholder} className={`${inputCls} ${errs[k] ? '!border-red-500' : ''}`} {...extraProps} />;

  const pickPhoto = async (f?: File) => {
    if (!f) return; setPhotoErr('');
    if (!PHOTO_TYPES.includes(f.type)) return setPhotoErr('Only JPG, JPEG or PNG photos are allowed');
    if (f.size > PHOTO_MAX) return setPhotoErr('The photo is larger than 2 MB. Choose a smaller one.');
    setV((x) => ({ ...x })); const url = await shrink(await readAsDataUrl(f)); setV((x) => ({ ...x, photo: url }));
  };
  const addDoc = async () => {
    setDErr('');
    if (!dFile) return setDErr('Choose a file to upload');
    if (!dName.trim()) return setDErr('Enter the document name');
    if (!DOC_ACCEPT.includes(dFile.type)) return setDErr('Only PDF, JPG or PNG files are allowed');
    if (dFile.size > DOC_MAX) return setDErr('The file is larger than 1 MB. Browser storage is limited, so choose a smaller file.');
    const data = await readAsDataUrl(dFile);
    setDocs((d) => [...d, { docType: dCat, title: dName.trim(), fileName: dFile.name, fileSize: dFile.size, fileData: data, addedOn: todayStr() }]);
    setDName(''); setDFile(null); if (fileRef.current) fileRef.current.value = '';
  };

  const run = (andNew: boolean) => {
    const e = validatePatient(v); setErrs(e);
    if (Object.keys(e).length) { setError('Please correct the highlighted fields.'); setTimeout(() => document.querySelector('[data-field-error]')?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 50); return; }
    const values: Record<string, any> = { ...v, hasInsurance: String(v.insuranceProvider || '').trim() ? 'Yes' : 'No' };
    if (isNew) values.registeredBy = userName;
    const msg = onSubmit(values, docs.map(({ addedOn, ...d }) => d), andNew);
    setError(msg || '');
    if (!msg && andNew) { setV({ ...emptyPatient(), branchId: db.branches[0]?.id || '', registrationType: start.registrationType }); setDocs([]); setErrs({}); window.scrollTo?.({ top: 0 }); document.querySelector('main')?.scrollTo?.({ top: 0 }); }
  };
  const reset = () => { setV(start); setDocs([]); setErrs({}); setError(''); setPhotoErr(''); setDErr(''); };

  const checklist: [string, boolean][] = [['First and last name', !!(String(v.firstName || '').trim() && String(v.lastName || '').trim())], ['Gender', !!v.gender], ['Date of birth', !!v.dob], ['Mobile number', /^[6-9]\d{9}$/.test(String(v.phone || '').replace(/\D/g, ''))], ['Emergency contact', !!String(v.emergencyName || '').trim()], ['Photo', !!v.photo]];
  const pct = Math.round((checklist.filter((x) => x[1]).length / checklist.length) * 100);

  return (
    <form onSubmit={(e) => { e.preventDefault(); run(false); }} noValidate data-testid="patient-form">
      <div className={showDocuments ? 'grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_300px] gap-6 items-start' : ''}>
      <div className="space-y-6 min-w-0">
      {showDocuments && (
        <nav className="flex flex-wrap gap-2" aria-label="Form sections">
          {['Patient photo', 'A. Personal information', 'B. Contact information', 'C. Emergency contact', 'D. Identification and insurance', 'E. Registration information'].map((t) => (
            <button key={t} type="button" onClick={() => document.getElementById(anchor(t))?.scrollIntoView({ behavior: 'smooth', block: 'start' })} className="px-3 py-1.5 rounded-full text-xs font-medium bg-dark-secondary border border-gray-800 text-gray-400 hover:bg-[#e9fbfa] hover:text-white">{t.replace(/^[A-F]\. /, '')}</button>
          ))}
        </nav>
      )}
      <Section title="Patient photo">
        <div className="flex flex-col sm:flex-row items-center gap-6">
          <div className="w-32 h-32 rounded-full overflow-hidden border-2 border-blue-500/40 bg-dark-tertiary flex items-center justify-center shrink-0" data-testid="photo-box">
            {v.photo ? <img src={v.photo} alt="Patient" className="w-full h-full object-cover" data-testid="photo-preview" /> : <UserRound size={64} className="text-gray-500" data-testid="photo-default" />}
          </div>
          <div className="space-y-2 text-center sm:text-left">
            <p className="text-sm text-gray-300">Upload a clear face photo. JPG, JPEG or PNG, up to 2 MB.</p>
            <div className="flex flex-wrap gap-2 justify-center sm:justify-start">
              <button type="button" className={btnPrimary} onClick={() => photoRef.current?.click()} data-testid="photo-pick"><Camera size={16} /> {v.photo ? 'Change photo' : 'Upload photo'}</button>
              {v.photo && <button type="button" className={btnGhost} onClick={() => { setV((x) => ({ ...x, photo: '' })); if (photoRef.current) photoRef.current.value = ''; }} data-testid="photo-remove"><Trash2 size={16} /> Remove</button>}
            </div>
            <input ref={photoRef} type="file" accept=".jpg,.jpeg,.png,image/jpeg,image/png" className="hidden" data-testid="photo-input" onChange={(e) => { pickPhoto(e.target.files?.[0]); e.target.value = ''; }} />
            {photoErr && <p className="text-xs text-red-500" role="alert">{photoErr}</p>}
          </div>
        </div>
      </Section>

      <Section title="A. Personal information">
        <div className="grid grid-cols-2 gap-4">
          <Field label="Title">{sel('title', TITLES, 'None')}</Field>
          <Field label="First name" required error={errs.firstName}>{text('firstName')}</Field>
          <Field label="Middle name">{text('middleName')}</Field>
          <Field label="Last name" required error={errs.lastName}>{text('lastName')}</Field>
          <Field label="Gender" required error={errs.gender}>{sel('gender', GENDERS)}</Field>
          <Field label="Date of birth" required error={errs.dob}>{text('dob', 'date', '', { max: todayStr() })}</Field>
          <Field label="Age" help="Worked out from the date of birth"><input readOnly value={v.dob && v.dob <= todayStr() ? ageOf(v.dob) : ''} placeholder="-" className={`${inputCls} opacity-70`} data-testid="age" /></Field>
          <Field label="Blood group">{sel('bloodGroup', BLOOD_GROUPS)}</Field>
          <Field label="Marital status">{sel('maritalStatus', MARITAL_STATUS)}</Field>
          <Field label="Nationality">{sel('nationality', NATIONALITIES)}</Field>
          <Field label="Preferred language">{sel('language', LANGUAGES)}</Field>
        </div>
      </Section>

      <Section title="B. Contact information">
        <div className="grid grid-cols-2 gap-4">
          <Field label="Mobile number" required error={errs.phone} help="10 digits">{text('phone', 'tel', '98XXXXXXXX', { maxLength: 10 })}</Field>
          <Field label="Alternate mobile number" error={errs.altPhone}>{text('altPhone', 'tel', '', { maxLength: 10 })}</Field>
          <Field label="Email" error={errs.email} half={false}>{text('email', 'email')}</Field>
          <Field label="Address line 1">{text('address')}</Field>
          <Field label="Address line 2">{text('address2')}</Field>
          <Field label="Country">{sel('country', COUNTRIES)}</Field>
          <Field label="State">{sel('state', STATES)}</Field>
          <Field label="City">{text('city')}</Field>
          <Field label="PIN code" error={errs.pincode} help="6 digits">{text('pincode', 'text', '', { maxLength: 6 })}</Field>
        </div>
      </Section>

      <Section title="C. Emergency contact">
        <div className="grid grid-cols-2 gap-4">
          <Field label="Contact person name">{text('emergencyName')}</Field>
          <Field label="Relationship">{sel('emergencyRelation', RELATIONS)}</Field>
          <Field label="Contact number" error={errs.emergencyPhone}>{text('emergencyPhone', 'tel', '', { maxLength: 10 })}</Field>
        </div>
      </Section>

      <Section title="D. Identification and insurance">
        <div className="grid grid-cols-2 gap-4">
          <Field label="Identification type" error={errs.idProofType}>{sel('idProofType', ID_PROOFS, 'None')}</Field>
          <Field label="Identification number" error={errs.idProofNumber} help={v.idProofType === 'Aadhaar Card' ? '12 digits' : undefined}>{text('idProofNumber')}</Field>
          <Field label="Insurance provider" error={errs.insuranceProvider}>{sel('insuranceProvider', INSURERS, 'None')}</Field>
          <Field label="Policy number" error={errs.policyNumber}>{text('policyNumber')}</Field>
          <Field label="TPA name">{text('tpaName')}</Field>
        </div>
      </Section>



      <Section title={showDocuments ? 'E. Registration information' : 'Registration information'}>
        <div className="grid grid-cols-2 gap-4">
          <Field label="UHID" help="Issued automatically"><input readOnly value={initial?.uhid || previewUhid(db)} className={`${inputCls} opacity-70`} data-testid="reg-uhid" /></Field>
          <Field label="MRN" help="Issued automatically"><input readOnly value={initial?.mrn || previewMrn(db)} className={`${inputCls} opacity-70`} /></Field>
          <Field label="Registration date"><input readOnly value={initial?.registeredAt ? fmtDate(initial.registeredAt) : fmtDate(todayStr())} className={`${inputCls} opacity-70`} /></Field>
          <Field label="Registration type">{sel('registrationType', REGISTRATION_TYPES)}</Field>
          <Field label="Hospital branch"><select value={v.branchId ?? ''} onChange={set('branchId')} className={inputCls}><option value="">Select branch</option>{db.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></Field>
          <Field label="Registered by"><input readOnly value={initial?.registeredBy || userName} className={`${inputCls} opacity-70`} /></Field>
          <Field label="Registration status"><select value={v.status || 'Active'} onChange={set('status')} className={inputCls}><option>Active</option><option>Inactive</option></select></Field>
        </div>
      </Section>

      {error && <Alert kind="err">{error}</Alert>}
      <div className="sticky bottom-0 z-10 -mx-2 px-2 py-3 flex flex-wrap items-center justify-end gap-3 bg-[#f9fbfb]/90 backdrop-blur border-t border-gray-800">
        {onCancel && <button type="button" onClick={onCancel} className={btnGhost} data-testid="form-cancel">Cancel</button>}
        <button type="button" onClick={reset} className={btnGhost} data-testid="form-reset">Reset</button>
        {showSaveNew && <button type="button" onClick={() => run(true)} className={btnGhost} data-testid="save-new">Save &amp; New</button>}
        <button type="submit" className={btnPrimary} data-testid="form-save">{submitLabel}</button>
      </div>
      </div>
      {showDocuments && (
        <aside className="xl:sticky xl:top-4 space-y-4" data-testid="summary-rail">
          <div className="bg-dark-secondary border border-gray-800 rounded-2xl p-5 text-center">
            {v.photo ? <img src={v.photo} alt="" className="w-24 h-24 rounded-2xl object-cover mx-auto" /> : <span className="w-24 h-24 rounded-2xl bg-[#a5f0ec] text-[#0e4f55] text-3xl font-semibold flex items-center justify-center mx-auto">{[v.firstName, v.lastName].map((n: string) => (n || '').trim()[0]).join('').toUpperCase() || <UserRound size={40} />}</span>}
            <p className="mt-3 text-lg font-semibold text-[#1f3a5f] break-words">{[v.title, v.firstName, v.middleName, v.lastName].filter(Boolean).join(' ').trim() || 'New patient'}</p>
            <p className="text-sm text-gray-500">{[v.dob && v.dob <= todayStr() ? ageOf(v.dob) : '', v.gender, v.bloodGroup].filter(Boolean).join(' · ') || 'Details appear as you type'}</p>
            {v.phone && <p className="text-sm text-gray-500 mt-1">{v.phone}</p>}
            <div className="grid grid-cols-2 gap-2 mt-4 text-left">
              <div className="rounded-xl bg-[#f4f6f7] px-3 py-2"><p className="text-[10px] uppercase tracking-wide text-gray-500">UHID</p><p className="text-sm font-semibold text-white">{previewUhid(db)}</p></div>
              <div className="rounded-xl bg-[#f4f6f7] px-3 py-2"><p className="text-[10px] uppercase tracking-wide text-gray-500">MRN</p><p className="text-sm font-semibold text-white">{previewMrn(db)}</p></div>
            </div>
          </div>
          <div className="bg-dark-secondary border border-gray-800 rounded-2xl p-5">
            <div className="flex items-center justify-between"><h3 className="text-sm font-semibold text-white">Ready to register</h3><span className="text-sm font-semibold text-[#1b8a8f]" data-testid="complete-pct">{pct}%</span></div>
            <div className="h-2 rounded-full bg-gray-500/20 mt-2 overflow-hidden"><div className="h-full rounded-full bg-[#5fd6d0] transition-all" style={{ width: `${pct}%` }} /></div>
            <ul className="mt-3 space-y-1.5 text-sm">{checklist.map(([label, ok]) => <li key={label} className={`flex items-center gap-2 ${ok ? 'text-white' : 'text-gray-500'}`}>{ok ? <CheckCircle2 size={15} className="text-[#1b8a8f]" /> : <Circle size={15} />}{label}</li>)}</ul>
            <p className="text-xs text-gray-500 mt-3 flex items-center gap-1.5"><ShieldCheck size={13} />Add documents after saving, in Patient Documents{v.insuranceProvider ? ' · insured' : ''}</p>
          </div>
        </aside>
      )}
      </div>
    </form>
  );
}
