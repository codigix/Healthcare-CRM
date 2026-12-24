"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Siren } from 'lucide-react';
import { useAuthStore } from '@/lib/store';
import { useDb, type Db, type Row } from '@/data/db';
import { Dialog } from '@/features/ipd/parts';
import QuickCheckup, { EmergencyEditDialog, TRIAGE, erRequestOf } from './QuickCheckup';
import { ageOf, fullName, patientOf, staffName, tokenLabel } from '@/data/receptionActions';
import { encounterOf, isActive, startConsultation } from '@/data/consultation';
import { todayStr } from '@/data/slots';
import { useMounted } from '@/features/admin/ui';
import { myDoctorId } from '@/features/doctor/DoctorAppointments';

// Emergency Queue: today's Emergency visits (Visit Type = Emergency) of every doctor, waiting patients first, oldest first.
// Display only: it starts the checkup with the same startConsultation + Quick Checkup used by Patient Visits.

const RED = '#d32f2f';
const since = (iso: string, now: number) => { const t = Date.parse(iso); if (!t) return ''; const m = Math.max(0, Math.round((now - t) / 60000)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };
const arrivedAt = (a: Row) => String(a.checkedInAt || a.bookedAt || `${a.date}T${a.time || '00:00'}:00`);

/** Today's Emergency visits, waiting first (longest wait on top), then in consultation, then seen. */
export function emergencyVisits(db: Db) {
  const t = todayStr();
  const rank = (a: Row, e?: Row) => (!e && a.status === 'Booked' ? 1 : !e ? 0 : isActive(e) ? 2 : 3);
  return db.appointments
    .filter((a) => a.visitType === 'Emergency' && a.date === t && !['Cancelled', 'No-show'].includes(String(a.status)))
    .map((a) => { const e = db.encounters.find((x) => x.appointmentId === a.id); return { a, e, p: patientOf(db, a.patientId), r: rank(a, e) }; })
    .sort((x, y) => x.r - y.r || arrivedAt(x.a).localeCompare(arrivedAt(y.a)));
}

/** Red alert strip for doctors: emergency patients waiting to be seen. Renders nothing when there are none. */
export function EmergencyAlert({ compact = false }: { compact?: boolean }) {
  const db = useDb(); const mounted = useMounted(); const [now, setNow] = useState(Date.now());
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(i); }, []);
  if (!mounted) return null;
  const waiting = emergencyVisits(db).filter((v) => v.r === 0);
  if (!waiting.length) return null;
  const first = waiting[0];
  return (
    <div role="alert" data-testid="er-alert" style={{ display: 'flex', alignItems: 'center', gap: 10, background: '#fdecea', border: `1px solid ${RED}`, borderLeft: `6px solid ${RED}`, color: '#8e1b1b', padding: '8px 12px', margin: '0 0 10px', fontSize: 13 }}>
      <Siren size={18} style={{ color: RED, flexShrink: 0 }} className="animate-pulse" />
      <span><b>{waiting.length} emergency patient{waiting.length === 1 ? '' : 's'} waiting</b>{' · '}{fullName(first.p)} ({first.p?.uhid}) waiting {since(arrivedAt(first.a), now)}{waiting.length > 1 ? ` and ${waiting.length - 1} more` : ''}</span>
      {!compact && <Link href="/doctor/emergency-queue" style={{ marginLeft: 'auto', background: RED, color: '#fff', padding: '3px 12px', fontSize: 12, fontWeight: 700 }} data-testid="er-alert-open">Open Emergency Queue</Link>}
    </div>
  );
}

const Badge = () => <span style={{ background: RED, color: '#fff', fontSize: 10, fontWeight: 800, padding: '2px 7px', letterSpacing: 0.5 }}>EMERGENCY</span>;

