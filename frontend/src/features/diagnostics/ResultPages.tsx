"use client";

// Result Management pages for laboratory and radiology together:
// Pending Results -> Verified Results (sign & finalize, release) -> Released Reports -> Amended Reports, and the Digital Signature register.
// Result entry and manual verification stay in the Investigation / Radiology Workflow desks; the buttons here open the desk at that step.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Plus, Save, ShieldCheck } from 'lucide-react';
import { useAuthStore } from '@/lib/store';
import { useDb, getDb, remove, DbError, type Db, type Row } from '@/data/db';
import { ageOf, dateTimeOf, fullName, patientOf, staffName } from '@/data/receptionActions';
import { RAD_SECTIONS, rowsFor, sourceOf, type ResultRow } from '@/data/labFlow';
import {
  AMEND_REASONS, CALL_MODES, DESIGNATIONS, SIGN_DEPTS, amendReport, autoVerify, addSignerStaff, autoVerifyEligible, criticalCallDue, criticalRows, deleteSignature, deltaFor, integrityOf,
  isCritical, isOverdue, logCriticalCall, releaseReports, resultStage, saveSignature, signAndFinalize, signatureUses, signaturesFor, smartScore, type SignatureInput,
} from '@/data/resultMgmt';
import { useMounted } from '@/features/admin/ui';
import { ErrorLine, Field, Modal, Shell, Tile, Toast } from './SamplePages';
import ReportViewer from './ReportViewer';

