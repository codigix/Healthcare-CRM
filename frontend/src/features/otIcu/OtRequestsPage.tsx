"use client";
/**
 * OT Management (In-Patient Management > OT Management, and OT Scheduling > OT Requests / Booking): one page, actions by role.
 *  Reception: schedule a doctor's request (OT room, surgeon, anaesthetist, date, start time, duration, remarks) after the
 *             availability check, reject a pending request, reschedule (old schedule kept), cancel a booking, OT room status.
 *             Reception sees the clinical records but never changes them.
 *  OT team:   pre-operative checklist & consent (Pre-op Pending -> Ready for Surgery), start, complete (surgery, post-op notes,
 *             charge to the same IPD bill).
 *  Doctor:    raises the request from IPD Patients / Patient Details · OT & ICU and follows it here.
 * Data: otRequests and otRoomMaster in the browser JSON store; the same IPD admission id throughout.
 */
import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Search } from 'lucide-react';
import { useDb, type Db, type Row } from '@/data/db';
import { doctorsOf, fullName, patientOf, staffName } from '@/data/receptionActions';
import { tariffPrice } from '@/data/finance/engine';
import { admissionNoOf } from '@/data/ipd';
import {
  ANAESTHESIA_TYPES, CONSENT_STATES, OT_BOOKED, OT_HOLDS_SLOT, OT_PENDING, OT_PRIORITIES, OT_STATUSES, PREOP_ITEMS,
  cancelOt, checkOtSlot, checklistDone, completeOt, isBilled, otDay, otEnd, otIcuCan, otPriority, otRoomList, rejectOt, saveOtChecklist,
  scheduleOt, startOt,
} from '@/data/otIcu';
import { useMounted } from '@/features/admin/ui';
import { Btn, Dialog, F, IpdPage, Note, errText, money, useIpdUser } from '@/features/ipd/parts';
import { Badge, Bar, DoctorSelect, OtRequestDialog, dt, nowTime, todayStr } from './parts';

type Act = 'view' | 'schedule' | 'reject' | 'cancel' | 'checklist' | 'start' | 'complete';
const tm = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '-');
const dOnly = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '-');
/** requests saved as 'Approved' before scheduling moved to Reception are simply pending */
export const otStatus = (r: Row) => (String(r.status) === 'Approved' ? 'Requested' : String(r.status));
const CLOSED = ['Cancelled', 'Rejected'];
const isEmergency = (r: Row) => otPriority(r.priority) === 'Emergency';

const COLS: Record<string, string[]> = {
  all: ['Request ID', 'Patient Name', 'Patient ID', 'IPD Admission No.', 'Assigned Doctor', 'Surgery / Procedure', 'Priority', 'Request Date', 'Preferred OT Date', 'Status', 'Action'],
  pending: ['Request ID', 'Patient Name', 'IPD Number', 'Doctor', 'Procedure', 'Priority', 'Requested Date', 'Action'],
  sched: ['OT Booking ID', 'Patient Name', 'IPD Number', 'Procedure', 'OT Room', 'Surgeon', 'Anaesthetist', 'OT Date', 'Start Time', 'Expected End Time', 'Status', 'Action'],
  today: ['Patient Name', 'IPD Number', 'Procedure', 'OT Room', 'Surgeon', 'Anaesthetist', 'Scheduled Time', 'Current Status', 'Action'],
  done: ['Patient Name', 'IPD Number', 'Procedure', 'OT Room', 'Surgeon', 'Actual Start Time', 'Actual End Time', 'Completion Date', 'Status', 'Action'],
  closed: ['Request / Booking ID', 'Patient Name', 'Procedure', 'Doctor', 'Date', 'Reason', 'Cancelled / Rejected By', 'Action'],
};

