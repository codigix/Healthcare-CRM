"use client";

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { CalendarCheck, ChevronDown, ChevronRight, Eraser, Eye, Send, Upload } from 'lucide-react';
import { getDb, useDb, type Row } from '@/data/db';
import { ageOf, dateTimeOf, fullName, patientOf, staffName } from '@/data/receptionActions';
import { dispatchSimpleReport, modalityOf, simpleStageOf, sourceOf, type SimpleStage } from '@/data/labFlow';
import { requestNoOf } from '@/data/diagnostics';
import { pdfNameOf, pdfOf } from '@/data/reportCenter';
import { localDate, todayStr } from '@/data/slots';
import { ErBadge } from '@/features/common/ErBadge';
import { useMounted } from '@/features/admin/ui';
import { NewLabOrderDialog, NewRadiologyOrderDialog } from './InvestigationDesk';
import { PRIORITY_COLOR, ScheduleDialog, UploadDialog } from './OrderDialogs';
import ReportViewer from './ReportViewer';
import { BarcodeTable, CollectForm, LabelViewer, SampleDetails, Toast, useLabUser } from './SamplePages';

// Orders Management: the one place where lab and radiology orders are worked on, from the doctor's request to the report sent back.
// Nothing is copied: every row is a diagnosticOrders record and every button uses the existing workflow functions (labFlow).
//   Laboratory: set collection date -> collect sample -> upload report -> send to doctor
//   Radiology:  set scan date -> upload report -> send to doctor

/** 'Scan Date' is the radiology step for the pending orders: they wait for their scan date. 'Barcode' shows the label printing screen. */
type Tab = SimpleStage | 'All' | 'Scan Date' | 'Barcode';
export type OrdersView = 'today' | 'referral';

const STAGE_COLOR: Record<SimpleStage, string> = { Pending: '#b86a1a', Scheduled: '#1579bd', 'Sample Collected': '#0e8080', 'Report Ready': '#7b52c7', Dispatched: '#1d7a43', Cancelled: '#6b7684' };
/** Each department has its own steps, so each has its own row of tabs. Radiology has no sample. */
const WORK_TABS: Record<'Laboratory' | 'Radiology', { color: string; steps: [Tab, string][] }> = {
  Laboratory: { color: '#1565c0', steps: [['Pending', 'Pending Orders'], ['Scheduled', 'Collect Sample'], ['Barcode', 'Barcode Printing'], ['Sample Collected', 'Upload Report'], ['Report Ready', 'Send to Doctor'], ['Dispatched', 'View Report']] },
  Radiology: { color: '#6a1b9a', steps: [['Pending', 'Pending Orders'], ['Scan Date', 'Set Scan Date'], ['Scheduled', 'Upload Report'], ['Report Ready', 'Send to Doctor'], ['Dispatched', 'View Report']] },
};
function waitingFor(o: Row): string {
  const rad = o.category === 'Radiology';
  return { Pending: rad ? 'Scan date' : 'Collection date', Scheduled: rad ? 'Scan and report upload' : 'Sample collection', 'Sample Collected': 'Report upload', 'Report Ready': 'Sending to doctor', Dispatched: 'Done (report with doctor)', Cancelled: 'Cancelled' }[simpleStageOf(o)];
}
const isOpen = (o: Row) => !['Dispatched', 'Cancelled'].includes(simpleStageOf(o));
const PRIORITY_ORDER = Object.keys(PRIORITY_COLOR);
const priorityOf = (o: Row) => String(o.priority || 'Routine');
const dayOf = (o: Row) => localDate(new Date(String(o.orderedAt || o.createdAt || '')));
/** Turn-around target from order to report dispatch, by priority. */
const TAT_MIN: Record<string, number> = { Emergency: 60, STAT: 60, Urgent: 240, Routine: 1440 };
const waitMin = (o: Row) => Math.max(0, Math.round((Date.parse(String(o.reportDispatchedAt || '')) || Date.now()) - Date.parse(String(o.orderedAt || o.createdAt || ''))) / 60000);
const fmtWait = (m: number) => (m < 60 ? `${Math.round(m)} min` : m < 1440 ? `${Math.floor(m / 60)} h ${Math.round(m % 60)} min` : `${Math.floor(m / 1440)} d ${Math.floor((m % 1440) / 60)} h`);
const overdue = (o: Row) => isOpen(o) && waitMin(o) > (TAT_MIN[priorityOf(o)] || 1440);