const msg = (e: unknown) => (e instanceof DbError ? e.message : e instanceof Error ? e.message : 'Something went wrong. Please try again.');
const cls = 'inv-in';
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const localDay = (iso: unknown) => { if (!iso) return ''; const d = new Date(String(iso)); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const mins = (a: unknown, b?: unknown) => Math.max(0, Math.round(((b ? Date.parse(String(b)) : Date.now()) - Date.parse(String(a))) / 60000));
const dur = (m: number) => (m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)} h ${m % 60} m` : `${Math.floor(m / 1440)} d ${Math.floor((m % 1440) / 60)} h`);
const deskOf = (o: Row, stage: string) => `/diagnostics/investigation/${o.category === 'Radiology' ? 'radiology' : 'laboratory'}?stage=${stage}&q=${encodeURIComponent(String(o.requestNo))}`;
const pdfOf = (o: Row) => String(o.finalFileData || o.fileData || '');
type Flash = { k: 'ok' | 'bad'; t: string } | null;

/** Lab and radiology doctors and staff (and admins) can act on results; others can only look. */
function useResultUser() {
  const user = useAuthStore((s) => s.user);
  return { name: user?.name || 'Staff', allowed: /admin|super|lab|radiol|patholog|diagnos|doctor|technician|imaging/i.test(`${user?.role || ''} ${user?.department || ''}`) };
}
const STAGE_COLOR: Record<string, string> = { 'Awaiting Entry': '#e68a00', 'Awaiting Verification': '#8e24aa', 'Awaiting Signature': '#1565c0', 'Awaiting Release': '#119c9c', Released: '#2e7d32' };
const Badge = ({ s, c }: { s: string; c?: string }) => <span style={{ background: c || STAGE_COLOR[s] || '#5c6b7a', color: '#fff', padding: '1px 7px', borderRadius: 3, fontWeight: 600, whiteSpace: 'nowrap', fontSize: 11.5 }}>{s}</span>;
const Chip = ({ t, c }: { t: string; c: string }) => <span style={{ border: `1px solid ${c}`, color: c, padding: '0 5px', borderRadius: 3, fontWeight: 700, fontSize: 11, marginRight: 3, whiteSpace: 'nowrap' }}>{t}</span>;

/** Flags of one result: critical, high/low, delta, auto-verify, critical call. */
function Flags({ db, o }: { db: Db; o: Row }) {
  const rows = (Array.isArray(o.resultRows) ? o.resultRows : []) as ResultRow[]; const ab = rows.filter((r) => r.abnormal).length; const crit = criticalRows(o); const delta = deltaFor(db, o).filter((d) => d.flag);
  return <span data-testid={`flags-${o.id}`}>
    {crit.length > 0 && <Chip t="CRITICAL" c="#c62828" />}
    {criticalCallDue(o) && <Chip t="CALL DUE" c="#c62828" />}
    {crit.length > 0 && !criticalCallDue(o) && <Chip t="Called" c="#2e7d32" />}
    {ab > 0 && <Chip t={o.category === 'Radiology' ? 'Abnormal' : `${ab} abnormal`} c="#e65100" />}
    {delta.length > 0 && <Chip t={`Δ ${delta.length}`} c="#6a1b9a" />}
    {autoVerifyEligible(db, o) && <Chip t="Auto-verify OK" c="#2e7d32" />}
    {o.autoVerified ? <Chip t="Auto-verified" c="#1565c0" /> : null}
    {Number(o.amendVersion || 1) > 1 && <Chip t={`Amended v${o.amendVersion}`} c="#ad1457" />}
  </span>;
}
/** The entered values with range, H/L, critical and the change from the last report. */
function Preview({ db, o }: { db: Db; o: Row }) {
  const rows = rowsFor(o); const crit = criticalRows(o); const delta = deltaFor(db, o);
  if (o.category === 'Radiology') return <div style={{ padding: '6px 10px', background: '#f7fafd' }} data-testid={`preview-${o.id}`}>{rows.filter((r) => r.result).map((r) => <p key={r.name}><b>{r.name}:</b> {r.result}</p>)}{!rows.some((r) => r.result) && <span className="evs-sub">No report text yet.</span>}</div>;
  return <table className="evs-table" style={{ margin: '4px 0', background: '#f7fafd' }} data-testid={`preview-${o.id}`}><thead><tr>{['Parameter', 'Result', 'Range', 'Unit', 'Flag', 'Previous', 'Change'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
    <tbody>{rows.map((r) => { const c = crit.find((x) => x.name === r.name); const d = delta.find((x) => x.name === r.name); const n = Number(r.result); const lo = Number(String(r.range).split('-')[0]);
      return <tr key={r.name} style={c ? { background: '#fdecea' } : undefined}><td>{r.name}</td><td style={{ fontWeight: r.abnormal || c ? 700 : 400 }}>{r.result || '-'}</td><td>{r.range}</td><td>{r.unit}</td>
        <td>{c ? <b style={{ color: '#c62828' }}>CRITICAL {c.limit}</b> : r.abnormal ? <b style={{ color: '#e65100' }}>{n < lo ? 'L' : 'H'}</b> : ''}</td>
        <td>{d ? `${d.prev} (${String(dateTimeOf(d.prevAt)).split(',')[0]})` : ''}</td><td style={{ color: d?.flag ? '#6a1b9a' : undefined, fontWeight: d?.flag ? 700 : 400 }}>{d ? `${d.pct > 0 ? '+' : ''}${Math.round(d.pct * 100)}%${d.flag ? ' Δ' : ''}` : ''}</td></tr>; })}</tbody></table>;
}

// ------------------------------------------------------------------ dialogs
function CallDialog({ o, by, onClose, onDone }: { o: Row; by: string; onClose: () => void; onDone: (t: string) => void }) {
  const db = useDb(); const [f, setF] = useState({ to: staffName(db, o.doctorId), mode: 'Phone', readBack: false, note: '' }); const [err, setErr] = useState('');
  const save = () => { setErr(''); try { logCriticalCall(o.id, { ...f, by }); onDone(`${o.requestNo}: critical value communicated to ${f.to}.`); } catch (e) { setErr(msg(e)); } };
  return (<Modal title={`Critical Value Call · ${o.requestNo}`} width={560} onClose={onClose} testid="call-form">
    <p style={{ background: '#fdecea', border: '1px solid #f5c2c0', padding: '5px 8px', marginBottom: 8 }}><b>{fullName(patientOf(db, o.patientId))}</b> · {o.testName}: {criticalRows(o).map((c) => `${c.name} ${c.value} (${c.limit})`).join('; ')}</p>
    <ErrorLine err={err} id="call-error" />
    <Field l="Communicated to"><input className={cls} value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} data-testid="call-to" /></Field>
    <Field l="How"><select className={cls} value={f.mode} onChange={(e) => setF({ ...f, mode: e.target.value })} data-testid="call-mode">{CALL_MODES.map((m) => <option key={m}>{m}</option>)}</select></Field>
    <Field l="Read-back"><label className="flex items-center gap-2"><input type="checkbox" checked={f.readBack} onChange={(e) => setF({ ...f, readBack: e.target.checked })} data-testid="call-readback" /> The receiver read the value back correctly</label></Field>
    <Field l="Notes"><input className={cls} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="e.g. Doctor will see the patient now" data-testid="call-note" /></Field>
    <div className="flex justify-end gap-2" style={{ marginTop: 10 }}><button type="button" className="inv-act" onClick={onClose}>Cancel</button><button type="button" className="inv-top" onClick={save} data-testid="call-save">Record Call</button></div>
  </Modal>);
}
/** Choose your signature and type your PIN. Used for auto-verify, sign & finalize, and amendments. */
function SignBox({ db, category, sigId, setSigId, pin, setPin }: { db: Db; category: string; sigId: string; setSigId: (v: string) => void; pin: string; setPin: (v: string) => void }) {
  const sigs = signaturesFor(db, category);
  return (<div style={{ border: '1px solid #c9ddf1', background: '#f5f9fd', padding: '6px 10px', margin: '8px 0' }}>
    <Field l="Signature"><select className={cls} value={sigId} onChange={(e) => setSigId(e.target.value)} data-testid="sign-sig"><option value="">Select</option>{sigs.map((s) => <option key={s.id} value={s.id}>{s.displayName} · {s.designation} · Reg {s.regNo}</option>)}</select></Field>
    <Field l="PIN"><input className={cls} type="password" inputMode="numeric" autoComplete="off" value={pin} onChange={(e) => setPin(e.target.value)} data-testid="sign-pin" /></Field>
    {!sigs.length && <p className="evs-sub" style={{ color: '#c62828' }}>No active {category.toLowerCase()} signature. Add one under <Link href="/diagnostics/results/signature" className="evs-link">Digital Signature</Link>.</p>}
  </div>);
}
function SignDialog({ mode, orders, by, onClose, onDone }: { mode: 'auto' | 'final'; orders: Row[]; by: string; onClose: () => void; onDone: (t: string) => void }) {
  const db = useDb(); const cat = String(orders[0]?.category || 'Laboratory');
  const pre = signaturesFor(db, cat).find((s) => orders.every((o) => o.verifiedBy === s.displayName)) || signaturesFor(db, cat)[0];
  const [sigId, setSigId] = useState(String(pre?.id || '')); const [pin, setPin] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const mixed = new Set(orders.map((o) => o.category)).size > 1;
  const go = async () => {
    setErr(''); setBusy(true);
    try {
      if (mixed) throw new DbError('Select laboratory and radiology reports separately; they are signed by different doctors.');
      const n = mode === 'auto' ? await autoVerify(orders.map((o) => o.id), sigId, pin) : await signAndFinalize(orders.map((o) => o.id), sigId, pin, by);
      onDone(mode === 'auto' ? `${n} normal result${n === 1 ? '' : 's'} verified. Next: Sign & Finalize in Verified Results.` : `${n} report${n === 1 ? '' : 's'} signed and finalized. Next: Release to the doctor.`);
    } catch (e) { setErr(msg(e)); } finally { setBusy(false); }
  };
  return (<Modal title={mode === 'auto' ? 'Auto-verify Normal Results' : 'Sign & Finalize'} width={620} onClose={onClose} testid="sign-form">
    <p className="evs-sub" style={{ marginBottom: 6 }}>{mode === 'auto' ? 'All values are inside the normal range, none critical, no large change from the last report. Your signature authorises the verification.' : 'The final PDF is made with your signature image and registration number, and sealed (SHA-256) so any later change can be detected.'}</p>
    <ul style={{ margin: '0 0 6px 16px', listStyle: 'disc' }} data-testid="sign-list">{orders.map((o) => <li key={o.id}>{o.requestNo} · {o.testName} · {fullName(patientOf(db, o.patientId))}{o.verifiedBy ? ` · verified by ${o.verifiedBy}` : ''}</li>)}</ul>
    <ErrorLine err={err} id="sign-error" />
    <SignBox db={db} category={cat} sigId={sigId} setSigId={setSigId} pin={pin} setPin={setPin} />
    <div className="flex justify-end gap-2" style={{ marginTop: 10 }}><button type="button" className="inv-act" onClick={onClose}>Cancel</button><button type="button" className="inv-top" disabled={busy} onClick={go} data-testid="sign-go"><ShieldCheck size={13} style={{ display: 'inline', marginRight: 4 }} />{busy ? 'Signing...' : mode === 'auto' ? 'Verify' : 'Sign & Finalize'}</button></div>
  </Modal>);
}
function AmendDialog({ o, by, onClose, onDone }: { o: Row; by: string; onClose: () => void; onDone: (t: string) => void }) {
  const db = useDb(); const rad = o.category === 'Radiology';
  const [rows, setRows] = useState<ResultRow[]>(() => rowsFor(o).map((r) => ({ ...r })));
  const [f, setF] = useState({ reasonType: '', reason: '', critical: !!o.criticalFinding, abnormal: !!o.radAbnormal });
  const [sigId, setSigId] = useState(String(signaturesFor(db, String(o.category))[0]?.id || '')); const [pin, setPin] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const setRow = (i: number, v: string) => setRows((x) => x.map((r, j) => (j === i ? { ...r, result: v } : r)));
  const go = async () => { setErr(''); setBusy(true); try { const r = await amendReport(o.id, { rows, ...f, sigId, pin, by }); onDone(`${o.requestNo}: amended to version ${r.amendVersion}. The doctor's copy is replaced and marked unread.`); } catch (e) { setErr(msg(e)); } finally { setBusy(false); } };
  return (<Modal title={`Amend Report · ${o.requestNo} · ${o.testName}`} width={820} onClose={onClose} testid="amend-form">
    <p className="evs-sub" style={{ marginBottom: 6 }}>The released version {o.amendVersion || 1} is kept in the history. The new version is signed, sealed and sent to the doctor in place of the old one.</p>
    <ErrorLine err={err} id="amend-error" />
    {rad ? RAD_SECTIONS.map((n) => { const i = rows.findIndex((r) => r.name === n); return i < 0 ? null : <Field key={n} l={n}><textarea className={cls} rows={n === 'Findings' ? 4 : 2} value={rows[i].result} onChange={(e) => setRow(i, e.target.value)} style={{ width: '100%', border: '1px solid #b9c4d1', padding: '4px 8px' }} data-testid={`amend-row-${n}`} /></Field>; })
      : <table className="evs-table" style={{ width: '100%' }}><thead><tr><th>Parameter</th><th>Released</th><th>Corrected</th><th>Range</th><th>Unit</th></tr></thead>
        <tbody>{rows.map((r, i) => <tr key={r.name}><td>{r.name}</td><td>{rowsFor(o)[i]?.result}</td><td><input className={cls} value={r.result} onChange={(e) => setRow(i, e.target.value)} data-testid={`amend-row-${r.name}`} /></td><td>{r.range}</td><td>{r.unit}</td></tr>)}</tbody></table>}
    {rad && <div className="flex gap-4" style={{ margin: '6px 0' }}><label className="flex items-center gap-1"><input type="checkbox" checked={f.abnormal} onChange={(e) => setF({ ...f, abnormal: e.target.checked })} data-testid="amend-abnormal" /> Abnormal study</label><label className="flex items-center gap-1"><input type="checkbox" checked={f.critical} onChange={(e) => setF({ ...f, critical: e.target.checked })} data-testid="amend-critical" /> Critical finding</label></div>}
    <div className="evs-grid3" style={{ gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: '4px 18px', marginTop: 6 }}>
      <Field l="Reason"><select className={cls} value={f.reasonType} onChange={(e) => setF({ ...f, reasonType: e.target.value })} data-testid="amend-type"><option value="">Select</option>{AMEND_REASONS.map((r) => <option key={r}>{r}</option>)}</select></Field>
      <Field l="Explanation"><input className={cls} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} placeholder="What was wrong and what is corrected" data-testid="amend-reason" /></Field>
    </div>
    <SignBox db={db} category={String(o.category)} sigId={sigId} setSigId={setSigId} pin={pin} setPin={setPin} />
    <div className="flex justify-end gap-2" style={{ marginTop: 10 }}><button type="button" className="inv-act" onClick={onClose}>Cancel</button><button type="button" className="inv-top" disabled={busy} onClick={go} data-testid="amend-save"><Save size={13} style={{ display: 'inline', marginRight: 4 }} />{busy ? 'Saving...' : 'Sign & Issue Amendment'}</button></div>
  </Modal>);
}

