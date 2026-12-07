"use client";

// One screen per imaging modality (X-Ray, Ultrasound, CT, MRI, Mammography, DEXA, Fluoroscopy).
// Worklist: the radiology orders of this modality from the doctor's requests and from manual orders, with the department steps before the scan
// (schedule, check-in, preparation, perform scan). Reporting, verification, final report and dispatch stay in the Radiology Workflow desk:
// the buttons here open the desk at that step for that request.
import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Plus, Save } from 'lucide-react';
import { useAuthStore } from '@/lib/store';
import { useDb, getDb, DbError, type Db, type Row } from '@/data/db';
import { ageOf, dateTimeOf, fullName, patientOf, staffName } from '@/data/receptionActions';
import { IONISING, sourceOf } from '@/data/labFlow';
import { equipStatus, roomBlockReason } from '@/data/equipmentStatus';
import {
  CONTRAST_USE, MOD_FLOW, MODALITY_PAGES, ROOM_STATUSES, cancelCheckIn, checkInPatient, contrastPlanned, deleteProtocol, deleteRoom, doseRegister, ensureModalitySetup,
  localDay, markNoShow, modStatus, nextFreeSlot, ordersOf, performScan, prepItemsFor, protocolFor, roomDay, savePreparation, saveProtocol, saveRoom, scheduleStudy, upcomingBookings,
  type ModStatus, type ProtocolInput, type RoomInput,
} from '@/data/radModality';
import { useMounted } from '@/features/admin/ui';
import { ErrorLine, Field, Modal, Shell, Tile, Toast } from './SamplePages';
import { NewRadiologyOrderDialog } from './InvestigationDesk';
import ReportViewer from './ReportViewer';

const msg = (e: unknown) => (e instanceof DbError ? e.message : e instanceof Error ? e.message : 'Something went wrong. Please try again.');
const nowLocal = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const toLocal = (iso?: unknown) => (iso ? new Date(new Date(String(iso)).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '');
const today = () => nowLocal().slice(0, 10);
const cls = 'inv-in';
const time = (iso?: unknown) => (iso ? new Date(String(iso)).toTimeString().slice(0, 5) : '');
type Flash = { k: 'ok' | 'bad'; t: string } | null;

/** Radiology staff (and admins) may schedule, check in, prepare and scan, and manage rooms and protocols. Others can only look. */
function useRadUser() {
  const user = useAuthStore((s) => s.user);
  const name = user?.name || 'Radiology staff';
  const allowed = /admin|super|radiol|imaging|radiograph|sonograph|diagnos|lab|technician/i.test(`${user?.role || ''} ${user?.department || ''}`);
  return { name, allowed };
}

const COLOR: Record<string, string> = {
  'New Order': '#e68a00', 'To Schedule': '#ef6c00', Scheduled: '#5c6bc0', 'No Show': '#8d6e63', Arrived: '#27a0c9', 'Ready for Scan': '#119c9c', 'Scan Done': '#6a1b9a',
  'Report Entered': '#8e24aa', Verified: '#1565c0', 'Final Report': '#2e7d32', Dispatched: '#1b5e20', Cancelled: '#9e9e9e',
};
const Badge = ({ s }: { s: string }) => <span style={{ background: COLOR[s] || '#5c6b7a', color: '#fff', padding: '1px 7px', borderRadius: 3, fontWeight: 600, whiteSpace: 'nowrap' }}>{s}</span>;
const TAT: Record<string, number> = { STAT: 60, Urgent: 240, Routine: 1440 };
const overdue = (o: Row) => { const st = modStatus(o); if (st === 'Dispatched' || st === 'Cancelled') return false; return (Date.now() - Date.parse(String(o.orderedAt || o.createdAt))) / 60000 > (TAT[String(o.priority)] || 1440); };
const age = (iso: unknown) => { const m = Math.max(0, Math.round((Date.now() - Date.parse(String(iso))) / 60000)); return m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${Math.floor(m / 1440)} d`; };
const DESK = (stage: string, o: Row) => `/diagnostics/investigation/radiology?stage=${stage}&q=${encodeURIComponent(String(o.requestNo))}`;

// ================================================================== the page
export default function ModalityPage({ slug }: { slug: string }) {
  const cfg = MODALITY_PAGES[slug]; const mod = cfg?.modality || '';
  const db = useDb(); const mounted = useMounted(); const { name, allowed } = useRadUser();
  const [tab, setTab] = useState<'work' | 'schedule' | 'rooms' | 'protocols' | 'dose'>('work');
  const [flash, setFlash] = useState<Flash>(null);
  useEffect(() => { if (mod) { try { ensureModalitySetup(mod, name); } catch { /* shown on the next save */ } } }, [mod, name]);
  if (!cfg) return <div className="py-16 text-center text-sm text-gray-500">Unknown modality.</div>;
  if (!mounted) return <div className="py-16 text-center text-sm text-gray-400">Loading...</div>;
  const ion = IONISING.includes(mod);
  const tabs: [typeof tab, string][] = [['work', 'Worklist'], ['schedule', 'Schedule'], ['rooms', 'Rooms & Machines'], ['protocols', 'Protocols'], ...(ion ? [['dose', 'Dose Register'] as [typeof tab, string]] : [])];
  const say = (k: 'ok' | 'bad', t: string) => setFlash({ k, t });
  return (
    <Shell title={`${cfg.title} · Radiology Modality`} testid={`modality-${slug}`}
      help={`${cfg.title} department screen. Every ${mod} order from the doctors and the radiology desk comes here: Schedule (room + time) → Check-in → Preparation checklist → Perform Scan. The report is then written, verified, finalized and dispatched in the Radiology Workflow; the buttons below open it at that step. After dispatch the report reaches the doctor's Test Results.`}>
      <div className="flex gap-1" style={{ margin: '4px 0 10px', borderBottom: '1px solid #c9d3de' }}>
        {tabs.map(([k, l]) => <button key={k} type="button" onClick={() => setTab(k)} data-testid={`mod-tab-${k}`} style={{ padding: '5px 14px', fontSize: 12.5, fontWeight: 600, background: tab === k ? '#1f6fb5' : '#eef2f6', color: tab === k ? '#fff' : '#334', border: '1px solid #c9d3de', borderBottom: 'none' }}>{l}</button>)}
      </div>
      {tab === 'work' && <Worklist db={db} mod={mod} name={name} allowed={allowed} say={say} />}
      {tab === 'schedule' && <ScheduleBoard db={db} mod={mod} />}
      {tab === 'rooms' && <RoomsTab db={db} mod={mod} name={name} allowed={allowed} say={say} />}
      {tab === 'protocols' && <ProtocolsTab db={db} mod={mod} name={name} allowed={allowed} say={say} />}
      {tab === 'dose' && <DoseTab db={db} mod={mod} />}
      <Toast t={flash} onClose={() => setFlash(null)} />
    </Shell>
  );
}

