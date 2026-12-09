"use client";

/**
 * Receivables & Payables, Accounting & GST, Expense Management and Cash & Bank Management.
 *
 * Every bill, receipt, refund, claim settlement, payable, expense and bank transfer in this module posts a
 * double-entry voucher, so the trial balance, the GST summary and the cash book are built from the same records the
 * billing counter creates. Vouchers can also be entered by hand; debit must equal credit.
 */
import React, { useMemo, useState } from 'react';
import { BookOpen, Building2, CheckCircle2, Download, Eye, IndianRupee, Landmark, Plus, Printer, Receipt, Trash2, Wallet, XCircle } from 'lucide-react';
import { useMounted } from '@/features/admin/ui';
import { useDb } from '@/data/db';
import { useFin, type FRec } from '@/data/finance/store';
import {
  BUCKETS, COA, EXPENSE_HEADS, PAY_MODES, accountBalance, accountToForm, approveVendorBill, bankMovement, closeShift, decideExpense, emptyAccount, emptyExpense, emptyVendorBill,
  gstSummary, num, payExpense, payVendorBill, payables, postJournal, receivables, reconcileTxn, saveAccount, saveExpense, saveVendorBill, trialBalance,
  type AccountForm, type ExpenseForm, type JournalLineIn, type VendorBillForm,
} from '@/data/finance/engine';
import {
  ActionDialog, Bar, Btn, Cell, DateRange, Dialog, Fld, Footer, IconBtn, InfoBox, Kpi, Kpis, Loading, LogDialog, Note, FPBtn, FinPage, FinPill, Pad, Section, Stat, Table,
  dateTime, downloadCsv, errText, fmtDate, match, rs, usePager, useFinUser, type Msg,
} from './ui';
import { printFin } from './print';

const today = () => new Date().toISOString().slice(0, 10);
const monthStart = () => `${today().slice(0, 7)}-01`;
const accountOptions = (fin: ReturnType<typeof useFin>) => fin.accounts.filter((a) => a.status === 'Active').map((a) => a.name);
const accountIdOf = (fin: ReturnType<typeof useFin>, name: string) => fin.accounts.find((a) => a.name === name)?.id;