// ------------------------------------------------------------------ shared list pieces
function Filters({ dept, setDept, q, setQ, extra }: { dept: string; setDept: (v: string) => void; q: string; setQ: (v: string) => void; extra?: React.ReactNode }) {
  return (<div className="evd-row flex flex-wrap gap-2 items-center" style={{ marginTop: 10 }}>
    <select value={dept} onChange={(e) => setDept(e.target.value)} data-testid="rm-dept"><option value="">Lab + Radiology</option><option>Laboratory</option><option>Radiology</option></select>
    <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Patient, UHID, LAB/RAD No., test" style={{ width: 260 }} data-testid="rm-q" />{extra}
  </div>);
}
const matchQ = (db: Db, o: Row, q: string) => { const n = q.trim().toLowerCase(); if (!n) return true; const p = patientOf(db, o.patientId); return [fullName(p), p?.uhid, o.requestNo, o.testName].some((v) => String(v || '').toLowerCase().includes(n)); };
const PatientCell = ({ db, o }: { db: Db; o: Row }) => { const p = patientOf(db, o.patientId); return <td>{fullName(p)}<div className="evs-sub">{p?.uhid} · {ageOf(p?.dob)} / {String(p?.gender || '').slice(0, 1)}</div></td>; };
const TestCell = ({ o }: { o: Row }) => <td>{o.testName}<div className="evs-sub">{o.category === 'Radiology' ? 'Radiology' : 'Laboratory'} · {sourceOf(o)}</div></td>;
const PriCell = ({ o }: { o: Row }) => <td><span style={{ color: o.priority === 'STAT' ? '#c62828' : o.priority === 'Urgent' ? '#e65100' : undefined, fontWeight: o.priority === 'Routine' ? 400 : 700 }}>{o.priority}</span></td>;
function useList() { const [dept, setDept] = useState(''); const [q, setQ] = useState(''); const [tile, setTile] = useState(''); const [sel, setSel] = useState<string[]>([]); const [open, setOpen] = useState<Record<string, boolean>>({}); const [flash, setFlash] = useState<Flash>(null); return { dept, setDept, q, setQ, tile, setTile, sel, setSel, open, setOpen, flash, setFlash }; }
const tog = (sel: string[], id: string) => (sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]);

// ================================================================== 1. Pending Results
export function PendingResultsPage() {
  const db = useDb(); const mounted = useMounted(); const { name, allowed } = useResultUser(); const L = useList();
  const [call, setCall] = useState<Row | null>(null); const [sign, setSign] = useState<Row[] | null>(null);
  if (!mounted) return <div className="py-16 text-center text-sm text-gray-400">Loading...</div>;
  const all = db.diagnosticOrders.filter((o) => ['Awaiting Entry', 'Awaiting Verification'].includes(resultStage(o)) && (!L.dept || o.category === L.dept));
  const TILES: [string, string, (o: Row) => boolean, string][] = [
    ['all', 'All Pending', () => true, '#5c6b7a'], ['entry', 'Awaiting Entry', (o) => resultStage(o) === 'Awaiting Entry', STAGE_COLOR['Awaiting Entry']], ['verify', 'Awaiting Verification', (o) => resultStage(o) === 'Awaiting Verification', STAGE_COLOR['Awaiting Verification']],
    ['critical', 'Critical', isCritical, '#c62828'], ['calldue', 'Critical Call Due', criticalCallDue, '#b71c1c'], ['abnormal', 'Abnormal', (o) => ((o.resultRows as ResultRow[]) || []).some((r) => r.abnormal), '#e65100'],
    ['delta', 'Delta Check', (o) => deltaFor(db, o).some((d) => d.flag), '#6a1b9a'], ['auto', 'Auto-verify Eligible', (o) => autoVerifyEligible(db, o), '#2e7d32'], ['overdue', 'Overdue (TAT)', isOverdue, '#d84315'],
  ];
  const t = TILES.find((x) => x[0] === L.tile);
  const rows = all.filter((o) => (!t || t[2](o)) && matchQ(db, o, L.q)).sort((a, b) => smartScore(b) - smartScore(a));
  const eligible = rows.filter((o) => autoVerifyEligible(db, o)).map((o) => o.id);
  const picked = L.sel.filter((id) => eligible.includes(id));
  return (<Shell title="Pending Results" testid="pending-results" help="Laboratory and radiology results still to be entered or verified, most urgent first (critical → STAT → overdue → oldest). Values are checked against the critical limits and the patient's last report (delta check). All-normal lab results can be verified together with your e-signature; the rest are verified in the workflow desk.">
    <div className="evd-tiles">{TILES.map(([k, l, f, c]) => <Tile key={k} id={`pr-${k}`} label={l} n={all.filter(f).length} bg={c} on={L.tile === k} onClick={() => L.setTile(L.tile === k ? '' : k)} />)}</div>
    <Filters dept={L.dept} setDept={L.setDept} q={L.q} setQ={L.setQ} extra={allowed && <>
      <button type="button" className="inv-act" onClick={() => L.setSel(eligible)} data-testid="pr-select-eligible">Select all eligible ({eligible.length})</button>
      <button type="button" className="inv-top" disabled={!picked.length} onClick={() => setSign(rows.filter((o) => picked.includes(o.id)))} data-testid="pr-autoverify"><ShieldCheck size={13} style={{ display: 'inline', marginRight: 3 }} />Auto-verify selected ({picked.length})</button></>} />
    <div style={{ overflowX: 'auto', marginTop: 10, background: '#fff' }}>
      <table className="evs-table evd-table" data-testid="pr-table"><thead><tr>{['', 'Request', 'Patient', 'Test', 'Priority', 'Stage', 'Flags', 'Entered', 'Waiting', 'Action'].map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((o) => { const st = resultStage(o); const od = isOverdue(o); return (<React.Fragment key={o.id}>
          <tr data-pr={o.id} style={isCritical(o) ? { background: '#fff5f5' } : undefined}>
            <td>{autoVerifyEligible(db, o) && <input type="checkbox" checked={L.sel.includes(o.id)} onChange={() => L.setSel(tog(L.sel, o.id))} data-testid={`pr-pick-${o.id}`} />}</td>
            <td><b>{o.requestNo}</b><div className="evs-sub">{o.sampleId || ''}</div></td><PatientCell db={db} o={o} /><TestCell o={o} /><PriCell o={o} />
            <td><Badge s={st} /></td><td><Flags db={db} o={o} /></td>
            <td>{o.resultEnteredAt ? <>{o.resultEnteredBy}<div className="evs-sub">{dateTimeOf(o.resultEnteredAt)}</div></> : <span className="evs-sub">-</span>}</td>
            <td style={{ color: od ? '#c62828' : undefined, fontWeight: od ? 700 : 400 }}>{dur(mins(o.orderedAt))}{od ? <div style={{ fontSize: 11 }}>over TAT</div> : null}</td>
            <td className="whitespace-nowrap">
              {st === 'Awaiting Entry' && <Link href={deskOf(o, 'entry')} className="inv-top" style={{ display: 'inline-block' }} data-testid={`pr-entry-${o.id}`}>Enter Result</Link>}
              {st === 'Awaiting Verification' && <Link href={deskOf(o, 'verify')} className="inv-top" style={{ display: 'inline-block' }} data-testid={`pr-verify-${o.id}`}>Verify</Link>}
              {criticalCallDue(o) && allowed && <> <button type="button" className="inv-act" style={{ color: '#c62828' }} onClick={() => setCall(o)} data-testid={`pr-call-${o.id}`}>Record Call</button></>}
              {o.resultEnteredAt && <> <button type="button" className="inv-act" onClick={() => L.setOpen({ ...L.open, [o.id]: !L.open[o.id] })} data-testid={`pr-preview-${o.id}`}>{L.open[o.id] ? 'Hide' : 'Preview'}</button></>}</td></tr>
          {L.open[o.id] && <tr><td colSpan={10}><Preview db={db} o={o} /></td></tr>}</React.Fragment>); })}
          {!rows.length && <tr><td colSpan={10} className="evs-none">No pending result.</td></tr>}</tbody></table>
    </div>
    <Toast t={L.flash} onClose={() => L.setFlash(null)} />
    {call && <CallDialog o={call} by={name} onClose={() => setCall(null)} onDone={(m) => { setCall(null); L.setFlash({ k: 'ok', t: m }); }} />}
    {sign && <SignDialog mode="auto" orders={sign} by={name} onClose={() => setSign(null)} onDone={(m) => { setSign(null); L.setSel([]); L.setFlash({ k: 'ok', t: m }); }} />}
  </Shell>);
}

