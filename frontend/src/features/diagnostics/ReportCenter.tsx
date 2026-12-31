"use client";

// Patient Reports: Cardiology Reports, Blood Bank Reports, Download Reports.
// The reports are the lab and radiology orders processed in the existing workflow desks; "Continue" opens the desk at the next step.
import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Download, Paperclip, Printer } from 'lucide-react';
import { useAuthStore } from '@/lib/store';
import { useDb, getDb, DbError, type Db, type Row } from '@/data/db';
import { ageOf, dateTimeOf, fullName, patientOf, staffName } from '@/data/receptionActions';
import { sourceOf, type ResultRow } from '@/data/labFlow';
import {
  BB_TESTS, DOWNLOAD_PURPOSES, TRACING_TYPES, addTracing, bbResult, buildGroupCard, buildIndexPdf, bundleFileName, cardioSummary, cardioType, crossMatchMismatch, dataUrlBytes, deptOf,
  groupDiscrepancy, groupOf, groupingsOf, isBloodBank, logDownload, makeZip, nextDeskStep, pdfNameOf, pdfOf, removeTracing, reportState, type CardioType, type ReportDept,
} from '@/data/reportCenter';
import { fileOf, fileSize } from '@/data/files';
import { toast } from '@/lib/toast';
import { useMounted } from '@/features/admin/ui';
import { ErrorLine, Field, Modal, Shell, Tile, Toast } from './SamplePages';
import ReportViewer from './ReportViewer';

const msg = (e: unknown) => (e instanceof DbError ? e.message : e instanceof Error ? e.message : 'Something went wrong. Please try again.');
const cls = 'inv-in';
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const localDay = (iso: unknown) => { if (!iso) return ''; const d = new Date(String(iso)); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
type Flash = { k: 'ok' | 'bad'; t: string } | null;
const STATE_COLOR: Record<string, string> = { Ordered: '#e68a00', 'In progress': '#27a0c9', 'Awaiting verification': '#8e24aa', Verified: '#1565c0', 'Final report': '#119c9c', Released: '#2e7d32', Cancelled: '#9e9e9e' };
const Badge = ({ s }: { s: string }) => <span style={{ background: STATE_COLOR[s] || '#5c6b7a', color: '#fff', padding: '1px 7px', borderRadius: 3, fontWeight: 600, whiteSpace: 'nowrap', fontSize: 11.5 }}>{s}</span>;
const Warn = ({ t }: { t: string }) => <span style={{ border: '1px solid #c62828', color: '#c62828', padding: '0 5px', borderRadius: 3, fontWeight: 700, fontSize: 11, whiteSpace: 'nowrap', marginRight: 3 }}>{t}</span>;
function useStaff() { const user = useAuthStore((s) => s.user); return { name: user?.name || 'Staff', allowed: /admin|super|lab|radiol|cardio|blood|patholog|diagnos|doctor|technician|imaging|record/i.test(`${user?.role || ''} ${user?.department || ''}`) }; }
const PatientCell = ({ db, o }: { db: Db; o: Row }) => { const p = patientOf(db, o.patientId); return <td>{fullName(p)}<div className="evs-sub">{p?.uhid} · {ageOf(p?.dob)} / {String(p?.gender || '').slice(0, 1)}</div></td>; };
const download = (data: Blob | string, name: string) => { const url = typeof data === 'string' ? data : URL.createObjectURL(data); const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); if (typeof data !== 'string') setTimeout(() => URL.revokeObjectURL(url), 4000); };
const matchQ = (db: Db, o: Row, q: string) => { const n = q.trim().toLowerCase(); if (!n) return true; const p = patientOf(db, o.patientId); return [fullName(p), p?.uhid, o.requestNo, o.testName].some((v) => String(v || '').toLowerCase().includes(n)); };
const dateOf = (o: Row) => String(o.reportDispatchedAt || o.completedAt || o.resultEnteredAt || o.orderedAt || '');

/** Continue in the workflow desk, View / Print, Download. Downloads are logged. */
function ReportActions({ o, by, onView, prefix }: { o: Row; by: string; onView: (o: Row) => void; prefix: string }) {
  const next = nextDeskStep(o); const pdf = pdfOf(o); const released = reportState(o) === 'Released';
  return <>
    {next && <Link href={next.href} className="inv-top" style={{ display: 'inline-block' }} data-testid={`${prefix}-next-${o.id}`}>{next.label}</Link>}
    {pdf && <> <button type="button" className={released ? 'inv-top' : 'inv-act'} onClick={() => onView(o)} data-testid={`${prefix}-view-${o.id}`}><Printer size={12} style={{ display: 'inline', marginRight: 3 }} />View / Print</button></>}
    {pdf && released && <> <button type="button" className="inv-act" onClick={async () => { let file = ''; try { file = await fileOf(pdf); } catch (e) { toast.error(msg(e)); return; } try { logDownload({ orderIds: [o.id], purpose: 'Patient copy', note: '', fileName: pdfNameOf(o), kind: 'Single report', by }); download(file, pdfNameOf(o)); } catch { /* logged on the next try */ } }} data-testid={`${prefix}-dl-${o.id}`}><Download size={12} style={{ display: 'inline' }} /></button></>}
  </>;
}

