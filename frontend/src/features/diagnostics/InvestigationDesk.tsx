"use client";

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Eraser, Minus, Plus, Printer, Save, Search, X } from 'lucide-react';
import { useAuthStore } from '@/lib/store';
import { useDb, DbError, type Row } from '@/data/db';
import { ageOf, dateTimeOf, doctorsOf, fullName, patientOf, staffName } from '@/data/receptionActions';
import { SPECIMEN, groupRequests, type Category } from '@/data/diagnostics';
import { IONISING, METHODS, MODALITIES, applyStep, dispatchReport, finalizeReport, markPrinted, modalityOf, rowsFor, saveResultEntry, stageLabel, stageOf, verifyResult, type ResultRow, type Stage, type StepInfo, type StepKind } from '@/data/labFlow';
import { viewPdf } from '@/data/prescriptionPdf';
import { useMounted } from '@/features/admin/ui';

const dmy = (iso?: string) => (iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '');
const msg = (e: unknown) => (e instanceof DbError ? e.message : e instanceof Error ? e.message : 'Something went wrong. Please try again.');

/** The eClinic buckets shown as coloured tiles. A test is counted in the bucket of its stage. */
type Bucket = 'new' | 'stat' | 'ack' | 'sample' | 'atlab' | 'entry' | 'verify' | 'final' | 'done';
const BUCKET_OF: Record<Stage, Bucket | ''> = { 'New Order': 'new', Acknowledged: 'ack', 'Sample Collected': 'sample', 'At Lab': 'atlab', 'In Process': 'entry', 'Result Entered': 'verify', Verified: 'final', 'Final Report': 'done', Dispatched: 'done', Cancelled: '' };
const TILES: { k: Bucket | 'total'; label: (rad: boolean) => string; bg: string; fg?: string; lab?: boolean }[] = [
  { k: 'new', label: () => 'New Order', bg: '#fbe3cf', fg: '#3b2a1c' }, { k: 'stat', label: () => 'Stat Order', bg: '#ff6a1a', fg: '#fff' }, { k: 'ack', label: (r) => (r ? 'Awaiting Scan' : 'Acknowledged'), bg: '#fde9c7', fg: '#3b2a1c' },
  { k: 'sample', label: () => 'Sample Collected', bg: '#27d3f0', fg: '#fff', lab: true }, { k: 'atlab', label: () => 'Dispatch To Lab', bg: '#119c9c', fg: '#fff', lab: true },
  { k: 'entry', label: (r) => (r ? 'Report Entry' : 'Result Entry'), bg: '#8fc6f1', fg: '#143a5e' }, { k: 'verify', label: () => 'Verification', bg: '#b9a6ec', fg: '#2a1b59' },
  { k: 'final', label: () => 'Finalization', bg: '#9bd88b', fg: '#1d4a14' }, { k: 'done', label: () => 'Final Report', bg: '#4caf6e', fg: '#fff' }, { k: 'total', label: () => 'Total Patients', bg: '#eceff3', fg: '#3b4654' },
];
/** Radiology names for the shared stages (the same as stageLabel in labFlow). */
const RAD_NAME: Partial<Record<Stage, string>> = { Acknowledged: 'Awaiting Scan', 'In Process': 'Scan Done', 'Result Entered': 'Report Entered' };
/** Presets for the menu: Test Acknowledge, Sample Collection, Result Entry ... all open this screen with a stage already chosen. */
export const STAGE_PRESETS: Record<string, Bucket | ''> = { all: '', acknowledge: 'new', sample: 'ack', scan: 'ack', dispatch: 'sample', entry: 'entry', verify: 'verify', finalize: 'final', print: 'done', report: 'done' };