export default function OtManagementPage() {
  const db = useDb(); const mounted = useMounted(); const user = useIpdUser(); const path = usePathname() || '/ipd/ot-management';
  const [tab, setTab] = useState('all');
  const [fl, setFl] = useState({ q: '', date: '', priority: '', room: '', surgeon: '', status: '' });
  const [open, setOpen] = useState<{ act: Act; id: string } | null>(null);
  const [newReq, setNewReq] = useState(false);
  const [msg, setMsg] = useState<{ t: string; bad?: boolean } | null>(null);
  const all = useMemo(() => db.otRequests.slice().sort((a, b) => String(b.requestedAt).localeCompare(String(a.requestedAt))), [db.otRequests]);
  if (!mounted) return <div className="evs"><p className="evs-hint">Loading...</p></div>;

  const desk = otIcuCan.schedule(user); const clin = otIcuCan.manageOt(user); const preop = clin || otIcuCan.nurseIcu(user);
  const today = todayStr();
  const inTab = (r: Row, t: string) => {
    const s = otStatus(r);
    if (t === 'pending') return s === 'Requested';
    if (t === 'sched') return OT_BOOKED.includes(s);
    if (t === 'today') return otDay(r) === today && !CLOSED.includes(s);
    if (t === 'done') return s === 'Completed';
    if (t === 'closed') return CLOSED.includes(s);
    return true;
  };
  const n = fl.q.trim().toLowerCase();
  const hit = (r: Row) => {
    const p = patientOf(db, r.patientId);
    if (n && !`${r.otNo} ${r.admissionNo} ${fullName(p)} ${p?.uhid || ''} ${r.patientId}`.toLowerCase().includes(n)) return false;
    if (fl.date && (otDay(r) || r.plannedDate) !== fl.date) return false;
    if (fl.priority && otPriority(r.priority) !== fl.priority) return false;
    if (fl.room && r.otRoom !== fl.room) return false;
    if (fl.surgeon && r.surgeonId !== fl.surgeon) return false;
    if (fl.status && otStatus(r) !== fl.status) return false;
    return true;
  };
  const cnt = (t: string, s = '') => all.filter((r) => inTab(r, t) && (!s || otStatus(r) === s)).length;
  const list = all.filter((r) => inTab(r, tab) && hit(r))
    .sort((x, y) => (tab === 'sched' || tab === 'today' ? String(x.scheduledAt).localeCompare(String(y.scheduledAt)) : 0) || (isEmergency(y) ? 1 : 0) - (isEmergency(x) ? 1 : 0));
  const go = (t: string, status = '') => { setTab(t); setFl((x) => ({ ...x, status })); };
  const cards: [string, string, number, string, () => void, boolean][] = [
    ['total', 'Total OT Requests', all.length, '#1b7fc7', () => go('all'), tab === 'all' && !fl.status],
    ['pending', 'Pending Requests', cnt('pending'), '#d98a3a', () => go('pending'), tab === 'pending'],
    ['sched', 'Scheduled OT', cnt('sched'), '#3a46b5', () => go('sched'), tab === 'sched'],
    ['today', "Today's OT", cnt('today'), '#0f8a8a', () => go('today'), tab === 'today'],
    ['progress', 'In Progress', cnt('all', 'In Progress'), '#b3261e', () => go('all', 'In Progress'), tab === 'all' && fl.status === 'In Progress'],
    ['done', 'Completed OT', cnt('done'), '#1d7a43', () => go('done'), tab === 'done'],
    ['closed', 'Cancelled / Rejected', cnt('closed'), '#6b7480', () => go('closed'), tab === 'closed'],
  ];
  const tabs: [string, string][] = [['all', `ALL REQUESTS (${all.length})`], ['pending', `PENDING (${cnt('pending')})`], ['sched', `SCHEDULED OT (${cnt('sched')})`], ['today', `TODAY'S OT (${cnt('today')})`], ['done', `COMPLETED (${cnt('done')})`], ['closed', `CANCELLED / REJECTED (${cnt('closed')})`]];
  if (desk) tabs.push(['rooms', 'OT ROOMS']);
  const done = (t: string) => { setMsg({ t }); setOpen(null); };

  const actions = (r: Row) => {
    const s = otStatus(r); const b: [Act, string, string?][] = [['view', OT_BOOKED.includes(s) ? 'View Schedule' : 'View']];
    if (desk && s === 'Requested') b.push(['schedule', 'Schedule OT', '#1d7a43'], ['reject', 'Reject', '#b3261e']);
    if (desk && OT_BOOKED.includes(s)) b.push(['schedule', 'Reschedule', '#3a46b5'], ['cancel', 'Cancel OT', '#6b7480']);
    if (preop && OT_BOOKED.includes(s)) b.push(['checklist', 'Pre-op Checklist', '#d98a3a']);
    if (clin && s === 'Ready for Surgery') b.push(['start', 'Start Surgery', '#b3261e']);
    if (clin && s === 'In Progress') b.push(['complete', 'Complete', '#1d7a43']);
    return b;
  };
  const pat = (r: Row) => { const p = patientOf(db, r.patientId); return <><Link href={`/front-office/profile/${r.patientId}?tab=otIcu&from=${encodeURIComponent(path)}`} className="evs-link" style={{ fontSize: 12 }}>{fullName(p) || '-'}</Link><div className="evs-sub">{p?.uhid} · {p?.gender}</div></>; };
  const cell = (c: string, r: Row): React.ReactNode => {
    const a = db.admissions.find((x) => x.id === r.admissionId);
    switch (c) {
      case 'Request ID': case 'OT Booking ID': case 'Request / Booking ID':
        return <><b>{r.otNo}</b>{isEmergency(r) && <div style={{ color: '#b3261e', fontWeight: 700, fontSize: 10.5 }}>EMERGENCY</div>}</>;
      case 'Patient Name': return pat(r);
      case 'Patient ID': return patientOf(db, r.patientId)?.uhid || '-';
      case 'IPD Admission No.': case 'IPD Number': return <><b>{r.admissionNo}</b><div className="evs-sub">{a ? `${a.wardName} · ${a.bedNumber}` : '-'}{a && a.status !== 'Admitted' ? ` · ${a.status}` : ''}</div></>;
      case 'Assigned Doctor': return staffName(db, a?.doctorId) || '-';
      case 'Doctor': return staffName(db, r.doctorId);
      case 'Surgery / Procedure': case 'Procedure': return <><b>{r.procedureDone || r.procedure}</b><div className="evs-sub">{r.reason}</div></>;
      case 'Priority': return <Badge v={otPriority(r.priority)} />;
      case 'Request Date': case 'Requested Date': return <span style={{ whiteSpace: 'nowrap' }}>{dt(r.requestedAt)}</span>;
      case 'Preferred OT Date': return <span style={{ whiteSpace: 'nowrap' }}>{r.plannedDate}{r.scheduledAt && <div className="evs-sub">booked {dOnly(r.scheduledAt)}</div>}</span>;
      case 'Status': case 'Current Status': return <Badge v={otStatus(r)} />;
      case 'OT Room': return <b>{r.otRoom || '-'}</b>;
      case 'Surgeon': return staffName(db, r.surgeonId) || '-';
      case 'Anaesthetist': return staffName(db, r.anaesthetistId) || '-';
      case 'OT Date': return <span style={{ whiteSpace: 'nowrap' }}>{dOnly(r.scheduledAt)}</span>;
      case 'Start Time': return tm(r.scheduledAt);
      case 'Expected End Time': return tm(otEnd(r));
      case 'Scheduled Time': return <span style={{ whiteSpace: 'nowrap' }}><b>{tm(r.scheduledAt)} - {tm(otEnd(r))}</b><div className="evs-sub">{r.durationMin} min</div></span>;
      case 'Actual Start Time': return <span style={{ whiteSpace: 'nowrap' }}>{dt(r.startedAt)}</span>;
      case 'Actual End Time': return <span style={{ whiteSpace: 'nowrap' }}>{dt(r.endedAt)}</span>;
      case 'Completion Date': return <span style={{ whiteSpace: 'nowrap' }}>{dOnly(r.endedAt)}</span>;
      case 'Date': return <span style={{ whiteSpace: 'nowrap' }}>{dt(r.cancelledAt || r.rejectedAt)}</span>;
      case 'Reason': return <><Badge v={otStatus(r)} /> <span>{r.cancelReason || r.rejectReason}</span></>;
      case 'Cancelled / Rejected By': return r.cancelledBy || r.rejectedBy || '-';
      case 'Action': return <div className="flex gap-1 flex-wrap" style={{ maxWidth: 250 }}>{actions(r).map(([act, label, color]) => <Btn key={act} small color={color} onClick={() => { setMsg(null); setOpen({ act, id: r.id }); }} testid={`otm-${act}-${r.otNo}`}><span>{label}</span></Btn>)}
        {!desk && otStatus(r) === 'Requested' && <div className="evs-sub" style={{ width: '100%' }}>Waiting for Reception to schedule (In-Patient Management · OT Management)</div>}</div>;
      default: return null;
    }
  };
  const rooms = otRoomList(db); const docs = doctorsOf(db);
  const cols = COLS[tab] || COLS.all;
  const sel = (k: keyof typeof fl, label: string, opts: [string, string][]) => (
    <select value={fl[k]} onChange={(e) => setFl((x) => ({ ...x, [k]: e.target.value }))} data-testid={`otm-f-${k}`} title={label} style={{ maxWidth: 170 }}>
      <option value="">{label}: All</option>{opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );

  return (
    <IpdPage title="OT Management" testid="otm" tabs={tabs} tab={tab} onTab={(t) => go(t)}
      info={<span>Today: <b>{dOnly(new Date().toISOString())}</b></span>}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 10, padding: '12px 14px 4px' }}>
        {cards.map(([k, label, val, color, onClick, on]) => (
          <button key={k} type="button" onClick={onClick} data-testid={`otm-card-${k}`} style={{ textAlign: 'left', background: on ? '#f4f8fd' : '#fff', border: '1px solid #dfe6ee', borderLeft: `4px solid ${color}`, borderRadius: 6, padding: '8px 12px', boxShadow: on ? `0 0 0 2px ${color}40` : 'none', cursor: 'pointer' }}>
            <div style={{ fontSize: 11.5, color: '#5b6876', fontWeight: 600 }}>{label}</div><div style={{ fontSize: 22, fontWeight: 700, color, lineHeight: 1.3 }}>{val}</div>
          </button>))}
      </div>
      {tab !== 'rooms' && <div className="evs-bar" style={{ flexWrap: 'wrap', gap: 8, justifyContent: 'flex-start' }}>
        <span className="relative"><Search size={13} style={{ position: 'absolute', left: 7, top: 8, color: '#7a8592' }} /><input value={fl.q} onChange={(e) => setFl((x) => ({ ...x, q: e.target.value }))} placeholder="Patient name / ID, IPD no., request ID" style={{ paddingLeft: 24, width: 260 }} data-testid="otm-q" /></span>
        <input type="date" value={fl.date} onChange={(e) => setFl((x) => ({ ...x, date: e.target.value }))} title="OT date" data-testid="otm-f-date" />
        {sel('priority', 'Priority', OT_PRIORITIES.map((p) => [p, p]))}
        {sel('room', 'OT Room', rooms.map((r) => [r.name, r.name]))}
        {sel('surgeon', 'Surgeon', docs.map((d) => [d.id, String(d.name)]))}
        {sel('status', 'Status', OT_STATUSES.map((s) => [s, s]))}
        {(fl.q || fl.date || fl.priority || fl.room || fl.surgeon || fl.status) && <button type="button" className="evs-link" onClick={() => setFl({ q: '', date: '', priority: '', room: '', surgeon: '', status: '' })} data-testid="otm-clear">Clear filters</button>}
        {otIcuCan.request(user) && <span style={{ marginLeft: 'auto' }}><Btn color="#1d7a43" onClick={() => { setMsg(null); setNewReq(true); }} testid="otm-new"><span>+ New OT Request</span></Btn></span>}
      </div>}
      <Note msg={msg} testid="otm" />
      <div style={{ overflowX: 'auto', padding: '8px 14px 14px' }}>
        {tab === 'rooms' ? <OtRoomsPanel /> : (
          <table className="evs-table" data-testid="otm-table">
            <thead><tr><th>SN</th>{cols.map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>
              {list.map((r, i) => (
                <tr key={r.id} data-testid={`otm-row-${r.otNo}`} style={isEmergency(r) && !CLOSED.includes(otStatus(r)) && otStatus(r) !== 'Completed' ? { background: '#fff5f5', boxShadow: 'inset 4px 0 0 #b3261e' } : undefined}>
                  <td>{i + 1}</td>{cols.map((c) => <td key={c}>{cell(c, r)}</td>)}
                </tr>))}
              {!list.length && <tr><td colSpan={cols.length + 1} className="evs-none">No OT request here.</td></tr>}
            </tbody>
          </table>)}
      </div>
      {newReq && <NewOtRequestDialog user={user} onClose={() => setNewReq(false)} onDone={(t) => { setMsg({ t }); setNewReq(false); go('pending'); }} />}
      {open && db.otRequests.some((x) => x.id === open.id) && <OtActionDialog key={`${open.act}-${open.id}`} act={open.act} r={db.otRequests.find((x) => x.id === open.id)!} user={user} onClose={() => setOpen(null)} onDone={done} />}
    </IpdPage>
  );
}