// ================================================================ Receivables & Payables
export function ReceivablesPayablesPage() {
  const db = useDb(); const fin = useFin(); const mounted = useMounted(); const user = useFinUser();
  const [tab, setTab] = useState('ar'); const [q, setQ] = useState(''); const [bucket, setBucket] = useState(''); const [payer, setPayer] = useState('');
  const [msg, setMsg] = useState<Msg>(null); const [act, setAct] = useState<{ k: string; v: FRec } | null>(null); const [form, setForm] = useState<{ f: VendorBillForm; id?: string } | null>(null); const [log, setLog] = useState<FRec | null>(null);
  const ar = useMemo(() => receivables(db, fin), [db, fin]);
  const ap = useMemo(() => payables(fin), [fin]);
  const arRows = ar.rows.filter((r) => (!bucket || r.bucket === bucket) && (!payer || r.category === payer) && match(q, r.b.no, r.b.invoiceNo, r.party, r.patient));
  const apRows = ap.rows.filter((r) => (!bucket || r.bucket === bucket) && match(q, r.v.no, r.v.vendor, r.v.invoiceNo, r.v.head, r.v.poNo));
  const pending = fin.vendorBills.filter((v) => v.status === 'Pending Approval');
  const p1 = usePager(arRows, 25); const p2 = usePager(apRows, 25); const p3 = usePager(fin.vendorBills.slice().reverse(), 25);
  if (!mounted) return <Loading />;
  const run = (fn: () => void, t: string) => { try { fn(); setAct(null); setMsg({ t }); } catch (e) { setMsg({ t: errText(e), bad: true }); } };
  return (
    <FinPage title="Receivables & Payables" section="Accounts & Compliance" testid="rp" tab={tab} onTab={(k) => { setTab(k); setBucket(''); setQ(''); }}
      tabs={[['ar', `RECEIVABLES (${ar.rows.length})`], ['ap', `PAYABLES (${ap.rows.length})`], ['bills', `VENDOR BILLS (${fin.vendorBills.length})`]]}
      info={<><Stat label="Receivable" value={rs(ar.total)} color="#c62828" /><Stat label="Payable" value={rs(ap.total)} color="#9a5a17" />
        <Stat label="Net position" value={rs(ar.total - ap.total)} color="#1d7a43" /><Stat label="Payables to approve" value={pending.length} color="#d98a3a" /></>}
      actions={<FPBtn perm="ap.manage" onClick={() => setForm({ f: emptyVendorBill() })} testid="rp-new"><Plus size={14} /><span>Record Vendor Bill</span></FPBtn>}>
      <Note msg={msg} testid="rp" />
      {tab === 'ar' && <>
        <Kpis>{ar.byBucket.map((b) => <Kpi key={b.k} label={`${b.k} · ${b.count} bill(s)`} value={rs(b.amount)} color={b.k === BUCKETS[3] ? '#c62828' : b.k === BUCKETS[2] ? '#d98a3a' : '#1e9bea'} onClick={() => setBucket(bucket === b.k ? '' : b.k)} testid={`rp-b-${b.k.slice(0, 2)}`} />)}</Kpis>
        <Bar q={q} setQ={setQ} placeholder="Bill no., patient, insurer, company" testid="rp-ar"
          right={<Btn small onClick={() => downloadCsv('receivables', ['Bill', 'Invoice', 'Date', 'Patient', 'Party', 'Payer', 'Net', 'Paid', 'Balance', 'Age (days)', 'Bucket', 'Claim'], arRows.map((r) => [r.b.no, r.b.invoiceNo, r.b.date, r.patient, r.party, r.category, r.b.net, r.b.paid, r.balance, r.days, r.bucket, r.claimStatus]))}><Download size={13} /><span>CSV</span></Btn>}>
          <select value={payer} onChange={(e) => setPayer(e.target.value)} data-testid="rp-payer"><option value="">All payers</option>{Array.from(new Set(ar.rows.map((r) => r.category))).map((c) => <option key={c}>{c}</option>)}</select>
          <select value={bucket} onChange={(e) => setBucket(e.target.value)}><option value="">All ages</option>{BUCKETS.map((b) => <option key={b}>{b}</option>)}</select>
        </Bar>
        <Table testid="rp-ar-table" head={['SN', 'Bill No.', 'Date', 'Patient', 'Party', 'Payer', 'Net', 'Received', 'Outstanding', 'Age', 'Bucket', 'Claim']}
          empty={!arRows.length && (ar.rows.length ? 'No receivable matches.' : 'Nothing is receivable: every final invoice is settled.')}>
          {p1.rows.map((r, i) => <tr key={r.b.id}><td>{p1.offset + i + 1}</td><td><b>{r.b.no}</b><div className="evs-sub">{r.b.invoiceNo}</div></td><td>{fmtDate(r.b.date)}</td>
            <td>{r.patient}</td><td>{r.party}</td><td><FinPill status={r.category} /></td><td className="num">{rs(r.b.net)}</td><td className="num">{rs(r.b.paid)}</td>
            <td className="num" style={{ color: '#c62828', fontWeight: 700 }}>{rs(r.balance)}</td><td>{r.days} d</td><td><FinPill status={r.bucket === BUCKETS[3] ? 'Overdue' : r.bucket === BUCKETS[0] ? 'Due Soon' : 'Pending'} /> <span className="evs-sub">{r.bucket}</span></td>
            <td>{r.claimStatus ? <FinPill status={r.claimStatus} /> : '-'}</td></tr>)}
        </Table>
        {p1.pager}
      </>}
      {tab === 'ap' && <>
        <Kpis>{ap.byBucket.map((b) => <Kpi key={b.k} label={`${b.k} · ${b.count} bill(s)`} value={rs(b.amount)} color={b.k === BUCKETS[3] ? '#c62828' : '#9a5a17'} onClick={() => setBucket(bucket === b.k ? '' : b.k)} />)}</Kpis>
        <Bar q={q} setQ={setQ} placeholder="Payable no., vendor, invoice, head" testid="rp-ap"
          right={<Btn small onClick={() => downloadCsv('payables', ['Payable', 'Vendor', 'Invoice', 'Invoice date', 'Due date', 'Head', 'Amount', 'Paid', 'Outstanding', 'Age (days)', 'Status'], apRows.map((r) => [r.v.no, r.v.vendor, r.v.invoiceNo, r.v.invoiceDate, r.v.dueDate, r.v.head, r.v.amount, r.v.paid, r.balance, r.days, r.v.status]))}><Download size={13} /><span>CSV</span></Btn>}>
          <select value={bucket} onChange={(e) => setBucket(e.target.value)}><option value="">All ages</option>{BUCKETS.map((b) => <option key={b}>{b}</option>)}</select>
        </Bar>
        <Table testid="rp-ap-table" head={['SN', 'Payable No.', 'Vendor', 'Invoice', 'Due', 'Head', 'Amount', 'Paid', 'Outstanding', 'Age', 'Status', 'Action']}
          empty={!apRows.length && (ap.rows.length ? 'No payable matches.' : 'Nothing is payable: every approved vendor bill is paid.')}>
          {p2.rows.map((r, i) => <tr key={r.v.id}><td>{p2.offset + i + 1}</td><td><b>{r.v.no}</b></td><td>{r.v.vendor}</td><td>{r.v.invoiceNo}<div className="evs-sub">{fmtDate(r.v.invoiceDate)}</div></td>
            <td style={{ color: r.overdue ? '#c62828' : undefined }}>{fmtDate(r.v.dueDate)}</td><td>{r.v.head}</td><td className="num">{rs(r.v.amount)}</td><td className="num">{rs(r.v.paid)}</td>
            <td className="num" style={{ fontWeight: 700 }}>{rs(r.balance)}</td><td>{r.days} d</td><td><FinPill status={r.v.status} /></td>
            <td><FPBtn perm="ap.pay" small color="#1d7a43" onClick={() => setAct({ k: 'pay', v: r.v })} testid={`rp-pay-${i}`}><IndianRupee size={12} /><span>Pay</span></FPBtn></td></tr>)}
        </Table>
        {p2.pager}
      </>}
      {tab === 'bills' && <>
        <Bar q={q} setQ={setQ} placeholder="Payable no., vendor, invoice, PO, GRN" testid="rp-vb"
          right={<FPBtn perm="ap.manage" small onClick={() => setForm({ f: emptyVendorBill() })}><Plus size={12} /><span>Record Vendor Bill</span></FPBtn>} />
        <Table testid="rp-vb-table" head={['SN', 'Payable No.', 'Vendor', 'Invoice', 'Head', 'Taxable', 'GST', 'Amount', 'Paid', 'Status', 'Recorded By', 'Action']}
          empty={!fin.vendorBills.length && 'No vendor bill recorded yet.'}>
          {p3.rows.filter((v) => match(q, v.no, v.vendor, v.invoiceNo, v.poNo, v.grnNo, v.head)).map((v, i) => <tr key={v.id}><td>{p3.offset + i + 1}</td><td><b>{v.no}</b></td><td>{v.vendor}</td>
            <td>{v.invoiceNo}<div className="evs-sub">{fmtDate(v.invoiceDate)}{v.poNo ? ` · PO ${v.poNo}` : ''}{v.grnNo ? ` · GRN ${v.grnNo}` : ''}</div></td><td>{v.head}</td>
            <td className="num">{rs(v.taxable)}</td><td className="num">{rs(v.gst)}</td><td className="num"><b>{rs(v.amount)}</b></td><td className="num">{rs(v.paid)}</td><td><FinPill status={v.status} /></td><td>{v.createdBy}</td>
            <td><span className="inline-flex gap-1.5">
              {v.status === 'Pending Approval' && <><FPBtn perm="ap.manage" small color="#1d7a43" onClick={() => setAct({ k: 'ok', v })} testid={`rp-ok-${i}`}><CheckCircle2 size={12} /><span>Approve</span></FPBtn>
                <FPBtn perm="ap.manage" small color="#c62828" onClick={() => setAct({ k: 'no', v })}><XCircle size={12} /><span>Reject</span></FPBtn>
                <FPBtn perm="ap.manage" small color="#0d59a0" onClick={() => setForm({ f: vendorToForm(v), id: v.id })}><span>Edit</span></FPBtn></>}
              {['Approved', 'Partially Paid'].includes(String(v.status)) && <FPBtn perm="ap.pay" small color="#1d7a43" onClick={() => setAct({ k: 'pay', v })}><IndianRupee size={12} /><span>Pay</span></FPBtn>}
              <IconBtn title="History" color="#0d3b6e" onClick={() => setLog(v)}><Eye size={15} /></IconBtn></span></td></tr>)}
        </Table>
        {p3.pager}
      </>}
      {act?.k === 'ok' && <ActionDialog title={`Approve payable ${act.v.no}`} confirm="Approve" color="#1d7a43" onClose={() => setAct(null)} testid="rp-okd"
        intro={<p>{act.v.vendor} · {rs(act.v.amount)}. Approving books the expense and the creditor.</p>} fields={[{ key: 'r', label: 'Remarks' }]}
        onSubmit={(v) => run(() => approveVendorBill(act.v.id, true, user, v.r), `${act.v.no} approved for payment.`)} />}
      {act?.k === 'no' && <ActionDialog title={`Reject payable ${act.v.no}`} confirm="Reject" color="#c62828" onClose={() => setAct(null)}
        fields={[{ key: 'r', label: 'Reason', req: true, type: 'textarea' }]} onSubmit={(v) => run(() => approveVendorBill(act.v.id, false, user, v.r), `${act.v.no} rejected.`)} />}
      {act?.k === 'pay' && <ActionDialog title={`Pay ${act.v.vendor} · ${act.v.no}`} confirm="Make Payment" color="#1d7a43" onClose={() => setAct(null)} testid="rp-payd"
        intro={<p>Outstanding <b>{rs(act.v.balance)}</b> on invoice {act.v.invoiceNo}.</p>}
        fields={[{ key: 'amount', label: 'Amount (Rs.)', req: true, type: 'number', initial: String(act.v.balance) }, { key: 'mode', label: 'Mode', req: true, type: 'select', options: ['NEFT / RTGS', 'Cheque', 'Net Banking', 'Cash', 'UPI'], initial: 'NEFT / RTGS' },
          { key: 'account', label: 'Paid from', type: 'select', options: accountOptions(fin) }, { key: 'ref', label: 'UTR / cheque no.' }]}
        onSubmit={(v) => run(() => payVendorBill(act.v.id, { amount: v.amount, mode: v.mode, ref: v.ref, accountId: accountIdOf(fin, v.account) }, user), `${rs(v.amount)} paid to ${act.v.vendor}.`)} />}
      {form && <VendorBillDialog init={form} onClose={() => setForm(null)} onDone={(t) => { setForm(null); setTab('bills'); setMsg({ t }); }} />}
      {log && <LogDialog title={log.no} log={log.log || []} onClose={() => setLog(null)} />}
    </FinPage>
  );
}

const vendorToForm = (v: FRec): VendorBillForm => ({ vendor: v.vendor, invoiceNo: v.invoiceNo, invoiceDate: v.invoiceDate, dueDate: v.dueDate, head: v.head, amount: String(v.taxable), gstPct: String(v.gstPct), poNo: v.poNo, grnNo: v.grnNo, narration: v.narration });