// ================================================================== Cardiology Reports
function TracingsDialog({ o, by, allowed, onClose, say }: { o: Row; by: string; allowed: boolean; onClose: () => void; say: (k: 'ok' | 'bad', t: string) => void }) {
  const db = useDb(); const cur = db.diagnosticOrders.find((x) => x.id === o.id) || o; const list = (cur.tracings as Row[]) || [];
  const [kind, setKind] = useState(cardioType(o) === 'ECG' ? 'ECG tracing' : cardioType(o) === 'TMT' ? 'TMT strips' : cardioType(o) === 'Holter' ? 'Holter summary' : 'Echo images');
  const [note, setNote] = useState(''); const [err, setErr] = useState(''); const [view, setView] = useState<Row | null>(null); const [del, setDel] = useState<Row | null>(null); const [why, setWhy] = useState('');
  const pick = (f?: File) => { if (!f) return; setErr(''); const r = new FileReader(); r.onload = () => { try { if (!allowed) throw new DbError('Only diagnostic staff can attach files.'); addTracing(o.id, { kind, name: f.name, type: f.type, size: f.size, data: String(r.result), note }, by); setNote(''); say('ok', `${f.name} attached to ${o.requestNo}.`); } catch (e) { setErr(msg(e)); } }; r.readAsDataURL(f); };
  return (<Modal title={`Tracings & Images · ${o.requestNo} · ${o.testName}`} width={720} onClose={onClose} testid="trc-form">
    <ErrorLine err={err} id="trc-error" />
    <table className="evs-table" style={{ width: '100%', marginBottom: 8 }} data-testid="trc-list"><thead><tr><th>File</th><th>Type</th><th>Added</th><th>Note</th><th /></tr></thead>
      <tbody>{list.map((t) => <tr key={String(t.id)}><td>{t.name}<div className="evs-sub">{Math.round(Number(t.size) / 1024)} KB</div></td><td>{t.kind}</td><td>{t.by}<div className="evs-sub">{dateTimeOf(t.at)}</div></td><td>{t.note}</td>
        <td className="whitespace-nowrap"><button type="button" className="inv-act" onClick={() => setView(t)} data-testid={`trc-open-${t.name}`}>Open</button>{allowed && reportState(cur) !== 'Released' && <> <button type="button" className="inv-act" style={{ color: '#c62828' }} onClick={() => { setDel(t); setWhy(''); }} data-testid={`trc-del-${t.name}`}>Remove</button></>}</td></tr>)}
        {!list.length && <tr><td colSpan={5} className="evs-none">No file attached.</td></tr>}</tbody></table>
    {((cur.tracingLog as Row[]) || []).map((l, i) => <p key={i} className="evs-sub">{l.action} {l.name} by {l.by}, {dateTimeOf(l.at)}: {l.reason}</p>)}
    {allowed && <div style={{ border: '1px solid #c9ddf1', background: '#f5f9fd', padding: '6px 10px' }}>
      <div className="evs-grid3" style={{ gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: '4px 18px' }}>
        <Field l="File is"><select className={cls} value={kind} onChange={(e) => setKind(e.target.value)} data-testid="trc-kind">{TRACING_TYPES.map((t) => <option key={t}>{t}</option>)}</select></Field>
        <Field l="Note"><input className={cls} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. 12-lead resting, 25 mm/s" data-testid="trc-note" /></Field>
      </div>
      <div className="evs-f"><span>Upload</span><div><input type="file" accept=".pdf,.png,.jpg,.jpeg" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} data-testid="trc-file" /> <span className="evs-sub">PDF, PNG or JPG, up to 600 KB, max 5 files</span></div></div>
    </div>}
    {view && <ReportViewer dataUrl={String(view.data)} fileName={String(view.name)} title={`${o.requestNo} · ${view.kind}`} onClose={() => setView(null)} />}
    {del && <Modal title={`Remove ${del.name}?`} width={440} onClose={() => setDel(null)} testid="trc-del-confirm">
      <Field l="Reason"><input className={cls} value={why} onChange={(e) => setWhy(e.target.value)} placeholder="e.g. wrong patient's tracing" data-testid="trc-del-why" /></Field>
      <div className="flex justify-end gap-2" style={{ marginTop: 10 }}><button type="button" className="inv-act" onClick={() => setDel(null)}>Cancel</button><button type="button" className="inv-top" style={{ background: '#c62828' }} onClick={() => { try { removeTracing(o.id, String(del.id), by, why); setDel(null); say('ok', `${del.name} removed.`); } catch (e) { setErr(msg(e)); setDel(null); } }} data-testid="trc-del-yes">Remove</button></div>
    </Modal>}
  </Modal>);
}
/** All cardiology studies of one patient, newest first, with the heart-rate / QTc trend of the ECGs. */
function CardioHistory({ db, patientId, onClose, onView }: { db: Db; patientId: string; onClose: () => void; onView: (o: Row) => void }) {
  const p = patientOf(db, patientId);
  const list = db.diagnosticOrders.filter((o) => o.patientId === patientId && cardioType(o) && o.status !== 'Cancelled').sort((a, b) => dateOf(b).localeCompare(dateOf(a)));
  const ecg = list.filter((o) => cardioType(o) === 'ECG' && (o.resultRows as ResultRow[] | undefined)?.length).reverse();
  const v = (o: Row, n: string) => String(((o.resultRows as ResultRow[]) || []).find((r) => r.name === n)?.result || '');
  return (<Modal title={`Cardiac history · ${fullName(p)} (${p?.uhid})`} width={820} onClose={onClose} testid="cardio-history">
    {ecg.length > 1 && <div style={{ marginBottom: 8 }} data-testid="cardio-trend"><b>ECG trend:</b> {ecg.map((o) => `${String(dateOf(o)).slice(0, 10)}: HR ${v(o, 'Heart rate') || '-'}, QTc ${v(o, 'QTc') || '-'}`).join('  →  ')}</div>}
    <table className="evs-table" style={{ width: '100%' }}><thead><tr><th>Date</th><th>Study</th><th>Request</th><th>Findings</th><th>Status</th><th /></tr></thead>
      <tbody>{list.map((o) => <tr key={o.id}><td>{dateTimeOf(dateOf(o))}</td><td>{o.testName}</td><td>{o.requestNo}</td><td style={{ color: o.abnormal || o.radAbnormal ? '#c62828' : undefined }}>{cardioSummary(o) || '-'}</td><td><Badge s={reportState(o)} /></td>
        <td>{pdfOf(o) && <button type="button" className="inv-act" onClick={() => onView(o)}>View</button>}</td></tr>)}</tbody></table>
  </Modal>);
}
export function CardiologyReportsPage() {
  const db = useDb(); const mounted = useMounted(); const { name, allowed } = useStaff();
  const [tile, setTile] = useState(''); const [q, setQ] = useState(''); const [type, setType] = useState(''); const [st, setSt] = useState(''); const [from, setFrom] = useState(''); const [to, setTo] = useState('');
  const [viewing, setViewing] = useState<Row | null>(null); const [trc, setTrc] = useState<Row | null>(null); const [hist, setHist] = useState(''); const [flash, setFlash] = useState<Flash>(null);
  if (!mounted) return <div className="py-16 text-center text-sm text-gray-400">Loading...</div>;
  const all = db.diagnosticOrders.filter((o) => cardioType(o) && o.status !== 'Cancelled');
  const ab = (o: Row) => !!(o.abnormal || o.radAbnormal || ((o.resultRows as ResultRow[]) || []).some((r) => r.abnormal));
  const TILES: [string, string, (o: Row) => boolean, string][] = [
    ['all', 'All Studies', () => true, '#5c6b7a'], ['ecg', 'ECG', (o) => cardioType(o) === 'ECG', '#c62828'], ['echo', 'Echo / Doppler', (o) => cardioType(o) === 'Echo / Doppler', '#1565c0'], ['tmt', 'TMT / Holter', (o) => ['TMT', 'Holter'].includes(cardioType(o)), '#6a1b9a'],
    ['pending', 'Not Yet Reported', (o) => ['Ordered', 'In progress'].includes(reportState(o)), '#e68a00'], ['verify', 'To Verify / Finalize', (o) => ['Awaiting verification', 'Verified', 'Final report'].includes(reportState(o)), '#8e24aa'],
    ['abnormal', 'Abnormal', ab, '#d84315'], ['today', 'Released Today', (o) => reportState(o) === 'Released' && localDay(o.reportDispatchedAt || o.completedAt) === today(), '#2e7d32'],
  ];
  const t = TILES.find((x) => x[0] === tile);
  const rows = all.filter((o) => (!t || t[2](o)) && (!type || cardioType(o) === type) && (!st || reportState(o) === st) && matchQ(db, o, q) && (!from || localDay(dateOf(o)) >= from) && (!to || localDay(dateOf(o)) <= to))
    .sort((a, b) => dateOf(b).localeCompare(dateOf(a)));
  return (<Shell title="Cardiology Reports" testid="cardiology-reports" help="ECG, TMT and Holter are done through the Laboratory workflow; 2D Echo and Doppler through the Radiology workflow. This page shows them together: where each study is, its key findings, the tracings and images, and the final report. Continue opens the workflow desk at the next step.">
    <div className="evd-tiles">{TILES.map(([k, l, f, c]) => <Tile key={k} id={`cr-${k}`} label={l} n={all.filter(f).length} bg={c} on={tile === k} onClick={() => setTile(tile === k ? '' : k)} />)}</div>
    <div className="evd-row flex flex-wrap gap-2 items-center" style={{ marginTop: 10 }}>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Patient, UHID, request, study" style={{ width: 240 }} data-testid="cr-q" />
      <select value={type} onChange={(e) => setType(e.target.value)} data-testid="cr-type"><option value="">All studies</option>{(['ECG', 'Echo / Doppler', 'TMT', 'Holter'] as CardioType[]).map((x) => <option key={x}>{x}</option>)}</select>
      <select value={st} onChange={(e) => setSt(e.target.value)} data-testid="cr-state"><option value="">All statuses</option>{Object.keys(STATE_COLOR).filter((x) => x !== 'Cancelled').map((x) => <option key={x}>{x}</option>)}</select>
      <span>From</span><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} data-testid="cr-from" /><span>To</span><input type="date" value={to} onChange={(e) => setTo(e.target.value)} data-testid="cr-to" />
      {(tile || q || type || st || from || to) && <button type="button" className="inv-act" onClick={() => { setTile(''); setQ(''); setType(''); setSt(''); setFrom(''); setTo(''); }} data-testid="cr-clear">Clear</button>}
    </div>
    <div style={{ overflowX: 'auto', marginTop: 10, background: '#fff' }}>
      <table className="evs-table evd-table" data-testid="cr-table"><thead><tr>{['Date', 'Request', 'Patient', 'Study', 'Done in', 'Key findings', 'Status', 'Files', 'Action'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((o) => { const n = ((o.tracings as Row[]) || []).length; return (<tr key={o.id} data-cr={o.id}>
          <td>{dateTimeOf(dateOf(o))}</td><td><b>{o.requestNo}</b><div className="evs-sub">{o.priority} · {sourceOf(o)}</div></td><PatientCell db={db} o={o} />
          <td>{o.testName}<div className="evs-sub">ref. {staffName(db, o.doctorId)}</div></td><td>{o.category === 'Radiology' ? 'Radiology workflow' : 'Lab workflow'}</td>
          <td style={{ maxWidth: 280, color: ab(o) ? '#c62828' : undefined, fontWeight: ab(o) ? 600 : 400 }} data-testid={`cr-find-${o.id}`}>{cardioSummary(o) || <span className="evs-sub">not reported yet</span>}</td>
          <td><Badge s={reportState(o)} />{o.verifiedBy ? <div className="evs-sub">{o.verifiedBy}</div> : null}</td>
          <td><button type="button" className="inv-act" onClick={() => setTrc(o)} data-testid={`cr-trc-${o.id}`}><Paperclip size={12} style={{ display: 'inline' }} /> {n}</button></td>
          <td className="whitespace-nowrap"><ReportActions o={o} by={name} onView={setViewing} prefix="cr" /> <button type="button" className="inv-act" onClick={() => setHist(String(o.patientId))} data-testid={`cr-hist-${o.id}`}>History</button></td></tr>); })}
          {!rows.length && <tr><td colSpan={9} className="evs-none">{all.length ? 'Nothing matches.' : 'No cardiology study yet. Order ECG, TMT or Holter as a lab test, or 2D Echo / Doppler as a radiology study.'}</td></tr>}</tbody></table>
    </div>
    <Toast t={flash} onClose={() => setFlash(null)} />
    {viewing && <ReportViewer dataUrl={pdfOf(viewing)} fileName={pdfNameOf(viewing)} title={`${viewing.requestNo} · ${viewing.testName}`} onClose={() => setViewing(null)} />}
    {trc && <TracingsDialog o={trc} by={name} allowed={allowed} onClose={() => setTrc(null)} say={(k, t2) => setFlash({ k, t: t2 })} />}
    {hist && <CardioHistory db={db} patientId={hist} onClose={() => setHist('')} onView={setViewing} />}
  </Shell>);
}