const VIEWS: Record<OrdersView, { title: string; help: string; pick: (o: Row) => boolean }> = {
  today: { title: "Today's Orders", help: 'All lab and radiology orders placed today, plus older orders that are not finished yet or were sent to the doctor today. For older finished orders choose the dates or search.', pick: (o) => dayOf(o) === todayStr() || isOpen(o) || localDate(new Date(String(o.reportDispatchedAt || ''))) === todayStr() },
  referral: { title: 'Referral Orders', help: 'Orders referred by an outside doctor or clinic (manual orders with an outside referrer).', pick: (o) => !!String(o.externalReferrer || '').trim() },
};

export default function OrdersBoard({ view, initialQ = '', initialDept = '', barcode = false }: { view: OrdersView; initialQ?: string; initialDept?: string; barcode?: boolean }) {
  const db = useDb(); const mounted = useMounted(); const V = VIEWS[view]; const { name: by, allowed } = useLabUser();
  // Opens on Laboratory; a link that searches for an order looks in both departments.
  const home = view === 'today' ? 'Laboratory' : 'all';
  const [dept, setDept] = useState(['Laboratory', 'Radiology'].includes(initialDept) ? initialDept : initialQ ? 'all' : home); const [src, setSrc] = useState<'all' | 'doctor' | 'manual'>('all');
  const [state, setState] = useState<'all' | 'open' | 'done' | 'overdue'>('all'); const [q, setQ] = useState(initialQ); const [pri, setPri] = useState('all');
  const [tab, setTab] = useState<Tab>(barcode ? 'Barcode' : 'All'); const [from, setFrom] = useState(''); const [to, setTo] = useState('');
  const [dialog, setDialog] = useState<{ kind: 'date' | 'collect' | 'upload' | 'view'; o: Row } | null>(null); const [newOrder, setNewOrder] = useState<'' | 'Laboratory' | 'Radiology'>('');
  const [label, setLabel] = useState<Row | null>(null); const [sample, setSample] = useState<Row | null>(null);
  const [flash, setFlash] = useState<{ k: 'ok' | 'bad'; t: string } | null>(null);
  const [opened, setOpened] = useState<Record<string, boolean>>({}); // patients whose list of tests is open
  const needle = q.trim().toLowerCase();
  const all = useMemo(() => db.diagnosticOrders.filter((o) => o.status !== 'Cancelled').map((o) => (o.requestNo ? o : { ...o, requestNo: requestNoOf(o) })), [db]);
  if (!mounted) return <div className="py-16 text-center text-sm text-gray-400">Loading...</div>;
  // Dates or a search on Today's Orders look through every order; otherwise the page shows its own list.
  const wide = view === 'today' && (from || to || needle);
  const base = all.filter((o) => {
    if (!wide && !V.pick(o)) return false;
    if ((from && dayOf(o) < from) || (to && dayOf(o) > to)) return false;
    if (!needle) return true; const p = patientOf(db, o.patientId);
    return [o.requestNo, o.sampleId, o.testName, p?.uhid, fullName(p), staffName(db, o.doctorId), o.externalReferrer].some((v) => String(v || '').toLowerCase().includes(needle));
  });
  const filtered = base.filter((o) => {
    if (src !== 'all' && (src === 'manual') !== (sourceOf(o) === 'Manual Order')) return false;
    if (pri !== 'all' && priorityOf(o) !== pri) return false;
    return !((state === 'open' && !isOpen(o)) || (state === 'done' && isOpen(o)) || (state === 'overdue' && !overdue(o)));
  });
  const inTab = (o: Row, t: Tab) => t === 'All' || simpleStageOf(o) === (t === 'Scan Date' ? 'Pending' : t);
  const rows = filtered.filter((o) => (dept === 'all' || o.category === dept) && inTab(o, tab))
    .sort((a, b) => (Number(overdue(b)) - Number(overdue(a))) || PRIORITY_ORDER.indexOf(priorityOf(a)) - PRIORITY_ORDER.indexOf(priorityOf(b)) || String(b.orderedAt).localeCompare(String(a.orderedAt)));
  const labIds = new Set(filtered.filter((o) => o.category === 'Laboratory').map((o) => o.id));
  const samples = db.samples.filter((s) => s.status !== 'Rejected' && ((s.orderIds as string[]) || []).some((id) => labIds.has(id)));
  const stat = (label: string, n: number, color: string, onClick?: () => void, on?: boolean) => <button type="button" onClick={onClick} className={`evd-tile ${on ? 'on' : ''}`} style={{ background: color, color: '#fff', width: 150, cursor: onClick ? 'pointer' : 'default' }} data-testid={`ob-stat-${label.replace(/\W+/g, '-').toLowerCase()}`}>{label}<br /><b style={{ fontSize: 15 }}>{n}</b></button>;
  /** Department and step always change together: a step belongs to one department. */
  const show = (d: string, t: Tab = 'All') => { setDept(d); setTab(t); };
  const workTab = (d: string, t: Tab, text: string, color: string) => { const on = dept === d && tab === t; return <button key={t} type="button" role="tab" aria-selected={on} onClick={() => show(d, t)} data-testid={`ob-tab-${d}-${t.replace(/ /g, '-')}`.toLowerCase()}
    style={{ padding: '8px 14px', fontSize: 12, whiteSpace: 'nowrap', fontWeight: on ? 700 : 400, color: on ? color : '#5f6b78', borderBottom: `3px solid ${on ? color : 'transparent'}` }}>{text} ({t === 'Barcode' ? samples.length : filtered.filter((o) => o.category === d && inTab(o, t)).length})</button>; };
  const clearFilters = () => { setPri('all'); setSrc('all'); setState('all'); setFrom(''); setTo(''); setQ(''); };
  /** A new order is Pending: open that tab without filters, so it is seen at once. */
  const created = (d: 'Laboratory' | 'Radiology', no: string) => { const pid = getDb().diagnosticOrders.find((x) => x.requestNo === no)?.patientId; if (pid) setOpened((x) => ({ ...x, [String(pid)]: true })); setNewOrder(''); clearFilters(); show(d, 'Pending'); setFlash({ k: 'ok', t: `Order ${no} created. It is in Pending Orders: set the ${d === 'Radiology' ? 'scan' : 'collection'} date next.` }); };
  const close = () => setDialog(null);
  const done = (t: string) => { close(); setFlash({ k: 'ok', t }); };
  const send = (o: Row) => { try { dispatchSimpleReport(o.id, by); setFlash({ k: 'ok', t: `${o.requestNo}: Report sent to doctor. It is now visible in Test Results.` }); } catch (e) { setFlash({ k: 'bad', t: e instanceof Error ? e.message : 'Something went wrong. Please try again.' }); } };
  const act = (o: Row, kind: 'date' | 'collect' | 'upload' | 'view', text: string, color?: string, Icon?: typeof Eye) => <button type="button" className={color ? 'inv-top' : 'inv-act'} style={{ height: 26, fontSize: 11.5, whiteSpace: 'nowrap', ...(color ? { background: color, borderColor: color } : {}) }} onClick={() => { setFlash(null); setDialog({ kind, o }); }} data-testid={`ob-${kind}-${o.id}`}>{Icon && <Icon size={12} style={{ display: 'inline', marginRight: 3 }} />}{text}</button>;
  /** The next step of the order, and only what belongs to it. */
  const actions = (o: Row) => {
    const stage = simpleStageOf(o); const rad = o.category === 'Radiology';
    const view = pdfOf(o).startsWith('data:') ? act(o, 'view', stage === 'Dispatched' ? 'View Report' : 'View', undefined, Eye) : null;
    if (stage === 'Pending') return act(o, 'date', rad ? 'Set Scan Date' : 'Set Date', '#0d3b6e', CalendarCheck);
    if (stage === 'Scheduled') return <>{rad ? act(o, 'upload', 'Upload Report', '#7b52c7', Upload) : allowed && act(o, 'collect', 'Collect Sample', '#0e8080')}{act(o, 'date', 'Edit date')}</>;
    if (stage === 'Sample Collected') return act(o, 'upload', 'Upload Report', '#7b52c7', Upload);
    if (stage === 'Report Ready') return <>{view}<button type="button" className="inv-top" style={{ height: 26, fontSize: 11.5, whiteSpace: 'nowrap', background: '#1d7a43', borderColor: '#1d7a43' }} onClick={() => send(o)} data-testid={`ob-send-${o.id}`}><Send size={12} style={{ display: 'inline', marginRight: 3 }} />Send to Doctor</button></>;
    return view;
  };
  const live = dialog && (all.find((x) => x.id === dialog.o.id) || dialog.o);
  const filters = needle || from || to || dept !== home || pri !== 'all' || src !== 'all' || state !== 'all';

  // One patient with several tests is one row that opens like a dropdown; a patient with one test stays a normal row.
  const groups = [...rows.reduce((m, o) => { const k = String(o.patientId || o.id); return m.set(k, [...(m.get(k) || []), o]); }, new Map<string, Row[]>())];
  const isShown = (key: string) => opened[key] ?? !!needle; // a search shows what it found
  const badge = (x: string, id: string) => <span style={{ display: 'inline-block', background: PRIORITY_COLOR[x] || PRIORITY_COLOR.Routine, color: '#fff', fontSize: 11, fontWeight: 700, padding: '2px 8px', whiteSpace: 'nowrap' }} data-testid={id}>{x}</span>;
  const patientCells = (p?: Row, span = 1) => <><td rowSpan={span}>{p?.uhid}</td><td rowSpan={span}>{p ? <Link href={`/front-office/profile/${p.id}`} className="evd-link">{fullName(p)}</Link> : ''}<ErBadge db={db} patientId={p?.id} block={false} /><div className="evs-sub">{p ? `${ageOf(p.dob)} / ${String(p.gender || '')}` : ''}</div></td></>;
  const uniq = (list: string[]) => [...new Set(list)];
  const patientRow = (key: string, list: Row[]) => {
    const on = isShown(key); const late = list.filter(overdue).length; const Arrow = on ? ChevronDown : ChevronRight; const stages = list.map(simpleStageOf);
    return (<tr data-patient={key} style={list.some((o) => ['STAT', 'Emergency'].includes(priorityOf(o)) && isOpen(o)) ? { background: '#fff1ea' } : undefined}>
      <td style={{ borderLeft: '4px solid #1579bd' }}><div className="flex items-start gap-1.5"><button type="button" aria-expanded={on} aria-label={`${on ? 'Hide' : 'Show'} ${list.length} orders`} title={`${on ? 'Hide' : 'Show'} ${list.length} orders`} onClick={() => setOpened((x) => ({ ...x, [key]: !on }))} data-testid={`ob-tests-${key}`}
        className="inline-flex shrink-0 items-center justify-center" style={{ width: 22, height: 22, border: '1px solid #1579bd', background: on ? '#1579bd' : '#e8f2fb', color: on ? '#fff' : '#0d3b6e' }}><Arrow size={15} /></button>
        {!on && <div>{uniq(list.map((o) => String(o.requestNo))).map((no) => <div key={no} style={{ whiteSpace: 'nowrap', fontWeight: 700 }}>{no}</div>)}</div>}</div></td>
      {/* the patient is written once beside all of the opened orders */}
      {patientCells(patientOf(db, key), on ? list.length + 1 : 1)}
      <td>{uniq(list.map((o) => (o.category === 'Radiology' ? 'Radiology' : 'Laboratory'))).join(', ')}</td>
      <td>{on ? `${list.length} tests` : <details data-testid={`ob-names-${key}`}><summary style={{ cursor: 'pointer', whiteSpace: 'nowrap', fontWeight: 700, color: '#0d3b6e' }}>{list.length} tests</summary>
        <div style={{ maxHeight: 150, overflowY: 'auto', marginTop: 4 }}>{list.map((o) => <div key={o.id}>{o.testName}</div>)}</div></details>}</td>
      <td>{badge([...list].map(priorityOf).sort((a, b) => PRIORITY_ORDER.indexOf(a) - PRIORITY_ORDER.indexOf(b))[0], `ob-pri-${key}`)}</td>
      <td>{uniq(list.map(sourceOf)).join(', ')}</td><td>{uniq(list.map((o) => staffName(db, o.doctorId))).join(', ')}</td>
      <td>{dateTimeOf(list.map((o) => String(o.orderedAt || o.createdAt)).sort().pop())}</td>
      <td>{(Object.keys(STAGE_COLOR) as SimpleStage[]).filter((x) => stages.includes(x)).map((x) => <div key={x} style={{ color: STAGE_COLOR[x], fontWeight: 700 }}>{stages.filter((y) => y === x).length} {x}</div>)}</td>
      <td>{uniq(list.map(waitingFor)).map((x) => <div key={x}>{x}</div>)}</td><td style={late ? { color: '#c62828', fontWeight: 700 } : undefined}>{late ? `${late} overdue` : list.some(isOpen) ? fmtWait(Math.max(...list.filter(isOpen).map(waitMin))) : 'Done'}</td><td className="evs-sub">{on ? '' : 'Open the orders'}</td></tr>);
  };
  const orderRow = (o: Row, inGroup = false) => { const p = patientOf(db, o.patientId); const late = overdue(o); const stage = simpleStageOf(o); const s = o.sampleId ? db.samples.find((x) => x.sampleNo === o.sampleId) : undefined;
    return (<tr key={o.id} data-order={o.id} style={['STAT', 'Emergency'].includes(priorityOf(o)) && isOpen(o) ? { background: '#fff1ea' } : inGroup ? { background: '#f4f8fc' } : undefined}>
      <td style={inGroup ? { borderLeft: '4px solid #1579bd', paddingLeft: 20 } : undefined}><b>{o.requestNo}</b></td>{!inGroup && patientCells(p)}
      <td>{o.category === 'Radiology' ? 'Radiology' : 'Laboratory'}</td><td>{o.testName}{o.category === 'Radiology' && <span className="evs-sub"> · {o.modality || modalityOf(o.testName)}</span>}</td>
      <td>{badge(priorityOf(o), `ob-pri-${o.id}`)}</td><td>{sourceOf(o)}</td>
      <td>{staffName(db, o.doctorId)}{o.externalReferrer ? <div className="evs-sub">ref. {o.externalReferrer}</div> : null}</td>
      <td>{dateTimeOf(o.orderedAt || o.createdAt)}</td>
      <td data-testid={`ob-stage-${o.id}`}><b style={{ color: STAGE_COLOR[stage] }}>{stage}</b>
        {stage === 'Scheduled' && o.scheduledAt && <div className="evs-sub">{dateTimeOf(o.scheduledAt).replace(/, 00:00$/, '')}{o.collectionMode === 'Home' ? ' · Home' : ''}</div>}
        {s && <div className="evs-sub"><button type="button" className="evs-link whitespace-nowrap" title="Sample details and tracking" onClick={() => setSample(s)} data-testid={`ob-sample-${o.id}`}>{s.sampleNo}</button>{stage === 'Sample Collected' && !((s.prints as Row[]) || []).length && <> · <button type="button" className="evs-link whitespace-nowrap" onClick={() => setLabel(s)} data-testid={`ob-barcode-${o.id}`}>Print barcode</button></>}</div>}</td>
      <td data-testid={`ob-next-${o.id}`}>{waitingFor(o)}</td>
      <td style={late ? { color: '#c62828', fontWeight: 700 } : undefined}>{fmtWait(waitMin(o))}{late ? ' · overdue' : ''}</td>
      <td><span className="inline-flex flex-wrap items-center gap-1.5">{actions(o)}</span></td></tr>);
  };

  return (
    <div className="evd" data-testid={`orders-${view}`}>
      <h1 className="evs-h1">{V.title}</h1>
      <div className="evd-filter">
        <div className="flex flex-wrap items-center gap-2" style={{ marginBottom: 8 }}><p className="evs-sub" style={{ flex: 1, minWidth: 260 }}>{V.help}</p>
          <button type="button" className="inv-top" onClick={() => setNewOrder('Laboratory')} data-testid="new-lab-order">+ New Lab Order</button>
          <button type="button" className="inv-top" onClick={() => setNewOrder('Radiology')} data-testid="new-rad-order">+ New Radiology Order</button></div>
        <div className="evd-tiles">
          {stat('Total Orders', base.length, '#5c6b7a', () => { setState('all'); show('all'); }, state === 'all' && dept === 'all')}
          {stat('Open', base.filter(isOpen).length, '#e68a00', () => setState('open'), state === 'open')}
          {stat('Overdue', base.filter(overdue).length, '#c62828', () => setState('overdue'), state === 'overdue')}
          {stat('Completed', base.filter((o) => !isOpen(o)).length, '#2e7d32', () => setState('done'), state === 'done')}
          {stat('Laboratory', base.filter((o) => o.category === 'Laboratory').length, '#1565c0', () => show(dept === 'Laboratory' ? 'all' : 'Laboratory'), dept === 'Laboratory')}
          {stat('Radiology', base.filter((o) => o.category === 'Radiology').length, '#6a1b9a', () => show(dept === 'Radiology' ? 'all' : 'Radiology'), dept === 'Radiology')}
        </div>
        <div className="evd-row" style={{ marginTop: 10, flexWrap: 'wrap' }}>
          <select value={dept} onChange={(e) => show(e.target.value)} style={{ width: 150 }} aria-label="Department" data-testid="ob-dept"><option value="all">All departments</option><option value="Laboratory">Laboratory</option><option value="Radiology">Radiology</option></select>
          <select value={pri} onChange={(e) => setPri(e.target.value)} style={{ width: 140 }} aria-label="Priority" data-testid="ob-pri"><option value="all">All Priorities</option>{[...PRIORITY_ORDER].reverse().map((x) => <option key={x}>{x}</option>)}</select>
          <select value={src} onChange={(e) => setSrc(e.target.value as typeof src)} style={{ width: 160 }} aria-label="Order source" data-testid="ob-src"><option value="all">All sources</option><option value="doctor">Doctor Requested</option><option value="manual">Manual Orders</option></select>
          <label className="flex items-center gap-1 evs-sub">From <input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} style={{ width: 135 }} data-testid="ob-from" /></label>
          <label className="flex items-center gap-1 evs-sub">To <input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} style={{ width: 135 }} data-testid="ob-to" /></label>
          <input value={q} onChange={(e) => { setQ(e.target.value); setOpened({}); }} placeholder="Order no., UHID, patient, test, doctor" style={{ width: 260 }} data-testid="ob-q" />
          <button type="button" className="ecl-ibtn ml-auto" style={{ width: 38, height: 28 }} title="Clear" onClick={() => { show(home); clearFilters(); }} data-testid="ob-clear"><Eraser size={15} /></button>
        </div>
      </div>
      <div role="tablist" style={{ overflowX: 'auto', borderBottom: '2px solid #cfd8e3', background: '#f8fafc' }}>
        {(['Laboratory', 'Radiology'] as const).filter((d) => dept === 'all' || dept === d).map((d) => <div key={d} className="flex items-center" style={{ borderTop: '1px solid #e3e9f0' }}>
          <b style={{ width: 110, flexShrink: 0, padding: '0 14px', fontSize: 12, color: WORK_TABS[d].color, borderLeft: `4px solid ${WORK_TABS[d].color}` }}>{d}</b>
          {workTab(d, 'All', 'All', WORK_TABS[d].color)}{WORK_TABS[d].steps.map(([t, text]) => workTab(d, t, text, WORK_TABS[d].color))}
        </div>)}
      </div>
      {tab === 'Barcode' ? <BarcodeTable samples={samples} /> : <div style={{ overflowX: 'auto', padding: '10px 12px 14px' }}>
        <table className="evs-table evd-table" data-testid="ob-table">
          <thead><tr>{['Order No.', 'UHID', 'Patient', 'Department', 'Test / Study', 'Priority', 'Order Source', 'Referring Doctor', 'Ordered', 'Current Stage', 'Waiting For', 'Time', 'Action'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{groups.map(([key, list]) => (list.length === 1 ? orderRow(list[0]) : <React.Fragment key={key}>{patientRow(key, list)}{isShown(key) && list.map((o) => orderRow(o, true))}</React.Fragment>))}
            {!rows.length && <tr><td colSpan={13} className="evs-none">No orders here{filters ? ' for these filters' : ''}.</td></tr>}</tbody>
        </table>
        <p className="evs-sub" style={{ marginTop: 8 }}>Time is from ordering until the report is sent to the doctor. Targets: Emergency and STAT 60 min, Urgent 4 h, Routine 24 h; later orders are marked overdue and listed first.</p>
      </div>}
      <Toast t={flash} onClose={() => setFlash(null)} />
      {newOrder === 'Laboratory' && <NewLabOrderDialog by={by} onClose={() => setNewOrder('')} onDone={(no) => created('Laboratory', no)} />}
      {newOrder === 'Radiology' && <NewRadiologyOrderDialog by={by} onClose={() => setNewOrder('')} onDone={(no) => created('Radiology', no)} />}
      {live && dialog?.kind === 'date' && <ScheduleDialog order={live} by={by} rad={live.category === 'Radiology'} onClose={close} onDone={done} />}
      {live && dialog?.kind === 'upload' && <UploadDialog order={live} by={by} rad={live.category === 'Radiology'} onClose={close} onDone={done} />}
      {/* the scheduled tests of the same request are collected together, as on the Sample Collection page */}
      {dialog?.kind === 'collect' && <CollectForm orders={all.filter((x) => x.requestNo === dialog.o.requestNo && x.patientId === dialog.o.patientId && x.category === 'Laboratory' && simpleStageOf(x) === 'Scheduled')} by={by} source="Sample Collection" onClose={close} onDone={(nos) => setFlash({ k: 'ok', t: `Sample collected: ${nos.join(', ')}. Print the barcode, then upload the report.` })} />}
      {live && dialog?.kind === 'view' && <ReportViewer dataUrl={pdfOf(live)} fileName={pdfNameOf(live)} title={`${live.requestNo} · ${live.testName} · ${fullName(patientOf(db, live.patientId))}`} onClose={close} onPrinted={() => {}} />}
      {label && <LabelViewer s={label} by={by} onClose={() => setLabel(null)} />}
      {sample && <SampleDetails s={sample} onClose={() => setSample(null)} />}
    </div>
  );
}
