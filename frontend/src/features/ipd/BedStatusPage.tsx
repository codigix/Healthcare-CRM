"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import { BedDouble } from 'lucide-react';
import { useDb } from '@/data/db';
import { dateTimeOf, fullName, patientOf, staffName } from '@/data/receptionActions';
import { BED_STATES, admissionNoOf, allBeds, bedInfo, losDays, occupantOf, setBedStatus, type BedInfo } from '@/data/ipd';
import { useMounted } from '@/features/admin/ui';
import { Btn, Dialog, F, IpdPage, Note, errText, useIpdUser } from './parts';

export const BED_COLORS: Record<string, { bg: string; fg: string; head: string }> = {
  Available: { bg: '#e9f7ee', fg: '#1d7a43', head: '#2e9d5b' }, Occupied: { bg: '#fdeceb', fg: '#b3261e', head: '#d9443a' },
  Reserved: { bg: '#fff6e5', fg: '#9a5a17', head: '#d98a3a' }, Cleaning: { bg: '#e8f2fd', fg: '#1b6fb0', head: '#2b9af3' }, Maintenance: { bg: '#eef0f3', fg: '#5b6470', head: '#7a8592' },
};
const stateOf = (db: ReturnType<typeof useDb>, i: BedInfo) => (occupantOf(db, i.bed.id) ? 'Occupied' : String(i.bed.status || 'Available'));

function BedDialog({ bedId, onClose, onMsg, onAdmitHere, onTransfer }: { bedId: string; onClose: () => void; onMsg: (m: { t: string; bad?: boolean }) => void; onAdmitHere?: (bedId: string) => void; onTransfer?: (admissionId: string) => void }) {
  const db = useDb(); const user = useIpdUser(); const i = bedInfo(db, bedId)!; const occ = occupantOf(db, bedId); const st = stateOf(db, i);
  const [note, setNote] = useState(''); const [err, setErr] = useState('');
  const go = (s: string) => { setErr(''); try { setBedStatus(bedId, s, note, user); onMsg({ t: `Bed ${i.bed.bedNumber} is now ${s}.` }); onClose(); } catch (e) { setErr(errText(e)); } };
  const p = occ ? patientOf(db, occ.patientId) : undefined;
  return (
    <Dialog title={`Bed ${i.bed.bedNumber} · ${st}`} onClose={onClose} testid="bed-dialog" width={620}>
      {err && <p className="evs-note bad" role="alert" data-testid="bed-dialog-error">{err}</p>}
      <p style={{ fontSize: 12.5, marginBottom: 8 }}>{i.building?.name} · {i.floor?.name} · {i.ward?.name} · room {i.room?.roomNumber} · {i.category} · Rs. {i.price}/day</p>
      {occ ? <>
        <div className="evs-note" data-testid="bed-dialog-occupant"><b>{fullName(p)}</b> ({p?.uhid}) · {admissionNoOf(occ)} · admitted {dateTimeOf(occ.admittedAt)} ({losDays(occ)} day(s)) · {staffName(db, occ.doctorId)}</div>
        <div className="flex gap-3" style={{ marginTop: 10 }}><Link className="evs-link" href={`/ipd/patients?open=${occ.id}`}>View admission</Link>{onTransfer ? <button type="button" className="evs-link" onClick={() => onTransfer(occ.id)} data-testid="bed-dialog-transfer">Bed transfer</button> : <Link className="evs-link" href={`/ipd/bed-transfer?adm=${occ.id}`}>Bed transfer</Link>}<Link className="evs-link" style={{ color: '#c62828' }} href={`/ipd/discharge?adm=${occ.id}`}>Discharge</Link></div>
        <p className="evs-sub" style={{ marginTop: 8 }}>An occupied bed changes only through transfer or discharge.</p>
      </> : <>
        {i.bed.statusNote && <p className="evs-sub">Last note: {i.bed.statusNote}{i.bed.statusAt ? ` (${dateTimeOf(i.bed.statusAt)})` : ''}</p>}
        <F label="Note / reserved for"><input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Reserved for whom, or the maintenance reason" data-testid="bed-note" /></F>
        <div className="flex flex-wrap gap-2 justify-end">
          {(['Available', 'Reserved', 'Cleaning', 'Maintenance'] as const).filter((s) => s !== st).map((s) => <Btn key={s} small color={BED_COLORS[s].head} onClick={() => go(s)} testid={`bed-set-${s}`}><span>{s === 'Available' ? (st === 'Cleaning' ? 'Cleaned - mark Available' : 'Mark Available') : `Mark ${s}`}</span></Btn>)}
          {['Available', 'Reserved'].includes(st) && (onAdmitHere
            ? <button type="button" onClick={() => onAdmitHere(bedId)} className="ecl-ibtn evs-save" style={{ height: 26, fontSize: 11.5 }} data-testid="bed-admit-here">Select this bed</button>
            : <Link href={`/ipd/admission?bed=${bedId}`} className="ecl-ibtn evs-save" style={{ height: 26, fontSize: 11.5 }} data-testid="bed-admit-here">Admit here</Link>)}
        </div>
      </>}
    </Dialog>
  );
}