// ================================================================== Worklist
type Say = (k: 'ok' | 'bad', t: string) => void;
const TILES: { k: string; label: string; test: (o: Row) => boolean }[] = [
  { k: 'new', label: 'New Orders', test: (o) => modStatus(o) === 'New Order' },
  { k: 'unscheduled', label: 'To Schedule', test: (o) => ['To Schedule', 'No Show'].includes(modStatus(o)) },
  { k: 'today', label: "Today's Bookings", test: (o) => !!o.scheduledAt && localDay(String(o.scheduledAt)) === today() && ['Scheduled', 'Arrived', 'Ready for Scan'].includes(modStatus(o)) },
  { k: 'waiting', label: 'Arrived / In Prep', test: (o) => modStatus(o) === 'Arrived' },
  { k: 'ready', label: 'Ready for Scan', test: (o) => modStatus(o) === 'Ready for Scan' },
  { k: 'report', label: 'Awaiting Report', test: (o) => ['Scan Done', 'Report Entered'].includes(modStatus(o)) },
  { k: 'final', label: 'Verify / Finalize / Dispatch', test: (o) => ['Verified', 'Final Report'].includes(modStatus(o)) },
  { k: 'done', label: 'Dispatched Today', test: (o) => modStatus(o) === 'Dispatched' && localDay(String(o.reportDispatchedAt)) === today() },
  { k: 'overdue', label: 'Overdue (TAT)', test: overdue },
];
const TILE_BG = ['#e68a00', '#ef6c00', '#5c6bc0', '#27a0c9', '#119c9c', '#6a1b9a', '#1565c0', '#2e7d32', '#c62828'];

