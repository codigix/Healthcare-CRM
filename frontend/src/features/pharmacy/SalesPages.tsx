"use client";

import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { BadgePercent, BedDouble, CheckCircle2, ClipboardCheck, Download, Eye, IndianRupee, Plus, Printer, Send, Undo2 } from 'lucide-react';
import { useMounted } from '@/features/admin/ui';
import { useDb, type Db } from '@/data/db';
import { useInv, byId, today, type Rec } from '@/data/inventory/store';
import { itemOf } from '@/data/inventory/stock';
import { closePurchaseReturn, dispatchPurchaseReturn, savePurchaseReturn } from '@/data/inventory/receiving';
import { usableVendors } from '@/data/inventory/masters';
import { usePh, type PRec } from '@/data/pharmacy/store';
import { useFin } from '@/data/finance/store';
import { withHospitalBill,
  CONTROLLED, MAX_DISCOUNT, PAY_MODES, RETURN_CONDITIONS, RETURN_REASONS, applyDiscount, cdBook, collectPayment, createReturn, decideReturn, doctorName, isControlled, patientName,
  pharmacyStore, postToIpd, recordRefund, returnable, syncMirror, verifyControlled,
} from '@/data/pharmacy/engine';
import { SearchSelect } from '@/features/reception/parts';
import {
  ActionDialog, Bar, Btn, Cell, Dialog, Fld, Footer, IconBtn, InfoBox, Loading, LogBtn, LogDialog, Note, PPBtn, Pad, PhPage, PhPill, Section, Stat, Table,
  dateTime, downloadCsv, errText, fmtDate, match, rs, usePager, usePhCan, usePhUser, type Msg,
} from './ui';
import { printBill, printPh } from './print';

const admitted = (db: Db, patientId: string) => db.admissions.some((a) => a.patientId === patientId && a.status === 'Admitted');

// ================================================================ Pharmacy Billing
export function PharmacyBillingPage() {
  const db = useDb(); const ph0 = usePh(); const fin = useFin();
  const ph = useMemo(() => ({ bills: ph0.bills.map(withHospitalBill) }), [ph0.bills, fin.bills]); const mounted = useMounted();
  const [q, setQ] = useState(''); const [st, setSt] = useState(''); const [type, setType] = useState(''); const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [msg, setMsg] = useState<Msg>(null);
  const urlBill = useSearchParams().get('bill') || ''; // read with Next's hook: window.location is not updated yet on an in-app click
  const [view, setView] = useState<string>(urlBill); const [pay, setPay] = useState('');
  useEffect(() => { if (urlBill) setView(urlBill); }, [urlBill]);
  const list = useMemo(() => [...ph.bills].reverse().filter((b) => (!st || b.status === st) && (!type || b.patientType === type) && (!from || b.date >= from) && (!to || b.date <= to)
    && match(q, b.no, b.rxNo, b.dispenseNo, patientName(db, b.patientId), b.lines.map((l: PRec) => l.medicine).join(' '))), [ph.bills, st, type, from, to, q, db]);
  const pg = usePager(list);
  if (!mounted) return <Loading />;
  const t = today();
  const collected = ph.bills.reduce((a, b) => a + b.payments.filter((p: PRec) => String(p.at).slice(0, 10) === t).reduce((s: number, p: PRec) => s + p.amount, 0), 0);
  const bill = ph.bills.find((b) => b.id === view); const due = ph.bills.find((b) => b.id === pay);
  return (
    <PhPage title="Pharmacy Billing" section="Prescriptions" testid="pb"
      info={<><Stat label="Billed today" value={rs(ph.bills.filter((b) => b.date === t).reduce((a, b) => a + b.net, 0))} color="#1e9bea" /><Stat label="Collected today" value={rs(collected)} color="#1d7a43" /><Stat label="Outstanding" value={rs(ph.bills.reduce((a, b) => a + (b.balance || 0), 0))} color="#c62828" /><Stat label="On hospital bills" value={rs(ph.bills.filter((b) => b.status.startsWith('Posted to')).reduce((a, b) => a + (b.postedAmount || 0), 0))} color="#5b4fc7" /></>}>
      <Note msg={msg} testid="pb" />
      <Bar q={q} setQ={setQ} placeholder="Bill no., Rx no., patient, medicine" testid="pb" right={<Btn small onClick={() => downloadCsv('pharmacy-bills', ['Bill', 'Date', 'Patient', 'Type', 'Rx', 'Gross', 'Discount', 'Net', 'Returned', 'Paid', 'Balance', 'Status', 'Payment Received In'], list.map((b) => [b.no, b.date, patientName(db, b.patientId), b.patientType, b.rxNo, b.gross, b.discount, b.net, b.returned || 0, b.paid, b.balance, b.status, receivedIn(b).join('; ')]))}><Download size={13} /><span>CSV</span></Btn>}>
        <select value={st} onChange={(e) => setSt(e.target.value)} data-testid="pb-status"><option value="">All statuses</option>{['Unpaid', 'Partially Paid', 'Paid', 'Refund Due', 'Posted to IPD Bill', 'Posted to OPD Bill'].map((x) => <option key={x}>{x}</option>)}</select>
        <select value={type} onChange={(e) => setType(e.target.value)}><option value="">OPD + IPD</option><option>OPD</option><option>IPD</option></select>
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} title="From" /><input type="date" value={to} onChange={(e) => setTo(e.target.value)} title="To" />
      </Bar>
      <Table testid="pb-table" head={['SN', 'Bill No.', 'Date', 'Patient', 'Type', 'Rx No.', 'Items', 'Net', 'Paid', 'Balance', 'Status', 'Payment Received In', 'Action']} empty={!list.length && (ph.bills.length ? 'No bill matches.' : 'No pharmacy bill yet. A bill is raised each time medicines are dispensed.')}>
        {pg.rows.map((b, i) => <tr key={b.id}><td>{pg.offset + i + 1}</td><td><b>{b.no}</b><div className="evs-sub">{b.dispenseNo}</div></td><td>{fmtDate(b.date)}</td><td>{patientName(db, b.patientId)}</td><td><PhPill status={b.patientType} /></td><td>{b.rxNo}</td>
          <td>{b.lines.length}</td><td className="num">{rs(b.net)}</td><td className="num">{rs(b.paid)}</td><td className="num" style={{ color: b.balance > 0 ? '#c62828' : undefined, fontWeight: 700 }}>{rs(b.balance)}</td><td><PhPill status={b.status} /></td>
          <td data-testid={`pb-recv-${i}`}>{receivedIn(b).map((x) => <div key={x}>{x}</div>)}</td>
          <td><span className="inline-flex gap-1.5"><IconBtn title="View / collect" color="#1b7fc7" onClick={() => setView(b.id)} testid={`pb-view-${i}`}><Eye size={15} /></IconBtn><IconBtn title="Print bill" color="#3d4a5c" onClick={() => printBill(db, b)}><Printer size={14} /></IconBtn>
            {canCollect(b) && <PPBtn perm="bill.collect" small color="#1d7a43" onClick={() => setPay(b.id)} title="Collect payment" testid={`pb-pay-${i}`}><IndianRupee size={12} /><span>Collect</span></PPBtn>}</span></td></tr>)}
      </Table>
      {pg.pager}
      {bill && <BillView b={bill} onClose={() => { setView(''); if (typeof window !== 'undefined') window.history.replaceState(null, '', '/pharmacy/billing'); }} onMsg={setMsg} />}
      {due && <PayDialog b={due} onClose={() => setPay('')} onMsg={setMsg} />}
    </PhPage>
  );
}

