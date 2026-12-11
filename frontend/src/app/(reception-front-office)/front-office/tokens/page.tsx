"use client";

import React, { useState } from 'react';
import { useDb, type Row } from '@/data/db';
import { callPatient, deptName, fullName, patientOf, queueOrder, tokenLabel } from '@/data/receptionActions';
import { leaveOn, sessionsOn, todayStr } from '@/data/slots';
import { useMounted } from '@/features/admin/ui';
import { CompleteVisitModal, TokenSlip, doctorOptions, errMsg } from '@/features/reception/parts';

const ctl = { border: '1px solid #b9c4d1', background: '#fff', padding: '3px 8px', fontSize: 12, height: 28, borderRadius: 0 } as const;
const tokenStyle = (status: string): React.CSSProperties => (
  status === 'In consultation' ? { borderColor: '#1e9bea', color: '#0d59a0', background: '#e3f1fd' }
    : status === 'Checked-in' ? { borderColor: '#d98a3a', color: '#9a5a17', background: '#fff3e0' }
      : status === 'Completed' ? { borderColor: '#8cc9a3', color: '#1d7a43', background: '#e9f7ee' }
        : ['Cancelled', 'No-show'].includes(status) ? { borderColor: '#cfd8e3', color: '#9aa3ad', textDecoration: 'line-through' }
          : { borderColor: '#9cbfe0', color: '#1b5fa8' }
);