// ================================================================== 2. Verified Results
export function VerifiedResultsPage() {
  const db = useDb(); const mounted = useMounted(); const { name, allowed } = useResultUser(); const L = useList();
  const [call, setCall] = useState<Row | null>(null); const [sign, setSign] = useState<Row[] | null>(null); const [viewing, setViewing] = useState<Row | null>(null);
  if (!mounted) return <div className="py-16 text-center text-sm text-gray-400">Loading...</div>;
  const all = db.diagnosticOrders.filter((o) => ['Awaiting Signature', 'Awaiting Release'].includes(resultStage(o)) && (!L.dept || o.category === L.dept));
  const TILES: [string, string, (o: Row) => boolean, string][] = [
    ['sign', 'Awaiting Signature', (o) => resultStage(o) === 'Awaiting Signature', STAGE_COLOR['Awaiting Signature']], ['release', 'Awaiting Release', (o) => resultStage(o) === 'Awaiting Release', STAGE_COLOR['Awaiting Release']],
    ['calldue', 'Critical Call Due', criticalCallDue, '#b71c1c'], ['auto', 'Auto-verified', (o) => !!o.autoVerified, '#1565c0'], ['unsigned', 'Finalized without e-signature', (o) => resultStage(o) === 'Awaiting Release' && !o.signHash, '#8d6e63'],
  ];
  const t = TILES.find((x) => x[0] === L.tile);
  const rows = all.filter((o) => (!t || t[2](o)) && matchQ(db, o, L.q)).sort((a, b) => smartScore(b) - smartScore(a));
  const picked = rows.filter((o) => L.sel.includes(o.id));
  const toSign = picked.filter((o) => resultStage(o) === 'Awaiting Signature'); const toRelease = picked.filter((o) => resultStage(o) === 'Awaiting Release');
  const released = db.diagnosticOrders.filter((o) => localDay(o.reportDispatchedAt) === today()).length;
  const release = (list: Row[]) => { try { if (!allowed) throw new DbError('Only laboratory or radiology staff can release reports.'); const n = releaseReports(list.map((o) => o.id), name); L.setSel([]); L.setFlash({ k: 'ok', t: `${n} report${n === 1 ? '' : 's'} released. ${n === 1 ? 'It is' : 'They are'} now in the doctor's Test Results.` }); } catch (e) { L.setFlash({ k: 'bad', t: msg(e) }); } };
  return (<Shell title="Verified Results" testid="verified-results" help="Results verified by the doctor. Sign & Finalize makes the final PDF with your e-signature and seals it; Release sends it to the ordering doctor's Test Results (the workflow's Dispatch Report). A critical result must have its call recorded before release.">
    <div className="evd-tiles">{TILES.map(([k, l, f, c]) => <Tile key={k} id={`vr-${k}`} label={l} n={all.filter(f).length} bg={c} on={L.tile === k} onClick={() => L.setTile(L.tile === k ? '' : k)} />)}
      <Link href="/diagnostics/results/released" className="evd-tile" style={{ background: '#2e7d32', color: '#fff', width: 150 }} data-testid="vr-released-today">Released Today<br /><b style={{ fontSize: 15 }}>{released}</b></Link></div>
    <Filters dept={L.dept} setDept={L.setDept} q={L.q} setQ={L.setQ} extra={allowed && <>
      <button type="button" className="inv-act" onClick={() => L.setSel(rows.map((o) => o.id))} data-testid="vr-select-all">Select all ({rows.length})</button>
      <button type="button" className="inv-top" disabled={!toSign.length} onClick={() => setSign(toSign)} data-testid="vr-sign-selected"><ShieldCheck size={13} style={{ display: 'inline', marginRight: 3 }} />Sign & Finalize ({toSign.length})</button>
      <button type="button" className="inv-top" disabled={!toRelease.length} onClick={() => release(toRelease)} data-testid="vr-release-selected">Release ({toRelease.length})</button></>} />
    <div style={{ overflowX: 'auto', marginTop: 10, background: '#fff' }}>
      <table className="evs-table evd-table" data-testid="vr-table"><thead><tr>{['', 'Request', 'Patient', 'Test', 'Priority', 'Stage', 'Flags', 'Verified', 'Signed', 'Action'].map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((o) => { const st = resultStage(o); return (<React.Fragment key={o.id}>
          <tr data-vr={o.id}><td><input type="checkbox" checked={L.sel.includes(o.id)} onChange={() => L.setSel(tog(L.sel, o.id))} data-testid={`vr-pick-${o.id}`} /></td>
            <td><b>{o.requestNo}</b></td><PatientCell db={db} o={o} /><TestCell o={o} /><PriCell o={o} /><td><Badge s={st} /></td><td><Flags db={db} o={o} /></td>
            <td>{o.verifiedBy}<div className="evs-sub">{dateTimeOf(o.verifiedAt)}</div></td>
            <td data-testid={`vr-signed-${o.id}`}>{o.signHash ? <>{o.signedBy}<div className="evs-sub">sealed {dateTimeOf(o.signedAt)}</div></> : st === 'Awaiting Release' ? <span className="evs-sub">finalized in desk (no e-signature)</span> : <span className="evs-sub">-</span>}</td>
            <td className="whitespace-nowrap">{allowed && st === 'Awaiting Signature' && <button type="button" className="inv-top" onClick={() => setSign([o])} data-testid={`vr-sign-${o.id}`}>Sign & Finalize</button>}
              {allowed && st === 'Awaiting Release' && <button type="button" className="inv-top" onClick={() => release([o])} data-testid={`vr-release-${o.id}`}>Release</button>}
              {criticalCallDue(o) && allowed && <> <button type="button" className="inv-act" style={{ color: '#c62828' }} onClick={() => setCall(o)} data-testid={`vr-call-${o.id}`}>Record Call</button></>}
              {pdfOf(o) && <> <button type="button" className="inv-act" onClick={() => setViewing(o)} data-testid={`vr-view-${o.id}`}>View PDF</button></>}
              {' '}<button type="button" className="inv-act" onClick={() => L.setOpen({ ...L.open, [o.id]: !L.open[o.id] })} data-testid={`vr-preview-${o.id}`}>{L.open[o.id] ? 'Hide' : 'Preview'}</button></td></tr>
          {L.open[o.id] && <tr><td colSpan={10}><Preview db={db} o={o} /></td></tr>}</React.Fragment>); })}
          {!rows.length && <tr><td colSpan={10} className="evs-none">No verified result waiting.</td></tr>}</tbody></table>
    </div>
    <Toast t={L.flash} onClose={() => L.setFlash(null)} />
    {call && <CallDialog o={call} by={name} onClose={() => setCall(null)} onDone={(m) => { setCall(null); L.setFlash({ k: 'ok', t: m }); }} />}
    {sign && <SignDialog mode="final" orders={sign} by={name} onClose={() => setSign(null)} onDone={(m) => { setSign(null); L.setSel([]); L.setFlash({ k: 'ok', t: m }); }} />}
    {viewing && <ReportViewer dataUrl={pdfOf(viewing)} fileName={String(viewing.finalFileName || `${viewing.requestNo}.pdf`)} title={`${viewing.requestNo} · ${viewing.testName}`} onClose={() => setViewing(null)} />}
  </Shell>);
}

