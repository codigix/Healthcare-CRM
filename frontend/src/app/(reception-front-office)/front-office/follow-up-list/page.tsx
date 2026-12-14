"use client";

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Search } from 'lucide-react';
import { useDb } from '@/data/db';
import { deptName, followUps, fullName, patientOf, staffName, tokenLabel, type FollowUpState } from '@/data/receptionActions';
import { fmtDate } from '@/data/actions';
import { useMounted } from '@/features/admin/ui';
import { Stat } from '@/features/ipd/parts';

const COLOR: Record<FollowUpState, string> = { 'Due today': '#d98a3a', Upcoming: '#1e9bea', Overdue: '#c62828', Booked: '#1d7a43' };
const TABS: [string, string][] = [['today', "Today's"], ['upcoming', 'Upcoming'], ['overdue', 'Overdue'], ['booked', 'Booked'], ['all', 'All']];

/** Reception follow-up list: every follow-up date given by the doctor (Quick Checkup or OPD completion), today's first, then upcoming. */
export default function FollowUpListPage() {
  const db = useDb(); const mounted = useMounted();
  const [tab, setTab] = useState('today'); const [q, setQ] = useState('');
  const all = useMemo(() => followUps(db), [db]);
  if (!mounted) return <div className="evs"><p className="evs-hint">Loading...</p></div>;
  const n = (s: FollowUpState) => all.filter((f) => f.state === s).length;
  const counts: Record<string, number> = { today: n('Due today'), upcoming: n('Upcoming'), overdue: n('Overdue'), booked: n('Booked'), all: all.length };
  const match = (s: FollowUpState) => tab === 'all' || (tab === 'today' ? s === 'Due today' : tab === 'upcoming' ? s === 'Upcoming' : tab === 'overdue' ? s === 'Overdue' : s === 'Booked');
  const list = all.filter((f) => match(f.state) && (!q.trim() || `${fullName(patientOf(db, f.appointment.patientId))} ${patientOf(db, f.appointment.patientId)?.uhid} ${patientOf(db, f.appointment.patientId)?.phone} ${staffName(db, f.appointment.doctorId)}`.toLowerCase().includes(q.trim().toLowerCase())));
  return (
    <div className="evs" data-testid="followup-list">
      <h1 className="evs-h1">Follow-up List</h1>
      <div className="evs-info">
        <span style={{ marginRight: 'auto', fontWeight: 700, fontSize: 13 }}>Reception · Follow-up List</span>
        <Stat label="Due today" value={counts.today} color="#d98a3a" /><Stat label="Upcoming" value={counts.upcoming} color="#1e9bea" /><Stat label="Overdue" value={counts.overdue} color="#c62828" /><Stat label="Booked" value={counts.booked} color="#1d7a43" />
      </div>
      <div className="evs-tabs" style={{ gridTemplateColumns: `repeat(${TABS.length}, minmax(0,1fr))` }} role="tablist">
        {TABS.map(([k, l]) => <button key={k} role="tab" type="button" aria-selected={tab === k} onClick={() => setTab(k)} className={`evs-tab ${tab === k ? 'on' : ''}`} data-testid={`fu-tab-${k}`}>{l.toUpperCase()} ({counts[k]})</button>)}
      </div>
      <div className="evs-bar" style={{ gap: 8, justifyContent: 'flex-start' }}>
        <span className="flex items-center gap-2" style={{ border: '1px solid #b9c4d1', background: '#fff', padding: '0 8px', height: 28 }}>
          <Search size={13} style={{ color: '#8a95a1' }} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search patient, UHID, mobile or doctor" style={{ border: 0, outline: 0, fontSize: 12, width: 260, background: 'transparent' }} data-testid="fu-search" />
        </span>
        <span style={{ marginLeft: 'auto', fontSize: 11, color: '#6b7480' }}>{list.length} follow-up{list.length === 1 ? '' : 's'}</span>
      </div>
      <div className="evs-panel" style={{ padding: '10px 14px 18px' }}>
        <table className="evs-table" data-testid="fu-table">
          <thead><tr>{['Follow-up on', 'Patient', 'Mobile', 'Doctor', 'Last visit', 'Status', 'Action'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>
            {list.map(({ appointment: a, state }) => { const p = patientOf(db, a.patientId); return (
              <tr key={a.id}>
                <td style={{ whiteSpace: 'nowrap' }}><b>{fmtDate(a.followUpDate)}</b></td>
                <td>{fullName(p)}<div className="evs-sub">{p?.uhid}</div></td>
                <td>{p?.phone}</td>
                <td>{staffName(db, a.doctorId)}<div className="evs-sub">{deptName(db, a.departmentId)}</div></td>
                <td style={{ whiteSpace: 'nowrap' }}>{fmtDate(a.date)}<div className="evs-sub">{tokenLabel(a.tokenNo)}</div></td>
                <td><b style={{ color: COLOR[state], fontSize: 11 }}>{state}</b></td>
                <td>{state !== 'Booked' && <Link className="inv-act" style={{ textDecoration: 'none' }} href={`/front-office/appointments?patient=${a.patientId}&doctor=${a.doctorId}&type=Follow-up`}>Book follow-up</Link>}</td>
              </tr>); })}
            {!list.length && <tr><td colSpan={7} className="evs-none">No follow-up in this list. A follow-up appears here when the doctor sets a follow-up date at the end of the checkup.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
