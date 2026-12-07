"use client";

// Equipment Management: Diagnostic Machines (register), Maintenance Schedule (plans, work orders, contracts, calendar),
// Calibration (certificates, failed-calibration impact) and Downtime Log (breakdown -> repair, moving bookings, reliability).
import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, Plus, Save, Wrench } from 'lucide-react';
import { useAuthStore } from '@/lib/store';
import { useDb, getDb, DbError, type Db, type Row } from '@/data/db';
import { dateTimeOf, fullName, patientOf } from '@/data/receptionActions';
import {
  CATEGORIES, CONTRACT_TYPES, CRITICALITY, DEPARTMENTS, DT_STEPS, FREQUENCIES, IMPACT_DECISIONS, ROOT_CAUSES, SEVERITIES, affectedReports, alertsFor, bookingsOn, cancelWorkOrder, completeWorkOrder,
  contractState, coverOf, createWorkOrder, deleteCalibration, deleteContract, deleteDowntime, deleteEquipment, deletePlan, editDowntime, ensureEquipmentSetup, ensureWorkOrders, healthScore, metrics,
  moveBookings, nextByFrequency, reactivateEquipment, reportDowntime, resolveDowntime, retireEquipment, reviewImpact, saveCalibration, saveContract, saveEquipment, savePlan, startWorkOrder, updateDowntime,
  type ContractInput, type EquipmentInput, type PlanInput,
} from '@/data/equipment';
import { BLOCKING, addDays, calState, equipStatus, lastCalibration, openDowntime, todayStr, type EqStatus } from '@/data/equipmentStatus';
import { MODALITY_PAGES } from '@/data/radModality';
import { useMounted } from '@/features/admin/ui';
import { ErrorLine, Field, Modal, Shell, Tile, Toast } from './SamplePages';
import { BarcodeSvg } from './SamplePages';
import { code128 } from './sampleLabel';
import ReportViewer from './ReportViewer';

