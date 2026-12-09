"use client";

/**
 * Advance Payments, Payment Collection, Refund Management and Discount Approvals.
 *
 * Money in: an advance is held against the patient until it is used on a bill or refunded; a payment is received
 * against a final invoice and a receipt is numbered. Money out and write-downs (refunds, discounts above the counter
 * limit) are requested by the billing staff and approved by the Finance Manager or Finance Controller.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { BadgePercent, CheckCircle2, Download, Eye, IndianRupee, Plus, Printer, Undo2, Wallet, XCircle } from 'lucide-react';
import { useMounted } from '@/features/admin/ui';
import { useDb, type Row } from '@/data/db';
import { useFin, type FRec } from '@/data/finance/store';
import {
  DISCOUNT_LIMIT, DISCOUNT_REASONS, PAY_MODES, REFUND_REASONS,
  advanceBalance, advancesOf, applyAdvance, billsOf, collectAdvance, collectPayment, decideDiscount, decideRefund, dueOf, num, patientName, payRefund, requestDiscount, requestRefund,
} from '@/data/finance/engine';
import PatientPicker from '@/features/reception/PatientPicker';
import {
  ActionDialog, Bar, Btn, Cell, Dialog, Fld, Footer, IconBtn, InfoBox, Loading, LogDialog, Note, FPBtn, FinPage, FinPill, Pad, Section, Stat, Table,
  dateTime, downloadCsv, errText, fmtDate, match, rs, usePager, useFinUser, type Msg,
} from './ui';
import { printFin, printReceipt } from './print';

const today = () => new Date().toISOString().slice(0, 10);
const accountOptions = (fin: ReturnType<typeof useFin>) => fin.accounts.filter((a) => a.status === 'Active').map((a) => a.name);
const accountIdOf = (fin: ReturnType<typeof useFin>, name: string) => fin.accounts.find((a) => a.name === name)?.id;

// ================================================================ Advance Payments
export function AdvancePaymentsPage() {
  const db = useDb(); const fin = useFin(); const mounted = useMounted(); const user = useFinUser();
  const [tab, setTab] = useState('list'); const [q, setQ] = useState(''); const [st, setSt] = useState(''); const [msg, setMsg] = useState<Msg>(null);
  const [view, setView] = useState<FRec | null>(null); const [act, setAct] = useState<{ k: string; a: FRec } | null>(null);
  const list = useMemo(() => fin.advances.slice().reverse().filter((a) => (!st || a.status === st) && match(q, a.no, patientName(db, a.patientId), a.purpose, a.mode, a.ref)), [fin.advances, st, q, db]);
  const pg = usePager(list);
  if (!mounted) return <Loading />;
  const run = (fn: () => void, t: string) => { try { fn(); setAct(null); setMsg({ t }); } catch (e) { setMsg({ t: errText(e), bad: true }); } };
  const held = fin.advances.reduce((s, a) => s + num(a.balance), 0);
  return (
    <FinPage title="Advance Payments" section="Payments & Collections" testid="ad" tab={tab} onTab={setTab}
      tabs={[['list', `ADVANCES (${fin.advances.length})`], ['new', 'COLLECT ADVANCE']]}
      info={<><Stat label="Collected today" value={rs(fin.advances.filter((a) => a.date === today()).reduce((s, a) => s + num(a.amount), 0))} color="#1e9bea" />
        <Stat label="Held with the hospital" value={rs(held)} color="#5b4fc7" />
        <Stat label="Fully used" value={fin.advances.filter((a) => a.status === 'Fully Used').length} color="#1d7a43" /></>}
      actions={<FPBtn perm="advance.collect" onClick={() => setTab('new')} testid="ad-new"><Plus size={14} /><span>Collect Advance</span></FPBtn>}>
      <Note msg={msg} testid="ad" />
      {tab === 'list' && <>
        <Bar q={q} setQ={setQ} placeholder="Advance no., patient, purpose, reference" testid="ad"
          right={<Btn small onClick={() => downloadCsv('advances', ['Advance', 'Date', 'Patient', 'Purpose', 'Mode', 'Amount', 'Used', 'Refunded', 'Balance', 'Status'], list.map((a) => [a.no, a.date, patientName(db, a.patientId), a.purpose, a.mode, a.amount, a.used, a.refunded, a.balance, a.status]))}><Download size={13} /><span>CSV</span></Btn>}>
          <select value={st} onChange={(e) => setSt(e.target.value)} data-testid="ad-status"><option value="">All statuses</option>{['Available', 'Partly Used', 'Fully Used', 'Refunded'].map((x) => <option key={x}>{x}</option>)}</select>
        </Bar>
        <Table testid="ad-table" head={['SN', 'Advance No.', 'Date', 'Patient', 'Purpose', 'Mode', 'Amount', 'Used', 'Refunded', 'Balance', 'Status', 'Action']}
          empty={!list.length && (fin.advances.length ? 'No advance matches.' : 'No advance collected yet.')}>
          {pg.rows.map((a, i) => <tr key={a.id}><td>{pg.offset + i + 1}</td><td><b>{a.no}</b><div className="evs-sub">{a.by}</div></td><td>{fmtDate(a.date)}</td><td>{patientName(db, a.patientId)}</td>
            <td>{a.purpose}</td><td>{a.mode}<div className="evs-sub">{a.ref || ''}</div></td><td className="num">{rs(a.amount)}</td><td className="num">{rs(a.used)}</td><td className="num">{rs(a.refunded)}</td>
            <td className="num" style={{ fontWeight: 700, color: a.balance > 0 ? '#1d7a43' : undefined }}>{rs(a.balance)}</td><td><FinPill status={a.status} /></td>
            <td><span className="inline-flex gap-1.5"><IconBtn title="View" color="#1b7fc7" onClick={() => setView(a)} testid={`ad-view-${i}`}><Eye size={15} /></IconBtn>
              {a.balance > 0 && <FPBtn perm="payment.collect" small color="#0d59a0" onClick={() => setAct({ k: 'adj', a })} testid={`ad-adj-${i}`}><Wallet size={12} /><span>Adjust</span></FPBtn>}
              {a.balance > 0 && <FPBtn perm="refund.request" small color="#d98a3a" onClick={() => setAct({ k: 'ref', a })} testid={`ad-ref-${i}`}><Undo2 size={12} /><span>Refund</span></FPBtn>}
              <IconBtn title="Print receipt" color="#3d4a5c" onClick={() => printAdvance(db, a)}><Printer size={14} /></IconBtn></span></td></tr>)}
        </Table>
        {pg.pager}
      </>}
      {tab === 'new' && <AdvanceForm onDone={(t) => { setTab('list'); setMsg({ t }); }} />}
      {view && <Dialog title={`Advance · ${view.no}`} onClose={() => setView(null)} testid="ad-v" width={820}>
        <InfoBox><Cell k="Patient" v={patientName(db, view.patientId)} /><Cell k="Date" v={fmtDate(view.date)} /><Cell k="Purpose" v={view.purpose} /><Cell k="Mode" v={`${view.mode}${view.ref ? ` · ${view.ref}` : ''}`} />
          <Cell k="Amount" v={rs(view.amount)} /><Cell k="Used" v={rs(view.used)} /><Cell k="Refunded" v={rs(view.refunded)} /><Cell k="Balance" v={rs(view.balance)} /><Cell k="Status" v={<FinPill status={view.status} />} /></InfoBox>
        <Section title="Where it was used">
          <table className="evs-table"><thead><tr>{['Receipt', 'When', 'Bill', 'Amount', 'By'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>{fin.payments.filter((p) => p.advanceId === view.id && p.kind === 'Advance Adjustment').map((p) => <tr key={p.id}><td><b>{p.no}</b></td><td>{dateTime(p.at)}</td><td>{p.billNo}</td><td className="num">{rs(p.amount)}</td><td>{p.by}</td></tr>)}
              {!fin.payments.some((p) => p.advanceId === view.id && p.kind === 'Advance Adjustment') && <tr><td colSpan={5} className="evs-none">Not used on any bill yet.</td></tr>}</tbody></table>
        </Section>
        <Footer><Btn color="#6b7480" onClick={() => setView(null)}><span>Close</span></Btn><Btn color="#3d4a5c" onClick={() => printAdvance(db, view)}><Printer size={13} /><span>Print Receipt</span></Btn></Footer>
      </Dialog>}
      {act?.k === 'adj' && <ActionDialog title={`Adjust advance ${act.a.no}`} confirm="Adjust" color="#0d59a0" onClose={() => setAct(null)} testid="ad-adjd"
        intro={<p>{rs(act.a.balance)} is left on this advance. Pick the bill of {patientName(db, act.a.patientId)} to settle.</p>}
        fields={[{ key: 'bill', label: 'Bill', req: true, type: 'select', options: billsOf(fin, act.a.patientId).filter((b) => b.status !== 'Draft' && b.balance > 0).map((b) => `${b.no} · ${rs(b.balance)} due`) },
          { key: 'amount', label: 'Amount (Rs.)', req: true, type: 'number', initial: String(act.a.balance) }]}
        onSubmit={(v) => { const b = billsOf(fin, act.a.patientId).find((x) => v.bill.startsWith(x.no)); run(() => applyAdvance(act.a.id, b?.id || '', v.amount, user), `${rs(v.amount)} adjusted from ${act.a.no} against ${b?.no}.`); }} />}
      {act?.k === 'ref' && <ActionDialog title={`Refund advance ${act.a.no}`} confirm="Request Refund" color="#d98a3a" onClose={() => setAct(null)} testid="ad-refd"
        intro={<p>{rs(act.a.balance)} can be refunded. The request goes to the Finance Manager for approval.</p>}
        fields={[{ key: 'amount', label: 'Amount (Rs.)', req: true, type: 'number', initial: String(act.a.balance) }, { key: 'reason', label: 'Reason', req: true, type: 'select', options: REFUND_REASONS }, { key: 'remarks', label: 'Remarks', type: 'textarea' }]}
        onSubmit={(v) => run(() => requestRefund({ against: 'Advance', advanceId: act.a.id, amount: v.amount, reason: v.reason, remarks: v.remarks }, user), `Refund of ${rs(v.amount)} requested on ${act.a.no}. It is listed under Refund Management.`)} />}
    </FinPage>
  );
}

const printAdvance = (db: ReturnType<typeof useDb>, a: FRec) => printFin({
  title: 'ADVANCE RECEIPT', no: a.no, status: a.status,
  meta: [['Date', fmtDate(a.date)], ['Patient', patientName(db, a.patientId)], ['Purpose', a.purpose], ['Mode', a.mode], ['Reference', a.ref], ['Received by', a.by]],
  columns: ['Particulars', 'Amount', 'Used', 'Balance'], rows: [[a.purpose, rs(a.amount), rs(a.used), rs(a.balance)]],
  totals: [['Advance received', rs(a.amount)], ['Adjusted on bills', rs(a.used)], ['Refunded', rs(a.refunded)], ['Balance held', rs(a.balance)]],
  notes: 'This advance is adjusted against the hospital bill. Any balance is refunded after the final bill is settled.',
  signs: ['Received by (Cashier)', 'Accounts', 'Patient / Attendant'],
});

function AdvanceForm({ onDone }: { onDone: (t: string) => void }) {
  const db = useDb(); const fin = useFin(); const user = useFinUser();
  const [patient, setPatient] = useState<Row | null>(null);
  const [f, setF] = useState({ admissionId: '', purpose: 'Treatment advance', mode: 'Cash', amount: '', ref: '', accountId: '', date: today() });
  const [err, setErr] = useState('');
  const set = (k: string, v: string) => setF((x) => ({ ...x, [k]: v }));
  const admissions = db.admissions.filter((a) => a.patientId === patient?.id).sort((a, b) => String(b.admittedAt).localeCompare(String(a.admittedAt)));
  const go = () => {
    setErr('');
    try { const a = collectAdvance({ patientId: patient?.id || '', admissionId: f.admissionId, purpose: f.purpose, mode: f.mode, amount: f.amount, ref: f.ref, accountId: f.accountId, date: f.date }, user); onDone(`Advance ${a.no} of ${rs(a.amount)} collected from ${patientName(db, a.patientId)}.`); }
    catch (e) { setErr(errText(e)); }
  };
  return (
    <Pad>
      {err && <p className="evs-note bad" role="alert" data-testid="adf-error">{err}</p>}
      <Section title="Advance Details">
        <div className="evs-grid3">
          <Fld label="Patient" req wide><PatientPicker patients={db.patients} value={patient} onChange={setPatient} testid="adf-patient" /></Fld>
          <Fld label="Against Admission" hint="Leave blank for an OPD or pre-admission advance.">
            <select value={f.admissionId} onChange={(e) => set('admissionId', e.target.value)} disabled={!patient} data-testid="adf-adm"><option value="">Not against an admission</option>{admissions.map((a) => <option key={a.id} value={a.id}>{a.admissionNo || a.id} · {a.status}</option>)}</select>
          </Fld>
          <Fld label="Purpose" req><select value={f.purpose} onChange={(e) => set('purpose', e.target.value)} data-testid="adf-purpose">{['Treatment advance', 'Admission deposit', 'Surgery advance', 'Package advance', 'Investigation advance', 'Room deposit'].map((p) => <option key={p}>{p}</option>)}</select></Fld>
          <Fld label="Date" req><input type="date" max={today()} value={f.date} onChange={(e) => set('date', e.target.value)} /></Fld>
          <Fld label="Mode" req><select value={f.mode} onChange={(e) => set('mode', e.target.value)} data-testid="adf-mode">{PAY_MODES.filter((m) => m !== 'Insurance / TPA').map((m) => <option key={m}>{m}</option>)}</select></Fld>
          <Fld label="Amount (Rs.)" req><input type="number" min={1} value={f.amount} onChange={(e) => set('amount', e.target.value)} data-testid="adf-amount" /></Fld>
          <Fld label="Received into" req><select value={f.accountId} onChange={(e) => set('accountId', e.target.value)} data-testid="adf-acc"><option value="">Default for this mode</option>{fin.accounts.filter((a) => a.status === 'Active').map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Fld>
          <Fld label="Reference" hint="Card / UPI / cheque number."><input value={f.ref} onChange={(e) => set('ref', e.target.value)} /></Fld>
        </div>
        {!!patient && <div className="fin-banner">
          <div><span>Patient</span><b>{patientName(db, patient.id)}</b></div>
          <div><span>Advance already held</span><b>{rs(advanceBalance(fin, patient.id))}</b></div>
          <div><span>Open dues</span><b style={{ color: dueOf(fin, patient.id) > 0 ? '#c62828' : undefined }}>{rs(dueOf(fin, patient.id))}</b></div>
        </div>}
      </Section>
      <Footer><FPBtn perm="advance.collect" onClick={go} testid="adf-save"><IndianRupee size={13} /><span>Collect Advance &amp; Print Receipt</span></FPBtn></Footer>
    </Pad>
  );
}

// ================================================================ Payment Collection
export function PaymentCollectionPage() {
  const db = useDb(); const fin = useFin(); const mounted = useMounted(); const user = useFinUser();
  const [tab, setTab] = useState('due'); const [q, setQ] = useState(''); const [mode, setMode] = useState(''); const [from, setFrom] = useState(''); const [to, setTo] = useState('');
  const [msg, setMsg] = useState<Msg>(null); const [pay, setPay] = useState<FRec | null>(null);
  const due = useMemo(() => fin.bills.filter((b) => !['Draft', 'Cancelled'].includes(String(b.status)) && num(b.balance) > 0 && match(q, b.no, b.invoiceNo, patientName(db, b.patientId))).reverse(), [fin.bills, q, db]);
  const receipts = useMemo(() => fin.payments.slice().reverse().filter((p) => (!mode || p.mode === mode) && (!from || p.date >= from) && (!to || p.date <= to)
    && match(q, p.no, p.billNo, p.advanceNo, p.party, p.patientId ? patientName(db, p.patientId) : '', p.mode, p.ref)), [fin.payments, mode, from, to, q, db]);
  const p1 = usePager(due); const p2 = usePager(receipts, 25);
  if (!mounted) return <Loading />;
  const t = today();
  const run = (fn: () => void, msgText: string) => { try { fn(); setPay(null); setMsg({ t: msgText }); } catch (e) { setMsg({ t: errText(e), bad: true }); } };
  return (
    <FinPage title="Payment Collection" section="Payments & Collections" testid="pc" tab={tab} onTab={setTab}
      tabs={[['due', `BILLS DUE (${fin.bills.filter((b) => !['Draft', 'Cancelled'].includes(String(b.status)) && num(b.balance) > 0).length})`], ['receipts', `RECEIPTS (${fin.payments.length})`]]}
      info={<><Stat label="Collected today" value={rs(fin.payments.filter((p) => p.date === t && p.amount > 0).reduce((a, p) => a + p.amount, 0))} color="#1d7a43" />
        <Stat label="Paid out today" value={rs(fin.payments.filter((p) => p.date === t && p.amount < 0).reduce((a, p) => a - p.amount, 0))} color="#c62828" />
        <Stat label="Total outstanding" value={rs(fin.bills.reduce((a, b) => a + num(b.balance), 0))} color="#9a5a17" /></>}>
      <Note msg={msg} testid="pc" />
      {tab === 'due' && <>
        <Bar q={q} setQ={setQ} placeholder="Bill no., invoice no., patient" testid="pc-due"
          right={<Btn small onClick={() => downloadCsv('bills-due', ['Bill', 'Invoice', 'Date', 'Patient', 'Payer', 'Net', 'Paid', 'Balance', 'Status'], due.map((b) => [b.no, b.invoiceNo, b.date, patientName(db, b.patientId), b.payerType, b.net, b.paid, b.balance, b.status]))}><Download size={13} /><span>CSV</span></Btn>}
        />
        <Table testid="pc-due-table" head={['SN', 'Bill No.', 'Invoice', 'Date', 'Patient', 'Type', 'Payer', 'Net', 'Paid', 'Balance', 'Advance', 'Action']} empty={!due.length && 'No bill is due. Every final invoice is settled.'}>
          {p1.rows.map((b, i) => <tr key={b.id}><td>{p1.offset + i + 1}</td><td><b>{b.no}</b></td><td>{b.invoiceNo || '-'}</td><td>{fmtDate(b.date)}</td><td>{patientName(db, b.patientId)}</td>
            <td><FinPill status={b.type} /></td><td><FinPill status={b.payerType} /></td><td className="num">{rs(b.net)}</td><td className="num">{rs(b.paid)}</td>
            <td className="num" style={{ color: '#c62828', fontWeight: 700 }}>{rs(b.balance)}</td><td className="num">{rs(advanceBalance(fin, b.patientId))}</td>
            <td><span className="inline-flex gap-1.5"><FPBtn perm="payment.collect" small color="#1d7a43" onClick={() => setPay(b)} testid={`pc-pay-${i}`}><IndianRupee size={12} /><span>Collect</span></FPBtn>
              {advanceBalance(fin, b.patientId) > 0 && <FPBtn perm="payment.collect" small color="#0d59a0" onClick={() => { const adv = advancesOf(fin, b.patientId)[0]; run(() => applyAdvance(adv.id, b.id, Math.min(num(adv.balance), num(b.balance)), user), `Advance ${adv.no} adjusted against ${b.no}.`); }} testid={`pc-adv-${i}`}><Wallet size={12} /><span>Use Advance</span></FPBtn>}</span></td></tr>)}
        </Table>
        {p1.pager}
      </>}
      {tab === 'receipts' && <>
        <Bar q={q} setQ={setQ} placeholder="Receipt no., bill, patient, party, reference" testid="pc-rc"
          right={<Btn small onClick={() => downloadCsv('receipts', ['Receipt', 'Date', 'Kind', 'Against', 'Patient / Party', 'Mode', 'Amount', 'Account', 'By'], receipts.map((p) => [p.no, p.date, p.kind, p.billNo || p.advanceNo || p.vendorBillNo || p.expenseNo || '', p.patientId ? patientName(db, p.patientId) : p.party || '', p.mode, p.amount, p.accountName, p.by]))}><Download size={13} /><span>CSV</span></Btn>}>
          <select value={mode} onChange={(e) => setMode(e.target.value)} data-testid="pc-mode"><option value="">All modes</option>{Array.from(new Set(fin.payments.map((p) => p.mode))).map((m) => <option key={m}>{m}</option>)}</select>
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} title="From" /><input type="date" value={to} onChange={(e) => setTo(e.target.value)} title="To" />
        </Bar>
        <Table testid="pc-rc-table" head={['SN', 'Receipt No.', 'When', 'Kind', 'Against', 'Patient / Party', 'Mode', 'Amount', 'Account', 'By', 'Action']} empty={!receipts.length && 'No receipt yet.'}>
          {p2.rows.map((p, i) => <tr key={p.id}><td>{p2.offset + i + 1}</td><td><b>{p.no}</b></td><td>{dateTime(p.at)}</td><td>{p.kind}</td><td>{p.billNo || p.advanceNo || p.vendorBillNo || p.expenseNo || p.refundNo || '-'}</td>
            <td>{p.patientId ? patientName(db, p.patientId) : p.party || '-'}</td><td>{p.mode}<div className="evs-sub">{p.ref || ''}</div></td>
            <td className="num" style={{ color: p.amount < 0 ? '#c62828' : '#1d7a43', fontWeight: 700 }}>{rs(p.amount)}</td><td>{p.accountName || '-'}</td><td>{p.by}</td>
            <td><IconBtn title="Print receipt" color="#3d4a5c" onClick={() => printReceipt(db, p)} testid={`pc-print-${i}`}><Printer size={14} /></IconBtn></td></tr>)}
        </Table>
        {p2.pager}
      </>}
      {pay && <ActionDialog title={`Collect payment · ${pay.no}`} confirm="Receive Payment" color="#1d7a43" onClose={() => setPay(null)} testid="pc-payd"
        intro={<p>{patientName(db, pay.patientId)} · balance due <b>{rs(pay.balance)}</b> on {pay.invoiceNo || pay.no}.</p>}
        fields={[{ key: 'mode', label: 'Payment Mode', req: true, type: 'select', options: PAY_MODES, initial: 'Cash' }, { key: 'amount', label: 'Amount (Rs.)', req: true, type: 'number', initial: String(pay.balance) },
          { key: 'account', label: 'Received into', type: 'select', options: accountOptions(fin) }, { key: 'ref', label: 'Reference (card / UPI / cheque)' }]}
        onSubmit={(v) => run(() => collectPayment(pay.id, { mode: v.mode, amount: v.amount, ref: v.ref, accountId: accountIdOf(fin, v.account) }, user), `${rs(v.amount)} received on ${pay.no}. Receipt generated.`)} />}
    </FinPage>
  );
}

// ================================================================ Refund Management
export function RefundManagementPage() {
  const db = useDb(); const fin = useFin(); const mounted = useMounted(); const user = useFinUser();
  const [tab, setTab] = useState('list'); const [q, setQ] = useState(''); const [st, setSt] = useState(''); const [msg, setMsg] = useState<Msg>(null);
  const [act, setAct] = useState<{ k: string; r: FRec } | null>(null); const [log, setLog] = useState<FRec | null>(null);
  const list = useMemo(() => fin.refunds.slice().reverse().filter((r) => (!st || r.status === st) && match(q, r.no, r.refNo, patientName(db, r.patientId), r.reason, r.requestedBy)), [fin.refunds, st, q, db]);
  const pg = usePager(list);
  if (!mounted) return <Loading />;
  const run = (fn: () => void, t: string) => { try { fn(); setAct(null); setMsg({ t }); } catch (e) { setMsg({ t: errText(e), bad: true }); } };
  return (
    <FinPage title="Refund Management" section="Payments & Collections" testid="rf" tab={tab} onTab={setTab}
      tabs={[['list', `REFUNDS (${fin.refunds.length})`], ['new', 'NEW REFUND REQUEST']]}
      info={<><Stat label="Waiting for approval" value={fin.refunds.filter((r) => r.status === 'Pending Approval').length} color="#d98a3a" />
        <Stat label="Approved, to pay" value={rs(fin.refunds.filter((r) => r.status === 'Approved').reduce((a, r) => a + num(r.amount), 0))} color="#5b4fc7" />
        <Stat label="Refunded this month" value={rs(fin.refunds.filter((r) => r.status === 'Paid' && String(r.paidAt).slice(0, 7) === today().slice(0, 7)).reduce((a, r) => a + num(r.amount), 0))} color="#1d7a43" /></>}
      actions={<FPBtn perm="refund.request" onClick={() => setTab('new')} testid="rf-new"><Plus size={14} /><span>New Refund Request</span></FPBtn>}>
      <Note msg={msg} testid="rf" />
      {tab === 'list' && <>
        <Bar q={q} setQ={setQ} placeholder="Refund no., bill / advance, patient, reason" testid="rf"
          right={<Btn small onClick={() => downloadCsv('refunds', ['Refund', 'Date', 'Against', 'Reference', 'Patient', 'Amount', 'Reason', 'Status', 'Requested by', 'Decided by'], list.map((r) => [r.no, r.date, r.against, r.refNo, patientName(db, r.patientId), r.amount, r.reason, r.status, r.requestedBy, r.decidedBy || '']))}><Download size={13} /><span>CSV</span></Btn>}>
          <select value={st} onChange={(e) => setSt(e.target.value)} data-testid="rf-status"><option value="">All statuses</option>{['Pending Approval', 'Approved', 'Paid', 'Rejected'].map((x) => <option key={x}>{x}</option>)}</select>
        </Bar>
        <Table testid="rf-table" head={['SN', 'Refund No.', 'Date', 'Against', 'Patient', 'Amount', 'Reason', 'Requested By', 'Decided By', 'Status', 'Action']}
          empty={!list.length && (fin.refunds.length ? 'No refund matches.' : 'No refund requested yet.')}>
          {pg.rows.map((r, i) => <tr key={r.id}><td>{pg.offset + i + 1}</td><td><b>{r.no}</b>{r.receiptNo && <div className="evs-sub">{r.receiptNo}</div>}</td><td>{fmtDate(r.date)}</td>
            <td>{r.against} <b>{r.refNo}</b></td><td>{patientName(db, r.patientId)}</td><td className="num"><b>{rs(r.amount)}</b></td><td>{r.reason}<div className="evs-sub">{r.remarks || ''}</div></td>
            <td>{r.requestedBy}</td><td>{r.decidedBy || '-'}<div className="evs-sub">{r.decisionRemarks || ''}</div></td><td><FinPill status={r.status} /></td>
            <td><span className="inline-flex gap-1.5">
              {r.status === 'Pending Approval' && <><FPBtn perm="refund.approve" small color="#1d7a43" onClick={() => setAct({ k: 'ok', r })} testid={`rf-ok-${i}`}><CheckCircle2 size={12} /><span>Approve</span></FPBtn>
                <FPBtn perm="refund.approve" small color="#c62828" onClick={() => setAct({ k: 'no', r })} testid={`rf-no-${i}`}><XCircle size={12} /><span>Reject</span></FPBtn></>}
              {r.status === 'Approved' && <FPBtn perm="payment.collect" small color="#d98a3a" onClick={() => setAct({ k: 'pay', r })} testid={`rf-pay-${i}`}><Undo2 size={12} /><span>Pay Refund</span></FPBtn>}
              <IconBtn title="History" color="#0d3b6e" onClick={() => setLog(r)}><Eye size={15} /></IconBtn>
              <IconBtn title="Print" color="#3d4a5c" onClick={() => printFin({ title: 'REFUND NOTE', no: r.no, status: r.status, meta: [['Date', fmtDate(r.date)], ['Patient', patientName(db, r.patientId)], ['Against', `${r.against} ${r.refNo}`], ['Reason', r.reason], ['Requested by', r.requestedBy], ['Approved by', r.decidedBy]], columns: ['Particulars', 'Amount'], rows: [[r.reason, rs(r.amount)]], totals: [['Refund amount', rs(r.amount)]], notes: r.remarks || '', signs: ['Requested by', 'Approved by', 'Received by'] })}><Printer size={14} /></IconBtn></span></td></tr>)}
        </Table>
        {pg.pager}
      </>}
      {tab === 'new' && <RefundForm onDone={(t) => { setTab('list'); setMsg({ t }); }} />}
      {act?.k === 'ok' && <ActionDialog title={`Approve refund ${act.r.no}`} confirm="Approve Refund" color="#1d7a43" onClose={() => setAct(null)} testid="rf-okd"
        intro={<p>{rs(act.r.amount)} against {act.r.against.toLowerCase()} {act.r.refNo}. After approval the cashier pays it and a refund voucher is printed.</p>}
        fields={[{ key: 'r', label: 'Remarks' }]} onSubmit={(v) => run(() => decideRefund(act.r.id, true, user, v.r), `${act.r.no} approved. The cashier can now pay ${rs(act.r.amount)}.`)} />}
      {act?.k === 'no' && <ActionDialog title={`Reject refund ${act.r.no}`} confirm="Reject" color="#c62828" onClose={() => setAct(null)} testid="rf-nod"
        fields={[{ key: 'r', label: 'Reason', req: true, type: 'textarea' }]} onSubmit={(v) => run(() => decideRefund(act.r.id, false, user, v.r), `${act.r.no} rejected.`)} />}
      {act?.k === 'pay' && <ActionDialog title={`Pay refund ${act.r.no}`} confirm="Pay Refund" color="#d98a3a" onClose={() => setAct(null)} testid="rf-payd"
        intro={<p>{rs(act.r.amount)} is paid back to {patientName(db, act.r.patientId)}.</p>}
        fields={[{ key: 'mode', label: 'Mode', req: true, type: 'select', options: ['Cash', 'UPI', 'NEFT / RTGS', 'Cheque', 'Card'], initial: 'Cash' }, { key: 'account', label: 'Paid from', type: 'select', options: accountOptions(fin) }, { key: 'ref', label: 'Reference' }]}
        onSubmit={(v) => run(() => payRefund(act.r.id, { mode: v.mode, ref: v.ref, accountId: accountIdOf(fin, v.account) }, user), `${rs(act.r.amount)} refunded on ${act.r.no}.`)} />}
      {log && <LogDialog title={log.no} log={log.log || []} onClose={() => setLog(null)} />}
    </FinPage>
  );
}

function RefundForm({ onDone }: { onDone: (t: string) => void }) {
  const db = useDb(); const fin = useFin(); const user = useFinUser();
  const [patient, setPatient] = useState<Row | null>(null);
  const [f, setF] = useState({ against: 'Bill', billId: '', advanceId: '', amount: '', reason: '', remarks: '' });
  const [err, setErr] = useState('');
  const set = (k: string, v: string) => setF((x) => ({ ...x, [k]: v }));
  const bills = patient ? billsOf(fin, patient.id).filter((b) => num(b.paid) > 0) : [];
  const advances = patient ? advancesOf(fin, patient.id) : [];
  const billHint = !patient ? 'Choose the patient above to list their bills.'
    : bills.length ? 'Only bills on which money was received.'
      : 'No money has been received on any bill of this patient yet.';
  const advHint = !patient ? 'Choose the patient above to list their advances.'
    : advances.length ? `Advance held by this patient: ${rs(advanceBalance(fin, patient.id))}.`
      : 'This patient has no advance with a balance left. Collect one under Advance Payments, or refund against a bill instead.';
  const go = () => {
    setErr('');
    if (!patient) { setErr('Select the patient first. The bill and advance lists are filled from the patient you choose.'); return; }
    try { const r = requestRefund({ against: f.against as 'Bill' | 'Advance', billId: f.billId, advanceId: f.advanceId, amount: f.amount, reason: f.reason, remarks: f.remarks }, user); onDone(`Refund ${r.no} of ${rs(r.amount)} requested. It is waiting for approval.`); }
    catch (e) { setErr(errText(e)); }
  };
  return (
    <Pad>
      {err && <p className="evs-note bad" role="alert" data-testid="rff-error">{err}</p>}
      <Section title="Refund Request">
        <div className="evs-grid3">
          <Fld label="Patient" req wide><PatientPicker patients={db.patients} value={patient} onChange={(p) => { setPatient(p); setF((x) => ({ ...x, billId: '', advanceId: '' })); }} testid="rff-patient" /></Fld>
          <Fld label="Refund against" req><select value={f.against} onChange={(e) => setF((x) => ({ ...x, against: e.target.value, billId: '', advanceId: '' }))} data-testid="rff-against"><option>Bill</option><option>Advance</option></select></Fld>
          {f.against === 'Bill'
            ? <Fld label="Bill" req hint={billHint}><select value={f.billId} onChange={(e) => set('billId', e.target.value)} disabled={!patient} data-testid="rff-bill"><option value="">{!patient ? 'Select the patient first' : bills.length ? 'Select' : 'No bill with money received'}</option>{bills.map((b) => <option key={b.id} value={b.id}>{b.no} · paid {rs(b.paid)} · net {rs(b.net)}</option>)}</select></Fld>
            : <Fld label="Advance" req hint={advHint}><select value={f.advanceId} onChange={(e) => { const a = advances.find((x) => x.id === e.target.value); setF((x) => ({ ...x, advanceId: e.target.value, amount: a ? String(num(a.balance)) : x.amount })); }} disabled={!patient} data-testid="rff-adv"><option value="">{!patient ? 'Select the patient first' : advances.length ? 'Select' : 'No advance with a balance'}</option>{advances.map((a) => <option key={a.id} value={a.id}>{a.no} · balance {rs(a.balance)}</option>)}</select></Fld>}
          <Fld label="Amount (Rs.)" req><input type="number" min={1} value={f.amount} onChange={(e) => set('amount', e.target.value)} data-testid="rff-amount" /></Fld>
          <Fld label="Reason" req><select value={f.reason} onChange={(e) => set('reason', e.target.value)} data-testid="rff-reason"><option value="">Select</option>{REFUND_REASONS.map((r) => <option key={r}>{r}</option>)}</select></Fld>
          <Fld label="Remarks" wide><textarea rows={2} value={f.remarks} onChange={(e) => set('remarks', e.target.value)} /></Fld>
        </div>
        <p className="evs-sub">A refund is paid only after the Finance Manager or Finance Controller approves it, and never by the person who requested it.</p>
      </Section>
      <Footer><FPBtn perm="refund.request" onClick={go} testid="rff-save"><Undo2 size={13} /><span>Send for Approval</span></FPBtn></Footer>
    </Pad>
  );
}

// ================================================================ Discount Approvals
export function DiscountApprovalsPage() {
  const db = useDb(); const fin = useFin(); const mounted = useMounted(); const user = useFinUser();
  const params = useSearchParams();
  const urlBill = params.get('bill') || ''; const urlPct = params.get('pct') || ''; const urlReason = params.get('reason') || '';
  const [tab, setTab] = useState(urlBill ? 'new' : 'list'); const [q, setQ] = useState(''); const [st, setSt] = useState(''); const [msg, setMsg] = useState<Msg>(null);
  const [act, setAct] = useState<{ k: string; r: FRec } | null>(null); const [log, setLog] = useState<FRec | null>(null);
  useEffect(() => { if (urlBill) setTab('new'); }, [urlBill]);
  const list = useMemo(() => fin.discounts.slice().reverse().filter((r) => (!st || r.status === st) && match(q, r.no, r.billNo, patientName(db, r.patientId), r.reason, r.requestedBy)), [fin.discounts, st, q, db]);
  const pg = usePager(list);
  if (!mounted) return <Loading />;
  const run = (fn: () => void, t: string) => { try { fn(); setAct(null); setMsg({ t }); } catch (e) { setMsg({ t: errText(e), bad: true }); } };
  return (
    <FinPage title="Discount Approvals" section="Payments & Collections" testid="dc" tab={tab} onTab={setTab}
      tabs={[['list', `REQUESTS (${fin.discounts.length})`], ['new', 'NEW DISCOUNT REQUEST']]}
      info={<><Stat label="Counter limit" value={`${DISCOUNT_LIMIT}%`} color="#0d59a0" />
        <Stat label="Waiting for approval" value={fin.discounts.filter((r) => r.status === 'Pending Approval').length} color="#d98a3a" />
        <Stat label="Approved this month" value={rs(fin.discounts.filter((r) => r.status === 'Approved' && String(r.decidedAt).slice(0, 7) === today().slice(0, 7)).reduce((a, r) => a + num(r.amount), 0))} color="#5b4fc7" /></>}
      actions={<FPBtn perm="discount.request" onClick={() => setTab('new')} testid="dc-new"><Plus size={14} /><span>New Discount Request</span></FPBtn>}>
      <Note msg={msg} testid="dc" />
      {tab === 'list' && <>
        <Bar q={q} setQ={setQ} placeholder="Request no., bill, patient, reason" testid="dc"
          right={<Btn small onClick={() => downloadCsv('discount-requests', ['Request', 'Date', 'Bill', 'Patient', 'Gross', 'Asked %', 'Approved %', 'Amount', 'Reason', 'Status', 'Requested by', 'Decided by'], list.map((r) => [r.no, r.date, r.billNo, patientName(db, r.patientId), r.gross, r.pct, r.approvedPct || '', r.amount, r.reason, r.status, r.requestedBy, r.decidedBy || '']))}><Download size={13} /><span>CSV</span></Btn>}>
          <select value={st} onChange={(e) => setSt(e.target.value)} data-testid="dc-status"><option value="">All statuses</option>{['Pending Approval', 'Approved', 'Rejected'].map((x) => <option key={x}>{x}</option>)}</select>
        </Bar>
        <Table testid="dc-table" head={['SN', 'Request No.', 'Date', 'Bill', 'Patient', 'Bill Gross', 'Asked', 'Approved', 'Discount', 'Reason', 'Requested By', 'Status', 'Action']}
          empty={!list.length && (fin.discounts.length ? 'No request matches.' : `No discount request yet. Up to ${DISCOUNT_LIMIT}% is given at the counter without one.`)}>
          {pg.rows.map((r, i) => <tr key={r.id}><td>{pg.offset + i + 1}</td><td><b>{r.no}</b></td><td>{fmtDate(r.date)}</td><td>{r.billNo}</td><td>{patientName(db, r.patientId)}</td>
            <td className="num">{rs(r.gross)}</td><td>{r.pct}%</td><td>{r.approvedPct ? `${r.approvedPct}%` : '-'}</td><td className="num"><b>{rs(r.amount)}</b></td>
            <td>{r.reason}<div className="evs-sub">{r.justification || ''}</div></td><td>{r.requestedBy}</td><td><FinPill status={r.status} /></td>
            <td><span className="inline-flex gap-1.5">
              {r.status === 'Pending Approval' && <><FPBtn perm="discount.approve" small color="#1d7a43" onClick={() => setAct({ k: 'ok', r })} testid={`dc-ok-${i}`}><CheckCircle2 size={12} /><span>Approve</span></FPBtn>
                <FPBtn perm="discount.approve" small color="#c62828" onClick={() => setAct({ k: 'no', r })} testid={`dc-no-${i}`}><XCircle size={12} /><span>Reject</span></FPBtn></>}
              <IconBtn title="History" color="#0d3b6e" onClick={() => setLog(r)}><Eye size={15} /></IconBtn></span></td></tr>)}
        </Table>
        {pg.pager}
      </>}
      {tab === 'new' && <DiscountForm initBill={urlBill} initPct={urlPct} initReason={urlReason} onDone={(t) => { setTab('list'); setMsg({ t }); }} />}
      {act?.k === 'ok' && <ActionDialog title={`Approve discount ${act.r.no}`} confirm="Approve Discount" color="#1d7a43" onClose={() => setAct(null)} testid="dc-okd"
        intro={<p>{act.r.pct}% of {rs(act.r.gross)} on bill {act.r.billNo}. You may approve a smaller percentage.</p>}
        fields={[{ key: 'pct', label: 'Approved %', req: true, type: 'number', initial: String(act.r.pct) }, { key: 'r', label: 'Remarks' }]}
        onSubmit={(v) => run(() => decideDiscount(act.r.id, true, user, v.r, v.pct), `${v.pct}% approved on ${act.r.billNo}. The bill has been revised.`)} />}
      {act?.k === 'no' && <ActionDialog title={`Reject discount ${act.r.no}`} confirm="Reject" color="#c62828" onClose={() => setAct(null)} testid="dc-nod"
        fields={[{ key: 'r', label: 'Reason', req: true, type: 'textarea' }]} onSubmit={(v) => run(() => decideDiscount(act.r.id, false, user, v.r), `${act.r.no} rejected.`)} />}
      {log && <LogDialog title={log.no} log={log.log || []} onClose={() => setLog(null)} />}
    </FinPage>
  );
}

function DiscountForm({ initBill, initPct, initReason, onDone }: { initBill: string; initPct: string; initReason: string; onDone: (t: string) => void }) {
  const db = useDb(); const fin = useFin(); const user = useFinUser();
  const [f, setF] = useState({ billId: initBill, pct: initPct, reason: initReason, justification: '' });
  const [err, setErr] = useState('');
  const bills = fin.bills.filter((b) => !['Cancelled'].includes(String(b.status)) && num(b.paid) === 0).slice().reverse();
  const b = fin.bills.find((x) => x.id === f.billId);
  const amount = b ? Math.round(num(b.gross) * num(f.pct)) / 100 : 0;
  const go = () => { setErr(''); try { const r = requestDiscount({ billId: f.billId, pct: f.pct, reason: f.reason, justification: f.justification }, user); onDone(`Discount request ${r.no} for ${f.pct}% sent for approval.`); } catch (e) { setErr(errText(e)); } };
  return (
    <Pad>
      {err && <p className="evs-note bad" role="alert" data-testid="dcf-error">{err}</p>}
      <Section title="Discount Request">
        <div className="evs-grid3">
          <Fld label="Bill" req wide hint={bills.length ? 'Only bills on which no money has been received.' : 'No bill is eligible. A discount can be approved only before any money is received, so raise the bill under OPD or IPD Billing first.'}>
            <select value={f.billId} onChange={(e) => setF((x) => ({ ...x, billId: e.target.value }))} data-testid="dcf-bill"><option value="">{bills.length ? 'Select the bill' : 'No bill without a receipt'}</option>
              {bills.map((x) => <option key={x.id} value={x.id}>{x.no} · {patientName(db, x.patientId)} · {rs(x.gross)} · {x.status}</option>)}</select>
          </Fld>
          <Fld label="Discount %" req hint={`Up to ${DISCOUNT_LIMIT}% can be given at the counter without a request.`}><input type="number" min={1} max={100} value={f.pct} onChange={(e) => setF((x) => ({ ...x, pct: e.target.value }))} data-testid="dcf-pct" /></Fld>
          <Fld label="Discount amount"><input className="evs-ro" readOnly value={rs(amount)} /></Fld>
          <Fld label="Reason" req><select value={f.reason} onChange={(e) => setF((x) => ({ ...x, reason: e.target.value }))} data-testid="dcf-reason"><option value="">Select</option>{DISCOUNT_REASONS.map((r) => <option key={r}>{r}</option>)}</select></Fld>
          <Fld label="Justification" wide hint="What the approver needs to know."><textarea rows={2} value={f.justification} onChange={(e) => setF((x) => ({ ...x, justification: e.target.value }))} data-testid="dcf-just" /></Fld>
        </div>
        {b && <div className="fin-banner"><div><span>Patient</span><b>{patientName(db, b.patientId)}</b></div><div><span>Bill gross</span><b>{rs(b.gross)}</b></div>
          <div><span>Discount</span><b>{rs(amount)}</b></div><div><span>Revised net</span><b>{rs(num(b.net) - amount)}</b></div></div>}
      </Section>
      <Footer><FPBtn perm="discount.request" onClick={go} testid="dcf-save"><BadgePercent size={13} /><span>Send for Approval</span></FPBtn></Footer>
    </Pad>
  );
}