function Worklist({ db, mod, name, allowed, say }: { db: Db; mod: string; name: string; allowed: boolean; say: Say }) {
  const [tile, setTile] = useState(''); const [q, setQ] = useState(''); const [pri, setPri] = useState(''); const [src, setSrc] = useState(''); const [st, setSt] = useState('');
  const [sched, setSched] = useState<Row | null>(null); const [prep, setPrep] = useState<Row | null>(null); const [scan, setScan] = useState<Row | null>(null);
  const [noShow, setNoShow] = useState<Row | null>(null); const [details, setDetails] = useState<Row | null>(null); const [viewing, setViewing] = useState<Row | null>(null); const [newOrder, setNewOrder] = useState(false);
  const all = ordersOf(db, mod).filter((o) => modStatus(o) !== 'Cancelled');
  const needle = q.trim().toLowerCase();
  const rows = all.filter((o) => (!tile || TILES.find((t) => t.k === tile)!.test(o)) && (!pri || o.priority === pri) && (!src || sourceOf(o) === src) && (!st || modStatus(o) === st)
    && (!needle || [fullName(patientOf(db, o.patientId)), patientOf(db, o.patientId)?.uhid, o.requestNo, o.testName, o.bodyPart].some((v) => String(v || '').toLowerCase().includes(needle))))
    .sort((a, b) => { const ra = { STAT: 0, Urgent: 1 }[String(a.priority)] ?? 2; const rb = { STAT: 0, Urgent: 1 }[String(b.priority)] ?? 2; const fa = MOD_FLOW.indexOf(modStatus(a)) >= 9 ? 1 : 0; const fb = MOD_FLOW.indexOf(modStatus(b)) >= 9 ? 1 : 0;
      return fa - fb || ra - rb || String(a.scheduledAt || a.orderedAt).localeCompare(String(b.scheduledAt || b.orderedAt)); });
  const act = (fn: () => void, ok: string) => { try { if (!allowed) throw new DbError('Only radiology staff can do this.'); fn(); say('ok', ok); } catch (e) { say('bad', msg(e)); } };
  const btn = (label: string, onClick: () => void, id: string, red = false) => <button type="button" className={red ? 'inv-act' : 'inv-top'} style={red ? { color: '#c62828' } : undefined} onClick={onClick} data-testid={id}>{label}</button>;
  const link = (label: string, href: string, id: string) => <Link href={href} className="inv-top" style={{ display: 'inline-block' }} data-testid={id}>{label}</Link>;
  const actions = (o: Row) => {
    const s = modStatus(o); const id = String(o.requestNo).replace(/\W/g, '') + '-' + o.id;
    const pdf = String(o.finalFileData || o.fileData || '');
    return <div className="flex flex-wrap gap-1">
      {(s === 'New Order' || s === 'To Schedule' || s === 'No Show') && btn(s === 'No Show' ? 'Rebook' : 'Schedule', () => setSched(o), `mw-schedule-${o.id}`)}
      {s === 'Scheduled' && <>{btn('Check-in', () => act(() => checkInPatient(o.id, name), `${o.requestNo}: patient checked in. Next: Preparation checklist.`), `mw-checkin-${o.id}`)}{btn('Reschedule', () => setSched(o), `mw-resched-${o.id}`, true)}
        {Date.parse(String(o.scheduledAt)) <= Date.now() && btn('No Show', () => setNoShow(o), `mw-noshow-${o.id}`, true)}</>}
      {s === 'Arrived' && <>{btn('Preparation', () => setPrep(o), `mw-prep-${o.id}`)}{btn('Undo Check-in', () => act(() => cancelCheckIn(o.id, name), `${o.requestNo}: check-in undone; the booking stays.`), `mw-uncheck-${o.id}`, true)}</>}
      {s === 'Ready for Scan' && <>{btn('Perform Scan', () => setScan(o), `mw-scan-${o.id}`)}{btn('Edit Prep', () => setPrep(o), `mw-prep-${o.id}`, true)}</>}
      {s === 'Scan Done' && link('Enter Report', DESK('entry', o), `mw-report-${o.id}`)}
      {s === 'Report Entered' && link('Verify', DESK('verify', o), `mw-verify-${o.id}`)}
      {s === 'Verified' && link('Finalize', DESK('finalize', o), `mw-finalize-${o.id}`)}
      {s === 'Final Report' && link('Dispatch Report', DESK('print', o), `mw-dispatch-${o.id}`)}
      {pdf && btn('View Report', () => setViewing(o), `mw-view-${o.id}`, true)}
      <button type="button" className="inv-act" onClick={() => setDetails(o)} data-testid={`mw-details-${o.id}`} aria-label={`Details ${id}`}>Details</button>
    </div>;
  };
  return (<>
    {db.radRooms.filter((r) => r.modality === mod).map((r) => roomBlockReason(db, r)).filter(Boolean).map((b) => <p key={b} style={{ background: '#fdecea', border: '1px solid #f5c2c0', padding: '5px 10px', marginBottom: 6, color: '#b71c1c' }} data-testid="mw-room-blocked">{b}. No booking or scan in this room until it is back in service (<Link href="/diagnostics/equipment/downtime" className="evs-link">Equipment Management</Link>).</p>)}
    <div className="evd-tiles">{TILES.map((t, i) => <Tile key={t.k} id={`mw-${t.k}`} label={t.label} n={all.filter(t.test).length} bg={TILE_BG[i]} on={tile === t.k} onClick={() => setTile(tile === t.k ? '' : t.k)} />)}</div>
    <div className="evd-row flex flex-wrap gap-2 items-center" style={{ marginTop: 10 }}>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Patient, UHID, RAD No., study, region" style={{ width: 260 }} data-testid="mw-q" />
      <select value={pri} onChange={(e) => setPri(e.target.value)} data-testid="mw-pri"><option value="">All priorities</option><option>STAT</option><option>Urgent</option><option>Routine</option></select>
      <select value={src} onChange={(e) => setSrc(e.target.value)} data-testid="mw-src"><option value="">All sources</option><option>Doctor Requested</option><option>Manual Order</option></select>
      <select value={st} onChange={(e) => setSt(e.target.value)} data-testid="mw-status"><option value="">All statuses</option>{[...MOD_FLOW.slice(0, 3), 'No Show', ...MOD_FLOW.slice(3)].map((s) => <option key={s}>{s}</option>)}</select>
      {(tile || q || pri || src || st) && <button type="button" className="inv-act" onClick={() => { setTile(''); setQ(''); setPri(''); setSrc(''); setSt(''); }} data-testid="mw-clear">Clear</button>}
      {allowed && <button type="button" className="inv-top ml-auto" onClick={() => setNewOrder(true)} data-testid="mw-new-order"><Plus size={13} style={{ display: 'inline', marginRight: 3 }} />New Radiology Order</button>}
    </div>
    <div style={{ overflowX: 'auto', marginTop: 10, background: '#fff' }}>
      <table className="evs-table evd-table" data-testid="mw-table"><thead><tr>{['RAD No.', 'Patient', 'Study', 'Priority', 'Source', 'Referred by', 'Slot / Room', 'Status', 'Waiting', 'Action'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((o) => { const p = patientOf(db, o.patientId); const s = modStatus(o); const od = overdue(o);
          return (<tr key={o.id} data-mw={o.id} data-status={s}>
            <td><b>{o.requestNo}</b><div className="evs-sub">{dateTimeOf(o.orderedAt)}</div></td>
            <td>{fullName(p)}<div className="evs-sub">{p?.uhid} · {ageOf(p?.dob)} / {String(p?.gender || '').slice(0, 1)}</div></td>
            <td>{o.testName}<div className="evs-sub">{[o.bodyPart, o.laterality && o.laterality !== 'Not applicable' ? o.laterality : '', /yes/i.test(String(o.contrast)) ? 'with contrast' : '', o.protocolName && `protocol: ${o.protocolName}`].filter(Boolean).join(' · ')}</div></td>
            <td><span style={{ color: o.priority === 'STAT' ? '#c62828' : o.priority === 'Urgent' ? '#e65100' : undefined, fontWeight: o.priority === 'Routine' ? 400 : 700 }}>{o.priority}</span></td>
            <td>{sourceOf(o)}{o.externalReferrer ? <div className="evs-sub">{o.externalReferrer}</div> : null}</td>
            <td>{staffName(db, o.doctorId)}</td>
            <td data-testid={`mw-slot-${o.id}`}>{o.scheduledAt ? <>{dateTimeOf(o.scheduledAt)}<div className="evs-sub">{o.roomName || 'Room not set'}</div></> : <span className="evs-sub">Not booked</span>}</td>
            <td data-testid={`mw-st-${o.id}`}><Badge s={s} />{o.criticalFinding ? <div style={{ color: '#c62828', fontWeight: 700, fontSize: 11 }}>CRITICAL</div> : null}</td>
            <td style={{ color: od ? '#c62828' : undefined, fontWeight: od ? 700 : 400 }}>{s === 'Dispatched' ? <span className="evs-sub">done</span> : age(o.orderedAt)}{od ? <div style={{ fontSize: 11 }}>over TAT</div> : null}</td>
            <td>{actions(o)}</td></tr>); })}
          {!rows.length && <tr><td colSpan={10} className="evs-none">No {mod} study here.</td></tr>}</tbody></table>
    </div>
    {sched && <ScheduleForm mod={mod} o={sched} name={name} onClose={() => setSched(null)} onDone={(t) => { setSched(null); say('ok', t); }} />}
    {prep && <PrepForm mod={mod} o={prep} name={name} onClose={() => setPrep(null)} onDone={(t) => { setPrep(null); say('ok', t); }} />}
    {scan && <ScanForm mod={mod} o={scan} name={name} onClose={() => setScan(null)} onDone={(t) => { setScan(null); say('ok', t); }} />}
    {noShow && <NoShowForm o={noShow} onClose={() => setNoShow(null)} onSave={(r) => act(() => { markNoShow(noShow.id, name, r); setNoShow(null); }, `${noShow.requestNo}: marked as no-show. Rebook it when the patient returns.`)} />}
    {details && <StudyDetails o={getDb().diagnosticOrders.find((x) => x.id === details.id) || details} onClose={() => setDetails(null)} />}
    {viewing && <ReportViewer dataUrl={String(viewing.finalFileData || viewing.fileData)} fileName={String(viewing.finalFileName || viewing.fileName || `${viewing.requestNo}.pdf`)} title={`${viewing.requestNo} · ${viewing.testName}`} onClose={() => setViewing(null)} />}
    {newOrder && <NewRadiologyOrderDialog by={name} onClose={() => setNewOrder(false)} onDone={(no) => { setNewOrder(false); say('ok', `Order ${no} created. Studies of ${mod} appear here as New Orders: schedule them next.`); }} />}
  </>);
}

// ------------------------------------------------------------------ Schedule (book or move the scan)
function ScheduleForm({ mod, o, name, onClose, onDone }: { mod: string; o: Row; name: string; onClose: () => void; onDone: (t: string) => void }) {
  const db = useDb();
  const rooms = db.radRooms.filter((r) => r.modality === mod); const prots = db.radProtocols.filter((p) => p.modality === mod && p.active !== false);
  const best = protocolFor(db, o);
  const firstRoom = rooms.find((r) => r.id === o.roomId && r.status === 'Available') || rooms.find((r) => r.status === 'Available');
  const [f, setF] = useState({ roomId: String(firstRoom?.id || ''), protocolId: String(best?.id || ''), at: '', remarks: '', reason: '' });
  const minutes = Number(prots.find((p) => p.id === f.protocolId)?.minutes || rooms.find((r) => r.id === f.roomId)?.slotMinutes || 15);
  const day = (f.at || nowLocal()).slice(0, 10);
  useEffect(() => { if (f.roomId && !f.at) { const s = nextFreeSlot(getDb(), f.roomId, minutes, `${o.requestedFor && String(o.requestedFor) > today() ? `${o.requestedFor}T00:00` : nowLocal()}`, o.id); if (s) setF((x) => ({ ...x, at: s })); } }, [f.roomId, f.at, minutes, o.id, o.requestedFor]);
  const [err, setErr] = useState('');
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: e.target.value, ...(k === 'roomId' || k === 'protocolId' ? { at: '' } : {}) }));
  const moving = !!o.scheduledAt && !o.noShowAt;
  const save = () => { setErr(''); try { const r = scheduleStudy(o.id, { ...f, by: name }); onDone(`${o.requestNo}: ${moving ? 'moved' : 'booked'} for ${dateTimeOf(r.scheduledAt)} in ${r.roomName}. Next: Check-in when the patient arrives.`); } catch (e) { setErr(msg(e)); } };
  const booked = f.roomId ? roomDay(db, f.roomId, day).filter((b) => b.id !== o.id) : [];
  const p = patientOf(db, o.patientId); const prot = prots.find((x) => x.id === f.protocolId);
  return (
    <Modal title={`${moving ? 'Reschedule' : o.noShowAt ? 'Rebook' : 'Schedule'} Scan · ${o.requestNo}`} width={720} onClose={onClose} testid="mw-sched-form">
      <p style={{ marginBottom: 8 }}><b>{fullName(p)}</b> ({p?.uhid}) · {o.testName}{o.bodyPart ? ` · ${o.bodyPart}` : ''} · <b>{o.priority}</b>{o.requestedFor ? <span className="evs-sub"> · requested for {String(o.requestedFor)}</span> : null}</p>
      {modStatus(o) === 'New Order' && <p className="evs-sub" style={{ marginBottom: 6 }}>Booking also acknowledges the order in the Radiology Workflow.</p>}
      <ErrorLine err={err} id="mw-sched-error" />
      <div className="evs-grid3" style={{ gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: '4px 18px' }}>
        <Field l="Protocol"><select className={cls} value={f.protocolId} onChange={set('protocolId')} data-testid="mw-sched-protocol"><option value="">Select</option>{prots.map((x) => <option key={x.id} value={x.id}>{x.name} ({x.minutes} min)</option>)}</select></Field>
        <Field l="Room / machine"><select className={cls} value={f.roomId} onChange={set('roomId')} data-testid="mw-sched-room"><option value="">Select</option>{rooms.map((r) => { const b = roomBlockReason(db, r); return <option key={r.id} value={r.id} disabled={r.status !== 'Available' || !!b}>{r.name}{r.status !== 'Available' ? ` (${r.status})` : b ? ' (machine not in service)' : ''}</option>; })}</select></Field>
        <Field l="Date and time"><input className={cls} type="datetime-local" value={f.at} min={nowLocal()} onChange={set('at')} data-testid="mw-sched-at" /></Field>
        <Field l="Duration"><span>{minutes} min{prot?.contrast === 'Required' ? ' · contrast study' : ''}</span></Field>
      </div>
      {prot?.prep && <p style={{ background: '#fff8e1', border: '1px solid #ffe0a3', padding: '5px 8px', margin: '6px 0' }} data-testid="mw-sched-prep"><b>Tell the patient:</b> {prot.prep}</p>}
      <div style={{ margin: '6px 0' }}><b>{rooms.find((r) => r.id === f.roomId)?.name || 'Room'} on {day}:</b>{' '}
        {booked.length ? booked.map((b) => <span key={b.id} style={{ display: 'inline-block', margin: '2px 4px 2px 0', padding: '1px 6px', background: '#eef2f6', border: '1px solid #c9d3de' }}>{time(b.scheduledAt)}–{time(new Date(Date.parse(String(b.scheduledAt)) + Number(b.slotMinutes || 15) * 60000).toISOString())} {b.requestNo}</span>) : <span className="evs-sub">no other booking</span>}
        {f.roomId && <button type="button" className="inv-act" style={{ marginLeft: 6 }} onClick={() => { const s = nextFreeSlot(getDb(), f.roomId, minutes, f.at || nowLocal(), o.id); if (s) setF((x) => ({ ...x, at: s })); else setErr('No free slot left in this room on that day; choose another day or room.'); }} data-testid="mw-sched-next">Next free slot</button>}</div>
      {moving || o.noShowAt ? <Field l="Reason for change"><input className={cls} value={f.reason} onChange={set('reason')} placeholder="e.g. Patient asked, machine breakdown" data-testid="mw-sched-reason" /></Field>
        : <Field l="Remarks"><input className={cls} value={f.remarks} onChange={set('remarks')} data-testid="mw-sched-remarks" /></Field>}
      <div className="flex justify-end gap-2" style={{ marginTop: 10 }}><button type="button" className="inv-act" onClick={onClose}>Cancel</button><button type="button" className="inv-top" onClick={save} data-testid="mw-sched-save"><Save size={13} style={{ display: 'inline', marginRight: 4 }} />{moving ? 'Reschedule' : 'Book'}</button></div>
    </Modal>
  );
}

