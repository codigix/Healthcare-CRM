"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowLeftRight } from 'lucide-react';
import { useDb } from '@/data/db';
import { fullName, patientOf } from '@/data/receptionActions';
import { admissionNoOf, bedInfo, bedTransfer, billingCategories, nowParts } from '@/data/ipd';
import { useMounted } from '@/features/admin/ui';
import BedStatusPage from './BedStatusPage';
import { AdmissionCard, AdmissionPicker, BedPicker, Btn, F, IpdPage, Note, Section, Stat, errText, useIpdUser } from './parts';

const TABS: [string, string][] = [['move', 'BED TRANSFER'], ['beds', 'BED STATUS']];

export default function BedTransferPage() {
  const db = useDb(); const mounted = useMounted(); const user = useIpdUser(); const sp = useSearchParams();
  const [tab, setTab] = useState('move');
  const [admId, setAdmId] = useState(sp.get('adm') || '');
  const [f, setF] = useState(() => ({ ...nowParts(), toBedId: '', billingCategory: '', reason: '' }));
  const [msg, setMsg] = useState<{ t: string; bad?: boolean } | null>(null);
  const [k, setK] = useState(0); // remounts the bed picker after a transfer
  if (!mounted) return <div className="evs"><p className="evs-hint">Loading...</p></div>;
  const choose = (id: string) => { setAdmId(id); setMsg(null); setF((x) => ({ ...x, toBedId: '', billingCategory: '' })); setK((n) => n + 1); };
  if (tab === 'beds') return <BedStatusPage tabs={TABS} onTab={setTab} onTransfer={(id) => { choose(id); setTab('move'); }} />;
  const a = db.admissions.find((x) => x.id === admId && x.status === 'Admitted');
  const set = (key: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((x) => ({ ...x, [key]: e.target.value }));
  const save = () => {
    setMsg(null);
    try {
      const r = bedTransfer({ admissionId: admId, toBedId: f.toBedId, transferDate: f.date, transferTime: f.time, billingCategory: f.billingCategory || a?.billingCategory || billingCategories(db)[0], reason: f.reason }, user);
      setMsg({ t: `${admissionNoOf(a)} moved: ${r.fromText} -> ${r.toText}. The old bed is sent for cleaning.` });
      setF({ ...nowParts(), toBedId: '', billingCategory: '', reason: '' }); setK((n) => n + 1);
    } catch (e) { setMsg({ t: errText(e), bad: true }); }
  };
  const hist = db.transfers.filter((t) => t.transferType === 'Bed transfer' && (!a || t.admissionId === a.id)).sort((x, y) => String(y.at || y.createdAt).localeCompare(String(x.at || x.createdAt))).slice(0, a ? 100 : 15);
  const dest = bedInfo(db, f.toBedId);
  return (
    <IpdPage title="Bed Transfer" testid="ipd-transfer" tabs={TABS} tab={tab} onTab={setTab} info={<><Stat label="Admitted" value={db.admissions.filter((x) => x.status === 'Admitted').length} color="#d98a3a" /><Stat label="Free beds" value={db.beds.filter((b) => b.status === 'Available').length} color="#1d7a43" /><Stat label="Transfers today" value={db.transfers.filter((t) => t.transferType === 'Bed transfer' && t.transferDate === nowParts().date).length} color="#1e9bea" /></>}>
      <div className="evs-bar" style={{ gap: 8 }}>
        <span className="flex items-center gap-2"><b>Admission No. <span style={{ color: '#c62828' }}>*</span></b><AdmissionPicker db={db} value={admId} onChange={choose} status="Admitted" testid="tr-adm" /></span>
        <Link href="/ipd/patients" className="evs-link">Admitted list</Link>
      </div>
      <Note msg={msg} testid="tr" />
      <div className="evs-panel" style={{ paddingTop: 10 }}>
        {!a ? <p className="evs-hint" data-testid="tr-empty">Search the admission number or patient to move the patient to another bed.</p> : <>
          <AdmissionCard db={db} a={a} />
          <Section title="Bed Transfer To">
            <div className="evs-grid3">
              <F label="Transfer Date" req><input type="date" value={f.date} max={nowParts().date} onChange={set('date')} data-testid="tr-date" /></F>
              <F label="Time" req><input type="time" value={f.time} onChange={set('time')} data-testid="tr-time" /></F>
              <F label="Billing Category" req><select value={f.billingCategory || a.billingCategory || billingCategories(db)[0]} onChange={set('billingCategory')} data-testid="tr-billing">{billingCategories(db).map((c) => <option key={c}>{c}</option>)}</select></F>
            </div>
            <BedPicker key={k} db={db} value={f.toBedId} onChange={(id) => setF((x) => ({ ...x, toBedId: id }))} exclude={a.bedId} testid="tr-bed" />
            <F label="Reason" req wide><input value={f.reason} onChange={set('reason')} placeholder="e.g. Shifted to ICU for close monitoring" data-testid="tr-reason" /></F>
            {dest && <p className="evs-note" style={{ margin: '4px 0 8px' }}>From <b>{a.bedNumber}</b> ({a.wardName}) to <b>{dest.bed.bedNumber}</b> ({dest.ward?.name}, {dest.category}, Rs. {dest.price}/day). Both beds are updated together; the old bed goes to Cleaning.</p>}
            <div className="flex justify-end"><Btn onClick={save} testid="tr-save"><ArrowLeftRight size={14} /><span>Transfer bed</span></Btn></div>
          </Section>
        </>}
        <Section title={a ? `Transfer history of ${admissionNoOf(a)}` : 'Recent bed transfers'}>
          <table className="evs-table" data-testid="tr-history"><thead><tr>{['Date', 'Admission', 'Patient', 'From', 'To', 'Billing', 'Reason', 'By'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>{hist.map((t) => { const ad = db.admissions.find((x) => x.id === t.admissionId); return <tr key={t.id}><td style={{ whiteSpace: 'nowrap' }}>{t.transferDate} {t.transferTime}</td><td>{admissionNoOf(ad)}</td><td>{fullName(patientOf(db, t.patientId))}</td><td>{t.fromText}</td><td>{t.toText}</td><td>{t.billingTo || '-'}</td><td>{t.reason}</td><td>{t.by || '-'}</td></tr>; })}
              {!hist.length && <tr><td colSpan={8} className="evs-none">No bed transfer yet.</td></tr>}</tbody></table>
        </Section>
      </div>
    </IpdPage>
  );
}
