"use client";
/** Shared pieces of the OT and ICU screens (eClinic look, same Dialog / F / Btn as In-Patient Management). */
import React, { useState } from 'react';
import Link from 'next/link';
import { type Db, type Row } from '@/data/db';
import { doctorsOf, staffName } from '@/data/receptionActions';
import { todayStr, nowTime } from '@/data/slots';
import { ICU_TYPES, OT_PRIORITIES, createOtRequest, freeBeds, isIcuBed, moveIcuNow, otIcuCan, recommendIcu } from '@/data/otIcu';
import { admissionNoOf, allBeds, occupantOf } from '@/data/ipd';
import { Btn, Dialog, F, errText } from '@/features/ipd/parts';

export const nowLocal = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
export { todayStr, nowTime };

const TONES: Record<string, [string, string]> = {
  Requested: ['#fff4e0', '#b26a00'], Approved: ['#e6f0fb', '#0d59a0'], Scheduled: ['#e8eaf9', '#3a46b5'], 'In Progress': ['#fdeceb', '#b3261e'],
  Completed: ['#e6f5ec', '#1d7a43'], Cancelled: ['#eef0f3', '#6b7480'], Recommended: ['#fff4e0', '#b26a00'], Transferred: ['#e6f5ec', '#1d7a43'],
  Emergency: ['#fdeceb', '#b3261e'], Urgent: ['#fff4e0', '#b26a00'], Elective: ['#eef0f3', '#3a4a5c'], Routine: ['#eef0f3', '#3a4a5c'],
  Obtained: ['#e6f5ec', '#1d7a43'], Pending: ['#fff4e0', '#b26a00'], Refused: ['#fdeceb', '#b3261e'],
  'Pre-op Pending': ['#fff1dc', '#a65f00'], 'Ready for Surgery': ['#e3f4f4', '#0f7a7a'], Rejected: ['#fdeceb', '#b3261e'],
  Available: ['#e6f5ec', '#1d7a43'], Maintenance: ['#fff4e0', '#b26a00'], Inactive: ['#eef0f3', '#6b7480'], Reserved: ['#e8eaf9', '#3a46b5'], 'Out of Service': ['#fdeceb', '#b3261e'],
};
export const Badge = ({ v }: { v: string }) => { const [bg, c] = TONES[v] || ['#eef0f3', '#3a4a5c']; return <span style={{ background: bg, color: c, fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 10, whiteSpace: 'nowrap' }}>{v}</span>; };
export const dt = (iso?: string) => (iso ? new Date(iso).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-');

/** Doctor dropdown (Staff Master), the admission's doctor first and marked. */
export function DoctorSelect({ db, value, onChange, assignedId, testid, placeholder = 'Select doctor' }: { db: Db; value: string; onChange: (id: string) => void; assignedId?: string; testid: string; placeholder?: string }) {
  const docs = doctorsOf(db).slice().sort((x, y) => (x.id === assignedId ? -1 : y.id === assignedId ? 1 : String(x.name).localeCompare(String(y.name))));
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} data-testid={testid}>
      <option value="">{placeholder}</option>
      {value && !docs.some((d) => d.id === value) && <option value={value}>{staffName(db, value)}</option>}
      {docs.map((d) => <option key={d.id} value={d.id}>{d.name}{d.id === assignedId ? ' (assigned)' : ''}{d.specialization ? ` · ${d.specialization}` : ''}</option>)}
    </select>
  );
}

/** Free beds of one kind (ICU or ward), grouped by ward, with the count available. */
export function FreeBedSelect({ db, icu, value, onChange, testid }: { db: Db; icu: boolean; value: string; onChange: (id: string) => void; testid: string }) {
  const list = freeBeds(db, icu);
  const wards = [...new Set(list.map((i) => i.ward?.name || 'Other'))];
  return (
    <>
      <select value={value} onChange={(e) => onChange(e.target.value)} data-testid={testid}>
        <option value="">{list.length ? `Select ${icu ? 'ICU' : 'ward'} bed (${list.length} free)` : `No free ${icu ? 'ICU' : 'ward'} bed`}</option>
        {wards.map((w) => <optgroup key={w} label={`${w} (${list.filter((i) => (i.ward?.name || 'Other') === w).length} free)`}>
          {list.filter((i) => (i.ward?.name || 'Other') === w).map((i) => <option key={i.bed.id} value={i.bed.id}>{i.bed.bedNumber} · {i.category} · Rs. {i.price}/day{i.bed.status === 'Reserved' ? ` · RESERVED ${i.bed.reservedFor || ''}` : ''}</option>)}
        </optgroup>)}
      </select>
      {!list.length && <NoFreeBedNote db={db} icu={icu} />}
    </>
  );
}