/** Where the money of a bill came in: at the pharmacy counter, or in Accounts with the OPD / IPD bill. */
const receivedIn = (b: PRec): string[] => {
  const here = b.paid - (b.hospitalPaid || 0);
  const out = [...(here > 0.004 ? [`Pharmacy ${rs(here)}`] : []), ...(b.hospitalPaid ? [`Accounts ${rs(b.hospitalPaid)} (${b.hospitalNo})`] : b.hospitalNo ? [`To be paid in Accounts (${b.hospitalNo})`] : [])];
  return out.length ? out : ['-'];
};
const canCollect = (b: PRec) => b.balance > 0;
/** Collect payment, opened from the bill and from the bill list. */
function PayDialog({ b, onClose, onMsg }: { b: PRec; onClose: () => void; onMsg: (m: Msg) => void }) {
  const user = usePhUser();
  return <ActionDialog title={`Collect payment · ${b.no}`} confirm="Receive Payment" color="#1d7a43" onClose={onClose} testid="pay"
    intro={<p>Balance due: <b>{rs(b.balance)}</b></p>} fields={[{ key: 'mode', label: 'Payment Mode', req: true, type: 'select', options: PAY_MODES, initial: 'Cash' }, { key: 'amount', label: 'Amount (Rs.)', req: true, type: 'number', initial: String(b.balance) }, { key: 'ref', label: 'Reference (card / UPI / claim)' }]}
    onSubmit={(v) => { collectPayment(b.id, { mode: v.mode, amount: v.amount, ref: v.ref }, user); onClose(); onMsg({ t: `${rs(v.amount)} received on ${b.no}.` }); }} />;
}

