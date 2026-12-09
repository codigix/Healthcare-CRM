"use client";

/**
 * Financial Reports: every figure is built from the records this module already holds (bills, receipts, refunds,
 * claims, payables, expenses and the cash & bank book), for the period chosen at the top. Each report can be
 * downloaded as CSV or printed on A4.
 */
import React, { useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { useMounted } from '@/features/admin/ui';
import { useDb } from '@/data/db';
import { useFin, type FRec } from '@/data/finance/store';
import { BUCKETS, cashFlow, collectionSummary, gstSummary, num, patientName, payables, plSummary, receivables, revenueBreakup, trialBalance } from '@/data/finance/engine';
import { Bar, Btn, DateRange, Kpi, Kpis, Loading, FinPage, FinPill, Table, downloadCsv, fmtDate, match, rs, usePager } from './ui';
import { printFin } from './print';

const today = () => new Date().toISOString().slice(0, 10);
const monthStart = () => `${today().slice(0, 7)}-01`;

const REPORTS: [string, string][] = [
  ['collection', 'DAILY COLLECTION'], ['revenue', 'REVENUE'], ['outstanding', 'OUTSTANDING'], ['pl', 'INCOME & EXPENSE'], ['cash', 'CASH FLOW'], ['gst', 'GST'], ['insurance', 'INSURANCE'], ['refunds', 'REFUNDS'],
];

export function FinancialReportsPage() {
  const db = useDb(); const fin = useFin(); const mounted = useMounted();
  const [tab, setTab] = useState('collection'); const [from, setFrom] = useState(monthStart()); const [to, setTo] = useState(today()); const [q, setQ] = useState('');
  const col = useMemo(() => collectionSummary(fin, from, to), [fin, from, to]);
  const rev = useMemo(() => revenueBreakup(db, fin, from, to), [db, fin, from, to]);
  const ar = useMemo(() => receivables(db, fin), [db, fin]);
  const ap = useMemo(() => payables(fin), [fin]);
  const pl = useMemo(() => plSummary(db, fin, from, to), [db, fin, from, to]);
  const cf = useMemo(() => cashFlow(fin, from, to), [fin, from, to]);
  const gst = useMemo(() => gstSummary(fin, from, to), [fin, from, to]);
  const tb = useMemo(() => trialBalance(fin, from, to), [fin, from, to]);
  const inRange = (d: string) => (!from || d >= from) && (!to || d <= to);
  const claims = fin.claims.filter((c) => inRange(c.date));
  const refunds = fin.refunds.filter((r) => inRange(r.date));
  const receipts = col.rows.filter((p) => match(q, p.no, p.billNo, p.advanceNo, p.party, p.patientId ? patientName(db, p.patientId) : '', p.mode));
  const pg = usePager(receipts, 25);
  if (!mounted) return <Loading />;
  const period = `${fmtDate(from)} to ${fmtDate(to)}`;
  const meta: [string, any][] = [['From', fmtDate(from)], ['To', fmtDate(to)], ['Printed by', 'Billing & Accounts']];

  return (
    <FinPage title="Financial Reports" section="Reports" testid="fr" tab={tab} onTab={setTab} tabs={REPORTS}
      info={<><DateRange from={from} to={to} setFrom={setFrom} setTo={setTo} testid="fr" /></>}>

      {tab === 'collection' && <>
        <Kpis>
          <Kpi label="Received in the period" value={rs(col.received)} color="#1d7a43" />
          <Kpi label="Paid out (refunds, vendors, expenses)" value={rs(col.paidOut)} color="#c62828" />
          <Kpi label="Net collection" value={rs(col.net)} color="#0d59a0" />
          <Kpi label="Receipts" value={col.rows.filter((p) => p.amount > 0).length} color="#5b4fc7" />
        </Kpis>
        <Table testid="fr-mode-table" head={['Mode', 'Receipts', 'Amount', 'Share']} empty={!col.byMode.length && 'No money was received in this period.'}>
          {col.byMode.map((m) => <tr key={m.m}><td><b>{m.m}</b></td><td>{m.count}</td><td className="num">{rs(m.amount)}</td><td>{col.received ? `${Math.round(m.amount / col.received * 100)}%` : '-'}</td></tr>)}
        </Table>
        <Bar q={q} setQ={setQ} placeholder="Receipt no., bill, patient, party, mode" testid="fr-col"
          right={<span className="flex gap-2">
            <Btn small onClick={() => downloadCsv(`collection-${from}-${to}`, ['Receipt', 'Date', 'Kind', 'Against', 'Patient / Party', 'Mode', 'Amount', 'Account', 'By'], receipts.map((p) => [p.no, p.date, p.kind, p.billNo || p.advanceNo || p.vendorBillNo || p.expenseNo || '', p.patientId ? patientName(db, p.patientId) : p.party || '', p.mode, p.amount, p.accountName, p.by]))}><Download size={13} /><span>CSV</span></Btn>
            <Btn small color="#3d4a5c" onClick={() => printFin({ title: 'DAILY COLLECTION REPORT', no: period, meta: [...meta, ['Received', rs(col.received)], ['Paid out', rs(col.paidOut)], ['Net', rs(col.net)]], columns: ['Receipt', 'Date', 'Kind', 'Patient / Party', 'Mode', 'Amount'], rows: receipts.map((p) => [p.no, fmtDate(p.date), p.kind, p.patientId ? patientName(db, p.patientId) : p.party || '-', p.mode, rs(p.amount)]), totals: [['Received', rs(col.received)], ['Paid out', rs(col.paidOut)], ['Net collection', rs(col.net)]], signs: ['Cashier', 'Accountant', 'Finance Manager'] })}><Printer size={13} /><span>Print</span></Btn>
          </span>} />
        <Table testid="fr-col-table" head={['SN', 'Receipt No.', 'Date', 'Kind', 'Against', 'Patient / Party', 'Mode', 'Amount', 'Account', 'By']} empty={!receipts.length && 'No receipt in this period.'}>
          {pg.rows.map((p, i) => <tr key={p.id}><td>{pg.offset + i + 1}</td><td><b>{p.no}</b></td><td>{fmtDate(p.date)}</td><td>{p.kind}</td>
            <td>{p.billNo || p.advanceNo || p.vendorBillNo || p.expenseNo || p.refundNo || '-'}</td><td>{p.patientId ? patientName(db, p.patientId) : p.party || '-'}</td>
            <td>{p.mode}</td><td className="num" style={{ color: p.amount < 0 ? '#c62828' : '#1d7a43', fontWeight: 700 }}>{rs(p.amount)}</td><td>{p.accountName || '-'}</td><td>{p.by}</td></tr>)}
        </Table>
        {pg.pager}
      </>}

      {tab === 'revenue' && <>
        <Kpis>
          <Kpi label="Gross billed" value={rs(rev.gross)} color="#1e9bea" />
          <Kpi label="Discount given" value={rs(rev.discount)} color="#d98a3a" />
          <Kpi label="Net revenue (taxable value)" value={rs(rev.revenue)} color="#1d7a43" />
          <Kpi label="GST charged" value={rs(rev.tax)} color="#5b4fc7" />
          <Kpi label="Bills" value={rev.bills.length} color="#0d59a0" />
        </Kpis>
        <div style={{ padding: '0 10px' }}><Btn small color="#3d4a5c" onClick={() => printFin({ title: 'REVENUE REPORT', no: period, meta: [...meta, ['Gross', rs(rev.gross)], ['Discount', rs(rev.discount)], ['Revenue', rs(rev.revenue)]], columns: ['Breakup', 'Head', 'Amount'], rows: [...rev.byType.map((r) => ['By bill type', r.k, rs(r.amount)]), ...rev.byCategory.map((r) => ['By service', r.k, rs(r.amount)]), ...rev.byDept.map((r) => ['By department', r.k, rs(r.amount)]), ...rev.byPayer.map((r) => ['By payer', r.k, rs(r.amount)])], totals: [['Net revenue', rs(rev.revenue)], ['GST', rs(rev.tax)], ['Net billed', rs(rev.net)]], signs: ['Prepared by', 'Accountant', 'Finance Manager'] })}><Printer size={13} /><span>Print</span></Btn></div>
        <Table testid="fr-rev-table" head={['Breakup', 'Head', 'Amount', 'Share']} empty={!rev.bills.length && 'No bill in this period.'}>
          {rev.byType.map((r) => <tr key={`t${r.k}`}><td>By bill type</td><td><b>{r.k}</b> <span className="evs-sub">({r.count} bill(s))</span></td><td className="num">{rs(r.amount)}</td><td>{rev.revenue ? `${Math.round(r.amount / rev.revenue * 100)}%` : '-'}</td></tr>)}
          {rev.byCategory.map((r) => <tr key={`c${r.k}`}><td>By service</td><td><FinPill status={r.k} /></td><td className="num">{rs(r.amount)}</td><td>{rev.revenue ? `${Math.round(r.amount / rev.revenue * 100)}%` : '-'}</td></tr>)}
          {rev.byDept.map((r) => <tr key={`d${r.k}`}><td>By department</td><td>{r.k}</td><td className="num">{rs(r.amount)}</td><td>{rev.revenue ? `${Math.round(r.amount / rev.revenue * 100)}%` : '-'}</td></tr>)}
          {rev.byPayer.map((r) => <tr key={`p${r.k}`}><td>By payer</td><td><FinPill status={r.k} /></td><td className="num">{rs(r.amount)}</td><td>{rev.revenue ? `${Math.round(r.amount / rev.revenue * 100)}%` : '-'}</td></tr>)}
        </Table>
      </>}

      {tab === 'outstanding' && <>
        <Kpis>
          <Kpi label="Receivable from patients & payers" value={rs(ar.total)} color="#c62828" />
          <Kpi label="Payable to vendors" value={rs(ap.total)} color="#9a5a17" />
          <Kpi label="Net position" value={rs(ar.total - ap.total)} color="#1d7a43" />
          {ar.byBucket.map((b) => <Kpi key={b.k} label={`AR ${b.k}`} value={rs(b.amount)} color={b.k === BUCKETS[3] ? '#c62828' : '#1e9bea'} />)}
        </Kpis>
        <div style={{ padding: '0 10px' }} className="flex gap-2">
          <Btn small onClick={() => downloadCsv('outstanding', ['Side', 'Document', 'Date', 'Party', 'Amount', 'Outstanding', 'Age (days)', 'Bucket'], [...ar.rows.map((r) => ['Receivable', r.b.no, r.b.date, r.party, r.b.net, r.balance, r.days, r.bucket]), ...ap.rows.map((r) => ['Payable', r.v.no, r.v.invoiceDate, r.v.vendor, r.v.amount, r.balance, r.days, r.bucket])])}><Download size={13} /><span>CSV</span></Btn>
          <Btn small color="#3d4a5c" onClick={() => printFin({ title: 'OUTSTANDING REPORT', no: period, meta: [...meta, ['Receivable', rs(ar.total)], ['Payable', rs(ap.total)], ['Net', rs(ar.total - ap.total)]], columns: ['Side', 'Document', 'Party', 'Outstanding', 'Age', 'Bucket'], rows: [...ar.rows.map((r) => ['Receivable', r.b.no, r.party, rs(r.balance), `${r.days} d`, r.bucket]), ...ap.rows.map((r) => ['Payable', r.v.no, r.v.vendor, rs(r.balance), `${r.days} d`, r.bucket])], totals: [['Total receivable', rs(ar.total)], ['Total payable', rs(ap.total)]], signs: ['Prepared by', 'Accounts Manager', 'Finance Controller'] })}><Printer size={13} /><span>Print</span></Btn>
        </div>
        <Table testid="fr-out-table" head={['Side', 'Document', 'Date', 'Party', 'Amount', 'Outstanding', 'Age', 'Bucket']} empty={!ar.rows.length && !ap.rows.length && 'Nothing is outstanding.'}>
          {ar.rows.map((r) => <tr key={`ar${r.b.id}`}><td>Receivable</td><td><b>{r.b.no}</b></td><td>{fmtDate(r.b.date)}</td><td>{r.party}<div className="evs-sub">{r.patient}</div></td>
            <td className="num">{rs(r.b.net)}</td><td className="num" style={{ color: '#c62828', fontWeight: 700 }}>{rs(r.balance)}</td><td>{r.days} d</td><td>{r.bucket}</td></tr>)}
          {ap.rows.map((r) => <tr key={`ap${r.v.id}`}><td>Payable</td><td><b>{r.v.no}</b></td><td>{fmtDate(r.v.invoiceDate)}</td><td>{r.v.vendor}<div className="evs-sub">{r.v.invoiceNo}</div></td>
            <td className="num">{rs(r.v.amount)}</td><td className="num" style={{ color: '#9a5a17', fontWeight: 700 }}>{rs(r.balance)}</td><td>{r.days} d</td><td>{r.bucket}</td></tr>)}
        </Table>
      </>}

      {tab === 'pl' && <>
        <Kpis>
          <Kpi label="Income (net of discount)" value={rs(pl.income)} color="#1d7a43" />
          <Kpi label="Expenses" value={rs(pl.expense)} color="#c62828" />
          <Kpi label={pl.profit >= 0 ? 'Surplus' : 'Deficit'} value={rs(Math.abs(pl.profit))} color={pl.profit >= 0 ? '#1d7a43' : '#c62828'} />
          <Kpi label="Discount given" value={rs(pl.discount)} color="#d98a3a" />
          <Kpi label="Trial balance" value={Math.abs(tb.debit - tb.credit) < 0.01 ? 'Tallied' : rs(tb.debit - tb.credit)} color="#0d59a0" />
        </Kpis>
        <div style={{ padding: '0 10px' }} className="flex gap-2">
          <Btn small onClick={() => downloadCsv('income-expense', ['Side', 'Head', 'Amount'], [['Income', 'Hospital revenue', pl.income], ...pl.expenseRows.map((r) => ['Expense', r.k, r.amount] as (string | number)[]), ['Expense', 'Refunds approved', pl.refunds], ['Expense', 'Claim shortfall written off', pl.writeOff]])}><Download size={13} /><span>CSV</span></Btn>
          <Btn small color="#3d4a5c" onClick={() => printFin({ title: 'INCOME & EXPENSE STATEMENT', no: period, meta: [...meta, ['Income', rs(pl.income)], ['Expenses', rs(pl.expense)], [pl.profit >= 0 ? 'Surplus' : 'Deficit', rs(Math.abs(pl.profit))]], columns: ['Side', 'Head', 'Amount'], rows: [['Income', 'Hospital revenue (net of discount)', rs(pl.income)], ...pl.expenseRows.map((r) => ['Expense', r.k, rs(r.amount)]), ['Expense', 'Refunds approved', rs(pl.refunds)], ['Expense', 'Claim shortfall written off', rs(pl.writeOff)]], totals: [['Total income', rs(pl.income)], ['Total expenses', rs(pl.expense)], [pl.profit >= 0 ? 'Surplus' : 'Deficit', rs(Math.abs(pl.profit))]], signs: ['Prepared by', 'Accounts Manager', 'Finance Controller'] })}><Printer size={13} /><span>Print</span></Btn>
        </div>
        <Table testid="fr-pl-table" head={['Side', 'Head', 'Amount']}>
          <tr><td>Income</td><td><b>Hospital revenue (net of discount)</b></td><td className="num" style={{ color: '#1d7a43', fontWeight: 700 }}>{rs(pl.income)}</td></tr>
          {pl.expenseRows.map((r) => <tr key={r.k}><td>Expense</td><td>{r.k}</td><td className="num">{rs(r.amount)}</td></tr>)}
          {pl.refunds > 0 && <tr><td>Expense</td><td>Refunds approved</td><td className="num">{rs(pl.refunds)}</td></tr>}
          {pl.writeOff > 0 && <tr><td>Expense</td><td>Claim shortfall written off</td><td className="num">{rs(pl.writeOff)}</td></tr>}
          <tr style={{ background: '#f1f6fb', fontWeight: 700 }}><td colSpan={2}>{pl.profit >= 0 ? 'Surplus for the period' : 'Deficit for the period'}</td><td className="num" style={{ color: pl.profit >= 0 ? '#1d7a43' : '#c62828' }}>{rs(Math.abs(pl.profit))}</td></tr>
        </Table>
      </>}

      {tab === 'cash' && <>
        <Kpis>
          <Kpi label="Opening balance" value={rs(cf.opening)} color="#0d59a0" />
          <Kpi label="Money in" value={rs(cf.inflow)} color="#1d7a43" />
          <Kpi label="Money out" value={rs(cf.outflow)} color="#c62828" />
          <Kpi label="Closing balance" value={rs(cf.closing)} color="#5b4fc7" />
        </Kpis>
        <div style={{ padding: '0 10px' }} className="flex gap-2">
          <Btn small onClick={() => downloadCsv('cash-flow', ['Entry', 'Date', 'Kind', 'Reference', 'Narration', 'In', 'Out'], cf.rows.map((t) => [t.no, t.date, t.kind, `${t.refType} ${t.refNo}`, t.narration, t.inAmt, t.outAmt]))}><Download size={13} /><span>CSV</span></Btn>
          <Btn small color="#3d4a5c" onClick={() => printFin({ title: 'CASH FLOW STATEMENT', no: period, meta: [...meta, ['Opening', rs(cf.opening)], ['In', rs(cf.inflow)], ['Out', rs(cf.outflow)], ['Closing', rs(cf.closing)]], columns: ['Entry', 'Date', 'Kind', 'Narration', 'In', 'Out'], rows: cf.rows.map((t) => [t.no, fmtDate(t.date), t.kind, t.narration, t.inAmt ? rs(t.inAmt) : '', t.outAmt ? rs(t.outAmt) : '']), totals: [['Opening balance', rs(cf.opening)], ['Money in', rs(cf.inflow)], ['Money out', rs(cf.outflow)], ['Closing balance', rs(cf.closing)]], signs: ['Prepared by', 'Accountant', 'Finance Controller'] })}><Printer size={13} /><span>Print</span></Btn>
        </div>
        <Table testid="fr-cash-table" head={['SN', 'Entry No.', 'Date', 'Kind', 'Reference', 'Narration', 'In', 'Out']} empty={!cf.rows.length && 'No cash or bank movement in this period.'}>
          {cf.rows.slice().reverse().map((t, i) => <tr key={t.id}><td>{i + 1}</td><td><b>{t.no}</b></td><td>{fmtDate(t.date)}</td><td>{t.kind}</td><td>{t.refType} {t.refNo}</td><td>{t.narration}</td>
            <td className="num" style={{ color: '#1d7a43' }}>{t.inAmt ? rs(t.inAmt) : ''}</td><td className="num" style={{ color: '#c62828' }}>{t.outAmt ? rs(t.outAmt) : ''}</td></tr>)}
        </Table>
      </>}

      {tab === 'gst' && <>
        <Kpis>
          <Kpi label="Output GST (billed)" value={rs(gst.outTax)} color="#c62828" />
          <Kpi label="Input GST (purchases)" value={rs(gst.inTax)} color="#1d7a43" />
          <Kpi label="Net GST payable" value={rs(gst.payable)} color="#9a5a17" />
          <Kpi label="Exempt healthcare supplies" value={rs(gst.exempt)} color="#5b4fc7" />
        </Kpis>
        <div style={{ padding: '0 10px' }}><Btn small onClick={() => downloadCsv('gst-report', ['Side', 'Rate %', 'Taxable', 'GST'], [...Object.entries(gst.out).map(([k, v]) => ['Output', k, v.taxable, v.tax] as (string | number)[]), ...Object.entries(gst.input).map(([k, v]) => ['Input', k, v.taxable, v.tax] as (string | number)[])])}><Download size={13} /><span>CSV</span></Btn></div>
        <Table testid="fr-gst-table" head={['Side', 'Rate %', 'Taxable Value', 'GST']} empty={!Object.keys(gst.out).length && !Object.keys(gst.input).length && 'No taxable supply in this period: healthcare services are exempt from GST.'}>
          {Object.entries(gst.out).map(([k, v]) => <tr key={`o${k}`}><td>Output · billed</td><td>{k}%</td><td className="num">{rs(v.taxable)}</td><td className="num">{rs(v.tax)}</td></tr>)}
          {Object.entries(gst.input).map(([k, v]) => <tr key={`i${k}`}><td>Input · purchases</td><td>{k}%</td><td className="num">{rs(v.taxable)}</td><td className="num">{rs(v.tax)}</td></tr>)}
          <tr style={{ background: '#f1f6fb', fontWeight: 700 }}><td colSpan={3}>Net GST payable</td><td className="num">{rs(gst.payable)}</td></tr>
        </Table>
      </>}

      {tab === 'insurance' && <>
        <Kpis>
          <Kpi label="Claims raised" value={claims.length} color="#0d59a0" />
          <Kpi label="Claimed" value={rs(claims.reduce((a, c) => a + num(c.claimed), 0))} color="#5b4fc7" />
          <Kpi label="Settled" value={rs(claims.reduce((a, c) => a + num(c.settled), 0))} color="#1d7a43" />
          <Kpi label="Disallowed / shortfall" value={rs(claims.filter((c) => c.status === 'Settled').reduce((a, c) => a + num(c.shortfall), 0))} color="#c62828" />
          <Kpi label="Rejected" value={claims.filter((c) => c.status === 'Rejected').length} color="#c62828" />
        </Kpis>
        <div style={{ padding: '0 10px' }} className="flex gap-2">
          <Btn small onClick={() => downloadCsv('insurance-report', ['Claim', 'Date', 'Bill', 'Patient', 'Insurer', 'TPA', 'Claimed', 'Approved', 'Settled', 'Shortfall', 'Stage'], claims.map((c) => [c.no, c.date, c.billNo, patientName(db, c.patientId), c.insurer, c.tpa, c.claimed, c.approved, c.settled, c.shortfall || 0, c.status]))}><Download size={13} /><span>CSV</span></Btn>
          <Btn small color="#3d4a5c" onClick={() => printFin({ title: 'INSURANCE & TPA REPORT', no: period, meta: [...meta, ['Claims', claims.length], ['Claimed', rs(claims.reduce((a, c) => a + num(c.claimed), 0))], ['Settled', rs(claims.reduce((a, c) => a + num(c.settled), 0))]], columns: ['Claim', 'Bill', 'Patient', 'Insurer', 'Claimed', 'Settled', 'Stage'], rows: claims.map((c) => [c.no, c.billNo, patientName(db, c.patientId), c.insurer, rs(c.claimed), rs(c.settled), c.status]), totals: [['Claimed', rs(claims.reduce((a, c) => a + num(c.claimed), 0))], ['Settled', rs(claims.reduce((a, c) => a + num(c.settled), 0))]], signs: ['Insurance Desk', 'Accounts Manager', 'Finance Controller'] })}><Printer size={13} /><span>Print</span></Btn>
        </div>
        <Table testid="fr-ins-table" head={['SN', 'Claim No.', 'Date', 'Bill', 'Patient', 'Insurer / TPA', 'Claimed', 'Approved', 'Settled', 'Shortfall', 'Stage']} empty={!claims.length && 'No claim in this period.'}>
          {claims.slice().reverse().map((c, i) => <tr key={c.id}><td>{i + 1}</td><td><b>{c.no}</b></td><td>{fmtDate(c.date)}</td><td>{c.billNo}</td><td>{patientName(db, c.patientId)}</td>
            <td>{c.insurer}<div className="evs-sub">{c.tpa}</div></td><td className="num">{rs(c.claimed)}</td><td className="num">{rs(c.approved)}</td><td className="num">{rs(c.settled)}</td>
            <td className="num" style={{ color: num(c.shortfall) > 0 ? '#c62828' : undefined }}>{rs(c.shortfall || 0)}</td><td><FinPill status={c.status} /></td></tr>)}
        </Table>
      </>}

      {tab === 'refunds' && <>
        <Kpis>
          <Kpi label="Requests" value={refunds.length} color="#0d59a0" />
          <Kpi label="Waiting for approval" value={refunds.filter((r) => r.status === 'Pending Approval').length} color="#d98a3a" />
          <Kpi label="Approved" value={rs(refunds.filter((r) => ['Approved', 'Paid'].includes(String(r.status))).reduce((a, r) => a + num(r.amount), 0))} color="#5b4fc7" />
          <Kpi label="Paid out" value={rs(refunds.filter((r) => r.status === 'Paid').reduce((a, r) => a + num(r.amount), 0))} color="#c62828" />
          <Kpi label="Rejected" value={refunds.filter((r) => r.status === 'Rejected').length} color="#5d6673" />
        </Kpis>
        <div style={{ padding: '0 10px' }} className="flex gap-2">
          <Btn small onClick={() => downloadCsv('refund-report', ['Refund', 'Date', 'Against', 'Reference', 'Patient', 'Amount', 'Reason', 'Status', 'Requested by', 'Decided by'], refunds.map((r) => [r.no, r.date, r.against, r.refNo, patientName(db, r.patientId), r.amount, r.reason, r.status, r.requestedBy, r.decidedBy || '']))}><Download size={13} /><span>CSV</span></Btn>
          <Btn small color="#3d4a5c" onClick={() => printFin({ title: 'REFUND REPORT', no: period, meta: [...meta, ['Requests', refunds.length], ['Paid out', rs(refunds.filter((r) => r.status === 'Paid').reduce((a, r) => a + num(r.amount), 0))]], columns: ['Refund', 'Date', 'Against', 'Patient', 'Amount', 'Reason', 'Status'], rows: refunds.map((r) => [r.no, fmtDate(r.date), `${r.against} ${r.refNo}`, patientName(db, r.patientId), rs(r.amount), r.reason, r.status]), totals: [['Paid out', rs(refunds.filter((r) => r.status === 'Paid').reduce((a, r) => a + num(r.amount), 0))]], signs: ['Prepared by', 'Finance Manager', 'Finance Controller'] })}><Printer size={13} /><span>Print</span></Btn>
        </div>
        <Table testid="fr-ref-table" head={['SN', 'Refund No.', 'Date', 'Against', 'Patient', 'Amount', 'Reason', 'Requested By', 'Decided By', 'Status']} empty={!refunds.length && 'No refund in this period.'}>
          {refunds.slice().reverse().map((r: FRec, i: number) => <tr key={r.id}><td>{i + 1}</td><td><b>{r.no}</b></td><td>{fmtDate(r.date)}</td><td>{r.against} {r.refNo}</td>
            <td>{patientName(db, r.patientId)}</td><td className="num">{rs(r.amount)}</td><td>{r.reason}</td><td>{r.requestedBy}</td><td>{r.decidedBy || '-'}</td><td><FinPill status={r.status} /></td></tr>)}
        </Table>
      </>}
    </FinPage>
  );
}