/** Why no bed is offered: the beds of that kind by status (a bed left by a transfer stays in Cleaning until marked Available). */
function NoFreeBedNote({ db, icu }: { db: Db; icu: boolean }) {
  const mine = allBeds(db).filter((i) => isIcuBed(db, i.bed.id) === icu);
  const by: Record<string, string[]> = {};
  for (const i of mine) { const s = occupantOf(db, i.bed.id) ? 'Occupied' : String(i.bed.status || 'Unknown'); (by[s] = by[s] || []).push(String(i.bed.bedNumber)); }
  const kind = icu ? 'ICU' : 'ward (non-ICU)';
  return (
    <div className="evs-sub" style={{ color: '#b3261e', marginTop: 3 }} data-testid="no-free-bed">
      {mine.length
        ? <>No free {kind} bed. {kind} beds: {mine.length} - {Object.entries(by).map(([s, b]) => `${s} ${b.length}${s !== 'Occupied' ? ` (${b.slice(0, 4).join(', ')}${b.length > 4 ? '...' : ''})` : ''}`).join(', ')}.
          {by.Cleaning?.length ? <> Mark the cleaned bed Available: <Link href="/ipd/bed-status" className="evs-link" data-testid="no-free-bed-link">open Bed Status</Link> › click the bed › &quot;Cleaned - mark Available&quot;, then come back here.</> : ' Free a bed or add one in Hospital Admin › Ward & Room / Bed Management.'}</>
        : <>No {kind} bed exists. Add one in Hospital Admin › Ward &amp; Room / Bed Management{icu ? ' (ward type ICU)' : ' (a non-ICU ward)'}.</>}
    </div>
  );
}

const Bar = ({ children }: { children: React.ReactNode }) => <div className="evs-approve" style={{ justifyContent: 'flex-end', gap: 8 }}>{children}</div>;
export { Bar };

/** Doctor: request a procedure in OT for this admission (patient and admission are filled in). */
export function OtRequestDialog({ db, a, user, onClose, onDone }: { db: Db; a: Row; user: any; onClose: () => void; onDone: (m: string) => void }) {
  const [f, setF] = useState({ doctorId: String(a.doctorId || ''), procedure: '', reason: '', priority: 'Routine', plannedDate: todayStr(), instructions: '' });
  const [err, setErr] = useState('');
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  const save = () => { setErr(''); try { const r = createOtRequest({ admissionId: a.id, ...f }, user); onDone(`OT request ${r.otNo} sent to Reception for OT scheduling.`); onClose(); } catch (e) { setErr(errText(e)); } };
  return (
    <Dialog title="OT Request" onClose={onClose} testid="otreq" width={780}>
      <div className="evs-info" style={{ justifyContent: 'flex-start', margin: '-12px -16px 12px', gap: 22 }}><span>IPD No.: <b>{admissionNoOf(a)}</b></span><span>Bed: <b>{a.wardName} · {a.bedNumber}</b></span><span>Diagnosis: <b>{a.diagnosis || '-'}</b></span></div>
      {err && <p className="evs-note bad" role="alert" style={{ margin: '0 0 10px' }} data-testid="otreq-error">{err}</p>}
      <div className="evs-grid2">
        <F label="Doctor" req><DoctorSelect db={db} value={f.doctorId} onChange={(v) => setF((x) => ({ ...x, doctorId: v }))} assignedId={a.doctorId} testid="otreq-doctor" /></F>
        <F label="Priority" req><select value={f.priority} onChange={set('priority')} data-testid="otreq-priority">{OT_PRIORITIES.map((p) => <option key={p}>{p}</option>)}</select></F>
        <F label="Procedure" req wide><input value={f.procedure} onChange={set('procedure')} placeholder="e.g. Laparoscopic appendectomy" data-testid="otreq-procedure" /></F>
        <F label="Reason / Indication" req wide><input value={f.reason} onChange={set('reason')} placeholder="e.g. Acute appendicitis" data-testid="otreq-reason" /></F>
        <F label="Planned Date" req><input type="date" value={f.plannedDate} min={todayStr()} onChange={set('plannedDate')} data-testid="otreq-date" /></F><span />
        <F label="Special Instructions" wide><textarea rows={2} value={f.instructions} onChange={set('instructions')} placeholder="Blood to be arranged, implants needed, anaesthesia notes" data-testid="otreq-instructions" /></F>
      </div>
      <Bar><Btn color="#6b7480" onClick={onClose}><span>Cancel</span></Btn><Btn onClick={save} testid="otreq-save"><span>Send OT Request</span></Btn></Bar>
    </Dialog>
  );
}

