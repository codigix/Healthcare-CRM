"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import { Download, Eraser, Eye, Pill as PillIcon, Printer, Search } from 'lucide-react';
import { useAuthStore } from '@/lib/store';
import { useDb, type Row } from '@/data/db';
import { dateTimeOf, fullName, patientOf } from '@/data/receptionActions';
import { downloadPdf, printPdf, viewPdf } from '@/data/prescriptionPdf';
import { useMounted } from '@/features/admin/ui';
import { Pill } from '@/features/reception/parts';
import { myDoctorId } from '@/features/doctor/DoctorAppointments';
import { testsOfVisit } from '@/data/visitLink';
import { ReportActions } from '@/features/doctor/VisitLinkParts';

const tone = (s: string) => (['Dispensed', 'Generated'].includes(s) ? 'Completed' : s === 'Approved' ? 'In consultation' : s === 'Cancelled' ? 'Cancelled' : s === 'None' ? 'Registered' : 'Checked-in');

/** Prescriptions written by the signed-in doctor, with the PDF and the pharmacy status. */
export default function PrescriptionHistory() {
  const db = useDb();
  const mounted = useMounted();
  const user = useAuthStore((s) => s.user);
  const [q, setQ] = useState(''); const [status, setStatus] = useState(''); const [phStatus, setPhStatus] = useState(''); const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [note, setNote] = useState<{ t: string; bad: boolean } | null>(null);
  if (!mounted) return <div className="evs"><p className="evs-hint">Loading...</p></div>;
  const mine = myDoctorId(db, user);
  const phOf = (r: Row) => db.pharmacyOrders.find((x) => x.prescriptionId === r.id)?.status || 'Not sent'; const dayOf = (r: Row) => String(r.approvedAt || r.issuedAt || r.createdAt).slice(0, 10);
  const base = db.prescriptions.filter((r) => (!mine || r.doctorId === mine) && (!phStatus || phOf(r) === phStatus) && (!from || dayOf(r) >= from) && (!to || dayOf(r) <= to) && (!q.trim() || `${fullName(patientOf(db, r.patientId))} ${patientOf(db, r.patientId)?.uhid} ${r.rxNo} ${r.diagnosis}`.toLowerCase().includes(q.trim().toLowerCase())));
  const list = base.filter((r) => !status || r.status === status).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  const TABS: [string, string][] = [['', 'ALL'], ['Draft', 'DRAFT'], ['Approved', 'APPROVED (TO SEND)'], ['Generated', 'SENT / GENERATED'], ['Cancelled', 'CANCELLED']];
  const mineAll = db.prescriptions.filter((r) => !mine || r.doctorId === mine);
  const stat = (label: string, n: number, color: string) => <span style={{ borderLeft: `4px solid ${color}`, paddingLeft: 8 }}>{label}: <b>{n}</b></span>;
  const filtered = !!(q || phStatus || from || to);
  return (
    <div className="evs" data-testid="rx-history-page">
      <h1 className="evs-h1">Prescription History</h1>
      <div className="evs-info" data-testid="rx-stats">
        <span style={{ marginRight: 'auto', fontWeight: 700, fontSize: 13 }} className="flex items-center gap-2"><PillIcon size={16} />Prescription History <span className="evs-sub" style={{ fontWeight: 400 }}>{mine ? 'written by you' : 'all doctors'}</span></span>
        {stat('Total', mineAll.length, '#1e9bea')}{stat('Drafts', mineAll.filter((r) => r.status === 'Draft').length, '#b26a00')}{stat('Approved, not sent', mineAll.filter((r) => r.status === 'Approved' && phOf(r) === 'Not sent').length, '#c62828')}{stat('Dispensed', mineAll.filter((r) => phOf(r) === 'Dispensed').length, '#1d7a43')}
      </div>
      <div className="evs-tabs" style={{ gridTemplateColumns: `repeat(${TABS.length}, minmax(0, 1fr))` }} data-testid="rx-tabs">
        {TABS.map(([k, label]) => <button key={k || 'all'} type="button" className={`evs-tab ${status === k ? 'on' : ''}`} style={{ whiteSpace: 'nowrap' }} onClick={() => setStatus(k)} data-testid={`rx-tab-${k || 'all'}`}>{label} ({k ? base.filter((r) => r.status === k).length : base.length})</button>)}
      </div>
      <div className="evs-bar" style={{ flexWrap: 'wrap', gap: 8 }}>
        <span className="flex flex-wrap items-center gap-2">
          <span className="relative"><Search size={13} style={{ position: 'absolute', left: 7, top: 8, color: '#7a8592' }} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Patient, UHID, Rx no. or diagnosis" style={{ paddingLeft: 24, width: 260 }} data-testid="rx-search" /></span>
          <select value={phStatus} onChange={(e) => setPhStatus(e.target.value)} data-testid="rx-ph-filter"><option value="">All pharmacy status</option>{['Not sent', 'Pending', 'Partially dispensed', 'Dispensed', 'Cancelled'].map((s) => <option key={s}>{s}</option>)}</select>
          <span className="evs-sub">From</span><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From" data-testid="rx-from" />
          <span className="evs-sub">To</span><input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To" data-testid="rx-to" />
          {filtered && <button type="button" className="ecl-ibtn" style={{ width: 34, height: 28 }} title="Clear filters" onClick={() => { setQ(''); setPhStatus(''); setFrom(''); setTo(''); }}><Eraser size={15} /></button>}
        </span>
        <span className="evs-sub">{list.length} prescription{list.length === 1 ? '' : 's'} · drafts are resumed from the consultation</span>
      </div>
      {note && <p role="status" data-testid="rx-note" className={`evs-note ${note.bad ? 'bad' : 'ok'}`}>{note.t}</p>}
      <div style={{ overflowX: 'auto', padding: '8px 10px 12px' }}><table className="evs-table" data-testid="rx-history">
        <thead><tr>{['SN', 'Rx no.', 'Date', 'Patient', 'Visit', 'Diagnosis', 'Medicines', 'Tests', 'Prescription', 'Pharmacy', 'Action'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{list.map((r, i) => { const o = db.pharmacyOrders.find((x) => x.prescriptionId === r.id); const e = db.encounters.find((x) => x.id === r.encounterId); const st = r.status === 'Issued' ? 'Approved' : r.status; const p = patientOf(db, r.patientId); return (
          <tr key={r.id} data-rx={r.id}>
            <td>{i + 1}</td>
            <td style={{ whiteSpace: 'nowrap' }}><Link href={`/prescriptions/${r.id}`} className="evs-link" data-testid={`rx-details-${r.id}`}><b>{r.rxNo || 'Draft'}</b></Link></td><td style={{ whiteSpace: 'nowrap' }}>{dateTimeOf(r.approvedAt || r.issuedAt || r.createdAt)}</td>
            <td><Link href={`/front-office/profile/${r.patientId}`} className="evs-link" style={{ fontSize: 12, fontWeight: 600, textDecoration: 'none' }}>{fullName(p)}</Link><div className="evs-sub">{p?.uhid}</div></td>
            <td style={{ whiteSpace: 'nowrap' }}>{e ? <Link href={`/doctor/consultation/workspace/${e.id}${e.status === 'CONSULTATION_COMPLETED' ? '?step=complete' : ''}`} className="evs-link" data-testid={`rx-visit-${r.id}`}>{e.encounterNo}</Link> : '-'}{e && <div className="evs-sub" style={{ color: e.status === 'CONSULTATION_COMPLETED' ? '#1d7a43' : '#b26a00' }}>{e.status === 'CONSULTATION_COMPLETED' ? 'Completed' : 'Not completed'}</div>}</td>
            <td style={{ minWidth: 150 }}>{r.diagnosis || '-'}</td>
            <td>{(r.items || []).length}{o && <div className="evs-sub">{o.lines.reduce((n: number, l: any) => n + (Number(l.dispensedQty) || 0), 0)}/{o.lines.reduce((n: number, l: any) => n + (Number(l.prescribedQty) || 0), 0)} dispensed</div>}</td>
            <td>{(() => { const ap = db.appointments.find((x) => x.id === r.appointmentId || x.id === e?.appointmentId); const tc = ap ? testsOfVisit(db, ap, e) : null; return tc && tc.total ? <span style={{ color: tc.pending ? '#b26a00' : '#0e7a57' }}>{tc.ready}/{tc.total} ready</span> : <span className="evs-sub">-</span>; })()}</td>
            <td><Pill value={tone(st)} label={st} /></td><td><Pill value={tone(o?.status || 'None')} label={o?.status || 'Not sent'} /></td>
            <td style={{ whiteSpace: 'nowrap' }}>{r.pdfData && <><button type="button" onClick={() => viewPdf(r.pdfData)} className="p-1 text-gray-500 hover:text-blue-600" title="View PDF"><Eye size={14} /></button><button type="button" onClick={() => downloadPdf(r.pdfData, r.pdfFileName)} className="p-1 text-gray-500 hover:text-emerald-600" title="Download PDF"><Download size={14} /></button><button type="button" onClick={() => printPdf(r.pdfData)} className="p-1 text-gray-500 hover:text-gray-800" title="Print"><Printer size={14} /></button></>}
              {r.status === 'Draft' && e && <Link href={`/doctor/consultation/workspace/${e.id}?step=prescription`} className="evs-link" style={{ marginLeft: 8 }}>Resume</Link>}
              {r.status === 'Approved' && e && <Link href={`/doctor/consultation/workspace/${e.id}?step=pharmacy`} className="evs-link" style={{ marginLeft: 8, color: '#c62828' }} data-testid={`rx-send-${r.id}`}>Send to pharmacy</Link>}
              {e && <span style={{ marginLeft: 8 }}><ReportActions encId={e.id} by={String(user?.name || 'Doctor')} onMsg={(m, bad) => setNote({ t: m, bad: !!bad })} /></span>}</td>
          </tr>); })}
          {!list.length && <tr><td colSpan={11} className="evs-none">{db.prescriptions.length ? 'No prescription matches.' : 'No prescription yet. Write one during a consultation or from Create Prescription.'}</td></tr>}</tbody></table></div>
    </div>
  );
}