function VendorBillDialog({ init, onClose, onDone }: { init: { f: VendorBillForm; id?: string }; onClose: () => void; onDone: (t: string) => void }) {
  const user = useFinUser();
  const [f, setF] = useState<VendorBillForm>(init.f); const [err, setErr] = useState('');
  const set = (k: keyof VendorBillForm, v: string) => setF((x) => ({ ...x, [k]: v }));
  const gst = Math.round(num(f.amount) * num(f.gstPct)) / 100;
  const go = () => { setErr(''); try { const v = saveVendorBill(f, user, init.id); onDone(`Payable ${v.no} recorded for ${rs(v.amount)}. It needs an approval before payment.`); } catch (e) { setErr(errText(e)); } };
  return (
    <Dialog title={init.id ? `Edit Payable · ${init.f.invoiceNo}` : 'Record Vendor Bill'} onClose={onClose} testid="rp-vbd" width={860}>
      {err && <p className="evs-note bad" role="alert" data-testid="rp-vbd-error">{err}</p>}
      <div className="evs-grid2">
        <Fld label="Vendor" req><input value={f.vendor} onChange={(e) => set('vendor', e.target.value)} data-testid="rp-vbd-vendor" /></Fld>
        <Fld label="Vendor Invoice No." req><input value={f.invoiceNo} onChange={(e) => set('invoiceNo', e.target.value)} data-testid="rp-vbd-inv" /></Fld>
        <Fld label="Invoice Date" req><input type="date" max={today()} value={f.invoiceDate} onChange={(e) => set('invoiceDate', e.target.value)} /></Fld>
        <Fld label="Payment Due Date"><input type="date" value={f.dueDate} onChange={(e) => set('dueDate', e.target.value)} /></Fld>
        <Fld label="Expense Head" req><select value={f.head} onChange={(e) => set('head', e.target.value)}>{EXPENSE_HEADS.map((h) => <option key={h}>{h}</option>)}</select></Fld>
        <Fld label="Taxable Amount (Rs.)" req><input type="number" min={1} value={f.amount} onChange={(e) => set('amount', e.target.value)} data-testid="rp-vbd-amt" /></Fld>
        <Fld label="GST %"><select value={f.gstPct} onChange={(e) => set('gstPct', e.target.value)}>{[0, 5, 12, 18, 28].map((g) => <option key={g} value={g}>{g}</option>)}</select></Fld>
        <Fld label="Invoice Total"><input className="evs-ro" readOnly value={rs(num(f.amount) + gst)} style={{ fontWeight: 700 }} /></Fld>
        <Fld label="Purchase Order No." hint="From the Inventory module, if any."><input value={f.poNo} onChange={(e) => set('poNo', e.target.value)} /></Fld>
        <Fld label="GRN No."><input value={f.grnNo} onChange={(e) => set('grnNo', e.target.value)} /></Fld>
        <Fld label="Narration" wide><input value={f.narration} onChange={(e) => set('narration', e.target.value)} placeholder="What was bought or which service" /></Fld>
      </div>
      <Footer><Btn color="#6b7480" onClick={onClose}><span>Cancel</span></Btn><FPBtn perm="ap.manage" onClick={go} testid="rp-vbd-save"><Receipt size={13} /><span>{init.id ? 'Update Payable' : 'Record Payable'}</span></FPBtn></Footer>
    </Dialog>
  );
}

