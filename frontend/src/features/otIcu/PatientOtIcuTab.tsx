"use client";
/**
 * "OT & ICU" tab of Patient Details. Everything is grouped by IPD admission (same admission id as the bed, rounds and bill):
 * the doctor's OT request and ICU transfer buttons for the open admission, OT history, ICU stays / requests / chart and
 * the date-wise OT, ICU and bed-move activity.
 */
import React, { useState } from 'react';
import Link from 'next/link';
import { type Db, type Row } from '@/data/db';
import { staffName } from '@/data/receptionActions';
import { admissionNoOf, bedText } from '@/data/ipd';
import { icuChargesOf, icuNotesOf, icuStays, icuTypeOf, inIcu, otEnd, otIcuActivity, otIcuCan, otOfAdmission, otPriority } from '@/data/otIcu';
import { Btn, money, useIpdUser } from '@/features/ipd/parts';
import { Badge, IcuRecommendDialog, OtRequestDialog, dt } from './parts';
import { OtDetail, otStatus } from './OtRequestsPage';
import { IcuChartDialog, IcuNotesTable } from './IcuPatientsPage';

const H = ({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) => (
  <h4 className="flex items-center justify-between" style={{ fontSize: 13, fontWeight: 700, color: '#0d3b6e', borderBottom: '2px solid #bad7f2', padding: '4px 0', margin: '12px 0 8px' }}><span>{children}</span>{right}</h4>
);

export default function PatientOtIcuTab({ db, patientId }: { db: Db; patientId: string }) {
  const user = useIpdUser();
  const adms = db.admissions.filter((a) => a.patientId === patientId).sort((a, b) => (a.status === 'Admitted' ? -1 : b.status === 'Admitted' ? 1 : String(b.admittedAt).localeCompare(String(a.admittedAt))));
  const [dlg, setDlg] = useState<{ kind: 'ot' | 'toIcu' | 'toWard' | 'chart'; a: Row } | null>(null);
  const [msg, setMsg] = useState('');
  const [openOt, setOpenOt] = useState('');
  if (!adms.length) return <p className="evs-none">This patient has no IPD admission. OT and ICU are linked to an admission.</p>;
  return (
    <div data-testid="ot-icu-tab">
      {msg && <p className="evs-note ok" role="status" style={{ margin: '0 0 10px' }} data-testid="oticu-ok">✓ {msg}</p>}
      {adms.map((a) => {
        const open = a.status === 'Admitted'; const icuNow = inIcu(db, a);
        const ots = otOfAdmission(db, a.id); const stays = icuStays(db, a); const reqs = db.icuRequests.filter((r) => r.admissionId === a.id).sort((x, y) => String(y.requestedAt).localeCompare(String(x.requestedAt)));
        const notes = icuNotesOf(db, a.id); const charges = icuChargesOf(db, a.id); const acts = otIcuActivity(db, a.id);
        const pendingIcu = reqs.find((r) => r.status === 'Recommended');
        return (
          <div key={a.id} className="evp-card" style={{ marginBottom: 14 }} data-testid={`oticu-adm-${admissionNoOf(a)}`}>
            <div className="evp-card-h"><span><b>{admissionNoOf(a)}</b> · {a.wardName} · {a.bedNumber} <span className="evp-sub">· {staffName(db, a.doctorId)} · admitted {dt(a.admittedAt)}</span> {icuNow && <Badge v={`In ${icuTypeOf(db, a)}`} />}</span>
              <Badge v={open ? 'Admitted' : String(a.status)} /></div>

            {open && <div className="flex gap-2 flex-wrap" style={{ margin: '6px 0 4px' }}>
              {otIcuCan.request(user) && <Btn small onClick={() => setDlg({ kind: 'ot', a })} testid="oticu-request-ot"><span>Request OT</span></Btn>}
              {otIcuCan.request(user) && !icuNow && !pendingIcu && <Btn small color="#b3261e" onClick={() => setDlg({ kind: 'toIcu', a })} testid="oticu-recommend-icu"><span>Request ICU Transfer</span></Btn>}
              {otIcuCan.request(user) && icuNow && !pendingIcu && <Btn small color="#d98a3a" onClick={() => setDlg({ kind: 'toWard', a })} testid="oticu-recommend-ward"><span>Request Ward Transfer</span></Btn>}
              {icuNow && <Btn small color="#3a46b5" onClick={() => setDlg({ kind: 'chart', a })} testid="oticu-chart"><span>ICU Chart</span></Btn>}
              {pendingIcu && <span className="evs-sub" style={{ alignSelf: 'center' }}><Badge v="Recommended" /> {pendingIcu.reqNo}: {pendingIcu.direction === 'To ICU' ? `to ${pendingIcu.icuType}` : 'to ward'}, waiting for Bed Transfer · <Link href="/ot/icu/icu-patients" className="evs-link">ICU Patients</Link></span>}
              {!otIcuCan.request(user) && <span className="evs-sub" style={{ alignSelf: 'center' }}>OT requests and ICU transfers are raised by the doctor.</span>}
            </div>}

            <H right={<Link href="/ot/scheduling/booking" className="evs-link">OT Management</Link>}>OT History ({ots.length})</H>
            <table className="evs-table" data-testid="oticu-ot-table">
              <thead><tr>{['OT No.', 'Procedure', 'Priority', 'Requested', 'Scheduled / OT', 'Surgeon / Anaesth.', 'Status', ''].map((h) => <th key={h}>{h}</th>)}</tr></thead>
              <tbody>
                {ots.map((r) => (<React.Fragment key={r.id}>
                  <tr><td><b>{r.otNo}</b></td><td><b>{r.procedureDone || r.procedure}</b><div className="evs-sub">{r.reason}</div></td><td><Badge v={otPriority(r.priority)} /></td>
                    <td style={{ whiteSpace: 'nowrap' }}>{dt(r.requestedAt)}<div className="evs-sub">{staffName(db, r.doctorId)}</div></td>
                    <td style={{ whiteSpace: 'nowrap' }}>{r.scheduledAt ? <>{dt(r.scheduledAt)}<div className="evs-sub">{r.otRoom} · till {new Date(otEnd(r)).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</div></> : <span className="evs-sub">planned {r.plannedDate}</span>}</td>
                    <td>{r.surgeonId ? `${staffName(db, r.surgeonId)} / ${staffName(db, r.anaesthetistId)}` : '-'}</td>
                    <td><Badge v={otStatus(r)} />{r.status === 'Requested' && <div className="evs-sub">waiting for Reception</div>}{(r.rejectReason || r.cancelReason) && <div className="evs-sub">{r.rejectReason || r.cancelReason}</div>}{r.status === 'Completed' && <div className="evs-sub">{r.billable ? money(r.chargeAmount) : 'not billable'}</div>}</td>
                    <td><button type="button" className="evs-link" onClick={() => setOpenOt(openOt === r.id ? '' : r.id)} data-testid={`oticu-ot-view-${r.otNo}`}>{openOt === r.id ? 'Hide' : 'Details'}</button></td></tr>
                  {openOt === r.id && <tr><td colSpan={8} style={{ background: '#f8fafc' }}><OtDetail db={db} r={r} /></td></tr>}
                </React.Fragment>))}
                {!ots.length && <tr><td colSpan={8} className="evs-none">No OT procedure for this admission.</td></tr>}
              </tbody>
            </table>

            <H right={<Link href="/ot/icu/icu-patients" className="evs-link">ICU Patients</Link>}>ICU ({stays.length} stay{stays.length === 1 ? '' : 's'})</H>
            {stays.length > 0 && <table className="evs-table" style={{ marginBottom: 8 }}><thead><tr><th>ICU bed</th><th>From</th><th>To</th><th>Days</th><th>Rate / day</th></tr></thead>
              <tbody>{stays.map((s, k) => <tr key={k}><td>{bedText(db, s.bedId)}</td><td>{dt(s.from)}</td><td>{icuNow && k === stays.length - 1 ? <b>in ICU now</b> : dt(s.to)}</td><td>{s.days}</td><td>{money(s.price)}</td></tr>)}</tbody></table>}
            {reqs.length > 0 && <table className="evs-table" style={{ marginBottom: 8 }} data-testid="oticu-icu-req"><thead><tr><th>Req. No.</th><th>Move</th><th>Reason</th><th>Doctor</th><th>Status</th></tr></thead>
              <tbody>{reqs.map((r) => <tr key={r.id}><td><b>{r.reqNo}</b><div className="evs-sub">{dt(r.requestedAt)}</div></td><td>{r.direction === 'To ICU' ? `Ward → ${r.icuType}` : 'ICU → Ward'}<div className="evs-sub">{r.fromText}{r.toText ? ` → ${r.toText}` : ''}</div></td><td>{r.reason}{r.cancelReason ? <div className="evs-sub">Cancelled: {r.cancelReason}</div> : null}</td><td>{staffName(db, r.doctorId)}</td><td><Badge v={String(r.status)} />{r.doneAt && <div className="evs-sub">{dt(r.doneAt)}</div>}</td></tr>)}</tbody></table>}
            {notes.length > 0 && <><div className="evs-sub" style={{ margin: '4px 0' }}><b>ICU chart</b> (vitals, observations, nursing care, doctor rounds)</div><IcuNotesTable db={db} notes={notes} /></>}
            {charges.length > 0 && <p className="evs-sub" style={{ marginTop: 6 }}><b>ICU service charges:</b> {charges.map((c) => `${c.name} x${c.qty} (${c.date})`).join(', ')} · total {money(charges.reduce((s, c) => s + Number(c.amount || 0), 0))}</p>}
            {!stays.length && !reqs.length && <p className="evs-none" style={{ padding: '6px 0' }}>No ICU stay for this admission.</p>}

            <H>OT / ICU Activity ({acts.length})</H>
            <ol className="evp-tl" data-testid="oticu-activity">
              {acts.map((e) => <li key={e.id}><span className="evp-dot" style={{ background: /^OT/.test(e.type) ? '#3a46b5' : /^ICU/.test(e.type) ? '#b3261e' : '#9aa4b0' }} /><div><p className="evp-tl-t">{e.type}</p><p className="evp-sub">{e.text}{e.reason ? ` · ${e.reason}` : ''}</p><p className="evp-sub" style={{ color: '#8a94a0' }}>{dt(e.at)} · {e.by}</p></div></li>)}
              {!acts.length && <li className="evp-sub">Nothing recorded yet.</li>}
            </ol>
          </div>
        );
      })}
      {dlg?.kind === 'ot' && <OtRequestDialog db={db} a={dlg.a} user={user} onClose={() => setDlg(null)} onDone={setMsg} />}
      {(dlg?.kind === 'toIcu' || dlg?.kind === 'toWard') && <IcuRecommendDialog db={db} a={dlg.a} direction={dlg.kind === 'toIcu' ? 'To ICU' : 'To Ward'} user={user} onClose={() => setDlg(null)} onDone={setMsg} />}
      {dlg?.kind === 'chart' && <IcuChartDialog a={db.admissions.find((x) => x.id === dlg.a.id) || dlg.a} user={user} onClose={() => setDlg(null)} onDone={() => undefined} />}
    </div>
  );
}