function NoShowForm({ o, onClose, onSave }: { o: Row; onClose: () => void; onSave: (r: string) => void }) {
  const [r, setR] = useState('');
  return (<Modal title={`No Show · ${o.requestNo}`} width={460} onClose={onClose} testid="mw-noshow-form">
    <p className="evs-sub" style={{ marginBottom: 6 }}>Booked for {dateTimeOf(o.scheduledAt)} in {o.roomName}. The slot is freed and the study goes back to "To Schedule".</p>
    <Field l="Remarks"><input className={cls} value={r} onChange={(e) => setR(e.target.value)} placeholder="e.g. Phone not answered" data-testid="mw-noshow-remarks" /></Field>
    <div className="flex justify-end gap-2" style={{ marginTop: 10 }}><button type="button" className="inv-act" onClick={onClose}>Cancel</button><button type="button" className="inv-top" onClick={() => onSave(r)} data-testid="mw-noshow-save">Mark No Show</button></div>
  </Modal>);
}

// ------------------------------------------------------------------ Preparation checklist
function PrepForm({ mod: m, o, name, onClose, onDone }: { mod: string; o: Row; name: string; onClose: () => void; onDone: (t: string) => void }) {
  const db = useDb(); const items = prepItemsFor(db, o);
  const old = (o.prepChecks as Record<string, boolean>) || {}; const ov = (o.prepValues as Record<string, string>) || {};
  const [checks, setChecks] = useState<Record<string, boolean>>(old);
  const [v, setV] = useState({ egfr: ov.egfr || '', creatinine: ov.creatinine || '', weight: ov.weight || '', height: ov.height || '', lmp: ov.lmp || '', notes: String(o.prepNotes || '') });
  const [err, setErr] = useState('');
  const contrast = contrastPlanned(db, o) && ['CT Scan', 'MRI'].includes(m);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => setV((x) => ({ ...x, [k]: e.target.value }));
  const save = () => { setErr(''); try { savePreparation(o.id, { checks, ...v }, name); onDone(`${o.requestNo}: preparation complete. Next: Perform Scan.`); } catch (e) { setErr(msg(e)); } };
  const p = patientOf(db, o.patientId); const prot = db.radProtocols.find((x) => x.id === o.protocolId);
  return (
    <Modal title={`Preparation · ${o.requestNo}`} width={680} onClose={onClose} testid="mw-prep-form">
      <p style={{ marginBottom: 6 }}><b>{fullName(p)}</b> ({p?.uhid}, {ageOf(p?.dob)} / {p?.gender}) · {o.testName}{o.protocolName ? ` · ${o.protocolName}` : ''}</p>
      {(o.allergy || o.implants || o.pregnant) && <p style={{ background: '#fff8e1', border: '1px solid #ffe0a3', padding: '5px 8px', marginBottom: 6 }} data-testid="mw-prep-alerts">From the request: {[o.allergy && `allergy ${o.allergy}`, o.implants && `implants ${o.implants}`, o.pregnant && `pregnancy ${o.pregnant}`, /yes/i.test(String(o.contrast)) && 'contrast asked'].filter(Boolean).join(' · ')}</p>}
      {prot?.prep && <p className="evs-sub" style={{ marginBottom: 6 }}>Protocol instructions: {prot.prep}</p>}
      <ErrorLine err={err} id="mw-prep-error" />
      <div style={{ border: '1px solid #c9d3de', padding: '6px 10px', marginBottom: 8 }} data-testid="mw-prep-list">
        {items.map((i) => <label key={i.k} className="flex items-start gap-2" style={{ padding: '3px 0' }}><input type="checkbox" checked={!!checks[i.k]} onChange={(e) => setChecks((c) => ({ ...c, [i.k]: e.target.checked }))} data-testid={`mw-prep-${i.k}`} /> <span>{i.label}</span></label>)}
        <button type="button" className="inv-act" style={{ marginTop: 4 }} onClick={() => setChecks(Object.fromEntries(items.map((i) => [i.k, true])))} data-testid="mw-prep-all">Tick all</button>
      </div>
      <div className="evs-grid3" style={{ gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: '4px 18px' }}>
        {contrast && <><Field l="eGFR (mL/min/1.73m²)"><input className={cls} value={v.egfr} onChange={set('egfr')} inputMode="decimal" data-testid="mw-prep-egfr" /></Field>
          <Field l="Serum creatinine (mg/dL)"><input className={cls} value={v.creatinine} onChange={set('creatinine')} inputMode="decimal" data-testid="mw-prep-creat" /></Field></>}
        {m === 'DEXA' && <><Field l="Weight (kg)"><input className={cls} value={v.weight} onChange={set('weight')} inputMode="decimal" data-testid="mw-prep-weight" /></Field>
          <Field l="Height (cm)"><input className={cls} value={v.height} onChange={set('height')} inputMode="decimal" data-testid="mw-prep-height" /></Field></>}
        {items.some((i) => i.k === 'preg') && <Field l="LMP (last period)"><input className={cls} type="date" value={v.lmp} max={today()} onChange={set('lmp')} data-testid="mw-prep-lmp" /></Field>}
      </div>
      <Field l="Notes"><input className={cls} value={v.notes} onChange={set('notes')} data-testid="mw-prep-notes" /></Field>
      <div className="flex justify-end gap-2" style={{ marginTop: 10 }}><button type="button" className="inv-act" onClick={onClose}>Cancel</button><button type="button" className="inv-top" onClick={save} data-testid="mw-prep-save"><Save size={13} style={{ display: 'inline', marginRight: 4 }} />Save Preparation</button></div>
    </Modal>
  );
}