const msg = (e: unknown) => (e instanceof DbError ? e.message : e instanceof Error ? e.message : 'Something went wrong. Please try again.');
const cls = 'inv-in';
const nowLocal = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const toLocal = (iso: unknown) => (iso ? new Date(new Date(String(iso)).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '');
const dmy = (d: unknown) => (d ? String(d).slice(0, 10).split('-').reverse().join('/') : '-');
const dur = (m: number) => (m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)} h ${m % 60} m` : `${Math.floor(m / 1440)} d ${Math.floor((m % 1440) / 60)} h`);
const inr = (n: number) => (n ? `₹${Math.round(n).toLocaleString('en-IN')}` : '-');
type Flash = { k: 'ok' | 'bad'; t: string } | null;
type Say = (k: 'ok' | 'bad', t: string) => void;
function useStaff() { const user = useAuthStore((s) => s.user); return { name: user?.name || 'Staff', allowed: /admin|super|lab|radiol|biomed|engineer|cardio|blood|patholog|diagnos|technician|imaging|maintenance/i.test(`${user?.role || ''} ${user?.department || ''}`) }; }
/** Starter machines on the first visit, and the next preventive tasks. */
function useSetup(name: string) { useEffect(() => { try { ensureEquipmentSetup(name); ensureWorkOrders(name); } catch { /* shown on the next save */ } }, [name]); }

const ST_COLOR: Record<string, string> = { Online: '#2e7d32', 'Maintenance overdue': '#e68a00', 'Under maintenance': '#5c6bc0', 'Calibration due': '#ad1457', Down: '#c62828', Retired: '#9e9e9e' };
const Badge = ({ s, c }: { s: string; c?: string }) => <span style={{ background: c || ST_COLOR[s] || '#5c6b7a', color: '#fff', padding: '1px 7px', borderRadius: 3, fontWeight: 600, whiteSpace: 'nowrap', fontSize: 11.5 }}>{s}</span>;
const Health = ({ n }: { n: number }) => <div title={`Health ${n}/100`} style={{ width: 70 }}><div style={{ height: 6, background: '#e3e8ee', borderRadius: 3 }}><div style={{ width: `${n}%`, height: 6, borderRadius: 3, background: n >= 80 ? '#2e7d32' : n >= 60 ? '#e68a00' : '#c62828' }} /></div><span style={{ fontSize: 11 }}>{n}</span></div>;
const Tabs = <T extends string>({ tabs, tab, setTab, prefix }: { tabs: [T, string][]; tab: T; setTab: (t: T) => void; prefix: string }) => (
  <div className="flex gap-1" style={{ margin: '4px 0 10px', borderBottom: '1px solid #c9d3de' }}>{tabs.map(([k, l]) => <button key={k} type="button" onClick={() => setTab(k)} data-testid={`${prefix}-tab-${k}`} style={{ padding: '5px 14px', fontSize: 12.5, fontWeight: 600, background: tab === k ? '#1f6fb5' : '#eef2f6', color: tab === k ? '#fff' : '#334', border: '1px solid #c9d3de', borderBottom: 'none' }}>{l}</button>)}</div>);
const Grid2 = ({ children }: { children: React.ReactNode }) => <div className="evs-grid3" style={{ gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: '4px 18px' }}>{children}</div>;
const Buttons = ({ onCancel, onSave, label = 'Save', id }: { onCancel: () => void; onSave: () => void; label?: string; id: string }) => <div className="flex justify-end gap-2" style={{ marginTop: 10 }}><button type="button" className="inv-act" onClick={onCancel}>Cancel</button><button type="button" className="inv-top" onClick={onSave} data-testid={id}><Save size={13} style={{ display: 'inline', marginRight: 4 }} />{label}</button></div>;
const eqName = (db: Db, id: unknown) => { const e = db.equipment.find((x) => x.id === id); return e ? `${e.assetNo} · ${e.name}` : '-'; };
function MachineSelect({ db, value, onChange, testid, filter }: { db: Db; value: string; onChange: (v: string) => void; testid: string; filter?: (e: Row) => boolean }) {
  return <select className={cls} value={value} onChange={(e) => onChange(e.target.value)} data-testid={testid}><option value="">Select machine</option>{db.equipment.filter((e) => !e.retired && (!filter || filter(e))).map((e) => <option key={e.id} value={e.id}>{e.assetNo} · {e.name} ({e.department})</option>)}</select>;
}
function SiteSelect({ db, site, setSite }: { db: Db; site: string; setSite: (v: string) => void }) {
  const sites = [...new Set(db.equipment.map((e) => String(e.site || 'Main Hospital')))];
  return sites.length > 1 ? <select value={site} onChange={(e) => setSite(e.target.value)} data-testid="eq-site"><option value="">All sites</option>{sites.map((x) => <option key={x}>{x}</option>)}</select> : null;
}
/** Red and amber alerts of the whole equipment fleet. */
function AlertsStrip({ db, site, onOpen }: { db: Db; site: string; onOpen?: (id: string) => void }) {
  const [all, setAll] = useState(false); const list = alertsFor(db, site); if (!list.length) return <p style={{ background: '#e8f5e9', border: '1px solid #b9dfbb', padding: '5px 10px', marginBottom: 8, color: '#2e7d32' }} data-testid="eq-alerts-none">All machines in service. No maintenance, calibration or contract alert.</p>;
  return <div style={{ border: '1px solid #f5c2c0', background: '#fff8f7', padding: '5px 10px', marginBottom: 8 }} data-testid="eq-alerts">
    <b style={{ color: '#b71c1c' }}><AlertTriangle size={13} style={{ display: 'inline', marginRight: 4 }} />{list.filter((a) => a.level === 'red').length} urgent · {list.filter((a) => a.level === 'amber').length} attention</b>
    {(all ? list : list.slice(0, 4)).map((a, i) => <div key={i} style={{ color: a.level === 'red' ? '#b71c1c' : '#8a5a00', fontSize: 12.5 }}>{a.level === 'red' ? '●' : '○'} {onOpen ? <button type="button" className="evs-link" onClick={() => onOpen(a.equipmentId)}>{a.text}</button> : a.text}</div>)}
    {list.length > 4 && <button type="button" className="evs-link" onClick={() => setAll(!all)} data-testid="eq-alerts-more">{all ? 'Show less' : `Show all ${list.length}`}</button>}
  </div>;
}
async function assetLabel(e: Row): Promise<string> {
  const { jsPDF } = await import('jspdf'); const doc = new jsPDF({ unit: 'mm', format: [50, 30], orientation: 'landscape' });
  doc.setFont('helvetica', 'bold'); doc.setFontSize(7); doc.text(String(e.name).slice(0, 34), 2, 3.8); doc.setFont('helvetica', 'normal'); doc.setFontSize(5.4);
  doc.text(`${e.make} ${e.model} · S/N ${e.serialNo}`.slice(0, 56), 2, 6.6); doc.text(`${e.department} · ${e.location || ''} · ${e.site || ''}`.slice(0, 56), 2, 9.2);
  const mods = code128(String(e.assetNo)); const total = mods.reduce((a, b) => a + b, 0); const w = 46 / total; let x = 2;
  mods.forEach((m, i) => { if (i % 2 === 0) doc.rect(x, 10.6, m * w, 10, 'F'); x += m * w; });
  doc.setFont('courier', 'bold'); doc.setFontSize(8); doc.text(String(e.assetNo), 25, 24, { align: 'center' });
  doc.setFont('helvetica', 'normal'); doc.setFontSize(5); doc.text(`Biomedical: report faults to Equipment Management · ${e.criticality}`, 2, 28.2);
  return doc.output('datauristring');
}

// ------------------------------------------------------------------ machine profile (everything about one machine)
function MachineProfile({ id, onClose }: { id: string; onClose: () => void }) {
  const db = useDb(); const e = db.equipment.find((x) => x.id === id); if (!e) return null;
  const m30 = metrics(db, id, 30); const m90 = metrics(db, id, 90); const st = equipStatus(db, e); const cal = calState(db, e); const cover = coverOf(db, id);
  const rooms = db.radRooms.filter((r) => r.equipmentId === id);
  const ev: [string, string, string, string][] = [
    ...db.eqWorkOrders.filter((w) => w.equipmentId === id && w.status !== 'Open').map((w) => [String(w.doneAt || w.cancelledAt || w.startedAt), `Maintenance ${w.status === 'Done' ? 'done' : String(w.status).toLowerCase()}`, `${w.woNo} ${w.title}${w.cost ? ` · ${inr(Number(w.cost))}` : ''}${w.cancelReason ? ` · ${w.cancelReason}` : ''}`, String(w.doneBy || w.cancelledBy || w.startedBy || '')] as [string, string, string, string]),
    ...db.eqCalibrations.filter((c) => c.equipmentId === id).map((c) => [`${c.date}T12:00`, `Calibration ${c.result === 'Pass' ? 'passed' : 'FAILED'}`, `${c.certificateNo} · ${c.doneBy}${c.nextDue ? ` · next ${dmy(c.nextDue)}` : ''}`, String(c.recordedBy || '')] as [string, string, string, string]),
    ...db.eqDowntimes.filter((d) => d.equipmentId === id).map((d) => [String(d.startedAt), `Breakdown ${d.status === 'Resolved' ? `(resolved in ${dur(Number(d.minutes || 0))})` : `(${d.status})`}`, `${d.dtNo} ${d.problem}${d.rootCause ? ` · cause: ${d.rootCause}` : ''}`, String(d.reportedBy || '')] as [string, string, string, string]),
    ...((e.auditLog as Row[]) || []).map((a) => [String(a.at), String(a.action), String(a.note || ''), String(a.by || '')] as [string, string, string, string]),
  ].sort((a, b) => b[0].localeCompare(a[0]));
  const K = ({ l, v }: { l: string; v: string }) => <div style={{ border: '1px solid #c9d3de', padding: '4px 10px', minWidth: 120 }}><div className="evs-sub">{l}</div><b>{v}</b></div>;
  return (<Modal title={`${e.assetNo} · ${e.name}`} width={900} onClose={onClose} testid="eq-profile">
    <p style={{ marginBottom: 6 }}><Badge s={st} /> {e.make} {e.model} · S/N {e.serialNo} · {e.department} · {e.location} · {e.site} · <b>{e.criticality}</b>{rooms.length ? ` · room ${rooms.map((r) => r.name).join(', ')}` : ''}</p>
    <div className="flex flex-wrap gap-2" style={{ marginBottom: 8 }} data-testid="eq-kpis">
      <K l="Uptime 30 days" v={`${m30.uptime.toFixed(1)}%`} /><K l="Uptime 90 days" v={`${m90.uptime.toFixed(1)}%`} /><K l="Breakdowns (90 d)" v={String(m90.failures)} /><K l="MTTR" v={m90.mttr ? dur(m90.mttr) : '-'} />
      <K l="MTBF" v={m90.mtbf ? dur(m90.mtbf) : '-'} /><K l="PM done on time (90 d)" v={m90.pmDone ? `${m90.pmOnTime}/${m90.pmDone}` : '-'} /><K l="Cost (90 d)" v={inr(m90.cost)} /><K l="Health" v={`${healthScore(db, e)}/100`} />
    </div>
    <p className="evs-sub" style={{ marginBottom: 6 }}>Calibration: {cal.state}{cal.nextDue ? `, next due ${dmy(cal.nextDue)}` : ''} · Cover: {cover ? `${cover.type} ${cover.vendor} until ${dmy(cover.to)}` : 'none'} · Warranty until {dmy(e.warrantyUntil)} · Installed {dmy(e.installDate)}{e.retired ? ` · Retired: ${e.retireReason}` : ''}</p>
    <table className="evs-table" style={{ width: '100%' }} data-testid="eq-timeline"><thead><tr><th>When</th><th>Event</th><th>Details</th><th>By</th></tr></thead>
      <tbody>{ev.map((x, i) => <tr key={i}><td className="whitespace-nowrap">{dateTimeOf(x[0])}</td><td><b>{x[1]}</b></td><td>{x[2]}</td><td>{x[3]}</td></tr>)}</tbody></table>
  </Modal>);
}

// ------------------------------------------------------------------ breakdown report (used on Machines and Downtime pages)
function DowntimeForm({ db, preset, by, onClose, onDone }: { db: Db; preset?: string; by: string; onClose: () => void; onDone: (t: string) => void }) {
  const [f, setF] = useState({ equipmentId: preset || '', startedAt: nowLocal(), severity: '', problem: '' }); const [err, setErr] = useState('');
  const e = db.equipment.find((x) => x.id === f.equipmentId); const b = e ? bookingsOn(db, String(e.id)) : [];
  const save = () => { setErr(''); try { const d = reportDowntime(f, by); onDone(`${d.dtNo}: ${e?.name} reported down.${b.length ? ` ${b.length} radiology booking(s) on it: use Move bookings.` : ''}`); } catch (x) { setErr(msg(x)); } };
  return (<Modal title="Report Breakdown" width={620} onClose={onClose} testid="dt-form">
    <ErrorLine err={err} id="dt-error" />
    <Field l="Machine"><MachineSelect db={db} value={f.equipmentId} onChange={(v) => setF({ ...f, equipmentId: v })} testid="dt-machine" /></Field>
    <Grid2><Field l="Stopped at"><input className={cls} type="datetime-local" value={f.startedAt} max={nowLocal()} onChange={(x) => setF({ ...f, startedAt: x.target.value })} data-testid="dt-start" /></Field>
      <Field l="Severity"><select className={cls} value={f.severity} onChange={(x) => setF({ ...f, severity: x.target.value })} data-testid="dt-sev"><option value="">Select</option>{SEVERITIES.map((v) => <option key={v}>{v}</option>)}</select></Field></Grid2>
    <Field l="Problem"><input className={cls} value={f.problem} onChange={(x) => setF({ ...f, problem: x.target.value })} placeholder="Error code / symptom, e.g. E-112 sample probe crash" data-testid="dt-problem" /></Field>
    {e && <p className="evs-sub" style={{ marginTop: 4 }}>{e.criticality} machine · {coverOf(db, String(e.id)) ? `call ${coverOf(db, String(e.id))!.vendor} (${coverOf(db, String(e.id))!.type}, response ${coverOf(db, String(e.id))!.responseHours || '-'} h)` : 'no active warranty / AMC'}{b.length ? ` · ${b.length} booking(s) will need to move` : ''}</p>}
    <Buttons onCancel={onClose} onSave={save} label="Report" id="dt-save" />
  </Modal>);
}

// ================================================================== 1. Diagnostic Machines
const EMPTY_EQ: EquipmentInput = { name: '', category: '', department: '', modality: '', make: '', model: '', serialNo: '', site: 'Main Hospital', location: '', installDate: '', warrantyUntil: '', vendor: '', vendorContact: '', cost: '', criticality: 'Major', calIntervalDays: '365', calMethod: '', notes: '' };
export function DiagnosticMachinesPage() {
  const db = useDb(); const mounted = useMounted(); const { name, allowed } = useStaff(); useSetup(name);
  const [site, setSite] = useState(''); const [tile, setTile] = useState(''); const [q, setQ] = useState(''); const [dept, setDept] = useState(''); const [cat, setCat] = useState('');
  const [edit, setEdit] = useState<{ id: string | null; f: EquipmentInput } | null>(null); const [err, setErr] = useState(''); const [profile, setProfile] = useState(''); const [label, setLabel] = useState<{ e: Row; url: string } | null>(null);
  const [retire, setRetire] = useState<Row | null>(null); const [why, setWhy] = useState(''); const [del, setDel] = useState<Row | null>(null); const [down, setDown] = useState<string | null>(null); const [flash, setFlash] = useState<Flash>(null);
  if (!mounted) return <div className="py-16 text-center text-sm text-gray-400">Loading...</div>;
  const say: Say = (k, t) => setFlash({ k, t });
  const all = db.equipment.filter((e) => !site || e.site === site);
  const STATES: EqStatus[] = ['Online', 'Down', 'Under maintenance', 'Calibration due', 'Maintenance overdue', 'Retired'];
  const rows = all.filter((e) => (!tile || (tile === 'all' ? !e.retired : equipStatus(db, e) === tile)) && (tile === 'Retired' || !e.retired || tile === '') && (!dept || e.department === dept) && (!cat || e.category === cat)
    && (!q.trim() || [e.assetNo, e.name, e.make, e.model, e.serialNo, e.location].some((v) => String(v || '').toLowerCase().includes(q.trim().toLowerCase()))))
    .sort((a, b) => Number(!!a.retired) - Number(!!b.retired) || STATES.indexOf(equipStatus(db, a)) - STATES.indexOf(equipStatus(db, b)) * 0 || (BLOCKING.includes(equipStatus(db, b)) ? 1 : 0) - (BLOCKING.includes(equipStatus(db, a)) ? 1 : 0) || String(a.assetNo).localeCompare(String(b.assetNo)));
  const set = (k: keyof EquipmentInput) => (x: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setEdit((v) => v && ({ ...v, f: { ...v.f, [k]: x.target.value } }));
  const save = () => { setErr(''); try { if (!allowed) throw new DbError('Only diagnostic / biomedical staff can change the register.'); const isNew = !edit!.id; const r = saveEquipment(edit!.id, edit!.f, name); setEdit(null); say('ok', `${r.assetNo} ${r.name} ${isNew ? 'registered' : 'saved'}.${isNew && Number(r.calIntervalDays) ? ' Record its calibration in Calibration before use.' : ''}`); } catch (x) { setErr(msg(x)); } };
  const depts = [...new Set([...DEPARTMENTS, ...db.equipment.map((e) => String(e.department))])];
  return (<Shell title="Diagnostic Machines" testid="eq-machines" help="The register of every laboratory, radiology, cardiology and blood bank machine. Status is never typed: it follows from the Downtime Log, Maintenance and Calibration. A machine that is down, under maintenance or out of calibration cannot be booked in the Radiology Modalities rooms linked to it.">
    <AlertsStrip db={db} site={site} onOpen={setProfile} />
    <div className="evd-tiles"><Tile id="eq-all" label="In Service" n={all.filter((e) => !e.retired).length} bg="#455a64" on={tile === 'all'} onClick={() => setTile(tile === 'all' ? '' : 'all')} />
      {STATES.map((st) => <Tile key={st} id={`eq-${st.replace(/\s+/g, '-').toLowerCase()}`} label={st} n={all.filter((e) => equipStatus(db, e) === st).length} bg={ST_COLOR[st]} on={tile === st} onClick={() => setTile(tile === st ? '' : st)} />)}</div>
    <div className="evd-row flex flex-wrap gap-2 items-center" style={{ marginTop: 10 }}>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Asset no., name, model, serial" style={{ width: 230 }} data-testid="eq-q" />
      <select value={dept} onChange={(e) => setDept(e.target.value)} data-testid="eq-dept"><option value="">All departments</option>{depts.map((d) => <option key={d}>{d}</option>)}</select>
      <select value={cat} onChange={(e) => setCat(e.target.value)} data-testid="eq-cat"><option value="">All categories</option>{CATEGORIES.map((d) => <option key={d}>{d}</option>)}</select>
      <SiteSelect db={db} site={site} setSite={setSite} />
      {allowed && <><button type="button" className="inv-act ml-auto" style={{ color: '#c62828' }} onClick={() => setDown('')} data-testid="eq-report-down"><Wrench size={12} style={{ display: 'inline', marginRight: 3 }} />Report Breakdown</button>
        <button type="button" className="inv-top" onClick={() => { setErr(''); setEdit({ id: null, f: { ...EMPTY_EQ } }); }} data-testid="eq-new"><Plus size={13} style={{ display: 'inline', marginRight: 3 }} />Add Machine</button></>}
    </div>
    <div style={{ overflowX: 'auto', marginTop: 10, background: '#fff' }}>
      <table className="evs-table evd-table" data-testid="eq-table"><thead><tr>{['Asset', 'Machine', 'Department / Location', 'Criticality', 'Status', 'Uptime 30 d', 'Health', 'Next maintenance', 'Calibration', 'Cover', 'Action'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((e) => { const st = equipStatus(db, e); const c = calState(db, e); const nextWo = db.eqWorkOrders.filter((w) => w.equipmentId === e.id && w.status === 'Open').sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)))[0]; const cover = coverOf(db, String(e.id));
          return (<tr key={e.id} data-eq={e.assetNo} style={st === 'Down' ? { background: '#fff5f5' } : e.retired ? { color: '#9e9e9e' } : undefined}>
            <td><b>{e.assetNo}</b></td><td><button type="button" className="evs-link" onClick={() => setProfile(e.id)} data-testid={`eq-open-${e.assetNo}`}>{e.name}</button><div className="evs-sub">{e.make} {e.model} · S/N {e.serialNo}</div></td>
            <td>{e.department}<div className="evs-sub">{e.location} · {e.site}</div></td><td>{e.criticality}</td>
            <td data-testid={`eq-st-${e.assetNo}`}><Badge s={st} />{st === 'Down' ? <div className="evs-sub" style={{ color: '#c62828' }}>{openDowntime(db, String(e.id))?.dtNo}</div> : null}</td>
            <td>{e.retired ? '-' : `${metrics(db, String(e.id), 30).uptime.toFixed(1)}%`}</td><td>{e.retired ? '-' : <Health n={healthScore(db, e)} />}</td>
            <td>{nextWo ? <span style={{ color: String(nextWo.dueDate) < todayStr() ? '#c62828' : undefined }}>{dmy(nextWo.dueDate)}<div className="evs-sub">{nextWo.title}</div></span> : '-'}</td>
            <td><span style={{ color: ['Overdue', 'Failed', 'Never calibrated'].includes(c.state) ? '#c62828' : c.state === 'Due soon' ? '#e65100' : undefined }}>{c.state}</span>{c.nextDue ? <div className="evs-sub">due {dmy(c.nextDue)}</div> : null}</td>
            <td>{cover ? <>{cover.type}<div className="evs-sub">to {dmy(cover.to)}</div></> : <span className="evs-sub">none</span>}</td>
            <td className="whitespace-nowrap">{allowed && !e.retired && <><button type="button" className="inv-act" onClick={() => { setErr(''); setEdit({ id: e.id, f: { name: e.name, category: e.category, department: e.department, modality: e.modality || '', make: e.make, model: e.model, serialNo: e.serialNo, site: e.site || '', location: e.location || '', installDate: e.installDate || '', warrantyUntil: e.warrantyUntil || '', vendor: e.vendor || '', vendorContact: e.vendorContact || '', cost: String(e.cost || ''), criticality: e.criticality, calIntervalDays: String(e.calIntervalDays || 0), calMethod: e.calMethod || '', notes: e.notes || '' } }); }} data-testid={`eq-edit-${e.assetNo}`}>Edit</button>{' '}
              {st !== 'Down' && <button type="button" className="inv-act" style={{ color: '#c62828' }} onClick={() => setDown(String(e.id))} data-testid={`eq-down-${e.assetNo}`}>Breakdown</button>}{' '}</>}
              <button type="button" className="inv-act" onClick={async () => setLabel({ e, url: await assetLabel(e) })} data-testid={`eq-label-${e.assetNo}`}>Label</button>{' '}
              {allowed && (e.retired ? <button type="button" className="inv-act" onClick={() => { try { reactivateEquipment(String(e.id), name); say('ok', `${e.name} returned to service.`); } catch (x) { say('bad', msg(x)); } }} data-testid={`eq-react-${e.assetNo}`}>Reactivate</button>
                : <><button type="button" className="inv-act" onClick={() => { setRetire(e); setWhy(''); }} data-testid={`eq-retire-${e.assetNo}`}>Retire</button>{' '}<button type="button" className="inv-act" style={{ color: '#c62828' }} onClick={() => setDel(e)} data-testid={`eq-del-${e.assetNo}`}>Delete</button></>)}</td></tr>); })}
          {!rows.length && <tr><td colSpan={11} className="evs-none">No machine here.</td></tr>}</tbody></table>
    </div>
    <Toast t={flash} onClose={() => setFlash(null)} />
    {profile && <MachineProfile id={profile} onClose={() => setProfile('')} />}
    {down !== null && <DowntimeForm db={db} preset={down} by={name} onClose={() => setDown(null)} onDone={(t) => { setDown(null); say('ok', t); }} />}
    {label && <ReportViewer dataUrl={label.url} fileName={`${label.e.assetNo}-label.pdf`} title={`Asset label · ${label.e.assetNo}`} onClose={() => setLabel(null)} />}
    {edit && <Modal title={edit.id ? `Edit · ${edit.f.name}` : 'Add Machine'} width={860} onClose={() => setEdit(null)} testid="eq-form">
      <ErrorLine err={err} id="eq-error" />
      <div className="evs-grid3" style={{ gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gap: '4px 18px' }}>
        <Field l="Machine name"><input className={cls} value={edit.f.name} onChange={set('name')} placeholder="e.g. Cobas c311" data-testid="eqf-name" /></Field>
        <Field l="Category"><select className={cls} value={edit.f.category} onChange={set('category')} data-testid="eqf-cat"><option value="">Select</option>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field l="Department"><input className={cls} list="eq-depts" value={edit.f.department} onChange={set('department')} data-testid="eqf-dept" /><datalist id="eq-depts">{depts.map((d) => <option key={d} value={d} />)}</datalist></Field>
        <Field l="Make"><input className={cls} value={edit.f.make} onChange={set('make')} data-testid="eqf-make" /></Field>
        <Field l="Model"><input className={cls} value={edit.f.model} onChange={set('model')} data-testid="eqf-model" /></Field>
        <Field l="Serial number"><input className={cls} value={edit.f.serialNo} onChange={set('serialNo')} data-testid="eqf-serial" /></Field>
        {edit.f.category === 'Imaging' ? <Field l="Modality"><select className={cls} value={edit.f.modality} onChange={set('modality')} data-testid="eqf-modality"><option value="">-</option>{Object.values(MODALITY_PAGES).map((m) => <option key={m.modality}>{m.modality}</option>)}</select></Field> : <span />}
        <Field l="Site / hospital"><input className={cls} value={edit.f.site} onChange={set('site')} data-testid="eqf-site" /></Field>
        <Field l="Location / room"><input className={cls} value={edit.f.location} onChange={set('location')} data-testid="eqf-location" /></Field>
        <Field l="Installed on"><input className={cls} type="date" value={edit.f.installDate} max={todayStr()} onChange={set('installDate')} data-testid="eqf-install" /></Field>
        <Field l="Warranty until"><input className={cls} type="date" value={edit.f.warrantyUntil} onChange={set('warrantyUntil')} data-testid="eqf-warranty" /></Field>
        <Field l="Criticality"><select className={cls} value={edit.f.criticality} onChange={set('criticality')} data-testid="eqf-crit">{CRITICALITY.map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field l="Vendor"><input className={cls} value={edit.f.vendor} onChange={set('vendor')} data-testid="eqf-vendor" /></Field>
        <Field l="Vendor contact"><input className={cls} value={edit.f.vendorContact} onChange={set('vendorContact')} data-testid="eqf-contact" /></Field>
        <Field l="Purchase cost (₹)"><input className={cls} value={edit.f.cost} onChange={set('cost')} inputMode="numeric" data-testid="eqf-cost" /></Field>
        <Field l="Calibration every (days, 0 = none)"><input className={cls} value={edit.f.calIntervalDays} onChange={set('calIntervalDays')} inputMode="numeric" data-testid="eqf-calint" /></Field>
        <Field l="Calibration method"><input className={cls} value={edit.f.calMethod} onChange={set('calMethod')} placeholder="calibrator / phantom / agency" data-testid="eqf-calmethod" /></Field>
        <Field l="Notes"><input className={cls} value={edit.f.notes} onChange={set('notes')} data-testid="eqf-notes" /></Field>
      </div>
      <Buttons onCancel={() => setEdit(null)} onSave={save} id="eqf-save" />
    </Modal>}
    {retire && <Modal title={`Retire ${retire.name}?`} width={480} onClose={() => setRetire(null)} testid="eq-retire-form">
      <p className="evs-sub" style={{ marginBottom: 6 }}>Its open maintenance tasks are cancelled and its plans stopped. The history is kept and it can be reactivated.</p>
      <Field l="Reason"><input className={cls} value={why} onChange={(x) => setWhy(x.target.value)} placeholder="e.g. Condemned, replaced by EQ-2026-0012" data-testid="eq-retire-why" /></Field>
      <Buttons onCancel={() => setRetire(null)} onSave={() => { try { retireEquipment(String(retire.id), why, name); say('ok', `${retire.name} retired.`); setRetire(null); } catch (x) { say('bad', msg(x)); } }} label="Retire" id="eq-retire-save" />
    </Modal>}
    {del && <Modal title={`Delete ${del.name}?`} width={460} onClose={() => setDel(null)} testid="eq-del-confirm">
      <p style={{ marginBottom: 10 }}>Only a machine entered by mistake (no maintenance, calibration, downtime, contract or room) can be deleted. Otherwise retire it.</p>
      <div className="flex justify-end gap-2"><button type="button" className="inv-act" onClick={() => setDel(null)}>Cancel</button><button type="button" className="inv-top" style={{ background: '#c62828' }} onClick={() => { try { deleteEquipment(String(del.id)); say('ok', `${del.name} deleted.`); } catch (x) { say('bad', msg(x)); } setDel(null); }} data-testid="eq-del-yes">Delete</button></div>
    </Modal>}
  </Shell>);
}

// ================================================================== 2. Maintenance Schedule
const EMPTY_PLAN: PlanInput = { equipmentId: '', title: '', frequency: 'Monthly', checklist: '', assignedTo: '', nextDue: todayStr(), active: true };
const EMPTY_CON: ContractInput = { equipmentId: '', type: 'AMC', vendor: '', contractNo: '', from: todayStr(), to: '', cost: '', visitsPerYear: '4', responseHours: '24', contact: '', notes: '' };
const WO_COLOR: Record<string, string> = { Open: '#1565c0', 'In progress': '#5c6bc0', Done: '#2e7d32', Cancelled: '#9e9e9e', Overdue: '#c62828' };
function CompleteDialog({ w, by, onClose, onDone }: { w: Row; by: string; onClose: () => void; onDone: (t: string) => void }) {
  const list = (w.checklist as string[]) || []; const [checks, setChecks] = useState<Record<string, boolean>>({}); const [f, setF] = useState({ remarks: '', parts: '', cost: '', doneAt: nowLocal() }); const [err, setErr] = useState('');
  const save = () => { setErr(''); try { completeWorkOrder(String(w.id), { checks, ...f }, by); onDone(`${w.woNo} done.${w.planId ? ' The next task is scheduled.' : ''}`); } catch (x) { setErr(msg(x)); } };
  return (<Modal title={`Complete ${w.woNo} · ${w.title}`} width={640} onClose={onClose} testid="wo-done-form">
    <ErrorLine err={err} id="wo-error" />
    <div style={{ border: '1px solid #c9d3de', padding: '6px 10px', marginBottom: 8 }} data-testid="wo-checklist">{list.map((c, i) => <label key={c} className="flex items-center gap-2" style={{ padding: '2px 0' }}><input type="checkbox" checked={!!checks[c]} onChange={(x) => setChecks({ ...checks, [c]: x.target.checked })} data-testid={`wo-chk-${i}`} /> {c}</label>)}
      <button type="button" className="inv-act" onClick={() => setChecks(Object.fromEntries(list.map((c) => [c, true])))} data-testid="wo-chk-all">Tick all</button></div>
    <Grid2><Field l="Done at"><input className={cls} type="datetime-local" value={f.doneAt} max={nowLocal()} onChange={(x) => setF({ ...f, doneAt: x.target.value })} data-testid="wo-at" /></Field>
      <Field l="Cost (₹)"><input className={cls} value={f.cost} onChange={(x) => setF({ ...f, cost: x.target.value })} inputMode="numeric" data-testid="wo-cost" /></Field></Grid2>
    <Field l="Parts / consumables used"><input className={cls} value={f.parts} onChange={(x) => setF({ ...f, parts: x.target.value })} data-testid="wo-parts" /></Field>
    <Field l="Remarks"><input className={cls} value={f.remarks} onChange={(x) => setF({ ...f, remarks: x.target.value })} placeholder="Required if a step was not done" data-testid="wo-remarks" /></Field>
    <Buttons onCancel={onClose} onSave={save} label="Complete" id="wo-save" />
  </Modal>);
}
export function MaintenancePage() {
  const db = useDb(); const mounted = useMounted(); const { name, allowed } = useStaff(); useSetup(name);
  const [tab, setTab] = useState<'wo' | 'plans' | 'contracts' | 'calendar'>('wo'); const [tile, setTile] = useState('due'); const [machine, setMachine] = useState(''); const [flash, setFlash] = useState<Flash>(null);
  const [done, setDone] = useState<Row | null>(null); const [cancel, setCancel] = useState<Row | null>(null); const [why, setWhy] = useState(''); const [adhoc, setAdhoc] = useState(false); const [ah, setAh] = useState({ equipmentId: '', title: '', dueDate: todayStr(), checklist: '', assignedTo: '' });
  const [plan, setPlan] = useState<{ id: string | null; f: PlanInput } | null>(null); const [con, setCon] = useState<{ id: string | null; f: ContractInput } | null>(null); const [err, setErr] = useState(''); const [delPlan, setDelPlan] = useState<Row | null>(null); const [delCon, setDelCon] = useState<Row | null>(null);
  if (!mounted) return <div className="py-16 text-center text-sm text-gray-400">Loading...</div>;
  const say: Say = (k, t) => setFlash({ k, t }); const t = todayStr(); const month = t.slice(0, 7);
  const act = (fn: () => void, ok: string) => { try { if (!allowed) throw new DbError('Only diagnostic / biomedical staff can do this.'); fn(); if (ok) say('ok', ok); } catch (x) { say('bad', msg(x)); } };
  const wos = db.eqWorkOrders.filter((w) => !machine || w.equipmentId === machine);
  const wState = (w: Row) => (w.status === 'Open' && String(w.dueDate) < t ? 'Overdue' : String(w.status));
  const TILES: [string, string, (w: Row) => boolean, string][] = [
    ['due', 'Due This Week', (w) => w.status === 'Open' && String(w.dueDate) >= t && String(w.dueDate) <= addDays(t, 7), '#1565c0'], ['overdue', 'Overdue', (w) => wState(w) === 'Overdue', '#c62828'],
    ['progress', 'In Progress', (w) => w.status === 'In progress', '#5c6bc0'], ['done', 'Done This Month', (w) => w.status === 'Done' && String(w.doneAt).slice(0, 7) === month, '#2e7d32'], ['all', 'All Tasks', () => true, '#455a64'],
  ];
  const tl = TILES.find((x) => x[0] === tile);
  const rows = wos.filter((w) => !tl || tl[2](w)).sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)));
  const doneMonth = wos.filter((w) => w.status === 'Done' && String(w.doneAt).slice(0, 7) === month); const compliance = doneMonth.length ? Math.round((doneMonth.filter((w) => w.onTime).length / doneMonth.length) * 100) : 0;
  const pset = (k: keyof PlanInput) => (x: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setPlan((v) => v && ({ ...v, f: { ...v.f, [k]: x.target.value } }));
  const cset = (k: keyof ContractInput) => (x: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setCon((v) => v && ({ ...v, f: { ...v.f, [k]: x.target.value } }));
  // calendar: next 28 days of open tasks and plan occurrences
  const days = Array.from({ length: 28 }, (_, i) => addDays(t, i));
  const occ = (day: string) => { const out: { label: string; color: string }[] = [];
    db.eqWorkOrders.filter((w) => w.status === 'Open' && w.dueDate === day && (!machine || w.equipmentId === machine)).forEach((w) => out.push({ label: `${w.woNo} ${eqName(db, w.equipmentId).split(' · ')[1]}: ${w.title}`, color: '#1565c0' }));
    db.eqPlans.filter((p) => p.active && (!machine || p.equipmentId === machine) && p.frequency !== 'Daily').forEach((p) => { let d = String(p.nextDue); let n = 0; if (db.eqWorkOrders.some((w) => w.planId === p.id && w.status === 'Open')) d = nextByFrequency(d, String(p.frequency)); while (d < day && n++ < 60) d = nextByFrequency(d, String(p.frequency)); if (d === day) out.push({ label: `${eqName(db, p.equipmentId).split(' · ')[1]}: ${p.title}`, color: '#78909c' }); });
    db.eqCalibrations.filter((c) => c.nextDue === day && lastCalibration(db, String(c.equipmentId))?.id === c.id && (!machine || c.equipmentId === machine)).forEach((c) => out.push({ label: `Calibration due: ${eqName(db, c.equipmentId).split(' · ')[1]}`, color: '#ad1457' }));
    db.eqContracts.filter((c) => c.to === day && (!machine || c.equipmentId === machine)).forEach((c) => out.push({ label: `${c.type} ends: ${eqName(db, c.equipmentId).split(' · ')[1]}`, color: '#e68a00' }));
    return out; };
  return (<Shell title="Maintenance Schedule" testid="eq-maintenance" help="Preventive maintenance plans (daily start-up, weekly, monthly, yearly) create work orders automatically 7 days before they are due. Starting a task puts the machine Under maintenance (not bookable); completing it with the checklist schedules the next one. Warranty / AMC / CMC contracts are tracked with renewal alerts.">
    <AlertsStrip db={db} site="" />
    <Tabs tabs={[['wo', 'Work Orders'], ['plans', 'PM Plans'], ['contracts', 'AMC / Warranty'], ['calendar', 'Calendar (4 weeks)']]} tab={tab} setTab={(x) => setTab(x as typeof tab)} prefix="mt" />
    <div className="evd-row flex flex-wrap gap-2 items-center"><span>Machine</span><MachineSelect db={db} value={machine} onChange={setMachine} testid="mt-machine" />
      {tab === 'wo' && <span className="evs-sub">PM compliance this month: <b data-testid="mt-compliance">{doneMonth.length ? `${compliance}%` : '-'}</b> ({doneMonth.filter((w) => w.onTime).length}/{doneMonth.length} on time)</span>}
      {allowed && tab === 'wo' && <button type="button" className="inv-top ml-auto" onClick={() => { setErr(''); setAh({ equipmentId: machine, title: '', dueDate: t, checklist: '', assignedTo: '' }); setAdhoc(true); }} data-testid="wo-new"><Plus size={13} style={{ display: 'inline', marginRight: 3 }} />Ad-hoc Task</button>}
      {allowed && tab === 'plans' && <button type="button" className="inv-top ml-auto" onClick={() => { setErr(''); setPlan({ id: null, f: { ...EMPTY_PLAN, equipmentId: machine } }); }} data-testid="plan-new"><Plus size={13} style={{ display: 'inline', marginRight: 3 }} />Add Plan</button>}
      {allowed && tab === 'contracts' && <button type="button" className="inv-top ml-auto" onClick={() => { setErr(''); setCon({ id: null, f: { ...EMPTY_CON, equipmentId: machine } }); }} data-testid="con-new"><Plus size={13} style={{ display: 'inline', marginRight: 3 }} />Add Contract</button>}</div>
    {tab === 'wo' && <>
      <div className="evd-tiles" style={{ marginTop: 8 }}>{TILES.map(([k, l, f, c]) => <Tile key={k} id={`wo-${k}`} label={l} n={wos.filter(f).length} bg={c} on={tile === k} onClick={() => setTile(tile === k ? '' : k)} />)}</div>
      <table className="evs-table evd-table" style={{ marginTop: 10, background: '#fff' }} data-testid="wo-table"><thead><tr>{['Task', 'Machine', 'Type', 'Due', 'Assigned to', 'Status', 'Done', 'Action'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((w) => { const st = wState(w); return <tr key={w.id} data-wo={w.woNo}><td><b>{w.woNo}</b><div>{w.title}</div><div className="evs-sub">{((w.checklist as string[]) || []).length} steps</div></td><td>{eqName(db, w.equipmentId)}</td><td>{w.type}</td>
          <td style={{ color: st === 'Overdue' ? '#c62828' : undefined, fontWeight: st === 'Overdue' ? 700 : 400 }}>{dmy(w.dueDate)}</td><td>{w.assignedTo}</td><td data-testid={`wo-st-${w.woNo}`}><Badge s={st} c={WO_COLOR[st]} /></td>
          <td>{w.status === 'Done' ? <>{w.doneBy}<div className="evs-sub">{dateTimeOf(w.doneAt)}{w.onTime ? '' : ' · late'}{w.cost ? ` · ${inr(Number(w.cost))}` : ''}</div>{w.missed?.length ? <div style={{ color: '#e65100', fontSize: 11 }}>{w.missed.length} step(s) skipped: {w.remarks}</div> : null}</> : w.status === 'Cancelled' ? <span className="evs-sub">{w.cancelReason}</span> : '-'}</td>
          <td className="whitespace-nowrap">{allowed && w.status === 'Open' && <button type="button" className="inv-top" onClick={() => act(() => startWorkOrder(String(w.id), name), `${w.woNo} started. ${eqName(db, w.equipmentId).split(' · ')[1]} is Under maintenance until it is completed.`)} data-testid={`wo-start-${w.woNo}`}>Start</button>}{' '}
            {allowed && ['Open', 'In progress'].includes(String(w.status)) && <><button type="button" className="inv-top" onClick={() => setDone(w)} data-testid={`wo-done-${w.woNo}`}>Complete</button>{' '}<button type="button" className="inv-act" style={{ color: '#c62828' }} onClick={() => { setCancel(w); setWhy(''); }} data-testid={`wo-cancel-${w.woNo}`}>Skip</button></>}</td></tr>; })}
          {!rows.length && <tr><td colSpan={8} className="evs-none">No task here.</td></tr>}</tbody></table></>}
    {tab === 'plans' && <table className="evs-table evd-table" style={{ background: '#fff' }} data-testid="plan-table"><thead><tr>{['Machine', 'Plan', 'Frequency', 'Checklist', 'Assigned to', 'Next due', 'Last done', 'Status', 'Action'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{db.eqPlans.filter((p) => !machine || p.equipmentId === machine).map((p) => <tr key={p.id} data-plan={p.title}><td>{eqName(db, p.equipmentId)}</td><td><b>{p.title}</b></td><td>{p.frequency}</td><td style={{ maxWidth: 280 }}>{((p.checklist as string[]) || []).join('; ')}</td><td>{p.assignedTo}</td>
        <td>{dmy(p.nextDue)}</td><td>{p.lastDoneAt ? dateTimeOf(p.lastDoneAt) : '-'}</td><td>{p.active ? 'Active' : <span style={{ color: '#9e9e9e' }}>Inactive</span>}</td>
        <td className="whitespace-nowrap">{allowed && <><button type="button" className="inv-act" onClick={() => { setErr(''); setPlan({ id: p.id, f: { equipmentId: p.equipmentId, title: p.title, frequency: p.frequency, checklist: ((p.checklist as string[]) || []).join('\n'), assignedTo: p.assignedTo || '', nextDue: p.nextDue, active: !!p.active } }); }} data-testid={`plan-edit-${p.id}`}>Edit</button>{' '}<button type="button" className="inv-act" style={{ color: '#c62828' }} onClick={() => setDelPlan(p)} data-testid={`plan-del-${p.id}`}>Delete</button></>}</td></tr>)}
        {!db.eqPlans.length && <tr><td colSpan={9} className="evs-none">No plan yet.</td></tr>}</tbody></table>}
    {tab === 'contracts' && <table className="evs-table evd-table" style={{ background: '#fff' }} data-testid="con-table"><thead><tr>{['Machine', 'Type', 'Vendor', 'Contract no.', 'Period', 'Value', 'PM visits / yr', 'Response', 'Status', 'Action'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{db.eqContracts.filter((c) => !machine || c.equipmentId === machine).sort((a, b) => String(a.to).localeCompare(String(b.to))).map((c) => { const cs = contractState(c); return <tr key={c.id} data-con={c.contractNo}><td>{eqName(db, c.equipmentId)}</td><td>{c.type}</td><td>{c.vendor}<div className="evs-sub">{c.contact}</div></td><td>{c.contractNo}</td><td>{dmy(c.from)} – {dmy(c.to)}</td><td>{inr(Number(c.cost))}</td><td>{c.visitsPerYear || '-'}</td><td>{c.responseHours ? `${c.responseHours} h` : '-'}</td>
        <td data-testid={`con-st-${c.contractNo}`}><Badge s={cs} c={{ Active: '#2e7d32', Expiring: '#e68a00', Expired: '#c62828', Upcoming: '#1565c0' }[cs]} /></td>
        <td className="whitespace-nowrap">{allowed && <><button type="button" className="inv-act" onClick={() => { setErr(''); setCon({ id: c.id, f: { equipmentId: c.equipmentId, type: c.type, vendor: c.vendor, contractNo: c.contractNo || '', from: c.from, to: c.to, cost: String(c.cost || ''), visitsPerYear: String(c.visitsPerYear || ''), responseHours: String(c.responseHours || ''), contact: c.contact || '', notes: c.notes || '' } }); }} data-testid={`con-edit-${c.contractNo}`}>Edit</button>{' '}
          {cs !== 'Upcoming' && <button type="button" className="inv-act" onClick={() => { setErr(''); setCon({ id: null, f: { equipmentId: c.equipmentId, type: c.type, vendor: c.vendor, contractNo: '', from: addDays(String(c.to), 1), to: addDays(addDays(String(c.to), 1), 364), cost: String(c.cost || ''), visitsPerYear: String(c.visitsPerYear || ''), responseHours: String(c.responseHours || ''), contact: c.contact || '', notes: `Renewal of ${c.contractNo}` } }); }} data-testid={`con-renew-${c.contractNo}`}>Renew</button>}{' '}
          <button type="button" className="inv-act" style={{ color: '#c62828' }} onClick={() => setDelCon(c)} data-testid={`con-del-${c.contractNo}`}>Delete</button></>}</td></tr>; })}
        {!db.eqContracts.length && <tr><td colSpan={10} className="evs-none">No contract yet.</td></tr>}</tbody></table>}
    {tab === 'calendar' && <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,minmax(0,1fr))', gap: 4 }} data-testid="mt-calendar">
      {days.map((d) => { const items = occ(d); const dt = new Date(`${d}T00:00`); return <div key={d} style={{ background: d === t ? '#eef6fd' : '#fff', border: '1px solid #c9d3de', minHeight: 86, padding: 4, fontSize: 11 }} data-testid={`cal-${d}`}>
        <b>{dt.toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short' })}</b>{items.slice(0, 4).map((it, i) => <div key={i} style={{ borderLeft: `3px solid ${it.color}`, paddingLeft: 3, marginTop: 2 }}>{it.label}</div>)}{items.length > 4 && <div className="evs-sub">+{items.length - 4} more</div>}</div>; })}</div>}
    <Toast t={flash} onClose={() => setFlash(null)} />
    {done && <CompleteDialog w={done} by={name} onClose={() => setDone(null)} onDone={(m) => { setDone(null); say('ok', m); }} />}
    {cancel && <Modal title={`Skip ${cancel.woNo}?`} width={460} onClose={() => setCancel(null)} testid="wo-cancel-form"><p className="evs-sub" style={{ marginBottom: 6 }}>{cancel.planId ? 'The plan moves to its next occurrence.' : ''}</p>
      <Field l="Reason"><input className={cls} value={why} onChange={(x) => setWhy(x.target.value)} data-testid="wo-cancel-why" /></Field>
      <Buttons onCancel={() => setCancel(null)} onSave={() => act(() => { cancelWorkOrder(String(cancel.id), why, name); setCancel(null); }, `${cancel.woNo} skipped.`)} label="Skip task" id="wo-cancel-save" /></Modal>}
    {adhoc && <Modal title="Ad-hoc Maintenance Task" width={600} onClose={() => setAdhoc(false)} testid="wo-form"><ErrorLine err={err} id="wo-form-error" />
      <Field l="Machine"><MachineSelect db={db} value={ah.equipmentId} onChange={(v) => setAh({ ...ah, equipmentId: v })} testid="woa-machine" /></Field>
      <Grid2><Field l="Task"><input className={cls} value={ah.title} onChange={(x) => setAh({ ...ah, title: x.target.value })} data-testid="woa-title" /></Field><Field l="Due"><input className={cls} type="date" value={ah.dueDate} onChange={(x) => setAh({ ...ah, dueDate: x.target.value })} data-testid="woa-due" /></Field></Grid2>
      <Field l="Assigned to"><input className={cls} value={ah.assignedTo} onChange={(x) => setAh({ ...ah, assignedTo: x.target.value })} data-testid="woa-assigned" /></Field>
      <Field l="Steps (one per line)"><textarea className={cls} rows={3} value={ah.checklist} onChange={(x) => setAh({ ...ah, checklist: x.target.value })} style={{ width: '100%', border: '1px solid #b9c4d1', padding: '4px 8px' }} data-testid="woa-steps" /></Field>
      <Buttons onCancel={() => setAdhoc(false)} onSave={() => { setErr(''); try { if (!allowed) throw new DbError('Only diagnostic / biomedical staff can do this.'); const w = createWorkOrder(ah, name); setAdhoc(false); say('ok', `${w.woNo} created.`); } catch (x) { setErr(msg(x)); } }} label="Create" id="woa-save" /></Modal>}
    {plan && <Modal title={plan.id ? 'Edit PM Plan' : 'Add PM Plan'} width={640} onClose={() => setPlan(null)} testid="plan-form"><ErrorLine err={err} id="plan-error" />
      <Field l="Machine"><MachineSelect db={db} value={plan.f.equipmentId} onChange={(v) => setPlan({ ...plan, f: { ...plan.f, equipmentId: v } })} testid="plan-machine" /></Field>
      <Grid2><Field l="Plan"><input className={cls} value={plan.f.title} onChange={pset('title')} placeholder="e.g. Weekly probe cleaning" data-testid="plan-title" /></Field>
        <Field l="Frequency"><select className={cls} value={plan.f.frequency} onChange={pset('frequency')} data-testid="plan-freq">{FREQUENCIES.map((x) => <option key={x}>{x}</option>)}</select></Field>
        <Field l="Next due"><input className={cls} type="date" value={plan.f.nextDue} onChange={pset('nextDue')} data-testid="plan-due" /></Field>
        <Field l="Assigned to"><input className={cls} value={plan.f.assignedTo} onChange={pset('assignedTo')} data-testid="plan-assigned" /></Field></Grid2>
      <Field l="Checklist (one step per line)"><textarea className={cls} rows={5} value={plan.f.checklist} onChange={pset('checklist')} style={{ width: '100%', border: '1px solid #b9c4d1', padding: '4px 8px' }} data-testid="plan-steps" /></Field>
      <label className="flex items-center gap-2"><input type="checkbox" checked={plan.f.active} onChange={(x) => setPlan({ ...plan, f: { ...plan.f, active: x.target.checked } })} data-testid="plan-active" /> Active</label>
      <Buttons onCancel={() => setPlan(null)} onSave={() => { setErr(''); try { if (!allowed) throw new DbError('Only diagnostic / biomedical staff can do this.'); const isNew = !plan.id; savePlan(plan.id, plan.f, name); setPlan(null); say('ok', `Plan ${isNew ? 'added' : 'saved'}. Tasks are raised 7 days before they are due.`); } catch (x) { setErr(msg(x)); } }} id="plan-save" /></Modal>}
    {con && <Modal title={con.id ? 'Edit Contract' : 'Add Contract'} width={720} onClose={() => setCon(null)} testid="con-form"><ErrorLine err={err} id="con-error" />
      <Field l="Machine"><MachineSelect db={db} value={con.f.equipmentId} onChange={(v) => setCon({ ...con, f: { ...con.f, equipmentId: v } })} testid="con-machine" /></Field>
      <div className="evs-grid3" style={{ gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gap: '4px 18px' }}>
        <Field l="Type"><select className={cls} value={con.f.type} onChange={cset('type')} data-testid="con-type">{CONTRACT_TYPES.map((x) => <option key={x}>{x}</option>)}</select></Field>
        <Field l="Vendor"><input className={cls} value={con.f.vendor} onChange={cset('vendor')} data-testid="con-vendor" /></Field>
        <Field l="Contract no."><input className={cls} value={con.f.contractNo} onChange={cset('contractNo')} data-testid="con-no" /></Field>
        <Field l="From"><input className={cls} type="date" value={con.f.from} onChange={cset('from')} data-testid="con-from" /></Field>
        <Field l="To"><input className={cls} type="date" value={con.f.to} onChange={cset('to')} data-testid="con-to" /></Field>
        <Field l="Value (₹)"><input className={cls} value={con.f.cost} onChange={cset('cost')} inputMode="numeric" data-testid="con-cost" /></Field>
        <Field l="PM visits / year"><input className={cls} value={con.f.visitsPerYear} onChange={cset('visitsPerYear')} inputMode="numeric" data-testid="con-visits" /></Field>
        <Field l="Response time (h)"><input className={cls} value={con.f.responseHours} onChange={cset('responseHours')} inputMode="numeric" data-testid="con-resp" /></Field>
        <Field l="Service contact"><input className={cls} value={con.f.contact} onChange={cset('contact')} data-testid="con-contact" /></Field></div>
      <Field l="Notes"><input className={cls} value={con.f.notes} onChange={cset('notes')} data-testid="con-notes" /></Field>
      <Buttons onCancel={() => setCon(null)} onSave={() => { setErr(''); try { if (!allowed) throw new DbError('Only diagnostic / biomedical staff can do this.'); const isNew = !con.id; saveContract(con.id, con.f, name); setCon(null); say('ok', `Contract ${isNew ? 'added' : 'saved'}.`); } catch (x) { setErr(msg(x)); } }} id="con-save" /></Modal>}
    {delPlan && <Modal title={`Delete plan "${delPlan.title}"?`} width={460} onClose={() => setDelPlan(null)} testid="plan-del-confirm"><p style={{ marginBottom: 10 }}>Plans with completed tasks are kept for the history; make them inactive instead.</p>
      <div className="flex justify-end gap-2"><button type="button" className="inv-act" onClick={() => setDelPlan(null)}>Cancel</button><button type="button" className="inv-top" style={{ background: '#c62828' }} onClick={() => { act(() => deletePlan(String(delPlan.id)), 'Plan deleted.'); setDelPlan(null); }} data-testid="plan-del-yes">Delete</button></div></Modal>}
    {delCon && <Modal title={`Delete contract ${delCon.contractNo || ''}?`} width={440} onClose={() => setDelCon(null)} testid="con-del-confirm">
      <div className="flex justify-end gap-2"><button type="button" className="inv-act" onClick={() => setDelCon(null)}>Cancel</button><button type="button" className="inv-top" style={{ background: '#c62828' }} onClick={() => { act(() => deleteContract(String(delCon.id)), 'Contract deleted.'); setDelCon(null); }} data-testid="con-del-yes">Delete</button></div></Modal>}
  </Shell>);
}

// ================================================================== 3. Calibration
const CAL_COLOR: Record<string, string> = { Valid: '#2e7d32', 'Due soon': '#e68a00', Overdue: '#c62828', Failed: '#b71c1c', 'Never calibrated': '#ad1457', 'Not required': '#9e9e9e' };
function CalibrationForm({ db, equipmentId, edit, by, onClose, onDone }: { db: Db; equipmentId: string; edit: Row | null; by: string; onClose: () => void; onDone: (t: string) => void }) {
  const e0 = db.equipment.find((x) => x.id === (edit?.equipmentId || equipmentId));
  const [f, setF] = useState({ equipmentId: String(edit?.equipmentId || equipmentId || ''), date: String(edit?.date || todayStr()), doneBy: String(edit?.doneBy || ''), agency: String(edit?.agency || ''), certificateNo: String(edit?.certificateNo || ''), standardUsed: String(edit?.standardUsed || e0?.calMethod || ''), result: String(edit?.result || 'Pass'), nextDue: String(edit?.nextDue || (e0 ? addDays(todayStr(), Number(e0.calIntervalDays || 365)) : '')), remarks: String(edit?.remarks || '') });
  const [file, setFile] = useState<{ name: string; type: string; size: number; data: string } | null>(null); const [err, setErr] = useState('');
  const e = db.equipment.find((x) => x.id === f.equipmentId);
  const setMachine = (v: string) => { const m = db.equipment.find((x) => x.id === v); setF({ ...f, equipmentId: v, standardUsed: m?.calMethod || '', nextDue: m ? addDays(f.date, Number(m.calIntervalDays || 365)) : '' }); };
  const pick = (x?: File) => { if (!x) return; const r = new FileReader(); r.onload = () => setFile({ name: x.name, type: x.type, size: x.size, data: String(r.result) }); r.readAsDataURL(x); };
  const save = () => { setErr(''); try { const c = saveCalibration(edit ? String(edit.id) : null, { ...f, fileName: file?.name || '', fileType: file?.type || '', fileSize: file?.size || 0, fileData: file?.data || '' }, by); onDone(c.result === 'Pass' ? `${e?.name}: calibration recorded, valid until ${dmy(c.nextDue)}.` : `${e?.name}: calibration FAILED. The machine is blocked; review the affected reports.`); } catch (x) { setErr(msg(x)); } };
  return (<Modal title={edit ? `Edit Calibration · ${edit.certificateNo}` : 'Record Calibration'} width={700} onClose={onClose} testid="cal-form"><ErrorLine err={err} id="cal-error" />
    <Field l="Machine"><MachineSelect db={db} value={f.equipmentId} onChange={setMachine} testid="cal-machine" filter={(x) => Number(x.calIntervalDays) > 0} /></Field>
    {e && <p className="evs-sub" style={{ marginBottom: 4 }}>Every {e.calIntervalDays} days · method: {e.calMethod}</p>}
    <div className="evs-grid3" style={{ gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gap: '4px 18px' }}>
      <Field l="Date"><input className={cls} type="date" value={f.date} max={todayStr()} onChange={(x) => setF({ ...f, date: x.target.value, nextDue: e ? addDays(x.target.value, Number(e.calIntervalDays || 365)) : f.nextDue })} data-testid="cal-date" /></Field>
      <Field l="Done by"><input className={cls} value={f.doneBy} onChange={(x) => setF({ ...f, doneBy: x.target.value })} placeholder="Engineer / technician" data-testid="cal-by" /></Field>
      <Field l="Agency"><input className={cls} value={f.agency} onChange={(x) => setF({ ...f, agency: x.target.value })} placeholder="NABL lab / vendor / in-house" data-testid="cal-agency" /></Field>
      <Field l="Certificate no."><input className={cls} value={f.certificateNo} onChange={(x) => setF({ ...f, certificateNo: x.target.value })} data-testid="cal-cert" /></Field>
      <Field l="Standard / calibrator used"><input className={cls} value={f.standardUsed} onChange={(x) => setF({ ...f, standardUsed: x.target.value })} data-testid="cal-std" /></Field>
      <Field l="Result"><select className={cls} value={f.result} onChange={(x) => setF({ ...f, result: x.target.value })} data-testid="cal-result"><option>Pass</option><option>Fail</option></select></Field>
      {f.result === 'Pass' ? <Field l="Next due"><input className={cls} type="date" value={f.nextDue} onChange={(x) => setF({ ...f, nextDue: x.target.value })} data-testid="cal-next" /></Field> : <span />}</div>
    <Field l="Remarks"><input className={cls} value={f.remarks} onChange={(x) => setF({ ...f, remarks: x.target.value })} placeholder={f.result === 'Fail' ? 'What failed (required)' : ''} data-testid="cal-remarks" /></Field>
    <div className="evs-f"><span>Certificate</span><div><input type="file" accept=".pdf,.png,.jpg,.jpeg" onChange={(x) => pick(x.target.files?.[0])} data-testid="cal-file" /> <span className="evs-sub">{file ? file.name : edit?.fileName ? `kept: ${edit.fileName}` : 'PDF/PNG/JPG up to 600 KB'}</span></div></div>
    <Buttons onCancel={onClose} onSave={save} id="cal-save" />
  </Modal>);
}
function ImpactDialog({ cal, by, onClose, onDone }: { cal: Row; by: string; onClose: () => void; onDone: (t: string) => void }) {
  const db = useDb(); const c = db.eqCalibrations.find((x) => x.id === cal.id) || cal; const list = affectedReports(db, c); const [f, setF] = useState({ decision: '', note: '' }); const [err, setErr] = useState('');
  return (<Modal title={`Failed calibration impact · ${eqName(db, c.equipmentId)}`} width={820} onClose={onClose} testid="impact-form">
    <p style={{ marginBottom: 6 }}>Calibration <b>{c.certificateNo}</b> on {dmy(c.date)} FAILED: {c.remarks}. Tests run on this machine since its last passed calibration may be wrong.</p>
    <table className="evs-table" style={{ width: '100%', marginBottom: 8 }} data-testid="impact-list"><thead><tr><th>Done</th><th>Request</th><th>Patient</th><th>Test</th><th>Status</th><th /></tr></thead>
      <tbody>{list.map((o) => <tr key={o.id}><td>{dateTimeOf(o.processingAt)}</td><td>{o.requestNo}</td><td>{fullName(patientOf(db, o.patientId))}</td><td>{o.testName}</td><td>{o.status}{o.reportDispatchedAt ? ' · released' : ''}</td>
        <td>{o.reportDispatchedAt ? <Link href="/diagnostics/results/released" className="evs-link">Amend</Link> : <Link href={`/diagnostics/investigation/${o.category === 'Radiology' ? 'radiology' : 'laboratory'}?q=${encodeURIComponent(String(o.requestNo))}`} className="evs-link">Open</Link>}</td></tr>)}
        {!list.length && <tr><td colSpan={6} className="evs-none">No test recorded on this machine in that period.</td></tr>}</tbody></table>
    {c.impactReview ? <p style={{ background: '#e8f5e9', border: '1px solid #b9dfbb', padding: '5px 8px' }} data-testid="impact-done"><b>{c.impactReview.decision}</b> · {c.impactReview.note} · {c.impactReview.by}, {dateTimeOf(c.impactReview.at)}</p> : <>
      <ErrorLine err={err} id="impact-error" />
      <Grid2><Field l="Decision"><select className={cls} value={f.decision} onChange={(x) => setF({ ...f, decision: x.target.value })} data-testid="impact-decision"><option value="">Select</option>{IMPACT_DECISIONS.map((x) => <option key={x}>{x}</option>)}</select></Field>
        <Field l="Explanation"><input className={cls} value={f.note} onChange={(x) => setF({ ...f, note: x.target.value })} placeholder="e.g. QC in range on all runs; bias < 2%" data-testid="impact-note" /></Field></Grid2>
      <Buttons onCancel={onClose} onSave={() => { setErr(''); try { reviewImpact(String(c.id), f, by); onDone('Impact review recorded.'); } catch (x) { setErr(msg(x)); } }} label="Record decision" id="impact-save" /></>}
  </Modal>);
}
export function CalibrationPage() {
  const db = useDb(); const mounted = useMounted(); const { name, allowed } = useStaff(); useSetup(name);
  const [tile, setTile] = useState(''); const [q, setQ] = useState(''); const [form, setForm] = useState<{ eq: string; edit: Row | null } | null>(null); const [hist, setHist] = useState(''); const [impact, setImpact] = useState<Row | null>(null);
  const [viewing, setViewing] = useState<Row | null>(null); const [del, setDel] = useState<Row | null>(null); const [why, setWhy] = useState(''); const [flash, setFlash] = useState<Flash>(null);
  if (!mounted) return <div className="py-16 text-center text-sm text-gray-400">Loading...</div>;
  const say: Say = (k, t) => setFlash({ k, t });
  const all = db.equipment.filter((e) => !e.retired);
  const states = ['Overdue', 'Failed', 'Never calibrated', 'Due soon', 'Valid', 'Not required'];
  const rows = all.filter((e) => (!tile || calState(db, e).state === tile) && (!q.trim() || [e.assetNo, e.name, e.make, e.model].some((v) => String(v || '').toLowerCase().includes(q.trim().toLowerCase()))))
    .sort((a, b) => states.indexOf(calState(db, a).state) - states.indexOf(calState(db, b).state) || String(calState(db, a).nextDue).localeCompare(String(calState(db, b).nextDue)));
  const pendingReview = db.eqCalibrations.filter((c) => c.result === 'Fail' && !c.impactReview);
  return (<Shell title="Calibration" testid="eq-calibration" help="Every machine with a calibration interval needs a valid calibration. Record each calibration with its certificate. An overdue, never-done or failed calibration blocks the machine (and its radiology room). A failed calibration lists the tests run since the last passed one, for a documented impact review.">
    {pendingReview.length > 0 && <div style={{ background: '#fdecea', border: '1px solid #f5c2c0', padding: '6px 10px', marginBottom: 8 }} data-testid="cal-review-due"><b style={{ color: '#b71c1c' }}>Impact review pending:</b>{' '}
      {pendingReview.map((c) => <button key={c.id} type="button" className="evs-link" style={{ marginRight: 10 }} onClick={() => setImpact(c)}>{eqName(db, c.equipmentId)} ({c.certificateNo}, {affectedReports(db, c).length} tests)</button>)}</div>}
    <div className="evd-tiles">{states.map((st) => <Tile key={st} id={`cal-${st.replace(/\s+/g, '-').toLowerCase()}`} label={st} n={all.filter((e) => calState(db, e).state === st).length} bg={CAL_COLOR[st]} on={tile === st} onClick={() => setTile(tile === st ? '' : st)} />)}</div>
    <div className="evd-row flex flex-wrap gap-2 items-center" style={{ marginTop: 10 }}><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Asset no., machine" style={{ width: 230 }} data-testid="cal-q" />
      {allowed && <button type="button" className="inv-top ml-auto" onClick={() => setForm({ eq: '', edit: null })} data-testid="cal-new"><Plus size={13} style={{ display: 'inline', marginRight: 3 }} />Record Calibration</button>}</div>
    <table className="evs-table evd-table" style={{ marginTop: 10, background: '#fff' }} data-testid="cal-table"><thead><tr>{['Machine', 'Department', 'Interval', 'Last calibration', 'Result', 'Next due', 'Status', 'Certificate', 'Action'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{rows.map((e) => { const c = calState(db, e); const last = c.last; return <tr key={e.id} data-cal={e.assetNo}><td><b>{e.assetNo}</b> {e.name}<div className="evs-sub">{e.make} {e.model}</div></td><td>{e.department}</td><td>{e.calIntervalDays ? `${e.calIntervalDays} d` : '-'}</td>
        <td>{last ? <>{dmy(last.date)}<div className="evs-sub">{last.doneBy}{last.agency ? `, ${last.agency}` : ''}</div></> : '-'}</td><td>{last ? <b style={{ color: last.result === 'Pass' ? '#2e7d32' : '#c62828' }}>{last.result}</b> : '-'}</td>
        <td>{c.nextDue ? dmy(c.nextDue) : '-'}</td><td data-testid={`cal-st-${e.assetNo}`}><Badge s={c.state} c={CAL_COLOR[c.state]} /></td>
        <td>{last ? <>{last.certificateNo}{last.fileData ? <> <button type="button" className="evs-link" onClick={() => setViewing(last)} data-testid={`cal-view-${e.assetNo}`}>view</button></> : null}</> : '-'}</td>
        <td className="whitespace-nowrap">{allowed && Number(e.calIntervalDays) > 0 && <button type="button" className="inv-top" onClick={() => setForm({ eq: String(e.id), edit: null })} data-testid={`cal-rec-${e.assetNo}`}>Record</button>}{' '}
          <button type="button" className="inv-act" onClick={() => setHist(String(e.id))} data-testid={`cal-hist-${e.assetNo}`}>History</button>{' '}
          {last?.result === 'Fail' && <button type="button" className="inv-act" style={{ color: '#c62828' }} onClick={() => setImpact(last)} data-testid={`cal-impact-${e.assetNo}`}>Impact</button>}</td></tr>; })}
        {!rows.length && <tr><td colSpan={9} className="evs-none">No machine here.</td></tr>}</tbody></table>
    <Toast t={flash} onClose={() => setFlash(null)} />
    {form && <CalibrationForm db={db} equipmentId={form.eq} edit={form.edit} by={name} onClose={() => setForm(null)} onDone={(m) => { setForm(null); say('ok', m); }} />}
    {impact && <ImpactDialog cal={impact} by={name} onClose={() => setImpact(null)} onDone={(m) => { setImpact(null); say('ok', m); }} />}
    {viewing && <ReportViewer dataUrl={String(viewing.fileData)} fileName={String(viewing.fileName || 'certificate.pdf')} title={`Certificate ${viewing.certificateNo}`} onClose={() => setViewing(null)} />}
    {hist && <Modal title={`Calibration history · ${eqName(db, hist)}`} width={860} onClose={() => setHist('')} testid="cal-history">
      <table className="evs-table" style={{ width: '100%' }}><thead><tr>{['Date', 'Certificate', 'Done by', 'Standard', 'Result', 'Next due', 'Remarks', 'Recorded', ''].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{db.eqCalibrations.filter((c) => c.equipmentId === hist).sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.createdAt).localeCompare(String(a.createdAt))).map((c) => <tr key={c.id} data-calrec={c.certificateNo}><td>{dmy(c.date)}</td><td>{c.certificateNo}</td><td>{c.doneBy}<div className="evs-sub">{c.agency}</div></td><td>{c.standardUsed}</td>
          <td><b style={{ color: c.result === 'Pass' ? '#2e7d32' : '#c62828' }}>{c.result}</b>{c.impactReview ? <div className="evs-sub">{c.impactReview.decision}</div> : null}</td><td>{dmy(c.nextDue)}</td><td>{c.remarks}{(c.editLog as Row[] | undefined)?.length ? <div className="evs-sub">edited {(c.editLog as Row[]).length}×</div> : null}</td><td>{c.recordedBy}</td>
          <td className="whitespace-nowrap">{c.fileData && <button type="button" className="inv-act" onClick={() => setViewing(c)}>Certificate</button>}{allowed && <> <button type="button" className="inv-act" onClick={() => { setHist(''); setForm({ eq: String(c.equipmentId), edit: c }); }} data-testid={`calrec-edit-${c.certificateNo}`}>Edit</button>{lastCalibration(db, hist)?.id === c.id && <> <button type="button" className="inv-act" style={{ color: '#c62828' }} onClick={() => { setDel(c); setWhy(''); }} data-testid={`calrec-del-${c.certificateNo}`}>Delete</button></>}</>}</td></tr>)}</tbody></table>
    </Modal>}
    {del && <Modal title={`Delete calibration ${del.certificateNo}?`} width={460} onClose={() => setDel(null)} testid="calrec-del-confirm"><Field l="Reason"><input className={cls} value={why} onChange={(x) => setWhy(x.target.value)} data-testid="calrec-del-why" /></Field>
      <Buttons onCancel={() => setDel(null)} onSave={() => { try { deleteCalibration(String(del.id), why, name); say('ok', 'Calibration record deleted (kept in the machine audit log).'); setDel(null); } catch (x) { say('bad', msg(x)); } }} label="Delete" id="calrec-del-yes" /></Modal>}
  </Shell>);
}

// ================================================================== 4. Downtime Log
const DT_COLOR: Record<string, string> = { Reported: '#c62828', Assigned: '#e65100', 'Under repair': '#6a1b9a', 'Waiting for parts': '#8d6e63', Resolved: '#2e7d32' };
export function DowntimePage() {
  const db = useDb(); const mounted = useMounted(); const { name, allowed } = useStaff(); useSetup(name);
  const [tab, setTab] = useState<'log' | 'report'>('log'); const [tile, setTile] = useState('open'); const [machine, setMachine] = useState(''); const [days, setDays] = useState(90); const [flash, setFlash] = useState<Flash>(null);
  const [add, setAdd] = useState(false); const [upd, setUpd] = useState<Row | null>(null); const [u, setU] = useState({ status: 'Assigned', assignedTo: '', vendorTicket: '', note: '' });
  const [res, setRes] = useState<Row | null>(null); const [r, setR] = useState({ resolvedAt: nowLocal(), rootCause: '', action: '', cost: '', postCheck: false });
  const [ed, setEd] = useState<Row | null>(null); const [e2, setE2] = useState({ severity: '', problem: '', startedAt: '' }); const [del, setDel] = useState<Row | null>(null); const [why, setWhy] = useState(''); const [err, setErr] = useState(''); const [steps, setSteps] = useState<Row | null>(null);
  const fleet = useMemo(() => db.equipment.filter((e) => !e.retired), [db.equipment]);
  if (!mounted) return <div className="py-16 text-center text-sm text-gray-400">Loading...</div>;
  const say: Say = (k, t) => setFlash({ k, t }); const month = todayStr().slice(0, 7);
  const act = (fn: () => void, ok: string) => { try { if (!allowed) throw new DbError('Only diagnostic / biomedical staff can do this.'); fn(); if (ok) say('ok', ok); } catch (x) { say('bad', msg(x)); } };
  const list = db.eqDowntimes.filter((d) => !machine || d.equipmentId === machine);
  const m30 = fleet.map((e) => metrics(db, String(e.id), 30)); const fleetUp = m30.length ? m30.reduce((a, m) => a + m.uptime, 0) / m30.length : 100;
  const res30 = db.eqDowntimes.filter((d) => d.status === 'Resolved' && Date.parse(String(d.resolvedAt)) >= Date.now() - 30 * 86400000); const mttr = res30.length ? Math.round(res30.reduce((a, d) => a + Number(d.minutes || 0), 0) / res30.length) : 0;
  const TILES: [string, string, (d: Row) => boolean, string][] = [
    ['open', 'Down Now', (d) => d.status !== 'Resolved', '#c62828'], ['parts', 'Waiting for Parts', (d) => d.status === 'Waiting for parts', '#8d6e63'], ['critical', 'Critical Stopped', (d) => d.status !== 'Resolved' && d.severity === SEVERITIES[0], '#b71c1c'],
    ['month', 'Resolved This Month', (d) => d.status === 'Resolved' && String(d.resolvedAt).slice(0, 7) === month, '#2e7d32'], ['all', 'All', () => true, '#455a64'],
  ];
  const tl = TILES.find((x) => x[0] === tile);
  const rows = list.filter((d) => !tl || tl[2](d)).sort((a, b) => Number(a.status === 'Resolved') - Number(b.status === 'Resolved') || String(b.startedAt).localeCompare(String(a.startedAt)));
  const live = (d: Row) => Math.round(((d.resolvedAt ? Date.parse(String(d.resolvedAt)) : Date.now()) - Date.parse(String(d.startedAt))) / 60000);
  return (<Shell title="Downtime Log" testid="eq-downtime" help="Every breakdown from report to repair: Reported → Assigned → Under repair / Waiting for parts → Resolved, with the time and person at each step. While a machine is down its radiology room takes no booking or scan; Move bookings shifts its patients to the first free slot in another room of the same modality. Reliability figures (uptime, MTTR, MTBF, cost) come from this log.">
    <AlertsStrip db={db} site="" />
    <Tabs tabs={[['log', 'Breakdowns'], ['report', 'Reliability Report']]} tab={tab} setTab={(x) => setTab(x as typeof tab)} prefix="dt" />
    {tab === 'log' && <>
      <div className="evd-tiles">{TILES.map(([k, l, f, c]) => <Tile key={k} id={`dt-${k}`} label={l} n={list.filter(f).length} bg={c} on={tile === k} onClick={() => setTile(tile === k ? '' : k)} />)}
        <div className="evd-tile" style={{ background: '#455a64', color: '#fff', width: 150 }} data-testid="dt-mttr">MTTR (30 days)<br /><b style={{ fontSize: 15 }}>{mttr ? dur(mttr) : '-'}</b></div>
        <div className="evd-tile" style={{ background: '#1565c0', color: '#fff', width: 150 }} data-testid="dt-uptime">Fleet uptime (30 d)<br /><b style={{ fontSize: 15 }}>{fleetUp.toFixed(1)}%</b></div></div>
      <div className="evd-row flex flex-wrap gap-2 items-center" style={{ marginTop: 10 }}><span>Machine</span><MachineSelect db={db} value={machine} onChange={setMachine} testid="dt-filter-machine" />
        {allowed && <button type="button" className="inv-top ml-auto" style={{ background: '#c62828' }} onClick={() => setAdd(true)} data-testid="dt-new"><Wrench size={12} style={{ display: 'inline', marginRight: 3 }} />Report Breakdown</button>}</div>
      <table className="evs-table evd-table" style={{ marginTop: 10, background: '#fff' }} data-testid="dt-table"><thead><tr>{['Log', 'Machine', 'Severity', 'Problem', 'Stopped', 'Downtime', 'Handled by', 'Status', 'Impact', 'Action'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((d) => { const b = d.status !== 'Resolved' ? bookingsOn(db, String(d.equipmentId)) : []; return <tr key={d.id} data-dt={d.dtNo} style={d.status !== 'Resolved' ? { background: '#fff8f7' } : undefined}>
          <td><b>{d.dtNo}</b></td><td>{eqName(db, d.equipmentId)}</td><td style={{ color: d.severity === SEVERITIES[0] ? '#c62828' : undefined }}>{d.severity}</td><td style={{ maxWidth: 240 }}>{d.problem}{d.rootCause ? <div className="evs-sub">cause: {d.rootCause} · {d.action}</div> : null}</td>
          <td>{dateTimeOf(d.startedAt)}<div className="evs-sub">by {d.reportedBy}</div></td><td style={{ fontWeight: d.status !== 'Resolved' ? 700 : 400 }}>{dur(live(d))}{d.cost ? <div className="evs-sub">{inr(Number(d.cost))}</div> : null}</td>
          <td>{d.assignedTo || '-'}{d.vendorTicket ? <div className="evs-sub">ticket {d.vendorTicket}</div> : null}</td><td data-testid={`dt-st-${d.dtNo}`}><Badge s={String(d.status)} c={DT_COLOR[String(d.status)]} /></td>
          <td data-testid={`dt-impact-${d.dtNo}`}>{d.status === 'Resolved' ? '-' : b.length ? <span style={{ color: '#c62828' }}>{b.length} booking{b.length === 1 ? '' : 's'}</span> : <span className="evs-sub">none</span>}</td>
          <td className="whitespace-nowrap">{allowed && d.status !== 'Resolved' && <><button type="button" className="inv-act" onClick={() => { setErr(''); setU({ status: d.status === 'Reported' ? 'Assigned' : String(d.status), assignedTo: String(d.assignedTo || ''), vendorTicket: String(d.vendorTicket || ''), note: '' }); setUpd(d); }} data-testid={`dt-upd-${d.dtNo}`}>Update</button>{' '}
            <button type="button" className="inv-top" onClick={() => { setErr(''); setR({ resolvedAt: nowLocal(), rootCause: '', action: '', cost: '', postCheck: false }); setRes(d); }} data-testid={`dt-res-${d.dtNo}`}>Resolve</button>{' '}
            {b.length > 0 && <button type="button" className="inv-act" style={{ color: '#c62828' }} onClick={() => act(() => { const x = moveBookings(String(d.equipmentId), name); if (!x.moved.length && x.failed.length) throw new DbError(`Could not move: ${x.failed.join('; ')}`); say('ok', `Moved ${x.moved.length}: ${x.moved.join('; ')}${x.failed.length ? `. Not moved: ${x.failed.join('; ')}` : ''}`); }, '')} data-testid={`dt-move-${d.dtNo}`}>Move bookings</button>}{' '}
            <button type="button" className="inv-act" onClick={() => { setErr(''); setE2({ severity: String(d.severity), problem: String(d.problem), startedAt: toLocal(d.startedAt) }); setEd(d); }} data-testid={`dt-edit-${d.dtNo}`}>Edit</button>{' '}
            {d.status === 'Reported' && <button type="button" className="inv-act" style={{ color: '#c62828' }} onClick={() => { setDel(d); setWhy(''); }} data-testid={`dt-del-${d.dtNo}`}>Delete</button>}</>}
            {' '}<button type="button" className="inv-act" onClick={() => setSteps(d)} data-testid={`dt-steps-${d.dtNo}`}>Timeline</button></td></tr>; })}
          {!rows.length && <tr><td colSpan={10} className="evs-none">No breakdown here.</td></tr>}</tbody></table></>}
    {tab === 'report' && <>
      <div className="evd-row flex gap-2 items-center"><span>Period</span><select value={days} onChange={(e) => setDays(Number(e.target.value))} data-testid="rel-days"><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option><option value={365}>Last 12 months</option></select>
        <span className="evs-sub">Uptime = time not down ÷ period · MTTR = average repair time · MTBF = average running time between breakdowns</span></div>
      <table className="evs-table evd-table" style={{ marginTop: 8, background: '#fff' }} data-testid="rel-table"><thead><tr>{['Machine', 'Criticality', 'Uptime', 'Downtime', 'Breakdowns', 'MTTR', 'MTBF', 'PM on time', 'Cost', 'Health', 'Advice'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{fleet.map((e) => ({ e, m: metrics(db, String(e.id), days), h: healthScore(db, e) })).sort((a, b) => a.m.uptime - b.m.uptime || a.h - b.h).map(({ e, m, h }) => <tr key={e.id} data-rel={e.assetNo}>
          <td><b>{e.assetNo}</b> {e.name}</td><td>{e.criticality}</td><td style={{ color: m.uptime < 98 ? '#c62828' : '#2e7d32', fontWeight: 700 }}>{m.uptime.toFixed(2)}%</td><td>{m.downMinutes ? dur(m.downMinutes) : '-'}</td><td>{m.failures}</td><td>{m.mttr ? dur(m.mttr) : '-'}</td><td>{m.mtbf ? dur(m.mtbf) : '-'}</td>
          <td>{m.pmDone ? `${m.pmOnTime}/${m.pmDone}` : '-'}</td><td>{inr(m.cost)}</td><td><Health n={h} /></td>
          <td style={{ fontSize: 11.5 }}>{h < 60 ? <b style={{ color: '#c62828' }}>Repair-or-replace review</b> : m.failures >= 3 ? <span style={{ color: '#e65100' }}>Root-cause analysis (repeat failures)</span> : m.uptime < 98 ? 'Check service response / spares' : <span className="evs-sub">OK</span>}</td></tr>)}</tbody></table></>}
    <Toast t={flash} onClose={() => setFlash(null)} />
    {add && <DowntimeForm db={db} by={name} onClose={() => setAdd(false)} onDone={(t) => { setAdd(false); say('ok', t); }} />}
    {upd && <Modal title={`Update ${upd.dtNo}`} width={560} onClose={() => setUpd(null)} testid="dt-upd-form"><ErrorLine err={err} id="dt-upd-error" />
      <Grid2><Field l="Status"><select className={cls} value={u.status} onChange={(x) => setU({ ...u, status: x.target.value })} data-testid="dtu-status">{DT_STEPS.slice(1).map((x) => <option key={x}>{x}</option>)}</select></Field>
        <Field l="Handled by"><input className={cls} value={u.assignedTo} onChange={(x) => setU({ ...u, assignedTo: x.target.value })} placeholder="Engineer / vendor" data-testid="dtu-assigned" /></Field>
        <Field l="Vendor ticket"><input className={cls} value={u.vendorTicket} onChange={(x) => setU({ ...u, vendorTicket: x.target.value })} data-testid="dtu-ticket" /></Field>
        <Field l="Note"><input className={cls} value={u.note} onChange={(x) => setU({ ...u, note: x.target.value })} data-testid="dtu-note" /></Field></Grid2>
      <Buttons onCancel={() => setUpd(null)} onSave={() => { setErr(''); try { updateDowntime(String(upd.id), u, name); setUpd(null); say('ok', `${upd.dtNo}: ${u.status}.`); } catch (x) { setErr(msg(x)); } }} label="Update" id="dtu-save" /></Modal>}
    {res && (() => { const e = db.equipment.find((x) => x.id === res.equipmentId); return <Modal title={`Resolve ${res.dtNo} · ${e?.name}`} width={620} onClose={() => setRes(null)} testid="dt-res-form"><ErrorLine err={err} id="dt-res-error" />
      <Grid2><Field l="Back in service at"><input className={cls} type="datetime-local" value={r.resolvedAt} max={nowLocal()} onChange={(x) => setR({ ...r, resolvedAt: x.target.value })} data-testid="dtr-at" /></Field>
        <Field l="Root cause"><select className={cls} value={r.rootCause} onChange={(x) => setR({ ...r, rootCause: x.target.value })} data-testid="dtr-cause"><option value="">Select</option>{ROOT_CAUSES.map((x) => <option key={x}>{x}</option>)}</select></Field>
        <Field l="Repair cost (₹)"><input className={cls} value={r.cost} onChange={(x) => setR({ ...r, cost: x.target.value })} inputMode="numeric" data-testid="dtr-cost" /></Field></Grid2>
      <Field l="What was done"><input className={cls} value={r.action} onChange={(x) => setR({ ...r, action: x.target.value })} placeholder="e.g. Replaced sample probe, re-aligned" data-testid="dtr-action" /></Field>
      <label className="flex items-center gap-2" style={{ marginTop: 6 }}><input type="checkbox" checked={r.postCheck} onChange={(x) => setR({ ...r, postCheck: x.target.checked })} data-testid="dtr-check" /> QC / test scan run after the repair and acceptable{e?.criticality === 'Critical' ? <b style={{ color: '#c62828' }}> (required: critical machine)</b> : ''}</label>
      <p className="evs-sub" style={{ marginTop: 4 }}>Down for {dur(live(res))}. If the repair touched measurement parts, record a new calibration too.</p>
      <Buttons onCancel={() => setRes(null)} onSave={() => { setErr(''); try { const d = resolveDowntime(String(res.id), r, name); setRes(null); say('ok', `${d.dtNo} resolved after ${dur(Number(d.minutes))}. ${e?.name} is back in service.`); } catch (x) { setErr(msg(x)); } }} label="Resolve" id="dtr-save" /></Modal>; })()}
    {ed && <Modal title={`Edit ${ed.dtNo}`} width={560} onClose={() => setEd(null)} testid="dt-edit-form"><ErrorLine err={err} id="dt-edit-error" />
      <Grid2><Field l="Stopped at"><input className={cls} type="datetime-local" value={e2.startedAt} max={nowLocal()} onChange={(x) => setE2({ ...e2, startedAt: x.target.value })} data-testid="dte-start" /></Field>
        <Field l="Severity"><select className={cls} value={e2.severity} onChange={(x) => setE2({ ...e2, severity: x.target.value })} data-testid="dte-sev">{SEVERITIES.map((x) => <option key={x}>{x}</option>)}</select></Field></Grid2>
      <Field l="Problem"><input className={cls} value={e2.problem} onChange={(x) => setE2({ ...e2, problem: x.target.value })} data-testid="dte-problem" /></Field>
      <Buttons onCancel={() => setEd(null)} onSave={() => { setErr(''); try { editDowntime(String(ed.id), e2, name); setEd(null); say('ok', `${ed.dtNo} corrected.`); } catch (x) { setErr(msg(x)); } }} id="dte-save" /></Modal>}
    {del && <Modal title={`Delete ${del.dtNo}?`} width={460} onClose={() => setDel(null)} testid="dt-del-confirm"><Field l="Reason"><input className={cls} value={why} onChange={(x) => setWhy(x.target.value)} placeholder="e.g. Reported on the wrong machine" data-testid="dt-del-why" /></Field>
      <Buttons onCancel={() => setDel(null)} onSave={() => { try { deleteDowntime(String(del.id), why, name); say('ok', `${del.dtNo} deleted (kept in the machine audit log).`); setDel(null); } catch (x) { say('bad', msg(x)); } }} label="Delete" id="dt-del-yes" /></Modal>}
    {steps && <Modal title={`${steps.dtNo} · ${eqName(db, steps.equipmentId)}`} width={640} onClose={() => setSteps(null)} testid="dt-timeline">
      <table className="evs-table" style={{ width: '100%' }}><thead><tr><th>When</th><th>Status</th><th>By</th><th>Note</th></tr></thead><tbody>{((db.eqDowntimes.find((x) => x.id === steps.id)?.steps as Row[]) || []).map((x, i) => <tr key={i}><td>{dateTimeOf(x.at)}</td><td><b>{x.status}</b></td><td>{x.by}</td><td>{x.note}</td></tr>)}</tbody></table></Modal>}
  </Shell>);
}
void BarcodeSvg;