// ---------------------------------------------------------------- dialogs
/** Doctor: pick an admitted IPD patient, then the OT request form (patient and IPD admission are filled in). */
function NewOtRequestDialog({ user, onClose, onDone }: { user: any; onClose: () => void; onDone: (m: string) => void }) {
  const db = useDb(); const [q, setQ] = useState(''); const [pick, setPick] = useState<Row | null>(null);
  if (pick) return <OtRequestDialog db={db} a={pick} user={user} onClose={() => setPick(null)} onDone={onDone} />;
  const n = q.trim().toLowerCase();
  const list = db.admissions.filter((a) => a.status === 'Admitted').filter((a) => { const p = patientOf(db, a.patientId); return !n || `${admissionNoOf(a)} ${fullName(p)} ${p?.uhid || ''} ${a.bedNumber} ${a.wardName} ${staffName(db, a.doctorId)}`.toLowerCase().includes(n); });
  const open = (a: Row) => db.otRequests.filter((r) => r.admissionId === a.id && !['Completed', 'Cancelled', 'Rejected'].includes(String(r.status)));
  return (
    <Dialog title="New OT Request - Select IPD Patient" onClose={onClose} testid="otnew" width={900}>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search patient, UHID, IPD no., ward, bed, doctor" style={{ width: '100%', marginBottom: 8 }} data-testid="otnew-q" autoFocus />
      <div style={{ maxHeight: 400, overflowY: 'auto' }}>
        <table className="evs-table">
          <thead><tr>{['Patient', 'IPD No.', 'Ward / Bed', 'Doctor', 'Open OT requests', ''].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>
            {list.map((a) => { const p = patientOf(db, a.patientId); const o = open(a); return (
              <tr key={a.id} data-testid={`otnew-row-${a.id}`}>
                <td><b>{fullName(p) || '-'}</b><div className="evs-sub">{p?.uhid}</div></td><td><b>{admissionNoOf(a)}</b></td>
                <td>{a.wardName} · {a.bedNumber}</td><td>{staffName(db, a.doctorId)}</td>
                <td>{o.length ? o.map((r) => <div key={r.id} className="evs-sub">{r.otNo} · {r.procedure} · {otStatus(r)}</div>) : <span className="evs-sub">None</span>}</td>
                <td><Btn small color="#1d7a43" onClick={() => setPick(a)} testid={`otnew-pick-${a.id}`}><span>Select</span></Btn></td>
              </tr>); })}
            {!list.length && <tr><td colSpan={6} className="evs-none">No admitted IPD patient.</td></tr>}
          </tbody>
        </table>
      </div>
    </Dialog>
  );
}

function OtActionDialog({ act, r, user, onClose, onDone }: { act: Act; r: Row; user: any; onClose: () => void; onDone: (m: string) => void }) {
  const db = useDb(); const [err, setErr] = useState(''); const [text, setText] = useState('');
  const run = (fn: () => void) => { setErr(''); try { fn(); } catch (e) { setErr(errText(e)); } };
  const head = <><RequestHead db={db} r={r} />{err && <p className="evs-note bad" role="alert" style={{ margin: '0 0 10px' }} data-testid="ota-error">{err}</p>}</>;
  const close = <Btn color="#6b7480" onClick={onClose}><span>Close</span></Btn>;

  if (act === 'schedule') return <ScheduleDialog r={r} head={head} user={user} onClose={onClose} onDone={onDone} setErr={setErr} />;
  if (act === 'checklist') return <ChecklistDialog r={r} head={head} user={user} onClose={onClose} onDone={onDone} setErr={setErr} />;
  if (act === 'complete') return <CompleteDialog r={r} a={db.admissions.find((x) => x.id === r.admissionId)} head={head} user={user} onClose={onClose} onDone={onDone} setErr={setErr} />;
  if (act === 'start') {
    const ready = r.consentStatus === 'Obtained' && checklistDone(r);
    return <Dialog title="Start Surgery" onClose={onClose} testid="ota" width={860}>{head}
      <F label="Scheduled"><span>{dt(r.scheduledAt)} - {tm(otEnd(r))} · {r.otRoom} · {staffName(db, r.surgeonId)} / {staffName(db, r.anaesthetistId)}</span></F>
      <p className={`evs-note ${ready ? 'ok' : 'bad'}`} style={{ margin: '6px 0' }}>{ready ? 'Consent obtained and pre-operative checklist complete.' : 'Not ready: complete the pre-operative checklist and consent first.'}</p>
      <Bar>{close}<Btn color="#b3261e" disabled={!ready} onClick={() => run(() => { startOt(r.id, user); onDone(`${r.otNo}: surgery started in ${r.otRoom}.`); })} testid="ota-start"><span>Start Surgery</span></Btn></Bar></Dialog>;
  }
  if (act === 'reject' || act === 'cancel') {
    const rej = act === 'reject';
    return <Dialog title={rej ? 'Reject OT Request' : 'Cancel OT Booking'} onClose={onClose} testid="ota" width={860}>{head}
      {!rej && r.otRoom && <F label="Booking"><span>{r.otRoom} · {dt(r.scheduledAt)} - {tm(otEnd(r))} · {staffName(db, r.surgeonId)} / {staffName(db, r.anaesthetistId)}</span></F>}
      <F label="Reason" req wide><textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder={rej ? 'Why the request is rejected (sent back to the doctor)' : 'Why the OT booking is cancelled'} data-testid="ota-reason" /></F>
      <p className="evs-sub">{rej ? 'The doctor sees the reason in Patient Details · OT & ICU.' : 'The OT room and team are released. A cancelled procedure is never charged to the IPD bill.'}</p>
      <Bar>{close}<Btn color="#b3261e" onClick={() => run(() => { if (rej) rejectOt(r.id, text, user); else cancelOt(r.id, text, user); onDone(`${r.otNo} ${rej ? 'rejected' : 'cancelled'}.`); })} testid={rej ? 'ota-reject' : 'ota-cancel'}><span>{rej ? 'Reject Request' : 'Cancel OT'}</span></Btn></Bar></Dialog>;
  }
  return <Dialog title={`OT ${r.otNo}`} onClose={onClose} testid="ota" width={900}>{head}<OtDetail db={db} r={r} /><Bar>{close}</Bar></Dialog>;
}

/** Read-only patient and request details on top of every OT form. */
function RequestHead({ db, r }: { db: Db; r: Row }) {
  const a = db.admissions.find((x) => x.id === r.admissionId); const p = patientOf(db, r.patientId);
  return (
    <>
      <div className="evs-info" style={{ justifyContent: 'flex-start', margin: '-12px -16px 12px', gap: 20, flexWrap: 'wrap' }}>
        <span><b>{r.otNo}</b></span><span>{fullName(p)} · <b>{p?.uhid}</b></span><span>IPD: <b>{r.admissionNo}</b>{a ? ` · ${a.wardName} ${a.bedNumber}` : ''}</span><Badge v={otStatus(r)} />
      </div>
      {isEmergency(r) && <p className="evs-note bad" style={{ margin: '0 0 10px', fontWeight: 700 }} data-testid="ota-emergency">EMERGENCY request - schedule at the earliest available slot.</p>}
      <div className="evs-grid2" style={{ marginBottom: 8 }}>
        <F label="Patient Name"><b>{fullName(p) || '-'}</b></F><F label="Patient ID"><span>{p?.uhid || '-'}</span></F>
        <F label="IPD Admission No."><b>{r.admissionNo}</b></F><F label="Assigned Doctor"><span>{staffName(db, a?.doctorId) || '-'}</span></F>
        <F label="Procedure"><b>{r.procedure}</b></F><F label="Priority"><Badge v={otPriority(r.priority)} /></F>
        <F label="Reason for OT"><span>{r.reason}</span></F><F label="Preferred Date"><span>{r.plannedDate}</span></F>
        <F label="Requested by"><span>{staffName(db, r.doctorId)} · {dt(r.requestedAt)}</span></F><F label="Doctor's Instructions"><span>{r.instructions || '-'}</span></F>
      </div>
    </>
  );
}

/** Anaesthetists (Doctor Master, by specialisation) first, then the other doctors. */
function AnaesthetistSelect({ db, value, onChange }: { db: Db; value: string; onChange: (v: string) => void }) {
  const docs = doctorsOf(db).slice().sort((x, y) => String(x.name).localeCompare(String(y.name)));
  const an = docs.filter((d) => /anaes|anes/i.test(String(d.specialization || ''))); const rest = docs.filter((d) => !an.includes(d));
  const opt = (d: Row) => <option key={d.id} value={d.id}>{d.name}{d.specialization ? ` · ${d.specialization}` : ''}</option>;
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} data-testid="ota-anaesthetist">
      <option value="">Select anaesthetist</option>
      {an.length ? <><optgroup label="Anaesthetists">{an.map(opt)}</optgroup><optgroup label="Other doctors">{rest.map(opt)}</optgroup></> : rest.map(opt)}
    </select>
  );
}