// ------------------------------------------------------------------ Perform scan
function ScanForm({ mod: m, o, name, onClose, onDone }: { mod: string; o: Row; name: string; onClose: () => void; onDone: (t: string) => void }) {
  const db = useDb();
  const ion = IONISING.includes(m); const rooms = db.radRooms.filter((r) => r.modality === m); const prot = db.radProtocols.find((x) => x.id === o.protocolId);
  const p = patientOf(db, o.patientId); const female = String(p?.gender || '').toLowerCase().startsWith('f');
  const [f, setF] = useState({ by: name, at: nowLocal(), roomId: String(o.roomId || rooms.find((r) => r.status === 'Available')?.id || ''), views: String(prot?.views || ''), contrastGiven: contrastPlanned(db, o) ? 'IV' : 'None', contrastAgent: '', imagesCount: '',
    pregnancyCheck: female ? '' : 'Not applicable (male)', dose: '', doseUnit: String(prot?.drlUnit || ''), safetyChecked: !!(o.prepChecks as Row)?.screen, remarks: '' });
  const [err, setErr] = useState('');
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  const save = () => { setErr(''); try { const r = performScan(o.id, f); onDone(`${o.requestNo}: scan recorded${r.doseAboveDrl ? ' (dose ABOVE the reference level: flagged in the Dose Register)' : ''}. Next: Enter Report in the Radiology Workflow.`); } catch (e) { setErr(msg(e)); } };
  return (
    <Modal title={`Perform Scan · ${o.requestNo}`} width={700} onClose={onClose} testid="mw-scan-form">
      <p style={{ marginBottom: 6 }}><b>{fullName(p)}</b> ({p?.uhid}) · {o.testName}{o.bodyPart ? ` · ${o.bodyPart}` : ''}{o.laterality && o.laterality !== 'Not applicable' ? ` (${o.laterality})` : ''}{prot ? ` · ${prot.name}` : ''}</p>
      <p className="evs-sub" style={{ marginBottom: 6 }}>Checked in {dateTimeOf(o.arrivedAt)} · preparation by {o.prepBy} at {time(o.prepDoneAt)}{(o.prepValues as Row)?.egfr ? ` · eGFR ${(o.prepValues as Row).egfr}` : ''}</p>
      <ErrorLine err={err} id="mw-scan-error" />
      <div className="evs-grid3" style={{ gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: '4px 18px' }}>
        <Field l={m === 'Ultrasound' ? 'Sonographer' : 'Radiographer'}><input className={cls} value={f.by} onChange={set('by')} data-testid="mw-scan-by" /></Field>
        <Field l="Date and time"><input className={cls} type="datetime-local" value={f.at} max={nowLocal()} onChange={set('at')} data-testid="mw-scan-at" /></Field>
        <Field l="Room / machine"><select className={cls} value={f.roomId} onChange={set('roomId')} data-testid="mw-scan-room"><option value="">Select</option>{rooms.map((r) => { const b = roomBlockReason(db, r); return <option key={r.id} value={r.id} disabled={r.status !== 'Available' || !!b}>{r.name} · {r.machine}{b ? ' (machine not in service)' : ''}</option>; })}</select></Field>
        <Field l={m === 'MRI' ? 'Sequences' : 'Views'}><input className={cls} value={f.views} onChange={set('views')} data-testid="mw-scan-views" /></Field>
        <Field l="Contrast given"><select className={cls} value={f.contrastGiven} onChange={set('contrastGiven')} data-testid="mw-scan-contrast"><option>None</option><option>IV</option><option>Oral</option><option>Rectal</option></select></Field>
        {f.contrastGiven !== 'None' ? <Field l="Contrast agent and dose"><input className={cls} value={f.contrastAgent} onChange={set('contrastAgent')} placeholder={m === 'MRI' ? 'e.g. Gadobutrol 7.5 mL' : m === 'Fluoroscopy' ? 'e.g. Barium sulphate 250 mL' : 'e.g. Iohexol 350, 80 mL'} data-testid="mw-scan-agent" /></Field> : <span />}
        <Field l="Number of images"><input className={cls} value={f.imagesCount} onChange={set('imagesCount')} inputMode="numeric" data-testid="mw-scan-images" /></Field>
        {ion ? <Field l="Pregnancy check"><select className={cls} value={f.pregnancyCheck} onChange={set('pregnancyCheck')} data-testid="mw-scan-preg"><option value="">Select</option><option>Not applicable (male)</option><option>Not pregnant (confirmed)</option><option>Not applicable (age)</option><option>Pregnant</option></select></Field> : <span />}
        {ion && <><Field l={`Dose${prot?.drl ? ` (reference ${prot.drl} ${prot.drlUnit})` : ''}`}><input className={cls} value={f.dose} onChange={set('dose')} inputMode="decimal" data-testid="mw-scan-dose" /></Field>
          <Field l="Dose unit"><input className={cls} value={f.doseUnit} onChange={set('doseUnit')} placeholder="e.g. mGy (CTDIvol)" data-testid="mw-scan-unit" /></Field></>}
        {m === 'MRI' && <Field l="MRI safety"><label className="flex items-center gap-2"><input type="checkbox" checked={f.safetyChecked} onChange={(e) => setF((x) => ({ ...x, safetyChecked: e.target.checked }))} data-testid="mw-scan-safety" /> Re-checked at the magnet room door</label></Field>}
      </div>
      <Field l="Remarks"><textarea className={cls} rows={2} value={f.remarks} onChange={set('remarks')} style={{ width: '100%', border: '1px solid #b9c4d1', padding: '4px 8px' }} data-testid="mw-scan-remarks" /></Field>
      <div className="flex justify-end gap-2" style={{ marginTop: 10 }}><button type="button" className="inv-act" onClick={onClose}>Cancel</button><button type="button" className="inv-top" onClick={save} data-testid="mw-scan-save"><Save size={13} style={{ display: 'inline', marginRight: 4 }} />Save Scan</button></div>
    </Modal>
  );
}

