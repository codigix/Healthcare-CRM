"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowLeftRight, Eraser, Eye, LogOut, Pencil, Search } from 'lucide-react';
import { useDb, type Row } from '@/data/db';
import { dateTimeOf, deptName, doctorsOf, fullName, patientOf, staffName } from '@/data/receptionActions';
import { RELATIONS } from '@/data/lists';
import { todayStr } from '@/data/slots';
import { ADMISSION_TYPES, EDITABLE, PAYER_CATEGORIES, admissionNoOf, billingCategories, editAdmission, eventsOf } from '@/data/ipd';
import { useMounted } from '@/features/admin/ui';
import PatientRegistrationPage from '@/app/(reception-front-office)/front-office/registration/page';
import AdmissionPage from './AdmissionPage';
import { ErBadge } from '@/features/common/ErBadge';
import { AdmissionCard, Btn, Dialog, F, IpdPage, Note, Section, Stat, errText, fmtD, money, useIpdUser } from './parts';

const statusColor = (s: string) => (s === 'Admitted' ? '#d98a3a' : s === 'Discharged' ? '#1d7a43' : '#6b7480');

/** Full record of one admission: details, bed moves, discharge and the audit trail. */
export function AdmissionView({ a, onClose }: { a: Row; onClose: () => void }) {
  const db = useDb(); const live = db.admissions.find((x) => x.id === a.id) || a;
  const moves = db.transfers.filter((t) => t.admissionId === a.id).sort((x, y) => String(x.at || x.createdAt).localeCompare(String(y.at || y.createdAt)));
  const dis = db.dischargeRegs.find((r) => r.admissionId === a.id); const ev = eventsOf(db, a.id);
  return (
    <Dialog title={`Admission ${admissionNoOf(live)} · ${live.status}`} onClose={onClose} testid="ipd-view" width={980}>
      <AdmissionCard db={db} a={live} />
      <Section title={`Bed transfers (${moves.length})`}><table className="evs-table"><thead><tr>{['Date', 'Type', 'From', 'To', 'Billing', 'Reason', 'By'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{moves.map((t) => <tr key={t.id}><td>{t.transferDate} {t.transferTime}</td><td>{t.transferType}</td><td>{t.fromText}</td><td>{t.toText}</td><td>{t.billingFrom && t.billingTo && t.billingFrom !== t.billingTo ? `${t.billingFrom} -> ${t.billingTo}` : t.billingTo || '-'}</td><td>{t.reason}</td><td>{t.by || '-'}</td></tr>)}
          {!moves.length && <tr><td colSpan={7} className="evs-none">No transfer.</td></tr>}</tbody></table></Section>
      {dis && <Section title="Discharge"><p style={{ fontSize: 12.5 }}><b>{dis.dischargeType}</b> on {fmtD(dis.dischargeDate)} {dis.dischargeTime} · condition {dis.condition} · bill {dis.billStatus}{dis.finalBill !== undefined && dis.finalBill !== '' ? ` (${money(dis.finalBill)})` : ''}{dis.followUpDate ? ` · follow-up ${fmtD(dis.followUpDate)}` : ''}</p>{dis.diagnosis && <p className="evs-sub">Diagnosis: {dis.diagnosis}</p>}{dis.summaryNote && <p className="evs-sub">Summary: {dis.summaryNote}</p>}</Section>}
      <Section title={`Audit trail (${ev.length})`}><table className="evs-table" data-testid="ipd-view-audit"><thead><tr>{['When', 'Event', 'Details', 'Reason', 'By'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{ev.map((e) => <tr key={e.id}><td style={{ whiteSpace: 'nowrap' }}>{dateTimeOf(e.at)}</td><td>{e.type}</td><td>{e.text}</td><td>{e.reason || '-'}</td><td>{e.by}</td></tr>)}
          {!ev.length && <tr><td colSpan={5} className="evs-none">No IPD event recorded (admitted from the reception screen before the audit trail existed).</td></tr>}</tbody></table></Section>
    </Dialog>
  );
}

function AdmissionEdit({ a, onClose, onDone }: { a: Row; onClose: () => void; onDone: (m: string) => void }) {
  const db = useDb(); const user = useIpdUser();
  const [f, setF] = useState<Record<string, string>>(() => Object.fromEntries(EDITABLE.map((k) => [k, String(a[k] ?? (k === 'payer' ? patientOf(db, a.patientId)?.payer || 'Private Cash' : ''))])));
  const [err, setErr] = useState('');
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  const save = () => { setErr(''); try { editAdmission(a.id, f, user); onDone(`Admission ${admissionNoOf(a)} updated.`); } catch (e) { setErr(errText(e)); } };
  return (
    <Dialog title={`Edit admission ${admissionNoOf(a)} · ${fullName(patientOf(db, a.patientId))}`} onClose={onClose} testid="ipd-edit">
      {err && <p className="evs-note bad" role="alert" data-testid="ipd-edit-error">{err}</p>}
      <p className="evs-sub" style={{ marginBottom: 8 }}>The bed is changed with Bed Transfer, so every move stays in the history.</p>
      <div className="evs-grid2">
        <F label="Admission type" req><select value={f.admissionType} onChange={set('admissionType')}>{ADMISSION_TYPES.map((t) => <option key={t}>{t}</option>)}</select></F>
        <F label="Department" req><select value={f.departmentId} onChange={set('departmentId')}>{db.departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></F>
        <F label="Treating doctor" req><select value={f.doctorId} onChange={set('doctorId')} data-testid="ipd-edit-doctor">{doctorsOf(db).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></F>
        <F label="Billing category" req><select value={f.billingCategory} onChange={set('billingCategory')}><option value="">Select</option>{billingCategories(db).map((c) => <option key={c}>{c}</option>)}</select></F>
        <F label="Payer category" req><select value={f.payer} onChange={set('payer')}>{PAYER_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></F>
        <F label="Diagnosis" req><input value={f.diagnosis} onChange={set('diagnosis')} data-testid="ipd-edit-diagnosis" /></F>
        <F label="Kin name" req><input value={f.kinName} onChange={set('kinName')} data-testid="ipd-edit-kin" /></F>
        <F label="Relation"><select value={f.kinRelation} onChange={set('kinRelation')}><option value="">Select</option>{RELATIONS.map((r) => <option key={r}>{r}</option>)}</select></F>
        <F label="Kin mobile" req><input value={f.kinMobile} onChange={set('kinMobile')} maxLength={10} data-testid="ipd-edit-kin-mobile" /></F>
        <F label="Kin address"><input value={f.kinAddress} onChange={set('kinAddress')} /></F>
        <F label="Suburb"><input value={f.kinSuburb} onChange={set('kinSuburb')} /></F>
        <F label="City"><input value={f.kinCity} onChange={set('kinCity')} /></F>
        <F label="Post code"><input value={f.kinPostalCode} onChange={set('kinPostalCode')} maxLength={6} /></F>
        <F label="Notes"><input value={f.notes} onChange={set('notes')} /></F>
      </div>
      <div className="flex justify-end gap-2" style={{ marginTop: 8 }}><Btn color="#6b7480" onClick={onClose}><span>Cancel</span></Btn><Btn onClick={save} testid="ipd-edit-save"><span>Save changes</span></Btn></div>
    </Dialog>
  );
}

export default function PatientListPage() {
  const db = useDb(); const mounted = useMounted(); const sp = useSearchParams();
  const [tab, setTab] = useState('Admitted'); const [q, setQ] = useState(''); const [ward, setWard] = useState(''); const [doc, setDoc] = useState(''); const [payer, setPayer] = useState(''); const [from, setFrom] = useState(''); const [to, setTo] = useState('');
  const [form, setForm] = useState<'' | 'reg' | 'adm'>(''); const [toast, setToast] = useState('');
  const [view, setView] = useState<Row | null>(null); const [edit, setEdit] = useState<Row | null>(null); const [msg, setMsg] = useState<{ t: string; bad?: boolean } | null>(null);
  const openId = sp.get('open') || '';
  React.useEffect(() => { if (mounted && openId) { const a = db.admissions.find((x) => x.id === openId); if (a) setView(a); } /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [mounted, openId]);
  if (!mounted) return <div className="evs"><p className="evs-hint">Loading...</p></div>;
  const disOf = (a: Row) => db.dischargeRegs.find((r) => r.admissionId === a.id);
  const base = db.admissions.filter((a) => {
    const p = patientOf(db, a.patientId); const day = String(a.admittedAt).slice(0, 10);
    return (!q.trim() || `${admissionNoOf(a)} ${fullName(p)} ${p?.uhid} ${p?.mrn || ''} ${p?.phone} ${a.bedNumber}`.toLowerCase().includes(q.trim().toLowerCase()))
      && (!ward || a.wardName === ward) && (!doc || a.doctorId === doc) && (!payer || (a.payer || p?.payer) === payer) && (!from || day >= from) && (!to || day <= to);
  });
  const list = base.filter((a) => tab === 'All' || (tab === 'Admitted' ? a.status === 'Admitted' : a.status !== 'Admitted')).sort((a, b) => String(b.admittedAt).localeCompare(String(a.admittedAt)));
  const wards = [...new Set(db.admissions.map((a) => String(a.wardName || '')).filter(Boolean))].sort();
  const TABS: [string, string][] = [['Admitted', `ADMITTED (${base.filter((a) => a.status === 'Admitted').length})`], ['Discharged', `DISCHARGED (${base.filter((a) => a.status !== 'Admitted').length})`], ['All', `ALL (${base.length})`]];
  const filtered = !!(q || ward || doc || payer || from || to);
  return (
    <IpdPage title="Admitted / Discharged Patient List" testid="ipd-list" tabs={TABS} tab={tab} onTab={setTab}
      info={<><Stat label="Admitted now" value={db.admissions.filter((a) => a.status === 'Admitted').length} color="#d98a3a" /><Stat label="Discharged today" value={db.dischargeRegs.filter((r) => r.dischargeDate === todayStr()).length} color="#1d7a43" /><Stat label="Free beds" value={db.beds.filter((b) => b.status === 'Available').length} color="#1e9bea" /></>}>
      <div className="evs-bar" style={{ flexWrap: 'wrap', gap: 8 }}>
        <span className="flex flex-wrap items-center gap-2">
          <span className="relative"><Search size={13} style={{ position: 'absolute', left: 7, top: 8, color: '#7a8592' }} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Admission no., patient, UHID, mobile, bed" style={{ paddingLeft: 24, width: 250 }} data-testid="ipd-list-q" /></span>
          <select value={ward} onChange={(e) => setWard(e.target.value)} data-testid="ipd-list-ward"><option value="">All wards</option>{wards.map((w) => <option key={w}>{w}</option>)}</select>
          <select value={doc} onChange={(e) => setDoc(e.target.value)}><option value="">All doctors</option>{doctorsOf(db).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
          <span className="evs-sub">Admitted from</span><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /><span className="evs-sub">to</span><input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          {filtered && <button type="button" className="ecl-ibtn" style={{ width: 34, height: 28 }} title="Clear filters" onClick={() => { setQ(''); setWard(''); setDoc(''); setPayer(''); setFrom(''); setTo(''); }}><Eraser size={15} /></button>}
        </span>
        <span className="flex gap-2" style={{ marginLeft: 'auto' }}><button type="button" className="ecl-ibtn evs-save" style={{ background: '#2e7d32' }} onClick={() => setForm('reg')} data-testid="ipd-list-register"><span>+ Patient Registration</span></button><button type="button" className="ecl-ibtn evs-save" onClick={() => setForm('adm')} data-testid="ipd-list-admit"><span>+ Patient Admission</span></button></span>
      </div>
      <Note msg={msg} testid="ipd-list" />
      <div style={{ overflowX: 'auto', padding: '8px 10px 12px' }}>
        <table className="evs-table" data-testid="ipd-list-table">
          <thead><tr>{['SN', 'Admission No.', 'Patient ID', 'Patient Name', 'Admission Date', 'Ward', 'Bed', 'Doctor', 'Status', 'Discharge Date', 'Action'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{list.map((a, i) => { const p = patientOf(db, a.patientId); const d = disOf(a); return (
            <tr key={a.id} data-adm={admissionNoOf(a)}>
              <td>{i + 1}</td><td><b>{admissionNoOf(a)}</b><div className="evs-sub">{a.admissionType}</div></td><td>{p?.uhid}</td>
              <td><Link href={`/front-office/profile/${a.patientId}`} className="evs-link" style={{ fontSize: 12, fontWeight: 600, textDecoration: 'none' }}>{fullName(p)}</Link><div className="evs-sub">{p?.gender} · {p?.phone}</div><ErBadge db={db} patientId={a.patientId} /></td>
              <td style={{ whiteSpace: 'nowrap' }}>{dateTimeOf(a.admittedAt)}</td><td>{a.wardName || '-'}</td><td><b>{a.bedNumber}</b></td>
              <td>{staffName(db, a.doctorId)}<div className="evs-sub">{deptName(db, a.departmentId)}</div></td>              <td><b style={{ color: statusColor(String(a.status)) }}>{a.status}</b>{d && <div className="evs-sub">{d.dischargeType}</div>}</td>
              <td style={{ whiteSpace: 'nowrap' }}>{d ? `${fmtD(d.dischargeDate)} ${d.dischargeTime || ''}` : a.dischargedAt ? dateTimeOf(a.dischargedAt) : '-'}</td>
              <td style={{ whiteSpace: 'nowrap' }}><span className="inline-flex items-center gap-1.5">
                <button type="button" className="ipd-ico" style={{ color: '#1b7fc7' }} onClick={() => setView(a)} title="View admission" aria-label="View admission" data-testid={`ipd-view-${admissionNoOf(a)}`}><Eye size={15} /></button>
                {a.status === 'Admitted' && <>
                  <button type="button" className="ipd-ico" style={{ color: '#5b4fc7' }} onClick={() => setEdit(a)} title="Edit admission" aria-label="Edit admission" data-testid={`ipd-edit-${admissionNoOf(a)}`}><Pencil size={14} /></button>
                  <Link href={`/ipd/bed-transfer?adm=${a.id}`} className="ecl-ibtn evs-save" style={{ height: 26, fontSize: 11.5 }} title="Move the patient to another bed" data-testid={`ipd-transfer-${admissionNoOf(a)}`}><ArrowLeftRight size={13} /><span>Bed Transfer</span></Link>
                  <Link href={`/ipd/discharge?adm=${a.id}`} className="ecl-ibtn evs-save" style={{ height: 26, fontSize: 11.5, background: '#c62828' }} title="Prepare and complete the discharge" data-testid={`ipd-discharge-${admissionNoOf(a)}`}><LogOut size={13} /><span>Discharge</span></Link></>}
              </span></td>
            </tr>); })}
            {!list.length && <tr><td colSpan={12} className="evs-none">{db.admissions.length ? 'No admission matches.' : 'No admission yet. Use Patient Admission.'}</td></tr>}</tbody>
        </table>
      </div>
      {form === 'reg' && <Dialog title="Patient Registration" onClose={() => setForm('')} testid="add-patient-dialog" width={1000}><PatientRegistrationPage /></Dialog>}
      {form === 'adm' && <Dialog title="Patient Admission" onClose={() => setForm('')} testid="ipd-admit-dialog" width={1100}><AdmissionPage onDone={(m) => { setForm(''); setToast(m); setTimeout(() => setToast(''), 6000); }} /></Dialog>}
      {toast && <div className="fixed top-20 right-6 z-[1000] max-w-md px-4 py-3 rounded-lg text-sm border shadow-xl bg-emerald-50 border-emerald-300 text-emerald-800" role="status" data-testid="adm-toast">✓ {toast} <button onClick={() => setToast('')} className="ml-2 underline text-xs">Dismiss</button></div>}
      {view && <AdmissionView a={view} onClose={() => setView(null)} />}
      {edit && <AdmissionEdit a={edit} onClose={() => setEdit(null)} onDone={(m) => { setEdit(null); setMsg({ t: m }); }} />}
    </IpdPage>
  );
}