/** Reception OT Scheduling form: book or reschedule, with the availability check. Reject is offered for a pending request. */
function ScheduleDialog({ r, head, user, onClose, onDone, setErr }: { r: Row; head: React.ReactNode; user: any; onClose: () => void; onDone: (m: string) => void; setErr: (m: string) => void }) {
  const db = useDb(); const re = OT_BOOKED.includes(otStatus(r));
  const rooms = otRoomList(db); const avail = rooms.filter((x) => x.status === 'Available');
  const local = (iso: string) => { const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString(); };
  const dur0 = Number(r.durationMin) || 60;
  const [f, setF] = useState({
    otRoom: String(r.otRoom || avail[0]?.name || ''), surgeonId: String(r.surgeonId || r.doctorId || ''), anaesthetistId: String(r.anaesthetistId || ''),
    date: r.scheduledAt ? local(r.scheduledAt).slice(0, 10) : (r.plannedDate >= todayStr() ? r.plannedDate : todayStr()), time: r.scheduledAt ? local(r.scheduledAt).slice(11, 16) : '09:00',
    hours: String(Math.floor(dur0 / 60)), mins: String(dur0 % 60), remarks: String(r.scheduleRemarks || ''),
  });
  const [check, setCheck] = useState<ReturnType<typeof checkOtSlot> | null>(null);
  const [rejecting, setRejecting] = useState(false); const [reason, setReason] = useState('');
  const upd = (k: keyof typeof f, v: string) => { setF((x) => ({ ...x, [k]: v })); setCheck(null); };
  const durationMin = Number(f.hours) * 60 + Number(f.mins);
  const input = { otRoom: f.otRoom, surgeonId: f.surgeonId, anaesthetistId: f.anaesthetistId, date: f.date, time: f.time, durationMin, remarks: f.remarks };
  const start = /^\d{4}-\d{2}-\d{2}$/.test(f.date) && /^\d{2}:\d{2}$/.test(f.time) ? new Date(`${f.date}T${f.time}:00`) : null;
  const endText = start && durationMin > 0 ? `${new Date(start.getTime() + durationMin * 60000).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}` : '-';
  const roomDay = db.otRequests.filter((x) => x.id !== r.id && OT_HOLDS_SLOT.includes(String(x.status)) && x.otRoom === f.otRoom && otDay(x) === f.date)
    .sort((x, y) => String(x.scheduledAt).localeCompare(String(y.scheduledAt)));
  const off = rooms.filter((x) => x.status !== 'Available');
  const confirm = () => { setErr(''); try { scheduleOt(r.id, input, user); onDone(`${r.otNo} ${re ? 'rescheduled' : 'scheduled'}: ${f.otRoom}, ${f.date} ${f.time} (${durationMin} min). Visible to the doctor and the OT team.`); } catch (e) { setErr(errText(e)); setCheck(checkOtSlot(db, r.id, input)); } };
  const reject = () => { setErr(''); try { rejectOt(r.id, reason, user); onDone(`${r.otNo} rejected.`); } catch (e) { setErr(errText(e)); } };
  const ok = check && !check.problems.length && !check.clashes.length;
  return (
    <Dialog title={re ? 'Reschedule OT' : 'OT Scheduling'} onClose={onClose} testid="ota" width={920}>{head}
      {re && <p className="evs-sub" style={{ margin: '0 0 8px' }}>Current schedule: <b>{r.otRoom} · {dt(r.scheduledAt)} - {tm(otEnd(r))}</b> · {staffName(db, r.surgeonId)} / {staffName(db, r.anaesthetistId)}. It is kept in the schedule history.</p>}
      <h4 style={{ fontSize: 13, fontWeight: 700, color: '#0d3b6e', borderBottom: '2px solid #bad7f2', padding: '4px 0', margin: '4px 0 10px' }}>OT Scheduling Details</h4>
      <div className="evs-grid2">
        <F label="OT Room" req><select value={f.otRoom} onChange={(e) => upd('otRoom', e.target.value)} data-testid="ota-room"><option value="">Select OT room</option>{avail.map((x) => <option key={x.id} value={x.name}>{x.name}{x.ward ? ` · ${x.ward}` : ''}</option>)}</select>
          {!rooms.length && <div className="evs-sub" style={{ marginTop: 3, color: '#b3261e' }}>No OT room in the Rooms Master. Add a room with room type Operation Theatre (Admin › Wards &amp; Rooms).</div>}
          {rooms.length > 0 && !avail.length && <div className="evs-sub" style={{ marginTop: 3, color: '#b3261e' }}>No OT room is Available now.</div>}
          {off.length > 0 && <div className="evs-sub" style={{ marginTop: 3 }}>Not bookable: {off.map((x) => `${x.name} (${x.status})`).join(', ')}</div>}</F>
        <F label="Surgeon" req><DoctorSelect db={db} value={f.surgeonId} onChange={(v) => upd('surgeonId', v)} assignedId={r.doctorId} testid="ota-surgeon" placeholder="Select surgeon" /></F>
        <F label="Anaesthetist" req><AnaesthetistSelect db={db} value={f.anaesthetistId} onChange={(v) => upd('anaesthetistId', v)} /></F>
        <F label="OT Date" req><input type="date" value={f.date} min={todayStr()} onChange={(e) => upd('date', e.target.value)} data-testid="ota-date" /></F>
        <F label="Start Time" req><input type="time" value={f.time} onChange={(e) => upd('time', e.target.value)} data-testid="ota-time" /></F>
        <F label="Expected Duration" req><span className="flex gap-1.5 items-center">
          <select value={f.hours} onChange={(e) => upd('hours', e.target.value)} data-testid="ota-hours" style={{ width: 80 }}>{Array.from({ length: 13 }, (_, h) => <option key={h} value={h}>{h} h</option>)}</select>
          <select value={f.mins} onChange={(e) => upd('mins', e.target.value)} data-testid="ota-mins" style={{ width: 90 }}>{[0, 15, 30, 45].map((m) => <option key={m} value={m}>{m} min</option>)}</select></span></F>
        <F label="Expected End Time"><b data-testid="ota-end">{endText}</b></F>
        <F label="Reception Remarks" wide><input value={f.remarks} onChange={(e) => setF((x) => ({ ...x, remarks: e.target.value }))} placeholder="Optional" data-testid="ota-remarks" /></F>
      </div>
      <p className="evs-sub" style={{ margin: '6px 0 0' }}>{f.otRoom && f.date ? (roomDay.length ? <>{f.otRoom} on {f.date}: {roomDay.map((x) => `${tm(x.scheduledAt)}-${tm(otEnd(x))} ${x.otNo}`).join(' · ')}</> : `${f.otRoom} has no other booking on ${f.date}.`) : null}</p>
      {check && <div className={`evs-note ${ok ? 'ok' : 'bad'}`} style={{ margin: '8px 0 0' }} data-testid="ota-check">
        {ok ? <>Available: {f.otRoom}, {staffName(db, f.surgeonId)} and {staffName(db, f.anaesthetistId)} are free {f.time} - {endText}.</>
          : <><b>Not available - choose another slot:</b><ul style={{ margin: '4px 0 0 18px', listStyle: 'disc' }}>{[...check.problems, ...check.clashes].map((m, k) => <li key={k}>{m}</li>)}</ul></>}
      </div>}
      {rejecting && <div style={{ marginTop: 10 }}><F label="Reject reason" req wide><textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why the request is rejected (sent back to the doctor)" data-testid="ota-reject-reason" /></F></div>}
      <Bar>
        <Btn color="#6b7480" onClick={onClose}><span>Cancel</span></Btn>
        {!re && (rejecting ? <Btn color="#b3261e" onClick={reject} testid="ota-reject"><span>Confirm Reject</span></Btn> : <Btn color="#b3261e" onClick={() => { setRejecting(true); setErr(''); }} testid="ota-reject-open"><span>Reject Request</span></Btn>)}
        <Btn color="#0f8a8a" onClick={() => setCheck(checkOtSlot(db, r.id, input))} testid="ota-check-btn"><span>Check Availability</span></Btn>
        <Btn color="#1d7a43" onClick={confirm} testid="ota-schedule"><span>{re ? 'Confirm Reschedule' : 'Confirm OT Schedule'}</span></Btn>
      </Bar>
    </Dialog>
  );
}

function ChecklistDialog({ r, head, user, onClose, onDone, setErr }: { r: Row; head: React.ReactNode; user: any; onClose: () => void; onDone: (m: string) => void; setErr: (m: string) => void }) {
  const [cl, setCl] = useState<Record<string, boolean>>({ ...(r.checklist || {}) });
  const [consent, setConsent] = useState(String(r.consentStatus || 'Pending')); const [note, setNote] = useState(String(r.consentNote || ''));
  const all = PREOP_ITEMS.every((it) => cl[it.key]) && consent === 'Obtained';
  return (
    <Dialog title="Pre-operative Checklist & Consent" onClose={onClose} testid="ota" width={860}>{head}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px 20px', margin: '4px 0 10px' }}>
        {PREOP_ITEMS.map((it) => <label key={it.key} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, cursor: 'pointer' }}><input type="checkbox" style={{ width: 15, height: 15 }} checked={!!cl[it.key]} onChange={(e) => setCl((x) => ({ ...x, [it.key]: e.target.checked }))} data-testid={`ota-cl-${it.key}`} />{it.label}</label>)}
      </div>
      <div className="evs-grid2">
        <F label="Consent" req><select value={consent} onChange={(e) => setConsent(e.target.value)} data-testid="ota-consent">{CONSENT_STATES.map((c) => <option key={c}>{c}</option>)}</select></F>
        <F label="Consent note"><input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Signed by patient / relative, witness" data-testid="ota-consent-note" /></F>
      </div>
      <p className="evs-sub" style={{ margin: '6px 0 0' }}>Status after saving: <Badge v={all ? 'Ready for Surgery' : 'Pre-op Pending'} /></p>
      <Bar><Btn color="#6b7480" onClick={onClose}><span>Close</span></Btn><Btn onClick={() => { setErr(''); try { const x = saveOtChecklist(r.id, cl, consent, note, user); onDone(`${r.otNo}: checklist saved - ${x.status}.`); } catch (e) { setErr(errText(e)); } }} testid="ota-cl-save"><span>Save Checklist</span></Btn></Bar>
    </Dialog>
  );
}