export default function EmergencyQueue() {
  const db = useDb(); const mounted = useMounted(); const user = useAuthStore((s) => s.user);
  const [now, setNow] = useState(Date.now()); const [err, setErr] = useState(''); const [editEnc, setEditEnc] = useState('');
  const [qcEnc, setQcEnc] = useState(''); const [qcMsg, setQcMsg] = useState<{ bad: boolean; t: string } | null>(null); const [okMsg, setOkMsg] = useState('');
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(i); }, []);
  if (!mounted) return <div className="evs"><p className="evs-hint">Loading...</p></div>;

  const mine = myDoctorId(db, user);
  const rows = emergencyVisits(db);
  const waiting = rows.filter((v) => v.r === 0).length; const notIn = rows.filter((v) => v.r === 1).length;
  const seeing = rows.filter((v) => v.r === 2).length; const seen = rows.filter((v) => v.r === 3).length;
  const start = (id: string) => { setErr(''); try { const enc = startConsultation(id); setQcMsg(null); setQcEnc(String(enc.id)); } catch (e) { setErr(e instanceof Error ? e.message : 'Could not start the checkup'); } };
  const Stat = ({ label, value, color }: { label: string; value: number; color: string }) => <span style={{ borderLeft: `4px solid ${color}`, paddingLeft: 8 }}>{label}: <b>{value}</b></span>;

  return (
    <div className="evs" data-testid="er-queue">
      <h1 className="evs-h1">Emergency Queue</h1>
      <div className="evs-info">
        <span style={{ marginRight: 'auto', fontWeight: 700, fontSize: 13 }}>Today&apos;s emergency patients · waiting patients first</span>
        <Stat label="Waiting" value={waiting} color={RED} />
        <Stat label="Not checked in" value={notIn} color="#d98a3a" />
        <Stat label="In consultation" value={seeing} color="#1e9bea" />
        <Stat label="Seen today" value={seen} color="#1d7a43" />
      </div>
      <EmergencyAlert compact />
      {okMsg && <div className="fixed top-20 right-6 z-[1000] max-w-md px-4 py-3 rounded-lg text-sm border shadow-xl bg-emerald-50 border-emerald-300 text-emerald-800" role="status">✓ {okMsg} <button onClick={() => setOkMsg('')} className="ml-2 underline text-xs">Dismiss</button></div>}
      {qcEnc && (() => { const e = encounterOf(db, qcEnc); const pt = e ? patientOf(db, e.patientId) : null; if (!e || !pt) return null; return <Dialog title="Quick Checkup" onClose={() => { setQcEnc(''); setQcMsg(null); }} testid="er-quick-dialog" width={880} center>{qcMsg && <p className={`evs-note ${qcMsg.bad ? 'bad' : 'ok'}`} role={qcMsg.bad ? 'alert' : 'status'}>{qcMsg.t}</p>}<QuickCheckup embedded enc={e} patient={pt} readOnly={!isActive(e)} notify={(m, bad) => setQcMsg({ bad: !!bad, t: m })} doctorName={String(user?.name || 'Doctor')} onDone={() => { setQcEnc(''); setQcMsg(null); const ed = encounterOf(db, qcEnc); setOkMsg(ed?.erDisposition && ed.erDisposition !== 'Discharge home' ? `Checkup saved. Emergency admission request (${ed.erDisposition}) sent to reception.` : 'Checkup saved and sent to reception.'); setTimeout(() => setOkMsg(''), 8000); }} /></Dialog>; })()}

      {editEnc && (() => { const e = encounterOf(db, editEnc); if (!e) return null; return <EmergencyEditDialog enc={e} onClose={() => setEditEnc('')} notify={(m, bad) => { if (bad) setErr(m); else { setOkMsg(m); setTimeout(() => setOkMsg(''), 8000); } }} />; })()}

      <div className="evs-panel" style={{ padding: '10px 14px 18px' }}>
        <table className="evs-table" data-testid="er-table">
          <thead><tr>{['Priority', 'Token', 'Arrived', 'Patient', 'Complaint', 'Doctor', 'Status', ''].map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
          <tbody>
            {err && <tr><td colSpan={8}><p className="evs-note bad" role="alert" style={{ margin: 0 }}>{err}</p></td></tr>}
            {rows.map(({ a, e, p, r }) => (
              <tr key={a.id} data-er={a.id} style={r < 2 ? { background: '#fff5f5', boxShadow: `inset 4px 0 0 ${RED}` } : undefined}>
                <td><Badge />{e?.triage && (() => { const tc = TRIAGE.find(([k]) => k === e.triage); return <div style={{ marginTop: 4 }}><span style={{ background: tc?.[1] || '#666', color: '#fff', fontSize: 10, fontWeight: 700, padding: '1px 6px' }}>{e.triage}</span></div>; })()}{e?.erDisposition && <div className="evs-sub">{e.erDisposition}{e.erDispositionNote ? ` (${e.erDispositionNote})` : ''}</div>}{e && e.erDisposition && e.erDisposition !== 'Discharge home' && (() => { const rq = erRequestOf(db, e); const s = !rq ? 'No request' : rq.status === 'Rejected' && rq.receptionNote === 'Cancelled by requester' ? 'Withdrawn' : String(rq.status); return <div className="evs-sub">Reception: <b style={{ color: s === 'Pending' ? '#d98a3a' : s === 'Accepted' ? '#1d7a43' : '#9aa3ad' }}>{s}</b></div>; })()}</td>
                <td style={{ whiteSpace: 'nowrap' }}><b>{tokenLabel(a.tokenNo)}</b>{e && <div className="evs-sub">{e.encounterNo}</div>}</td>
                <td style={{ whiteSpace: 'nowrap', fontSize: 11 }}>{Date.parse(arrivedAt(a)) ? new Date(arrivedAt(a)).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : a.time}{r === 0 && <div style={{ color: RED, fontWeight: 700 }}>waiting {since(arrivedAt(a), now)}</div>}</td>
                <td style={{ minWidth: 170 }}>
                  <Link href={`/front-office/profile/${a.patientId}`} style={{ color: '#1b5fa8', textDecoration: 'underline' }}>{fullName(p)}</Link>
                  <div className="evs-sub">{p?.uhid} · {p ? `${ageOf(p.dob)} / ${p.gender}` : ''}</div>
                </td>
                <td><span className="evs-sub">{a.reason || 'Not recorded'}</span></td>
                <td style={{ fontSize: 12 }}>{staffName(db, String(a.doctorId))}{mine && a.doctorId === mine && <div className="evs-sub" style={{ color: RED, fontWeight: 700 }}>Assigned to you</div>}</td>
                <td><b style={{ fontSize: 11, color: r === 0 ? RED : r === 1 ? '#d98a3a' : r === 2 ? '#1e9bea' : '#1d7a43' }}>{r === 0 ? 'Waiting' : r === 1 ? 'Not checked in' : r === 2 ? 'In consultation' : 'Seen'}</b></td>
                <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                  {r === 0 && <button type="button" className="inv-top" style={{ fontSize: 11, padding: '3px 14px', background: RED, borderColor: '#a32020' }} onClick={() => start(a.id)} data-testid={`er-start-${a.id}`}>Start Checkup</button>}
                  {r === 1 && <span className="evs-sub">Reception to check in</span>}
                  {e && <button type="button" className="inv-top" style={{ fontSize: 11, padding: '3px 14px', ...(isActive(e) ? {} : { background: '#1d7a43', borderColor: '#155f32' }) }} onClick={() => { setQcMsg(null); setQcEnc(String(e.id)); }} data-testid={`er-open-${a.id}`}>{isActive(e) ? 'Quick Checkup' : 'View'}</button>}
                  {e && !isActive(e) && <button type="button" className="inv-top" style={{ fontSize: 11, padding: '3px 14px', marginLeft: 6, background: '#d98a3a', borderColor: '#b8701f' }} onClick={() => setEditEnc(String(e.id))} data-testid={`er-edit-${a.id}`}>Edit</button>}
                </td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={8} className="evs-none">No emergency patient today. Reception registers one with Visit Type = Emergency.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
