"use client";

/**
 * Insurance Billing and TPA Claims.
 *
 * An insurance bill is an ordinary bill whose payer is an insurer or TPA: the claimed part is receivable from the
 * insurer and the rest (co-pay, non-medical items, disallowed amounts) stays with the patient. A claim walks through
 * pre-authorisation, submission, queries, approval and settlement; each move is logged with who did it.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { ArrowRight, Download, Eye, FileText, IndianRupee, Plus, Printer, Shield } from 'lucide-react';
import { useMounted } from '@/features/admin/ui';
import { useDb } from '@/data/db';
import { useFin, type FRec } from '@/data/finance/store';
import {
  CLAIM_STAGES, PAY_MODES, claimNext, claimOf, collectPayment, createClaim, moveClaim, num, patientName, settleClaim,
} from '@/data/finance/engine';
import {
  ActionDialog, Bar, Btn, Cell, Dialog, Fld, Footer, IconBtn, InfoBox, Kpi, Kpis, Loading, LogDialog, Note, FPBtn, FinPage, FinPill, Section, Stat, Table,
  dateTime, downloadCsv, errText, fmtDate, match, rs, usePager, useFinUser, type Msg,
} from './ui';
import { printFin, printInvoice } from './print';

const accountOptions = (fin: ReturnType<typeof useFin>) => fin.accounts.filter((a) => a.status === 'Active').map((a) => a.name);
const accountIdOf = (fin: ReturnType<typeof useFin>, name: string) => fin.accounts.find((a) => a.name === name)?.id;

// ================================================================ Insurance Billing
export function InsuranceBillingPage() {
  const db = useDb(); const fin = useFin(); const mounted = useMounted(); const user = useFinUser();
  const [tab, setTab] = useState('bills'); const [q, setQ] = useState(''); const [insurer, setInsurer] = useState(''); const [st, setSt] = useState('');
  const [msg, setMsg] = useState<Msg>(null); const [view, setView] = useState<FRec | null>(null); const [pay, setPay] = useState<FRec | null>(null); const [claimOn, setClaimOn] = useState<FRec | null>(null);
  const bills = useMemo(() => fin.bills.filter((b) => b.payerType === 'Insurance / TPA' && b.status !== 'Cancelled').reverse(), [fin.bills]);
  const list = useMemo(() => bills.filter((b) => (!insurer || b.insurer === insurer) && (!st || b.status === st) && match(q, b.no, b.invoiceNo, patientName(db, b.patientId), b.insurer, b.tpa, b.policyNo)), [bills, insurer, st, q, db]);
  const pg = usePager(list);
  if (!mounted) return <Loading />;
  const run = (fn: () => void, t: string) => { try { fn(); setPay(null); setMsg({ t }); } catch (e) { setMsg({ t: errText(e), bad: true }); } };
  const insurers = Array.from(new Set(bills.map((b) => String(b.insurer)).filter(Boolean)));
  const byInsurer = insurers.map((i) => {
    const rows = bills.filter((b) => b.insurer === i);
    const claims = fin.claims.filter((c) => rows.some((b) => b.id === c.billId));
    return { i, bills: rows.length, billed: rows.reduce((a, b) => a + num(b.net), 0), claimed: claims.reduce((a, c) => a + num(c.claimed), 0), settled: claims.reduce((a, c) => a + num(c.settled), 0), due: rows.reduce((a, b) => a + num(b.balance), 0) };
  }).sort((a, b) => b.billed - a.billed);
  return (
    <FinPage title="Insurance Billing" section="Insurance & Claims" testid="ins" tab={tab} onTab={setTab}
      tabs={[['bills', `INSURANCE BILLS (${bills.length})`], ['payers', `PAYER-WISE SUMMARY (${insurers.length})`]]}
      info={<><Stat label="Insurance billed" value={rs(bills.reduce((a, b) => a + num(b.net), 0))} color="#5b4fc7" />
        <Stat label="Receivable from insurers" value={rs(bills.reduce((a, b) => a + num(b.balance), 0))} color="#c62828" />
        <Stat label="Claims open" value={fin.claims.filter((c) => !['Settled', 'Rejected'].includes(String(c.status))).length} color="#d98a3a" /></>}>
      <Note msg={msg} testid="ins" />
      {tab === 'bills' && <>
        <Bar q={q} setQ={setQ} placeholder="Bill no., invoice, patient, insurer, policy" testid="ins"
          right={<Btn small onClick={() => downloadCsv('insurance-bills', ['Bill', 'Invoice', 'Date', 'Patient', 'Insurer', 'TPA', 'Policy', 'Net', 'Claimed', 'Settled', 'Patient share', 'Balance', 'Claim status'], list.map((b) => { const c = claimOf(fin, b.id); return [b.no, b.invoiceNo, b.date, patientName(db, b.patientId), b.insurer, b.tpa, b.policyNo, b.net, c?.claimed || 0, c?.settled || 0, c ? num(b.net) - num(c.claimed) : num(b.net), b.balance, c?.status || 'No claim']; }))}><Download size={13} /><span>CSV</span></Btn>}>
          <select value={insurer} onChange={(e) => setInsurer(e.target.value)} data-testid="ins-insurer"><option value="">All insurers</option>{insurers.map((i) => <option key={i}>{i}</option>)}</select>
          <select value={st} onChange={(e) => setSt(e.target.value)}><option value="">All statuses</option>{['Draft', 'Unpaid', 'Partially Paid', 'Paid'].map((x) => <option key={x}>{x}</option>)}</select>
        </Bar>
        <Table testid="ins-table" head={['SN', 'Bill No.', 'Date', 'Patient', 'Insurer / TPA', 'Policy No.', 'Net', 'Claimed', 'Patient Share', 'Balance', 'Claim', 'Action']}
          empty={!list.length && (bills.length ? 'No insurance bill matches.' : 'No insurance bill yet. Raise a bill with the payer "Insurance / TPA".')}>
          {pg.rows.map((b, i) => { const c = claimOf(fin, b.id); const share = c ? num(b.net) - num(c.claimed) : num(b.net); return (
            <tr key={b.id}><td>{pg.offset + i + 1}</td><td><b>{b.no}</b><div className="evs-sub">{b.invoiceNo}</div></td><td>{fmtDate(b.date)}</td><td>{patientName(db, b.patientId)}</td>
              <td>{b.insurer}<div className="evs-sub">{b.tpa}</div></td><td>{b.policyNo}</td><td className="num">{rs(b.net)}</td><td className="num">{rs(c?.claimed || 0)}</td>
              <td className="num">{rs(share)}</td><td className="num" style={{ color: b.balance > 0 ? '#c62828' : undefined, fontWeight: 700 }}>{rs(b.balance)}</td>
              <td>{c ? <><b>{c.no}</b> <FinPill status={c.status} /></> : <FinPill status="Pending" />}</td>
              <td><span className="inline-flex gap-1.5"><IconBtn title="View" color="#1b7fc7" onClick={() => setView(b)} testid={`ins-view-${i}`}><Eye size={15} /></IconBtn>
                {!c && b.status !== 'Draft' && <FPBtn perm="claim.manage" small color="#5b4fc7" onClick={() => setClaimOn(b)} testid={`ins-claim-${i}`}><Shield size={12} /><span>Raise Claim</span></FPBtn>}
                {b.balance > 0 && b.status !== 'Draft' && <FPBtn perm="payment.collect" small color="#1d7a43" onClick={() => setPay(b)} testid={`ins-pay-${i}`}><IndianRupee size={12} /><span>Patient Share</span></FPBtn>}
                <IconBtn title="Print" color="#3d4a5c" onClick={() => printInvoice(db, b)}><Printer size={14} /></IconBtn></span></td></tr>); })}
        </Table>
        {pg.pager}
      </>}
      {tab === 'payers' && <>
        <Kpis>
          <Kpi label="Insurers / TPAs billed" value={insurers.length} color="#5b4fc7" />
          <Kpi label="Claimed" value={rs(fin.claims.reduce((a, c) => a + num(c.claimed), 0))} color="#0d59a0" />
          <Kpi label="Settled" value={rs(fin.claims.reduce((a, c) => a + num(c.settled), 0))} color="#1d7a43" />
          <Kpi label="Disallowed / written off" value={rs(fin.claims.filter((c) => c.status === 'Settled').reduce((a, c) => a + num(c.shortfall), 0))} color="#c62828" />
        </Kpis>
        <Table testid="ins-payer-table" head={['SN', 'Insurer / TPA', 'Bills', 'Billed', 'Claimed', 'Settled', 'Outstanding']} empty={!byInsurer.length && 'No insurance bill yet.'}>
          {byInsurer.map((r, i) => <tr key={r.i}><td>{i + 1}</td><td><b>{r.i}</b></td><td>{r.bills}</td><td className="num">{rs(r.billed)}</td><td className="num">{rs(r.claimed)}</td>
            <td className="num" style={{ color: '#1d7a43' }}>{rs(r.settled)}</td><td className="num" style={{ color: r.due > 0 ? '#c62828' : undefined, fontWeight: 700 }}>{rs(r.due)}</td></tr>)}
        </Table>
      </>}
      {view && <Dialog title={`Insurance Bill · ${view.no}`} onClose={() => setView(null)} testid="ins-v" width={900}>
        <InfoBox><Cell k="Patient" v={patientName(db, view.patientId)} /><Cell k="Insurer" v={view.insurer} /><Cell k="TPA" v={view.tpa} /><Cell k="Policy No." v={view.policyNo} />
          <Cell k="Net payable" v={rs(view.net)} /><Cell k="Balance" v={rs(view.balance)} /></InfoBox>
        {(() => { const c = claimOf(fin, view.id); return c ? (
          <Section title={`Claim ${c.no}`}>
            <InfoBox><Cell k="Status" v={<FinPill status={c.status} />} /><Cell k="Pre-auth" v={`${c.preauthNo || '-'}${c.preauthAmount ? ` · ${rs(c.preauthAmount)}` : ''}`} /><Cell k="Claim no." v={c.claimNo} />
              <Cell k="Claimed" v={rs(c.claimed)} /><Cell k="Approved" v={rs(c.approved)} /><Cell k="Settled" v={rs(c.settled)} /></InfoBox>
          </Section>) : <p className="fin-warn">No claim has been raised on this bill yet.</p>; })()}
        <table className="evs-table"><thead><tr>{['#', 'Particulars', 'Category', 'Qty', 'Rate', 'Amount'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{view.lines.map((l: FRec, i: number) => <tr key={i}><td>{i + 1}</td><td>{l.name}</td><td><FinPill status={l.category} /></td><td>{l.qty}</td><td className="num">{rs(l.rate)}</td><td className="num">{rs(l.amount)}</td></tr>)}</tbody></table>
        <Footer><Btn color="#6b7480" onClick={() => setView(null)}><span>Close</span></Btn><Btn color="#3d4a5c" onClick={() => printInvoice(db, view)}><Printer size={13} /><span>Print</span></Btn></Footer>
      </Dialog>}
      {pay && <ActionDialog title={`Patient share · ${pay.no}`} confirm="Receive Payment" color="#1d7a43" onClose={() => setPay(null)} testid="ins-payd"
        intro={<p>Balance due <b>{rs(pay.balance)}</b> from {patientName(db, pay.patientId)} (co-pay, non-medical items or a disallowed amount).</p>}
        fields={[{ key: 'mode', label: 'Mode', req: true, type: 'select', options: PAY_MODES, initial: 'Cash' }, { key: 'amount', label: 'Amount (Rs.)', req: true, type: 'number', initial: String(pay.balance) },
          { key: 'account', label: 'Received into', type: 'select', options: accountOptions(fin) }, { key: 'ref', label: 'Reference' }]}
        onSubmit={(v) => run(() => collectPayment(pay.id, { mode: v.mode, amount: v.amount, ref: v.ref, accountId: accountIdOf(fin, v.account) }, user), `${rs(v.amount)} received on ${pay.no}.`)} />}
      {claimOn && <ClaimDialog bill={claimOn} onClose={() => setClaimOn(null)} onDone={(t) => { setClaimOn(null); setMsg({ t }); }} />}
    </FinPage>
  );
}

// ================================================================ TPA Claims
export function TpaClaimsPage() {
  const db = useDb(); const fin = useFin(); const mounted = useMounted(); const user = useFinUser();
  const urlBill = useSearchParams().get('bill') || '';
  const [q, setQ] = useState(''); const [st, setSt] = useState(''); const [insurer, setInsurer] = useState('');
  const [msg, setMsg] = useState<Msg>(null); const [act, setAct] = useState<{ k: string; c: FRec } | null>(null); const [log, setLog] = useState<FRec | null>(null); const [newOn, setNewOn] = useState<FRec | null>(null);
  useEffect(() => { if (!urlBill) return; const b = fin.bills.find((x) => x.id === urlBill); if (b && !claimOf(fin, b.id)) setNewOn(b); }, [urlBill]); // eslint-disable-line react-hooks/exhaustive-deps
  const list = useMemo(() => fin.claims.slice().reverse().filter((c) => (!st || c.status === st) && (!insurer || c.insurer === insurer)
    && match(q, c.no, c.billNo, c.claimNo, c.preauthNo, c.policyNo, patientName(db, c.patientId), c.insurer, c.tpa)), [fin.claims, st, insurer, q, db]);
  const pg = usePager(list);
  if (!mounted) return <Loading />;
  const run = (fn: () => void, t: string) => { try { fn(); setAct(null); setMsg({ t }); } catch (e) { setMsg({ t: errText(e), bad: true }); } };
  const claimable = fin.bills.filter((b) => !['Draft', 'Cancelled'].includes(String(b.status)) && !claimOf(fin, b.id));
  return (
    <FinPage title="TPA Claims" section="Insurance & Claims" testid="cl"
      info={<><Stat label="Open claims" value={fin.claims.filter((c) => !['Settled', 'Rejected'].includes(String(c.status))).length} color="#d98a3a" />
        <Stat label="Claimed" value={rs(fin.claims.reduce((a, c) => a + num(c.claimed), 0))} color="#0d59a0" />
        <Stat label="Settled" value={rs(fin.claims.reduce((a, c) => a + num(c.settled), 0))} color="#1d7a43" />
        <Stat label="Rejected" value={fin.claims.filter((c) => c.status === 'Rejected').length} color="#c62828" /></>}
      actions={<FPBtn perm="claim.manage" onClick={() => setNewOn(claimable[claimable.length - 1] || null)} disabled={!claimable.length} testid="cl-new"><Plus size={14} /><span>New Claim</span></FPBtn>}>
      <Note msg={msg} testid="cl" />
      <Kpis>{CLAIM_STAGES.map((s) => <Kpi key={s} label={s} value={fin.claims.filter((c) => c.status === s).length} color={s === 'Rejected' ? '#c62828' : s === 'Settled' ? '#1d7a43' : '#1e9bea'} onClick={() => setSt(st === s ? '' : s)} />)}</Kpis>
      <Bar q={q} setQ={setQ} placeholder="Claim no., bill, pre-auth, policy, patient, insurer" testid="cl"
        right={<Btn small onClick={() => downloadCsv('tpa-claims', ['Claim', 'Date', 'Bill', 'Patient', 'Insurer', 'TPA', 'Policy', 'Pre-auth', 'Claim No.', 'Claimed', 'Approved', 'Settled', 'Shortfall', 'Status'], list.map((c) => [c.no, c.date, c.billNo, patientName(db, c.patientId), c.insurer, c.tpa, c.policyNo, c.preauthNo, c.claimNo, c.claimed, c.approved, c.settled, c.shortfall || 0, c.status]))}><Download size={13} /><span>CSV</span></Btn>}>
        <select value={st} onChange={(e) => setSt(e.target.value)} data-testid="cl-status"><option value="">All stages</option>{CLAIM_STAGES.map((s) => <option key={s}>{s}</option>)}</select>
        <select value={insurer} onChange={(e) => setInsurer(e.target.value)}><option value="">All insurers</option>{Array.from(new Set(fin.claims.map((c) => String(c.insurer)))).map((i) => <option key={i}>{i}</option>)}</select>
      </Bar>
      <Table testid="cl-table" head={['SN', 'Claim No.', 'Date', 'Bill', 'Patient', 'Insurer / TPA', 'Pre-auth', 'Claimed', 'Approved', 'Settled', 'Stage', 'Next Step']}
        empty={!list.length && (fin.claims.length ? 'No claim matches.' : 'No claim yet. Raise one from an insurance bill.')}>
        {pg.rows.map((c, i) => <tr key={c.id}><td>{pg.offset + i + 1}</td><td><b>{c.no}</b><div className="evs-sub">{c.claimNo || 'not submitted'}</div></td><td>{fmtDate(c.date)}</td>
          <td>{c.billNo}<div className="evs-sub">{c.invoiceNo}</div></td><td>{patientName(db, c.patientId)}</td><td>{c.insurer}<div className="evs-sub">{c.tpa}</div></td>
          <td>{c.preauthNo || '-'}<div className="evs-sub">{c.preauthAmount ? rs(c.preauthAmount) : ''}</div></td><td className="num">{rs(c.claimed)}</td><td className="num">{rs(c.approved)}</td>
          <td className="num" style={{ color: c.settled > 0 ? '#1d7a43' : undefined }}>{rs(c.settled)}</td><td><FinPill status={c.status} /></td>
          <td><span className="inline-flex flex-wrap gap-1.5">
            {claimNext(c.status).map((to) => <FPBtn key={to} perm={to === 'Settled' ? 'claim.settle' : 'claim.manage'} small color={to === 'Rejected' ? '#c62828' : to === 'Settled' ? '#1d7a43' : '#0d59a0'} onClick={() => setAct({ k: to, c })} testid={`cl-${to.replace(/\W/g, '')}-${i}`}><span>{to}</span><ArrowRight size={11} /></FPBtn>)}
            <IconBtn title="History" color="#0d3b6e" onClick={() => setLog(c)}><Eye size={15} /></IconBtn>
            <IconBtn title="Print claim form" color="#3d4a5c" onClick={() => printClaim(db, c)}><Printer size={14} /></IconBtn></span></td></tr>)}
      </Table>
      {pg.pager}
      {act && act.k !== 'Settled' && <StageDialog claim={act.c} to={act.k} onClose={() => setAct(null)} onRun={run} user={user} />}
      {act?.k === 'Settled' && <ActionDialog title={`Settle claim ${act.c.no}`} confirm="Record Settlement" color="#1d7a43" onClose={() => setAct(null)} testid="cl-set"
        intro={<p>Approved {rs(act.c.approved)} against a claim of {rs(act.c.claimed)}. Anything not settled is either billed to the patient or written off.</p>}
        fields={[{ key: 'settled', label: 'Amount settled (Rs.)', req: true, type: 'number', initial: String(act.c.approved) }, { key: 'tds', label: 'TDS deducted (Rs.)', type: 'number', initial: '0' },
          { key: 'mode', label: 'Received by', req: true, type: 'select', options: ['NEFT / RTGS', 'Cheque', 'Net Banking'], initial: 'NEFT / RTGS' }, { key: 'account', label: 'Received into', type: 'select', options: accountOptions(fin) },
          { key: 'ref', label: 'UTR / cheque no.' }, { key: 'to', label: 'Shortfall', req: true, type: 'select', options: ['Bill the patient', 'Write off'], initial: 'Bill the patient' }, { key: 'remarks', label: 'Remarks', type: 'textarea' }]}
        onSubmit={(v) => run(() => settleClaim(act.c.id, { settled: v.settled, tds: v.tds, mode: v.mode, ref: v.ref, accountId: accountIdOf(fin, v.account), toPatient: v.to === 'Bill the patient', remarks: v.remarks }, user), `Claim ${act.c.no} settled for ${rs(v.settled)}.`)} />}
      {log && <LogDialog title={log.no} log={log.log || []} onClose={() => setLog(null)} />}
      {newOn && <ClaimDialog bill={newOn} onClose={() => setNewOn(null)} onDone={(t) => { setNewOn(null); setMsg({ t }); }} pickFrom={claimable} />}
    </FinPage>
  );
}

function StageDialog({ claim, to, onClose, onRun, user }: { claim: FRec; to: string; onClose: () => void; onRun: (fn: () => void, t: string) => void; user: ReturnType<typeof useFinUser> }) {
  const fields = to === 'Pre-Auth Approved' ? [{ key: 'preauthNo', label: 'Pre-authorisation No.', req: true }, { key: 'preauthAmount', label: 'Amount approved in pre-auth (Rs.)', type: 'number' as const, initial: String(claim.claimed) }]
    : to === 'Submitted' ? [{ key: 'claimNo', label: 'Claim No. given by the insurer / TPA', req: true, initial: claim.claimNo || '' }, { key: 'remarks', label: 'Remarks', type: 'textarea' as const }]
      : to === 'Query Raised' ? [{ key: 'query', label: 'Query raised', req: true, type: 'textarea' as const }]
        : to === 'Approved' ? [{ key: 'approved', label: 'Amount approved (Rs.)', req: true, type: 'number' as const, initial: String(claim.claimed) }, { key: 'remarks', label: 'Remarks', type: 'textarea' as const }]
          : [{ key: 'reason', label: 'Reason for rejection', req: true, type: 'textarea' as const }];
  const intro = to === 'Submitted' ? <p>The claim file goes to {claim.insurer}{claim.tpa ? ` through ${claim.tpa}` : ''}. The amount becomes receivable from the insurer.</p>
    : to === 'Rejected' ? <p>The claimed amount is billed back to the patient.</p>
      : <p>Claim {claim.no} on bill {claim.billNo} · claimed {rs(claim.claimed)}.</p>;
  return (
    <ActionDialog title={`${claim.no} · move to ${to}`} confirm={to} color={to === 'Rejected' ? '#c62828' : '#0d59a0'} onClose={onClose} testid="cl-stage" intro={intro} fields={fields}
      onSubmit={(v) => onRun(() => moveClaim(claim.id, to, v, user), `Claim ${claim.no} moved to ${to}.`)} />
  );
}

function ClaimDialog({ bill, onClose, onDone, pickFrom }: { bill: FRec; onClose: () => void; onDone: (t: string) => void; pickFrom?: FRec[] }) {
  const db = useDb(); const fin = useFin(); const user = useFinUser();
  const [billId, setBillId] = useState(bill.id);
  const b = fin.bills.find((x) => x.id === billId) || bill;
  const [f, setF] = useState({ insurer: bill.insurer || '', tpa: bill.tpa || '', policyNo: bill.policyNo || '', preauthNo: '', preauthAmount: '', claimed: String(bill.net), remarks: '' });
  const [err, setErr] = useState('');
  useEffect(() => { setF((x) => ({ ...x, insurer: b.insurer || x.insurer, tpa: b.tpa || x.tpa, policyNo: b.policyNo || x.policyNo, claimed: String(b.net) })); }, [billId]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k: string, v: string) => setF((x) => ({ ...x, [k]: v }));
  const share = num(b.net) - num(f.claimed);
  const go = () => { setErr(''); try { const c = createClaim({ billId, ...f }, user); onDone(`Claim ${c.no} created for ${rs(c.claimed)} on bill ${c.billNo}. Move it through pre-auth and submission.`); } catch (e) { setErr(errText(e)); } };
  return (
    <Dialog title="Raise Insurance / TPA Claim" onClose={onClose} testid="cl-new-d" width={860}>
      {err && <p className="evs-note bad" role="alert" data-testid="cl-new-error">{err}</p>}
      <div className="evs-grid2">
        {pickFrom && pickFrom.length > 1 && <Fld label="Bill" req wide>
          <select value={billId} onChange={(e) => setBillId(e.target.value)} data-testid="cl-new-bill">{pickFrom.map((x) => <option key={x.id} value={x.id}>{x.no} · {patientName(db, x.patientId)} · {rs(x.net)} · {x.payerType}</option>)}</select>
        </Fld>}
        <Fld label="Insurer" req><input value={f.insurer} onChange={(e) => set('insurer', e.target.value)} placeholder="e.g. Star Health" data-testid="cl-new-insurer" /></Fld>
        <Fld label="TPA"><input value={f.tpa} onChange={(e) => set('tpa', e.target.value)} placeholder="e.g. MediAssist" /></Fld>
        <Fld label="Policy No." req><input value={f.policyNo} onChange={(e) => set('policyNo', e.target.value)} data-testid="cl-new-policy" /></Fld>
        <Fld label="Pre-authorisation No." hint="Leave blank if the pre-auth is still awaited."><input value={f.preauthNo} onChange={(e) => set('preauthNo', e.target.value)} /></Fld>
        <Fld label="Pre-auth amount (Rs.)"><input type="number" min={0} value={f.preauthAmount} onChange={(e) => set('preauthAmount', e.target.value)} /></Fld>
        <Fld label="Amount claimed (Rs.)" req hint="The rest stays with the patient as co-pay or non-medical charges."><input type="number" min={1} value={f.claimed} onChange={(e) => set('claimed', e.target.value)} data-testid="cl-new-claimed" /></Fld>
        <Fld label="Remarks" wide><textarea rows={2} value={f.remarks} onChange={(e) => set('remarks', e.target.value)} /></Fld>
      </div>
      <div className="fin-banner"><div><span>Bill</span><b>{b.no}</b></div><div><span>Patient</span><b>{patientName(db, b.patientId)}</b></div><div><span>Bill net</span><b>{rs(b.net)}</b></div>
        <div><span>Claimed</span><b>{rs(f.claimed)}</b></div><div><span>Patient share</span><b style={{ color: share > 0 ? '#c62828' : undefined }}>{rs(share)}</b></div></div>
      <Footer><Btn color="#6b7480" onClick={onClose}><span>Cancel</span></Btn><FPBtn perm="claim.manage" onClick={go} testid="cl-new-save"><FileText size={13} /><span>Create Claim</span></FPBtn></Footer>
    </Dialog>
  );
}

const printClaim = (db: ReturnType<typeof useDb>, c: FRec) => printFin({
  title: 'INSURANCE CLAIM FORM', no: c.no, status: c.status,
  meta: [['Date', fmtDate(c.date)], ['Patient', patientName(db, c.patientId)], ['Insurer', c.insurer], ['TPA', c.tpa], ['Policy No.', c.policyNo], ['Pre-auth No.', c.preauthNo],
    ['Claim No.', c.claimNo], ['Hospital Bill', `${c.billNo}${c.invoiceNo ? ` / ${c.invoiceNo}` : ''}`], ['Stage', c.status]],
  columns: ['Particulars', 'Amount'],
  rows: [['Amount claimed', rs(c.claimed)], ['Amount approved', rs(c.approved)], ['Deduction at approval', rs(c.deduction)], ['Amount settled', rs(c.settled)], ['TDS deducted', rs(c.tds)], ['Shortfall', rs(c.shortfall || 0)]],
  totals: [['Claimed', rs(c.claimed)], ['Settled', rs(c.settled)]],
  notes: [c.query ? `Query: ${c.query}` : '', c.rejectReason ? `Rejected: ${c.rejectReason}` : '', c.remarks || '',
    `Stage history: ${(c.log || []).map((l: FRec) => `${l.action} (${dateTime(l.at)})`).join('; ')}`].filter(Boolean).join('\n'),
  signs: ['Prepared by', 'Insurance Desk', 'Authorised signatory'],
});