function CompleteDialog({ r, a, head, user, onClose, onDone, setErr }: { r: Row; a?: Row; head: React.ReactNode; user: any; onClose: () => void; onDone: (m: string) => void; setErr: (m: string) => void }) {
  const db = useDb();
  const procs = db.services.filter((s) => s.status !== 'Inactive' && ['Procedure', 'Package', 'Other'].includes(String(s.category)));
  const payer = String(a?.billingCategory || 'General');
  const [f, setF] = useState({ procedureDone: String(r.procedure || ''), anaesthesiaType: 'General', findings: '', complications: '', postOpNotes: '', endDate: todayStr(), endTime: nowTime(), billable: true, serviceId: '', chargeAmount: '' });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  const pickService = (id: string) => setF((x) => ({ ...x, serviceId: id, chargeAmount: id ? String(tariffPrice(db, id, payer) || x.chargeAmount) : x.chargeAmount }));
  return (
    <Dialog title="Complete Surgery" onClose={onClose} testid="ota" width={900}>{head}
      <F label="Started"><span>{dt(r.startedAt)} · {r.otRoom} · {staffName(db, r.surgeonId)} / {staffName(db, r.anaesthetistId)}</span></F>
      <div className="evs-grid2">
        <F label="Procedure performed" req wide><input value={f.procedureDone} onChange={set('procedureDone')} data-testid="ota-proc" /></F>
        <F label="Anaesthesia" req><select value={f.anaesthesiaType} onChange={set('anaesthesiaType')} data-testid="ota-anaes">{ANAESTHESIA_TYPES.map((x) => <option key={x}>{x}</option>)}</select></F>
        <F label="Ended" req><span className="flex gap-1.5"><input type="date" value={f.endDate} max={todayStr()} onChange={set('endDate')} data-testid="ota-end-date" /><input type="time" value={f.endTime} onChange={set('endTime')} data-testid="ota-end-time" /></span></F>
        <F label="Findings" wide><textarea rows={2} value={f.findings} onChange={set('findings')} placeholder="Operative findings" data-testid="ota-findings" /></F>
        <F label="Complications" wide><input value={f.complications} onChange={set('complications')} placeholder="None" data-testid="ota-complications" /></F>
        <F label="Post-op notes / orders" req wide><textarea rows={3} value={f.postOpNotes} onChange={set('postOpNotes')} placeholder="Shift to ward / ICU, monitoring, drains, diet, medicines" data-testid="ota-postop" /></F>
      </div>
      <h4 style={{ fontSize: 13, fontWeight: 700, color: '#0d3b6e', borderBottom: '2px solid #bad7f2', padding: '4px 0', margin: '6px 0 10px' }}>Charge to IPD bill ({r.admissionNo})</h4>
      <div className="evs-grid2">
        <F label="Billable"><label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><input type="checkbox" style={{ width: 15, height: 15 }} checked={f.billable} onChange={(e) => setF((x) => ({ ...x, billable: e.target.checked }))} data-testid="ota-billable" /> Add this procedure to the IPD bill</label></F><span />
        {f.billable && <><F label="Service"><select value={f.serviceId} onChange={(e) => pickService(e.target.value)} data-testid="ota-service"><option value="">Select from service master (optional)</option>{procs.map((s) => <option key={s.id} value={s.id}>{s.name} · Rs. {tariffPrice(db, s.id, payer)}</option>)}</select></F>
          <F label="Charge (Rs.)" req><input type="number" min={0} value={f.chargeAmount} onChange={set('chargeAmount')} data-testid="ota-charge" /></F></>}
      </div>
      <Bar><Btn color="#6b7480" onClick={onClose}><span>Close</span></Btn><Btn color="#1d7a43" onClick={() => { setErr(''); try { completeOt(r.id, f, user); onDone(`${r.otNo} completed.${f.billable ? ' The charge will appear in IPD Billing for this admission.' : ''}`); } catch (e) { setErr(errText(e)); } }} testid="ota-complete"><span>Complete Surgery</span></Btn></Bar>
    </Dialog>
  );
}