// ------------------------------------------------------------------ Details: everything that happened to the study
function StudyDetails({ o, onClose }: { o: Row; onClose: () => void }) {
  const db = useDb(); const p = patientOf(db, o.patientId);
  const ev: [string, unknown, unknown, string][] = [
    ['Ordered', o.orderedAt, staffName(db, o.doctorId), [sourceOf(o), o.externalReferrer].filter(Boolean).join(' · ')],
    ...((o.scheduleLog as Row[]) || []).map((l) => [String(l.action), l.at, l.by, [l.slot && `slot ${dateTimeOf(l.slot)}`, l.room, l.reason].filter(Boolean).join(' · ')] as [string, unknown, unknown, string]),
    ['Acknowledged', o.acknowledgedAt, o.acknowledgedBy, String(o.ackRemarks || '')],
    ['Checked in', o.arrivedAt, o.arrivedBy, ''],
    ['Preparation done', o.prepDoneAt, o.prepBy, [Object.keys((o.prepChecks as Row) || {}).filter((k) => (o.prepChecks as Row)[k]).length + ' checks', (o.prepValues as Row)?.egfr && `eGFR ${(o.prepValues as Row).egfr}`, o.prepNotes].filter(Boolean).join(' · ')],
    ['Scan done', o.processingAt, o.processedBy, [o.instrument, o.views, o.contrastGiven && o.contrastGiven !== 'None' ? `${o.contrastGiven} ${o.contrastAgent || ''}` : '', o.imagesCount && `${o.imagesCount} images`, o.radiationDose && `dose ${o.radiationDose}${o.doseAboveDrl ? ' (above DRL)' : ''}`].filter(Boolean).join(' · ')],
    ['Report entered', o.resultEnteredAt, o.resultEnteredBy, String(o.labDoctor || '')],
    ['Verified', o.verifiedAt, o.verifiedBy, ''],
    ['Final report', o.finalizedAt, o.finalizedBy, ''],
    ['Report dispatched', o.reportDispatchedAt, o.reportDispatchedBy, 'visible in the doctor\'s Test Results'],
  ].filter((e) => e[1]) as [string, unknown, unknown, string][];
  ev.sort((a, b) => String(a[1]).localeCompare(String(b[1])));
  return (<Modal title={`${o.requestNo} · ${o.testName}`} width={720} onClose={onClose} testid="mw-details">
    <p style={{ marginBottom: 6 }}><b>{fullName(p)}</b> · {p?.uhid} · {ageOf(p?.dob)} / {p?.gender} · Status <Badge s={modStatus(o)} /></p>
    <p className="evs-sub" style={{ marginBottom: 8 }}>Clinical history: {String(o.clinicalHistory || '-')} · Provisional diagnosis: {String(o.provisionalDiagnosis || '-')}</p>
    <table className="evs-table" style={{ width: '100%' }}><thead><tr><th>Step</th><th>When</th><th>By</th><th>Details</th></tr></thead>
      <tbody>{ev.map((e, i) => <tr key={i}><td><b>{e[0]}</b></td><td>{dateTimeOf(String(e[1]))}</td><td>{String(e[2] || '')}</td><td>{e[3]}</td></tr>)}</tbody></table>
  </Modal>);
}

// ================================================================== Schedule board: the day of every room
function ScheduleBoard({ db, mod }: { db: Db; mod: string }) {
  const [day, setDay] = useState(today());
  const rooms = db.radRooms.filter((r) => r.modality === mod);
  const unbooked = ordersOf(db, mod).filter((o) => ['New Order', 'To Schedule', 'No Show'].includes(modStatus(o)));
  return (<>
    <div className="evd-row flex gap-2 items-center"><b>Date</b><input type="date" value={day} onChange={(e) => setDay(e.target.value)} data-testid="sb-day" />
      <button type="button" className="inv-act" onClick={() => setDay(today())}>Today</button>
      <span className="evs-sub">Waiting to be booked: <b data-testid="sb-unbooked">{unbooked.length}</b></span></div>
    <div className="flex flex-wrap gap-3" style={{ marginTop: 10 }} data-testid="sb-board">
      {rooms.map((r) => { const list = roomDay(db, r.id, day); const busy = list.reduce((a, b) => a + Number(b.slotMinutes || r.slotMinutes || 15), 0);
        const open = (Number(r.openTo.slice(0, 2)) * 60 + Number(r.openTo.slice(3))) - (Number(r.openFrom.slice(0, 2)) * 60 + Number(r.openFrom.slice(3)));
        return (<div key={r.id} style={{ width: 330, background: '#fff', border: '1px solid #c9d3de' }} data-testid={`sb-room-${r.id}`}>
          <div style={{ background: r.status === 'Available' ? '#1f6fb5' : '#9e9e9e', color: '#fff', padding: '5px 8px' }}><b>{r.name}</b> · {r.openFrom}–{r.openTo}<div style={{ fontSize: 11 }}>{r.machine} · {r.status} · {list.length} booked · {Math.round((busy / Math.max(open, 1)) * 100)}% used</div></div>
          {list.map((b) => { const p = patientOf(db, b.patientId); return <div key={b.id} style={{ padding: '4px 8px', borderBottom: '1px solid #eef1f4', fontSize: 12 }} data-testid={`sb-slot-${b.id}`}>
            <b>{time(b.scheduledAt)}</b> ({b.slotMinutes || r.slotMinutes} min) · {b.requestNo} <Badge s={modStatus(b)} /><div>{fullName(p)} · {b.testName}{b.priority !== 'Routine' ? <b style={{ color: '#c62828' }}> · {b.priority}</b> : null}</div></div>; })}
          {!list.length && <div className="evs-none" style={{ padding: 8 }}>No booking.</div>}
        </div>); })}
      {!rooms.length && <p className="evs-none">No room for {mod}. Add one under Rooms &amp; Machines.</p>}
    </div>
  </>);
}

