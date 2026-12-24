"use client";
/**
 * ICU Patient List (ICU & Critical Care > ICU Patients): admitted patients who are in an ICU bed now, the doctors'
 * transfer recommendations (to ICU / back to a ward, done with the existing Bed Transfer) and the ICU stay history.
 * Nurses chart vitals, observations and nursing care; doctors chart rounds and treatment; ICU service charges go to the same IPD bill.
 */
import React, { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Search } from 'lucide-react';
import { getDb, useDb, type Row } from '@/data/db';
import { fullName, patientOf, staffName } from '@/data/receptionActions';
import { tariffPrice } from '@/data/finance/engine';
import { admissionNoOf, bedText } from '@/data/ipd';
import {
  ICU_NOTE_KINDS, addIcuCharge, addIcuNote, cancelIcuRequest, emptyVitals, executeIcuTransfer, icuChargesOf, icuNotesOf, icuPatients, icuSince, icuStays,
  icuTypeOf, isBilled, isIcuBed, freeBeds, otIcuCan, removeIcuCharge, vitalsText, type IcuVitals,
} from '@/data/otIcu';
import { useMounted } from '@/features/admin/ui';
import { ErBadge } from '@/features/common/ErBadge';
import { Btn, Dialog, F, IpdPage, Note, Stat, errText, money, useIpdUser } from '@/features/ipd/parts';
import { Badge, Bar, DoctorSelect, FreeBedSelect, IcuRecommendDialog, dt, nowLocal, nowTime, todayStr } from './parts';

// calendar-day count, same rule as the bed charges (23 Dec + 24 Dec = Day 2)
const daysSince = (iso: string) => Math.max(1, Math.round((new Date(`${new Date().toLocaleDateString('en-CA')}T00:00:00`).getTime() - new Date(`${new Date(iso).toLocaleDateString('en-CA')}T00:00:00`).getTime()) / 86400000) + 1);

