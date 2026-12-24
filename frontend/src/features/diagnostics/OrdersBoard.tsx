"use client";

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Eraser } from 'lucide-react';
import { useDb, type Db, type Row } from '@/data/db';
import { ageOf, dateTimeOf, fullName, patientOf, staffName } from '@/data/receptionActions';
import { modalityOf, sourceOf, stageLabel, stageOf, type Stage } from '@/data/labFlow';
import { todayStr } from '@/data/slots';
import { ErBadge } from '@/features/common/ErBadge';
import { useMounted } from '@/features/admin/ui';

// Orders Management: five views of the SAME lab and radiology orders that the Investigation / Radiology workflow desks work on.
// Nothing is copied: every row is a diagnosticOrders record, and "Open" jumps to that order's next step in the right desk.

export type OrdersView = 'pending' | 'today' | 'emergency' | 'stat' | 'referral';

/** The next action for a test, and the desk page (stage preset) where it is done. */
function nextStep(o: Row): { label: string; preset: string } {
  const rad = o.category === 'Radiology';
  const m: Record<Stage, { label: string; preset: string }> = {
    'New Order': { label: rad ? 'Order Acknowledgement' : 'Test Acknowledge', preset: 'acknowledge' },
    Acknowledged: rad ? { label: 'Imaging / Scan', preset: 'scan' } : { label: 'Sample Collection', preset: 'sample' },
    'Sample Collected': { label: 'Dispatch To Lab', preset: 'dispatch' },
    'At Lab': { label: 'Start Processing', preset: 'processing' },
    'In Process': { label: rad ? 'Report Entry' : 'Result Entry', preset: 'entry' },
    'Result Entered': { label: rad ? 'Radiologist Verification' : 'Doctor Verification', preset: 'verify' },
    Verified: { label: 'Finalization', preset: 'finalize' },
    'Final Report': { label: 'Report Dispatch', preset: 'report' },
    Dispatched: { label: 'Done (report with doctor)', preset: 'print' },
    Cancelled: { label: 'Cancelled', preset: '' },
  };
  return m[stageOf(o)];
}
const isOpen = (o: Row) => !['Dispatched', 'Cancelled'].includes(stageOf(o));
/** Emergency: urgent priority, collected in Emergency, an emergency visit/patient, or ordered by an Emergency-department doctor. */
export function isEmergency(db: Db, o: Row): boolean {
  if (o.priority === 'Urgent' || o.collectionPoint === 'Emergency') return true;
  const a = db.appointments.find((x) => x.id === o.appointmentId);
  if (a && /emergency/i.test(`${a.visitType || ''} ${a.type || ''} ${a.patientType || ''} ${a.attendance || ''}`)) return true;
  const p = db.patients.find((x) => x.id === o.patientId); if (p && /emergency/i.test(String(p.patientType || ''))) return true;
  const d = db.staff.find((x) => x.id === o.doctorId); const dept = d ? db.departments?.find((x: Row) => x.id === d.departmentId) : undefined;
  return !!dept && /emergency/i.test(String(dept.name || ''));
}
/** Turn-around target from order to report dispatch, by priority. */
const TAT_MIN: Record<string, number> = { STAT: 60, Urgent: 240, Routine: 1440 };
const waitMin = (o: Row) => Math.max(0, Math.round((Date.parse(String(o.reportDispatchedAt || '')) || Date.now()) - Date.parse(String(o.orderedAt || o.createdAt || ''))) / 60000);
const fmtWait = (m: number) => (m < 60 ? `${Math.round(m)} min` : m < 1440 ? `${Math.floor(m / 60)} h ${Math.round(m % 60)} min` : `${Math.floor(m / 1440)} d ${Math.floor((m % 1440) / 60)} h`);
const overdue = (o: Row) => isOpen(o) && waitMin(o) > (TAT_MIN[String(o.priority)] || 1440);