// ================================================================ Accounting & GST
export function AccountingGstPage() {
  const fin = useFin(); const mounted = useMounted(); const user = useFinUser();
  const [tab, setTab] = useState('vouchers'); const [q, setQ] = useState(''); const [source, setSource] = useState(''); const [from, setFrom] = useState(monthStart()); const [to, setTo] = useState(today());
  const [msg, setMsg] = useState<Msg>(null); const [view, setView] = useState<FRec | null>(null); const [newOn, setNewOn] = useState(false);
  const vouchers = useMemo(() => fin.journals.slice().reverse().filter((j) => (!source || j.source === source) && (!from || j.date >= from) && (!to || j.date <= to)
    && match(q, j.no, j.narration, j.refNo, j.source, j.lines.map((l: FRec) => l.name).join(' '))), [fin.journals, source, from, to, q]);
  const tb = useMemo(() => trialBalance(fin, from, to), [fin, from, to]);
  const gst = useMemo(() => gstSummary(fin, from, to), [fin, from, to]);
  const pg = usePager(vouchers, 25);
  if (!mounted) return <Loading />;
  return (
    <FinPage title="Accounting & GST" section="Accounts & Compliance" testid="ac" tab={tab} onTab={setTab}
      tabs={[['vouchers', `VOUCHERS (${fin.journals.length})`], ['tb', 'TRIAL BALANCE'], ['coa', 'CHART OF ACCOUNTS'], ['gst', 'GST SUMMARY']]}
      info={<><Stat label="Vouchers" value={fin.journals.length} color="#0d59a0" /><Stat label="GST payable" value={rs(gst.payable)} color={gst.payable > 0 ? '#c62828' : '#1d7a43'} />
        <Stat label="Trial balance" value={Math.abs(tb.debit - tb.credit) < 0.01 ? 'Tallied' : 'Difference'} color={Math.abs(tb.debit - tb.credit) < 0.01 ? '#1d7a43' : '#c62828'} /></>}
      actions={<FPBtn perm="journal.post" onClick={() => setNewOn(true)} testid="ac-new"><Plus size={14} /><span>New Journal Voucher</span></FPBtn>}>
      <Note msg={msg} testid="ac" />
      {tab === 'vouchers' && <>
        <Bar q={q} setQ={setQ} placeholder="Voucher no., narration, reference, account" testid="ac"
          right={<Btn small onClick={() => downloadCsv('vouchers', ['Voucher', 'Date', 'Source', 'Reference', 'Narration', 'Account', 'Debit', 'Credit'], vouchers.flatMap((j) => j.lines.map((l: FRec) => [j.no, j.date, j.source, j.refNo, j.narration, `${l.code} ${l.name}`, l.debit, l.credit])))}><Download size={13} /><span>CSV</span></Btn>}>
          <select value={source} onChange={(e) => setSource(e.target.value)} data-testid="ac-source"><option value="">All sources</option>{Array.from(new Set(fin.journals.map((j) => String(j.source)))).sort().map((s) => <option key={s}>{s}</option>)}</select>
          <DateRange from={from} to={to} setFrom={setFrom} setTo={setTo} testid="ac" />
        </Bar>
        <Table testid="ac-table" head={['SN', 'Voucher No.', 'Date', 'Source', 'Reference', 'Narration', 'Debit', 'Credit', 'Posted By', 'Action']}
          empty={!vouchers.length && (fin.journals.length ? 'No voucher in this period.' : 'No voucher yet. Vouchers are posted automatically when a bill, receipt, expense or payable is saved.')}>
          {pg.rows.map((j, i) => <tr key={j.id}><td>{pg.offset + i + 1}</td><td><b>{j.no}</b></td><td>{fmtDate(j.date)}</td><td><FinPill status={j.auto ? 'Approved' : 'Draft'} /> <span className="evs-sub">{j.source}</span></td>
            <td>{j.refNo || '-'}</td><td>{j.narration}</td><td className="num">{rs(j.debit)}</td><td className="num">{rs(j.credit)}</td><td>{j.by}</td>
            <td><span className="inline-flex gap-1.5"><IconBtn title="View voucher" color="#1b7fc7" onClick={() => setView(j)} testid={`ac-view-${i}`}><Eye size={15} /></IconBtn>
              <IconBtn title="Print" color="#3d4a5c" onClick={() => printVoucher(j)}><Printer size={14} /></IconBtn></span></td></tr>)}
        </Table>
        {pg.pager}
      </>}
      {tab === 'tb' && <>
        <div className="evs-bar"><span className="flex flex-wrap items-center gap-2"><DateRange from={from} to={to} setFrom={setFrom} setTo={setTo} testid="ac-tb" /></span>
          <span><Btn small onClick={() => printFin({ title: 'TRIAL BALANCE', no: `${from} to ${to}`, meta: [['From', fmtDate(from)], ['To', fmtDate(to)], ['Total debit', rs(tb.debit)], ['Total credit', rs(tb.credit)]], columns: ['Code', 'Account', 'Type', 'Debit', 'Credit', 'Balance'], rows: tb.rows.map((r) => [r.code, r.name, r.type, rs(r.debit), rs(r.credit), rs(r.balance)]), totals: [['Debit', rs(tb.debit)], ['Credit', rs(tb.credit)]], signs: ['Prepared by', 'Accountant', 'Finance Controller'] })}><Printer size={13} /><span>Print</span></Btn></span></div>
        <Table testid="ac-tb-table" head={['Code', 'Account', 'Type', 'Debit', 'Credit', 'Balance']} empty={!tb.rows.length && 'No posting in this period.'}>
          {tb.rows.map((r) => <tr key={r.code}><td><b>{r.code}</b></td><td>{r.name}</td><td>{r.type}</td><td className="num">{rs(r.debit)}</td><td className="num">{rs(r.credit)}</td>
            <td className="num" style={{ fontWeight: 700, color: r.balance < 0 ? '#c62828' : undefined }}>{rs(Math.abs(r.balance))} {r.balance === 0 ? '' : r.balance > 0 ? 'Dr' : 'Cr'}</td></tr>)}
          {!!tb.rows.length && <tr style={{ background: '#f1f6fb', fontWeight: 700 }}><td colSpan={3}>Total</td><td className="num">{rs(tb.debit)}</td><td className="num">{rs(tb.credit)}</td>
            <td className="num">{Math.abs(tb.debit - tb.credit) < 0.01 ? 'Tallied' : rs(tb.debit - tb.credit)}</td></tr>}
        </Table>
      </>}
      {tab === 'coa' && <Table testid="ac-coa-table" head={['SN', 'Code', 'Account', 'Type', 'Postings', 'Debit', 'Credit', 'Closing Balance']}>
        {COA.map((a, i) => { const r = trialBalance(fin).rows.find((x) => x.code === a.code); return (
          <tr key={a.code}><td>{i + 1}</td><td><b>{a.code}</b></td><td>{a.name}</td><td>{a.type}</td>
            <td>{fin.journals.filter((j) => j.lines.some((l: FRec) => l.code === a.code)).length}</td>
            <td className="num">{rs(r?.debit || 0)}</td><td className="num">{rs(r?.credit || 0)}</td>
            <td className="num" style={{ fontWeight: 700 }}>{rs(Math.abs(num(r?.balance)))} {!r || r.balance === 0 ? '' : r.balance > 0 ? 'Dr' : 'Cr'}</td></tr>); })}
      </Table>}
      {tab === 'gst' && <>
        <div className="evs-bar"><span className="flex flex-wrap items-center gap-2"><DateRange from={from} to={to} setFrom={setFrom} setTo={setTo} testid="ac-gst" /></span>
          <span><Btn small onClick={() => printFin({ title: 'GST SUMMARY', no: `${from} to ${to}`, meta: [['From', fmtDate(from)], ['To', fmtDate(to)], ['Output GST', rs(gst.outTax)], ['Input GST', rs(gst.inTax)], ['Net payable', rs(gst.payable)], ['Exempt supplies', rs(gst.exempt)]], columns: ['Side', 'Rate %', 'Taxable Value', 'GST'], rows: [...Object.entries(gst.out).map(([k, v]) => ['Output (billed)', k, rs(v.taxable), rs(v.tax)]), ...Object.entries(gst.input).map(([k, v]) => ['Input (purchases)', k, rs(v.taxable), rs(v.tax)])], totals: [['Output GST', rs(gst.outTax)], ['Input credit', rs(gst.inTax)], ['Net GST payable', rs(gst.payable)]], notes: 'Healthcare services by a clinical establishment are exempt from GST and are shown separately.', signs: ['Prepared by', 'Accountant', 'Finance Controller'] })}><Printer size={13} /><span>Print</span></Btn></span></div>
        <Kpis>
          <Kpi label="Output GST (billed)" value={rs(gst.outTax)} color="#c62828" />
          <Kpi label="Input GST (purchases)" value={rs(gst.inTax)} color="#1d7a43" />
          <Kpi label="Net GST payable" value={rs(gst.payable)} color="#9a5a17" />
          <Kpi label="Exempt healthcare supplies" value={rs(gst.exempt)} color="#5b4fc7" />
        </Kpis>
        <Table testid="ac-gst-table" head={['Side', 'Rate %', 'Taxable Value', 'GST']} empty={!Object.keys(gst.out).length && !Object.keys(gst.input).length && 'No taxable supply in this period. Healthcare services are exempt.'}>
          {Object.entries(gst.out).map(([k, v]) => <tr key={`o${k}`}><td>Output · billed to patients</td><td>{k}%</td><td className="num">{rs(v.taxable)}</td><td className="num">{rs(v.tax)}</td></tr>)}
          {Object.entries(gst.input).map(([k, v]) => <tr key={`i${k}`}><td>Input · purchases and expenses</td><td>{k}%</td><td className="num">{rs(v.taxable)}</td><td className="num">{rs(v.tax)}</td></tr>)}
        </Table>
      </>}
      {view && <Dialog title={`Voucher · ${view.no}`} onClose={() => setView(null)} testid="ac-v" width={820}>
        <InfoBox><Cell k="Date" v={fmtDate(view.date)} /><Cell k="Source" v={view.source} /><Cell k="Reference" v={view.refNo} /><Cell k="Posted by" v={`${view.by} · ${dateTime(view.at)}`} /><Cell k="Narration" v={view.narration} /></InfoBox>
        <table className="evs-table"><thead><tr>{['Code', 'Account', 'Type', 'Debit', 'Credit', 'Note'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{view.lines.map((l: FRec, i: number) => <tr key={i}><td><b>{l.code}</b></td><td>{l.name}</td><td>{l.type}</td><td className="num">{l.debit ? rs(l.debit) : ''}</td><td className="num">{l.credit ? rs(l.credit) : ''}</td><td>{l.note || '-'}</td></tr>)}</tbody>
          <tfoot><tr><td colSpan={3}>Total</td><td className="num">{rs(view.debit)}</td><td className="num">{rs(view.credit)}</td><td></td></tr></tfoot></table>
        <Footer><Btn color="#6b7480" onClick={() => setView(null)}><span>Close</span></Btn><Btn color="#3d4a5c" onClick={() => printVoucher(view)}><Printer size={13} /><span>Print</span></Btn></Footer>
      </Dialog>}
      {newOn && <JournalDialog onClose={() => setNewOn(false)} onDone={(t) => { setNewOn(false); setTab('vouchers'); setMsg({ t }); }} />}
    </FinPage>
  );
}

const printVoucher = (j: FRec) => printFin({
  title: 'JOURNAL VOUCHER', no: j.no, status: j.source,
  meta: [['Date', fmtDate(j.date)], ['Source', j.source], ['Reference', j.refNo], ['Posted by', j.by], ['Posted at', dateTime(j.at)], ['Narration', j.narration]],
  columns: ['Code', 'Account', 'Debit', 'Credit'], rows: j.lines.map((l: FRec) => [l.code, l.name, l.debit ? rs(l.debit) : '', l.credit ? rs(l.credit) : '']),
  totals: [['Total debit', rs(j.debit)], ['Total credit', rs(j.credit)]], notes: j.narration, signs: ['Prepared by', 'Accountant', 'Finance Controller'],
});

function JournalDialog({ onClose, onDone }: { onClose: () => void; onDone: (t: string) => void }) {
  const user = useFinUser();
  const [f, setF] = useState({ date: today(), narration: '', refNo: '' });
  const [lines, setLines] = useState<(JournalLineIn & { key: string })[]>([{ key: 'a', code: '', debit: '', credit: '' }, { key: 'b', code: '', debit: '', credit: '' }]);
  const [err, setErr] = useState('');
  const dr = lines.reduce((a, l) => a + num(l.debit), 0); const cr = lines.reduce((a, l) => a + num(l.credit), 0);
  const set = (key: string, patch: Partial<JournalLineIn>) => setLines((l) => l.map((x) => (x.key === key ? { ...x, ...patch } : x)));
  const go = () => { setErr(''); try { const j = postJournal({ ...f, lines }, user); onDone(`Voucher ${j.no} posted for ${rs(j.debit)}.`); } catch (e) { setErr(errText(e)); } };
  return (
    <Dialog title="New Journal Voucher" onClose={onClose} testid="ac-jd" width={880}>
      {err && <p className="evs-note bad" role="alert" data-testid="ac-jd-error">{err}</p>}
      <div className="evs-grid3">
        <Fld label="Voucher Date" req><input type="date" max={today()} value={f.date} onChange={(e) => setF((x) => ({ ...x, date: e.target.value }))} data-testid="ac-jd-date" /></Fld>
        <Fld label="Reference"><input value={f.refNo} onChange={(e) => setF((x) => ({ ...x, refNo: e.target.value }))} /></Fld>
        <Fld label="Narration" req><input value={f.narration} onChange={(e) => setF((x) => ({ ...x, narration: e.target.value }))} data-testid="ac-jd-narr" /></Fld>
      </div>
      <table className="evs-table inv-grid"><thead><tr>{['#', 'Account', 'Debit', 'Credit', 'Note', ''].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{lines.map((l, i) => <tr key={l.key}><td>{i + 1}</td>
          <td style={{ minWidth: 220 }}><select value={l.code} onChange={(e) => set(l.key, { code: e.target.value })} data-testid={`ac-jd-acc-${i}`}><option value="">Select the account</option>{COA.map((a) => <option key={a.code} value={a.code}>{a.code} · {a.name} ({a.type})</option>)}</select></td>
          <td style={{ width: 120 }}><input type="number" min={0} value={String(l.debit)} onChange={(e) => set(l.key, { debit: e.target.value, credit: '' })} data-testid={`ac-jd-dr-${i}`} /></td>
          <td style={{ width: 120 }}><input type="number" min={0} value={String(l.credit)} onChange={(e) => set(l.key, { credit: e.target.value, debit: '' })} data-testid={`ac-jd-cr-${i}`} /></td>
          <td><input value={l.note || ''} onChange={(e) => set(l.key, { note: e.target.value })} /></td>
          <td><IconBtn title="Remove line" color="#c62828" disabled={lines.length <= 2} onClick={() => setLines((x) => x.filter((y) => y.key !== l.key))}><Trash2 size={14} /></IconBtn></td></tr>)}</tbody>
        <tfoot><tr><td colSpan={2}>Total</td><td className="num">{rs(dr)}</td><td className="num">{rs(cr)}</td>
          <td colSpan={2} style={{ color: Math.abs(dr - cr) < 0.01 && dr > 0 ? '#1d7a43' : '#c62828' }}>{dr === 0 && cr === 0 ? 'Enter the amounts' : Math.abs(dr - cr) < 0.01 ? 'Balanced' : `Difference ${rs(dr - cr)}`}</td></tr></tfoot></table>
      <div style={{ marginTop: 6 }}><Btn small onClick={() => setLines((l) => [...l, { key: `k${l.length}${Date.now().toString(36)}`, code: '', debit: '', credit: '' }])} testid="ac-jd-add"><Plus size={12} /><span>Add Line</span></Btn></div>
      <Footer left={<>Debit must equal credit. Every line is either a debit or a credit.</>}>
        <Btn color="#6b7480" onClick={onClose}><span>Cancel</span></Btn><FPBtn perm="journal.post" onClick={go} testid="ac-jd-save"><BookOpen size={13} /><span>Post Voucher</span></FPBtn>
      </Footer>
    </Dialog>
  );
}

// ================================================================ Expense Management
export function ExpenseManagementPage() {
  const db = useDb(); const fin = useFin(); const mounted = useMounted(); const user = useFinUser();
  const [tab, setTab] = useState('list'); const [q, setQ] = useState(''); const [st, setSt] = useState(''); const [head, setHead] = useState(''); const [from, setFrom] = useState(''); const [to, setTo] = useState('');
  const [msg, setMsg] = useState<Msg>(null); const [act, setAct] = useState<{ k: string; x: FRec } | null>(null); const [form, setForm] = useState<{ f: ExpenseForm; id?: string } | null>(null); const [log, setLog] = useState<FRec | null>(null);
  const list = useMemo(() => fin.expenses.slice().reverse().filter((x) => (!st || x.status === st) && (!head || x.head === head) && (!from || x.date >= from) && (!to || x.date <= to)
    && match(q, x.no, x.head, x.payee, x.narration, x.ref)), [fin.expenses, st, head, from, to, q]);
  const pg = usePager(list);
  if (!mounted) return <Loading />;
  const run = (fn: () => void, t: string) => { try { fn(); setAct(null); setMsg({ t }); } catch (e) { setMsg({ t: errText(e), bad: true }); } };
  const month = today().slice(0, 7);
  return (
    <FinPage title="Expense Management" section="Accounts & Compliance" testid="ex" tab={tab} onTab={setTab}
      tabs={[['list', `VOUCHERS (${fin.expenses.length})`], ['heads', 'HEAD-WISE SUMMARY']]}
      info={<><Stat label="This month" value={rs(fin.expenses.filter((x) => x.status === 'Paid' && String(x.date).slice(0, 7) === month).reduce((a, x) => a + num(x.amount), 0))} color="#c62828" />
        <Stat label="Waiting for approval" value={fin.expenses.filter((x) => x.status === 'Pending Approval').length} color="#d98a3a" />
        <Stat label="Approved, to pay" value={rs(fin.expenses.filter((x) => x.status === 'Approved').reduce((a, x) => a + num(x.amount), 0))} color="#5b4fc7" /></>}
      actions={<FPBtn perm="expense.create" onClick={() => setForm({ f: emptyExpense() })} testid="ex-new"><Plus size={14} /><span>New Expense Voucher</span></FPBtn>}>
      <Note msg={msg} testid="ex" />
      {tab === 'list' && <>
        <Bar q={q} setQ={setQ} placeholder="Voucher no., head, payee, narration" testid="ex"
          right={<Btn small onClick={() => downloadCsv('expenses', ['Voucher', 'Date', 'Head', 'Payee', 'Taxable', 'GST', 'Amount', 'Mode', 'Status', 'Raised by', 'Approved by'], list.map((x) => [x.no, x.date, x.head, x.payee, x.taxable, x.gst, x.amount, x.mode, x.status, x.createdBy, x.decidedBy || '']))}><Download size={13} /><span>CSV</span></Btn>}>
          <select value={st} onChange={(e) => setSt(e.target.value)} data-testid="ex-status"><option value="">All statuses</option>{['Pending Approval', 'Approved', 'Paid', 'Rejected'].map((x) => <option key={x}>{x}</option>)}</select>
          <select value={head} onChange={(e) => setHead(e.target.value)}><option value="">All heads</option>{EXPENSE_HEADS.map((h) => <option key={h}>{h}</option>)}</select>
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} title="From" /><input type="date" value={to} onChange={(e) => setTo(e.target.value)} title="To" />
        </Bar>
        <Table testid="ex-table" head={['SN', 'Voucher No.', 'Date', 'Head', 'Paid To', 'Taxable', 'GST', 'Amount', 'Mode', 'Status', 'Raised By', 'Action']}
          empty={!list.length && (fin.expenses.length ? 'No voucher matches.' : 'No expense voucher yet.')}>
          {pg.rows.map((x, i) => <tr key={x.id}><td>{pg.offset + i + 1}</td><td><b>{x.no}</b></td><td>{fmtDate(x.date)}</td><td>{x.head}<div className="evs-sub">{x.narration}</div></td>
            <td>{x.payee}</td><td className="num">{rs(x.taxable)}</td><td className="num">{rs(x.gst)}</td><td className="num"><b>{rs(x.amount)}</b></td><td>{x.mode}<div className="evs-sub">{x.accountName || ''}</div></td>
            <td><FinPill status={x.status} /></td><td>{x.createdBy}<div className="evs-sub">{x.decidedBy ? `decided by ${x.decidedBy}` : ''}</div></td>
            <td><span className="inline-flex gap-1.5">
              {x.status === 'Pending Approval' && <><FPBtn perm="expense.approve" small color="#1d7a43" onClick={() => setAct({ k: 'ok', x })} testid={`ex-ok-${i}`}><CheckCircle2 size={12} /><span>Approve</span></FPBtn>
                <FPBtn perm="expense.approve" small color="#c62828" onClick={() => setAct({ k: 'no', x })}><XCircle size={12} /><span>Reject</span></FPBtn>
                <FPBtn perm="expense.create" small color="#0d59a0" onClick={() => setForm({ f: expenseToForm(x), id: x.id })}><span>Edit</span></FPBtn></>}
              {x.status === 'Approved' && <FPBtn perm="expense.approve" small color="#1d7a43" onClick={() => setAct({ k: 'pay', x })} testid={`ex-pay-${i}`}><IndianRupee size={12} /><span>Pay</span></FPBtn>}
              <IconBtn title="History" color="#0d3b6e" onClick={() => setLog(x)}><Eye size={15} /></IconBtn>
              <IconBtn title="Print voucher" color="#3d4a5c" onClick={() => printFin({ title: 'EXPENSE VOUCHER', no: x.no, status: x.status, meta: [['Date', fmtDate(x.date)], ['Head', x.head], ['Paid to', x.payee], ['Mode', x.mode], ['Reference', x.ref], ['Raised by', x.createdBy], ['Approved by', x.decidedBy], ['Cost centre', costCentreName(db, x.costCentreId)]], columns: ['Particulars', 'Taxable', 'GST', 'Amount'], rows: [[x.narration, rs(x.taxable), rs(x.gst), rs(x.amount)]], totals: [['Voucher amount', rs(x.amount)]], notes: x.decisionRemarks || '', signs: ['Raised by', 'Approved by', 'Received by'] })}><Printer size={14} /></IconBtn></span></td></tr>)}
        </Table>
        {pg.pager}
      </>}
      {tab === 'heads' && <Table testid="ex-heads-table" head={['SN', 'Expense Head', 'Vouchers', 'Pending', 'Approved', 'Paid', 'Total Paid']}>
        {EXPENSE_HEADS.map((h, i) => { const rows = fin.expenses.filter((x) => x.head === h); return (
          <tr key={h}><td>{i + 1}</td><td><b>{h}</b></td><td>{rows.length}</td><td>{rows.filter((x) => x.status === 'Pending Approval').length}</td>
            <td>{rows.filter((x) => x.status === 'Approved').length}</td><td>{rows.filter((x) => x.status === 'Paid').length}</td>
            <td className="num">{rs(rows.filter((x) => x.status === 'Paid').reduce((a, x) => a + num(x.amount), 0))}</td></tr>); })}
      </Table>}
      {act?.k === 'ok' && <ActionDialog title={`Approve voucher ${act.x.no}`} confirm="Approve" color="#1d7a43" onClose={() => setAct(null)} testid="ex-okd"
        intro={<p>{act.x.head} · {act.x.payee} · {rs(act.x.amount)}</p>} fields={[{ key: 'r', label: 'Remarks' }]}
        onSubmit={(v) => run(() => decideExpense(act.x.id, true, user, v.r), `${act.x.no} approved. It can now be paid.`)} />}
      {act?.k === 'no' && <ActionDialog title={`Reject voucher ${act.x.no}`} confirm="Reject" color="#c62828" onClose={() => setAct(null)}
        fields={[{ key: 'r', label: 'Reason', req: true, type: 'textarea' }]} onSubmit={(v) => run(() => decideExpense(act.x.id, false, user, v.r), `${act.x.no} rejected.`)} />}
      {act?.k === 'pay' && <ActionDialog title={`Pay voucher ${act.x.no}`} confirm="Pay" color="#1d7a43" onClose={() => setAct(null)} testid="ex-payd"
        intro={<p>{rs(act.x.amount)} to {act.x.payee}.</p>}
        fields={[{ key: 'mode', label: 'Mode', req: true, type: 'select', options: ['Cash', 'NEFT / RTGS', 'Cheque', 'UPI', 'Net Banking'], initial: act.x.mode || 'Cash' }, { key: 'account', label: 'Paid from', type: 'select', options: accountOptions(fin) }, { key: 'ref', label: 'Reference' }]}
        onSubmit={(v) => run(() => payExpense(act.x.id, { mode: v.mode, ref: v.ref, accountId: accountIdOf(fin, v.account) }, user), `${rs(act.x.amount)} paid on ${act.x.no}.`)} />}
      {form && <ExpenseDialog init={form} onClose={() => setForm(null)} onDone={(t) => { setForm(null); setTab('list'); setMsg({ t }); }} />}
      {log && <LogDialog title={log.no} log={log.log || []} onClose={() => setLog(null)} />}
    </FinPage>
  );
}
const costCentreName = (db: ReturnType<typeof useDb>, id: string) => db.costCentres.find((c) => c.id === id)?.name || '';
const expenseToForm = (x: FRec): ExpenseForm => ({ date: x.date, head: x.head, payee: x.payee, amount: String(x.taxable), gstPct: String(x.gstPct), mode: x.mode, accountId: x.accountId || '', ref: x.ref, costCentreId: x.costCentreId || '', narration: x.narration });

function ExpenseDialog({ init, onClose, onDone }: { init: { f: ExpenseForm; id?: string }; onClose: () => void; onDone: (t: string) => void }) {
  const db = useDb(); const fin = useFin(); const user = useFinUser();
  const [f, setF] = useState<ExpenseForm>(init.f); const [err, setErr] = useState('');
  const set = (k: keyof ExpenseForm, v: string) => setF((x) => ({ ...x, [k]: v }));
  const gst = Math.round(num(f.amount) * num(f.gstPct)) / 100;
  const go = () => { setErr(''); try { const x = saveExpense(f, user, init.id); onDone(`Voucher ${x.no} ${init.id ? 'updated' : 'raised'} for ${rs(x.amount)}. It needs an approval before payment.`); } catch (e) { setErr(errText(e)); } };
  return (
    <Dialog title={init.id ? `Edit Voucher · ${init.f.head}` : 'New Expense Voucher'} onClose={onClose} testid="ex-fd" width={860}>
      {err && <p className="evs-note bad" role="alert" data-testid="ex-fd-error">{err}</p>}
      <div className="evs-grid2">
        <Fld label="Date" req><input type="date" max={today()} value={f.date} onChange={(e) => set('date', e.target.value)} data-testid="ex-fd-date" /></Fld>
        <Fld label="Expense Head" req><select value={f.head} onChange={(e) => set('head', e.target.value)} data-testid="ex-fd-head">{EXPENSE_HEADS.map((h) => <option key={h}>{h}</option>)}</select></Fld>
        <Fld label="Paid To" req><input value={f.payee} onChange={(e) => set('payee', e.target.value)} placeholder="Vendor, contractor or staff name" data-testid="ex-fd-payee" /></Fld>
        <Fld label="Cost Centre"><select value={f.costCentreId} onChange={(e) => set('costCentreId', e.target.value)}><option value="">Not allocated</option>{db.costCentres.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Fld>
        <Fld label="Taxable Amount (Rs.)" req><input type="number" min={1} value={f.amount} onChange={(e) => set('amount', e.target.value)} data-testid="ex-fd-amt" /></Fld>
        <Fld label="GST %"><select value={f.gstPct} onChange={(e) => set('gstPct', e.target.value)}>{[0, 5, 12, 18, 28].map((g) => <option key={g} value={g}>{g}</option>)}</select></Fld>
        <Fld label="Voucher Total"><input className="evs-ro" readOnly value={rs(num(f.amount) + gst)} style={{ fontWeight: 700 }} /></Fld>
        <Fld label="Mode" req><select value={f.mode} onChange={(e) => set('mode', e.target.value)}>{PAY_MODES.filter((m) => !['Insurance / TPA', 'Corporate Credit'].includes(m)).map((m) => <option key={m}>{m}</option>)}</select></Fld>
        <Fld label="Pay from"><select value={f.accountId} onChange={(e) => set('accountId', e.target.value)}><option value="">Default for this mode</option>{fin.accounts.filter((a) => a.status === 'Active').map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Fld>
        <Fld label="Reference"><input value={f.ref} onChange={(e) => set('ref', e.target.value)} placeholder="Bill / cheque / UTR number" /></Fld>
        <Fld label="What the expense was for" req wide><textarea rows={2} value={f.narration} onChange={(e) => set('narration', e.target.value)} data-testid="ex-fd-narr" /></Fld>
      </div>
      <Footer><Btn color="#6b7480" onClick={onClose}><span>Cancel</span></Btn><FPBtn perm="expense.create" onClick={go} testid="ex-fd-save"><Receipt size={13} /><span>{init.id ? 'Update Voucher' : 'Raise Voucher'}</span></FPBtn></Footer>
    </Dialog>
  );
}

// ================================================================ Cash & Bank Management
export function CashBankPage() {
  const fin = useFin(); const mounted = useMounted(); const user = useFinUser();
  const [tab, setTab] = useState('accounts'); const [q, setQ] = useState(''); const [accId, setAccId] = useState(''); const [kind, setKind] = useState(''); const [from, setFrom] = useState(''); const [to, setTo] = useState('');
  const [msg, setMsg] = useState<Msg>(null); const [form, setForm] = useState<{ f: AccountForm; id?: string } | null>(null); const [act, setAct] = useState(''); const [log, setLog] = useState<FRec | null>(null);
  const entries = useMemo(() => fin.bankTxns.slice().reverse().filter((t) => (!accId || t.accountId === accId) && (!kind || t.kind === kind) && (!from || t.date >= from) && (!to || t.date <= to)
    && match(q, t.no, t.narration, t.refNo, t.mode, t.refType)), [fin.bankTxns, accId, kind, from, to, q]);
  const pg = usePager(entries, 25);
  if (!mounted) return <Loading />;
  const run = (fn: () => void, t: string) => { try { fn(); setAct(''); setMsg({ t }); } catch (e) { setMsg({ t: errText(e), bad: true }); } };
  const cash = fin.accounts.filter((a) => a.kind === 'Cash').reduce((s, a) => s + accountBalance(fin, a.id), 0);
  const bank = fin.accounts.filter((a) => a.kind === 'Bank').reduce((s, a) => s + accountBalance(fin, a.id), 0);
  const unrec = fin.bankTxns.filter((t) => !t.reconciled && t.kind !== 'Shift Closing').length;
  const name = (id: string) => fin.accounts.find((a) => a.id === id)?.name || '-';
  return (
    <FinPage title="Cash & Bank Management" section="Accounts & Compliance" testid="cb" tab={tab} onTab={setTab}
      tabs={[['accounts', `ACCOUNTS (${fin.accounts.length})`], ['book', `CASH & BANK BOOK (${fin.bankTxns.length})`], ['shift', 'SHIFT CLOSING']]}
      info={<><Stat label="Cash in hand" value={rs(cash)} color="#1d7a43" /><Stat label="Bank balance" value={rs(bank)} color="#0d59a0" />
        <Stat label="Not reconciled" value={unrec} color={unrec ? '#d98a3a' : '#1d7a43'} /></>}
      actions={<><FPBtn perm="bank.manage" color="#0d59a0" onClick={() => setAct('move')} testid="cb-move"><Wallet size={14} /><span>Deposit / Withdraw / Transfer</span></FPBtn>
        <FPBtn perm="bank.manage" onClick={() => setForm({ f: emptyAccount() })} testid="cb-add"><Plus size={14} /><span>Add Account</span></FPBtn></>}>
      <Note msg={msg} testid="cb" />
      {tab === 'accounts' && <>
        <Kpis>{fin.accounts.map((a) => <Kpi key={a.id} label={`${a.code} · ${a.name}`} value={rs(accountBalance(fin, a.id))} color={a.kind === 'Cash' ? '#1d7a43' : '#0d59a0'} onClick={() => { setAccId(a.id); setTab('book'); }} />)}</Kpis>
        <Table testid="cb-table" head={['SN', 'Code', 'Account', 'Type', 'Bank', 'Account No.', 'IFSC', 'Opening', 'Movements', 'Balance', 'Status', 'Action']} empty={!fin.accounts.length && 'No account yet.'}>
          {fin.accounts.map((a, i) => <tr key={a.id}><td>{i + 1}</td><td><b>{a.code}</b></td><td>{a.name}</td><td>{a.kind === 'Cash' ? <FinPill status="General" /> : <FinPill status="Submitted" />} <span className="evs-sub">{a.kind}</span></td>
            <td>{a.bankName || '-'}<div className="evs-sub">{a.branch || ''}</div></td><td>{a.accountNo || '-'}</td><td>{a.ifsc || '-'}</td><td className="num">{rs(a.opening)}</td>
            <td>{fin.bankTxns.filter((t) => t.accountId === a.id).length}</td><td className="num" style={{ fontWeight: 700 }}>{rs(accountBalance(fin, a.id))}</td><td><FinPill status={a.status} /></td>
            <td><span className="inline-flex gap-1.5"><IconBtn title="Open the book" color="#1b7fc7" onClick={() => { setAccId(a.id); setTab('book'); }} testid={`cb-book-${i}`}><BookOpen size={15} /></IconBtn>
              <FPBtn perm="bank.manage" small color="#0d59a0" onClick={() => setForm({ f: accountToForm(a), id: a.id })} testid={`cb-edit-${i}`}><span>Edit</span></FPBtn>
              <IconBtn title="History" color="#0d3b6e" onClick={() => setLog(a)}><Eye size={15} /></IconBtn></span></td></tr>)}
        </Table>
      </>}
      {tab === 'book' && <>
        <Bar q={q} setQ={setQ} placeholder="Entry no., narration, reference" testid="cb-bk"
          right={<Btn small onClick={() => downloadCsv('cash-bank-book', ['Entry', 'Date', 'Account', 'Kind', 'Mode', 'Reference', 'Narration', 'In', 'Out', 'Reconciled'], entries.map((t) => [t.no, t.date, name(t.accountId), t.kind, t.mode, `${t.refType} ${t.refNo}`, t.narration, t.inAmt, t.outAmt, t.reconciled ? 'Yes' : 'No']))}><Download size={13} /><span>CSV</span></Btn>}>
          <select value={accId} onChange={(e) => setAccId(e.target.value)} data-testid="cb-acc"><option value="">All accounts</option>{fin.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
          <select value={kind} onChange={(e) => setKind(e.target.value)}><option value="">All kinds</option>{Array.from(new Set(fin.bankTxns.map((t) => String(t.kind)))).map((k) => <option key={k}>{k}</option>)}</select>
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} title="From" /><input type="date" value={to} onChange={(e) => setTo(e.target.value)} title="To" />
        </Bar>
        <Kpis>
          <Kpi label="Money in (filtered)" value={rs(entries.reduce((a, t) => a + num(t.inAmt), 0))} color="#1d7a43" />
          <Kpi label="Money out (filtered)" value={rs(entries.reduce((a, t) => a + num(t.outAmt), 0))} color="#c62828" />
          <Kpi label={accId ? `Balance · ${name(accId)}` : 'Balance · all accounts'} value={rs(accId ? accountBalance(fin, accId) : cash + bank)} color="#0d59a0" />
        </Kpis>
        <Table testid="cb-book-table" head={['SN', 'Entry No.', 'Date', 'Account', 'Kind', 'Mode', 'Reference', 'Narration', 'In', 'Out', 'Reconciled']}
          empty={!entries.length && (fin.bankTxns.length ? 'No entry matches.' : 'No cash or bank entry yet. Every receipt and payment writes one here.')}>
          {pg.rows.map((t, i) => <tr key={t.id}><td>{pg.offset + i + 1}</td><td><b>{t.no}</b></td><td>{fmtDate(t.date)}</td><td>{name(t.accountId)}</td><td>{t.kind}</td><td>{t.mode}</td>
            <td>{t.refType} {t.refNo}</td><td>{t.narration}</td><td className="num" style={{ color: '#1d7a43', fontWeight: 700 }}>{t.inAmt ? rs(t.inAmt) : ''}</td>
            <td className="num" style={{ color: '#c62828', fontWeight: 700 }}>{t.outAmt ? rs(t.outAmt) : ''}</td>
            <td>{t.kind === 'Shift Closing' ? <FinPill status={t.variance ? 'Difference' : 'Matched'} /> : <label className="inline-flex items-center gap-1"><input type="checkbox" checked={!!t.reconciled} onChange={(e) => run(() => reconcileTxn(t.id, e.target.checked, user), `${t.no} marked ${e.target.checked ? 'reconciled' : 'not reconciled'}.`)} data-testid={`cb-rec-${i}`} /> {t.reconciled ? 'Yes' : 'No'}</label>}</td></tr>)}
        </Table>
        {pg.pager}
      </>}
      {tab === 'shift' && <Pad>
        <Section title="Shift Closing">
          <p className="evs-sub">Count the cash in the drawer at the end of a shift. The system compares it with what was received and paid in cash on that date; a difference must be explained and is kept in the audit trail.</p>
          <ShiftForm onDone={(t) => { setMsg({ t }); setTab('book'); }} />
        </Section>
        <Section title="Earlier closings">
          <table className="evs-table"><thead><tr>{['Closing No.', 'Date', 'Account', 'Expected', 'Counted', 'Difference', 'Remarks', 'By'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>{fin.bankTxns.filter((t) => t.kind === 'Shift Closing').slice().reverse().map((t) => <tr key={t.id}><td><b>{t.no}</b></td><td>{fmtDate(t.date)}</td><td>{name(t.accountId)}</td>
              <td className="num">{rs(t.expected)}</td><td className="num">{rs(t.counted)}</td><td className="num" style={{ color: t.variance ? '#c62828' : '#1d7a43', fontWeight: 700 }}>{t.variance > 0 ? `+${rs(t.variance)}` : rs(t.variance)}</td>
              <td>{t.narration}</td><td>{t.by}</td></tr>)}
              {!fin.bankTxns.some((t) => t.kind === 'Shift Closing') && <tr><td colSpan={8} className="evs-none">No shift closed yet.</td></tr>}</tbody></table>
        </Section>
      </Pad>}
      {act === 'move' && <ActionDialog title="Cash & bank movement" confirm="Record Entry" color="#0d59a0" onClose={() => setAct('')} testid="cb-moved"
        intro={<p>A deposit brings money in, a withdrawal takes it out, and a transfer moves it between two accounts.</p>}
        fields={[{ key: 'kind', label: 'Entry', req: true, type: 'select', options: ['Deposit', 'Withdrawal', 'Transfer'], initial: 'Deposit' },
          { key: 'account', label: 'Account (from)', req: true, type: 'select', options: accountOptions(fin) },
          { key: 'toAccount', label: 'Account (to) · transfer only', type: 'select', options: accountOptions(fin) },
          { key: 'date', label: 'Date', req: true, type: 'date', initial: today() }, { key: 'amount', label: 'Amount (Rs.)', req: true, type: 'number' },
          { key: 'mode', label: 'Mode', req: true, type: 'select', options: ['Cash', 'Cheque', 'NEFT / RTGS', 'UPI', 'Net Banking'], initial: 'Cash' },
          { key: 'ref', label: 'Reference' }, { key: 'narration', label: 'Narration', req: true, type: 'textarea' }]}
        onSubmit={(v) => run(() => bankMovement({ kind: v.kind, accountId: accountIdOf(fin, v.account) || '', toAccountId: accountIdOf(fin, v.toAccount), date: v.date, amount: v.amount, mode: v.mode, ref: v.ref, narration: v.narration }, user), `${v.kind} of ${rs(v.amount)} recorded.`)} />}
      {form && <AccountDialog init={form} onClose={() => setForm(null)} onDone={(t) => { setForm(null); setMsg({ t }); }} />}
      {log && <LogDialog title={log.name} log={log.log || []} onClose={() => setLog(null)} />}
    </FinPage>
  );
}
function AccountDialog({ init, onClose, onDone }: { init: { f: AccountForm; id?: string }; onClose: () => void; onDone: (t: string) => void }) {
  const user = useFinUser();
  const [f, setF] = useState<AccountForm>(init.f); const [err, setErr] = useState('');
  const set = (k: keyof AccountForm, v: string) => setF((x) => ({ ...x, [k]: v }));
  const go = () => { setErr(''); try { const a = saveAccount(f, user, init.id); onDone(`Account ${a.code} ${init.id ? 'updated' : 'added'}.`); } catch (e) { setErr(errText(e)); } };
  return (
    <Dialog title={init.id ? `Edit Account · ${init.f.code}` : 'Add Cash / Bank Account'} onClose={onClose} testid="cb-fd" width={800}>
      {err && <p className="evs-note bad" role="alert" data-testid="cb-fd-error">{err}</p>}
      <div className="evs-grid2">
        <Fld label="Account Code" req><input value={f.code} onChange={(e) => set('code', e.target.value)} placeholder="BANK-02" data-testid="cb-fd-code" /></Fld>
        <Fld label="Account Name" req><input value={f.name} onChange={(e) => set('name', e.target.value)} data-testid="cb-fd-name" /></Fld>
        <Fld label="Type" req><select value={f.kind} onChange={(e) => set('kind', e.target.value)} data-testid="cb-fd-kind"><option>Bank</option><option>Cash</option></select></Fld>
        <Fld label="Opening Balance (Rs.)"><input type="number" value={f.opening} onChange={(e) => set('opening', e.target.value)} /></Fld>
        {f.kind === 'Bank' && <>
          <Fld label="Bank Name" req><input value={f.bankName} onChange={(e) => set('bankName', e.target.value)} data-testid="cb-fd-bank" /></Fld>
          <Fld label="Account No." req><input value={f.accountNo} onChange={(e) => set('accountNo', e.target.value)} data-testid="cb-fd-acno" /></Fld>
          <Fld label="IFSC"><input value={f.ifsc} onChange={(e) => set('ifsc', e.target.value)} /></Fld>
          <Fld label="Branch"><input value={f.branch} onChange={(e) => set('branch', e.target.value)} /></Fld>
        </>}
        <Fld label="Status"><select value={f.status} onChange={(e) => set('status', e.target.value)}><option>Active</option><option>Inactive</option></select></Fld>
      </div>
      <Footer><Btn color="#6b7480" onClick={onClose}><span>Cancel</span></Btn><FPBtn perm="bank.manage" onClick={go} testid="cb-fd-save"><Landmark size={13} /><span>{init.id ? 'Update Account' : 'Add Account'}</span></FPBtn></Footer>
    </Dialog>
  );
}

function ShiftForm({ onDone }: { onDone: (t: string) => void }) {
  const fin = useFin(); const user = useFinUser();
  const cashAccounts = fin.accounts.filter((a) => a.kind === 'Cash' && a.status === 'Active');
  const [f, setF] = useState({ accountId: cashAccounts[0]?.id || '', date: today(), counted: '', remarks: '' });
  const [err, setErr] = useState('');
  const expected = useMemo(() => fin.bankTxns.filter((t) => t.accountId === f.accountId && t.date === f.date && t.kind !== 'Shift Closing').reduce((s, t) => s + num(t.inAmt) - num(t.outAmt), 0), [fin.bankTxns, f.accountId, f.date]);
  const variance = f.counted === '' ? null : Math.round((num(f.counted) - expected) * 100) / 100;
  const go = () => { setErr(''); try { const r = closeShift(f, user); onDone(r.variance ? `Shift ${r.no} closed with a difference of ${rs(r.variance)}.` : `Shift ${r.no} closed. The cash counted matched ${rs(r.expected)}.`); } catch (e) { setErr(errText(e)); } };
  return (
    <>
      {err && <p className="evs-note bad" role="alert" data-testid="cb-sf-error">{err}</p>}
      <div className="evs-grid3">
        <Fld label="Cash Account" req><select value={f.accountId} onChange={(e) => setF((x) => ({ ...x, accountId: e.target.value }))} data-testid="cb-sf-acc">{cashAccounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Fld>
        <Fld label="Date" req><input type="date" max={today()} value={f.date} onChange={(e) => setF((x) => ({ ...x, date: e.target.value }))} /></Fld>
        <Fld label="System says (Rs.)"><input className="evs-ro" readOnly value={rs(expected)} /></Fld>
        <Fld label="Cash counted (Rs.)" req><input type="number" min={0} value={f.counted} onChange={(e) => setF((x) => ({ ...x, counted: e.target.value }))} data-testid="cb-sf-counted" /></Fld>
        <Fld label="Difference"><input className="evs-ro" readOnly value={variance === null ? '' : rs(variance)} style={{ color: variance ? '#c62828' : '#1d7a43', fontWeight: 700 }} /></Fld>
        <Fld label="Remarks" req={!!variance}><input value={f.remarks} onChange={(e) => setF((x) => ({ ...x, remarks: e.target.value }))} data-testid="cb-sf-remarks" /></Fld>
      </div>
      <Footer><FPBtn perm="bank.manage" onClick={go} disabled={!cashAccounts.length} testid="cb-sf-save"><Building2 size={13} /><span>Close Shift</span></FPBtn></Footer>
    </>
  );
}