export default function IcuPatientsPage() {
  const db = useDb(); const mounted = useMounted(); const user = useIpdUser();
  const [tab, setTab] = useState('icu'); const [q, setQ] = useState('');
  const [msg, setMsg] = useState<{ t: string; bad?: boolean } | null>(null);
  const [open, setOpen] = useState<{ kind: 'chart' | 'charge' | 'transfer' | 'cancel' | 'toWard' | 'addIcu'; id: string } | null>(null);
  const reqs = useMemo(() => db.icuRequests.slice().sort((a, b) => String(b.requestedAt).localeCompare(String(a.requestedAt))), [db.icuRequests]);
  if (!mounted) return <div className="evs"><p className="evs-hint">Loading...</p></div>;
  const inIcu = icuPatients(db);
  const pending = reqs.filter((r) => r.status === 'Recommended');
  // ICU needed for a not-yet-admitted Emergency patient: the doctor's admission request (Emergency Queue). Reception admits it straight to an ICU bed.
  // shown while Pending, and once Accepted until the patient is actually admitted
  const admittedSince = (r: Row) => db.admissions.some((a) => a.patientId === r.patientId && String(a.admittedAt || '') >= String(r.requestedAt || ''));
  const erIcu = db.ipdAdmissionRequests.filter((r) => (r.status === 'Pending' || (r.status === 'Accepted' && !admittedSince(r))) && r.urgency === 'Emergency' && /bed needed/.test(String(r.notes || '')));
  const history = db.admissions.filter((a) => icuStays(db, a).length > 0).sort((a, b) => String(icuStays(db, b).pop()?.from).localeCompare(String(icuStays(db, a).pop()?.from)));
  const icuFree = freeBeds(db, true).length; const icuTotal = db.beds.filter((b) => isIcuBed(db, b.id)).length;
  const n = q.trim().toLowerCase();
  const hit = (a?: Row) => { if (!a) return false; const p = patientOf(db, a.patientId); return !n || `${admissionNoOf(a)} ${fullName(p)} ${p?.uhid || ''} ${a.bedNumber} ${a.wardName} ${staffName(db, a.doctorId)}`.toLowerCase().includes(n); };
  const done = (t: string) => { setMsg({ t }); setOpen(null); };
  const go = (kind: NonNullable<typeof open>['kind'], id: string) => { setMsg(null); setOpen({ kind, id }); };
  const erShown = erIcu.filter((r) => { const p = patientOf(db, r.patientId); return !n || `${fullName(p)} ${p?.uhid || ''} ${staffName(db, r.doctorId)} ${r.provisionalDiagnosis}`.toLowerCase().includes(n); });
  const pat = (a: Row) => { const p = patientOf(db, a.patientId); return <><Link href={`/front-office/profile/${a.patientId}?tab=otIcu&from=${encodeURIComponent('/ot/icu/icu-patients')}`} className="evs-link" style={{ fontSize: 12 }}>{fullName(p) || '-'}</Link><div className="evs-sub">{p?.uhid} · {p?.gender}</div><ErBadge db={db} patientId={a.patientId} /></>; };

  return (
    <IpdPage title="ICU Patients" testid="icu" tab={tab} onTab={setTab}
      tabs={[['icu', `IN ICU (${inIcu.length})`], ['req', `TRANSFER REQUESTS (${pending.length + erIcu.length})`], ['hist', `ICU HISTORY (${history.length})`]]}
      info={<><Stat label="ICU beds" value={icuTotal} color="#1b7fc7" /><Stat label="Occupied" value={icuTotal - icuFree} color="#d98a3a" /><Stat label="Free" value={icuFree} color="#2e9d57" /></>}>
      <div className="evs-bar"><span className="relative"><Search size={13} style={{ position: 'absolute', left: 7, top: 8, color: '#7a8592' }} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Patient, IPD no., bed, doctor" style={{ paddingLeft: 24, width: 300 }} data-testid="icu-q" /></span>
        {otIcuCan.request(user) && <span style={{ marginLeft: 'auto' }}><Btn color="#b3261e" onClick={() => go('addIcu', '')} testid="icu-add"><span>+ Request ICU Transfer</span></Btn></span>}</div>
      <Note msg={msg} testid="icu" />
      <div style={{ overflowX: 'auto', padding: '8px 14px 14px' }}>
        {(tab === 'icu' || tab === 'req') && erIcu.length > 0 && <div className="evs-note" style={{ margin: '0 0 10px', background: '#fdecea', borderColor: '#e57373', color: '#8e1b1b', borderLeft: '5px solid #c62828' }} data-testid="icu-er-waiting">
          <b>🚨 Emergency ICU requests · waiting for admission</b>
          {erIcu.map((r) => { const p = patientOf(db, r.patientId); return (
            <div key={r.id} className="flex items-center gap-2 flex-wrap" style={{ marginTop: 6 }}>
              <span><b>{fullName(p)}</b> ({p?.uhid}) · {r.provisionalDiagnosis} · {String(r.notes).replace(/^From Emergency /, '')} · {staffName(db, r.doctorId) || '-'} · by {r.requestedBy}{r.status === 'Accepted' ? ' · ACCEPTED, admit now' : ''}</span>
              <Link href="/ipd/admission-requests" className="evs-link" style={{ fontWeight: 700 }} data-testid={`icu-er-open-${r.id}`}>Process in Admission Requests → admit to an ICU bed</Link>
            </div>); })}
        </div>}
        {tab === 'icu' && pending.filter((r) => r.direction === 'To ICU').length > 0 && <div className="evs-note" style={{ margin: '0 0 10px', background: '#fff4e5', borderColor: '#f0c27a', color: '#8a4b00' }} data-testid="icu-waiting">
          <b>Waiting for ICU bed:</b>
          {pending.filter((r) => r.direction === 'To ICU').map((r) => { const a = db.admissions.find((x) => x.id === r.admissionId); return (
            <div key={r.id} className="flex items-center gap-2" style={{ marginTop: 6 }}>
              <span><b>{fullName(patientOf(db, a?.patientId))}</b> · {r.admissionNo} · {r.fromText} → {r.icuType} ({r.priority}) · {r.reqNo}</span>
              {otIcuCan.transfer(user) ? <Btn small onClick={() => go('transfer', r.id)} testid={`icu-wait-move-${r.reqNo}`}><span>Allocate ICU Bed</span></Btn> : <span className="evs-sub">Waiting for Reception to allocate the bed.</span>}
            </div>); })}
        </div>}
        {tab === 'icu' && <table className="evs-table" data-testid="icu-table">
          <thead><tr>{['SN', 'Bed', 'Patient', 'IPD No.', 'ICU Type', 'In ICU since', 'Doctor', 'Latest vitals', 'Action'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>
            {inIcu.filter(hit).map((a, i) => { const since = icuSince(db, a); const v = icuNotesOf(db, a.id).find((x) => x.kind === 'Vitals'); const out = pending.find((r) => r.admissionId === a.id); return (
              <tr key={a.id} data-testid={`icu-row-${admissionNoOf(a)}`}>
                <td>{i + 1}</td><td><b>{a.bedNumber}</b><div className="evs-sub">{a.wardName}</div></td><td>{pat(a)}</td><td><b>{admissionNoOf(a)}</b><div className="evs-sub">{a.diagnosis}</div></td>
                <td><Badge v={icuTypeOf(db, a)} /></td><td style={{ whiteSpace: 'nowrap' }}>{dt(since)}<div className="evs-sub">Day {daysSince(since)}</div></td>
                <td>{staffName(db, a.doctorId)}</td>
                <td>{v ? <>{vitalsText(v.vitals)}<div className="evs-sub">{dt(v.at)}</div></> : <span className="evs-sub">Not charted yet</span>}{out && <div><Badge v="Recommended" /> <span className="evs-sub">to ward</span></div>}</td>
                <td><div className="flex gap-1 flex-wrap" style={{ maxWidth: 240 }}>
                  <Btn small onClick={() => go('chart', a.id)} testid={`icu-chart-${admissionNoOf(a)}`}><span>ICU Chart</span></Btn>
                  {otIcuCan.chargeIcu(user) && <Btn small color="#2e9d57" onClick={() => go('charge', a.id)} testid={`icu-charge-${admissionNoOf(a)}`}><span>Charges</span></Btn>}
                  {otIcuCan.request(user) && !out && <Btn small color="#d98a3a" onClick={() => go('toWard', a.id)} testid={`icu-toward-${admissionNoOf(a)}`}><span>Request Ward Transfer</span></Btn>}
                </div></td>
              </tr>); })}
            {!inIcu.filter(hit).length && <tr><td colSpan={9} className="evs-none">No patient is in an ICU bed.</td></tr>}
          </tbody></table>}

        {tab === 'req' && <table className="evs-table" data-testid="icu-req-table">
          <thead><tr>{['SN', 'Req. No.', 'Patient', 'IPD No.', 'Move', 'From', 'Reason', 'Doctor', 'Status', 'Action'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>
            {erShown.map((r, i) => { const p = patientOf(db, r.patientId); const t = /:\s*([A-Z]+) bed needed/.exec(String(r.notes || ''))?.[1] || 'ICU'; const enc = /\((ENC-[^)]+)\)/.exec(String(r.notes || ''))?.[1] || ''; const pr = /priority (\w+)/.exec(String(r.notes || ''))?.[1] || ''; return (
              <tr key={`er-${r.id}`} data-testid={`icu-er-row-${r.id}`} style={{ background: '#fff5f5', boxShadow: 'inset 4px 0 0 #c62828' }}>
                <td>{i + 1}</td>
                <td><b style={{ color: '#c62828' }}>Emergency request</b><div className="evs-sub">{dt(r.requestedAt)}</div></td>
                <td><Link href={`/front-office/profile/${r.patientId}`} className="evs-link" style={{ fontSize: 12 }}>{fullName(p) || '-'}</Link><div className="evs-sub">{p?.uhid} · {p?.gender}</div><ErBadge db={db} patientId={r.patientId} /></td>
                <td><span className="evs-sub">Not admitted yet</span></td>
                <td><b>Emergency → {t}</b><div><span style={{ background: '#c62828', color: '#fff', fontSize: 10, fontWeight: 700, padding: '1px 6px' }}>Emergency{pr ? ` · ${pr}` : ''}</span></div></td>
                <td>Emergency{enc ? ` (${enc})` : ''}<div className="evs-sub">to a free {t} bed on admission</div></td>
                <td>{r.provisionalDiagnosis}</td>
                <td>{staffName(db, r.doctorId)}<div className="evs-sub">by {r.requestedBy}</div></td>
                <td><span style={{ color: r.status === 'Accepted' ? '#1d7a43' : '#d98a3a', fontWeight: 700, fontSize: 11 }}>{r.status === 'Accepted' ? 'Accepted · admit now' : 'Pending admission'}</span>{r.status === 'Accepted' && r.processedAt && <div className="evs-sub">{dt(r.processedAt)}</div>}</td>
                <td><Link href="/ipd/admission-requests" className="evs-link" style={{ fontWeight: 700, fontSize: 12 }} data-testid={`icu-er-admit-${r.id}`}>Admit to {t} bed</Link></td>
              </tr>); })}
            {reqs.filter((r) => hit(db.admissions.find((a) => a.id === r.admissionId))).map((r, i) => { const a = db.admissions.find((x) => x.id === r.admissionId)!; return (
              <tr key={r.id} data-testid={`icu-req-${r.reqNo}`}>
                <td>{erShown.length + i + 1}</td><td><b>{r.reqNo}</b><div className="evs-sub">{dt(r.requestedAt)}</div></td><td>{pat(a)}</td><td><b>{r.admissionNo}</b></td>
                <td><b>{r.direction === 'To ICU' ? `Ward → ${r.icuType}` : 'ICU → Ward'}</b><div><Badge v={String(r.priority)} /></div></td>
                <td>{r.fromText}{r.toText && <div className="evs-sub">to {r.toText}</div>}</td><td>{r.reason}{r.cancelReason && <div className="evs-sub">Cancelled: {r.cancelReason}</div>}</td>
                <td>{staffName(db, r.doctorId)}</td><td><Badge v={String(r.status)} />{r.doneAt && <div className="evs-sub">{dt(r.doneAt)}</div>}</td>
                <td>{r.status === 'Recommended' && <div className="flex gap-1 flex-wrap">
                  {otIcuCan.transfer(user) && <Btn small onClick={() => go('transfer', r.id)} testid={`icu-move-${r.reqNo}`}><span>Allocate Bed</span></Btn>}
                  <Btn small color="#6b7480" onClick={() => go('cancel', r.id)} testid={`icu-cancel-${r.reqNo}`}><span>Cancel</span></Btn></div>}
                  {r.status === 'Recommended' && !otIcuCan.transfer(user) && <div className="evs-sub">Waiting for Reception to allocate the bed.</div>}</td>
              </tr>); })}
            {!reqs.length && !erShown.length && <tr><td colSpan={10} className="evs-none">No transfer recommendation yet. Doctors recommend ICU transfers from Patient Details · OT & ICU.</td></tr>}
          </tbody></table>}

        {tab === 'hist' && <table className="evs-table" data-testid="icu-hist-table">
          <thead><tr>{['SN', 'Patient', 'IPD No.', 'ICU stay(s)', 'ICU days', 'Charts', 'Status'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>
            {history.filter(hit).map((a, i) => { const st = icuStays(db, a); return (
              <tr key={a.id}><td>{i + 1}</td><td>{pat(a)}</td><td><b>{admissionNoOf(a)}</b></td>
                <td>{st.map((s, k) => <div key={k}>{bedText(db, s.bedId)} · {dt(s.from)} → {a.status === 'Admitted' && k === st.length - 1 && isIcuBed(db, a.bedId) ? 'now' : dt(s.to)}</div>)}</td>
                <td>{st.reduce((x, s) => x + s.days, 0)}</td><td>{icuNotesOf(db, a.id).length}</td>
                <td><Badge v={a.status === 'Admitted' ? (isIcuBed(db, a.bedId) ? 'In Progress' : 'Transferred') : String(a.status)} /> <span className="evs-sub">{a.status === 'Admitted' ? (isIcuBed(db, a.bedId) ? 'in ICU' : `in ${a.wardName}`) : ''}</span></td></tr>); })}
            {!history.filter(hit).length && <tr><td colSpan={7} className="evs-none">No ICU stay yet.</td></tr>}
          </tbody></table>}
      </div>

      {open?.kind === 'chart' && <IcuChartDialog a={db.admissions.find((x) => x.id === open.id)!} user={user} onClose={() => setOpen(null)} onDone={(t) => setMsg({ t })} />}
      {open?.kind === 'charge' && <IcuChargeDialog a={db.admissions.find((x) => x.id === open.id)!} user={user} onClose={() => setOpen(null)} onDone={(t) => setMsg({ t })} />}
      {open?.kind === 'toWard' && <IcuRecommendDialog db={db} a={db.admissions.find((x) => x.id === open.id)!} direction="To Ward" user={user} onClose={() => setOpen(null)} onDone={done} />}
      {open?.kind === 'transfer' && <TransferDialog r={db.icuRequests.find((x) => x.id === open.id)!} user={user} onClose={() => setOpen(null)} onDone={done} />}
      {open?.kind === 'addIcu' && <AddToIcuDialog user={user} onClose={() => setOpen(null)} onDone={(t, admissionId) => {
        const r = getDb().icuRequests.find((x) => x.admissionId === admissionId && x.status === 'Recommended');
        setMsg({ t }); setOpen(null); setTab(r ? 'req' : 'icu');
      }} />}
      {open?.kind === 'cancel' && <CancelReqDialog r={db.icuRequests.find((x) => x.id === open.id)!} user={user} onClose={() => setOpen(null)} onDone={done} />}
    </IpdPage>
  );
}

/** Step 1: pick an admitted IPD patient who is not in ICU; step 2: the doctor's ICU recommendation (type, reason). The bed move follows with Bed Transfer. */
function AddToIcuDialog({ user, onClose, onDone }: { user: any; onClose: () => void; onDone: (m: string, admissionId: string) => void }) {
  const db = useDb(); const [q, setQ] = useState(''); const [pick, setPick] = useState<Row | null>(null); const saved = useRef(false);
  // The recommend dialog closes itself after saving: ignore that close so the Bed Transfer step can open next.
  if (pick) return <IcuRecommendDialog db={db} a={pick} direction="To ICU" user={user} onClose={() => { if (!saved.current) onClose(); }} onDone={(m) => { saved.current = true; onDone(m, pick.id); }} />;
  const n = q.trim().toLowerCase();
  const open = new Set(db.icuRequests.filter((r) => r.status === 'Recommended').map((r) => r.admissionId));
  const list = db.admissions.filter((a) => a.status === 'Admitted' && !isIcuBed(db, a.bedId)).filter((a) => { const p = patientOf(db, a.patientId); return !n || ` ${fullName(p)} ${p?.uhid || ''} ${a.bedNumber} ${a.wardName} ${staffName(db, a.doctorId)}`.toLowerCase().includes(n); });
  return (
    <Dialog title="Request ICU Transfer (sent to Reception)" onClose={onClose} testid="icuadd" width={900}>
      <div className="evs-info" style={{ justifyContent: 'flex-start', margin: '-12px -16px 10px', gap: 22 }}><span>Select the admitted patient. Same IPD admission is kept; the bed move is done with Bed Transfer.</span><span style={{ color: '#1d7a43' }}>Free ICU beds: <b>{freeBeds(db, true).length}</b></span></div>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search patient, IPD no., ward, bed, doctor" style={{ width: '100%', marginBottom: 8 }} data-testid="icuadd-q" autoFocus />
      <div style={{ maxHeight: 380, overflowY: 'auto' }}>
        <table className="evs-table">
          <thead><tr>{['Patient', 'IPD No.', 'Ward / Bed', 'Doctor', ''].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>
            {list.map((a) => { const p = patientOf(db, a.patientId); const busy = open.has(a.id); return (
              <tr key={a.id} data-testid={`icuadd-row-${admissionNoOf(a)}`}>
                <td><b>{fullName(p) || '-'}</b><div className="evs-sub">{p?.uhid}</div><ErBadge db={db} patientId={a.patientId} /></td><td><b>{admissionNoOf(a)}</b></td>
                <td>{a.wardName} · {a.bedNumber}</td><td>{staffName(db, a.doctorId)}</td>
                <td>{busy ? <span className="evs-sub">Transfer already requested</span> : <Btn small color="#b3261e" onClick={() => setPick(a)} testid={`icuadd-pick-${admissionNoOf(a)}`}><span>Select</span></Btn>}</td>
              </tr>); })}
            {!list.length && <tr><td colSpan={5} className="evs-none">No admitted patient outside ICU.</td></tr>}
          </tbody>
        </table>
      </div>
    </Dialog>
  );
}

/** Moves the patient with the existing Bed Transfer (same admission, transfer history kept). */
function TransferDialog({ r, user, onClose, onDone }: { r: Row; user: any; onClose: () => void; onDone: (m: string) => void }) {
  const db = useDb(); const a = db.admissions.find((x) => x.id === r.admissionId)!; const p = patientOf(db, a.patientId);
  const toIcu = r.direction === 'To ICU';
  const [bed, setBed] = useState(''); const [date, setDate] = useState(todayStr()); const [time, setTime] = useState(nowTime()); const [err, setErr] = useState('');
  const save = () => { setErr(''); try { executeIcuTransfer(r.id, bed, date, time, user); onDone(`${fullName(p)} moved to ${bedText(db, bed)} (same admission ${admissionNoOf(a)}).`); } catch (e) { setErr(errText(e)); } };
  return (
    <Dialog title={toIcu ? `Transfer to ${r.icuType}` : 'Transfer from ICU to Ward'} onClose={onClose} testid="icumove" width={820}>
      <div className="evs-info" style={{ justifyContent: 'flex-start', margin: '-12px -16px 12px', gap: 20 }}><span><b>{r.reqNo}</b></span><span>{fullName(p)} · {p?.uhid}</span><span>IPD: <b>{admissionNoOf(a)}</b></span><span>Now: <b>{a.wardName} · {a.bedNumber}</b></span></div>
      {err && <p className="evs-note bad" role="alert" style={{ margin: '0 0 10px' }} data-testid="icumove-error">{err}</p>}
      <div className="evs-grid2">
        <F label="Reason"><span>{r.reason} <Badge v={String(r.priority)} /></span></F><F label="Recommended by"><span>{staffName(db, r.doctorId)}</span></F>
        <F label={toIcu ? 'ICU bed' : 'Ward bed'} req wide><FreeBedSelect db={db} icu={toIcu} value={bed} onChange={setBed} testid="icumove-bed" /></F>
        <F label="Date" req><input type="date" value={date} max={todayStr()} onChange={(e) => setDate(e.target.value)} data-testid="icumove-date" /></F>
        <F label="Time" req><input type="time" value={time} onChange={(e) => setTime(e.target.value)} data-testid="icumove-time" /></F>
      </div>
      <p className="evs-sub">Done with the IPD Bed Transfer: the admission number stays {admissionNoOf(a)}, the old bed goes for cleaning and the move is kept in the transfer history and the bill.</p>
      <Bar><Btn color="#6b7480" onClick={onClose}><span>Close</span></Btn><Btn onClick={save} testid="icumove-save"><span>Transfer Patient</span></Btn></Bar>
    </Dialog>
  );
}

function CancelReqDialog({ r, user, onClose, onDone }: { r: Row; user: any; onClose: () => void; onDone: (m: string) => void }) {
  const [reason, setReason] = useState(''); const [err, setErr] = useState('');
  return (
    <Dialog title={`Cancel ${r.reqNo}`} onClose={onClose} testid="icucancel" width={620}>
      {err && <p className="evs-note bad" role="alert" style={{ margin: '0 0 10px' }}>{err}</p>}
      <F label="Reason" req wide><input value={reason} onChange={(e) => setReason(e.target.value)} data-testid="icucancel-reason" /></F>
      <Bar><Btn color="#6b7480" onClick={onClose}><span>Close</span></Btn><Btn color="#b3261e" onClick={() => { setErr(''); try { cancelIcuRequest(r.id, reason, user); onDone(`${r.reqNo} cancelled.`); } catch (e) { setErr(errText(e)); } }} testid="icucancel-save"><span>Cancel Recommendation</span></Btn></Bar>
    </Dialog>
  );
}

/** ICU chart: nurses record vitals / observations / nursing care, doctors record rounds and treatment. Date-wise list below. */
export function IcuChartDialog({ a, user, onClose, onDone }: { a: Row; user: any; onClose: () => void; onDone: (m: string) => void }) {
  const db = useDb(); const p = patientOf(db, a.patientId);
  const kinds = ICU_NOTE_KINDS.filter((k) => (k === 'Doctor round' ? otIcuCan.doctorIcu(user) : otIcuCan.nurseIcu(user)));
  const [kind, setKind] = useState<string>(kinds[0] || ''); const [at, setAt] = useState(nowLocal());
  const [v, setV] = useState<IcuVitals>(emptyVitals()); const [text, setText] = useState(''); const [treatment, setTreatment] = useState(''); const [docId, setDocId] = useState(String(a.doctorId || ''));
  const [err, setErr] = useState(''); const [ok, setOk] = useState('');
  const notes = icuNotesOf(db, a.id); const live = a.status === 'Admitted' && isIcuBed(db, a.bedId);
  const sv = (k: keyof IcuVitals) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setV((x) => ({ ...x, [k]: e.target.value }));
  const save = () => {
    setErr(''); setOk('');
    try { addIcuNote({ admissionId: a.id, kind, at, vitals: v, text, treatment, doctorId: docId }, user); setOk(`${kind} saved.`); onDone(`${kind} saved for ${admissionNoOf(a)}.`); setV(emptyVitals()); setText(''); setTreatment(''); setAt(nowLocal()); }
    catch (e) { setErr(errText(e)); }
  };
  const num = (k: keyof IcuVitals, label: string, w = 70) => <label className="evs-f2" style={{ gridTemplateColumns: '92px 1fr' }}><span>{label}</span><div><input type="number" value={v[k]} onChange={sv(k)} style={{ width: w }} data-testid={`icuchart-${k}`} /></div></label>;
  return (
    <Dialog title="ICU Chart" onClose={onClose} testid="icuchart" width={960}>
      <div className="evs-info" style={{ justifyContent: 'flex-start', margin: '-12px -16px 12px', gap: 20 }}><span><b>{fullName(p)}</b> · {p?.uhid}</span><span>IPD: <b>{admissionNoOf(a)}</b></span><span>Bed: <b>{a.wardName} · {a.bedNumber}</b></span><span>Doctor: <b>{staffName(db, a.doctorId)}</b></span></div>
      {err && <p className="evs-note bad" role="alert" style={{ margin: '0 0 10px' }} data-testid="icuchart-error">{err}</p>}
      {ok && !err && <p className="evs-note ok" role="status" style={{ margin: '0 0 10px' }}>✓ {ok}</p>}
      {live && kinds.length > 0 ? <>
        <div className="evs-grid2">
          <F label="Record" req><select value={kind} onChange={(e) => { setKind(e.target.value); setErr(''); }} data-testid="icuchart-kind">{kinds.map((k) => <option key={k}>{k}</option>)}</select></F>
          <F label="Date / time" req><input type="datetime-local" value={at} max={nowLocal()} onChange={(e) => setAt(e.target.value)} data-testid="icuchart-at" /></F>
        </div>
        {kind === 'Vitals' && <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0,1fr))', gap: '0 14px' }}>
          {num('hr', 'HR /min')}{num('sbp', 'BP systolic')}{num('dbp', 'BP diastolic')}{num('rr', 'RR /min')}{num('spo2', 'SpO2 %')}{num('temp', 'Temp °C')}{num('gcs', 'GCS')}
          <label className="evs-f2" style={{ gridTemplateColumns: '92px 1fr' }}><span>Support</span><div><select value={v.support} onChange={sv('support')} data-testid="icuchart-support"><option value="">Room air</option>{['Nasal O2', 'Face mask O2', 'NIV / BiPAP', 'Ventilator', 'Inotropes'].map((s) => <option key={s}>{s}</option>)}</select></div></label>
        </div>}
        {kind === 'Doctor round' && <F label="Doctor" req><DoctorSelect db={db} value={docId} onChange={setDocId} assignedId={a.doctorId} testid="icuchart-doctor" /></F>}
        {kind !== 'Vitals' && <F label={kind === 'Doctor round' ? 'Assessment' : kind === 'Nursing care' ? 'Care given' : 'Observation'} req wide><textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder={kind === 'Nursing care' ? 'Position change, suction, line care, feeds, I/O' : kind === 'Doctor round' ? 'Examination, progress, plan' : 'What was observed'} data-testid="icuchart-text" /></F>}
        {kind === 'Doctor round' && <F label="Treatment update" wide><textarea rows={2} value={treatment} onChange={(e) => setTreatment(e.target.value)} placeholder="Medicines started / stopped, ventilator settings, investigations" data-testid="icuchart-treatment" /></F>}
        {kind === 'Vitals' && <F label="Remarks" wide><input value={text} onChange={(e) => setText(e.target.value)} placeholder="Optional" /></F>}
        <Bar><Btn color="#6b7480" onClick={onClose}><span>Close</span></Btn><Btn onClick={save} testid="icuchart-save"><span>Save {kind}</span></Btn></Bar>
      </> : <p className="evs-note" style={{ margin: '0 0 10px' }}>{live ? 'Your login can read the ICU chart. Vitals and nursing care are recorded by nursing, rounds by doctors.' : 'The patient is not in an ICU bed now. The chart is read only.'}</p>}
      <h4 style={{ fontSize: 13, fontWeight: 700, color: '#0d3b6e', borderBottom: '2px solid #bad7f2', padding: '4px 0', margin: '12px 0 8px' }}>Chart ({notes.length})</h4>
      <IcuNotesTable db={db} notes={notes} />
    </Dialog>
  );
}

export function IcuNotesTable({ db, notes }: { db: any; notes: Row[] }) {
  return (
    <table className="evs-table" data-testid="icu-notes">
      <thead><tr><th>Date / time</th><th>Type</th><th>Details</th><th>By</th></tr></thead>
      <tbody>{notes.map((n) => <tr key={n.id}><td style={{ whiteSpace: 'nowrap' }}>{dt(n.at)}</td><td><b>{n.kind}</b></td>
        <td>{n.kind === 'Vitals' ? vitalsText(n.vitals) : <span style={{ whiteSpace: 'pre-wrap' }}>{n.text}</span>}{n.kind === 'Vitals' && n.text ? <div className="evs-sub">{n.text}</div> : null}{n.treatment && <div><b>Treatment:</b> {n.treatment}</div>}</td>
        <td>{n.kind === 'Doctor round' ? staffName(db, n.doctorId) : n.by}{n.kind === 'Doctor round' && n.by !== staffName(db, n.doctorId) ? <div className="evs-sub">entered by {n.by}</div> : null}</td></tr>)}
        {!notes.length && <tr><td colSpan={4} className="evs-none">Nothing charted yet.</td></tr>}</tbody>
    </table>
  );
}

/** ICU service charges (ventilator, monitoring, procedures) for the same IPD bill. ICU bed days are billed from the bed stay. */
export function IcuChargeDialog({ a, user, onClose, onDone }: { a: Row; user: any; onClose: () => void; onDone: (m: string) => void }) {
  const db = useDb(); const p = patientOf(db, a.patientId); const payer = String(a.billingCategory || 'General');
  const svcs = db.services.filter((s) => s.status !== 'Inactive' && s.category !== 'Consultation');
  const [f, setF] = useState({ serviceId: '', name: '', qty: '1', rate: '', date: todayStr(), notes: '' }); const [err, setErr] = useState(''); const [ok, setOk] = useState('');
  const [rm, setRm] = useState<{ id: string; reason: string } | null>(null);
  const list = icuChargesOf(db, a.id); const stays = icuStays(db, a);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  const add = () => { setErr(''); setOk(''); try { const c = addIcuCharge({ admissionId: a.id, ...f }, user); setOk(`${c.name} added.`); onDone(`ICU charge ${c.name} added to ${admissionNoOf(a)}.`); setF({ serviceId: '', name: '', qty: '1', rate: '', date: todayStr(), notes: '' }); } catch (e) { setErr(errText(e)); } };
  return (
    <Dialog title="ICU Charges · IPD Bill" onClose={onClose} testid="icucharge" width={900}>
      <div className="evs-info" style={{ justifyContent: 'flex-start', margin: '-12px -16px 12px', gap: 20 }}><span><b>{fullName(p)}</b> · {p?.uhid}</span><span>IPD: <b>{admissionNoOf(a)}</b></span><span>Billing: <b>{payer}</b></span></div>
      {err && <p className="evs-note bad" role="alert" style={{ margin: '0 0 10px' }} data-testid="icucharge-error">{err}</p>}
      {ok && !err && <p className="evs-note ok" role="status" style={{ margin: '0 0 10px' }}>✓ {ok}</p>}
      <p className="evs-sub" style={{ margin: '0 0 8px' }}>ICU bed charges come from the bed stay: {stays.map((s) => `${bedText(db, s.bedId)} ${s.days} day(s) × Rs. ${s.price}`).join('; ') || '-'}. Add other ICU services here.</p>
      <div className="evs-grid2">
        <F label="Service"><select value={f.serviceId} onChange={(e) => { const id = e.target.value; setF((x) => ({ ...x, serviceId: id, rate: id ? String(tariffPrice(db, id, payer) || x.rate) : x.rate })); }} data-testid="icucharge-service"><option value="">Other (type the name)</option>{svcs.map((s) => <option key={s.id} value={s.id}>{s.name} · Rs. {tariffPrice(db, s.id, payer)}</option>)}</select></F>
        {!f.serviceId ? <F label="Charge name" req><input value={f.name} onChange={set('name')} placeholder="e.g. Ventilator support (per day)" data-testid="icucharge-name" /></F> : <span />}
        <F label="Qty" req><input type="number" min={1} value={f.qty} onChange={set('qty')} data-testid="icucharge-qty" /></F>
        <F label="Rate (Rs.)" req><input type="number" min={0} value={f.rate} onChange={set('rate')} data-testid="icucharge-rate" /></F>
        <F label="Date" req><input type="date" value={f.date} max={todayStr()} onChange={set('date')} data-testid="icucharge-date" /></F>
        <F label="Note"><input value={f.notes} onChange={set('notes')} /></F>
      </div>
      {a.status === 'Admitted' && <Bar><Btn color="#6b7480" onClick={onClose}><span>Close</span></Btn><Btn color="#2e9d57" onClick={add} testid="icucharge-add"><span>Add Charge</span></Btn></Bar>}
      <table className="evs-table" style={{ marginTop: 10 }} data-testid="icucharge-table">
        <thead><tr><th>Date</th><th>Charge</th><th>Qty</th><th>Rate</th><th>Amount</th><th>Bill</th><th /></tr></thead>
        <tbody>{list.map((c) => { const billed = isBilled(`icu:${c.id}`); return (
          <tr key={c.id}><td>{c.date}</td><td><b>{c.name}</b>{c.notes && <div className="evs-sub">{c.notes}</div>}<div className="evs-sub">by {c.by}</div></td><td>{c.qty}</td><td>{money(c.rate)}</td><td><b>{money(c.amount)}</b></td>
            <td>{billed ? <b style={{ color: '#1d7a43' }}>Billed</b> : <span className="evs-sub">To bill</span>}</td>
            <td>{!billed && (rm?.id === c.id
              ? <span className="flex gap-1"><input value={rm.reason} onChange={(e) => setRm({ id: c.id, reason: e.target.value })} placeholder="Reason" style={{ width: 120 }} /><Btn small color="#b3261e" onClick={() => { setErr(''); try { removeIcuCharge(c.id, rm.reason, user); setRm(null); setOk('Charge removed.'); } catch (e) { setErr(errText(e)); } }}><span>Remove</span></Btn></span>
              : <Btn small color="#6b7480" onClick={() => setRm({ id: c.id, reason: '' })}><span>Remove</span></Btn>)}</td></tr>); })}
          {!list.length && <tr><td colSpan={7} className="evs-none">No ICU service charge yet.</td></tr>}
          {list.length > 0 && <tr><td colSpan={4} style={{ textAlign: 'right', fontWeight: 600 }}>Total</td><td colSpan={3}><b>{money(list.reduce((s, c) => s + Number(c.amount || 0), 0))}</b></td></tr>}</tbody>
      </table>
    </Dialog>
  );
}