// ================================================================== Rooms & Machines (add, edit, delete)
const EMPTY_ROOM = (mod: string): RoomInput => ({ modality: mod, name: '', machine: '', aeTitle: '', status: 'Available', slotMinutes: 15, openFrom: '08:00', openTo: '20:00', notes: '', equipmentId: '' });
function RoomsTab({ db, mod, name, allowed, say }: { db: Db; mod: string; name: string; allowed: boolean; say: Say }) {
  const [edit, setEdit] = useState<{ id: string | null; f: RoomInput } | null>(null); const [del, setDel] = useState<Row | null>(null); const [err, setErr] = useState('');
  const rooms = db.radRooms.filter((r) => r.modality === mod);
  const save = () => { setErr(''); try { if (!allowed) throw new DbError('Only radiology staff can change rooms.'); const isNew = !edit!.id; const r = saveRoom(edit!.id, edit!.f, name); const n = upcomingBookings(getDb(), r.id).length; setEdit(null); say('ok', `${r.name} ${isNew ? 'added' : 'saved'}.${r.status !== 'Available' && n ? ` It has ${n} booking(s) not yet scanned: reschedule them.` : ''}`); } catch (e) { setErr(msg(e)); } };
  const set = (k: keyof RoomInput) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setEdit((x) => x && ({ ...x, f: { ...x.f, [k]: e.target.value } }));
  return (<>
    <div className="evd-row flex">{allowed && <button type="button" className="inv-top ml-auto" onClick={() => { setErr(''); setEdit({ id: null, f: EMPTY_ROOM(mod) }); }} data-testid="room-new"><Plus size={13} style={{ display: 'inline', marginRight: 3 }} />Add Room</button>}</div>
    <table className="evs-table evd-table" style={{ marginTop: 8, background: '#fff' }} data-testid="room-table"><thead><tr>{['Room', 'Machine', 'Register', 'AE Title', 'Hours', 'Slot', 'Status', 'Today', 'Upcoming', 'Action'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{rooms.map((r) => { const eq = r.equipmentId ? db.equipment.find((e) => e.id === r.equipmentId) : undefined; const es = eq ? equipStatus(db, eq) : '';
        return <tr key={r.id} data-room={r.name}><td><b>{r.name}</b>{r.notes ? <div className="evs-sub">{r.notes}</div> : null}</td><td>{r.machine}</td>
        <td data-testid={`room-eq-${r.name}`}>{eq ? <>{eq.assetNo}<div style={{ color: ['Online', 'Maintenance overdue'].includes(es) ? '#2e7d32' : '#c62828', fontWeight: 600, fontSize: 11.5 }}>{es}</div></> : <span className="evs-sub">not linked</span>}</td>
        <td>{r.aeTitle}</td><td>{r.openFrom}–{r.openTo}</td><td>{r.slotMinutes} min</td>
        <td><span style={{ color: r.status === 'Available' ? '#2e7d32' : '#c62828', fontWeight: 600 }}>{r.status}</span></td><td>{roomDay(db, r.id, today()).length}</td><td>{upcomingBookings(db, r.id).length}</td>
        <td>{allowed && <><button type="button" className="inv-act" onClick={() => { setErr(''); setEdit({ id: r.id, f: { modality: r.modality, name: r.name, machine: r.machine, aeTitle: r.aeTitle || '', status: r.status, slotMinutes: r.slotMinutes, openFrom: r.openFrom, openTo: r.openTo, notes: r.notes || '', equipmentId: String(r.equipmentId || '') } }); }} data-testid={`room-edit-${r.name}`}>Edit</button>{' '}
          <button type="button" className="inv-act" style={{ color: '#c62828' }} onClick={() => setDel(r)} data-testid={`room-del-${r.name}`}>Delete</button></>}</td></tr>; })}
        {!rooms.length && <tr><td colSpan={10} className="evs-none">No room yet.</td></tr>}</tbody></table>
    {edit && <Modal title={edit.id ? `Edit Room · ${edit.f.name}` : `Add ${mod} Room`} width={620} onClose={() => setEdit(null)} testid="room-form">
      <ErrorLine err={err} id="room-error" />
      <div className="evs-grid3" style={{ gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: '4px 18px' }}>
        <Field l="Room name"><input className={cls} value={edit.f.name} onChange={set('name')} data-testid="room-name" /></Field>
        <Field l="Machine (make / model)"><input className={cls} value={edit.f.machine} onChange={set('machine')} data-testid="room-machine" /></Field>
        <Field l="DICOM AE title"><input className={cls} value={edit.f.aeTitle} onChange={set('aeTitle')} placeholder="e.g. CT1" data-testid="room-ae" /></Field>
        <Field l="Status"><select className={cls} value={edit.f.status} onChange={set('status')} data-testid="room-status">{ROOM_STATUSES.map((s) => <option key={s}>{s}</option>)}</select></Field>
        <Field l="Opens"><input className={cls} type="time" value={edit.f.openFrom} onChange={set('openFrom')} data-testid="room-from" /></Field>
        <Field l="Closes"><input className={cls} type="time" value={edit.f.openTo} onChange={set('openTo')} data-testid="room-to" /></Field>
        <Field l="Slot length (min)"><input className={cls} value={String(edit.f.slotMinutes)} onChange={set('slotMinutes')} inputMode="numeric" data-testid="room-slot" /></Field>
        <Field l="Notes"><input className={cls} value={edit.f.notes} onChange={set('notes')} data-testid="room-notes" /></Field>
        <Field l="Machine in register"><select className={cls} value={edit.f.equipmentId || ''} onChange={set('equipmentId')} data-testid="room-equipment"><option value="">Not linked</option>{db.equipment.filter((e) => !e.retired && (e.category === 'Imaging' || e.department === 'Radiology')).map((e) => <option key={e.id} value={e.id}>{e.assetNo} · {e.name}</option>)}</select></Field>
      </div>
      <div className="flex justify-end gap-2" style={{ marginTop: 10 }}><button type="button" className="inv-act" onClick={() => setEdit(null)}>Cancel</button><button type="button" className="inv-top" onClick={save} data-testid="room-save"><Save size={13} style={{ display: 'inline', marginRight: 4 }} />Save</button></div>
    </Modal>}
    {del && <Modal title={`Delete ${del.name}?`} width={440} onClose={() => setDel(null)} testid="room-del-confirm">
      <p style={{ marginBottom: 10 }}>The room is removed from this modality. Rooms with bookings or past scans cannot be deleted.</p>
      <div className="flex justify-end gap-2"><button type="button" className="inv-act" onClick={() => setDel(null)}>Cancel</button><button type="button" className="inv-top" style={{ background: '#c62828' }} onClick={() => { try { deleteRoom(del.id); say('ok', `${del.name} deleted.`); } catch (e) { say('bad', msg(e)); } setDel(null); }} data-testid="room-del-yes">Delete</button></div>
    </Modal>}
  </>);
}

// ================================================================== Protocols (add, edit, delete)
const EMPTY_PROT = (mod: string): ProtocolInput => ({ modality: mod, name: '', bodyPart: '', views: '', contrast: 'No', minutes: 15, drl: '', drlUnit: '', prep: '', active: true });
function ProtocolsTab({ db, mod, name, allowed, say }: { db: Db; mod: string; name: string; allowed: boolean; say: Say }) {
  const [edit, setEdit] = useState<{ id: string | null; f: ProtocolInput } | null>(null); const [del, setDel] = useState<Row | null>(null); const [err, setErr] = useState('');
  const ion = IONISING.includes(mod); const list = db.radProtocols.filter((p) => p.modality === mod);
  const used = useMemo(() => { const m: Record<string, number> = {}; db.diagnosticOrders.forEach((o) => { if (o.protocolId) m[String(o.protocolId)] = (m[String(o.protocolId)] || 0) + 1; }); return m; }, [db.diagnosticOrders]);
  const save = () => { setErr(''); try { if (!allowed) throw new DbError('Only radiology staff can change protocols.'); const isNew = !edit!.id; const p = saveProtocol(edit!.id, edit!.f, name); setEdit(null); say('ok', `Protocol ${p.name} ${isNew ? 'added' : 'saved'}.`); } catch (e) { setErr(msg(e)); } };
  const set = (k: keyof ProtocolInput) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setEdit((x) => x && ({ ...x, f: { ...x.f, [k]: e.target.value } }));
  return (<>
    <div className="evd-row flex"><span className="evs-sub">The exam master of {mod}: views/sequences, contrast, duration (used for booking), {ion ? 'reference dose (DRL, used to flag high doses), ' : ''}and the patient instructions.</span>
      {allowed && <button type="button" className="inv-top ml-auto" onClick={() => { setErr(''); setEdit({ id: null, f: EMPTY_PROT(mod) }); }} data-testid="prot-new"><Plus size={13} style={{ display: 'inline', marginRight: 3 }} />Add Protocol</button>}</div>
    <table className="evs-table evd-table" style={{ marginTop: 8, background: '#fff' }} data-testid="prot-table"><thead><tr>{['Protocol', 'Region', mod === 'MRI' ? 'Sequences' : 'Views', 'Contrast', 'Duration', ...(ion ? ['Reference dose'] : []), 'Patient preparation', 'Used', 'Status', 'Action'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{list.map((p) => <tr key={p.id} data-prot={p.name}><td><b>{p.name}</b></td><td>{p.bodyPart}</td><td>{p.views}</td><td>{p.contrast}</td><td>{p.minutes} min</td>{ion && <td>{p.drl ? `${p.drl} ${p.drlUnit}` : '-'}</td>}<td style={{ maxWidth: 260 }}>{p.prep}</td><td>{used[p.id] || 0}</td>
        <td>{p.active !== false ? 'Active' : <span style={{ color: '#9e9e9e' }}>Inactive</span>}</td>
        <td>{allowed && <><button type="button" className="inv-act" onClick={() => { setErr(''); setEdit({ id: p.id, f: { modality: p.modality, name: p.name, bodyPart: p.bodyPart || '', views: p.views, contrast: p.contrast, minutes: p.minutes, drl: p.drl || '', drlUnit: p.drlUnit || '', prep: p.prep || '', active: p.active !== false } }); }} data-testid={`prot-edit-${p.name}`}>Edit</button>{' '}
          <button type="button" className="inv-act" style={{ color: '#c62828' }} onClick={() => setDel(p)} data-testid={`prot-del-${p.name}`}>Delete</button></>}</td></tr>)}
        {!list.length && <tr><td colSpan={10} className="evs-none">No protocol yet.</td></tr>}</tbody></table>
    {edit && <Modal title={edit.id ? `Edit Protocol · ${edit.f.name}` : `Add ${mod} Protocol`} width={660} onClose={() => setEdit(null)} testid="prot-form">
      <ErrorLine err={err} id="prot-error" />
      <div className="evs-grid3" style={{ gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: '4px 18px' }}>
        <Field l="Protocol name"><input className={cls} value={edit.f.name} onChange={set('name')} data-testid="prot-name" /></Field>
        <Field l="Region / keywords"><input className={cls} value={edit.f.bodyPart} onChange={set('bodyPart')} placeholder="used to suggest it for a study" data-testid="prot-region" /></Field>
        <Field l={mod === 'MRI' ? 'Sequences' : 'Views'}><input className={cls} value={edit.f.views} onChange={set('views')} data-testid="prot-views" /></Field>
        <Field l="Contrast"><select className={cls} value={edit.f.contrast} onChange={set('contrast')} data-testid="prot-contrast">{CONTRAST_USE.map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field l="Duration (min)"><input className={cls} value={String(edit.f.minutes)} onChange={set('minutes')} inputMode="numeric" data-testid="prot-minutes" /></Field>
        <Field l="Status"><label className="flex items-center gap-2"><input type="checkbox" checked={edit.f.active} onChange={(e) => setEdit((x) => x && ({ ...x, f: { ...x.f, active: e.target.checked } }))} data-testid="prot-active" /> Active</label></Field>
        {ion && <><Field l="Reference dose (DRL)"><input className={cls} value={edit.f.drl} onChange={set('drl')} inputMode="decimal" data-testid="prot-drl" /></Field>
          <Field l="Dose unit"><input className={cls} value={edit.f.drlUnit} onChange={set('drlUnit')} placeholder="e.g. mGy (CTDIvol)" data-testid="prot-unit" /></Field></>}
      </div>
      <Field l="Patient preparation"><textarea className={cls} rows={2} value={edit.f.prep} onChange={set('prep')} style={{ width: '100%', border: '1px solid #b9c4d1', padding: '4px 8px' }} data-testid="prot-prep" /></Field>
      <div className="flex justify-end gap-2" style={{ marginTop: 10 }}><button type="button" className="inv-act" onClick={() => setEdit(null)}>Cancel</button><button type="button" className="inv-top" onClick={save} data-testid="prot-save"><Save size={13} style={{ display: 'inline', marginRight: 4 }} />Save</button></div>
    </Modal>}
    {del && <Modal title={`Delete protocol ${del.name}?`} width={440} onClose={() => setDel(null)} testid="prot-del-confirm">
      <p style={{ marginBottom: 10 }}>Protocols already used for a study cannot be deleted; mark them inactive instead.</p>
      <div className="flex justify-end gap-2"><button type="button" className="inv-act" onClick={() => setDel(null)}>Cancel</button><button type="button" className="inv-top" style={{ background: '#c62828' }} onClick={() => { try { deleteProtocol(del.id); say('ok', `Protocol ${del.name} deleted.`); } catch (e) { say('bad', msg(e)); } setDel(null); }} data-testid="prot-del-yes">Delete</button></div>
    </Modal>}
  </>);
}

// ================================================================== Dose register (ionising modalities)
function DoseTab({ db, mod }: { db: Db; mod: string }) {
  const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [high, setHigh] = useState(false);
  const rows = doseRegister(db, mod).filter((o) => (!from || localDay(String(o.processingAt)) >= from) && (!to || localDay(String(o.processingAt)) <= to) && (!high || o.doseAboveDrl));
  return (<>
    <div className="evd-row flex gap-2 items-center"><span>From</span><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} data-testid="dose-from" /><span>To</span><input type="date" value={to} onChange={(e) => setTo(e.target.value)} data-testid="dose-to" />
      <label className="flex items-center gap-1"><input type="checkbox" checked={high} onChange={(e) => setHigh(e.target.checked)} data-testid="dose-high" /> Only above reference level</label>
      <span className="evs-sub ml-auto">{rows.length} exposure{rows.length === 1 ? '' : 's'} · {rows.filter((r) => r.doseAboveDrl).length} above DRL</span></div>
    <table className="evs-table evd-table" style={{ marginTop: 8, background: '#fff' }} data-testid="dose-table"><thead><tr>{['Date', 'RAD No.', 'Patient', 'UHID', 'Study / protocol', 'Room', 'Dose', 'Reference', 'Patient total (12 months)', 'Pregnancy check', 'Radiographer'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{rows.map((o) => { const p = patientOf(db, o.patientId); const pr = db.radProtocols.find((x) => x.id === o.protocolId);
        return <tr key={o.id} data-dose={o.requestNo} style={o.doseAboveDrl ? { background: '#fdecea' } : undefined}><td>{dateTimeOf(o.processingAt)}</td><td>{o.requestNo}</td><td>{fullName(p)}</td><td>{p?.uhid}</td><td>{o.testName}{o.protocolName ? <div className="evs-sub">{o.protocolName}</div> : null}</td><td>{o.roomName}</td>
          <td><b>{String(o.doseValue)} {o.doseUnit}</b>{o.doseAboveDrl ? <div style={{ color: '#c62828', fontWeight: 700, fontSize: 11 }}>ABOVE DRL</div> : null}</td><td>{pr?.drl ? `${pr.drl} ${pr.drlUnit}` : '-'}</td><td>{Math.round(o.cumulative * 100) / 100} {o.doseUnit}</td><td>{o.pregnancyCheck}</td><td>{o.processedBy}</td></tr>; })}
        {!rows.length && <tr><td colSpan={11} className="evs-none">No exposure recorded.</td></tr>}</tbody></table>
  </>);
}
