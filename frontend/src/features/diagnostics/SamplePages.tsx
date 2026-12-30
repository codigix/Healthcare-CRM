"use client";

// The six Sample Collection pages. They all work on the same records: diagnosticOrders (the tests) and samples (the tubes).
// Collection, dispatch and processing go through labFlow.applyStep, the same function the Investigation Workflow desk uses,
// so a sample collected here shows in the desk at once and the other way round.
import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Eraser, Plus, Save, X } from 'lucide-react';
import { useAuthStore } from '@/lib/store';
import { useDb, getDb, remove, DbError, type Db, type Row } from '@/data/db';
import { ageOf, dateTimeOf, doctorsOf, fullName, patientOf, registerPatient, staffName } from '@/data/receptionActions';
import { applyStep, createManualLabOrder, stageLabel } from '@/data/labFlow';
import { requestNoOf, SPECIMEN } from '@/data/diagnostics';
import { LAB_TESTS } from '@/data/clinical';
import {
  CONTAINERS, HOME_STATUSES, REJECT_REASONS, TRACK_STEPS, acceptSample, activeSampleOf, createHomeCollection, deleteHomeCollection, ensureSampleRecords, planSamples,
  receiveSample, recollectedAs, recordLabelPrint, rejectSample, sampleByNo, setHomeStatus, specimenOf, updateHomeCollection, type SampleEvent,
} from '@/data/labSamples';
import { useMounted } from '@/features/admin/ui';
import ReportViewer from './ReportViewer';
import { buildLabelPdf, code128 } from './sampleLabel';

const msg = (e: unknown) => (e instanceof DbError ? e.message : e instanceof Error ? e.message : 'Something went wrong. Please try again.');
const nowLocal = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const today = () => nowLocal().slice(0, 10);
const cls = 'inv-in';

/** Lab staff (and admins) may collect, receive, accept and reject samples and run home collections. Others can only look. */
function useLabUser() {
  const user = useAuthStore((s) => s.user);
  const name = user?.name || 'Lab staff';
  const allowed = /admin|super|lab|diagnos|patholog|technician|phlebot/i.test(`${user?.role || ''} ${user?.department || ''}`);
  return { name, allowed };
}
/** Sample records for tests collected before tracking existed are added once. */
function useSampleRecords() { useEffect(() => { try { ensureSampleRecords(); } catch { /* shown on next save */ } }, []); }

// ------------------------------------------------------------------ shared pieces
export function Shell({ title, help, testid, children }: { title: string; help: string; testid: string; children: React.ReactNode }) {
  return (<div className="evd" data-testid={testid}><h1 className="evs-h1">{title}</h1><div className="evd-filter"><p className="evs-sub" style={{ marginBottom: 8 }}>{help}</p>{children}</div></div>);
}
export function Tile({ label, n, bg, on, onClick, id }: { label: string; n: number; bg: string; on?: boolean; onClick?: () => void; id: string }) {
  return <button type="button" className={`evd-tile ${on ? 'on' : ''}`} style={{ background: bg, color: '#fff', width: 150 }} onClick={onClick} data-testid={`tile-${id}`}>{label}<br /><b style={{ fontSize: 15 }}>{n}</b></button>;
}
export function Toast({ t, onClose }: { t: { k: 'ok' | 'bad'; t: string } | null; onClose: () => void }) {
  useEffect(() => { if (t?.k !== 'ok') return; const h = setTimeout(onClose, 4000); return () => clearTimeout(h); }, [t, onClose]);
  if (!t) return null;
  return <div role={t.k === 'bad' ? 'alert' : 'status'} data-testid="sp-flash" className="fixed left-1/2 -translate-x-1/2 z-[120] flex items-center gap-3 shadow-lg" style={{ top: 72, background: t.k === 'ok' ? '#2e7d32' : '#c62828', color: '#fff', padding: '10px 16px', borderRadius: 6, fontSize: 13.5, maxWidth: 680 }}>
    <span>{t.k === 'ok' ? '✓' : '!'}</span><span>{t.t}</span><button type="button" onClick={onClose} aria-label="Close message"><X size={14} /></button></div>;
}
export function Modal({ title, width = 760, onClose, children, testid }: { title: string; width?: number; onClose: () => void; children: React.ReactNode; testid: string }) {
  return (
    <div className="fixed inset-0 z-[95] flex items-start justify-center bg-black/40 p-4 pt-10 overflow-auto" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-label={title} className="ecl ecl-opv" style={{ width }} data-testid={testid}>
        <div className="ecl-rps-head"><h2 style={{ fontSize: 14 }}>{title}</h2><button type="button" onClick={onClose} className="ecl-rps-close" aria-label="Close" data-testid={`${testid}-close`}><X size={14} strokeWidth={3} /></button></div>
        <div style={{ padding: '10px 14px 16px', fontSize: 12.5 }}>{children}</div>
      </div>
    </div>
  );
}
export const Field = ({ l, children }: { l: string; children: React.ReactNode }) => <label className="evs-f"><span>{l}</span><div>{children}</div></label>;
export const ErrorLine = ({ err, id }: { err: string; id: string }) => (err ? <p role="alert" data-testid={id} style={{ color: '#c62828', fontSize: 12, marginBottom: 6 }}>{err}</p> : null);

/** The barcode drawn on screen (same Code 128 as the printed label). */
export function BarcodeSvg({ text, height = 34 }: { text: string; height?: number }) {
  const mods = useMemo(() => { try { return code128(text); } catch { return []; } }, [text]); const total = mods.reduce((a, b) => a + b, 0); let x = 10;
  return (<svg width={(total + 20) * 1.3} height={height + 12} viewBox={`0 0 ${total + 20} ${height + 12}`} role="img" aria-label={`Barcode ${text}`} data-testid={`barcode-${text}`}>
    <rect width={total + 20} height={height + 12} fill="#fff" />{mods.map((m, i) => { const r = i % 2 === 0 ? <rect key={i} x={x} y={2} width={m} height={height} fill="#000" /> : null; x += m; return r; })}
    <text x={(total + 20) / 2} y={height + 10} fontSize={8} textAnchor="middle" fontFamily="monospace">{text}</text></svg>);
}
const STATUS_COLOR: Record<string, string> = { 'Collection Pending': '#e68a00', Collected: '#27a0c9', 'Barcode Generated': '#5c6bc0', Dispatched: '#119c9c', Received: '#1565c0', Accepted: '#2e7d32', Processing: '#6a1b9a', Rejected: '#c62828' };
const Badge = ({ s }: { s: string }) => <span style={{ background: STATUS_COLOR[s] || '#5c6b7a', color: '#fff', padding: '1px 7px', borderRadius: 3, fontWeight: 600, whiteSpace: 'nowrap' }}>{s}</span>;