// ================================================================== Blood Bank Reports
function BloodRecord({ db, patientId, onClose }: { db: Db; patientId: string; onClose: () => void }) {
  const p = patientOf(db, patientId); const d = groupDiscrepancy(db, patientId); const groups = groupingsOf(db, patientId);
  const list = db.diagnosticOrders.filter((o) => o.patientId === patientId && isBloodBank(o) && o.status !== 'Cancelled').sort((a, b) => dateOf(b).localeCompare(dateOf(a)));
  return (<Modal title={`Blood record · ${fullName(p)} (${p?.uhid})`} width={780} onClose={onClose} testid="bb-record">
    <p style={{ marginBottom: 8, fontSize: 14 }}>Verified blood group: {groups.length ? <b style={{ color: d.length ? '#c62828' : '#2e7d32' }} data-testid="bb-record-group">{d.length ? `CONFLICT: ${d.join(' / ')}` : groupOf(groups[groups.length - 1])}</b> : <span className="evs-sub">not grouped yet</span>}{groups.length > 1 && !d.length ? <span className="evs-sub"> (confirmed by {groups.length} groupings)</span> : null}</p>
    {d.length > 0 && <p style={{ background: '#fdecea', border: '1px solid #f5c2c0', padding: '5px 8px', marginBottom: 8 }}>Two verified groupings disagree. Treat as a possible wrong-blood-in-tube: collect a fresh sample, regroup, and issue only group O RBCs / AB plasma in an emergency until resolved.</p>}
    <table className="evs-table" style={{ width: '100%' }}><thead><tr><th>Date</th><th>Test</th><th>Request</th><th>Result</th><th>Status</th></tr></thead>
      <tbody>{list.map((o) => { const r = bbResult(o); return <tr key={o.id}><td>{dateTimeOf(dateOf(o))}</td><td>{o.testName}</td><td>{o.requestNo}</td><td style={{ color: r.alert ? '#c62828' : undefined, fontWeight: r.alert ? 700 : 400 }}>{r.text || '-'}</td><td><Badge s={reportState(o)} /></td></tr>; })}</tbody></table>
  </Modal>);
}
export function BloodBankReportsPage() {
  const db = useDb(); const mounted = useMounted(); const { name, allowed } = useStaff();
  const [tile, setTile] = useState(''); const [q, setQ] = useState(''); const [test, setTest] = useState(''); const [viewing, setViewing] = useState<Row | null>(null); const [rec, setRec] = useState(''); const [flash, setFlash] = useState<Flash>(null);
  const [card, setCard] = useState<{ o: Row; dataUrl: string; fileName: string } | null>(null);
  if (!mounted) return <div className="py-16 text-center text-sm text-gray-400">Loading...</div>;
  const all = db.diagnosticOrders.filter((o) => isBloodBank(o) && o.status !== 'Cancelled');
  const conflictPatients = [...new Set(all.map((o) => String(o.patientId)))].filter((pid) => groupDiscrepancy(db, pid).length);
  const issue = (o: Row) => bbResult(o).alert || !!crossMatchMismatch(db, o) || (o.testName === 'Blood group and Rh' && conflictPatients.includes(String(o.patientId)));
  const TILES: [string, string, (o: Row) => boolean, string][] = [
    ['all', 'All Reports', () => true, '#5c6b7a'], ['group', 'Blood Grouping', (o) => o.testName === 'Blood group and Rh', '#c62828'], ['xm', 'Cross-match', (o) => String(o.testName).startsWith('Cross-match'), '#ad1457'],
    ['coombs', 'Coombs / Antibody', (o) => /Coombs|Antibody/.test(String(o.testName)), '#6a1b9a'], ['pending', 'Pending', (o) => reportState(o) !== 'Released', '#e68a00'],
    ['alert', 'Incompatible / Positive / Conflict', issue, '#b71c1c'], ['released', 'Released', (o) => reportState(o) === 'Released', '#2e7d32'],
  ];
  const t = TILES.find((x) => x[0] === tile);
  const rows = all.filter((o) => (!t || t[2](o)) && (!test || o.testName === test) && matchQ(db, o, q)).sort((a, b) => Number(issue(b)) - Number(issue(a)) || dateOf(b).localeCompare(dateOf(a)));
  const makeCard = async (o: Row) => { try { if (!allowed) throw new DbError('Only diagnostic staff can issue blood group cards.'); const c = await buildGroupCard(getDb(), o); setCard({ o, ...c }); } catch (e) { setFlash({ k: 'bad', t: msg(e) }); } };
  return (<Shell title="Blood Bank Reports" testid="blood-bank-reports" help="Blood grouping, cross-match, Coombs and antibody-screen reports. They are ordered like any lab test and processed in the Laboratory workflow (sample, result, verification, final report). This page checks them: incompatible cross-matches, positive Coombs/antibody screens, and patients whose verified groupings disagree. A blood group card can be printed from a released grouping.">
    {conflictPatients.length > 0 && <div style={{ background: '#fdecea', border: '1px solid #f5c2c0', padding: '6px 10px', margin: '4px 0 8px' }} data-testid="bb-conflicts"><b style={{ color: '#c62828' }}>Blood group conflict:</b>{' '}
      {conflictPatients.map((pid) => <button key={pid} type="button" className="evs-link" style={{ marginRight: 10 }} onClick={() => setRec(pid)}>{fullName(patientOf(db, pid))} ({groupDiscrepancy(db, pid).join(' / ')})</button>)}</div>}
    <div className="evd-tiles">{TILES.map(([k, l, f, c]) => <Tile key={k} id={`bb-${k}`} label={l} n={all.filter(f).length} bg={c} on={tile === k} onClick={() => setTile(tile === k ? '' : k)} />)}</div>
    <div className="evd-row flex flex-wrap gap-2 items-center" style={{ marginTop: 10 }}>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Patient, UHID, LAB No." style={{ width: 240 }} data-testid="bb-q" />
      <select value={test} onChange={(e) => setTest(e.target.value)} data-testid="bb-test"><option value="">All tests</option>{BB_TESTS.map((x) => <option key={x}>{x}</option>)}</select>
    </div>
    <div style={{ overflowX: 'auto', marginTop: 10, background: '#fff' }}>
      <table className="evs-table evd-table" data-testid="bb-table"><thead><tr>{['Date', 'Request', 'Patient', 'Test', 'Result', 'Checks', 'Status', 'Action'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((o) => { const r = bbResult(o); const mm = crossMatchMismatch(db, o); const conflict = o.testName === 'Blood group and Rh' && conflictPatients.includes(String(o.patientId));
          return (<tr key={o.id} data-bb={o.id} style={issue(o) ? { background: '#fff5f5' } : undefined}>
            <td>{dateTimeOf(dateOf(o))}</td><td><b>{o.requestNo}</b><div className="evs-sub">{o.sampleId || ''}</div></td><PatientCell db={db} o={o} /><td>{o.testName}<div className="evs-sub">ref. {staffName(db, o.doctorId)}</div></td>
            <td data-testid={`bb-res-${o.id}`} style={{ fontWeight: 600, color: r.alert ? '#c62828' : undefined }}>{r.text || <span className="evs-sub" style={{ fontWeight: 400 }}>not entered</span>}</td>
            <td data-testid={`bb-chk-${o.id}`}>{r.alert && <Warn t={String(o.testName).startsWith('Cross') ? 'INCOMPATIBLE' : 'POSITIVE'} />}{mm && <Warn t="GROUP MISMATCH" />}{conflict && <Warn t="GROUP CONFLICT" />}{mm ? <div className="evs-sub" style={{ color: '#c62828' }}>{mm}</div> : null}</td>
            <td><Badge s={reportState(o)} /></td>
            <td className="whitespace-nowrap"><ReportActions o={o} by={name} onView={setViewing} prefix="bb" />
              {o.testName === 'Blood group and Rh' && reportState(o) === 'Released' && groupOf(o) && <> <button type="button" className="inv-act" style={{ color: '#c62828' }} onClick={() => makeCard(o)} data-testid={`bb-card-${o.id}`}>Group Card</button></>}
              {' '}<button type="button" className="inv-act" onClick={() => setRec(String(o.patientId))} data-testid={`bb-rec-${o.id}`}>Blood Record</button></td></tr>); })}
          {!rows.length && <tr><td colSpan={8} className="evs-none">{all.length ? 'Nothing matches.' : 'No blood bank test yet. Order "Blood group and Rh", "Cross-match", Coombs or antibody screening as a lab test.'}</td></tr>}</tbody></table>
    </div>
    <Toast t={flash} onClose={() => setFlash(null)} />
    {viewing && <ReportViewer dataUrl={pdfOf(viewing)} fileName={pdfNameOf(viewing)} title={`${viewing.requestNo} · ${viewing.testName}`} onClose={() => setViewing(null)} />}
    {card && <ReportViewer dataUrl={card.dataUrl} fileName={card.fileName} title={`Blood group card · ${fullName(patientOf(db, card.o.patientId))}`} onClose={() => setCard(null)}
      onPrinted={() => { try { logDownload({ orderIds: [card.o.id], purpose: 'Patient copy', note: 'Blood group card', fileName: card.fileName, kind: 'Blood group card', by: name }); } catch { /* printing still works */ } }} />}
    {rec && <BloodRecord db={db} patientId={rec} onClose={() => setRec('')} />}
  </Shell>);
}

// ================================================================== Download Reports
export function DownloadReportsPage() {
  const db = useDb(); const mounted = useMounted(); const { name, allowed } = useStaff();
  const [tab, setTab] = useState<'pick' | 'log'>('pick'); const [q, setQ] = useState(''); const [dept, setDept] = useState(''); const [doc, setDoc] = useState(''); const [from, setFrom] = useState(''); const [to, setTo] = useState('');
  const [sel, setSel] = useState<string[]>([]); const [purpose, setPurpose] = useState(''); const [note, setNote] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const [viewing, setViewing] = useState<Row | null>(null); const [flash, setFlash] = useState<Flash>(null);
  const logs = useMemo(() => [...db.reportDownloads].sort((a, b) => String(b.at).localeCompare(String(a.at))), [db.reportDownloads]);
  if (!mounted) return <div className="py-16 text-center text-sm text-gray-400">Loading...</div>;
  const released = db.diagnosticOrders.filter((o) => reportState(o) === 'Released' && pdfOf(o));
  const doctors = [...new Set(released.map((o) => String(o.doctorId)))];
  const rows = released.filter((o) => (!dept || deptOf(o) === dept) && (!doc || o.doctorId === doc) && matchQ(db, o, q) && (!from || localDay(dateOf(o)) >= from) && (!to || localDay(dateOf(o)) <= to))
    .sort((a, b) => String(a.patientId).localeCompare(String(b.patientId)) || dateOf(b).localeCompare(dateOf(a)));
  const picked = released.filter((o) => sel.includes(o.id)); const size = picked.reduce((s, o) => s + fileSize(pdfOf(o)), 0);
  const patients = [...new Set(picked.map((o) => String(o.patientId)))];
  const zip = async () => {
    setErr(''); setBusy(true);
    try {
      if (!allowed) throw new DbError('Only diagnostic or records staff can download reports.');
      if (!picked.length) throw new DbError('Select reports first');
      if (!purpose) throw new DbError('Choose the purpose of the download');
      if (purpose === 'Other' && note.trim().length < 4) throw new DbError('Describe the purpose');
      const p0 = patientOf(db, patients[0]);
      const fileName = `${patients.length === 1 ? String(p0?.uhid || 'patient') : `${patients.length}-patients`}_reports_${today()}.zip`.replace(/[^A-Za-z0-9._-]+/g, '-');
      const files = [{ name: '00_INDEX.pdf', data: await buildIndexPdf(getDb(), picked, purpose, note.trim(), name) }, ...await Promise.all(picked.map(async (o) => ({ name: bundleFileName(db, o), data: dataUrlBytes(await fileOf(pdfOf(o))) })))];
      const used = new Map<string, number>(); for (const f of files) { const n = used.get(f.name) || 0; used.set(f.name, n + 1); if (n) f.name = f.name.replace(/\.pdf$/, `_${n + 1}.pdf`); }
      logDownload({ orderIds: picked.map((o) => o.id), purpose, note: note.trim(), fileName, kind: 'ZIP bundle', by: name });
      download(makeZip(files), fileName);
      setFlash({ k: 'ok', t: `${fileName}: ${picked.length} report${picked.length === 1 ? '' : 's'} + index downloaded. Recorded in the Download Log.` }); setSel([]); setNote('');
    } catch (e) { setErr(msg(e)); } finally { setBusy(false); }
  };
  return (<Shell title="Download Reports" testid="download-reports" help="Released laboratory, radiology, cardiology and blood bank reports for download in one bundle: a ZIP with an index page and every report PDF, named by UHID, request and test. Choose the reports by patient, department, doctor or date. Each download is recorded with its purpose (patient copy, discharge file, insurance, referral, medico-legal).">
    <div className="flex gap-1" style={{ margin: '4px 0 10px', borderBottom: '1px solid #c9d3de' }}>
      {([['pick', 'Select & Download'], ['log', `Download Log (${logs.length})`]] as const).map(([k, l]) => <button key={k} type="button" onClick={() => setTab(k)} data-testid={`dl-tab-${k}`} style={{ padding: '5px 14px', fontSize: 12.5, fontWeight: 600, background: tab === k ? '#1f6fb5' : '#eef2f6', color: tab === k ? '#fff' : '#334', border: '1px solid #c9d3de', borderBottom: 'none' }}>{l}</button>)}</div>
    {tab === 'pick' && <>
      <div className="evd-tiles">{(['Laboratory', 'Radiology', 'Cardiology', 'Blood Bank'] as ReportDept[]).map((d, i) => <Tile key={d} id={`dl-${d.replace(' ', '-').toLowerCase()}`} label={d} n={released.filter((o) => deptOf(o) === d).length} bg={['#1565c0', '#6a1b9a', '#c62828', '#ad1457'][i]} on={dept === d} onClick={() => setDept(dept === d ? '' : d)} />)}
        <Tile id="dl-today" label="Downloads Today" n={logs.filter((l) => localDay(l.at) === today()).length} bg="#455a64" /></div>
      <div className="evd-row flex flex-wrap gap-2 items-center" style={{ marginTop: 10 }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Patient, UHID, request, test" style={{ width: 230 }} data-testid="dl-q" />
        <select value={doc} onChange={(e) => setDoc(e.target.value)} data-testid="dl-doc"><option value="">All doctors</option>{doctors.map((d) => <option key={d} value={d}>{staffName(db, d)}</option>)}</select>
        <span>From</span><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} data-testid="dl-from" /><span>To</span><input type="date" value={to} onChange={(e) => setTo(e.target.value)} data-testid="dl-to" />
        <button type="button" className="inv-act" onClick={() => setSel([...new Set([...sel, ...rows.map((o) => o.id)])])} data-testid="dl-select-shown">Select shown ({rows.length})</button>
        {sel.length > 0 && <button type="button" className="inv-act" onClick={() => setSel([])} data-testid="dl-select-none">Clear selection</button>}
      </div>
      <div style={{ overflowX: 'auto', marginTop: 10, background: '#fff' }}>
        <table className="evs-table evd-table" data-testid="dl-table"><thead><tr>{['', 'Released', 'Patient', 'Department', 'Report', 'Request', 'Referred by', 'Version', 'Size', ''].map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
          <tbody>{rows.map((o) => <tr key={o.id} data-dl={o.id}><td><input type="checkbox" checked={sel.includes(o.id)} onChange={() => setSel(sel.includes(o.id) ? sel.filter((x) => x !== o.id) : [...sel, o.id])} data-testid={`dl-pick-${o.id}`} /></td>
            <td>{dateTimeOf(dateOf(o))}</td><PatientCell db={db} o={o} /><td>{deptOf(o)}</td><td>{o.testName}{o.abnormal ? <span style={{ color: '#c62828' }}> · abnormal</span> : null}</td><td>{o.requestNo}</td><td>{staffName(db, o.doctorId)}</td>
            <td>{Number(o.amendVersion || 1) > 1 ? <b style={{ color: '#ad1457' }}>v{o.amendVersion}</b> : 'v1'}</td><td>{Math.round(fileSize(pdfOf(o)) / 1024)} KB</td>
            <td><button type="button" className="inv-act" onClick={() => setViewing(o)} data-testid={`dl-view-${o.id}`}>View</button></td></tr>)}
            {!rows.length && <tr><td colSpan={10} className="evs-none">{released.length ? 'Nothing matches.' : 'No released report yet.'}</td></tr>}</tbody></table>
      </div>
      <div style={{ position: 'sticky', bottom: 0, marginTop: 10, background: '#eef6fd', border: '1px solid #c9ddf1', padding: '8px 12px' }} data-testid="dl-bar">
        <ErrorLine err={err} id="dl-error" />
        <div className="flex flex-wrap gap-3 items-center"><b data-testid="dl-count">{picked.length} report{picked.length === 1 ? '' : 's'} · {patients.length} patient{patients.length === 1 ? '' : 's'} · {Math.round(size / 1024)} KB</b>
          <select className={cls} value={purpose} onChange={(e) => setPurpose(e.target.value)} data-testid="dl-purpose" style={{ width: 220 }}><option value="">Purpose of download</option>{DOWNLOAD_PURPOSES.map((p) => <option key={p}>{p}</option>)}</select>
          <input className={cls} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (e.g. claim no., receiving hospital)" style={{ width: 280 }} data-testid="dl-note" />
          <button type="button" className="inv-top ml-auto" disabled={busy} onClick={zip} data-testid="dl-zip"><Download size={13} style={{ display: 'inline', marginRight: 4 }} />{busy ? 'Preparing...' : 'Download ZIP'}</button></div>
      </div></>}
    {tab === 'log' && <table className="evs-table evd-table" style={{ background: '#fff' }} data-testid="dl-log"><thead><tr>{['When', 'By', 'Kind', 'Purpose', 'Reports', 'Patients', 'Requests', 'File'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{logs.map((l) => <tr key={l.id} data-log={l.id}><td>{dateTimeOf(l.at)}</td><td>{l.by}</td><td>{l.kind}</td><td><b>{l.purpose}</b>{l.note ? <div className="evs-sub">{l.note}</div> : null}</td><td>{l.count}</td>
        <td>{((l.patientIds as string[]) || []).map((pid) => fullName(patientOf(db, pid))).join(', ')}</td><td style={{ maxWidth: 220 }}>{l.requestNos}</td><td>{l.fileName}</td></tr>)}
        {!logs.length && <tr><td colSpan={8} className="evs-none">No download yet.</td></tr>}</tbody></table>}
    <Toast t={flash} onClose={() => setFlash(null)} />
    {viewing && <ReportViewer dataUrl={pdfOf(viewing)} fileName={pdfNameOf(viewing)} title={`${viewing.requestNo} · ${viewing.testName}`} onClose={() => setViewing(null)} />}
  </Shell>);
}