// ================================================================== 3. Released Reports
function IntegrityCell({ o }: { o: Row }) {
  const [r, setR] = useState(''); useEffect(() => { setR(''); }, [o.signHash, o.finalFileData]);
  const c = r === 'Intact' ? '#2e7d32' : r === 'Modified' ? '#c62828' : '#8d6e63';
  return r ? <b style={{ color: c }} data-testid={`int-${o.id}`}>{r}</b> : <button type="button" className="inv-act" onClick={async () => setR(await integrityOf(o))} data-testid={`int-check-${o.id}`}>Check</button>;
}
export function ReleasedReportsPage() {
  const db = useDb(); const mounted = useMounted(); const { name, allowed } = useResultUser(); const L = useList();
  const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [seen, setSeen] = useState(''); const [viewing, setViewing] = useState<Row | null>(null); const [amend, setAmend] = useState<Row | null>(null);
  if (!mounted) return <div className="py-16 text-center text-sm text-gray-400">Loading...</div>;
  const all = db.diagnosticOrders.filter((o) => resultStage(o) === 'Released' && (!L.dept || o.category === L.dept));
  const TILES: [string, string, (o: Row) => boolean, string][] = [
    ['all', 'Released', () => true, '#2e7d32'], ['today', 'Released Today', (o) => localDay(o.reportDispatchedAt) === today(), '#388e3c'], ['unseen', 'Not Seen by Doctor', (o) => !o.reviewedAt, '#e68a00'],
    ['amended', 'Amended', (o) => Number(o.amendVersion || 1) > 1, '#ad1457'], ['critical', 'Critical', isCritical, '#c62828'], ['unsealed', 'Without e-signature', (o) => !o.signHash, '#8d6e63'],
  ];
  const t = TILES.find((x) => x[0] === L.tile);
  const rows = all.filter((o) => (!t || t[2](o)) && matchQ(db, o, L.q) && (!from || localDay(o.reportDispatchedAt) >= from) && (!to || localDay(o.reportDispatchedAt) <= to) && (!seen || (seen === 'Seen' ? !!o.reviewedAt : !o.reviewedAt)))
    .sort((a, b) => String(b.amendedAt || b.reportDispatchedAt).localeCompare(String(a.amendedAt || a.reportDispatchedAt)));
  const tat = all.length ? Math.round(all.reduce((s, o) => s + mins(o.orderedAt, o.reportDispatchedAt), 0) / all.length) : 0;
  return (<Shell title="Released Reports" testid="released-reports" help="Reports released to the ordering doctor (they show in the doctor's Test Results). See whether the doctor has opened them, check that a signed PDF is unchanged since signing, print or download, and issue an amendment if a released report needs a correction.">
    <div className="evd-tiles">{TILES.map(([k, l, f, c]) => <Tile key={k} id={`rr-${k}`} label={l} n={all.filter(f).length} bg={c} on={L.tile === k} onClick={() => L.setTile(L.tile === k ? '' : k)} />)}
      <div className="evd-tile" style={{ background: '#455a64', color: '#fff', width: 150 }} data-testid="rr-avg-tat">Average TAT<br /><b style={{ fontSize: 15 }}>{all.length ? dur(tat) : '-'}</b></div></div>
    <Filters dept={L.dept} setDept={L.setDept} q={L.q} setQ={L.setQ} extra={<>
      <span>From</span><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} data-testid="rr-from" /><span>To</span><input type="date" value={to} onChange={(e) => setTo(e.target.value)} data-testid="rr-to" />
      <select value={seen} onChange={(e) => setSeen(e.target.value)} data-testid="rr-seen"><option value="">Seen + not seen</option><option>Seen</option><option>Not seen</option></select></>} />
    <div style={{ overflowX: 'auto', marginTop: 10, background: '#fff' }}>
      <table className="evs-table evd-table" data-testid="rr-table"><thead><tr>{['Request', 'Patient', 'Test', 'Result', 'Released', 'Signed by', 'Version', 'Doctor', 'TAT', 'Integrity', 'Action'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((o) => <tr key={o.id} data-rr={o.id}><td><b>{o.requestNo}</b></td><PatientCell db={db} o={o} /><TestCell o={o} />
          <td style={{ maxWidth: 260 }}><span style={{ color: o.abnormal ? '#c62828' : undefined }}>{String(o.result || '').slice(0, 120)}</span><div><Flags db={db} o={o} /></div></td>
          <td>{o.reportDispatchedBy}<div className="evs-sub">{dateTimeOf(o.reportDispatchedAt)}</div></td><td>{o.signedBy || o.verifiedBy}{o.signHash ? <div className="evs-sub">e-signed</div> : null}</td>
          <td data-testid={`rr-ver-${o.id}`}>{Number(o.amendVersion || 1) > 1 ? <b style={{ color: '#ad1457' }}>v{o.amendVersion} amended</b> : 'v1'}</td>
          <td data-testid={`rr-seen-${o.id}`}>{o.reviewedAt ? <span style={{ color: '#2e7d32' }}>Seen {dateTimeOf(o.reviewedAt)}</span> : <span style={{ color: '#e65100' }}>Not seen</span>}<div className="evs-sub">{staffName(db, o.doctorId)}</div></td>
          <td>{dur(mins(o.orderedAt, o.reportDispatchedAt))}</td><td><IntegrityCell o={o} /></td>
          <td className="whitespace-nowrap">{pdfOf(o) && <button type="button" className="inv-top" onClick={() => setViewing(o)} data-testid={`rr-view-${o.id}`}>View / Print</button>}
            {allowed && <> <button type="button" className="inv-act" style={{ color: '#ad1457' }} onClick={() => setAmend(o)} data-testid={`rr-amend-${o.id}`}>Amend</button></>}</td></tr>)}
          {!rows.length && <tr><td colSpan={11} className="evs-none">No released report.</td></tr>}</tbody></table>
    </div>
    <Toast t={L.flash} onClose={() => L.setFlash(null)} />
    {viewing && <ReportViewer dataUrl={pdfOf(viewing)} fileName={String(viewing.finalFileName || viewing.fileName || `${viewing.requestNo}.pdf`)} title={`${viewing.requestNo} · ${viewing.testName}`} onClose={() => setViewing(null)} />}
    {amend && <AmendDialog o={amend} by={name} onClose={() => setAmend(null)} onDone={(m) => { setAmend(null); L.setFlash({ k: 'ok', t: m }); }} />}
  </Shell>);
}

