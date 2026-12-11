"use client";

import React, { useMemo, useState } from 'react';
import { useDb } from '@/data/db';
import { checkIn, deptName, fullName, markNoShow, minutesSince, patientOf, queueOrder, skipToken, staffName, timeOf, tokenLabel } from '@/data/receptionActions';
import { todayStr } from '@/data/slots';
import { useMounted } from '@/features/admin/ui';
import { Stat } from '@/features/ipd/parts';
import { SearchSelect, doctorOptions, errMsg } from '@/features/reception/parts';

const GROUPS = [['waiting', 'Waiting room'], ['expected', 'Not arrived yet'], ['done', 'Finished'], ['all', 'All today']] as const;
const STATUS_COLOR: Record<string, string> = { Booked: '#1e9bea', 'Checked-in': '#d98a3a', 'In consultation': '#6a1b9a', Completed: '#1d7a43', Cancelled: '#c62828', 'No-show': '#9aa3ad' };

export default function OpdQueuePage() {
  const db = useDb();
  const mounted = useMounted();
  const [group, setGroup] = useState<(typeof GROUPS)[number][0]>('waiting');
  const [doctor, setDoctor] = useState(''); const [dept, setDept] = useState('');
  const [msg, setMsg] = useState<{ k: 'ok' | 'err'; t: string } | null>(null);
  const t = todayStr();
  const today = useMemo(() => db.appointments.filter((a) => a.date === t && (!doctor || a.doctorId === doctor) && (!dept || a.departmentId === dept)), [db.appointments, t, doctor, dept]);
  if (!mounted) return <div className="evs"><p className="evs-hint">Loading...</p></div>;
  const waiting = today.filter((a) => a.status === 'Checked-in'), withDoctor = today.filter((a) => a.status === 'In consultation'), expected = today.filter((a) => a.status === 'Booked');
  const done = today.filter((a) => ['Completed', 'Cancelled', 'No-show'].includes(a.status));
  const list = (group === 'waiting' ? [...withDoctor.sort(queueOrder), ...waiting.sort(queueOrder)] : group === 'expected' ? expected.sort(queueOrder) : group === 'done' ? done.sort(queueOrder) : [...today].sort(queueOrder));
  const run = (fn: () => any, ok: string) => { try { fn(); setMsg({ k: 'ok', t: ok }); } catch (e) { setMsg({ k: 'err', t: errMsg(e) }); } };
  const count = (g: string) => (g === 'waiting' ? waiting.length + withDoctor.length : g === 'expected' ? expected.length : g === 'done' ? done.length : today.length);
  const avg = (() => { const w = today.filter((a) => a.calledAt && a.checkedInAt).map((a) => (new Date(a.calledAt).getTime() - new Date(a.checkedInAt).getTime()) / 60000); return w.length ? Math.round(w.reduce((s, x) => s + x, 0) / w.length) : 0; })();

  return (
    <div className="evs" data-testid="queue-page">
      <h1 className="evs-h1">OPD Queue</h1>
      <div className="evs-info" data-testid="queue-tiles">
        <span style={{ marginRight: 'auto', fontWeight: 700, fontSize: 13 }}>OPD Queue · today&apos;s patients by doctor</span>
        <Stat label="Waiting" value={waiting.length} color="#d98a3a" />
        <Stat label="With doctor" value={withDoctor.length} color="#6a1b9a" />
        <Stat label="Not arrived" value={expected.length} color="#1e9bea" />
        <Stat label="Completed" value={today.filter((a) => a.status === 'Completed').length} color="#1d7a43" />
        <Stat label="Average wait" value={`${avg} min` as any} color="#6b7480" />
      </div>
      <div className="evs-tabs" style={{ gridTemplateColumns: `repeat(${GROUPS.length}, minmax(0, 1fr))` }} role="tablist">
        {GROUPS.map(([k, label]) => <button key={k} type="button" role="tab" aria-selected={group === k} data-group={k} onClick={() => setGroup(k)} className={`evs-tab ${group === k ? 'on' : ''}`}>{label} ({count(k)})</button>)}
      </div>
      <div className="evs-bar" style={{ gap: 8, justifyContent: 'flex-start' }}>
        <select value={dept} onChange={(e) => { setDept(e.target.value); setDoctor(''); }} style={{ border: '1px solid #b9c4d1', background: '#fff', padding: '3px 8px', fontSize: 12, height: 28, borderRadius: 0 }}><option value="">All departments</option>{db.departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
        <SearchSelect className="w-56" value={doctor} onChange={setDoctor} allLabel="All doctors" testId="queue-doctor" options={doctorOptions(db, dept).map((d) => ({ value: d.id, label: d.name }))} />
        <span style={{ marginLeft: 'auto', fontSize: 11, color: '#6b7480' }}>{list.length} shown</span>
      </div>
      {expected.length > 0 && group !== 'expected' && <p className="evs-note">{expected.length} booked patient{expected.length === 1 ? '' : 's'} not arrived yet. When one arrives, open <button type="button" className="evs-link" onClick={() => setGroup('expected')}>Not arrived yet</button> and press <b>Check in</b>. The patient then shows as Waiting for the doctor.</p>}
      {msg && <p className={`evs-note ${msg.k === 'err' ? 'bad' : 'ok'}`} role={msg.k === 'err' ? 'alert' : 'status'}>{msg.t}</p>}
      <div className="evs-panel" style={{ padding: '10px 14px 18px' }}>
        <h3>{GROUPS.find((g) => g[0] === group)![1]}</h3>
        <table className="evs-table">
          <thead><tr>{['Token', 'Patient', 'Doctor', 'Time', 'Waiting', 'Status', 'Action'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>
            {list.map((a) => (
              <tr key={a.id}>
                <td style={{ whiteSpace: 'nowrap' }}><b data-testid="queue-token">{tokenLabel(a.tokenNo)}</b>{Number(a.skipped) > 0 && <span style={{ marginLeft: 4, fontSize: 11, color: '#d98a3a' }}>skipped {a.skipped}x</span>}</td>
                <td>{fullName(patientOf(db, a.patientId))}<div className="evs-sub">{patientOf(db, a.patientId)?.uhid} · {a.source === 'Walk-in' ? 'Walk-in' : a.visitType}</div></td>
                <td>{staffName(db, a.doctorId)}<div className="evs-sub">{deptName(db, a.departmentId)}</div></td><td>{a.time}</td>
                <td>{a.status === 'Checked-in' ? `${minutesSince(a.checkedInAt)} min` : a.status === 'In consultation' ? `since ${timeOf(a.calledAt)}` : '-'}</td>
                <td><b style={{ color: STATUS_COLOR[a.status] || '#6b7480', fontSize: 11 }}>{a.status}</b></td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  {a.status === 'Booked' && <button type="button" className="inv-act" style={{ color: '#1d7a43', borderColor: '#8cc9a3' }} onClick={() => run(() => checkIn(a.id), `${tokenLabel(a.tokenNo)} checked in`)}>Check in</button>}
                  {a.status === 'Booked' && <button type="button" className="inv-act" onClick={() => run(() => markNoShow(a.id), 'Marked as no-show')}>No-show</button>}
                  {a.status === 'Checked-in' && <button type="button" className="inv-act" onClick={() => run(() => skipToken(a.id), `${tokenLabel(a.tokenNo)} moved after the others`)}>Skip</button>}
                </td>
              </tr>
            ))}
            {!list.length && <tr><td colSpan={7} className="evs-none">{group === 'waiting' ? 'Nobody is waiting.' : 'Nothing to show.'}</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