function BillView({ b, onClose, onMsg }: { b: PRec; onClose: () => void; onMsg: (m: Msg) => void }) {
  const db = useDb(); const user = usePhUser(); const can = usePhCan();
  const [act, setAct] = useState<string>(''); const [log, setLog] = useState(false);
  const run = (f: () => void, t: string) => { f(); setAct(''); onMsg({ t }); };
  const ipd = admitted(db, b.patientId);
  return (
    <Dialog title={`Pharmacy Bill · ${b.no}`} onClose={onClose} testid="pbv" width={1000}>
      <div className="ph-banner"><div><span>Patient</span><b>{patientName(db, b.patientId)}</b></div><div><span>Type</span><b>{b.patientType}{b.admissionNo ? ` · ${b.admissionNo}` : ''}</b></div><div><span>Prescription</span><b>{b.rxNo}</b></div><div><span>Doctor</span><b>{doctorName(db, b.doctorId)}</b></div><div><span>Bill Date</span><b>{fmtDate(b.date)}</b></div><div><span>Status</span><b><PhPill status={b.status} /></b></div></div>
      <table className="evs-table"><thead><tr>{['#', 'Medicine', 'Batch / Expiry', 'Qty', 'Rate', 'GST %', 'Taxable', 'GST', 'Amount'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{b.lines.map((l: PRec, i: number) => <tr key={i}><td>{i + 1}</td><td><b>{l.medicine}</b>{l.schedule && <> <PhPill status={l.schedule} /></>}</td><td>{l.batches.map((x: PRec) => `${x.batchNo} (${fmtDate(x.expiryDate)}) × ${x.qty}`).join(', ')}</td><td>{l.qty}</td><td className="num">{rs(l.unitPrice)}</td><td>{l.gstPct}</td><td className="num">{rs(l.taxable)}</td><td className="num">{rs(l.gst)}</td><td className="num">{rs(l.amount)}</td></tr>)}</tbody>
        <tfoot>
          <tr><td colSpan={8}>Gross (GST included)</td><td className="num">{rs(b.gross)}</td></tr>
          {b.discount > 0 && <tr><td colSpan={8}>Discount ({b.discountPct}%)</td><td className="num">- {rs(b.discount)}</td></tr>}
          <tr><td colSpan={8}>Net Amount</td><td className="num">{rs(b.net)}</td></tr>
          {b.returned > 0 && <tr><td colSpan={8}>Medicines returned</td><td className="num">- {rs(b.returned)}</td></tr>}
          <tr><td colSpan={8}>Paid</td><td className="num">{rs(b.paid)}</td></tr>
          {b.status.startsWith('Posted to') ? <tr><td colSpan={8}>{b.status}{b.hospitalNo ? ` ${b.hospitalNo}` : ''}</td><td className="num">{rs(b.postedAmount)}</td></tr> : <tr><td colSpan={8}>Balance Due</td><td className="num" style={{ color: b.balance > 0 ? '#c62828' : undefined }}>{rs(b.balance)}</td></tr>}
          {b.refundDue > 0 && <tr><td colSpan={8}>Refund due to patient</td><td className="num" style={{ color: '#9a5a17' }}>{rs(b.refundDue)}</td></tr>}
        </tfoot></table>
      <Section title="Payments">
        <table className="evs-table"><thead><tr>{['When', 'Mode', 'Amount', 'Reference', 'By'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{b.payments.map((p: PRec, i: number) => <tr key={i}><td>{dateTime(p.at)}</td><td>{p.mode}</td><td className="num" style={{ color: p.amount < 0 ? '#c62828' : '#1d7a43' }}>{rs(p.amount)}</td><td>{p.ref || '-'}</td><td>{p.by}</td></tr>)}
            {b.hospitalPaid > 0 && <tr><td>-</td><td>With hospital bill</td><td className="num" style={{ color: '#1d7a43' }}>{rs(b.hospitalPaid)}</td><td>{b.hospitalNo}</td><td>Billing desk</td></tr>}
            {!b.payments.length && !b.hospitalPaid && <tr><td colSpan={5} className="evs-none">No payment yet.</td></tr>}</tbody></table>
      </Section>
      <Footer left={<LogBtn onClick={() => setLog(true)} />}>
        <Btn color="#6b7480" onClick={onClose}><span>Close</span></Btn>
        <Btn color="#3d4a5c" onClick={() => printBill(db, b)}><Printer size={13} /><span>Print</span></Btn>
        {b.status === 'Unpaid' && <PPBtn perm="bill.discount" color="#5b4fc7" onClick={() => setAct('disc')} testid="pbv-disc"><BadgePercent size={13} /><span>Discount</span></PPBtn>}
        {b.balance > 0 && ipd && <PPBtn perm="bill.collect" color="#5b4fc7" onClick={() => setAct('ipd')} testid="pbv-ipd"><BedDouble size={13} /><span>Post to IPD Bill</span></PPBtn>}
        {b.refundDue > 0 && <PPBtn perm="bill.collect" color="#d98a3a" onClick={() => setAct('refund')} testid="pbv-refund"><Undo2 size={13} /><span>Pay Refund</span></PPBtn>}
        {canCollect(b) && <PPBtn perm="bill.collect" color="#1d7a43" onClick={() => setAct('pay')} testid="pbv-pay"><IndianRupee size={13} /><span>Collect Payment</span></PPBtn>}
      </Footer>
      {act === 'pay' && <PayDialog b={b} onClose={() => setAct('')} onMsg={onMsg} />}
      {act === 'disc' && <ActionDialog title={`Discount · ${b.no}`} confirm="Apply Discount" color="#5b4fc7" onClose={() => setAct('')} testid="disc"
        intro={<p>Up to {MAX_DISCOUNT}% of {rs(b.gross)}, before any payment.</p>} fields={[{ key: 'pct', label: 'Discount %', req: true, type: 'number', initial: String(b.discountPct || '') }, { key: 'r', label: 'Reason', req: true, type: 'select', options: ['Senior citizen', 'Staff / dependant', 'Hospital scheme', 'Management approval'] }]}
        onSubmit={(v) => { if (!can('bill.discount')) throw new Error('Your role cannot give discounts'); run(() => applyDiscount(b.id, v.pct, v.r, user), `${v.pct}% discount applied to ${b.no}.`); }} />}
      {act === 'ipd' && <ActionDialog title={`Post ${b.no} to the in-patient bill`} confirm="Post to IPD Bill" color="#5b4fc7" onClose={() => setAct('')} testid="ipd"
        intro={<p>{rs(b.balance)} is added to the patient&apos;s in-patient account and settled with the final bill at discharge.</p>} fields={[]} onSubmit={() => run(() => postToIpd(b.id, user), `${b.no} posted to the in-patient bill.`)} />}
      {act === 'refund' && <ActionDialog title={`Refund ${rs(b.refundDue)} · ${b.no}`} confirm="Pay Refund" color="#d98a3a" onClose={() => setAct('')} testid="refund"
        fields={[{ key: 'mode', label: 'Refund Mode', req: true, type: 'select', options: ['Cash', 'Card', 'UPI'], initial: 'Cash' }, { key: 'ref', label: 'Reference' }]} onSubmit={(v) => run(() => recordRefund(b.id, v.mode, v.ref, user), `Refund paid on ${b.no}.`)} />}
      {log && <LogDialog title={b.no} log={b.log || []} onClose={() => setLog(false)} />}
    </Dialog>
  );
}

// ================================================================ Medicine Returns
export function MedicineReturnsPage() {
  const db = useDb(); const inv = useInv(); const ph = usePh(); const mounted = useMounted(); const user = usePhUser();
  const [tab, setTab] = useState('patient'); const [q, setQ] = useState(''); const [st, setSt] = useState(''); const [msg, setMsg] = useState<Msg>(null);
  const [view, setView] = useState<PRec | null>(null); const [act, setAct] = useState<{ k: string; r: Rec } | null>(null); const [newSup, setNewSup] = useState(false);
  const wh = pharmacyStore(inv)?.id || '';
  const prt = useMemo(() => [...ph.returns].reverse().filter((r) => (!st || r.status === st) && match(q, r.no, r.billNo, r.rxNo, patientName(db, r.patientId), r.lines.map((l: PRec) => l.medicine).join(' '))), [ph.returns, st, q, db]);
  const srt = inv.purchaseReturns.filter((r) => r.warehouseId === wh && (!st || r.status === st) && match(q, r.no, byId(inv.vendors, r.vendorId)?.name, r.reason)).sort((a, b) => String(b.no).localeCompare(String(a.no)));
  const p1 = usePager(prt); const p2 = usePager(srt);
  if (!mounted) return <Loading />;
  const run = (f: () => void, t: string) => { f(); setAct(null); setMsg({ t }); };
  return (
    <PhPage title="Medicine Returns" section="Prescriptions" testid="mr" tabs={[['patient', `PATIENT RETURNS (${ph.returns.length})`], ['new', 'NEW PATIENT RETURN'], ['supplier', `SUPPLIER RETURNS (${inv.purchaseReturns.filter((r) => r.warehouseId === wh).length})`]]} tab={tab} onTab={(k) => { setTab(k); setSt(''); }}
      info={<><Stat label="Patient returns pending" value={ph.returns.filter((r) => r.status === 'Pending Approval').length} color="#d98a3a" /><Stat label="Supplier returns to dispatch" value={inv.purchaseReturns.filter((r) => r.warehouseId === wh && r.status === 'Pending Dispatch').length} color="#1e9bea" /></>}>
      <Note msg={msg} testid="mr" />
      {tab === 'patient' && <>
        <Bar q={q} setQ={setQ} placeholder="Return no., bill, Rx, patient, medicine" testid="mr"><select value={st} onChange={(e) => setSt(e.target.value)}><option value="">All statuses</option>{['Pending Approval', 'Approved', 'Rejected'].map((x) => <option key={x}>{x}</option>)}</select></Bar>
        <Table testid="mr-table" head={['SN', 'Return No.', 'Date', 'Bill', 'Patient', 'Medicines', 'Reason', 'Refund', 'Status', 'Action']} empty={!prt.length && 'No patient return yet.'}>
          {p1.rows.map((r, i) => <tr key={r.id}><td>{p1.offset + i + 1}</td><td><b>{r.no}</b><div className="evs-sub">{r.createdBy}</div></td><td>{fmtDate(r.date)}</td><td>{r.billNo}<div className="evs-sub">{r.rxNo}</div></td><td>{patientName(db, r.patientId)}</td>
            <td>{r.lines.map((l: PRec) => `${l.medicine} × ${l.qty} (${l.condition})`).join(', ')}</td><td>{r.reason}</td><td className="num">{rs(r.amount)}</td><td><PhPill status={r.status} /></td>
            <td><span className="inline-flex gap-1.5"><IconBtn title="View" color="#1b7fc7" onClick={() => setView(r)}><Eye size={15} /></IconBtn>
              {r.status === 'Pending Approval' && <><PPBtn perm="return.approve" small color="#1d7a43" onClick={() => setAct({ k: 'ok', r })} testid={`mr-approve-${i}`}><CheckCircle2 size={12} /><span>Approve</span></PPBtn><PPBtn perm="return.approve" small color="#c62828" onClick={() => setAct({ k: 'no', r })}><span>Reject</span></PPBtn></>}
              <IconBtn title="Print" color="#3d4a5c" onClick={() => printPh({ title: 'MEDICINE RETURN NOTE', no: r.no, status: r.status, meta: [['Date', fmtDate(r.date)], ['Patient', patientName(db, r.patientId)], ['Bill', r.billNo], ['Prescription', r.rxNo], ['Reason', r.reason], ['Decided by', r.decidedBy]], columns: ['#', 'Medicine', 'Batch', 'Condition', 'Qty', 'Refund'], rows: r.lines.map((l: PRec, j: number) => [j + 1, l.medicine, l.batchNo, l.condition, l.qty, rs(l.amount)]), totals: [['Refund', rs(r.amount)]], signs: ['Received by', 'Approved by', 'Patient / Attendant'] })}><Printer size={14} /></IconBtn></span></td></tr>)}
        </Table>{p1.pager}
      </>}
      {tab === 'new' && <NewReturn onDone={(t) => { setTab('patient'); setMsg({ t }); }} />}
      {tab === 'supplier' && <>
        <Bar q={q} setQ={setQ} placeholder="Return no., supplier, reason" testid="mrs" right={<PPBtn perm="supplier.return" small onClick={() => setNewSup(true)} testid="mrs-new"><Plus size={12} /><span>New Supplier Return</span></PPBtn>}>
          <select value={st} onChange={(e) => setSt(e.target.value)}><option value="">All statuses</option>{['Pending Dispatch', 'Dispatched', 'Credit Note Received'].map((x) => <option key={x}>{x}</option>)}</select></Bar>
        <Table testid="mrs-table" head={['SN', 'Return No.', 'Date', 'Supplier', 'Source', 'Medicines', 'Amount', 'Status', 'Action']} empty={!srt.length && 'No supplier return from the pharmacy yet.'}>
          {p2.rows.map((r, i) => <tr key={r.id}><td>{p2.offset + i + 1}</td><td><b>{r.no}</b></td><td>{fmtDate(r.date)}</td><td>{byId(inv.vendors, r.vendorId)?.name}</td><td>{r.source}<div className="evs-sub">{r.reason}</div></td>
            <td>{r.lines.map((l: Rec) => `${itemOf(inv, l.itemId)?.name} ${l.batchNo} × ${l.qty}`).join(', ')}</td><td className="num">{rs(r.amount)}</td><td><PhPill status={r.status} /></td>
            <td><span className="inline-flex gap-1.5">{r.status === 'Pending Dispatch' && <PPBtn perm="supplier.return" small color="#0d59a0" onClick={() => setAct({ k: 'disp', r })} testid={`mrs-disp-${i}`}><Send size={12} /><span>Dispatch</span></PPBtn>}
              {r.status === 'Dispatched' && <PPBtn perm="supplier.return" small color="#1d7a43" onClick={() => setAct({ k: 'cn', r })} testid={`mrs-cn-${i}`}><span>Credit Note</span></PPBtn>}<LogBtn onClick={() => setAct({ k: 'log', r })} /></span></td></tr>)}
        </Table>{p2.pager}
      </>}
      {view && <Dialog title={`Return ${view.no}`} onClose={() => setView(null)} testid="mr-view" width={880}>
        <InfoBox><Cell k="Status" v={<PhPill status={view.status} />} /><Cell k="Patient" v={patientName(db, view.patientId)} /><Cell k="Bill" v={view.billNo} /><Cell k="Reason" v={view.reason} /><Cell k="Remarks" v={view.remarks} /><Cell k="Decided by" v={view.decidedBy} /></InfoBox>
        <table className="evs-table"><thead><tr>{['Medicine', 'Batch', 'Expiry', 'Condition', 'Qty', 'Refund', 'Goes to'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{view.lines.map((l: PRec, i: number) => <tr key={i}><td>{l.medicine}</td><td>{l.batchNo}</td><td>{fmtDate(l.expiryDate)}</td><td>{l.condition}</td><td>{l.qty}</td><td className="num">{rs(l.amount)}</td><td>{l.condition === 'Resaleable' ? 'Sale stock' : 'Quarantine'}</td></tr>)}</tbody></table>
      </Dialog>}
      {act?.k === 'ok' && <ActionDialog title={`Approve return ${act.r.no}`} confirm="Approve & Restock" color="#1d7a43" onClose={() => setAct(null)} testid="mr-okd"
        intro={<p>Resaleable medicines go back to the same batch in sale stock; damaged or expired ones go to quarantine. {rs(act.r.amount)} is credited on bill {act.r.billNo}.</p>} fields={[{ key: 'r', label: 'Remarks' }]} onSubmit={(v) => run(() => decideReturn(act.r.id, true, user, v.r), `${act.r.no} approved. Stock and bill ${act.r.billNo} updated.`)} />}
      {act?.k === 'no' && <ActionDialog title={`Reject return ${act.r.no}`} confirm="Reject" color="#c62828" onClose={() => setAct(null)} fields={[{ key: 'r', label: 'Reason', req: true, type: 'textarea' }]} onSubmit={(v) => run(() => decideReturn(act.r.id, false, user, v.r), `${act.r.no} rejected.`)} />}
      {act?.k === 'disp' && <ActionDialog title={`Dispatch ${act.r.no}`} confirm="Dispatch" color="#0d59a0" onClose={() => setAct(null)} intro={<p>The stock leaves the Pharmacy Store now.</p>} fields={[{ key: 'g', label: 'Gate Pass / Docket No.', req: true }]} onSubmit={(v) => run(() => { dispatchPurchaseReturn(act.r.id, user, v.g); syncMirror(); }, `${act.r.no} dispatched to the supplier.`)} />}
      {act?.k === 'cn' && <ActionDialog title={`Credit note for ${act.r.no}`} confirm="Record Credit Note" color="#1d7a43" onClose={() => setAct(null)} fields={[{ key: 'no', label: 'Credit Note No.', req: true }, { key: 'amt', label: 'Credit Amount (Rs.)', req: true, type: 'number', initial: String(act.r.amount) }]} onSubmit={(v) => run(() => closePurchaseReturn(act.r.id, user, v.no, v.amt), `Credit note recorded on ${act.r.no}.`)} />}
      {act?.k === 'log' && <LogDialog title={act.r.no} log={byId(inv.purchaseReturns, act.r.id)?.log || []} onClose={() => setAct(null)} />}
      {newSup && <SupplierReturnDialog onClose={() => setNewSup(false)} onDone={(no) => { setNewSup(false); setMsg({ t: `Supplier return ${no} created. Dispatch it when the goods leave.` }); }} />}
    </PhPage>
  );
}

function NewReturn({ onDone }: { onDone: (t: string) => void }) {
  const db = useDb(); const ph = usePh(); const user = usePhUser();
  const [billId, setBillId] = useState(''); const [reason, setReason] = useState(''); const [remarks, setRemarks] = useState(''); const [rows, setRows] = useState<Record<string, { qty: string; condition: string }>>({}); const [err, setErr] = useState('');
  const b = ph.bills.find((x) => x.id === billId);
  const lines = b ? b.lines.flatMap((l: PRec, li: number) => l.batches.map((x: PRec) => ({ l, li, x, key: `${li}:${x.batchId}`, can: returnable(ph, b, li, x.batchId) }))) : [];
  const total = lines.reduce((a: number, r: any) => a + Number(rows[r.key]?.qty || 0) * r.l.unitPrice * (1 - (b?.discountPct || 0) / 100), 0);
  const save = () => { setErr(''); try { const r = createReturn({ billId, reason, remarks, lines: lines.map((r: any) => ({ line: r.li, batchId: r.x.batchId, qty: rows[r.key]?.qty || 0, condition: rows[r.key]?.condition || (CONTROLLED.includes(r.l.schedule) ? 'Damaged / Opened' : 'Resaleable') })) }, user); onDone(`Return ${r.no} recorded for ${rs(r.amount)}. It updates stock and the bill after approval.`); } catch (e) { setErr(errText(e)); } };
  return (
    <Pad>
      {err && <p className="evs-note bad" role="alert" data-testid="nr-error">{err}</p>}
      <Section title="Return Details"><div className="evs-grid3">
        <Fld label="Pharmacy Bill" req><SearchSelect value={billId} onChange={(v) => { setBillId(v); setRows({}); }} placeholder="Search bill no., patient" testId="nr-bill" options={[...ph.bills].reverse().filter((x) => x.status !== 'Cancelled').map((x) => ({ value: x.id, label: `${x.no} · ${patientName(db, x.patientId)} · ${fmtDate(x.date)}` }))} /></Fld>
        <Fld label="Reason" req><select value={reason} onChange={(e) => setReason(e.target.value)} data-testid="nr-reason"><option value="">Select</option>{RETURN_REASONS.map((x) => <option key={x}>{x}</option>)}</select></Fld>
        <Fld label="Remarks"><input value={remarks} onChange={(e) => setRemarks(e.target.value)} data-testid="nr-remarks" /></Fld>
      </div></Section>
      {b && <Section title={`Medicines on ${b.no}`}>
        <table className="evs-table inv-grid"><thead><tr>{['Medicine', 'Batch', 'Expiry', 'Sold', 'Returnable', 'Return Qty', 'Condition', 'Refund'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{lines.map((r: any, i: number) => { const v = rows[r.key] || { qty: '', condition: CONTROLLED.includes(r.l.schedule) ? 'Damaged / Opened' : 'Resaleable' }; return (
            <tr key={r.key}><td><b>{r.l.medicine}</b>{r.l.schedule && <> <PhPill status={r.l.schedule} /></>}</td><td>{r.x.batchNo}</td><td>{fmtDate(r.x.expiryDate)}</td><td>{r.x.qty}</td><td>{r.can}</td>
              <td style={{ width: 90 }}><input type="number" min={0} max={r.can} disabled={!r.can} value={v.qty} onChange={(e) => setRows({ ...rows, [r.key]: { ...v, qty: e.target.value } })} data-testid={`nr-qty-${i}`} /></td>
              <td style={{ width: 170 }}><select value={v.condition} onChange={(e) => setRows({ ...rows, [r.key]: { ...v, condition: e.target.value } })}>{RETURN_CONDITIONS.map((c) => <option key={c}>{c}</option>)}</select></td>
              <td className="num">{rs(Number(v.qty || 0) * r.l.unitPrice * (1 - (b.discountPct || 0) / 100))}</td></tr>); })}</tbody>
          <tfoot><tr><td colSpan={7}>Refund total</td><td className="num">{rs(total)}</td></tr></tfoot></table>
        <p className="evs-sub">Returned controlled drugs never go back to sale stock. Resaleable medicines return to their batch only if not expired.</p>
      </Section>}
      <Footer><PPBtn perm="return.create" onClick={save} disabled={!b} testid="nr-save"><Undo2 size={13} /><span>Record Return</span></PPBtn></Footer>
    </Pad>
  );
}

function SupplierReturnDialog({ onClose, onDone }: { onClose: () => void; onDone: (no: string) => void }) {
  const inv = useInv(); const ph = usePh(); const user = usePhUser(); const wh = pharmacyStore(inv)?.id || '';
  const items = new Set(Object.values(ph.links));
  const bs = inv.batches.filter((b) => b.warehouseId === wh && b.qty > 0 && items.has(b.itemId));
  const [v, setV] = useState(''); const [batch, setBatch] = useState(''); const [qty, setQty] = useState(''); const [reason, setReason] = useState(''); const [err, setErr] = useState('');
  const go = () => { setErr(''); try { const r = savePurchaseReturn({ vendorId: v, warehouseId: wh, reason, lines: [{ batchId: batch, qty }] }, user); onDone(r.no); } catch (e) { setErr(errText(e)); } };
  return (
    <Dialog title="New Supplier Return" onClose={onClose} testid="srd" width={760}>
      {err && <p className="evs-note bad" role="alert">{err}</p>}
      <div className="evs-grid2">
        <Fld label="Supplier" req><select value={v} onChange={(e) => setV(e.target.value)} data-testid="srd-vendor"><option value="">Select</option>{usableVendors(inv).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Fld>
        <Fld label="Batch" req><select value={batch} onChange={(e) => setBatch(e.target.value)} data-testid="srd-batch"><option value="">Select</option>{bs.map((b) => <option key={b.id} value={b.id}>{itemOf(inv, b.itemId)?.name} · {b.batchNo} · exp {fmtDate(b.expiryDate)} · {b.status} · {b.qty}</option>)}</select></Fld>
        <Fld label="Quantity" req><input type="number" min={1} value={qty} onChange={(e) => setQty(e.target.value)} data-testid="srd-qty" /></Fld>
        <Fld label="Reason" req><select value={reason} onChange={(e) => setReason(e.target.value)} data-testid="srd-reason"><option value="">Select</option>{['Expired stock returned for credit', 'Near-expiry stock returned for credit', 'Damaged in transit', 'Drug recall by manufacturer', 'Quality complaint'].map((x) => <option key={x}>{x}</option>)}</select></Fld>
      </div>
      <Footer><Btn color="#6b7480" onClick={onClose}><span>Cancel</span></Btn><PPBtn perm="supplier.return" onClick={go} testid="srd-save"><span>Create Return</span></PPBtn></Footer>
    </Dialog>
  );
}

// ================================================================ Controlled Drugs
export function ControlledDrugsPage() {
  const db = useDb(); const inv = useInv(); const ph = usePh(); const mounted = useMounted();
  const [tab, setTab] = useState('list'); const [med, setMed] = useState(''); const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [area, setArea] = useState('Controlled Drugs'); const [q, setQ] = useState('');
  const [verify, setVerify] = useState<string | null>(null); const [msg, setMsg] = useState<Msg>(null);
  const wh = pharmacyStore(inv)?.id || '';
  const cds = db.medicineStock.filter((m) => isControlled(ph.meta[m.id]) && ph.links[m.id]).sort((a, b) => a.name.localeCompare(b.name));
  const sel = cds.find((m) => m.id === med) || cds[0];
  const itemId = sel ? ph.links[sel.id] : '';
  const register = useMemo(() => {
    if (!itemId) return [];
    let bal = 0;
    return inv.ledger.filter((l) => l.itemId === itemId && l.warehouseId === wh).slice().sort((a, b) => String(a.at).localeCompare(String(b.at))).map((l) => {
      bal += (l.qtyIn || 0) - (l.qtyOut || 0);
      const disp = l.refType === 'Prescription' ? ph.dispenses.find((d) => d.rxNo === l.refNo && d.lines.some((x: PRec) => x.itemId === itemId && x.batches.some((b: PRec) => b.batchNo === l.batchNo))) : undefined;
      const line = disp?.lines.find((x: PRec) => x.itemId === itemId);
      return { l, bal, disp, line };
    }).filter((r) => (!from || r.l.date >= from) && (!to || r.l.date <= to)).reverse();
  }, [inv.ledger, itemId, wh, ph.dispenses, from, to]);
  const audits = [...ph.audit].reverse().filter((a) => (!area || a.area === area) && match(q, a.action, a.ref, a.note, a.by));
  const rp = usePager(register, 25); const vp = usePager([...ph.cdChecks].reverse()); const ap = usePager(audits, 25);
  if (!mounted) return <Loading />;
  const lastCheck = (id: string) => [...ph.cdChecks].reverse().find((c) => c.medId === id);
  const month = today().slice(0, 7);
  return (
    <PhPage title="Controlled Drugs" section="Stock" testid="cd" tabs={[['list', `CONTROLLED DRUGS (${cds.length})`], ['register', 'DRUG REGISTER'], ['verify', `PHYSICAL VERIFICATION (${ph.cdChecks.length})`], ['audit', 'AUDIT TRAIL']]} tab={tab} onTab={setTab}
      info={<><Stat label="Schedules" value={CONTROLLED.join(', ')} color="#c62828" /><Stat label="Not counted today" value={cds.filter((m) => lastCheck(m.id)?.date !== today()).length} color="#d98a3a" /></>}>
      <Note msg={msg} testid="cd" />
      {tab === 'list' && <Table testid="cd-table" head={['SN', 'Medicine', 'Schedule', 'Book Balance', 'Usable', 'Dispensed This Month', 'Last Count', 'Result', 'Action']} empty={!cds.length && 'No controlled drug. Mark a medicine as Schedule H1, Schedule X or NDPS in Medicine Master.'}>
        {cds.map((m, i) => { const it = ph.links[m.id]; const c = lastCheck(m.id); const out = inv.ledger.filter((l) => l.itemId === it && l.warehouseId === wh && l.refType === 'Prescription' && String(l.date).slice(0, 7) === month).reduce((a, l) => a + (l.qtyOut || 0), 0); return (
          <tr key={m.id}><td>{i + 1}</td><td><b>{m.name}</b><div className="evs-sub">{m.generic}</div></td><td><PhPill status={ph.meta[m.id]?.schedule} /></td><td><b>{cdBook(inv, it, wh)}</b></td><td>{m.stock}</td><td>{out}</td>
            <td>{c ? <>{fmtDate(c.date)}<div className="evs-sub">{c.by}</div></> : 'Never'}</td><td>{c ? <PhPill status={c.variance ? 'Difference' : 'Matched'} /> : '-'}</td>
            <td><span className="inline-flex gap-1.5"><IconBtn title="Open register" color="#1b7fc7" onClick={() => { setMed(m.id); setTab('register'); }} testid={`cd-reg-${i}`}><Eye size={15} /></IconBtn><PPBtn perm="cd.verify" small color="#0d59a0" onClick={() => setVerify(m.id)} testid={`cd-verify-${i}`}><ClipboardCheck size={12} /><span>Count</span></PPBtn></span></td></tr>); })}
      </Table>}
      {tab === 'register' && <>
        <div className="evs-bar" style={{ flexWrap: 'wrap', gap: 8 }}><span className="flex flex-wrap items-center gap-2">
          <select value={sel?.id || ''} onChange={(e) => setMed(e.target.value)} data-testid="cd-med">{cds.map((m) => <option key={m.id} value={m.id}>{m.name} ({ph.meta[m.id]?.schedule})</option>)}</select>
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} title="From" /><input type="date" value={to} onChange={(e) => setTo(e.target.value)} title="To" /></span>
          {sel && <Btn small onClick={() => printPh({ title: 'CONTROLLED DRUG REGISTER', no: sel.name, status: ph.meta[sel.id]?.schedule, landscape: true, meta: [['Medicine', `${sel.name} (${sel.generic})`], ['Store', pharmacyStore(inv)?.name], ['Book balance', cdBook(inv, itemId, wh)]],
            columns: ['Date', 'Transaction', 'Reference', 'Patient / Party', 'Prescriber', 'ID Verified', 'Witness', 'Batch', 'In', 'Out', 'Balance', 'By'],
            rows: [...register].reverse().map((r) => [dateTime(r.l.at), r.l.txnType, r.l.refNo, r.l.party, r.disp ? `${r.disp.prescriber}${r.disp.registrationNo ? ` (${r.disp.registrationNo})` : ''}` : '', r.line?.cd ? `${r.line.cd.idProof} ${r.line.cd.idNumber}` : '', r.line?.cd?.witness || '', r.l.batchNo, r.l.qtyIn || '', r.l.qtyOut || '', r.bal, r.l.by]),
            signs: ['Pharmacist', 'Chief Pharmacist', 'Medical Superintendent'] })}><Printer size={13} /><span>Print Register</span></Btn>}
        </div>
        <Table testid="cdr-table" head={['Date', 'Transaction', 'Reference', 'Patient / Party', 'Prescriber', 'ID Verified', 'Witness', 'Batch', 'In', 'Out', 'Balance', 'By']} empty={!register.length && 'No entry in the register.'}>
          {rp.rows.map((r) => <tr key={r.l.id}><td style={{ whiteSpace: 'nowrap' }}>{dateTime(r.l.at)}</td><td>{r.l.txnType}</td><td><b>{r.l.refNo}</b></td><td>{r.l.party || '-'}</td><td>{r.disp ? <>{r.disp.prescriber}<div className="evs-sub">{r.disp.registrationNo}</div></> : '-'}</td>
            <td>{r.line?.cd ? `${r.line.cd.idProof} ${r.line.cd.idNumber}` : '-'}</td><td>{r.line?.cd?.witness || '-'}</td><td>{r.l.batchNo}</td><td style={{ color: '#1d7a43', fontWeight: 700 }}>{r.l.qtyIn || ''}</td><td style={{ color: '#c62828', fontWeight: 700 }}>{r.l.qtyOut || ''}</td><td><b>{r.bal}</b></td><td>{r.l.by}</td></tr>)}
        </Table>{rp.pager}
      </>}
      {tab === 'verify' && <>
        <div className="evs-bar"><span className="evs-sub">Count every controlled drug physically, with a witness. A difference raises a stock adjustment for approval.</span><PPBtn perm="cd.verify" small onClick={() => setVerify(cds[0]?.id || '')} disabled={!cds.length} testid="cd-new-count"><Plus size={12} /><span>New Count</span></PPBtn></div>
        <Table testid="cdv-table" head={['SN', 'When', 'Medicine', 'Schedule', 'Book', 'Physical', 'Difference', 'Witness', 'Adjustment', 'Counted By', 'Remarks']} empty={!ph.cdChecks.length && 'No count recorded yet.'}>
          {vp.rows.map((c, i) => <tr key={c.id}><td>{vp.offset + i + 1}</td><td>{dateTime(c.at)}</td><td><b>{c.medicine}</b></td><td><PhPill status={c.schedule} /></td><td>{c.book}</td><td>{c.physical}</td><td style={{ color: c.variance ? '#c62828' : '#1d7a43', fontWeight: 700 }}>{c.variance > 0 ? `+${c.variance}` : c.variance}</td><td>{c.witness}</td><td>{c.adjustmentNo || '-'}</td><td>{c.by}</td><td>{c.remarks || '-'}</td></tr>)}
        </Table>{vp.pager}
      </>}
      {tab === 'audit' && <>
        <Bar q={q} setQ={setQ} placeholder="Action, reference, user" testid="cda" right={<Btn small onClick={() => downloadCsv('pharmacy-audit', ['When', 'Area', 'Action', 'Reference', 'Details', 'By', 'Role'], audits.map((a) => [a.at, a.area, a.action, a.ref, a.note, a.by, a.role]))}><Download size={13} /><span>CSV</span></Btn>}>
          <select value={area} onChange={(e) => setArea(e.target.value)} data-testid="cda-area"><option value="">All pharmacy areas</option>{Array.from(new Set(ph.audit.map((a) => a.area))).sort().map((x) => <option key={x}>{x}</option>)}</select>
        </Bar>
        <Table testid="cda-table" head={['When', 'Area', 'Action', 'Reference', 'Details', 'By']} empty={!audits.length && 'No audit entry.'}>
          {ap.rows.map((a) => <tr key={a.id}><td style={{ whiteSpace: 'nowrap' }}>{dateTime(a.at)}</td><td>{a.area}</td><td><b>{a.action}</b></td><td>{a.ref || '-'}</td><td>{a.note || '-'}</td><td>{a.by}</td></tr>)}
        </Table>{ap.pager}
      </>}
      {verify !== null && <CountDialog medId={verify} cds={cds} onClose={() => setVerify(null)} onDone={(t) => { setVerify(null); setTab('verify'); setMsg({ t }); }} />}
    </PhPage>
  );
}

function CountDialog({ medId, cds, onClose, onDone }: { medId: string; cds: Rec[]; onClose: () => void; onDone: (t: string) => void }) {
  const inv = useInv(); const ph = usePh(); const user = usePhUser(); const wh = pharmacyStore(inv)?.id || '';
  const [m, setM] = useState(medId); const [physical, setPhysical] = useState(''); const [witness, setWitness] = useState(''); const [remarks, setRemarks] = useState(''); const [err, setErr] = useState('');
  const book = ph.links[m] ? cdBook(inv, ph.links[m], wh) : 0; const diff = physical === '' ? null : Number(physical) - book;
  const go = () => { setErr(''); try { const c = verifyControlled({ medId: m, physical, witness, remarks }, user); onDone(c.variance ? `Count recorded with a difference of ${c.variance}. Adjustment ${c.adjustmentNo} raised for approval.` : `Count of ${c.medicine} matched the book balance (${c.book}).`); } catch (e) { setErr(errText(e)); } };
  return (
    <Dialog title="Controlled Drug Physical Count" onClose={onClose} testid="cdc" width={720}>
      {err && <p className="evs-note bad" role="alert" data-testid="cdc-error">{err}</p>}
      <div className="evs-grid2">
        <Fld label="Medicine" req><select value={m} onChange={(e) => setM(e.target.value)} data-testid="cdc-med">{cds.map((x) => <option key={x.id} value={x.id}>{x.name} ({ph.meta[x.id]?.schedule})</option>)}</select></Fld>
        <Fld label="Book Balance"><input className="evs-ro" readOnly value={book} /></Fld>
        <Fld label="Physical Count" req><input type="number" min={0} value={physical} onChange={(e) => setPhysical(e.target.value)} data-testid="cdc-physical" /></Fld>
        <Fld label="Difference"><input className="evs-ro" readOnly value={diff === null ? '' : diff > 0 ? `+${diff}` : String(diff)} style={{ color: diff ? '#c62828' : '#1d7a43', fontWeight: 700 }} /></Fld>
        <Fld label="Witness" req><input value={witness} onChange={(e) => setWitness(e.target.value)} placeholder="Name of the second person" data-testid="cdc-witness" /></Fld>
        <Fld label="Remarks" req={!!diff}><input value={remarks} onChange={(e) => setRemarks(e.target.value)} data-testid="cdc-remarks" /></Fld>
      </div>
      <Footer><Btn color="#6b7480" onClick={onClose}><span>Cancel</span></Btn><PPBtn perm="cd.verify" onClick={go} testid="cdc-save"><ClipboardCheck size={13} /><span>Record Count</span></PPBtn></Footer>
    </Dialog>
  );
}