const VIEWS: Record<OrdersView, { title: string; help: string; pick: (db: Db, o: Row) => boolean }> = {
  pending: { title: 'Pending Orders', help: 'Every lab and radiology order that is not finished yet (not dispatched to the doctor), with the step it is waiting for.', pick: (_d, o) => isOpen(o) },
  today: { title: "Today's Orders", help: 'All lab and radiology orders placed today, finished or not.', pick: (_d, o) => String(o.orderedAt || o.createdAt || '').slice(0, 10) === todayStr() && o.status !== 'Cancelled' },
  emergency: { title: 'Emergency Orders', help: 'Orders from Emergency (urgent priority, emergency visit or patient, Emergency doctor or emergency collection point).', pick: (db, o) => o.status !== 'Cancelled' && isEmergency(db, o) },
  stat: { title: 'STAT Orders', help: 'STAT priority orders. Target: report dispatched within 60 minutes of ordering.', pick: (_d, o) => o.priority === 'STAT' && o.status !== 'Cancelled' },
  referral: { title: 'Referral Orders', help: 'Orders referred by an outside doctor or clinic (manual orders with an outside referrer).', pick: (_d, o) => !!String(o.externalReferrer || '').trim() && o.status !== 'Cancelled' },
};

export default function OrdersBoard({ view }: { view: OrdersView }) {
  const db = useDb(); const mounted = useMounted(); const V = VIEWS[view];
  const [dept, setDept] = useState<'all' | 'Laboratory' | 'Radiology'>('all'); const [src, setSrc] = useState<'all' | 'doctor' | 'manual'>('all');
  const [state, setState] = useState<'all' | 'open' | 'done' | 'overdue'>(view === 'pending' ? 'open' : 'all'); const [q, setQ] = useState('');
  const base = useMemo(() => db.diagnosticOrders.filter((o) => V.pick(db, o)), [db, V]);
  if (!mounted) return <div className="py-16 text-center text-sm text-gray-400">Loading...</div>;
  const needle = q.trim().toLowerCase();
  const rows = base.filter((o) => {
    if (dept !== 'all' && o.category !== dept) return false;
    if (src !== 'all' && (src === 'manual') !== (sourceOf(o) === 'Manual Order')) return false;
    if (state === 'open' && !isOpen(o)) return false; if (state === 'done' && isOpen(o)) return false; if (state === 'overdue' && !overdue(o)) return false;
    if (!needle) return true; const p = patientOf(db, o.patientId);
    return [o.requestNo, o.testName, p?.uhid, fullName(p), staffName(db, o.doctorId), o.externalReferrer].some((v) => String(v || '').toLowerCase().includes(needle));
  }).sort((a, b) => (Number(overdue(b)) - Number(overdue(a))) || ['STAT', 'Urgent', 'Routine'].indexOf(String(a.priority)) - ['STAT', 'Urgent', 'Routine'].indexOf(String(b.priority)) || String(b.orderedAt).localeCompare(String(a.orderedAt)));
  const stat = (label: string, n: number, color: string, onClick?: () => void, on?: boolean) => <button type="button" onClick={onClick} className={`evd-tile ${on ? 'on' : ''}`} style={{ background: color, color: '#fff', width: 150, cursor: onClick ? 'pointer' : 'default' }} data-testid={`ob-stat-${label.replace(/\W+/g, '-').toLowerCase()}`}>{label}<br /><b style={{ fontSize: 15 }}>{n}</b></button>;
  const desk = (o: Row) => `/diagnostics/investigation/${o.category === 'Radiology' ? 'radiology' : 'laboratory'}?${new URLSearchParams({ ...(nextStep(o).preset ? { stage: nextStep(o).preset } : {}), q: String(o.requestNo) })}`;

  return (
    <div className="evd" data-testid={`orders-${view}`}>
      <h1 className="evs-h1">{V.title}</h1>
      <div className="evd-filter">
        <p className="evs-sub" style={{ marginBottom: 8 }}>{V.help} Every row is the same order the Investigation (lab) and Radiology workflows use; press <b>Open</b> to do its next step there.</p>
        <div className="evd-tiles">
          {stat('Total', base.length, '#5c6b7a', () => setState('all'), state === 'all')}
          {stat('Open', base.filter(isOpen).length, '#e68a00', () => setState('open'), state === 'open')}
          {stat('Overdue', base.filter(overdue).length, '#c62828', () => setState('overdue'), state === 'overdue')}
          {stat('Completed', base.filter((o) => !isOpen(o)).length, '#2e7d32', () => setState('done'), state === 'done')}
          {stat('Laboratory', base.filter((o) => o.category === 'Laboratory').length, '#1565c0', () => setDept(dept === 'Laboratory' ? 'all' : 'Laboratory'), dept === 'Laboratory')}
          {stat('Radiology', base.filter((o) => o.category === 'Radiology').length, '#6a1b9a', () => setDept(dept === 'Radiology' ? 'all' : 'Radiology'), dept === 'Radiology')}
        </div>
        <div className="evd-row" style={{ marginTop: 10 }}>
          <select value={dept} onChange={(e) => setDept(e.target.value as typeof dept)} style={{ width: 150 }} data-testid="ob-dept"><option value="all">All departments</option><option value="Laboratory">Laboratory</option><option value="Radiology">Radiology</option></select>
          <select value={src} onChange={(e) => setSrc(e.target.value as typeof src)} style={{ width: 160 }} data-testid="ob-src"><option value="all">All sources</option><option value="doctor">Doctor Requested</option><option value="manual">Manual Orders</option></select>
          <select value={state} onChange={(e) => setState(e.target.value as typeof state)} style={{ width: 130 }} data-testid="ob-state"><option value="all">All</option><option value="open">Open</option><option value="overdue">Overdue</option><option value="done">Completed</option></select>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Order no., UHID, patient, test, doctor" style={{ width: 280 }} data-testid="ob-q" />
          <button type="button" className="ecl-ibtn ml-auto" style={{ width: 38, height: 28 }} title="Clear" onClick={() => { setDept('all'); setSrc('all'); setState(view === 'pending' ? 'open' : 'all'); setQ(''); }} data-testid="ob-clear"><Eraser size={15} /></button>
        </div>
      </div>
      <div style={{ overflowX: 'auto', padding: '10px 12px 14px' }}>
        <table className="evs-table evd-table" data-testid="ob-table">
          <thead><tr>{['Order No.', 'UHID', 'Patient', 'Department', 'Test / Study', 'Priority', 'Order Source', 'Referring Doctor', 'Ordered', 'Current Stage', 'Waiting For', 'Time', 'Action'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{rows.map((o) => { const p = patientOf(db, o.patientId); const n = nextStep(o); const late = overdue(o);
            return (<tr key={o.id} data-order={o.id} style={o.priority === 'STAT' && isOpen(o) ? { background: '#fff1ea' } : undefined}>
              <td><b>{o.requestNo}</b></td><td>{p?.uhid}</td><td>{p ? <Link href={`/front-office/profile/${p.id}`} className="evd-link">{fullName(p)}</Link> : ''}<ErBadge db={db} patientId={p?.id} block={false} /><div className="evs-sub">{p ? `${ageOf(p.dob)} / ${String(p.gender || '')}` : ''}</div></td>
              <td>{o.category === 'Radiology' ? 'Radiology' : 'Laboratory'}</td><td>{o.testName}{o.category === 'Radiology' && <span className="evs-sub"> · {o.modality || modalityOf(o.testName)}</span>}</td>
              <td>{o.priority === 'Routine' ? 'Routine' : <b style={{ color: '#d84315' }}>{o.priority}</b>}</td><td>{sourceOf(o)}</td>
              <td>{staffName(db, o.doctorId)}{o.externalReferrer ? <div className="evs-sub">ref. {o.externalReferrer}</div> : null}</td>
              <td>{dateTimeOf(o.orderedAt || o.createdAt)}</td><td data-testid={`ob-stage-${o.id}`}><b>{stageLabel(o)}</b></td><td data-testid={`ob-next-${o.id}`}>{n.label}</td>
              <td style={late ? { color: '#c62828', fontWeight: 700 } : undefined}>{fmtWait(waitMin(o))}{late ? ' · overdue' : ''}</td>
              <td>{n.preset && o.status !== 'Cancelled' ? <Link href={desk(o)} className="inv-act" style={{ display: 'inline-block', padding: '2px 8px' }} data-testid={`ob-open-${o.id}`}>Open</Link> : ''}</td></tr>); })}
            {!rows.length && <tr><td colSpan={13} className="evs-none">No orders here{q || dept !== 'all' || src !== 'all' || state !== 'all' ? ' for these filters' : ''}.</td></tr>}</tbody>
        </table>
        <p className="evs-sub" style={{ marginTop: 8 }}>Time is from ordering until the report is dispatched to the doctor. Targets: STAT 60 min, Urgent 4 h, Routine 24 h; later orders are marked overdue and listed first.</p>
      </div>
    </div>
  );
}