/** Its own page, the bed map of the admission form (onAdmitHere), and the Bed Status tab of Bed Transfer (tabs, onTab, onTransfer). */
export default function BedStatusPage({ onAdmitHere, tabs, onTab, onTransfer }: { onAdmitHere?: (bedId: string) => void; tabs?: [string, string][]; onTab?: (k: string) => void; onTransfer?: (admissionId: string) => void } = {}) {
  const db = useDb(); const mounted = useMounted();
  const [on, setOn] = useState<'Ward' | 'Floor'>('Ward'); const [pick, setPick] = useState(''); const [st, setSt] = useState('');
  const [open, setOpen] = useState(''); const [msg, setMsg] = useState<{ t: string; bad?: boolean } | null>(null);
  if (!mounted) return <div className="evs"><p className="evs-hint">Loading...</p></div>;
  const beds = allBeds(db);
  const counts = Object.fromEntries(BED_STATES.map((s) => [s, beds.filter((i) => stateOf(db, i) === s).length]));
  const choices = on === 'Ward' ? [...new Map(beds.filter((i) => i.ward).map((i) => [i.ward!.id, `${i.ward!.name} (${i.floor?.name || ''})`])).entries()] : [...new Map(beds.filter((i) => i.floor).map((i) => [i.floor!.id, `${i.floor!.name}${i.building ? ` · ${i.building.name}` : ''}`])).entries()];
  const shown = beds.filter((i) => (!pick || (on === 'Ward' ? i.ward?.id === pick : i.floor?.id === pick)) && (!st || stateOf(db, i) === st));
  // group floor -> ward, like the reference screen
  const groups = new Map<string, { floor: string; ward: string; type: string; beds: BedInfo[] }>();
  for (const i of shown) { const k = `${i.floor?.floorNumber ?? 99}|${i.floor?.id}|${i.ward?.id}`; if (!groups.has(k)) groups.set(k, { floor: i.floor?.name || '-', ward: i.ward?.name || '-', type: i.ward?.wardType || '', beds: [] }); groups.get(k)!.beds.push(i); }
  const ordered = [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true })).map(([, g]) => ({ ...g, beds: g.beds.sort((x, y) => String(x.bed.bedNumber).localeCompare(String(y.bed.bedNumber), undefined, { numeric: true })) }));
  const occ = counts.Occupied; const pct = beds.length ? Math.round((occ / beds.length) * 100) : 0;
  return (
    <IpdPage title="Bed Status" testid="ipd-beds" tabs={tabs} tab="beds" onTab={onTab} info={<>{BED_STATES.map((s) => <button key={s} type="button" onClick={() => setSt(st === s ? '' : s)} style={{ borderLeft: `4px solid ${BED_COLORS[s].head}`, paddingLeft: 8, fontWeight: st === s ? 700 : 400 }} data-testid={`beds-count-${s}`}>{s}: <b>{counts[s]}</b></button>)}<span style={{ borderLeft: '4px solid #0d3b6e', paddingLeft: 8 }}>Occupancy: <b>{pct}%</b></span></>}>
      <div className="evs-bar" style={{ gap: 8, flexWrap: 'wrap' }}>
        <span className="flex items-center gap-2"><b>Search On <span style={{ color: '#c62828' }}>*</span></b>
          <select value={on} onChange={(e) => { setOn(e.target.value as 'Ward' | 'Floor'); setPick(''); }} data-testid="beds-on"><option>Ward</option><option>Floor</option></select>
          <b style={{ marginLeft: 10 }}>{on}</b><select value={pick} onChange={(e) => setPick(e.target.value)} style={{ minWidth: 240 }} data-testid="beds-pick"><option value="">All {on === 'Ward' ? 'wards' : 'floors'}</option>{choices.map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select>
          {st && <button type="button" className="evs-link" onClick={() => setSt('')}>show all statuses</button>}
        </span>
        <span className="evs-sub">Click a bed to change its status or open the patient.</span>
      </div>
      <Note msg={msg} testid="beds" />
      <div style={{ padding: '6px 14px 18px' }} data-testid="beds-map">
        {ordered.map((g) => (
          <div key={`${g.floor}-${g.ward}`} style={{ marginBottom: 14 }}>
            <p style={{ fontSize: 12, color: '#2f3b49', lineHeight: 1.4 }}><b>Floor :</b> {g.floor}<br /><b>Ward :</b> {g.ward} {g.type && <span className="evs-sub">({g.type})</span>} <span className="evs-sub">· {g.beds.filter((i) => stateOf(db, i) === 'Available').length} free of {g.beds.length}</span></p>
            <div className="flex flex-wrap gap-2" style={{ marginTop: 6 }}>
              {g.beds.map((i) => { const s = stateOf(db, i); const c = BED_COLORS[s] || BED_COLORS.Maintenance; const o = occupantOf(db, i.bed.id); const p = o ? patientOf(db, o.patientId) : undefined; return (
                <button key={i.bed.id} type="button" onClick={() => setOpen(i.bed.id)} data-bed={i.bed.bedNumber} data-state={s}
                  title={o ? `${fullName(p)} · ${admissionNoOf(o)}` : `${s}${i.bed.reservedFor ? `: ${i.bed.reservedFor}` : ''}`}
                  style={{ width: 118, border: `1px solid ${c.head}`, background: c.bg, boxShadow: '0 1px 2px rgba(0,0,0,.12)', textAlign: 'center' }}>
                  <div style={{ background: c.head, color: '#fff', fontSize: 11, fontWeight: 700, padding: '2px 0' }}>{i.bed.bedNumber}</div>
                  <BedDouble size={26} style={{ margin: '4px auto 0', color: c.fg }} />
                  <div style={{ fontSize: 10, color: c.fg, padding: '0 4px 4px', minHeight: 26, lineHeight: 1.25 }}>{o ? <><b>{fullName(p).replace(/^(Mr\.|Ms\.|Mrs\.|Dr\.|Baby|Master)\s/, '')}</b><br />{admissionNoOf(o)}</> : s === 'Reserved' ? <>Reserved<br />{i.bed.reservedFor}</> : s}</div>
                </button>); })}
            </div>
          </div>
        ))}
        {!ordered.length && <p className="evs-hint">{beds.length ? 'No bed matches.' : 'No beds are set up. Add wards, rooms and beds in Hospital Administration.'}</p>}
      </div>
      {open && <BedDialog bedId={open} onClose={() => setOpen('')} onMsg={setMsg} onAdmitHere={onAdmitHere} onTransfer={onTransfer} />}
    </IpdPage>
  );
}
