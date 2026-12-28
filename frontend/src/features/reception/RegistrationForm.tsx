"use client";

import React, { useEffect, useMemo, useRef, useState } from 'react';
import InlineVisitFields, { blankVisit, type VisitDraft } from '@/features/reception/InlineVisitFields';
import { Camera, CheckCheck, ChevronDown, MoreVertical, Pencil, Printer, RefreshCw, Save, Search, UserRound, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import PdfViewerDialog from './PdfViewerDialog';
import { SearchSelect } from './parts';
import OutPatientVisitDialog from './OutPatientVisitDialog';
import { buildOpdCardPdf, buildPatientInfoPdf } from '@/data/patientPdf';
import { useDb } from '@/data/db';
import { careStatus, previewMrn, previewUhid, type NewDoc } from '@/data/receptionActions';
import { todayStr } from '@/data/slots';
import { fmtDate } from '@/data/actions';
import { BLOOD_GROUPS, COUNTRIES, EDUCATION, GENDERS, ID_PROOFS, INSURERS, LANGUAGES, MARITAL_STATUS, NATIONALITIES, OCCUPATIONS, PAYERS, REGISTRATION_TYPES, RELATIONS, RELIGIONS, STATES, TITLES } from '@/data/lists';

export const emptyPatient = () => ({
  title: 'Mr.', firstName: '', middleName: '', lastName: '', gender: '', dob: '', bloodGroup: '', maritalStatus: '', occupation: '', language: 'Marathi', educationLevel: '', religion: '', nationality: 'Indian',
  email: '', idProofType: '', idProofNumber: '', fileRequired: 'No', newBorn: 'No',
  address: '', suburb: '', city: '', country: 'India', state: 'Maharashtra', pincode: '', phone: '', altPhone: '', postalDifferent: 'No', postalAddress: '',
  kinSame: 'No', emergencyName: '', emergencyRelation: '', emergencyPhone: '', kinAddress: '', kinSuburb: '', kinCity: '', kinCountry: 'India', kinCode: '',
  payer: 'Private Cash', insuranceProvider: '', policyNumber: '', tpaName: '', policyValidTill: '',
  registrationType: 'Self', branchId: '', status: 'Active', photo: '',
  patientType: 'OPD', isVip: 'No', hasInsurance: 'No', referredBy: '', notes: '', address2: '',
});

export const PHOTO_TYPES = ['image/jpeg', 'image/png'];
const PHOTO_MAX = 2 * 1024 * 1024;
const readAsDataUrl = (f: File) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(new Error('read')); r.readAsDataURL(f); });
const shrink = (dataUrl: string) => new Promise<string>((res) => {
  const img = new Image();
  img.onload = () => { const k = Math.min(1, 400 / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); const x = c.getContext('2d'); if (!x) return res(dataUrl); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', 0.85)); };
  img.onerror = () => res(dataUrl); img.src = dataUrl;
});

/** Age as years, months and days from a date of birth. */
export function ageParts(dob?: string): { y: number; m: number; d: number } | null {
  if (!dob) return null; const b = new Date(`${dob}T00:00:00`); const n = new Date(`${todayStr()}T00:00:00`);
  if (Number.isNaN(b.getTime()) || b > n) return null;
  let y = n.getFullYear() - b.getFullYear(); let m = n.getMonth() - b.getMonth(); let d = n.getDate() - b.getDate();
  if (d < 0) { m--; d += new Date(n.getFullYear(), n.getMonth(), 0).getDate(); }
  if (m < 0) { y--; m += 12; }
  return { y, m, d };
}

type Errs = Record<string, string>;
export function validatePatient(v: Record<string, any>): Errs {
  const e: Errs = {}; const s = (k: string) => String(v[k] ?? '').trim(); const dg = (k: string) => s(k).replace(/\D/g, '');
  if (!s('firstName')) e.firstName = 'Full name is required'; else if (!/^[A-Za-z .'-]+$/.test(s('firstName'))) e.firstName = 'Use letters only';
  if (s('middleName') && !/^[A-Za-z .'-]+$/.test(s('middleName'))) e.middleName = 'Use letters only';
  if (!s('lastName')) e.lastName = 'Enter first and last name'; else if (!/^[A-Za-z .'-]+$/.test(s('lastName'))) e.lastName = 'Use letters only';
  if (!s('gender')) e.gender = 'Gender is required';
  if (!s('dob')) e.dob = 'Date of birth is required'; else if (s('dob') > todayStr()) e.dob = 'Date of birth cannot be in the future'; else if (s('dob') < '1900-01-01') e.dob = 'Enter a valid date of birth';
  const mob = (k: string, req: boolean, label: string) => { if (!s(k)) { if (req) e[k] = `${label} is required`; } else if (dg(k).length !== 10) e[k] = 'Enter 10 digits'; };
  mob('phone', true, 'Telephone'); mob('altPhone', false, ''); mob('emergencyPhone', false, '');
  if (s('email') && !/^\S+@\S+\.\S+$/.test(s('email'))) e.email = 'Enter a valid email address';
  if (s('pincode') && !/^\d{6}$/.test(s('pincode'))) e.pincode = 'Code must be 6 digits';
  if (s('kinCode') && !/^\d{6}$/.test(s('kinCode'))) e.kinCode = 'Code must be 6 digits';
  if (s('idProofType') && !s('idProofNumber')) e.idProofNumber = 'Enter the number';
  if (s('idProofType') === 'Aadhaar Card' && s('idProofNumber') && dg('idProofNumber').length !== 12) e.idProofNumber = 'Aadhaar must be 12 digits';
  if (s('idProofNumber') && !s('idProofType')) e.idProofType = 'Choose the type';
  if (s('payer') === 'Insurance') { if (!s('insuranceProvider')) e.insuranceProvider = 'Choose the insurer'; if (!s('policyNumber')) e.policyNumber = 'Enter the policy number'; }
  else if ((s('policyNumber') || s('tpaName')) && !s('insuranceProvider')) e.insuranceProvider = 'Choose the insurer';
  if (s('emergencyName') && !s('emergencyPhone')) e.emergencyPhone = 'Enter the telephone';
  return e;
}

/** A label on the left, the control on the right (the layout of the classic registration screen). */
function F({ label, req, err, children, full, wide }: { label: string; req?: boolean; err?: string; children: React.ReactNode; full?: boolean; wide?: boolean }) {
  return (
    <div className={`ecl-f ${req ? 'ecl-req' : ''} ${full ? 'xl:col-span-3 md:col-span-2' : wide ? 'md:col-span-2' : ''}`}>
      <label className="ecl-l">{label}</label>
      <div className="ecl-c">{children}{err && <span className="ecl-err" data-field-error>{err}</span>}</div>
    </div>
  );
}

/** Patient registration and edit form. `showDocuments` marks the full page (title bar with icon buttons); otherwise it is shown inside a dialog. */
export default function RegistrationForm({ initial, submitLabel, onSubmit, onValues, onCancel, showDocuments = false, showSaveNew = false, userName = '', onSearchExisting }: {
  initial?: Record<string, any>; submitLabel: string; userName?: string; showDocuments?: boolean; showSaveNew?: boolean; onSearchExisting?: () => void;
  onSubmit: (values: Record<string, any>, docs: NewDoc[], andNew: boolean | 'visit') => string | void; onValues?: (v: Record<string, any>) => void; onCancel?: () => void;
}) {
  const db = useDb();
  const page = showDocuments;
  const start = useMemo(() => { const m: Record<string, any> = { ...emptyPatient(), ...(initial || {}) }; if (!m.branchId) m.branchId = db.branches[0]?.id || ''; if (!m.payer) m.payer = m.hasInsurance === 'Yes' || m.insuranceProvider ? 'Insurance' : 'Private Cash'; return m; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [v, setV] = useState<Record<string, any>>(start);
  const [addVisit, setAddVisit] = useState(true); const [visit, setVisit] = useState<VisitDraft>(blankVisit());
  const [other, setOther] = useState(!!initial?.uhid); const [errs, setErrs] = useState<Errs>({}); const [error, setError] = useState(''); const [photoErr, setPhotoErr] = useState(''); const [menu, setMenu] = useState(false);
  const photoRef = useRef<HTMLInputElement>(null);
  const [proof, setProof] = useState<{ fileName: string; fileSize: number; fileData: string } | null>(null); const [proofErr, setProofErr] = useState(''); const proofRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [visitOpen, setVisitOpen] = useState(false); const [photoOpen, setPhotoOpen] = useState(false); const [viewer, setViewer] = useState<null | 'card' | 'info'>(null); const [cam, setCam] = useState<MediaStream | null>(null); const [camErr, setCamErr] = useState(''); const videoRef = useRef<HTMLVideoElement>(null);
  const isNew = !initial?.uhid;
  // An already registered patient picked from the name list: the same record is used, no second UHID is made.
  const [picked, setPicked] = useState<any>(null); const known = picked || initial;
  useEffect(() => { onValues?.(v); }, [v]); // eslint-disable-line react-hooks/exhaustive-deps
  // next of kin follows the patient's address while "same address" is ticked
  useEffect(() => { if (v.kinSame === 'Yes') setV((x) => ({ ...x, kinAddress: x.address, kinSuburb: x.suburb, kinCity: x.city, kinCountry: x.country, kinCode: x.pincode })); }, [v.kinSame, v.address, v.suburb, v.city, v.country, v.pincode]);

  // One "Full Name" box: the first word is the first name, the rest is the last name.
  const joinName = (x: Record<string, any>) => [x.firstName, x.lastName].filter(Boolean).join(' ');
  const [fullText, setFullText] = useState(joinName(start));
  const pick = (p: any) => {
    const blank = Object.fromEntries(Object.keys(emptyPatient()).map((k) => [k, '']));
    setPicked(p); setV({ ...blank, ...p }); setFullText(joinName(p)); setErrs({}); setError(''); setPickOpen(false);
    setAddVisit(careStatus(db, p).value !== 'Admitted'); // an admitted patient is in the ward, not in the OPD queue
  };
  const unpick = () => { setPicked(null); setV(start); setFullText(joinName(start)); setAddVisit(true); setErrs({}); setError(''); };
  const setFull = (t: string) => {
    if (picked) { unpick(); setErrs({}); } // another name means another person: never typed over the picked patient
    setFullText(t);
    const w = t.trim().split(/\s+/).filter(Boolean);
    setV((x) => ({ ...x, firstName: w[0] || '', lastName: w.slice(1).join(' ') }));
    setErrs((x) => { const n = { ...x }; delete n.firstName; delete n.lastName; return n; });
  };
  useEffect(() => { const w = fullText.trim().split(/\s+/).filter(Boolean); if ((w[0] || '') !== v.firstName || w.slice(1).join(' ') !== v.lastName) setFullText(joinName(v)); }, [v.firstName, v.lastName]); // eslint-disable-line react-hooks/exhaustive-deps
  const [pickOpen, setPickOpen] = useState(false);
  const matches = useMemo(() => {
    const q = fullText.trim().toLowerCase(); const list = db.patients as any[];
    const label = (p: any) => [p.title, p.firstName, p.middleName, p.lastName].filter(Boolean).join(' ').toLowerCase();
    return (q ? list.filter((p) => label(p).includes(q) || String(p.uhid || '').toLowerCase().includes(q) || String(p.phone || '').includes(q)) : list).slice(0, 50);
  }, [db.patients, fullText]);
  const clear = (k: string) => { if (errs[k]) setErrs((x) => { const n = { ...x }; delete n[k]; return n; }); };
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => { const val = e.target.value; setV((x) => ({ ...x, [k]: val })); clear(k); };
  const flag = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) => { const on = e.target.checked ? 'Yes' : 'No'; setV((x) => ({ ...x, [k]: on, ...(k === 'newBorn' && on === 'Yes' ? { title: 'Baby', dob: x.dob || todayStr() } : {}) })); };
  const text = (k: string, ph = '', type = 'text', extra: Record<string, any> = {}) => <input type={type} value={v[k] ?? ''} onChange={set(k)} placeholder={ph} {...extra} />;
  const sel = (k: string, list: string[], blank = 'Select', disabled = false) => <select value={v[k] ?? ''} onChange={set(k)} disabled={disabled}><option value="">{blank}</option>{list.map((o) => <option key={o} value={o}>{o}</option>)}</select>;
  const kinLocked = v.kinSame === 'Yes';
  const age = ageParts(v.dob);
  const insured = v.payer === 'Insurance';

  const pickPhoto = async (f?: File) => {
    if (!f) return; setPhotoErr('');
    if (!PHOTO_TYPES.includes(f.type)) return setPhotoErr('Only JPG, JPEG or PNG');
    if (f.size > PHOTO_MAX) return setPhotoErr('Larger than 2 MB');
    const url = await shrink(await readAsDataUrl(f)); setV((x) => ({ ...x, photo: url }));
  };
  const hasProof = !!v.idProofType && v.idProofType !== 'None';
  const pickProof = async (f?: File) => {
    if (!f) return; setProofErr('');
    if (!['image/jpeg', 'image/png', 'application/pdf'].includes(f.type)) return setProofErr('Only JPG, PNG or PDF');
    if (f.size > PHOTO_MAX) return setProofErr('Larger than 2 MB');
    setProof({ fileName: f.name, fileSize: f.size, fileData: await readAsDataUrl(f) }); setErrs((x) => { const n = { ...x }; delete n.proofFile; return n; });
  };
  const run = (andNew: boolean | 'visit') => {
    setMenu(false);
    const e: Errs = validatePatient(v); if (hasProof && v.fileRequired === 'Yes' && !proof && !known?.hasIdProofFile) e.proofFile = 'Attach the ID proof file'; setErrs(e);
    if (Object.keys(e).length) { if (['middleName','email','pincode','idProofType','idProofNumber','proofFile','altPhone','kinCode','insuranceProvider','policyNumber'].some((k) => e[k])) setOther(true); setError('Please correct the highlighted fields.'); setTimeout(() => { const el = document.querySelector('[data-field-error]') as HTMLElement | null; const m = document.querySelector('main'); if (el && m) m.scrollTo({ top: m.scrollTop + el.getBoundingClientRect().top - m.getBoundingClientRect().top - 140, behavior: 'smooth' }); }, 50); return; }
    const values: Record<string, any> = { ...v, hasInsurance: insured || String(v.insuranceProvider || '').trim() ? 'Yes' : 'No' };
    if (picked) values.__patientId = picked.id; else if (isNew) values.registeredBy = userName;
    if (isNew && addVisit) { if (!visit.doctor) { setError('Choose the doctor for the visit, or untick Add Patient Visit.'); return; } if (!visit.time) { setError('Enter the visit time.'); return; } values.__visit = visit; }
    const docs: NewDoc[] = hasProof && proof ? [{ docType: 'Identity Proof', title: `${v.idProofType}${v.idProofNumber ? ' - ' + v.idProofNumber : ''}`, fileName: proof.fileName, fileSize: proof.fileSize, fileData: proof.fileData }] : [];
    const msg = onSubmit(values, docs, andNew); setError(msg || '');
    if (!msg && andNew === true) { setPicked(null); setAddVisit(true); setProof(null); setV({ ...emptyPatient(), branchId: db.branches[0]?.id || '', registrationType: start.registrationType }); setErrs({}); document.querySelector('main')?.scrollTo?.({ top: 0 }); }
  };
  const stopCam = () => { setCam((s) => { s?.getTracks().forEach((t) => t.stop()); return null; }); };
  const closePhoto = () => { stopCam(); setCamErr(''); setPhotoOpen(false); };
  const startCam = async () => { setCamErr(''); try { const s = await navigator.mediaDevices.getUserMedia({ video: true }); setCam(s); setTimeout(() => { if (videoRef.current) { videoRef.current.srcObject = s; videoRef.current.play().catch(() => {}); } }, 50); } catch { setCamErr('The camera is not available. Choose a file instead.'); } };
  const snap = async () => { const el = videoRef.current; if (!el || !el.videoWidth) return; const cv = document.createElement('canvas'); cv.width = el.videoWidth; cv.height = el.videoHeight; cv.getContext('2d')?.drawImage(el, 0, 0); const url = await shrink(cv.toDataURL('image/jpeg', 0.9)); setV((x) => ({ ...x, photo: url })); stopCam(); };
  const docValues = () => ({ ...v, uhid: known?.uhid || previewUhid(db), mrn: known?.mrn || previewMrn(db), registeredAt: known?.registeredAt });
  const branchName = db.branches.find((b: any) => b.id === v.branchId)?.name || '';
  const openVisit = () => { setMenu(false); if (isNew) run('visit'); else setVisitOpen(true); };
  const reset = () => { setMenu(false); setPicked(null); setAddVisit(true); setProof(null); setProofErr(''); setV(start); setErrs({}); setError(''); setPhotoErr(''); };

  return (
    <form onSubmit={(e) => { e.preventDefault(); run(false); }} noValidate data-testid="patient-form" className="ecl">
      <div className={`ecl-band ${page ? 'ecl-band-sticky' : ''}`}>
        <h1>{page ? 'Patient Registration' : `Edit patient ${initial?.uhid || ''}`}</h1>
        <div className="flex items-center gap-1.5 relative">
          {showSaveNew && <button type="button" className="ecl-ibtn" title="Save and register the next patient" onClick={() => run(true)} data-testid="save-new"><CheckCheck size={18} /></button>}
          <button type="submit" className="ecl-ibtn" title={submitLabel} data-testid="form-save"><Save size={18} /></button>
          <button type="button" className="ecl-ibtn" style={{ width: 34 }} title="More" onClick={() => setMenu((m) => !m)} data-testid="form-more"><MoreVertical size={18} /></button>
          {menu && <div className="ecl-menu" data-testid="form-menu"><button type="button" onClick={openVisit} data-testid="form-visit"><Pencil size={15} />Out-Patient Visit</button><button type="button" onClick={() => { setMenu(false); setViewer('card'); }} data-testid="form-print-card"><Printer size={15} />Print Registration Card</button><button type="button" onClick={() => { setMenu(false); setViewer('info'); }} data-testid="form-print-info"><Printer size={15} />Print Patient Info</button><button type="button" onClick={reset} data-testid="form-reset"><RefreshCw size={15} />Clear</button>{onCancel && <button type="button" onClick={() => { setMenu(false); onCancel(); }} data-testid="form-cancel"><X size={15} />Cancel</button>}</div>}
        </div>
      </div>

      <div className="ecl-body">
        {/* registration number, date, new born, photo */}
        <div className="ecl-grid" style={{ alignItems: 'start' }}>
          <F label="Registration Number"><input readOnly value={known?.uhid || previewUhid(db)} data-testid="reg-uhid" />{onSearchExisting && <button type="button" className="ecl-ibtn ecl-fixed" style={{ width: 40, height: 32 }} onClick={onSearchExisting} title="Search an existing patient" data-testid="reg-search"><Search size={16} /></button>}</F>
          <F label="Reg. Date"><input readOnly value={known?.registeredAt ? fmtDate(known.registeredAt) : fmtDate(todayStr())} /></F>
          <div className="ecl-f" style={{ justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <label className="ecl-chk"><input type="checkbox" checked={v.newBorn === 'Yes'} onChange={flag('newBorn')} data-testid="newborn" /> New Born</label>
            {isNew && <label className="ecl-chk" title="After saving, the Out-Patient Visit form opens for this patient"><input type="checkbox" checked={addVisit} onChange={(e) => setAddVisit(e.target.checked)} data-testid="add-visit" /> Add Patient Visit</label>}
            </div>
            <div>
              <div className="ecl-avatar" onClick={() => setPhotoOpen(true)} title={v.photo ? 'Change photo' : 'Add photo'} data-testid="photo-box">
                {v.photo ? <img src={v.photo} alt="Patient" className="w-full h-full object-cover" data-testid="photo-preview" /> : <UserRound size={44} color="#1f4e8c" data-testid="photo-default" />}
                <span style={{ position: 'absolute', right: 2, bottom: 2, background: 'rgba(13,89,160,.9)', borderRadius: 3, padding: 2, display: 'flex' }}><Camera size={11} color="#fff" /></span>
              </div>
                                                        {visitOpen && initial?.id && <OutPatientVisitDialog patient={initial as any} onClose={() => setVisitOpen(false)} />}
              {viewer && <PdfViewerDialog key={viewer} docName={viewer === 'card' ? 'PrintOpdCard' : 'PrintPatientInfo'} build={() => viewer === 'card' ? buildOpdCardPdf(db, docValues(), { unsaved: isNew }) : buildPatientInfoPdf(db, docValues(), { branchName, unsaved: isNew })} onClose={() => setViewer(null)} />}
              {photoOpen && <div className="fixed inset-0 z-[90] flex items-start justify-center bg-black/40 p-4 pt-16" onMouseDown={(e) => { if (e.target === e.currentTarget) closePhoto(); }}><div role="dialog" aria-label="Photo" className="ecl-photo" data-testid="photo-dialog"><div className="ecl-rps-head"><h2 style={{ fontSize: 14 }}>Photo</h2><button type="button" onClick={closePhoto} className="ecl-rps-close" aria-label="Close" data-testid="photo-close"><X size={14} strokeWidth={3} /></button></div><div className="ecl-photo-body"><div className="ecl-photo-big">{cam ? <video ref={videoRef} muted playsInline /> : v.photo ? <img src={v.photo} alt="Patient" data-testid="photo-big" /> : <UserRound size={90} color="#1f4e8c" />}</div><div className="flex items-center justify-center gap-3">{cam ? <button type="button" className="ecl-ibtn" style={{ width: 'auto', padding: '0 12px' }} onClick={snap} data-testid="photo-snap">Capture</button> : <button type="button" className="ecl-ibtn" onClick={startCam} title="Take a photo with the camera" data-testid="photo-camera"><Camera size={18} /></button>}{v.photo && !cam && <button type="button" onClick={() => setV((x) => ({ ...x, photo: '' }))} style={{ fontSize: 12, color: '#c62828', textDecoration: 'underline' }} data-testid="photo-remove">Remove</button>}</div><label className="ecl-photo-file"><span className="ecl-photo-btn">Choose File</span><input ref={photoRef} type="file" accept=".jpg,.jpeg,.png,image/jpeg,image/png" data-testid="photo-input" onChange={(e) => { pickPhoto(e.target.files?.[0]); e.target.value = ''; }} /></label>{camErr && <p style={{ fontSize: 11, color: '#c62828' }} role="alert">{camErr}</p>}{photoErr && <p style={{ fontSize: 11, color: '#c62828' }} role="alert">{photoErr}</p>}<button type="button" className="ecl-photo-ok" onClick={closePhoto} data-testid="photo-ok">OK</button></div></div></div>}
            </div>
          </div>
        </div>

        {picked && (() => { const cs = careStatus(db, picked); return <p role="status" data-testid="picked-note" className="flex items-center justify-between" style={{ margin: '10px 0 0', padding: '7px 12px', fontSize: 12.5, color: '#14532d', background: '#eaf7ee', border: '1px solid #b7dfc3' }}>
          <span>Already registered: <b>{picked.uhid}</b> · {cs.value}{cs.detail ? ` (${cs.detail})` : ''}. Save uses this same patient; no new UHID is made.</span>
          <button type="button" onClick={unpick} style={{ color: '#0d59a0', textDecoration: 'underline' }} data-testid="picked-clear">Clear</button></p>; })()}
        <h2 className="ecl-sec">Patient Details</h2>
        <div className="ecl-grid">
          <F label="Full Name" wide req err={errs.firstName || errs.lastName}><select value={v.title ?? ''} onChange={set('title')} className="ecl-fixed" style={{ flex: '0 0 76px' }} aria-label="Title"><option value="">Title</option>{TITLES.map((t) => <option key={t}>{t}</option>)}</select><div style={{ position: 'relative', flex: 1, minWidth: 0 }}>
            <input value={fullText} onChange={(e) => { setFull(e.target.value); setPickOpen(true); }} onFocus={() => isNew && setPickOpen(true)} onBlur={() => setTimeout(() => setPickOpen(false), 150)} placeholder="Enter full name" autoComplete="off" data-testid="f-full" style={{ width: '100%' }} />
            {isNew && pickOpen && matches.length > 0 && <div role="listbox" data-testid="f-full-list" style={{ position: 'absolute', left: 0, right: 0, top: '100%', zIndex: 60, background: '#fff', border: '1px solid #9db7d5', maxHeight: 220, overflowY: 'auto', boxShadow: '0 4px 12px rgba(0,0,0,.18)' }}>
              {matches.map((p: any) => <button type="button" key={p.id} role="option" onMouseDown={(e) => { e.preventDefault(); pick(p); }} style={{ display: 'block', width: '100%', textAlign: 'left', padding: '5px 8px', fontSize: 12.5, borderTop: '1px solid #eef2f7' }}>
                <b>{[p.title, p.firstName, p.middleName, p.lastName].filter(Boolean).join(' ')}</b> <span style={{ color: '#6b7480' }}>· {p.uhid} · {p.phone}</span></button>)}
            </div>}
          </div></F>
          <F label="Gender" req err={errs.gender}><SearchSelect className="w-full" value={String(v.gender ?? '')} onChange={(g) => { setV((x) => ({ ...x, gender: g })); clear('gender'); }} options={GENDERS.map((g) => ({ value: g, label: g }))} placeholder="Select" testId="f-gender" /></F>
          <F label="DOB" req err={errs.dob}>{text('dob', 'dd/MM/yyyy', 'date', { max: todayStr(), 'data-testid': 'f-dob' })}</F>
          <F label="Age"><input readOnly placeholder="Years" value={age ? age.y : ''} data-testid="age" /></F>
          <F label="Telephone" req err={errs.phone}>{text('phone', 'Telephone', 'tel', { maxLength: 10, 'data-testid': 'f-phone' })}</F>

          <F label="Emergency No." err={errs.emergencyPhone}>{text('emergencyPhone', 'Emergency contact number', 'tel', { maxLength: 10 })}</F>

          <F label="Address">{text('address', 'Address')}</F>
          <F label="City">{text('city', 'City')}</F>
        </div>

        {isNew && addVisit && <InlineVisitFields value={visit} onChange={setVisit} />}
        <h2 className="ecl-sec" role="button" tabIndex={0} onClick={() => setOther((o) => !o)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOther((o) => !o); } }} aria-expanded={other} data-testid="other-info-toggle" style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'space-between', userSelect: 'none' }}>
          <span>Other Info <span style={{ fontSize: 12, color: '#6b7480' }}>(optional details: personal, address, next of kin, payer, registration)</span></span>
          <ChevronDown size={20} style={{ transform: other ? 'rotate(180deg)' : 'none', transition: 'transform .2s' }} />
        </h2>
        {other && <div data-testid="other-info">
        <h3 style={{ fontSize: 15, color: '#0d3b6e', margin: '4px 0 8px' }}>Personal Details</h3>
        <div className="ecl-grid">
          <F label="Middle Name" err={errs.middleName}>{text('middleName', 'Middle Name')}</F>
          <F label="Marital Status">{sel('maritalStatus', MARITAL_STATUS, 'Select', v.newBorn === 'Yes')}</F>
          <F label="Occupation">{sel('occupation', OCCUPATIONS, 'Select', v.newBorn === 'Yes')}</F>

          <F label="Language">{sel('language', LANGUAGES, 'Select')}</F>
          <F label="Education Level">{sel('educationLevel', EDUCATION, 'Select', v.newBorn === 'Yes')}</F>
          <F label="Religion">{sel('religion', RELIGIONS, 'Select')}</F>

          <F label="Citizen">{sel('nationality', NATIONALITIES, 'Select')}</F>
          <F label="Email Id" err={errs.email}>{text('email', 'Email Id', 'email')}</F>
          <F label="Blood Group">{sel('bloodGroup', BLOOD_GROUPS, 'Select')}</F>

          <F label="ID Proof" err={errs.idProofType}>{sel('idProofType', ID_PROOFS, 'None')}</F>
          <F label="ID Number" err={errs.idProofNumber}>{text('idProofNumber', v.idProofType === 'Aadhaar Card' ? '12 digits' : 'ID number')}</F>
          <F label="File Required"><label className="ecl-chk"><input type="checkbox" checked={v.fileRequired === 'Yes'} onChange={flag('fileRequired')} data-testid="file-required" /> </label></F>
          {hasProof && <F label="ID Proof File" err={errs.proofFile || proofErr}>
            <div className="ecl-proof" data-testid="proof-box">
              <button type="button" className="ecl-photo-btn" onClick={() => proofRef.current?.click()} data-testid="proof-choose">Choose File</button>
              <input ref={proofRef} type="file" accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf" className="hidden" data-testid="proof-input" onChange={(e) => { pickProof(e.target.files?.[0]); e.target.value = ''; }} />
              {proof ? <span className="ecl-proof-file" data-testid="proof-name"><a href={proof.fileData} target="_blank" rel="noreferrer" title="Open">{proof.fileName}</a> <span style={{ color: '#6b7480' }}>({Math.max(1, Math.round(proof.fileSize / 1024))} KB)</span> <button type="button" onClick={() => setProof(null)} style={{ color: '#c62828', textDecoration: 'underline' }} data-testid="proof-remove">Remove</button></span> : <span style={{ color: '#7b8794', fontSize: 12 }}>No file chosen · JPG, PNG or PDF, up to 2 MB</span>}
            </div></F>}
        </div>

        <h3 style={{ fontSize: 15, color: '#0d3b6e', margin: '16px 0 8px' }}>Home Address</h3>
        <div className="ecl-grid">
          <F label="Suburb">{text('suburb', 'Suburb / area')}</F>
          <F label="Country">{sel('country', COUNTRIES, 'Select')}</F>
          <F label="Code" err={errs.pincode}>{text('pincode', 'Code', 'text', { maxLength: 6 })}</F>

          <F label="State">{sel('state', STATES, 'Select')}</F>
          <F label="Alt. Telephone" err={errs.altPhone}>{text('altPhone', 'Telephone', 'tel', { maxLength: 10 })}</F>
          <F label="Postal Address"><label className="ecl-chk"><input type="checkbox" checked={v.postalDifferent === 'Yes'} onChange={flag('postalDifferent')} /> Different from home address</label></F>
          {v.postalDifferent === 'Yes' && <F label="Postal" full>{text('postalAddress', 'Postal address')}</F>}
        </div>

        <h3 style={{ fontSize: 15, color: '#0d3b6e', margin: '16px 0 8px' }}>Next of Kin</h3>
        <div className="ecl-grid">
          <div className="ecl-f xl:col-span-3 md:col-span-2"><label className="ecl-chk"><input type="checkbox" checked={kinLocked} onChange={flag('kinSame')} data-testid="kin-same" /> Same address as patient</label></div>
          <F label="Next of Kin Name">{text('emergencyName', 'Next of Kin Name')}</F>
          <F label="Relation">{sel('emergencyRelation', RELATIONS, 'Select')}</F>

          <F label="Address"><input value={v.kinAddress ?? ''} onChange={set('kinAddress')} placeholder="Address" disabled={kinLocked} /></F>
          <F label="Suburb"><input value={v.kinSuburb ?? ''} onChange={set('kinSuburb')} disabled={kinLocked} /></F>
          <F label="City"><input value={v.kinCity ?? ''} onChange={set('kinCity')} disabled={kinLocked} /></F>

          <F label="Country"><select value={v.kinCountry ?? ''} onChange={set('kinCountry')} disabled={kinLocked}><option value="">Select</option>{COUNTRIES.map((c) => <option key={c}>{c}</option>)}</select></F>
          <F label="Code" err={errs.kinCode}><input value={v.kinCode ?? ''} onChange={set('kinCode')} placeholder="Code" maxLength={6} disabled={kinLocked} /></F>
        </div>

        <h3 style={{ fontSize: 15, color: '#0d3b6e', margin: '16px 0 8px' }}>Registration Details</h3>
        <div className="ecl-grid">
          <F label="Registration Type">{sel('registrationType', REGISTRATION_TYPES, 'Select')}</F>
          <F label="Hospital Branch"><select value={v.branchId ?? ''} onChange={set('branchId')}><option value="">Select</option>{db.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></F>
          <F label="Status"><select value={v.status || 'Active'} onChange={set('status')}><option>Active</option><option>Inactive</option></select></F>
          <F label="MRN"><input readOnly value={known?.mrn || previewMrn(db)} /></F>
          <F label="Registered By"><input readOnly value={known?.registeredBy || userName} /></F>
        </div>
        </div>}

        {error && <p role="alert" data-testid="step-error" style={{ marginTop: 16, fontSize: 13, color: '#c62828', background: '#fdecea', border: '1px solid #f5c6c2', borderRadius: 3, padding: '8px 12px' }}>{error}</p>}
        {!page && <div className="flex justify-end gap-2" style={{ marginTop: 18 }}>{onCancel && <button type="button" onClick={onCancel} className="px-4 py-1.5 text-sm border border-gray-400 rounded">Cancel</button>}<button type="submit" className="ecl-ibtn" style={{ width: 'auto', padding: '0 16px', fontSize: 13 }}>{submitLabel}</button></div>}
      </div>
    </form>
  );
}