/** eClinic "Investigation Information" for the laboratory and for radiology: the doctors' requests moved through every stage up to the signed report. */
export default function InvestigationDesk({ category, stage: preset = '' }: { category: Category; stage?: string }) {
  const db = useDb(); const mounted = useMounted(); const user = useAuthStore((s) => s.user);
  const rad = category === 'Radiology'; const by = user?.name || (rad ? 'Radiographer' : 'Lab technician');
  const [bucket, setBucket] = useState<Bucket | 'total' | ''>((STAGE_PRESETS[preset] as Bucket | '') || '');
  const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [by2, setBy2] = useState('lab'); const [q, setQ] = useState('');
  const [open, setOpen] = useState<Record<string, boolean>>({}); const [sel, setSel] = useState<Record<string, boolean>>({});
  const [step, setStep] = useState<{ kind: StepKind; ids: string[] } | null>(null);
  const [flash, setFlash] = useState<{ k: 'ok' | 'bad'; t: string } | null>(null); const [dlg, setDlg] = useState<{ id: string; mode: 'entry' | 'verify' } | null>(null); const [busy, setBusy] = useState('');
  const run = (fn: () => void, ok: string) => { try { fn(); setFlash({ k: 'ok', t: ok }); } catch (e) { setFlash({ k: 'bad', t: msg(e) }); } };

  const orders = useMemo(() => db.diagnosticOrders.filter((o) => o.category === category), [db.diagnosticOrders, category]);
  const inRange = (o: Row) => { const d = String(o.orderedAt || o.createdAt || '').slice(0, 10); return (!from || d >= from) && (!to || d <= to); };
  const needle = q.trim().toLowerCase();
  const searchOk = (o: Row) => { if (!needle) return true; const p = patientOf(db, o.patientId); const hay = by2 === 'lab' ? String(o.requestNo) : by2 === 'reg' ? String(p?.uhid) : fullName(p); return hay.toLowerCase().includes(needle); };
  const base = orders.filter((o) => inRange(o) && searchOk(o));
  const live = base.filter((o) => o.status !== 'Cancelled');
  const inBucket = (o: Row, b: Bucket | 'total' | '') => !b || b === 'total' || (b === 'stat' ? o.priority === 'STAT' && !['Completed', 'Cancelled'].includes(o.status) : BUCKET_OF[stageOf(o)] === b);
  const count = (b: Bucket | 'total') => (b === 'total' ? new Set(live.map((o) => o.patientId)).size : new Set(live.filter((o) => inBucket(o, b)).map((o) => o.patientId)).size);
  const shownOrders = live.filter((o) => inBucket(o, bucket));
  const groups = groupRequests(shownOrders).filter((g) => g.tests.length);

  if (!mounted) return <div className="py-16 text-center text-sm text-gray-400">Loading...</div>;

  const toggleSel = (g: { tests: Row[] }, on: boolean) => setSel((s) => { const n = { ...s }; g.tests.forEach((t) => { n[t.id] = on; }); return n; });
  const picked = shownOrders.filter((o) => sel[o.id]);
  const STEP_STAGE: Record<StepKind, (o: Row) => boolean> = { ack: (o) => stageOf(o) === 'New Order', collect: (o) => stageOf(o) === 'Acknowledged' && !rad, dispatch: (o) => stageOf(o) === 'Sample Collected', start: (o) => (rad ? stageOf(o) === 'Acknowledged' : stageOf(o) === 'At Lab') };
  const STEP_LABEL: Record<StepKind, string> = { ack: rad ? 'Order Acknowledgement' : 'Test Acknowledge', collect: 'Sample Collection', dispatch: 'Dispatch To Lab', start: rad ? 'Imaging / Scan Processing' : 'Start Processing' };
  /** Every step opens its own form (who, when, details) before it is saved. The top buttons do it for the ticked tests. */
  const batch = (kind: StepKind) => {
    if (!picked.length) return setFlash({ k: 'bad', t: 'Tick a request or a test first.' });
    const list = picked.filter(STEP_STAGE[kind]); if (!list.length) return setFlash({ k: 'bad', t: `None of the ticked tests is ready for "${STEP_LABEL[kind]}".` });
    setFlash(null); setStep({ kind, ids: list.map((o) => o.id) });
  };
  const finalize = async (o: Row) => { setBusy(o.id); try { await finalizeReport(o.id, by); setFlash({ k: 'ok', t: `Final report made for ${o.testName}. Press "Dispatch Report" to send it to the doctor's Test Results.` }); } catch (e) { setFlash({ k: 'bad', t: msg(e) }); } finally { setBusy(''); } };
  const printReport = (o: Row) => { const pdf = o.fileData || o.finalFileData; if (!pdf) return setFlash({ k: 'bad', t: 'There is no PDF for this test. Make the final report first.' }); viewPdf(String(pdf)); try { markPrinted(o.id, by); } catch { /* the PDF is open anyway */ } };

  const actions = (o: Row) => {
    const st = stageOf(o); const btn = (label: string, fn: () => void, id: string) => <button key={label} type="button" className="inv-act" onClick={fn} disabled={busy === o.id} data-testid={`${id}-${o.id}`}>{label}</button>;
    switch (st) {
      case 'New Order': return [btn('Acknowledge', () => setStep({ kind: 'ack', ids: [o.id] }), 'ack')];
      case 'Acknowledged': return [rad ? btn('Record Scan', () => setStep({ kind: 'start', ids: [o.id] }), 'start') : btn('Collect Sample', () => setStep({ kind: 'collect', ids: [o.id] }), 'collect')];
      case 'Sample Collected': return [btn('Dispatch To Lab', () => setStep({ kind: 'dispatch', ids: [o.id] }), 'dispatch')];
      case 'At Lab': return [btn('Start Processing', () => setStep({ kind: 'start', ids: [o.id] }), 'start')];
      case 'In Process': return [btn(rad ? 'Report Entry' : 'Result Entry', () => setDlg({ id: o.id, mode: 'entry' }), 'entry')];
      case 'Result Entered': return [btn(rad ? 'Edit Report' : 'Edit Result', () => setDlg({ id: o.id, mode: 'entry' }), 'entry'), btn('Verify', () => setDlg({ id: o.id, mode: 'verify' }), 'verify')];
      case 'Verified': return [btn('Finalize Report', () => finalize(o), 'final'), btn('View', () => setDlg({ id: o.id, mode: 'verify' }), 'view')];
      case 'Final Report': return [btn('Print', () => printReport(o), 'print'), btn('Dispatch Report', () => run(() => dispatchReport(o.id, by), `${o.testName}: report dispatched. The doctor can now see the result and the PDF in Test Results.`), 'rdispatch')];
      case 'Dispatched': return [btn('Print', () => printReport(o), 'print')];
      default: return [];
    }
  };
  /** Everything that was saved for a test so far, in the order it happened. */
  const history = (t: Row) => {
    const j = (...a: unknown[]) => a.map((x) => String(x || '').trim()).filter(Boolean).join(', ');
    const h: { label: string; who: string; at: string; note: string }[] = [];
    if (t.acknowledgedAt) h.push({ label: 'Acknowledged', who: t.acknowledgedBy, at: t.acknowledgedAt, note: j(t.scheduledAt && `scan booked for ${dateTimeOf(t.scheduledAt)}`, t.ackRemarks) });
    if (t.collectedAt) h.push({ label: 'Sample collected', who: t.collectedBy, at: t.collectedAt, note: j(t.sampleId, t.specimen, t.container, t.fastingConfirmed && `fasting: ${t.fastingConfirmed}`, t.collectionRemarks) });
    if (t.dispatchedToLabAt) h.push({ label: 'Sent to lab', who: t.dispatchedToLabBy, at: t.dispatchedToLabAt, note: j(t.dispatchedVia, t.dispatchRemarks) });
    if (t.processingAt) h.push(rad
      ? { label: 'Scan done', who: t.processedBy, at: t.processingAt, note: j(t.modality, t.instrument, t.contrastGiven && t.contrastGiven !== 'None' ? `${t.contrastGiven} contrast ${t.contrastAgent || ''}` : 'no contrast', t.imagesCount && `${t.imagesCount} images`, t.pregnancyCheck && `pregnancy: ${t.pregnancyCheck}`, t.safetyChecked && 'MRI safety checked', t.radiationDose && `dose ${t.radiationDose}`, t.processingRemarks) }
      : { label: 'Processing started', who: t.processedBy, at: t.processingAt, note: j(t.instrument, t.processingRemarks) });
    if (t.resultEnteredAt) h.push({ label: rad ? 'Report entered' : 'Result entered', who: t.resultEnteredBy, at: t.resultEnteredAt, note: '' });
    if (t.verifiedAt) h.push({ label: rad ? 'Verified by radiologist' : 'Verified', who: t.verifiedBy, at: t.verifiedAt, note: '' });
    if (t.finalizedAt) h.push({ label: 'Final report', who: t.finalizedBy, at: t.finalizedAt, note: t.reportDispatchedAt ? '' : 'waiting for dispatch to the doctor' });
    if (t.reportPrintedAt) h.push({ label: 'Printed', who: t.reportPrintedBy, at: t.reportPrintedAt, note: '' });
    if (t.reportDispatchedAt) h.push({ label: 'Report dispatched', who: t.reportDispatchedBy, at: t.reportDispatchedAt, note: 'sent to the doctor\'s Test Results' });
    return h;
  };
  /** The saved values shown straight in the row (abnormal ones in red). */
  const resultCell = (t: Row) => {
    if (!t.resultEnteredAt) return t.status === 'Completed' ? (t.abnormal ? 'Abnormal' : 'Normal') : '';
    if (rad) { const imp = rowsFor(t).find((r) => r.name === 'Impression')?.result || 'Report entered'; return <div style={{ maxWidth: 320 }}>{t.criticalFinding && <b style={{ color: '#fff', background: '#c62828', padding: '0 5px', borderRadius: 3, marginRight: 4 }}>CRITICAL</b>}<span style={t.radAbnormal ? { color: '#c62828', fontWeight: 700 } : undefined}>{String(imp).slice(0, 120)}</span>{(t.status === 'Completed' || t.finalizedAt) && <div><b>{t.radAbnormal ? 'Abnormal' : 'Normal'}</b></div>}</div>; }
    const rs = rowsFor(t).filter((r) => String(r.result).trim());
    return <>{rs.map((r) => <div key={r.name} style={r.abnormal ? { color: '#c62828', fontWeight: 700 } : undefined}>{r.name}: {r.result} {r.unit}</div>)}{(t.status === 'Completed' || t.finalizedAt) && <b>{rs.some((r) => r.abnormal) ? 'Abnormal' : 'Normal'}</b>}</>;
  };
  const groupStatus = (tests: Row[]) => { const s = tests.map(stageOf); const first = (['New Order', 'Acknowledged', 'Sample Collected', 'At Lab', 'In Process', 'Result Entered', 'Verified', 'Final Report', 'Dispatched'] as Stage[]).find((x) => s.includes(x)); const nm = (x?: Stage) => (rad && x ? RAD_NAME[x] || x : x); return s.every((x) => x === s[0]) ? nm(s[0]) : `Partial: ${nm(first)}`; };
  const tiles = TILES.filter((t) => !(rad && t.lab));
  const patientRow = (g: ReturnType<typeof groupRequests>[number]) => { const p = patientOf(db, g.patientId); const isOpen = !!open[g.requestNo]; const all = g.tests.every((t) => sel[t.id]);
    return (<React.Fragment key={g.requestNo}>
      <tr data-request={g.requestNo} style={g.priority === 'STAT' ? { background: '#fff1ea' } : undefined}>
        <td style={{ whiteSpace: 'nowrap' }}><button type="button" onClick={() => setOpen((o) => ({ ...o, [g.requestNo]: !isOpen }))} title={isOpen ? 'Hide tests' : 'Show tests'} className="inv-plus" data-testid={`expand-${g.requestNo}`}>{isOpen ? <Minus size={11} /> : <Plus size={11} />}</button> <input type="checkbox" checked={all} onChange={(e) => toggleSel(g, e.target.checked)} data-testid={`pick-${g.requestNo}`} /></td>
        <td><b>{g.requestNo}</b></td><td>{String(p?.uhid || '').replace(/^UHID-0*/, '')}</td><td>{p ? <Link href={`/front-office/profile/${p.id}`} className="evd-link">{fullName(p)}</Link> : ''}</td><td>{p?.payer || 'Cash'}</td><td>{p ? ageOf(p.dob) : ''}</td><td>{String(p?.gender || '')}</td>
        <td>{dateTimeOf(g.orderedAt)}</td><td>{staffName(db, g.doctorId)}{g.priority !== 'Routine' && <b style={{ color: '#d84315' }}> · {g.priority}</b>}</td><td data-testid={`status-${g.requestNo}`}>{groupStatus(g.tests)}</td></tr>
      {isOpen && <tr><td colSpan={10} style={{ background: '#f4f8fc', padding: 8 }}>
        <table className="evs-table"><thead><tr>{['SN', 'Investigation', rad ? 'Modality' : 'Sample ID', 'Stage', 'Priority', 'Result', 'Action'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{g.tests.map((t, i) => <React.Fragment key={t.id}><tr data-test={t.id} data-stage={stageOf(t)}><td><input type="checkbox" checked={!!sel[t.id]} onChange={(e) => setSel((s) => ({ ...s, [t.id]: e.target.checked }))} /> {i + 1}</td><td>{t.testName}{rad && t.bodyPart ? <span className="evs-sub"> · {t.bodyPart}</span> : null}</td><td>{rad ? [t.modality || modalityOf(t.testName), t.laterality && t.laterality !== 'Not applicable' ? t.laterality : ''].filter(Boolean).join(' · ') || '-' : t.sampleId || '-'}</td>
            <td data-testid={`stage-${t.id}`}><b>{stageLabel(t)}</b>{t.verifiedBy ? <span className="evs-sub"> · verified by {t.verifiedBy}</span> : null}</td><td>{t.priority}</td><td data-testid={`result-${t.id}`}>{resultCell(t)}</td><td style={{ whiteSpace: 'nowrap' }}>{actions(t)}</td></tr>
            {history(t).length > 0 && <tr data-testid={`history-${t.id}`}><td /><td colSpan={6} style={{ background: '#fbfdff', padding: '4px 8px' }}><div className="flex flex-wrap gap-x-5 gap-y-1" style={{ fontSize: 11.5 }}>{history(t).map((h) => <span key={h.label}><b style={{ color: '#1565c0' }}>✓ {h.label}</b> {h.who && <>by {h.who} </>}{h.at && <>on {dateTimeOf(h.at)} </>}{h.note && <span className="evs-sub">({h.note})</span>}</span>)}</div></td></tr>}</React.Fragment>)}</tbody></table></td></tr>}
    </React.Fragment>); };
  const dialogOrder = dlg ? orders.find((o) => o.id === dlg.id) : undefined;

  return (
    <div className="evd" data-testid="investigation-desk">
      <h1 className="evs-h1">Investigation Information</h1>
      <div className="evd-filter">
        <div className="evd-row">
          <label>From Date</label><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} data-testid="inv-from" style={{ width: 150 }} />
          <label>To Date</label><input type="date" value={to} onChange={(e) => setTo(e.target.value)} data-testid="inv-to" style={{ width: 150 }} />
          <select value={by2} onChange={(e) => setBy2(e.target.value)} style={{ width: 130 }} data-testid="inv-by"><option value="lab">{rad ? 'Request No.' : 'Lab No.'}</option><option value="reg">Reg. No.</option><option value="name">Patient Name</option></select>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" style={{ width: 190 }} data-testid="inv-q" />
          <span className="flex gap-1.5 ml-auto"><button type="button" className="ecl-ibtn" style={{ width: 38, height: 28 }} title="Search"><Search size={15} /></button><button type="button" className="ecl-ibtn" style={{ width: 38, height: 28 }} title="Clear" onClick={() => { setFrom(''); setTo(''); setQ(''); setBucket(''); setSel({}); setFlash(null); }} data-testid="inv-clear"><Eraser size={15} /></button></span>
        </div>
        <div className="evd-tiles" data-testid="inv-tiles">{tiles.map((t) => <button key={t.k} type="button" className={`evd-tile ${bucket === t.k ? 'on' : ''}`} style={{ background: t.bg, color: t.fg, width: 138 }} onClick={() => setBucket(bucket === t.k ? '' : t.k)} data-testid={`tile-${t.k}`}>{t.label(rad)}<br /><b style={{ fontSize: 15 }}>{count(t.k)}</b></button>)}</div>
        <div className="flex flex-wrap gap-2" style={{ marginTop: 10 }}>
          <button type="button" className="inv-top" onClick={() => batch('ack')} data-testid="b-ack">{rad ? 'Order Acknowledge' : 'Test Acknowledge'}</button>
          {!rad && <button type="button" className="inv-top" onClick={() => batch('collect')} data-testid="b-collect">Sample Collection</button>}
          {!rad && <button type="button" className="inv-top" onClick={() => batch('dispatch')} data-testid="b-dispatch">Dispatch To Lab</button>}
          <button type="button" className="inv-top" onClick={() => batch('start')} data-testid="b-start">{rad ? 'Imaging / Scan' : 'Start Processing'}</button>
        </div>
      </div>
      {flash && <p className={`evs-note ${flash.k}`} role={flash.k === 'bad' ? 'alert' : 'status'} data-testid="inv-flash">{flash.t}</p>}
      <div style={{ overflowX: 'auto', padding: '10px 12px 14px' }}>
        <table className="evs-table evd-table" data-testid="inv-table">
          <thead><tr>{['Select', rad ? 'Request No.' : 'Lab No.', 'Reg. No.', 'Patient Name', 'Patient Type', 'Age', 'Gender', 'Order Date', 'Order From', 'Status'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{groups.map(patientRow)}{!groups.length && <tr><td colSpan={10} className="evs-none">No {rad ? 'radiology' : 'laboratory'} request{bucket ? ' in this stage' : ''}. A doctor&apos;s Investigation order appears here at once.</td></tr>}</tbody>
        </table>
        <p className="evs-sub" style={{ marginTop: 8 }}>Process: new request → acknowledge → {rad ? 'imaging / scan → report entry' : 'sample collection → dispatch to lab → processing → result entry'} → {rad ? 'radiologist' : 'doctor'} verification → final report (signed PDF) → print / dispatch. The doctor receives the report in the patient&apos;s Test Results.</p>
      </div>
      {step && <StepDialog kind={step.kind} orders={orders.filter((o) => step.ids.includes(o.id))} rad={rad} label={STEP_LABEL[step.kind]} by={by} onClose={() => setStep(null)} onDone={(t) => { setSel({}); setFlash({ k: 'ok', t }); }} />}
      {dlg && dialogOrder && <ResultDialog order={dialogOrder} mode={dlg.mode} by={by} onClose={() => setDlg(null)} onDone={(t) => { setFlash({ k: 'ok', t }); }} onFinalize={finalize} />}
    </div>
  );
}

const nowLocal = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const STEP_HELP: Record<StepKind, string> = {
  ack: 'The department confirms that it has received the doctor\'s request.',
  collect: 'Record the sample taken from the patient. A sample ID is made for each test.',
  dispatch: 'Record that the collected sample was sent to the laboratory bench.',
  start: 'Record who starts the work and on which instrument.',
};
const RAD_HELP: Partial<Record<StepKind, string>> = {
  ack: 'The radiology department confirms the doctor\'s request and books the scan time.',
  start: 'Record the scan: modality, machine, contrast, images and the safety checks.',
};
/** One step of the work flow with its details: who did it, when, and the notes for that step. */
function StepDialog({ kind, orders, rad, label, by, onClose, onDone }: { kind: StepKind; orders: Row[]; rad: boolean; label: string; by: string; onClose: () => void; onDone: (m: string) => void }) {
  const db = useDb(); const first = orders[0]; const p = first ? patientOf(db, first.patientId) : undefined;
  const female = String(p?.gender || '').toLowerCase().startsWith('f');
  const [f, setF] = useState<StepInfo>({ by, at: nowLocal(), remarks: '', sampleType: String(first?.specimen || SPECIMEN[String(first?.testName)]?.specimen || ''), container: '', fasting: first?.fasting === 'Yes' ? 'Yes' : 'No', via: 'By hand', instrument: '',
    scheduledAt: '', modality: modalityOf(String(first?.testName)), contrastGiven: /yes|iv|oral/i.test(String(first?.contrast || '')) ? 'IV' : 'None', contrastAgent: '', imagesCount: '', pregnancyCheck: female ? '' : 'Not applicable (male)', radiationDose: '', safetyChecked: false }); const [err, setErr] = useState('');
  const set = (k: keyof StepInfo) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  const radScan = rad && kind === 'start'; const ionising = IONISING.includes(String(f.modality));
  const save = () => { setErr(''); try { applyStep(kind, orders.map((o) => o.id), f); onDone(`${label}: ${orders.length} test${orders.length === 1 ? '' : 's'} saved.`); onClose(); } catch (e) { setErr(msg(e)); } };
  const row = (l: string, node: React.ReactNode) => <label className="evs-f"><span>{l}</span><div>{node}</div></label>;
  const cls = 'inv-in';
  return (
    <div className="fixed inset-0 z-[95] flex items-start justify-center bg-black/40 p-4 pt-16 overflow-auto" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-label={label} className="ecl ecl-opv" style={{ width: 640 }} data-testid="step-dialog">
        <div className="ecl-rps-head"><h2 style={{ fontSize: 14 }}>{label}</h2><button type="button" onClick={onClose} className="ecl-rps-close" aria-label="Close" data-testid="step-close"><X size={14} strokeWidth={3} /></button></div>
        <div style={{ padding: '10px 14px 16px', fontSize: 12.5 }}>
          <p className="evs-sub" style={{ marginBottom: 8 }}>{(rad && RAD_HELP[kind]) || STEP_HELP[kind]}</p>
          <p style={{ marginBottom: 8 }}><b>{orders.length === 1 ? first.requestNo : `${orders.length} tests`}</b> · {orders.length === 1 && p ? `${fullName(p)} (${p.uhid})` : [...new Set(orders.map((o) => fullName(patientOf(db, o.patientId))))].join(', ')}<br /><span className="evs-sub">{orders.map((o) => o.testName).join(', ')}</span></p>
          {err && <p role="alert" data-testid="step-error" style={{ color: '#c62828', fontSize: 12, marginBottom: 6 }}>{err}</p>}
          {row(kind === 'ack' ? 'Acknowledged by' : kind === 'collect' ? 'Collected by' : kind === 'dispatch' ? 'Dispatched by' : rad ? 'Radiographer' : 'Technician', <input className={cls} value={f.by} onChange={set('by')} data-testid="step-by" />)}
          {row('Date and time', <input className={cls} type="datetime-local" value={f.at} max={nowLocal()} onChange={set('at')} data-testid="step-at" />)}
          {kind === 'collect' && <>
            {row('Sample type', <input className={cls} value={f.sampleType} onChange={set('sampleType')} placeholder="e.g. Serum, Blood (EDTA)" data-testid="step-sample" />)}
            {row('Container', <select className={cls} value={f.container} onChange={set('container')} data-testid="step-container"><option value="">Select</option>{['Plain tube (red)', 'EDTA tube (purple)', 'Fluoride tube (grey)', 'Citrate tube (blue)', 'Gel tube (yellow)', 'Urine container', 'Sterile container'].map((c) => <option key={c}>{c}</option>)}</select>)}
            {row('Patient fasting', <select className={cls} value={f.fasting} onChange={set('fasting')} data-testid="step-fasting"><option>Yes</option><option>No</option><option>Not required</option></select>)}</>}
          {kind === 'dispatch' && row('Sent through', <select className={cls} value={f.via} onChange={set('via')} data-testid="step-via">{['By hand', 'Pneumatic tube', 'Courier', 'Lab porter'].map((c) => <option key={c}>{c}</option>)}</select>)}
          {rad && kind === 'ack' && row('Scan booked for', <input className={cls} type="datetime-local" value={f.scheduledAt} onChange={set('scheduledAt')} data-testid="step-scheduled" />)}
          {kind === 'start' && !rad && row('Instrument', <input className={cls} value={f.instrument} onChange={set('instrument')} placeholder="e.g. Cobas analyzer" data-testid="step-instrument" />)}
          {radScan && <>
            {first && (first.bodyPart || first.contrast || first.allergy || first.implants) && <p className="evs-sub" style={{ margin: '0 0 8px', background: '#fff8e1', padding: '5px 8px', border: '1px solid #ffe0a3' }} data-testid="step-order-info">
              Doctor&apos;s request: {[first.bodyPart && `region ${first.bodyPart}`, first.laterality && `side ${first.laterality}`, first.contrast && `contrast ${first.contrast}`, first.allergy && `allergy ${first.allergy}`, first.implants && `implants ${first.implants}`, first.pregnant && `pregnancy ${first.pregnant}`].filter(Boolean).join(' · ')}</p>}
            {row('Modality', <select className={cls} value={f.modality} onChange={set('modality')} data-testid="step-modality"><option value="">Select</option>{MODALITIES.map((m) => <option key={m}>{m}</option>)}</select>)}
            {row('Machine / room', <input className={cls} value={f.instrument} onChange={set('instrument')} placeholder="e.g. X-ray room 2, CT-1" data-testid="step-instrument" />)}
            {row('Contrast given', <select className={cls} value={f.contrastGiven} onChange={set('contrastGiven')} data-testid="step-contrast"><option>None</option><option>IV</option><option>Oral</option><option>Rectal</option></select>)}
            {f.contrastGiven !== 'None' && row('Contrast agent and dose', <input className={cls} value={f.contrastAgent} onChange={set('contrastAgent')} placeholder="e.g. Iohexol 350, 80 mL" data-testid="step-contrast-agent" />)}
            {row('Number of images', <input className={cls} value={f.imagesCount} onChange={set('imagesCount')} inputMode="numeric" data-testid="step-images" />)}
            {ionising && row('Pregnancy check', <select className={cls} value={f.pregnancyCheck} onChange={set('pregnancyCheck')} data-testid="step-pregnancy"><option value="">Select</option><option>Not applicable (male)</option><option>Not pregnant (confirmed)</option><option>Not applicable (age)</option><option>Pregnant</option></select>)}
            {ionising && row('Radiation dose', <input className={cls} value={f.radiationDose} onChange={set('radiationDose')} placeholder="e.g. DLP 450 mGy·cm" data-testid="step-dose" />)}
            {f.modality === 'MRI' && row('MRI safety', <label className="flex items-center gap-2"><input type="checkbox" checked={!!f.safetyChecked} onChange={(e) => setF((x) => ({ ...x, safetyChecked: e.target.checked }))} data-testid="step-mri-safety" /> Checked: no metal, pacemaker or unsafe implant</label>)}
          </>}
          {row('Remarks', <textarea className={cls} rows={2} value={f.remarks} onChange={set('remarks')} style={{ width: '100%', border: '1px solid #b9c4d1', padding: '4px 8px' }} data-testid="step-remarks" />)}
          <div className="flex justify-end gap-2" style={{ marginTop: 10 }}><button type="button" className="inv-act" onClick={onClose}>Cancel</button><button type="button" className="inv-top" onClick={save} data-testid="step-save"><Save size={13} style={{ display: 'inline', marginRight: 4 }} />Save</button></div>
        </div>
      </div>
    </div>
  );
}

/** "Result Entry": the parameters of the test with method, result, normal range and unit; and the doctor's verification. */
function ResultDialog({ order, mode, by, onClose, onDone, onFinalize }: { order: Row; mode: 'entry' | 'verify'; by: string; onClose: () => void; onDone: (m: string) => void; onFinalize: (o: Row) => Promise<void> }) {
  const db = useDb(); const rad = order.category === 'Radiology'; const p = patientOf(db, order.patientId); const done = order.status === 'Completed' || mode === 'verify';
  const [rows, setRows] = useState<ResultRow[]>(() => rowsFor(order)); const [doctor, setDoctor] = useState<string>(String(order.labDoctor || order.verifiedBy || '')); const [tech, setTech] = useState<string>(String(order.technician || by)); const [err, setErr] = useState('');
  const doctors = doctorsOf(db); const readOnly = mode === 'verify';
  const [abn, setAbn] = useState<boolean>(!!order.radAbnormal); const [critical, setCritical] = useState<boolean>(!!order.criticalFinding);
  const set = (i: number, k: keyof ResultRow, v: string) => setRows((r) => r.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  const flagged = (r: ResultRow) => (readOnly ? r.abnormal : false);
  const save = () => { setErr(''); try { saveResultEntry(order.id, { rows, doctor, technician: tech, abnormal: abn, critical }, by); onDone(`${order.testName}: ${rad ? 'report' : 'result'} saved. Next: doctor verification.`); onClose(); } catch (e) { setErr(msg(e)); } };
  const verify = () => { setErr(''); try { verifyResult(order.id, doctor); onDone(`${order.testName} verified by ${doctor}. Next: final report.`); onClose(); } catch (e) { setErr(msg(e)); } };
  const final = async () => { setErr(''); await onFinalize(order); onClose(); };
  return (
    <div className="fixed inset-0 z-[95] flex items-start justify-center bg-black/40 p-4 pt-10 overflow-auto" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-label="Result Entry" className="ecl ecl-opv" style={{ width: 980 }} data-testid="result-dialog">
        <div className="ecl-rps-head"><h2 style={{ fontSize: 14 }}>{readOnly ? (rad ? 'Report Verification' : 'Result Verification') : rad ? 'Report Entry' : 'Result Entry'}</h2><button type="button" onClick={onClose} className="ecl-rps-close" aria-label="Close" data-testid="result-close"><X size={14} strokeWidth={3} /></button></div>
        <div style={{ padding: '10px 14px 16px', fontSize: 12.5 }}>
          <div className="flex items-center justify-between" style={{ marginBottom: 8 }}><span style={{ fontSize: 15 }}>{order.testName}</span>
            <span className="flex gap-1.5">{!readOnly && <button type="button" className="ecl-ibtn" title="Save" onClick={save} data-testid="result-save"><Save size={17} /></button>}
              {readOnly && !order.verifiedAt && order.status !== 'Completed' && <button type="button" className="inv-top" onClick={verify} data-testid="result-verify">Verify</button>}
              {readOnly && order.verifiedAt && order.status !== 'Completed' && !order.finalizedAt && <button type="button" className="inv-top" onClick={final} data-testid="result-final"><Printer size={13} style={{ display: 'inline', marginRight: 4 }} />Finalize Report</button>}</span></div>
          {err && <p role="alert" data-testid="result-error" style={{ color: '#c62828', fontSize: 12, marginBottom: 6 }}>{err}</p>}
          <div className="evs-grid3" style={{ gridTemplateColumns: 'repeat(3,minmax(0,1fr))', marginBottom: 6 }}>
            <label className="evs-f"><span>{rad ? 'Request No.' : 'Lab No.'}</span><input className="inv-in" readOnly value={order.requestNo || ''} /></label>
            <label className="evs-f"><span>Reg. No.</span><input className="inv-in" readOnly value={p?.uhid || ''} /></label>
            <label className="evs-f"><span>Patient Name</span><input className="inv-in" readOnly value={p ? fullName(p) : ''} /></label>
            <label className="evs-f"><span>{rad ? 'Radiologist' : 'Doctor'}</span><select className="inv-in" value={doctor} onChange={(e) => setDoctor(e.target.value)} disabled={done && order.status === 'Completed'} data-testid="result-doctor"><option value="">Select</option>{doctors.map((d) => <option key={d.id} value={d.name}>{d.name}</option>)}</select></label>
            <label className="evs-f"><span>{rad ? 'Radiographer' : 'Technician'}</span><input className="inv-in" value={tech} onChange={(e) => setTech(e.target.value)} readOnly={readOnly} data-testid="result-tech" /></label>
            <label className="evs-f"><span>{rad ? 'Modality / region' : 'Sample ID'}</span><input className="inv-in" readOnly value={rad ? [order.modality || modalityOf(order.testName), order.bodyPart, order.laterality && order.laterality !== 'Not applicable' ? order.laterality : ''].filter(Boolean).join(' · ') : order.sampleId || ''} /></label>
          </div>
          {rad && <div className="flex flex-wrap items-center gap-4" style={{ margin: '4px 0 8px', fontSize: 12.5 }}>
            <span><b>Impression:</b></span>
            <label className="flex items-center gap-1"><input type="radio" name="rad-abn" checked={!abn} onChange={() => setAbn(false)} disabled={readOnly} data-testid="rad-normal" /> Normal</label>
            <label className="flex items-center gap-1"><input type="radio" name="rad-abn" checked={abn} onChange={() => setAbn(true)} disabled={readOnly} data-testid="rad-abnormal" /> Abnormal</label>
            <label className="flex items-center gap-1" style={{ color: '#c62828' }}><input type="checkbox" checked={critical} onChange={(e) => { setCritical(e.target.checked); if (e.target.checked) setAbn(true); }} disabled={readOnly} data-testid="rad-critical" /> Critical finding (inform the doctor at once)</label>
          </div>}
          <table className="evs-table" data-testid="result-table"><thead><tr>{(rad ? ['SN', 'Section', 'Details'] : ['SN', 'Investigation Name', 'Method', 'Result', 'Normal Range', 'Unit']).map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>{rows.map((r, i) => rad
              ? <tr key={i}><td>{i + 1}</td><td style={{ width: 160 }}><b>{r.name}</b></td><td><textarea className="inv-in" rows={r.name === 'Findings' ? 6 : r.name === 'Impression' ? 3 : 2} placeholder={r.name === 'Findings' || r.name === 'Impression' ? 'Required' : 'Optional'} value={r.result} onChange={(e) => set(i, 'result', e.target.value)} readOnly={readOnly} data-testid={`row-result-${i}`} style={{ width: '100%', border: '1px solid #b9c4d1', padding: '4px 6px' }} /></td></tr>
              : <tr key={i} style={flagged(r) ? { background: '#fff1ea' } : undefined}><td>{i + 1}</td><td>{r.name}</td>
                <td style={{ width: 150 }}><select className="inv-in" value={r.method} onChange={(e) => set(i, 'method', e.target.value)} disabled={readOnly} data-testid={`row-method-${i}`}><option value="">Select</option>{METHODS.map((m) => <option key={m}>{m}</option>)}</select></td>
                <td style={{ width: 130 }}><input className="inv-in" value={r.result} onChange={(e) => set(i, 'result', e.target.value)} readOnly={readOnly} data-testid={`row-result-${i}`} style={flagged(r) ? { fontWeight: 700, color: '#c62828' } : undefined} /></td><td>{r.range}</td><td>{r.unit}</td></tr>)}</tbody></table>
          {readOnly && <p className="evs-sub" style={{ marginTop: 8 }}>{order.verifiedAt ? `Verified by ${order.verifiedBy} on ${dateTimeOf(order.verifiedAt)}.` : 'Choose the verifying doctor above and press Verify.'}{order.finalizedAt || order.status === 'Completed' ? ' The final report is made.' : ''}</p>}
          {readOnly && !order.verifiedAt && order.status !== 'Completed' && <p className="evs-sub">{rad ? 'Radiologist to verify: pick the name in the Radiologist box above.' : 'Doctor to verify: pick it in the Doctor box above.'}</p>}
        </div>
      </div>
    </div>
  );
}