// ================================================================== 4. Amended Reports
export function AmendedReportsPage() {
  const db = useDb(); const mounted = useMounted(); const { name, allowed } = useResultUser(); const L = useList();
  const [reason, setReason] = useState(''); const [find, setFind] = useState(''); const [amend, setAmend] = useState<Row | null>(null); const [viewing, setViewing] = useState<{ data: string; file: string; title: string } | null>(null); const [diff, setDiff] = useState<{ o: Row; a: Row } | null>(null);
  if (!mounted) return <div className="py-16 text-center text-sm text-gray-400">Loading...</div>;
  const entries = db.diagnosticOrders.filter((o) => (!L.dept || o.category === L.dept) && matchQ(db, o, L.q)).flatMap((o) => ((o.amendments as Row[]) || []).map((a) => ({ o, a })))
    .filter((x) => !reason || x.a.reasonType === reason).sort((x, y) => String(y.a.at).localeCompare(String(x.a.at)));
  const startAmend = () => { const n = find.trim().toLowerCase(); const list = db.diagnosticOrders.filter((o) => resultStage(o) === 'Released' && String(o.requestNo).toLowerCase() === n);
    if (!list.length) return L.setFlash({ k: 'bad', t: `No released report with number ${find.trim() || '(empty)'}.` });
    if (list.length > 1) return L.setFlash({ k: 'bad', t: `${find.trim()} has ${list.length} tests (${list.map((o) => o.testName).join(', ')}); use Amend on the test in Released Reports.` });
    setAmend(list[0]); };
  return (<Shell title="Amended Reports" testid="amended-reports" help="Every correction made after a report was released: version, reason, what changed, who signed it. The earlier versions are kept and can be opened; the doctor always gets the latest version, marked unread.">
    <div className="evd-tiles">
      <Tile id="am-all" label="Amendments" n={entries.length} bg="#ad1457" /><Tile id="am-reports" label="Reports Amended" n={new Set(entries.map((x) => x.o.id)).size} bg="#880e4f" />
      <Tile id="am-unseen" label="Amended, Not Seen" n={db.diagnosticOrders.filter((o) => Number(o.amendVersion || 1) > 1 && !o.reviewedAt).length} bg="#e68a00" /></div>
    <Filters dept={L.dept} setDept={L.setDept} q={L.q} setQ={L.setQ} extra={<>
      <select value={reason} onChange={(e) => setReason(e.target.value)} data-testid="am-reason"><option value="">All reasons</option>{AMEND_REASONS.map((r) => <option key={r}>{r}</option>)}</select>
      {allowed && <span className="ml-auto flex gap-1"><input value={find} onChange={(e) => setFind(e.target.value)} placeholder="LAB/RAD No. to amend" data-testid="am-find" /><button type="button" className="inv-top" onClick={startAmend} data-testid="am-start"><Plus size={13} style={{ display: 'inline', marginRight: 3 }} />Amend a Report</button></span>}</>} />
    <div style={{ overflowX: 'auto', marginTop: 10, background: '#fff' }}>
      <table className="evs-table evd-table" data-testid="am-table"><thead><tr>{['Request', 'Patient', 'Test', 'Version', 'Reason', 'Changes', 'Amended', 'Signed by', 'Doctor', 'Action'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{entries.map(({ o, a }) => { const latest = Number(a.version) === Number(o.amendVersion);
          return <tr key={`${o.id}-${a.version}`} data-am={`${o.requestNo}-v${a.version}`}><td><b>{o.requestNo}</b></td><PatientCell db={db} o={o} /><TestCell o={o} />
            <td><b>v{Number(a.version) - 1} → v{a.version}</b>{latest ? <div className="evs-sub">current</div> : null}</td><td><b>{a.reasonType}</b><div className="evs-sub">{a.reason}</div></td>
            <td style={{ maxWidth: 260 }}>{((a.changes as Row[]) || []).map((c) => <div key={String(c.name)}>{c.name}: <s style={{ color: '#9e9e9e' }}>{String(c.from).slice(0, 40)}</s> → <b>{String(c.to).slice(0, 40)}</b></div>)}{!((a.changes as Row[]) || []).length && <span className="evs-sub">flags only</span>}</td>
            <td>{a.by}<div className="evs-sub">{dateTimeOf(a.at)}</div></td><td>{a.signedBy}</td>
            <td>{latest ? (o.reviewedAt ? <span style={{ color: '#2e7d32' }}>Seen</span> : <span style={{ color: '#e65100' }}>Not seen</span>) : <span className="evs-sub">superseded</span>}</td>
            <td className="whitespace-nowrap"><button type="button" className="inv-act" onClick={() => setDiff({ o, a })} data-testid={`am-diff-${o.id}-${a.version}`}>Compare</button>{' '}
              {a.prevFileData && <button type="button" className="inv-act" onClick={() => setViewing({ data: String(a.prevFileData), file: String(a.prevFileName || 'previous.pdf'), title: `${o.requestNo} · version ${Number(a.version) - 1}` })} data-testid={`am-prev-${o.id}-${a.version}`}>Old v{Number(a.version) - 1}</button>}{' '}
              {latest && <button type="button" className="inv-top" onClick={() => setViewing({ data: pdfOf(o), file: String(o.finalFileName), title: `${o.requestNo} · version ${a.version}` })} data-testid={`am-cur-${o.id}`}>Current v{a.version}</button>}</td></tr>; })}
          {!entries.length && <tr><td colSpan={10} className="evs-none">No amended report.</td></tr>}</tbody></table>
    </div>
    <Toast t={L.flash} onClose={() => L.setFlash(null)} />
    {amend && <AmendDialog o={amend} by={name} onClose={() => setAmend(null)} onDone={(m) => { setAmend(null); setFind(''); L.setFlash({ k: 'ok', t: m }); }} />}
    {viewing && <ReportViewer dataUrl={viewing.data} fileName={viewing.file} title={viewing.title} onClose={() => setViewing(null)} />}
    {diff && <Modal title={`${diff.o.requestNo} · ${diff.o.testName} · version ${Number(diff.a.version) - 1} → ${diff.a.version}`} width={760} onClose={() => setDiff(null)} testid="am-compare">
      <p style={{ marginBottom: 6 }}><b>{diff.a.reasonType}</b>: {diff.a.reason} · by {diff.a.by}, signed {diff.a.signedBy}, {dateTimeOf(diff.a.at)}</p>
      <table className="evs-table" style={{ width: '100%' }}><thead><tr><th>Item</th><th>Before</th><th>After</th></tr></thead>
        <tbody>{((diff.a.prevRows as ResultRow[]) || []).map((r) => { const c = ((diff.a.changes as Row[]) || []).find((x) => x.name === r.name); return <tr key={r.name} style={c ? { background: '#fff8e1' } : undefined}><td>{r.name}</td><td>{r.result}</td><td style={{ fontWeight: c ? 700 : 400 }}>{c ? String(c.to) : r.result}</td></tr>; })}</tbody></table>
      <p className="evs-sub" style={{ marginTop: 6 }}>Before: {String(diff.a.prevResult || '')}</p>
    </Modal>}
  </Shell>);
}

// ================================================================== 5. Digital Signature
function SignaturePad({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const ref = useRef<HTMLCanvasElement>(null); const drawing = useRef(false);
  useEffect(() => { const c = ref.current; if (!c) return; const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    if (value) { const im = new Image(); im.onload = () => g.drawImage(im, 0, 0, c.width, c.height); im.src = value; } }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const pos = (e: React.PointerEvent) => { const r = ref.current!.getBoundingClientRect(); return [(e.clientX - r.left) * (ref.current!.width / r.width), (e.clientY - r.top) * (ref.current!.height / r.height)]; };
  const down = (e: React.PointerEvent) => { drawing.current = true; const g = ref.current!.getContext('2d')!; const [x, y] = pos(e); g.beginPath(); g.moveTo(x, y); };
  const move = (e: React.PointerEvent) => { if (!drawing.current) return; const g = ref.current!.getContext('2d')!; g.lineWidth = 2.4; g.lineCap = 'round'; g.strokeStyle = '#0d2b6b'; const [x, y] = pos(e); g.lineTo(x, y); g.stroke(); };
  const up = () => { if (!drawing.current) return; drawing.current = false; onChange(ref.current!.toDataURL('image/png')); };
  const clear = () => { const c = ref.current!; const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); onChange(''); };
  const upload = (e: React.ChangeEvent<HTMLInputElement>) => { const f = e.target.files?.[0]; if (!f) return; const r = new FileReader(); r.onload = () => { const v = String(r.result); onChange(v); const im = new Image(); im.onload = () => { const c = ref.current!; const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height); }; im.src = v; }; r.readAsDataURL(f); };
  return (<div><canvas ref={ref} width={360} height={120} style={{ border: '1px dashed #8aa4c0', background: '#fff', touchAction: 'none', cursor: 'crosshair', width: 360, height: 120 }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerLeave={up} data-testid="sig-pad" />
    <div className="flex gap-2 items-center" style={{ marginTop: 4 }}><button type="button" className="inv-act" onClick={clear} data-testid="sig-clear">Clear</button><span className="evs-sub">Draw with mouse / pen, or upload:</span><input type="file" accept="image/png,image/jpeg" onChange={upload} data-testid="sig-upload" /></div></div>);
}
const NEW_STAFF = '__new';
const EMPTY_SIG: SignatureInput = { staffId: '', displayName: '', designation: '', qualification: '', regNo: '', department: 'Laboratory', image: '', validUntil: '', status: 'Active' };
export function DigitalSignaturePage() {
  const db = useDb(); const mounted = useMounted(); const { name, allowed } = useResultUser();
  const [tab, setTab] = useState<'sigs' | 'log' | 'verify'>('sigs'); const [flash, setFlash] = useState<Flash>(null);
  const [edit, setEdit] = useState<{ id: string | null; f: SignatureInput } | null>(null); const [pin, setPin] = useState(''); const [pin2, setPin2] = useState(''); const [err, setErr] = useState(''); const [del, setDel] = useState<Row | null>(null);
  const [ns, setNs] = useState({ name: '', phone: '' }); const [vq, setVq] = useState(''); const [results, setResults] = useState<Record<string, string>>({}); const [viewing, setViewing] = useState<Row | null>(null);
  const sealed = useMemo(() => db.diagnosticOrders.filter((o) => o.signHash).sort((a, b) => String(b.signedAt).localeCompare(String(a.signedAt))), [db.diagnosticOrders]);
  if (!mounted) return <div className="py-16 text-center text-sm text-gray-400">Loading...</div>;
  const staff = db.staff.filter((s) => s.status !== 'Inactive');
  const save = async () => { setErr(''); try { if (!allowed) throw new DbError('Only laboratory or radiology staff can manage signatures.'); if (pin !== pin2) throw new DbError('The two PINs do not match'); const isNew = !edit!.id; let f = edit!.f; let made: Row | null = null; if (f.staffId === NEW_STAFF) { if (!DESIGNATIONS.includes(f.designation)) throw new DbError('Choose the designation first'); if (!f.displayName.trim()) f = { ...f, displayName: ns.name.trim() }; made = addSignerStaff({ name: ns.name, designation: f.designation, phone: ns.phone, department: f.department === 'Radiology' ? 'Radiology' : 'Laboratory' }, name); f = { ...f, staffId: made.id }; } let r: Row; try { r = await saveSignature(edit!.id, f, pin, name); } catch (e) { if (made) remove('staff', made.id); throw e; } setEdit(null); setNs({ name: '', phone: '' }); setFlash({ k: 'ok', t: `Signature of ${r.displayName} ${isNew ? 'added' : 'saved'}.` }); } catch (e) { setErr(msg(e)); } };
  const set = (k: keyof SignatureInput) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setEdit((x) => x && ({ ...x, f: { ...x.f, [k]: e.target.value, ...(k === 'staffId' && !x.f.displayName ? { displayName: String(staff.find((s) => s.id === e.target.value)?.name || '') } : {}) } }));
  const check = async (list: Row[]) => { const r: Record<string, string> = { ...results }; for (const o of list) r[o.id] = await integrityOf(o); setResults(r); };
  const vlist = vq.trim() ? db.diagnosticOrders.filter((o) => String(o.requestNo).toLowerCase() === vq.trim().toLowerCase() && o.finalizedAt) : [];
  const RC = (r?: string) => (r === 'Intact' ? '#2e7d32' : r === 'Modified' ? '#c62828' : '#8d6e63');
  return (<Shell title="Digital Signature" testid="digital-signature" help="E-signatures of the doctors who sign laboratory and radiology reports. Each has a registration number, a drawn or uploaded signature and a private PIN. A signed report carries the signature on the PDF and is sealed with a SHA-256 fingerprint: Check shows whether the PDF is still exactly as signed.">
    <div className="flex gap-1" style={{ margin: '4px 0 10px', borderBottom: '1px solid #c9d3de' }}>
      {([['sigs', 'Signatures'], ['log', 'Signing Log'], ['verify', 'Verify a Report']] as const).map(([k, l]) => <button key={k} type="button" onClick={() => setTab(k)} data-testid={`ds-tab-${k}`} style={{ padding: '5px 14px', fontSize: 12.5, fontWeight: 600, background: tab === k ? '#1f6fb5' : '#eef2f6', color: tab === k ? '#fff' : '#334', border: '1px solid #c9d3de', borderBottom: 'none' }}>{l}</button>)}</div>
    {tab === 'sigs' && <>
      <div className="evd-row flex">{allowed && <button type="button" className="inv-top ml-auto" onClick={() => { setErr(''); setPin(''); setPin2(''); setEdit({ id: null, f: EMPTY_SIG }); }} data-testid="sig-new"><Plus size={13} style={{ display: 'inline', marginRight: 3 }} />Add Signature</button>}</div>
      <table className="evs-table evd-table" style={{ marginTop: 8, background: '#fff' }} data-testid="sig-table"><thead><tr>{['Signature', 'Name', 'Designation', 'Reg. No.', 'Signs', 'Valid until', 'Status', 'Reports', 'Action'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{db.reportSignatures.map((s) => <tr key={s.id} data-sig={s.displayName}><td>{s.image ? <img src={String(s.image)} alt={`Signature of ${s.displayName}`} style={{ height: 34, background: '#fff' }} /> : null}</td>
          <td><b>{s.displayName}</b><div className="evs-sub">{staffName(db, s.staffId)}</div></td><td>{s.designation}{s.qualification ? <div className="evs-sub">{s.qualification}</div> : null}</td><td>{s.regNo}</td><td>{s.department}</td><td>{s.validUntil || '-'}</td>
          <td><span style={{ color: s.status === 'Active' ? '#2e7d32' : '#c62828', fontWeight: 600 }}>{s.status}</span></td><td>{signatureUses(db, s.id)}</td>
          <td>{allowed && <><button type="button" className="inv-act" onClick={() => { setErr(''); setPin(''); setPin2(''); setEdit({ id: s.id, f: { staffId: s.staffId, displayName: s.displayName, designation: s.designation, qualification: s.qualification || '', regNo: s.regNo, department: s.department, image: s.image, validUntil: s.validUntil || '', status: s.status } }); }} data-testid={`sig-edit-${s.displayName}`}>Edit</button>{' '}
            <button type="button" className="inv-act" style={{ color: '#c62828' }} onClick={() => setDel(s)} data-testid={`sig-del-${s.displayName}`}>Delete</button></>}</td></tr>)}
          {!db.reportSignatures.length && <tr><td colSpan={9} className="evs-none">No signature yet. Add the pathologist and radiologist signatures to sign reports.</td></tr>}</tbody></table></>}
    {tab === 'log' && <>
      <div className="evd-row flex items-center gap-2"><span className="evs-sub">{sealed.length} sealed report{sealed.length === 1 ? '' : 's'}</span><button type="button" className="inv-top ml-auto" onClick={() => check(sealed)} data-testid="log-check-all">Check all</button></div>
      <table className="evs-table evd-table" style={{ marginTop: 8, background: '#fff' }} data-testid="log-table"><thead><tr>{['Signed', 'Request', 'Patient', 'Test', 'Signed by', 'Version', 'Fingerprint (SHA-256)', 'Integrity'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{sealed.map((o) => <tr key={o.id} data-log={o.id}><td>{dateTimeOf(o.signedAt)}</td><td>{o.requestNo}</td><td>{fullName(patientOf(db, o.patientId))}</td><td>{o.testName}</td><td>{o.signedBy}</td><td>v{o.amendVersion || 1}</td>
          <td style={{ fontFamily: 'monospace', fontSize: 11 }}>{String(o.signHash).slice(0, 16)}…</td><td>{results[o.id] ? <b style={{ color: RC(results[o.id]) }} data-testid={`log-res-${o.id}`}>{results[o.id]}</b> : <button type="button" className="inv-act" onClick={() => check([o])} data-testid={`log-check-${o.id}`}>Check</button>}</td></tr>)}
          {!sealed.length && <tr><td colSpan={8} className="evs-none">No e-signed report yet.</td></tr>}</tbody></table></>}
    {tab === 'verify' && <>
      <div className="evd-row flex gap-2 items-center"><input value={vq} onChange={(e) => setVq(e.target.value)} placeholder="LAB/RAD No. printed on the report" style={{ width: 260 }} data-testid="ver-q" /><button type="button" className="inv-top" onClick={() => check(vlist)} data-testid="ver-go">Verify</button></div>
      <div style={{ marginTop: 10 }} data-testid="ver-result">{vq.trim() && !vlist.length && <p className="evs-none">No finalized report with this number.</p>}
        {vlist.map((o) => { const s = db.reportSignatures.find((x) => x.id === o.signatureId); return <div key={o.id} style={{ border: '1px solid #c9d3de', background: '#fff', padding: '8px 12px', marginBottom: 6 }}>
          <b>{o.requestNo} · {o.testName}</b> · {fullName(patientOf(db, o.patientId))} · version {o.amendVersion || 1}
          <div>{o.signHash ? <>Signed by <b>{o.signedBy}</b>{s ? ` (${s.designation}, Reg. ${s.regNo}${s.status !== 'Active' ? `, signature now ${s.status}` : ''})` : ''} on {dateTimeOf(o.signedAt)}</> : <>Finalized in the workflow desk by {o.finalizedBy}; verified by {o.verifiedBy}. No e-signature seal.</>}</div>
          <div>Result: {results[o.id] ? <b style={{ color: RC(results[o.id]) }} data-testid={`ver-res-${o.id}`}>{results[o.id] === 'Intact' ? 'Intact: the PDF is exactly as signed' : results[o.id] === 'Modified' ? 'MODIFIED after signing' : 'Not sealed'}</b> : <span className="evs-sub">press Verify</span>}
            {pdfOf(o) && <> <button type="button" className="inv-act" onClick={() => setViewing(o)}>View</button></>}</div></div>; })}</div></>}
    <Toast t={flash} onClose={() => setFlash(null)} />
    {edit && <Modal title={edit.id ? `Edit Signature · ${edit.f.displayName}` : 'Add Signature'} width={720} onClose={() => setEdit(null)} testid="sig-form">
      <ErrorLine err={err} id="sig-error" />
      <div className="evs-grid3" style={{ gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: '4px 18px' }}>
        <Field l="Staff member"><select className={cls} value={edit.f.staffId} onChange={set('staffId')} data-testid="sig-staff"><option value="">Select</option>{!edit.id && <option value="__new">+ Add new staff member (type name)</option>}{staff.map((s) => <option key={s.id} value={s.id}>{s.name} · {s.staffType || s.designation || ''}</option>)}</select></Field>
        <Field l="Name on report"><input className={cls} value={edit.f.displayName} onChange={set('displayName')} data-testid="sig-name" /></Field>
        <Field l="Designation"><select className={cls} value={edit.f.designation} onChange={set('designation')} data-testid="sig-desig"><option value="">Select</option>{DESIGNATIONS.map((d) => <option key={d}>{d}</option>)}</select></Field>
        <Field l="Qualification"><input className={cls} value={edit.f.qualification} onChange={set('qualification')} placeholder="e.g. MD Pathology" data-testid="sig-qual" /></Field>
        <Field l="Registration No."><input className={cls} value={edit.f.regNo} onChange={set('regNo')} placeholder="e.g. MMC-2011/04/1234" data-testid="sig-reg" /></Field>
        <Field l="Signs reports of"><select className={cls} value={edit.f.department} onChange={set('department')} data-testid="sig-dept">{SIGN_DEPTS.map((d) => <option key={d}>{d}</option>)}</select></Field>
        <Field l="Valid until"><input className={cls} type="date" value={edit.f.validUntil} onChange={set('validUntil')} data-testid="sig-valid" /></Field>
        <Field l="Status"><select className={cls} value={edit.f.status} onChange={set('status')} data-testid="sig-status"><option>Active</option><option>Revoked</option></select></Field>
        <Field l={edit.id ? 'New PIN (optional)' : 'PIN (4-6 digits)'}><input className={cls} type="password" inputMode="numeric" autoComplete="new-password" value={pin} onChange={(e) => setPin(e.target.value)} data-testid="sig-pin" /></Field>
        <Field l="Repeat PIN"><input className={cls} type="password" inputMode="numeric" autoComplete="new-password" value={pin2} onChange={(e) => setPin2(e.target.value)} data-testid="sig-pin2" /></Field>
      </div>
      {edit.f.staffId === NEW_STAFF && <div style={{ background: '#eef6ff', border: '1px solid #9cc3ea', padding: '6px 10px', margin: '6px 0' }} data-testid="sig-newstaff"><b>New staff member</b> (added to Hospital Admin → Staff with the designation chosen below)<div className="evs-grid3" style={{ gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: '4px 18px', marginTop: 4 }}><Field l="Full name"><input className={cls} value={ns.name} onChange={(e) => { const v = e.target.value; setNs({ ...ns, name: v }); setEdit((x) => x && ({ ...x, f: { ...x.f, displayName: v } })); }} placeholder="e.g. Dr. Meera Kulkarni" data-testid="sig-ns-name" /></Field><Field l="Mobile (optional)"><input className={cls} value={ns.phone} onChange={(e) => setNs({ ...ns, phone: e.target.value })} inputMode="numeric" maxLength={10} data-testid="sig-ns-phone" /></Field></div></div>}`n      {/* not a <label>: a click on the canvas would be forwarded to the Clear button inside it */}
      <div className="evs-f"><span>Signature</span><div><SignaturePad value={edit.f.image} onChange={(v) => setEdit((x) => x && ({ ...x, f: { ...x.f, image: v } }))} /></div></div>
      <div className="flex justify-end gap-2" style={{ marginTop: 10 }}><button type="button" className="inv-act" onClick={() => setEdit(null)}>Cancel</button><button type="button" className="inv-top" onClick={save} data-testid="sig-save"><Save size={13} style={{ display: 'inline', marginRight: 4 }} />Save</button></div>
    </Modal>}
    {del && <Modal title={`Delete the signature of ${del.displayName}?`} width={460} onClose={() => setDel(null)} testid="sig-del-confirm">
      <p style={{ marginBottom: 10 }}>A signature already used on reports cannot be deleted; revoke it instead (Edit → Status: Revoked).</p>
      <div className="flex justify-end gap-2"><button type="button" className="inv-act" onClick={() => setDel(null)}>Cancel</button><button type="button" className="inv-top" style={{ background: '#c62828' }} onClick={() => { try { deleteSignature(del.id); setFlash({ k: 'ok', t: `Signature of ${del.displayName} deleted.` }); } catch (e) { setFlash({ k: 'bad', t: msg(e) }); } setDel(null); }} data-testid="sig-del-yes">Delete</button></div>
    </Modal>}
    {viewing && <ReportViewer dataUrl={pdfOf(viewing)} fileName={String(viewing.finalFileName || `${viewing.requestNo}.pdf`)} title={`${viewing.requestNo} · ${viewing.testName}`} onClose={() => setViewing(null)} />}
  </Shell>);
}