// ---------------------------------------------------------------- OT rooms
/** OT rooms from the Rooms Master (room type "Operation Theatre"). Read only here: rooms and their status are kept in the master. */
function OtRoomsPanel() {
  const db = useDb(); const rooms = otRoomList(db);
  const active = (name: string) => db.otRequests.filter((o) => OT_HOLDS_SLOT.includes(String(o.status)) && o.otRoom === name);
  const today = db.otRequests.filter((o) => OT_HOLDS_SLOT.includes(String(o.status)) && otDay(o) === todayStr());
  return (
    <div data-testid="otm-rooms">
      <p className="evs-sub" style={{ margin: '0 0 8px' }}>OT rooms are read from the <b>Rooms Master</b> (Admin › Hospital Admin › Wards &amp; Rooms): rooms with room type <b>Operation Theatre</b>. Only rooms with status <b>Available</b> can be booked. Status changes (Maintenance, Out of Service) are made in the Rooms Master.</p>
      <table className="evs-table" style={{ maxWidth: 1000 }}>
        <thead><tr><th>SN</th><th>OT Room</th><th>Ward / Location</th><th>Status</th><th>Today</th><th>Active bookings</th><th>Description</th></tr></thead>
        <tbody>
          {rooms.map((x, i) => { const act = active(x.name); const t = today.filter((o) => o.otRoom === x.name).sort((a, b) => String(a.scheduledAt).localeCompare(String(b.scheduledAt))); return (
            <tr key={x.id} data-testid={`otm-room-${x.name}`}><td>{i + 1}</td><td><b>{x.name}</b></td><td>{x.ward || '-'}</td>
              <td><Badge v={x.status} />{x.status !== 'Available' && <div className="evs-sub">not bookable</div>}</td>
              <td>{t.length ? t.map((o) => <div key={o.id} className="evs-sub">{tm(o.scheduledAt)}-{tm(otEnd(o))} {o.otNo}</div>) : <span className="evs-sub">Free</span>}</td>
              <td>{act.length}{act.length > 0 && x.status !== 'Available' && <div className="evs-sub" style={{ color: '#b3261e' }}>Room not available: reschedule {act.map((o) => o.otNo).join(', ')}</div>}</td>
              <td>{x.notes || '-'}</td></tr>); })}
          {!rooms.length && <tr><td colSpan={7} className="evs-none" data-testid="otm-no-rooms">No OT room in the Rooms Master yet. Ask the administrator to add a room with room type <b>Operation Theatre</b> in Admin › Hospital Admin › Wards &amp; Rooms.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}

/** Full record of one OT request: the doctor's request, scheduling, schedule changes, pre-op, surgery, billing and history. */
export function OtDetail({ db, r }: { db: any; r: Row }) {
  const billed = r.billable && isBilled(`ot:${r.id}`); const s = otStatus(r);
  const H = ({ children }: { children: React.ReactNode }) => <h4 style={{ fontSize: 12.5, fontWeight: 700, color: '#0d3b6e', borderBottom: '1px solid #bad7f2', padding: '3px 0', margin: '10px 0 6px' }}>{children}</h4>;
  return (
    <div data-testid="ot-detail">
      <H>Doctor&apos;s request</H>
      <div className="evs-grid2">
        <F label="Procedure"><b>{r.procedure}</b></F><F label="Priority"><Badge v={otPriority(r.priority)} /></F>
        <F label="Reason"><span>{r.reason}</span></F><F label="Preferred date"><span>{r.plannedDate}</span></F>
        <F label="Requested by"><span>{staffName(db, r.doctorId)} · {dt(r.requestedAt)}</span></F><F label="Instructions"><span>{r.instructions || '-'}</span></F>
      </div>
      <H>Schedule · <Badge v={s} /></H>
      <div className="evs-grid2">
        <F label="OT room"><b>{r.otRoom || '-'}</b></F>
        <F label="Date / time"><span>{r.scheduledAt ? `${dt(r.scheduledAt)} - ${tm(otEnd(r))} (${r.durationMin} min)` : 'Not scheduled yet'}</span></F>
        <F label="Surgeon"><span>{staffName(db, r.surgeonId) || '-'}</span></F><F label="Anaesthetist"><span>{staffName(db, r.anaesthetistId) || '-'}</span></F>
        {r.scheduledBy && <F label="Booked by"><span>{r.scheduledBy}{r.scheduledOn ? ` · ${dt(r.scheduledOn)}` : ''}</span></F>}
        {r.scheduleRemarks && <F label="Reception remarks"><span>{r.scheduleRemarks}</span></F>}
        <F label="Pre-op checklist"><span>{PREOP_ITEMS.filter((it) => r.checklist?.[it.key]).length}/{PREOP_ITEMS.length} done</span></F>
        <F label="Consent"><span><Badge v={String(r.consentStatus || 'Pending')} /> {r.consentNote}</span></F>
        {s === 'Rejected' && <F label="Rejected" wide><span style={{ color: '#b3261e' }}>{r.rejectReason} · {r.rejectedBy} · {dt(r.rejectedAt)}</span></F>}
        {s === 'Cancelled' && <F label="Cancelled" wide><span style={{ color: '#b3261e' }}>{r.cancelReason} · {r.cancelledBy} · {dt(r.cancelledAt)}</span></F>}
      </div>
      {(r.scheduleHistory || []).length > 0 && <><H>Schedule change history</H>
        <table className="evs-table"><thead><tr><th>Changed</th><th>Previous room</th><th>Previous date / time</th><th>Previous team</th><th>By</th></tr></thead>
          <tbody>{(r.scheduleHistory as any[]).map((h, i) => <tr key={i}><td style={{ whiteSpace: 'nowrap' }}>{dt(h.changedAt)}</td><td>{h.otRoom}</td><td style={{ whiteSpace: 'nowrap' }}>{dt(h.scheduledAt)} ({h.durationMin} min)</td><td>{staffName(db, h.surgeonId)} / {staffName(db, h.anaesthetistId)}</td><td>{h.changedBy}</td></tr>)}</tbody></table></>}
      {r.startedAt && <><H>Surgery</H>
        <div className="evs-grid2">
          <F label="Surgery"><span>{dt(r.startedAt)} → {r.endedAt ? dt(r.endedAt) : 'in progress'}</span></F>
          {r.anaesthesiaType && <F label="Anaesthesia"><span>{r.anaesthesiaType}</span></F>}
          {r.procedureDone && <F label="Performed" wide><b>{r.procedureDone}</b></F>}
          {r.findings && <F label="Findings" wide><span style={{ whiteSpace: 'pre-wrap' }}>{r.findings}</span></F>}
          {r.complications && <F label="Complications" wide><span>{r.complications}</span></F>}
          {r.postOpNotes && <F label="Post-op notes" wide><span style={{ whiteSpace: 'pre-wrap' }}>{r.postOpNotes}</span></F>}
          {s === 'Completed' && <F label="IPD bill" wide><span>{r.billable ? <>{money(r.chargeAmount)} · {billed ? <b style={{ color: '#1d7a43' }}>billed</b> : 'to be billed in IPD Billing'}</> : 'Not billable'}</span></F>}
        </div></>}
      <H>Status history</H>
      <table className="evs-table"><thead><tr><th>Date / time</th><th>Status</th><th>By</th><th>Note</th></tr></thead>
        <tbody>{(r.history || []).map((h: any, i: number) => <tr key={i}><td style={{ whiteSpace: 'nowrap' }}>{dt(h.at)}</td><td><Badge v={String(h.status) === 'Approved' ? 'Requested' : String(h.status)} /></td><td>{h.by}</td><td>{h.note || ''}</td></tr>)}</tbody></table>
    </div>
  );
}