export default function TokenManagementPage() {
  const db = useDb();
  const mounted = useMounted();
  const [msg, setMsg] = useState<{ k: 'ok' | 'err'; t: string } | null>(null);
  const [slip, setSlip] = useState<Row | null>(null);
  const [completing, setCompleting] = useState<Row | null>(null);
  const [date, setDate] = useState('');
  if (!mounted) return <div className="evs"><p className="evs-hint">Loading...</p></div>;
  const today = todayStr();
  const t = date || today;
  const isToday = t === today;
  const shift = (n: number) => { const d = new Date(t + 'T00:00:00'); d.setDate(d.getDate() + n); const z = (x: number) => String(x).padStart(2, '0'); setDate(`${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`); };
  const dayAppts = db.appointments.filter((a) => a.date === t);
  const nice = new Date(t + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const cards = doctorOptions(db).map((d) => {
    const mine = db.appointments.filter((a) => a.doctorId === d.id && a.date === t);
    const serving = mine.find((a) => a.status === 'In consultation');
    const queue = mine.filter((a) => a.status === 'Checked-in').sort(queueOrder);
    return { d, mine, serving, queue, onLeave: !!leaveOn(db, d.id, t), hasOpd: sessionsOn(db, d.id, t).length > 0 };
  }).filter((c) => c.mine.length || c.hasOpd || c.onLeave);

  return (
    <div className="evs" data-testid="tokens-page">
      <h1 className="evs-h1">Token Management</h1>
      <div className="evs-info">
        <span style={{ marginRight: 'auto', fontWeight: 700, fontSize: 13 }}>Token Management · one token per patient per doctor per day</span>
        <span style={{ borderLeft: '4px solid #1e9bea', paddingLeft: 8 }}>Tokens: <b>{dayAppts.length}</b></span>
        <span style={{ borderLeft: '4px solid #1d7a43', paddingLeft: 8 }}>Done: <b>{dayAppts.filter((a) => a.status === 'Completed').length}</b></span>
      </div>
      <div className="evs-bar" style={{ gap: 8, justifyContent: 'flex-start' }} data-testid="token-date-bar">
        <button type="button" onClick={() => shift(-1)} className="inv-act" style={{ height: 28, padding: '0 12px', fontSize: 12 }}>Previous day</button>
        <input type="date" value={t} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="Token date" style={ctl} />
        <button type="button" onClick={() => shift(1)} className="inv-act" style={{ height: 28, padding: '0 12px', fontSize: 12 }}>Next day</button>
        {!isToday && <button type="button" onClick={() => setDate('')} className="inv-top">Today</button>}
        <span style={{ marginLeft: 'auto', fontSize: 12, color: '#4a5b6e' }}>{nice} · {dayAppts.length} token{dayAppts.length === 1 ? '' : 's'} · {dayAppts.filter((a) => a.status === 'Completed').length} done</span>
      </div>
      {!isToday && <p className="evs-note">{t < today ? 'Past day: view only.' : 'Future day: view only. Tokens are called on the day itself.'}</p>}
      {msg && <p className={`evs-note ${msg.k === 'err' ? 'bad' : 'ok'}`} role={msg.k === 'err' ? 'alert' : 'status'}>{msg.t}</p>}
      {cards.length === 0 && <p className="evs-note">No doctor has OPD or tokens on this date.</p>}
      <div className="evs-panel" style={{ minHeight: 0, padding: '10px 14px 18px' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(420px, 1fr))', gap: 14 }} data-testid="token-board">
          {cards.map((c) => (
            <section key={c.d.id} data-doctor={c.d.name} style={{ border: '1px solid #cfd8e3', background: '#fff' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '7px 12px', background: '#bad7f2', color: '#0d3b6e' }}>
                <div><b style={{ fontSize: 13 }}>{c.d.name}</b><div style={{ fontSize: 11 }}>{deptName(db, c.d.departmentId)} · {c.mine.length} token{c.mine.length === 1 ? '' : 's'} issued</div></div>
                {c.onLeave ? <b style={{ fontSize: 11, color: '#c62828' }}>On leave</b> : <button type="button" className="inv-top" style={{ opacity: !isToday || !c.queue.length || !!c.serving ? 0.5 : 1 }} disabled={!isToday || !c.queue.length || !!c.serving} data-testid={`call-next-${c.d.id}`}
                  onClick={() => { try { callPatient(c.queue[0].id); setMsg({ k: 'ok', t: `${tokenLabel(c.queue[0].tokenNo)} called for ${c.d.name}` }); } catch (e) { setMsg({ k: 'err', t: errMsg(e) }); } }}>Call next</button>}
              </div>
              <div style={{ padding: 12 }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0,1fr))', gap: 8, textAlign: 'center' }}>
                  <div style={{ padding: '6px 4px', border: '1px solid #bccde0', borderTop: '3px solid #1e9bea', background: '#f5f8fc' }}><div className="evs-sub">Now serving</div><b style={{ fontSize: 20, color: '#0d59a0' }} data-testid="now-serving">{c.serving ? tokenLabel(c.serving.tokenNo) : '-'}</b></div>
                  <div style={{ padding: '6px 4px', border: '1px solid #bccde0', borderTop: '3px solid #d98a3a', background: '#f5f8fc' }}><div className="evs-sub">Next</div><b style={{ fontSize: 20, color: '#9a5a17' }}>{c.queue[0] ? tokenLabel(c.queue[0].tokenNo) : '-'}</b></div>
                  <div style={{ padding: '6px 4px', border: '1px solid #bccde0', borderTop: '3px solid #6b7480', background: '#f5f8fc' }}><div className="evs-sub">Waiting</div><b style={{ fontSize: 20, color: '#2f3b49' }}>{c.queue.length}</b></div>
                </div>
                {c.serving && isToday && <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 10, fontSize: 12.5 }}><span>{fullName(patientOf(db, c.serving.patientId))} is with the doctor</span><button type="button" className="inv-top" onClick={() => setCompleting(c.serving!)}>Complete</button></div>}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                  {[...c.mine].sort((a, b) => Number(a.tokenNo) - Number(b.tokenNo)).map((a) => (
                    <button key={a.id} type="button" onClick={() => setSlip(a)} title={`${fullName(patientOf(db, a.patientId))} - ${a.status}`} data-token={tokenLabel(a.tokenNo)}
                      style={{ padding: '3px 10px', border: '1px solid', fontSize: 11.5, fontWeight: 600, ...tokenStyle(a.status) }}>{tokenLabel(a.tokenNo)}</button>
                  ))}
                  {!c.mine.length && <span className="evs-sub">No token issued {isToday ? 'yet' : 'on this date'}.</span>}
                </div>
                <p className="evs-sub" style={{ marginTop: 8 }}>Click a token to open its slip. Amber = waiting, blue = with doctor, green = done, struck out = cancelled or no-show.</p>
              </div>
            </section>
          ))}
        </div>
      </div>
      <TokenSlip appt={slip} onClose={() => setSlip(null)} />
      <CompleteVisitModal appt={completing} onClose={() => setCompleting(null)} onDone={(m) => setMsg({ k: 'ok', t: m })} />
    </div>
  );
}