/** Doctor: move to ICU (type + reason) or from ICU back to a ward. When the login can do Bed Transfer and a bed is free,
 *  the bed is allocated in this same form (existing Bed Transfer, same admission). Otherwise the request waits for a bed. */
export function IcuRecommendDialog({ db, a, direction, user, onClose, onDone }: { db: Db; a: Row; direction: 'To ICU' | 'To Ward'; user: any; onClose: () => void; onDone: (m: string) => void }) {
  const toIcu = direction === 'To ICU';
  const [f, setF] = useState({ doctorId: String(a.doctorId || ''), icuType: 'ICU', reason: '', priority: toIcu ? 'Urgent' : 'Routine' });
  const [bed, setBed] = useState(''); const [date, setDate] = useState(todayStr()); const [time, setTime] = useState(nowTime());
  const [err, setErr] = useState('');
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  const free = freeBeds(db, toIcu).length;
  const allocate = otIcuCan.transfer(user) && free > 0;
  const place = toIcu ? 'ICU' : 'ward';
  const save = () => {
    setErr('');
    try {
      if (allocate) { const r = moveIcuNow({ admissionId: a.id, direction, ...f }, bed, date, time, user); onDone(`${r.reqNo}: moved to ${r.toText}. Same IPD admission; the bed charge continues on the same bill.`); }
      else { const r = recommendIcu({ admissionId: a.id, direction, ...f }, user); onDone(`${r.reqNo}: ${place} transfer request sent to Reception for bed allocation.${free ? '' : ` No free ${place} bed now; Reception will allocate one when it is free.`}`); }
      onClose();
    } catch (e) { setErr(errText(e)); }
  };
  return (
    <Dialog title={allocate ? (toIcu ? 'Transfer Patient to ICU' : 'Transfer Patient from ICU to Ward') : (toIcu ? 'ICU Transfer Request to Reception' : 'Ward Transfer Request to Reception')} onClose={onClose} testid="icurec" width={760}>
      <div className="evs-info" style={{ justifyContent: 'flex-start', margin: '-12px -16px 12px', gap: 22 }}><span>IPD No.: <b>{admissionNoOf(a)}</b></span><span>Current bed: <b>{a.wardName} · {a.bedNumber}</b></span><span style={{ color: free ? '#1d7a43' : '#b3261e' }}>Free {place} beds: <b>{free}</b></span></div>
      {err && <p className="evs-note bad" role="alert" style={{ margin: '0 0 10px' }} data-testid="icurec-error">{err}</p>}
      <div className="evs-grid2">
        <F label="Doctor" req><DoctorSelect db={db} value={f.doctorId} onChange={(v) => setF((x) => ({ ...x, doctorId: v }))} assignedId={a.doctorId} testid="icurec-doctor" /></F>
        {toIcu ? <F label="ICU Type" req><select value={f.icuType} onChange={set('icuType')} data-testid="icurec-type">{ICU_TYPES.map((t) => <option key={t}>{t}</option>)}</select></F> : <span />}
        <F label="Priority" req><select value={f.priority} onChange={set('priority')} data-testid="icurec-priority">{['Routine', 'Urgent', 'Emergency'].map((p) => <option key={p}>{p}</option>)}</select></F><span />
        <F label="Reason" req wide><input value={f.reason} onChange={set('reason')} placeholder={toIcu ? 'e.g. Falling SpO2, needs ventilator support' : 'e.g. Haemodynamically stable for 24 h'} data-testid="icurec-reason" /></F>
        {allocate && <>
          <F label={toIcu ? 'ICU Bed' : 'Ward Bed'} req wide><FreeBedSelect db={db} icu={toIcu} value={bed} onChange={setBed} testid="icurec-bed" /></F>
          <F label="Transfer Date" req><input type="date" value={date} max={todayStr()} onChange={(e) => setDate(e.target.value)} data-testid="icurec-date" /></F>
          <F label="Time" req><input type="time" value={time} onChange={(e) => setTime(e.target.value)} data-testid="icurec-time" /></F>
        </>}
      </div>
      {!allocate && <p className="evs-note" style={{ margin: '10px 0 0', background: '#fff4e5', borderColor: '#f0c27a', color: '#8a4b00' }} data-testid="icurec-wait">
        {free ? `The request goes to Reception, who allocate the ${place} bed (Bed Transfer, same IPD admission).` : `All ${place} beds are occupied. The request goes to Reception and waits until a bed is free.`}</p>}
      <Bar><Btn color="#6b7480" onClick={onClose}><span>Cancel</span></Btn><Btn onClick={save} testid="icurec-save"><span>{allocate ? 'Allocate Bed & Transfer' : 'Send Request to Reception'}</span></Btn></Bar>
    </Dialog>
  );
}