/** Step bar: where the sample is in Collected → … → Processing. */
function Stepper({ s }: { s: Row }) {
  const done = new Set(((s.events as SampleEvent[]) || []).map((e) => e.status)); const steps = TRACK_STEPS.slice(1, 4);
  return (<div className="flex flex-wrap items-center gap-1" style={{ fontSize: 11 }}>{steps.map((st, i) => <React.Fragment key={st}>
    <span style={{ padding: '1px 6px', borderRadius: 10, background: done.has(st) ? STATUS_COLOR[st] : '#e4e8ee', color: done.has(st) ? '#fff' : '#6b7684' }}>{st}</span>{i < steps.length - 1 && <span style={{ color: '#9aa3ad' }}>›</span>}</React.Fragment>)}
    {s.status === 'Rejected' && <Badge s="Rejected" />}</div>);
}
function Timeline({ events }: { events: SampleEvent[] }) {
  return (<table className="evs-table" data-testid="sample-timeline"><thead><tr>{['Status', 'Date and time', 'By', 'Location', 'Remarks'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
    <tbody>{events.map((e, i) => <tr key={i}><td><Badge s={e.status} /></td><td>{dateTimeOf(e.at)}</td><td>{e.by}</td><td>{e.location}</td><td>{e.remarks}</td></tr>)}</tbody></table>);
}

/** Full details of one sample: patient, barcode, tests with their stage, timeline, label prints, rejection and recollection. */
export function SampleDetails({ s, onClose }: { s: Row; onClose: () => void }) {
  const db = useDb(); const cur = db.samples.find((x) => x.id === s.id) || s; const p = patientOf(db, cur.patientId);
  const orders = ((cur.orderIds as string[]) || []).map((id) => db.diagnosticOrders.find((o) => o.id === id)).filter(Boolean) as Row[];
  const newer = recollectedAs(db, String(cur.sampleNo)); const older = cur.recollectionOf ? sampleByNo(db, String(cur.recollectionOf)) : undefined;
  return (
    <Modal title={`Sample ${cur.sampleNo}`} width={900} onClose={onClose} testid="sample-details">
      <div className="flex flex-wrap items-start justify-between gap-3" style={{ marginBottom: 8 }}>
        <div style={{ lineHeight: 1.7 }}><b>{p ? fullName(p) : ''}</b> · {p?.uhid} · {p ? `${ageOf(p.dob)} / ${String(p.gender || '')}` : ''}<br />
          LAB No. <b>{cur.requestNo}</b> · Doctor {staffName(db, cur.doctorId)} · Priority {cur.priority}<br />
          Specimen <b>{cur.specimen}</b> · Container <b>{cur.container}</b> · Source {cur.source}{cur.homeCollectionId ? ` (${db.homeCollections.find((h) => h.id === cur.homeCollectionId)?.homeNo || ''})` : ''}<br />
          Collected by <b>{cur.collectedBy}</b> on {dateTimeOf(cur.collectedAt)} · Now: <Badge s={String(cur.status)} /> at {cur.location}</div>
        <BarcodeSvg text={String(cur.sampleNo)} />
      </div>
      {older && <p className="evs-sub">Recollection of rejected sample <b>{older.sampleNo}</b> ({(older.rejection as Row)?.reason}).</p>}
      {cur.status === 'Rejected' && <p style={{ color: '#c62828' }} data-testid="details-rejection">Rejected: <b>{(cur.rejection as Row)?.reason}</b>{(cur.rejection as Row)?.remarks ? ` (${(cur.rejection as Row).remarks})` : ''} by {(cur.rejection as Row)?.by} on {dateTimeOf((cur.rejection as Row)?.at)}. {newer ? <>Recollected as <b>{newer.sampleNo}</b>.</> : 'Waiting for recollection.'}</p>}
      <h3 style={{ margin: '8px 0 4px', fontWeight: 600 }}>Tests in this sample</h3>
      <table className="evs-table"><thead><tr>{['Test', 'Current stage', 'Result'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{orders.map((o) => <tr key={o.id}><td>{o.testName}</td><td>{o.sampleId === cur.sampleNo || cur.status !== 'Rejected' ? stageLabel(o) : 'Back to sample collection'}</td><td>{String(o.result || '').slice(0, 80)}</td></tr>)}</tbody></table>
      <h3 style={{ margin: '10px 0 4px', fontWeight: 600 }}>Status history</h3>
      <Timeline events={(cur.events as SampleEvent[]) || []} />
      <h3 style={{ margin: '10px 0 4px', fontWeight: 600 }}>Barcode label prints</h3>
      {((cur.prints as Row[]) || []).length ? <table className="evs-table"><thead><tr>{['#', 'Printed on', 'By', 'Type', 'Reason'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{((cur.prints as Row[]) || []).map((x, i) => <tr key={i}><td>{i + 1}</td><td>{dateTimeOf(x.at)}</td><td>{x.by}</td><td>{x.reprint ? 'Reprint' : 'First print'}</td><td>{x.reason}</td></tr>)}</tbody></table> : <p className="evs-sub">Not printed yet.</p>}
    </Modal>
  );
}

/** Opens the label PDF (preview, download, print). Printing is recorded on the sample. */
function LabelViewer({ s, by, reason, onClose, onPrinted }: { s: Row; by: string; reason?: string; onClose: () => void; onPrinted?: () => void }) {
  const [pdf, setPdf] = useState<{ dataUrl: string; fileName: string } | null>(null); const [err, setErr] = useState('');
  useEffect(() => { buildLabelPdf(getDb(), s).then(setPdf).catch((e) => setErr(msg(e))); }, [s]);
  if (err) return <Modal title="Label" onClose={onClose} testid="label-error"><p style={{ color: '#c62828' }}>{err}</p></Modal>;
  if (!pdf) return null;
  return <ReportViewer dataUrl={pdf.dataUrl} fileName={pdf.fileName} title={`Barcode label · ${s.sampleNo}`} onClose={onClose} onPrinted={() => { try { recordLabelPrint(String(s.id), by, reason || ''); onPrinted?.(); } catch { /* still printed */ } }} />;
}

/** Collect the ticked tests: one sample per specimen, each with its container. Used by Sample Collection and Home Collection. */
export function CollectForm({ orders, by, source, homeCollectionId, onClose, onDone }: { orders: Row[]; by: string; source: string; homeCollectionId?: string; onClose: () => void; onDone: (sampleNos: string[]) => void }) {
  const db = useDb(); const plan = planSamples(orders);
  const [f, setF] = useState({ by, at: nowLocal(), fasting: orders.some((o) => o.fasting === 'Yes') ? 'Yes' : 'Not required', remarks: '' });
  const [cont, setCont] = useState<Record<string, string>>(() => Object.fromEntries(plan.map((p) => [p.specimen, p.container])));
  const [err, setErr] = useState('');
  const live = orders.map((o) => db.diagnosticOrders.find((x) => x.id === o.id) || o); const notAck = live.filter((o) => !o.acknowledgedAt);
  const ackNow = () => { setErr(''); try { applyStep('ack', notAck.map((o) => o.id), { by: f.by, at: '', remarks: '' }); } catch (e) { setErr(msg(e)); } };
  const patients = [...new Set(orders.map((o) => fullName(patientOf(db, o.patientId))))].join(', ');
  const save = () => {
    setErr('');
    try {
      const ids = orders.map((o) => o.id); const notAck = live.filter((o) => !o.acknowledgedAt);
      if (notAck.length) throw new DbError(`${notAck.map((o) => o.testName).join(', ')} not acknowledged yet. Acknowledge the test in Investigation Workflow → Test Acknowledge first.`);
      applyStep('collect', ids, { by: f.by, at: f.at, remarks: f.remarks, fasting: f.fasting, sampleType: specimenOf(orders[0]), containers: cont, source, homeCollectionId });
      const nos = [...new Set(ids.map((id) => String(activeSampleOf(getDb(), id)?.sampleNo || '')).filter(Boolean))];
      onDone(nos); onClose();
    } catch (e) { setErr(msg(e)); }
  };
  return (
    <Modal title={source === 'Home Collection' ? 'Home Collection: collect samples' : 'Confirm Sample Collection'} width={820} onClose={onClose} testid="collect-form">
      <p style={{ marginBottom: 6 }}><b>{patients}</b> · {orders.length} test{orders.length === 1 ? '' : 's'} → <b>{plan.length} sample{plan.length === 1 ? '' : 's'}</b> (one per specimen type; each gets its own sample ID and barcode)</p>
      <ErrorLine err={err} id="collect-error" />
      {notAck.length > 0 && <div style={{ background: '#fff8e1', border: '1px solid #f0c36d', padding: '6px 10px', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 10 }} data-testid="collect-ack-box"><span style={{ flex: 1 }}><b>{notAck.map((o) => o.testName).join(', ')}</b> not acknowledged yet. Acknowledge it to continue.</span><button type="button" className="inv-top" onClick={ackNow} data-testid="collect-ack">Acknowledge now</button></div>}
      <table className="evs-table" style={{ marginBottom: 8 }} data-testid="collect-plan"><thead><tr>{['#', 'Specimen', 'Container', 'Tests', 'LAB No.'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{plan.map((p, i) => <tr key={p.key}><td>{i + 1}</td><td>{p.specimen}</td>
          <td><select className={cls} value={cont[p.specimen]} onChange={(e) => setCont((c) => ({ ...c, [p.specimen]: e.target.value }))} data-testid={`collect-container-${i}`}>{CONTAINERS.map((c) => <option key={c}>{c}</option>)}</select></td>
          <td>{p.orders.map((o) => o.testName).join(', ')}{p.orders.some((o) => o.recollectionDue) && <b style={{ color: '#c62828' }}> · recollection</b>}</td><td>{requestNoOf(p.orders[0])}</td></tr>)}</tbody></table>
      <div className="evs-grid3" style={{ gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: '4px 18px' }}>
        <Field l="Collected by"><input className={cls} value={f.by} onChange={(e) => setF({ ...f, by: e.target.value })} data-testid="collect-by" /></Field>
        <Field l="Date and time"><input className={cls} type="datetime-local" value={f.at} max={nowLocal()} onChange={(e) => setF({ ...f, at: e.target.value })} data-testid="collect-at" /></Field>
        <Field l="Patient fasting"><select className={cls} value={f.fasting} onChange={(e) => setF({ ...f, fasting: e.target.value })} data-testid="collect-fasting"><option>Yes</option><option>No</option><option>Not required</option></select></Field>
        <Field l="Remarks"><input className={cls} value={f.remarks} onChange={(e) => setF({ ...f, remarks: e.target.value })} placeholder="e.g. difficult venepuncture, left arm" data-testid="collect-remarks" /></Field>
      </div>
      <div className="flex justify-end gap-2" style={{ marginTop: 10 }}><button type="button" className="inv-act" onClick={onClose}>Cancel</button><button type="button" className="inv-top" onClick={save} data-testid="collect-save"><Save size={13} style={{ display: 'inline', marginRight: 4 }} />Confirm Collection</button></div>
    </Modal>
  );
}

const patientMatch = (db: Db, patientId: string, needle: string) => { if (!needle) return true; const p = patientOf(db, patientId); return [fullName(p), p?.uhid, p?.phone].some((v) => String(v || '').toLowerCase().includes(needle)); };

// ================================================================== 1. Sample Collection
export function SampleCollectionPage() {
  const db = useDb(); const mounted = useMounted(); const { name, allowed } = useLabUser(); useSampleRecords();
  const [q, setQ] = useState(''); const [pri, setPri] = useState(''); const [view, setView] = useState<'pending' | 'recollect' | 'today'>('pending');
  const [sel, setSel] = useState<Record<string, boolean>>({}); const [collect, setCollect] = useState<Row[] | null>(null); const [flash, setFlash] = useState<{ k: 'ok' | 'bad'; t: string } | null>(null);
  const [label, setLabel] = useState<Row | null>(null); const [made, setMade] = useState<string[]>([]); const [details, setDetails] = useState<Row | null>(null);
  if (!mounted) return <div className="py-16 text-center text-sm text-gray-400">Loading...</div>;
  const needle = q.trim().toLowerCase();
  const waiting = db.diagnosticOrders.filter((o) => o.category === 'Laboratory' && o.status === 'Ordered' && !activeSampleOf(db, o.id));
  const pending = waiting.filter((o) => !!o.acknowledgedAt); // only acknowledged tests can be collected
  const unacked = waiting.filter((o) => !o.acknowledgedAt);
  const shown = [...pending, ...(view === 'today' ? [] : unacked)].filter((o) => (view !== 'recollect' || o.recollectionDue) && (!pri || o.priority === pri) && (patientMatch(db, o.patientId, needle) || requestNoOf(o).toLowerCase().includes(needle)))
    .sort((a, b) => Number(!a.acknowledgedAt) - Number(!b.acknowledgedAt) || ['STAT', 'Urgent', 'Routine'].indexOf(String(a.priority)) - ['STAT', 'Urgent', 'Routine'].indexOf(String(b.priority)) || String(a.orderedAt).localeCompare(String(b.orderedAt)));
  const todays = db.samples.filter((s) => new Date(s.collectedAt).toDateString() === new Date().toDateString()).sort((a, b) => String(b.collectedAt).localeCompare(String(a.collectedAt)));
  const picked = shown.filter((o) => sel[o.id]);
  const start = (list: Row[]) => { if (!allowed) return setFlash({ k: 'bad', t: 'Only laboratory staff can collect samples.' }); if (!list.length) return setFlash({ k: 'bad', t: 'Tick the tests to collect first.' }); setCollect(list); };
  return (
    <Shell title="Sample Collection" help="Tests waiting for a sample, from doctors' requests and manual lab orders. Tick the tests, confirm the collection and a sample ID is made for each specimen type. The tests then show as Sample Collected in the Investigation Workflow." testid="sample-collection">
      <div className="evd-tiles">
        <Tile id="pending" label="Waiting for sample" n={pending.length} bg="#e68a00" on={view === 'pending'} onClick={() => setView('pending')} />
        <Tile id="stat" label="STAT waiting" n={pending.filter((o) => o.priority === 'STAT').length} bg="#ff6a1a" on={pri === 'STAT'} onClick={() => setPri(pri === 'STAT' ? '' : 'STAT')} />
        <Tile id="recollect" label="Recollection due" n={pending.filter((o) => o.recollectionDue).length} bg="#c62828" on={view === 'recollect'} onClick={() => setView(view === 'recollect' ? 'pending' : 'recollect')} />
        <Tile id="today" label="Collected today" n={todays.length} bg="#2e7d32" on={view === 'today'} onClick={() => setView(view === 'today' ? 'pending' : 'today')} />
      </div>
      <div className="evd-row" style={{ marginTop: 10 }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Patient, UHID, phone or LAB No." style={{ width: 280 }} data-testid="sc-q" />
        <select value={pri} onChange={(e) => setPri(e.target.value)} style={{ width: 130 }} data-testid="sc-pri"><option value="">All priorities</option><option>STAT</option><option>Urgent</option><option>Routine</option></select>
        <button type="button" className="ecl-ibtn" style={{ width: 38, height: 28 }} title="Clear" onClick={() => { setQ(''); setPri(''); setView('pending'); setSel({}); }}><Eraser size={15} /></button>
        {view !== 'today' && <button type="button" className="inv-top ml-auto" onClick={() => start(picked)} data-testid="sc-collect">Collect Selected ({picked.length})</button>}
      </div>
      {made.length > 0 && <div style={{ marginTop: 10, background: '#e8f5e9', border: '1px solid #a5d6a7', padding: '8px 10px' }} data-testid="sc-made">Samples made: {made.map((no) => { const s = sampleByNo(db, no); return <span key={no} style={{ marginRight: 12 }}><b>{no}</b> <button type="button" className="inv-act" onClick={() => s && setLabel(s)} data-testid={`sc-label-${no}`}>Print barcode</button></span>; })}</div>}
      <div style={{ overflowX: 'auto', marginTop: 10, background: '#fff' }}>
        {view === 'today'
          ? <table className="evs-table evd-table" data-testid="sc-today"><thead><tr>{['Sample ID', 'Patient', 'UHID', 'LAB No.', 'Tests', 'Specimen / Container', 'Collected', 'By', 'Status', 'Action'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>{todays.map((s) => { const p = patientOf(db, s.patientId); return <tr key={s.id}><td><b>{s.sampleNo}</b></td><td>{fullName(p)}</td><td>{p?.uhid}</td><td>{s.requestNo}</td><td>{s.testNames}</td><td>{s.specimen} · {s.container}</td><td>{dateTimeOf(s.collectedAt)}</td><td>{s.collectedBy}</td><td><Badge s={String(s.status)} /></td>
              <td className="whitespace-nowrap"><button type="button" className="inv-act" onClick={() => setLabel(s)}>Barcode</button> <button type="button" className="inv-act" onClick={() => setDetails(s)}>Details</button></td></tr>; })}
              {!todays.length && <tr><td colSpan={10} className="evs-none">No sample collected today yet.</td></tr>}</tbody></table>
          : <table className="evs-table evd-table" data-testid="sc-table"><thead><tr>{['Select', 'Patient Name', 'UHID', 'LAB No.', 'Doctor', 'Test', 'Sample Type', 'Container', 'Priority', 'Stage', 'Note', 'Action'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>{shown.map((o) => { const p = patientOf(db, o.patientId); const rej = ((o.sampleRejections as Row[]) || []).slice(-1)[0]; const sp = specimenOf(o);
              return (<tr key={o.id} data-order={o.id} style={!o.acknowledgedAt ? { background: '#f3f3f3', color: '#8a8a8a' } : o.priority === 'STAT' ? { background: '#fff1ea' } : undefined}>
                <td><input type="checkbox" disabled={!o.acknowledgedAt} checked={!!sel[o.id] && !!o.acknowledgedAt} onChange={(e) => setSel((s) => ({ ...s, [o.id]: e.target.checked }))} data-testid={`sc-pick-${o.id}`} /></td>
                <td>{fullName(p)}<div className="evs-sub">{p ? `${ageOf(p.dob)} / ${String(p.gender || '')}` : ''}</div></td><td>{p?.uhid}</td><td><b>{requestNoOf(o)}</b></td><td>{staffName(db, o.doctorId)}</td><td>{o.testName}</td>
                <td>{sp}{o.fasting === 'Yes' ? <div className="evs-sub">fasting</div> : null}</td><td>{planSamples([o])[0].container}</td>
                <td>{o.priority === 'Routine' ? 'Routine' : <b style={{ color: '#d84315' }}>{o.priority}</b>}</td><td>{stageLabel(o)}</td>
                <td>{rej ? <span style={{ color: '#c62828' }}>Recollect: {rej.sampleNo} rejected ({rej.reason})</span> : o.orderSource === 'Manual' ? 'Manual order' : ''}</td>
                <td>{o.acknowledgedAt ? <button type="button" className="inv-act" onClick={() => start(shown.filter((x) => requestNoOf(x) === requestNoOf(o) && x.patientId === o.patientId && !!x.acknowledgedAt))} data-testid={`sc-collect-${requestNoOf(o)}`}>Collect request</button> : <Link href={`/diagnostics/investigation/laboratory?stage=acknowledge&q=${encodeURIComponent(requestNoOf(o))}`} className="evs-link" data-testid={`sc-ackfirst-${o.id}`}>Acknowledge first</Link>}</td></tr>); })}
              {!shown.length && <tr><td colSpan={12} className="evs-none">No test is waiting for a sample{q || pri ? ' for these filters' : ''}.</td></tr>}</tbody></table>}
      </div>
      {!allowed && <p className="evs-sub" style={{ marginTop: 6 }}>You can view this page. Collecting samples is for laboratory staff.</p>}
      <Toast t={flash} onClose={() => setFlash(null)} />
      {collect && <CollectForm orders={collect} by={name} source="Sample Collection" onClose={() => setCollect(null)} onDone={(nos) => { setSel({}); setMade(nos); setFlash({ k: 'ok', t: `Sample collected: ${nos.join(', ')}. Next: print the barcode, then Dispatch To Lab.` }); }} />}
      {label && <LabelViewer s={label} by={name} onClose={() => setLabel(null)} />}
      {details && <SampleDetails s={details} onClose={() => setDetails(null)} />}
    </Shell>
  );
}

// ================================================================== 2. Barcode Printing
export function BarcodePrintingPage() {
  const db = useDb(); const mounted = useMounted(); const { name } = useLabUser(); useSampleRecords();
  const [q, setQ] = useState(''); const [st, setSt] = useState<'all' | 'notprinted' | 'printed'>('notprinted');
  const [label, setLabel] = useState<{ s: Row; reason: string } | null>(null); const [reprint, setReprint] = useState<Row | null>(null); const [reason, setReason] = useState('Label damaged');
  const [hist, setHist] = useState<Record<string, boolean>>({}); const [flash, setFlash] = useState<{ k: 'ok' | 'bad'; t: string } | null>(null);
  if (!mounted) return <div className="py-16 text-center text-sm text-gray-400">Loading...</div>;
  const needle = q.trim().toLowerCase();
  const all = db.samples.filter((s) => s.status !== 'Rejected');
  const printed = (s: Row) => ((s.prints as Row[]) || []).length > 0;
  const rows = all.filter((s) => (st === 'all' || (st === 'printed') === printed(s)) && (patientMatch(db, String(s.patientId), needle) || [s.sampleNo, s.requestNo, s.testNames].some((v) => String(v || '').toLowerCase().includes(needle))))
    .sort((a, b) => String(b.collectedAt).localeCompare(String(a.collectedAt)));
  return (
    <Shell title="Barcode Printing" help="Every sample has its own barcode (the sample ID in Code 128). Preview and print the label to stick on the tube; reprints ask for a reason. Each print is recorded." testid="barcode-printing">
      <div className="evd-tiles">
        <Tile id="notprinted" label="Not printed" n={all.filter((s) => !printed(s)).length} bg="#e68a00" on={st === 'notprinted'} onClick={() => setSt('notprinted')} />
        <Tile id="printed" label="Printed" n={all.filter(printed).length} bg="#2e7d32" on={st === 'printed'} onClick={() => setSt('printed')} />
        <Tile id="reprints" label="Reprints" n={all.reduce((a, s) => a + Math.max(0, ((s.prints as Row[]) || []).length - 1), 0)} bg="#5c6bc0" />
        <Tile id="all" label="All samples" n={all.length} bg="#5c6b7a" on={st === 'all'} onClick={() => setSt('all')} />
      </div>
      <div className="evd-row" style={{ marginTop: 10 }}><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Sample ID, patient, UHID, LAB No., test" style={{ width: 300 }} data-testid="bp-q" /></div>
      <div style={{ overflowX: 'auto', marginTop: 10, background: '#fff' }}>
        <table className="evs-table evd-table" data-testid="bp-table"><thead><tr>{['Barcode', 'Sample ID', 'Patient Name', 'UHID', 'LAB No.', 'Test Name', 'Specimen / Container', 'Collected', 'Label', 'Action'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{rows.map((s) => { const p = patientOf(db, s.patientId); const pr = (s.prints as Row[]) || [];
            return (<React.Fragment key={s.id}><tr data-sample={s.sampleNo}>
              <td><BarcodeSvg text={String(s.sampleNo)} height={22} /></td><td><b>{s.sampleNo}</b></td><td>{fullName(p)}</td><td>{p?.uhid}</td><td>{s.requestNo}</td><td>{s.testNames}</td><td>{s.specimen} · {s.container}</td><td>{dateTimeOf(s.collectedAt)}</td>
              <td data-testid={`bp-status-${s.sampleNo}`}>{pr.length ? `Printed ${pr.length}×` : 'Not printed'}</td>
              <td className="whitespace-nowrap">{pr.length ? <button type="button" className="inv-act" onClick={() => { setReason('Label damaged'); setReprint(s); }} data-testid={`bp-reprint-${s.sampleNo}`}>Reprint</button>
                : <button type="button" className="inv-top" onClick={() => setLabel({ s, reason: '' })} data-testid={`bp-print-${s.sampleNo}`}>Preview / Print</button>}
                {' '}<button type="button" className="inv-act" onClick={() => setHist((h) => ({ ...h, [s.id]: !h[s.id] }))} data-testid={`bp-hist-${s.sampleNo}`}>History</button></td></tr>
              {hist[s.id] && <tr><td colSpan={10} style={{ background: '#f4f8fc' }} data-testid={`bp-history-${s.sampleNo}`}>{pr.length ? pr.map((x, i) => <div key={i}>{i + 1}. {x.reprint ? 'Reprint' : 'First print'} by {x.by} on {dateTimeOf(x.at)}{x.reason ? ` (${x.reason})` : ''}</div>) : 'Not printed yet.'}</td></tr>}</React.Fragment>); })}
            {!rows.length && <tr><td colSpan={10} className="evs-none">No sample here. Samples appear after Sample Collection.</td></tr>}</tbody></table>
      </div>
      <Toast t={flash} onClose={() => setFlash(null)} />
      {reprint && <Modal title={`Reprint label · ${reprint.sampleNo}`} width={460} onClose={() => setReprint(null)} testid="reprint-form">
        <Field l="Reason"><select className={cls} value={reason} onChange={(e) => setReason(e.target.value)} data-testid="reprint-reason">{['Label damaged', 'Label lost', 'Extra tube', 'Printer error', 'Other'].map((r) => <option key={r}>{r}</option>)}</select></Field>
        <div className="flex justify-end gap-2" style={{ marginTop: 10 }}><button type="button" className="inv-act" onClick={() => setReprint(null)}>Cancel</button><button type="button" className="inv-top" onClick={() => { setLabel({ s: reprint, reason }); setReprint(null); }} data-testid="reprint-go">Preview / Print</button></div>
      </Modal>}
      {label && <LabelViewer s={label.s} by={name} reason={label.reason} onClose={() => setLabel(null)} onPrinted={() => setFlash({ k: 'ok', t: `Label of ${label.s.sampleNo} printed and recorded.` })} />}
    </Shell>
  );
}

// ================================================================== 3. Sample Tracking
export function SampleTrackingPage() {
  const db = useDb(); const mounted = useMounted(); const { name, allowed } = useLabUser(); useSampleRecords();
  const [q, setQ] = useState(''); const [st, setSt] = useState<string>(''); const [details, setDetails] = useState<Row | null>(null);
  const [disp, setDisp] = useState<Row | null>(null); const [via, setVia] = useState('By hand'); const [flash, setFlash] = useState<{ k: 'ok' | 'bad'; t: string } | null>(null);
  if (!mounted) return <div className="py-16 text-center text-sm text-gray-400">Loading...</div>;
  const needle = q.trim().toLowerCase();
  const pendingOrders = db.diagnosticOrders.filter((o) => o.category === 'Laboratory' && o.status === 'Ordered' && !!o.acknowledgedAt && !activeSampleOf(db, o.id));
  const live = db.samples.filter((s) => s.status !== 'Rejected');
  const rows = (st === 'Rejected' ? db.samples.filter((s) => s.status === 'Rejected') : live.filter((s) => !st || s.status === st))
    .filter((s) => patientMatch(db, String(s.patientId), needle) || [s.sampleNo, s.requestNo, s.testNames].some((v) => String(v || '').toLowerCase().includes(needle)))
    .sort((a, b) => String(b.lastAt || b.collectedAt).localeCompare(String(a.lastAt || a.collectedAt)));
  const act = (fn: () => void, ok: string) => { try { if (!allowed) throw new DbError('Only laboratory staff can do this.'); fn(); setFlash({ k: 'ok', t: ok }); } catch (e) { setFlash({ k: 'bad', t: msg(e) }); } };
  const dispatch = (s: Row) => act(() => { const ids = ((s.orderIds as string[]) || []).filter((id) => getDb().diagnosticOrders.find((o) => o.id === id)?.status === 'Sample collected'); if (!ids.length) throw new DbError('No test of this sample is waiting for dispatch'); applyStep('dispatch', ids, { by: name, at: '', remarks: '', via }); setDisp(null); }, `${s.sampleNo} dispatched to the lab. Next: Receive at Lab.`);
  return (
    <Shell title="Sample Tracking" help="Where every sample is: Collection Pending → Collected → Barcode Generated → Dispatched to Lab → Received at Lab → Accepted → Processing, with the place, the staff member and the time of each change. Processing starts from the Investigation Workflow (Start Processing)." testid="sample-tracking">
      <div className="evd-tiles">
        <Link href="/diagnostics/sample/collection" className="evd-tile" style={{ background: STATUS_COLOR['Collection Pending'], color: '#fff', width: 150 }} data-testid="tile-collection-pending">Collection Pending<br /><b style={{ fontSize: 15 }}>{pendingOrders.length}</b></Link>
        {TRACK_STEPS.slice(1).map((s) => <Tile key={s} id={s.replace(/\s+/g, '-').toLowerCase()} label={s} n={live.filter((x) => x.status === s).length} bg={STATUS_COLOR[s]} on={st === s} onClick={() => setSt(st === s ? '' : s)} />)}
        <Tile id="rejected" label="Rejected" n={db.samples.filter((s) => s.status === 'Rejected').length} bg={STATUS_COLOR.Rejected} on={st === 'Rejected'} onClick={() => setSt(st === 'Rejected' ? '' : 'Rejected')} />
      </div>
      <div className="evd-row" style={{ marginTop: 10 }}><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Sample ID, patient, UHID, LAB No., test" style={{ width: 300 }} data-testid="st-q" /></div>
      <div style={{ overflowX: 'auto', marginTop: 10, background: '#fff' }}>
        <table className="evs-table evd-table" data-testid="st-table"><thead><tr>{['Sample ID', 'Patient', 'UHID', 'LAB No.', 'Tests', 'Progress', 'Current Location', 'Last Update', 'Action'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{rows.map((s) => { const p = patientOf(db, s.patientId);
            return (<tr key={s.id} data-sample={s.sampleNo}><td><b>{s.sampleNo}</b><div><Badge s={String(s.status)} /></div></td><td>{fullName(p)}</td><td>{p?.uhid}</td><td>{s.requestNo}</td><td>{s.testNames}</td>
              <td style={{ minWidth: 300 }}><Stepper s={s} /></td><td data-testid={`st-loc-${s.sampleNo}`}>{s.location}</td><td>{s.lastBy}<div className="evs-sub">{dateTimeOf(s.lastAt)}</div></td>
              <td className="whitespace-nowrap">
                {['Collected', 'Barcode Generated'].includes(String(s.status)) && <button type="button" className="inv-top" onClick={() => setDisp(s)} data-testid={`st-dispatch-${s.sampleNo}`}>Dispatch To Lab</button>}
                {s.status === 'Dispatched' && <button type="button" className="inv-top" onClick={() => act(() => receiveSample(String(s.id), name), `${s.sampleNo} received at the lab. Next: Accept or Reject.`)} data-testid={`st-receive-${s.sampleNo}`}>Receive at Lab</button>}
                {s.status === 'Received' && <button type="button" className="inv-top" onClick={() => act(() => acceptSample(String(s.id), name), `${s.sampleNo} accepted. Next: Start Processing in the Investigation Workflow.`)} data-testid={`st-accept-${s.sampleNo}`}>Accept</button>}
                {s.status === 'Accepted' && <Link href={`/diagnostics/investigation/laboratory?stage=processing&q=${encodeURIComponent(String(s.requestNo))}`} className="inv-act" style={{ display: 'inline-block', padding: '2px 8px' }} data-testid={`st-process-${s.sampleNo}`}>Start Processing</Link>}
                {s.status !== 'Rejected' && s.status !== 'Processing' && <> <Link href={`/diagnostics/sample/rejection?sample=${encodeURIComponent(String(s.sampleNo))}`} className="inv-act" style={{ display: 'inline-block', padding: '2px 8px', color: '#c62828' }} data-testid={`st-reject-${s.sampleNo}`}>Reject</Link></>}
                {' '}<button type="button" className="inv-act" onClick={() => setDetails(s)} data-testid={`st-details-${s.sampleNo}`}>Details</button></td></tr>); })}
            {!rows.length && <tr><td colSpan={9} className="evs-none">No sample here.</td></tr>}</tbody></table>
      </div>
      <Toast t={flash} onClose={() => setFlash(null)} />
      {disp && <Modal title={`Dispatch To Lab · ${disp.sampleNo}`} width={460} onClose={() => setDisp(null)} testid="st-dispatch-form">
        <Field l="Sent through"><select className={cls} value={via} onChange={(e) => setVia(e.target.value)} data-testid="st-via">{['By hand', 'Pneumatic tube', 'Courier', 'Lab porter', 'Home collector'].map((c) => <option key={c}>{c}</option>)}</select></Field>
        <p className="evs-sub">Dispatched by {name}, now.</p>
        <div className="flex justify-end gap-2" style={{ marginTop: 10 }}><button type="button" className="inv-act" onClick={() => setDisp(null)}>Cancel</button><button type="button" className="inv-top" onClick={() => dispatch(disp)} data-testid="st-dispatch-save">Dispatch</button></div>
      </Modal>}
      {details && <SampleDetails s={details} onClose={() => setDetails(null)} />}
    </Shell>
  );
}

// ================================================================== 4. Sample Rejection
export function SampleRejectionPage({ sample = '' }: { sample?: string }) {
  const db = useDb(); const mounted = useMounted(); const { name, allowed } = useLabUser(); useSampleRecords();
  const [tab, setTab] = useState<'reject' | 'rejected'>('reject'); const [q, setQ] = useState(sample);
  const [form, setForm] = useState<Row | null>(null); const [f, setF] = useState({ reason: '', remarks: '', by: name, at: nowLocal() }); const [err, setErr] = useState('');
  const [details, setDetails] = useState<Row | null>(null); const [flash, setFlash] = useState<{ k: 'ok' | 'bad'; t: string } | null>(null);
  useEffect(() => { if (!sample) return; const s = sampleByNo(getDb(), sample); if (s && s.status !== 'Rejected') { setForm(s); setF({ reason: '', remarks: '', by: name, at: nowLocal() }); } }, [sample, name]);
  if (!mounted) return <div className="py-16 text-center text-sm text-gray-400">Loading...</div>;
  const needle = q.trim().toLowerCase();
  const hit = (s: Row) => patientMatch(db, String(s.patientId), needle) || [s.sampleNo, s.requestNo, s.testNames].some((v) => String(v || '').toLowerCase().includes(needle));
  const hasResult = (s: Row) => ((s.orderIds as string[]) || []).some((id) => { const o = db.diagnosticOrders.find((x) => x.id === id); return !!(o?.resultEnteredAt || o?.status === 'Completed'); });
  const rejectable = db.samples.filter((s) => s.status !== 'Rejected' && !hasResult(s) && hit(s));
  const rejected = db.samples.filter((s) => s.status === 'Rejected' && hit(s)).sort((a, b) => String((b.rejection as Row)?.at).localeCompare(String((a.rejection as Row)?.at)));
  const save = () => { setErr(''); try { if (!allowed) throw new DbError('Only laboratory staff can reject samples.'); rejectSample(String(form!.id), f); setFlash({ k: 'ok', t: `${form!.sampleNo} rejected. Its tests are back in Sample Collection for recollection with a new sample ID.` }); setForm(null); setTab('rejected'); } catch (e) { setErr(msg(e)); } };
  return (
    <Shell title="Sample Rejection" help="Reject a sample that cannot be tested. The tests stay on the same order and go back to Sample Collection; the recollected sample gets a new sample ID. The rejected sample and its reason are kept." testid="sample-rejection">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={tab === 'reject' ? 'inv-top' : 'inv-act'} onClick={() => setTab('reject')} data-testid="rj-tab-reject">Reject a sample ({rejectable.length})</button>
        <button type="button" className={tab === 'rejected' ? 'inv-top' : 'inv-act'} onClick={() => setTab('rejected')} data-testid="rj-tab-rejected">Rejected samples ({rejected.length})</button>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Sample ID, patient, UHID, LAB No." style={{ width: 280, marginLeft: 8 }} data-testid="rj-q" />
      </div>
      <div style={{ overflowX: 'auto', marginTop: 10, background: '#fff' }}>
        {tab === 'reject'
          ? <table className="evs-table evd-table" data-testid="rj-table"><thead><tr>{['Sample ID', 'Patient', 'UHID', 'LAB No.', 'Tests', 'Specimen / Container', 'Status', 'Collected', 'Action'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>{rejectable.map((s) => { const p = patientOf(db, s.patientId); return <tr key={s.id}><td><b>{s.sampleNo}</b></td><td>{fullName(p)}</td><td>{p?.uhid}</td><td>{s.requestNo}</td><td>{s.testNames}</td><td>{s.specimen} · {s.container}</td><td><Badge s={String(s.status)} /></td><td>{s.collectedBy}<div className="evs-sub">{dateTimeOf(s.collectedAt)}</div></td>
              <td><button type="button" className="inv-act" style={{ color: '#c62828' }} onClick={() => { setErr(''); setF({ reason: '', remarks: '', by: name, at: nowLocal() }); setForm(s); }} data-testid={`rj-reject-${s.sampleNo}`}>Reject</button></td></tr>; })}
              {!rejectable.length && <tr><td colSpan={9} className="evs-none">No sample can be rejected here (a sample cannot be rejected after its result is entered).</td></tr>}</tbody></table>
          : <table className="evs-table evd-table" data-testid="rj-rejected"><thead><tr>{['Sample ID', 'Patient', 'UHID', 'LAB No.', 'Tests', 'Reason', 'Remarks', 'Rejected by', 'Recollection', 'Action'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>{rejected.map((s) => { const p = patientOf(db, s.patientId); const r = ((s.rejection as Row) || {}) as Row; const n = recollectedAs(db, String(s.sampleNo));
              return <tr key={s.id} data-sample={s.sampleNo}><td><b>{s.sampleNo}</b></td><td>{fullName(p)}</td><td>{p?.uhid}</td><td>{s.requestNo}</td><td>{s.testNames}</td><td style={{ color: '#c62828' }}>{r.reason}</td><td>{r.remarks}</td><td>{r.by}<div className="evs-sub">{dateTimeOf(r.at)}</div></td>
                <td data-testid={`rj-recollect-${s.sampleNo}`}>{n ? <>Recollected as <b>{n.sampleNo}</b></> : <Link href="/diagnostics/sample/collection" className="evd-link">Waiting: collect again</Link>}</td>
                <td><button type="button" className="inv-act" onClick={() => setDetails(s)}>Details</button></td></tr>; })}
              {!rejected.length && <tr><td colSpan={10} className="evs-none">No rejected sample.</td></tr>}</tbody></table>}
      </div>
      {!allowed && <p className="evs-sub" style={{ marginTop: 6 }}>You can view this page. Rejecting samples is for laboratory staff.</p>}
      <Toast t={flash} onClose={() => setFlash(null)} />
      {form && <Modal title={`Reject sample · ${form.sampleNo}`} width={560} onClose={() => setForm(null)} testid="rj-form">
        <p style={{ marginBottom: 6 }}>{fullName(patientOf(db, form.patientId))} · {form.requestNo} · {form.testNames} · {form.specimen}</p>
        <ErrorLine err={err} id="rj-error" />
        <Field l="Reason"><select className={cls} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} data-testid="rj-reason"><option value="">Select</option>{REJECT_REASONS.map((r) => <option key={r}>{r}</option>)}</select></Field>
        <Field l="Remarks"><textarea className={cls} rows={2} value={f.remarks} onChange={(e) => setF({ ...f, remarks: e.target.value })} style={{ width: '100%', border: '1px solid #b9c4d1', padding: '4px 8px' }} placeholder={f.reason === 'Other' ? 'Required: write the reason' : 'Optional'} data-testid="rj-remarks" /></Field>
        <Field l="Rejected by"><input className={cls} value={f.by} onChange={(e) => setF({ ...f, by: e.target.value })} data-testid="rj-by" /></Field>
        <Field l="Date and time"><input className={cls} type="datetime-local" value={f.at} max={nowLocal()} onChange={(e) => setF({ ...f, at: e.target.value })} data-testid="rj-at" /></Field>
        <div className="flex justify-end gap-2" style={{ marginTop: 10 }}><button type="button" className="inv-act" onClick={() => setForm(null)}>Cancel</button><button type="button" className="inv-top" style={{ background: '#c62828', borderColor: '#c62828' }} onClick={save} data-testid="rj-save">Reject Sample</button></div>
      </Modal>}
      {details && <SampleDetails s={details} onClose={() => setDetails(null)} />}
    </Shell>
  );
}

// ================================================================== 5. Home Collection
function HomeForm({ edit, by, onClose, onDone }: { edit: Row | null; by: string; onClose: () => void; onDone: (t: string) => void }) {
  const db = useDb();
  const [pq, setPq] = useState(''); const [patientId, setPatientId] = useState(String(edit?.patientId || '')); const p = db.patients.find((x) => x.id === patientId);
  const [f, setF] = useState({ address: String(edit?.address || ''), phone: String(edit?.phone || ''), scheduledAt: edit?.scheduledAt ? new Date(Date.parse(String(edit.scheduledAt)) - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '', collectorId: String(edit?.collectorId || ''), notes: String(edit?.notes || '') });
  const [ids, setIds] = useState<string[]>((edit?.orderIds as string[]) || []); const [err, setErr] = useState('');
  // The patient box is a drop-down of registered patients (type to narrow it) and also accepts a new name, which registers a new patient.
  const label = (x: Row) => `${fullName(x)} · ${x.uhid}${x.phone ? ` · ${x.phone}` : ''}`;
  const registered = useMemo(() => db.patients.filter((x) => x.status !== 'Inactive'), [db.patients]);
  const [man, setMan] = useState({ gender: '', age: '', doctorId: '', testQ: '', history: '', diagnosis: '' }); const [mTests, setMTests] = useState<string[]>([]);
  const typed = pq.trim(); const isNew = !edit && !patientId && typed.length >= 2;
  const onType = (v: string) => { setPq(v); const hit = registered.find((x) => label(x).toLowerCase() === v.trim().toLowerCase()); if (hit) pick(hit.id); };
  const doctors = doctorsOf(db); const shownTests = LAB_TESTS.filter((t) => !man.testQ.trim() || t.toLowerCase().includes(man.testQ.trim().toLowerCase())).slice(0, 40);
  // tests not acknowledged yet can be booked; they must be acknowledged (Test Acknowledge) before the sample is collected at home
  const pending = db.diagnosticOrders.filter((o) => o.patientId === patientId && o.category === 'Laboratory' && o.status === 'Ordered' && !activeSampleOf(db, o.id));
  const staff = db.staff.filter((s) => String(s.status || 'Active') === 'Active').sort((a, b) => Number(a.staffType === 'Doctor') - Number(b.staffType === 'Doctor'));
  const pick = (id: string) => { const x = db.patients.find((q) => q.id === id); setPatientId(id); setIds([]); setF((v) => ({ ...v, address: [x?.address, x?.city, x?.pincode].filter(Boolean).join(', '), phone: String(x?.phone || '') })); };
  /** New patient typed by hand: checks first (so nothing half-saved), then registers the patient, makes the lab order and books the visit. */
  const saveNew = () => {
    const digits = f.phone.replace(/\D/g, ''); const mobile = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits;
    if (typed.length < 2) throw new DbError('Enter the patient name');
    if (!man.gender) throw new DbError('Choose the gender of the new patient');
    const age = Number(man.age); if (!man.age.trim() || !Number.isFinite(age) || age < 0 || age > 120) throw new DbError('Enter the age in years (0 to 120)');
    if (!man.doctorId) throw new DbError('Choose the referring doctor');
    if (!mTests.length) throw new DbError('Choose at least one test to collect');
    if (man.history.trim().length < 3) throw new DbError('Enter the clinical history or reason for the tests');
    if (man.diagnosis.trim().length < 3) throw new DbError('Enter the provisional diagnosis');
    if (!f.address.trim()) throw new DbError('Enter the address for the home visit');
    if (!/^[6-9]\d{9}$/.test(mobile)) throw new DbError('Enter a valid 10-digit mobile number');
    if (!f.scheduledAt || Number.isNaN(Date.parse(f.scheduledAt))) throw new DbError('Choose the visit date and time');
    if (Date.parse(f.scheduledAt) < Date.now() - 15 * 60000) throw new DbError('The visit time cannot be in the past');
    const twin = db.patients.find((x) => String(x.phone || '').replace(/\D/g, '').slice(-10) === mobile && fullName(x).toLowerCase().includes(typed.split(/\s+/)[0].toLowerCase()));
    if (twin) throw new DbError(`${fullName(twin)} (${twin.uhid}) is already registered with this mobile. Choose the patient from the list.`);
    const parts = typed.split(/\s+/); const dob = new Date(); dob.setFullYear(dob.getFullYear() - Math.floor(age)); dob.setMonth(0, 1);
    let pt: Row = registerPatient({ title: '', firstName: parts[0], lastName: parts.slice(1).join(' '), gender: man.gender, dob: dob.toISOString().slice(0, 10), phone: mobile, address: f.address.trim(), registrationType: 'Self', referredBy: 'Home collection' });
    let made: Row[]; try { made = createManualLabOrder({ patientId: pt.id, doctorId: man.doctorId, externalReferrer: '', priority: 'Routine', requestedFor: '', tests: mTests, fasting: mTests.some((t) => SPECIMEN[t]?.fasting), collectionPoint: 'Home collection', clinicalHistory: man.history.trim(), provisionalDiagnosis: man.diagnosis.trim(), notes: `Booked for home collection` }, by); } catch (e) { remove('patients', pt.id); throw e; }
    let h: Row; try { h = createHomeCollection({ patientId: pt.id, orderIds: made.map((o) => o.id), ...f, phone: mobile }, by); } catch (e) { made.forEach((o) => remove('diagnosticOrders', o.id)); remove('patients', pt.id); throw e; }
    onDone(`Home collection ${h.homeNo} booked for new patient ${fullName(pt)} (${pt.uhid}), request ${made[0]?.requestNo}. Acknowledge the tests in Test Acknowledge before the collector takes the samples.`);
  };
  const save = () => { setErr(''); try { if (isNew) { saveNew(); onClose(); return; } const input = { patientId, orderIds: ids, ...f };
    if (edit) { updateHomeCollection(String(edit.id), input, by); onDone(`Home collection ${edit.homeNo} updated.`); } else { const h = createHomeCollection(input, by); onDone(`Home collection ${h.homeNo} booked${f.collectorId ? ' and assigned' : ''}.`); } onClose(); } catch (e) { setErr(msg(e)); } };
  return (
    <Modal title={edit ? `Edit home collection · ${edit.homeNo}` : 'New Home Collection'} width={820} onClose={onClose} testid="hc-form">
      <ErrorLine err={err} id="hc-error" />
      {p ? <div className="flex items-center gap-4" style={{ background: '#eef6fd', padding: '6px 10px', border: '1px solid #c9ddf1', marginBottom: 8 }} data-testid="hc-patient"><b>{fullName(p)}</b><span>{p.uhid}</span><span>{ageOf(p.dob)} / {String(p.gender || '')}</span>{!edit && <button type="button" className="inv-act ml-auto" onClick={() => { setPatientId(''); setPq(''); setIds([]); }}>Change</button>}</div>
        : <div style={{ marginBottom: 8 }}><Field l="Patient"><input className={cls} list="hc-patients" value={pq} onChange={(e) => onType(e.target.value)} placeholder="Choose a registered patient, or type a new name" autoComplete="off" data-testid="hc-pq" /></Field>
          <datalist id="hc-patients">{registered.map((x) => <option key={x.id} value={label(x)} />)}</datalist>
          {isNew && <div style={{ border: '1px solid #f1d49a', background: '#fff8e8', padding: '8px 10px', marginTop: 4 }} data-testid="hc-newpatient">
            <p style={{ marginBottom: 6 }}><b>New patient: {typed}</b> <span className="evs-sub">not in the list. A new patient with a new UHID is registered when you book. To use an existing patient, pick the name from the list.</span></p>
            <div className="evs-grid3" style={{ gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gap: '4px 18px' }}>
              <Field l="Gender"><select className={cls} value={man.gender} onChange={(e) => setMan({ ...man, gender: e.target.value })} data-testid="hc-n-gender"><option value="">Select</option><option>Female</option><option>Male</option><option>Other</option></select></Field>
              <Field l="Age (years)"><input className={cls} value={man.age} inputMode="numeric" onChange={(e) => setMan({ ...man, age: e.target.value })} data-testid="hc-n-age" /></Field>
              <Field l="Referring doctor"><select className={cls} value={man.doctorId} onChange={(e) => setMan({ ...man, doctorId: e.target.value })} data-testid="hc-n-doctor"><option value="">Select</option>{doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></Field>
            </div>
            <Field l="Clinical history / reason"><input className={cls} value={man.history} onChange={(e) => setMan({ ...man, history: e.target.value })} placeholder="e.g. fever for 3 days" data-testid="hc-n-history" /></Field>
            <Field l="Provisional diagnosis"><input className={cls} value={man.diagnosis} onChange={(e) => setMan({ ...man, diagnosis: e.target.value })} placeholder="e.g. Viral fever" data-testid="hc-n-diagnosis" /></Field>
            <b>Tests to collect</b> <input className={cls} style={{ width: 220, marginLeft: 8 }} value={man.testQ} onChange={(e) => setMan({ ...man, testQ: e.target.value })} placeholder="Search tests" data-testid="hc-n-testq" />
            <div className="flex flex-wrap gap-x-4 gap-y-1" style={{ marginTop: 4, maxHeight: 130, overflow: 'auto' }} data-testid="hc-n-tests">{shownTests.map((t) => <label key={t} className="flex items-center gap-1"><input type="checkbox" checked={mTests.includes(t)} onChange={(e) => setMTests((x) => (e.target.checked ? [...x, t] : x.filter((y) => y !== t)))} data-testid={`hc-n-test-${t}`} /> {t}</label>)}</div>
            {mTests.length > 0 && <p className="evs-sub" style={{ marginTop: 4 }}>Chosen: {mTests.join(', ')}</p>}
          </div>}</div>}
      {p && <div style={{ marginBottom: 8 }}><b>Tests to collect</b> <span className="evs-sub">(this patient&apos;s lab tests waiting for a sample; make a lab order first if there is none)</span>
        <div className="flex flex-wrap gap-x-4 gap-y-1" style={{ marginTop: 4 }} data-testid="hc-tests">{pending.map((o) => <label key={o.id} className="flex items-center gap-1"><input type="checkbox" checked={ids.includes(o.id)} onChange={(e) => setIds((x) => (e.target.checked ? [...x, o.id] : x.filter((y) => y !== o.id)))} data-testid={`hc-test-${o.id}`} /> {o.testName} <span className="evs-sub">({o.requestNo} · {specimenOf(o)}{o.acknowledgedAt ? '' : ' · to be acknowledged'})</span></label>)}
          {!pending.length && <span className="evs-sub">No lab test waiting for this patient. Use + New Lab Order on Investigation Information first.</span>}</div></div>}
      <div className="evs-grid3" style={{ gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: '4px 18px' }}>
        <Field l="Address"><textarea className={cls} rows={2} value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} style={{ width: '100%', border: '1px solid #b9c4d1', padding: '4px 8px' }} data-testid="hc-address" /></Field>
        <Field l="Contact mobile"><input className={cls} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} data-testid="hc-phone" /></Field>
        <Field l="Visit date and time"><input className={cls} type="datetime-local" value={f.scheduledAt} onChange={(e) => setF({ ...f, scheduledAt: e.target.value })} data-testid="hc-when" /></Field>
        <Field l="Collector"><select className={cls} value={f.collectorId} onChange={(e) => setF({ ...f, collectorId: e.target.value })} data-testid="hc-collector"><option value="">Not assigned yet</option>{staff.map((s) => <option key={s.id} value={s.id}>{s.name} · {s.designation || s.staffType}</option>)}</select></Field>
      </div>
      <Field l="Notes"><input className={cls} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} placeholder="e.g. landmark, ring the bell twice" data-testid="hc-notes" /></Field>
      <div className="flex justify-end gap-2" style={{ marginTop: 10 }}><button type="button" className="inv-act" onClick={onClose}>Cancel</button><button type="button" className="inv-top" onClick={save} data-testid="hc-save"><Save size={13} style={{ display: 'inline', marginRight: 4 }} />{edit ? 'Save changes' : 'Book Home Collection'}</button></div>
    </Modal>
  );
}
export function HomeCollectionPage() {
  const db = useDb(); const mounted = useMounted(); const { name, allowed } = useLabUser(); useSampleRecords();
  const [st, setSt] = useState(''); const [q, setQ] = useState(''); const [form, setForm] = useState<{ edit: Row | null } | null>(null); const [collect, setCollect] = useState<Row | null>(null);
  const [cancel, setCancel] = useState<Row | null>(null); const [why, setWhy] = useState(''); const [del, setDel] = useState<Row | null>(null); const [label, setLabel] = useState<Row | null>(null); const [details, setDetails] = useState<Row | null>(null);
  const [flash, setFlash] = useState<{ k: 'ok' | 'bad'; t: string } | null>(null);
  if (!mounted) return <div className="py-16 text-center text-sm text-gray-400">Loading...</div>;
  const needle = q.trim().toLowerCase();
  const all = db.homeCollections;
  const rows = all.filter((h) => (!st || h.status === st) && (patientMatch(db, String(h.patientId), needle) || String(h.homeNo).toLowerCase().includes(needle))).sort((a, b) => String(a.scheduledAt).localeCompare(String(b.scheduledAt)));
  const act = (fn: () => void, ok: string) => { try { if (!allowed) throw new DbError('Only laboratory staff can manage home collections.'); fn(); setFlash({ k: 'ok', t: ok }); } catch (e) { setFlash({ k: 'bad', t: msg(e) }); } };
  const ordersOf = (h: Row) => ((h.orderIds as string[]) || []).map((id) => db.diagnosticOrders.find((o) => o.id === id)).filter(Boolean) as Row[];
  return (
    <Shell title="Home Collection" help="Book a home visit for a patient's pending lab tests, assign the collector and follow the visit: Assigned → On the Way → Collected. Collecting makes the sample IDs and barcodes; the samples are then tracked until the lab receives them." testid="home-collection">
      <div className="evd-tiles">{HOME_STATUSES.map((s) => <Tile key={s} id={`hc-${s.replace(/\s+/g, '-').toLowerCase()}`} label={s} n={all.filter((h) => h.status === s).length} bg={{ Requested: '#e68a00', Assigned: '#5c6bc0', 'On the Way': '#119c9c', Collected: '#2e7d32', Cancelled: '#757575' }[s] || '#5c6b7a'} on={st === s} onClick={() => setSt(st === s ? '' : s)} />)}</div>
      <div className="evd-row" style={{ marginTop: 10 }}><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Patient, UHID, phone or HC No." style={{ width: 280 }} data-testid="hc-q" />
        <button type="button" className="inv-top ml-auto" style={{ background: '#2e7d32', borderColor: '#2e7d32' }} onClick={() => (allowed ? setForm({ edit: null }) : setFlash({ k: 'bad', t: 'Only laboratory staff can book home collections.' }))} data-testid="hc-new"><Plus size={13} style={{ display: 'inline', marginRight: 3 }} />New Home Collection</button></div>
      <div style={{ overflowX: 'auto', marginTop: 10, background: '#fff' }}>
        <table className="evs-table evd-table" data-testid="hc-table"><thead><tr>{['HC No.', 'Patient', 'Contact', 'Address', 'Tests', 'Visit', 'Collector', 'Status', 'Samples / Delivery', 'Action'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{rows.map((h) => { const p = patientOf(db, h.patientId); const samples = ((h.sampleNos as string[]) || []).map((n) => sampleByNo(db, n)).filter(Boolean) as Row[]; const open = !['Collected', 'Cancelled'].includes(String(h.status));
            return (<tr key={h.id} data-home={h.homeNo}><td><b>{h.homeNo}</b></td><td>{fullName(p)}<div className="evs-sub">{p?.uhid}</div></td><td>{h.phone}</td><td style={{ maxWidth: 200 }}>{h.address}{h.notes ? <div className="evs-sub">{h.notes}</div> : null}</td>
              <td>{ordersOf(h).map((o) => o.testName).join(', ')}</td><td>{dateTimeOf(h.scheduledAt)}</td><td>{h.collectorId ? staffName(db, String(h.collectorId)) : <span className="evs-sub">not assigned</span>}</td>
              <td data-testid={`hc-status-${h.homeNo}`}><b>{h.status}</b>{h.cancelReason ? <div className="evs-sub">{h.cancelReason}</div> : null}</td>
              <td>{samples.map((s) => <div key={s.id} style={{ marginBottom: 6, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}><button type="button" className="inv-act" style={{ fontWeight: 600 }} onClick={() => setDetails(s)} data-testid={`hc-sample-${s.sampleNo}`}>{s.sampleNo}</button><Badge s={String(s.status)} /><button type="button" className="inv-act" onClick={() => setLabel(s)} data-testid={`hc-label-${s.sampleNo}`}>Barcode</button></div>)}
                {samples.some((s) => ['Collected', 'Barcode Generated'].includes(String(s.status))) && <Link href="/diagnostics/sample/tracking" className="inv-top" style={{ display: 'inline-block', textDecoration: 'none' }} data-testid={`hc-dispatch-${h.homeNo}`}>Dispatch To Lab →</Link>}</td>
              <td className="whitespace-nowrap">
                {open && <button type="button" className="inv-act" onClick={() => (allowed ? setForm({ edit: h }) : setFlash({ k: 'bad', t: 'Only laboratory staff can edit home collections.' }))} data-testid={`hc-edit-${h.homeNo}`}>Edit / Assign</button>}
                {h.status === 'Assigned' && <> <button type="button" className="inv-act" onClick={() => act(() => setHomeStatus(String(h.id), 'On the Way', name), `${h.homeNo}: collector on the way.`)} data-testid={`hc-otw-${h.homeNo}`}>On the Way</button></>}
                {['Assigned', 'On the Way'].includes(String(h.status)) && <> <button type="button" className="inv-top" onClick={() => (allowed ? setCollect(h) : setFlash({ k: 'bad', t: 'Only laboratory staff can collect samples.' }))} data-testid={`hc-collect-${h.homeNo}`}>Collected</button></>}
                {open && <> <button type="button" className="inv-act" onClick={() => { setWhy(''); setCancel(h); }} data-testid={`hc-cancel-${h.homeNo}`}>Cancel</button></>}
                {h.status !== 'Collected' && <> <button type="button" className="inv-act" style={{ color: '#c62828' }} onClick={() => setDel(h)} data-testid={`hc-delete-${h.homeNo}`}>Delete</button></>}</td></tr>); })}
            {!rows.length && <tr><td colSpan={10} className="evs-none">No home collection{st ? ` with status ${st}` : ''}.</td></tr>}</tbody></table>
      </div>
      <Toast t={flash} onClose={() => setFlash(null)} />
      {form && <HomeForm edit={form.edit} by={name} onClose={() => setForm(null)} onDone={(t) => setFlash({ k: 'ok', t })} />}
      {collect && <CollectForm orders={ordersOf(collect)} by={collect.collectorId ? staffName(db, String(collect.collectorId)) : name} source="Home Collection" homeCollectionId={String(collect.id)} onClose={() => setCollect(null)} onDone={(nos) => setFlash({ k: 'ok', t: `${collect.homeNo} collected: ${nos.join(', ')}. Print the barcodes, then Dispatch To Lab on Sample Tracking.` })} />}
      {cancel && <Modal title={`Cancel ${cancel.homeNo}`} width={460} onClose={() => setCancel(null)} testid="hc-cancel-form">
        <Field l="Reason"><input className={cls} value={why} onChange={(e) => setWhy(e.target.value)} placeholder="e.g. patient not at home" data-testid="hc-cancel-why" /></Field>
        <div className="flex justify-end gap-2" style={{ marginTop: 10 }}><button type="button" className="inv-act" onClick={() => setCancel(null)}>Back</button><button type="button" className="inv-top" onClick={() => { act(() => setHomeStatus(String(cancel.id), 'Cancelled', name, why), `${cancel.homeNo} cancelled.`); setCancel(null); }} data-testid="hc-cancel-save">Cancel Visit</button></div>
      </Modal>}
      {del && <Modal title={`Delete ${del.homeNo}?`} width={460} onClose={() => setDel(null)} testid="hc-delete-form">
        <p>This removes the home collection booking. The lab tests stay on the order.</p>
        <div className="flex justify-end gap-2" style={{ marginTop: 10 }}><button type="button" className="inv-act" onClick={() => setDel(null)}>Keep</button><button type="button" className="inv-top" style={{ background: '#c62828', borderColor: '#c62828' }} onClick={() => { act(() => deleteHomeCollection(String(del.id)), `${del.homeNo} deleted.`); setDel(null); }} data-testid="hc-delete-yes">Delete</button></div>
      </Modal>}
      {label && <LabelViewer s={label} by={name} onClose={() => setLabel(null)} />}
      {details && <SampleDetails s={details} onClose={() => setDetails(null)} />}
    </Shell>
  );
}

// ================================================================== 6. Collection History
export function CollectionHistoryPage() {
  const db = useDb(); const mounted = useMounted(); useSampleRecords();
  const [f, setF] = useState({ from: '', to: '', name: '', uhid: '', sample: '', lab: '', collector: '', status: '' }); const [details, setDetails] = useState<Row | null>(null);
  if (!mounted) return <div className="py-16 text-center text-sm text-gray-400">Loading...</div>;
  const has = (v: unknown, n: string) => !n.trim() || String(v || '').toLowerCase().includes(n.trim().toLowerCase());
  const collectors = [...new Set(db.samples.map((s) => String(s.collectedBy || '')).filter(Boolean))].sort();
  const rows = db.samples.filter((s) => { const p = patientOf(db, s.patientId); const d = String(s.collectedAt || '').slice(0, 10);
    return (!f.from || d >= f.from) && (!f.to || d <= f.to) && has(fullName(p), f.name) && has(p?.uhid, f.uhid) && has(s.sampleNo, f.sample) && has(s.requestNo, f.lab) && (!f.collector || s.collectedBy === f.collector) && (!f.status || s.status === f.status); })
    .sort((a, b) => String(b.collectedAt).localeCompare(String(a.collectedAt)));
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <Shell title="Collection History" help="Every sample ever collected, including rejected ones and home collections. Open a sample to see its full history: tests, status changes, label prints, rejection and recollection." testid="collection-history">
      <div className="evd-row" style={{ flexWrap: 'wrap', gap: 6 }}>
        <label>From</label><input type="date" value={f.from} onChange={set('from')} style={{ width: 140 }} data-testid="ch-from" /><label>To</label><input type="date" value={f.to} onChange={set('to')} style={{ width: 140 }} data-testid="ch-to" />
        <input value={f.name} onChange={set('name')} placeholder="Patient name" style={{ width: 150 }} data-testid="ch-name" /><input value={f.uhid} onChange={set('uhid')} placeholder="UHID" style={{ width: 120 }} data-testid="ch-uhid" />
        <input value={f.sample} onChange={set('sample')} placeholder="Sample ID" style={{ width: 140 }} data-testid="ch-sample" /><input value={f.lab} onChange={set('lab')} placeholder="LAB No." style={{ width: 130 }} data-testid="ch-lab" />
        <select value={f.collector} onChange={set('collector')} style={{ width: 150 }} data-testid="ch-collector"><option value="">All collectors</option>{collectors.map((c) => <option key={c}>{c}</option>)}</select>
        <select value={f.status} onChange={set('status')} style={{ width: 150 }} data-testid="ch-status"><option value="">All statuses</option>{[...TRACK_STEPS.slice(1), 'Rejected'].map((s) => <option key={s}>{s}</option>)}</select>
        <button type="button" className="ecl-ibtn" style={{ width: 38, height: 28 }} title="Clear" onClick={() => setF({ from: '', to: '', name: '', uhid: '', sample: '', lab: '', collector: '', status: '' })} data-testid="ch-clear"><Eraser size={15} /></button>
      </div>
      <div style={{ overflowX: 'auto', marginTop: 10, background: '#fff' }}>
        <table className="evs-table evd-table" data-testid="ch-table"><thead><tr>{['Sample ID', 'Collected', 'Patient', 'UHID', 'LAB No.', 'Tests', 'Specimen', 'Collector', 'Source', 'Status', 'Action'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{rows.map((s) => { const p = patientOf(db, s.patientId); return (<tr key={s.id} data-sample={s.sampleNo}><td><b>{s.sampleNo}</b>{s.recollectionOf ? <div className="evs-sub">recollection of {s.recollectionOf}</div> : null}</td><td>{dateTimeOf(s.collectedAt)}</td><td>{fullName(p)}</td><td>{p?.uhid}</td><td>{s.requestNo}</td><td>{s.testNames}</td><td>{s.specimen}</td><td>{s.collectedBy}</td><td>{s.source}</td><td><Badge s={String(s.status)} /></td>
            <td><button type="button" className="inv-act" onClick={() => setDetails(s)} data-testid={`ch-open-${s.sampleNo}`}>Open</button></td></tr>); })}
            {!rows.length && <tr><td colSpan={11} className="evs-none">No sample for these filters.</td></tr>}</tbody></table>
        <p className="evs-sub" style={{ marginTop: 6 }}>{rows.length} of {db.samples.length} samples.</p>
      </div>
      {details && <SampleDetails s={details} onClose={() => setDetails(null)} />}
    </Shell>
  );
}
