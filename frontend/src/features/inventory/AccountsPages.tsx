"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, Download, Eye, Send, Wallet, XCircle } from 'lucide-react';
import { useMounted } from '@/features/admin/ui';
import { type Rec, byId, daysBetween, peekNo, today, useInv } from '@/data/inventory/store';
import { grnValue } from '@/data/inventory/receiving';
import {
  PAY_MODES, type InvoiceForm, approveInvoice, balanceOf, cancelInvoice, invoiceDefaults, invoiceableGRNs, isOverdue, recordPayment, saveInvoice, sendToAccounts, threeWay, validateInvoice, verifyInvoice,
} from '@/data/inventory/accounts';
import {
  ActionDialog, Bar, Btn, Cell, Dialog, Fld, Footer, IconBtn, InfoBox, InvPage, LogBtn, LogDialog, Note, PBtn, Pad, PrintBtn, Section, Stat, StatusPill, Table,
  downloadCsv, errText, fmtDate, itemName, match, printDoc, rs, useInvUser, venName, type Msg,
} from './ui';

const Loading = () => <div className="evs"><p className="evs-hint">Loading...</p></div>;
const empty = (): InvoiceForm => ({ vendorId: '', poId: '', grnIds: [], vendorInvoiceNo: '', invoiceDate: today(), taxableAmount: '', gstAmount: '', totalAmount: '', remarks: '', attachmentName: '' });

export function printInvoice(d: ReturnType<typeof useInv>, inv: Rec) {
  printDoc({ title: 'PURCHASE INVOICE (BOOKED)', no: inv.no, status: inv.status, meta: [['Vendor', venName(d, inv.vendorId)], ['Vendor Invoice', inv.vendorInvoiceNo], ['Invoice Date', fmtDate(inv.invoiceDate)], ['PO', byId(d.pos, inv.poId)?.no], ['GRN(s)', inv.grnIds.map((g: string) => byId(d.grns, g)?.grnNo).join(', ')], ['Due Date', fmtDate(inv.dueDate)], ['Payment Terms', inv.paymentTerms], ['Approved By', inv.approvedBy]],
    columns: ['#', 'Payment', 'Date', 'Mode', 'Reference', 'Paid', 'TDS'], rows: (inv.payments || []).map((p: Rec, i: number) => [i + 1, p.no, fmtDate(p.date), p.mode, p.reference, rs(p.paid), rs(p.tds)]),
    totals: [['Taxable', rs(inv.taxableAmount)], ['GST', rs(inv.gstAmount)], ['Invoice total', rs(inv.totalAmount)], ['Credit note adjusted', rs(inv.creditApplied)], ['Balance', rs(balanceOf(inv))]], signs: ['Prepared by', 'Verified by', 'Approved by'] });
}

export function InvoiceView({ inv: i0, onClose }: { inv: Rec; onClose: () => void }) {
  const d = useInv(); const inv = byId(d.invoices, i0.id) || i0; const m = threeWay(d, inv);
  return (
    <Dialog title={`Invoice ${inv.no}`} onClose={onClose} testid="inv-view" width={1040}>
      <InfoBox><Cell k="Status" v={<StatusPill status={isOverdue(inv) ? 'Overdue' : inv.status} />} /><Cell k="Vendor" v={venName(d, inv.vendorId)} /><Cell k="Vendor Invoice" v={`${inv.vendorInvoiceNo} · ${fmtDate(inv.invoiceDate)}`} />
        <Cell k="PO" v={byId(d.pos, inv.poId)?.no} /><Cell k="GRN(s)" v={inv.grnIds.map((g: string) => byId(d.grns, g)?.grnNo).join(', ')} /><Cell k="Due" v={`${fmtDate(inv.dueDate)} (${inv.paymentTerms || '-'})`} />
        <Cell k="Taxable / GST" v={`${rs(inv.taxableAmount)} / ${rs(inv.gstAmount)}`} /><Cell k="Total" v={rs(inv.totalAmount)} /><Cell k="Balance" v={rs(balanceOf(inv))} />{inv.attachmentName && <Cell k="Attachment" v={inv.attachmentName} />}</InfoBox>
      <Section title="Three-way match (PO · GRN · Invoice)">
        <table className="evs-table"><thead><tr>{['GRN', 'Item', 'Ordered', 'Accepted', 'PO Rate', 'GRN Rate', 'GST %', 'Value', 'GST', 'Check'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{m.rows.map((r, i) => <tr key={i}><td>{r.grnNo}</td><td>{itemName(d, r.itemId)}</td><td>{r.orderedQty}</td><td>{r.acceptedQty}</td><td>{rs(r.poRate)}</td><td style={{ color: r.rateOk ? undefined : '#c62828', fontWeight: r.rateOk ? undefined : 700 }}>{rs(r.grnRate)}</td><td>{r.gstPct}</td><td className="num">{rs(r.value)}</td><td className="num">{rs(r.tax)}</td><td>{r.qtyOk && r.rateOk ? <span style={{ color: '#1d7a43' }}>OK</span> : <span style={{ color: '#c62828' }}>Check</span>}</td></tr>)}</tbody>
          <tfoot><tr><td colSpan={7}>Expected (from GRN) · Invoice</td><td className="num">{rs(m.expTaxable)} · {rs(inv.taxableAmount)}</td><td className="num">{rs(m.expGst)} · {rs(inv.gstAmount)}</td><td /></tr></tfoot></table>
        <ul style={{ margin: '8px 0 0', paddingLeft: 0, listStyle: 'none' }}>{m.checks.map((c) => <li key={c.label} style={{ color: c.ok ? '#1d7a43' : '#c62828', fontSize: 12.5 }}>{c.ok ? '✔' : '✖'} {c.label}</li>)}</ul>
      </Section>
      {(inv.payments || []).length > 0 && <Section title="Payments">
        <table className="evs-table"><thead><tr>{['Payment No.', 'Date', 'Mode', 'Reference', 'Paid', 'TDS', 'By'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{inv.payments.map((p: Rec) => <tr key={p.id}><td>{p.no}</td><td>{fmtDate(p.date)}</td><td>{p.mode}</td><td>{p.reference || '-'}</td><td>{rs(p.paid)}</td><td>{rs(p.tds)}</td><td>{p.by}</td></tr>)}</tbody></table>
      </Section>}
    </Dialog>
  );
}

// ================================================================ Purchase Invoice
export function InvoicePage() {
  const d = useInv(); const mounted = useMounted(); const user = useInvUser(); const sp = useSearchParams();
  const [tab, setTab] = useState('form'); const [f, setF] = useState<InvoiceForm>(empty); const [editId, setEditId] = useState(''); const [errors, setErrors] = useState<Record<string, string>>({}); const [msg, setMsg] = useState<Msg>(null);
  const [q, setQ] = useState(''); const [view, setView] = useState<Rec | null>(null); const [hist, setHist] = useState<Rec | null>(null); const [cancel, setCancel] = useState<Rec | null>(null);
  const fill = (p: InvoiceForm, ids: string[]) => { const x = invoiceDefaults(d, p.poId, ids); setF({ ...p, grnIds: ids, taxableAmount: String(x.taxable), gstAmount: String(x.gst), totalAmount: String(Math.round((x.taxable + x.gst) * 100) / 100), vendorInvoiceNo: p.vendorInvoiceNo || x.invNo, invoiceDate: ids.length ? x.invDate : p.invoiceDate }); };
  useEffect(() => { const gid = sp.get('grn'); const g = mounted && gid ? byId(d.grns, gid) : null; if (g) fill({ ...empty(), vendorId: g.vendorId, poId: g.poId }, [g.id]); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [mounted]);
  if (!mounted) return <Loading />;
  const vendors = Array.from(new Set(d.grns.filter((g) => g.status === 'GRN Generated').map((g) => g.vendorId)));
  const pos = d.pos.filter((p) => p.vendorId === f.vendorId && (invoiceableGRNs(d, p.id, editId).length || p.id === f.poId));
  const grns = f.poId ? invoiceableGRNs(d, f.poId, editId) : [];
  const set = (k: keyof InvoiceForm) => (e: React.ChangeEvent<HTMLInputElement>) => { const v = e.target.value; const n = { ...f, [k]: v }; if (k === 'taxableAmount' || k === 'gstAmount') n.totalAmount = String(Math.round((Number(n.taxableAmount || 0) + Number(n.gstAmount || 0)) * 100) / 100); setF(n); setErrors((x) => { const c = { ...x }; delete c[k]; return c; }); };
  const save = () => {
    const e = validateInvoice(d, f, editId || undefined); setErrors(e);
    if (Object.keys(e).length) { setMsg({ t: Object.keys(e).length === 1 ? Object.values(e)[0] : `Please correct the ${Object.keys(e).length} fields marked in red.`, bad: true }); return; }
    try { const inv = saveInvoice(f, user, editId || undefined); setMsg({ t: `Invoice ${inv.no} ${editId ? 'updated' : 'booked'}. Next: Invoice Verification (three-way match).` }); setF(empty()); setEditId(''); setTab('list'); } catch (x) { setMsg({ t: errText(x), bad: true }); }
  };
  const rows = d.invoices.filter((i) => match(q, i.no, i.vendorInvoiceNo, venName(d, i.vendorId), byId(d.pos, i.poId)?.no)).sort((a, b) => String(b.no).localeCompare(String(a.no)));
  return (
    <InvPage title="Purchase Invoice" section="Accounts Integration" testid="pi" tabs={[['form', editId ? 'EDIT INVOICE' : 'BOOK INVOICE'], ['list', `INVOICES (${d.invoices.length})`]]} tab={tab} onTab={setTab}
      info={<><Stat label="GRNs not invoiced" value={d.grns.filter((g) => g.status === 'GRN Generated' && !d.invoices.some((i) => i.status !== 'Cancelled' && i.grnIds.includes(g.id))).length} color="#d98a3a" /><Stat label="Pending verification" value={d.invoices.filter((i) => i.status === 'Pending Verification').length} color="#1e9bea" /></>}>
      <Note msg={msg} testid="pi" />
      {tab === 'form' && <Pad>
        {errors.form && <p className="evs-note bad">{errors.form}</p>}
        <Section title="Invoice Details">
          <div className="evs-grid3">
            <Fld label="Booking Number"><input className="evs-ro" readOnly value={editId ? byId(d.invoices, editId)?.no : peekNo(d, 'PI', f.invoiceDate)} /></Fld>
            <Fld label="Vendor" req error={errors.vendorId}><select value={f.vendorId} disabled={!!editId} onChange={(e) => { setF({ ...empty(), vendorId: e.target.value }); setErrors({}); }} data-testid="pi-vendor"><option value="">{vendors.length ? 'Select vendor' : 'No GRN waiting for an invoice'}</option>{vendors.map((v) => <option key={v} value={v}>{venName(d, v)}</option>)}</select></Fld>
            <Fld label="PO Reference" req error={errors.poId}><select value={f.poId} disabled={!!editId} onChange={(e) => fill({ ...f, poId: e.target.value, vendorInvoiceNo: '' }, [])} data-testid="pi-po"><option value="">Select PO</option>{pos.map((p) => <option key={p.id} value={p.id}>{p.no} · {rs(p.total)}</option>)}</select></Fld>
          </div>
          {f.poId && <Fld label="GRN Reference" req error={errors.grnIds} wide>
            <div className="flex flex-wrap gap-3" data-testid="pi-grns">{grns.map((g) => <label key={g.id} className="inline-flex items-center gap-1.5"><input type="checkbox" checked={f.grnIds.includes(g.id)} onChange={(e) => { fill(f, e.target.checked ? [...f.grnIds, g.id] : f.grnIds.filter((x) => x !== g.id)); setErrors((x) => { const c = { ...x }; delete c.grnIds; return c; }); }} /><span><b>{g.grnNo}</b> · {fmtDate(g.grnAt)} · {rs(grnValue(g))}{g.invoiceNo ? ` · inv ${g.invoiceNo}` : ''}</span></label>)}
              {!grns.length && <span className="evs-sub">No generated GRN without an invoice on this PO.</span>}</div>
          </Fld>}
          <div className="evs-grid3">
            <Fld label="Vendor Invoice Number" req error={errors.vendorInvoiceNo}><input value={f.vendorInvoiceNo} onChange={set('vendorInvoiceNo')} data-testid="pi-no" /></Fld>
            <Fld label="Invoice Date" req error={errors.invoiceDate}><input type="date" value={f.invoiceDate} max={today()} onChange={set('invoiceDate')} /></Fld>
            <Fld label="Attachment" hint="Scanned invoice (file name is kept)"><input type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => setF({ ...f, attachmentName: e.target.files?.[0]?.name || '' })} />{f.attachmentName && <div className="evs-sub">{f.attachmentName}</div>}</Fld>
            <Fld label="Taxable Amount" req error={errors.taxableAmount}><input type="number" min={0} step="0.01" value={f.taxableAmount} onChange={set('taxableAmount')} data-testid="pi-taxable" /></Fld>
            <Fld label="GST Amount" req error={errors.gstAmount}><input type="number" min={0} step="0.01" value={f.gstAmount} onChange={set('gstAmount')} data-testid="pi-gst" /></Fld>
            <Fld label="Total Invoice Amount" req error={errors.totalAmount}><input type="number" min={0} step="0.01" value={f.totalAmount} onChange={set('totalAmount')} data-testid="pi-total" /></Fld>
            <Fld label="Remarks" wide><input value={f.remarks} onChange={set('remarks')} /></Fld>
          </div>
          <p className="evs-sub">Amounts are filled from the accepted GRN value; change them to what the vendor actually billed. Differences are caught at verification.</p>
        </Section>
        <Footer><Btn color="#6b7480" onClick={() => { setF(empty()); setEditId(''); setErrors({}); }}><span>Clear</span></Btn><PBtn perm="invoice.enter" onClick={save} testid="pi-save"><span>{editId ? 'Update Invoice' : 'Save Invoice'}</span></PBtn></Footer>
      </Pad>}
      {tab === 'list' && <>
        <Bar q={q} setQ={setQ} placeholder="Booking no., vendor invoice, vendor, PO" testid="pi" />
        <Table testid="pi-table" head={['SN', 'Booking No.', 'Vendor', 'Vendor Invoice', 'PO / GRN', 'Total', 'Due', 'Balance', 'Status', 'Action']} empty={!rows.length && 'No invoice booked yet.'}>
          {rows.map((i, n) => <tr key={i.id}><td>{n + 1}</td><td><b>{i.no}</b></td><td>{venName(d, i.vendorId)}</td><td>{i.vendorInvoiceNo}<div className="evs-sub">{fmtDate(i.invoiceDate)}</div></td><td>{byId(d.pos, i.poId)?.no}<div className="evs-sub">{i.grnIds.map((g: string) => byId(d.grns, g)?.grnNo).join(', ')}</div></td>
            <td className="num">{rs(i.totalAmount)}</td><td>{fmtDate(i.dueDate)}</td><td className="num">{rs(balanceOf(i))}</td><td><StatusPill status={isOverdue(i) && i.status !== 'Cancelled' ? 'Overdue' : i.status} /></td>
            <td><span className="inline-flex gap-1.5"><IconBtn title="View" color="#1b7fc7" onClick={() => setView(i)}><Eye size={15} /></IconBtn>
              {['Pending Verification', 'Mismatch'].includes(i.status) && <PBtn perm="invoice.enter" small color="#6b7480" onClick={() => { setEditId(i.id); setF({ vendorId: i.vendorId, poId: i.poId, grnIds: [...i.grnIds], vendorInvoiceNo: i.vendorInvoiceNo, invoiceDate: i.invoiceDate, taxableAmount: String(i.taxableAmount), gstAmount: String(i.gstAmount), totalAmount: String(i.totalAmount), remarks: i.remarks, attachmentName: i.attachmentName }); setTab('form'); }}><span>Edit</span></PBtn>}
              {['Pending Verification', 'Mismatch', 'Verified'].includes(i.status) && <IconBtn title="Cancel" color="#c62828" onClick={() => setCancel(i)}><XCircle size={14} /></IconBtn>}
              <PrintBtn onClick={() => printInvoice(d, i)} /><LogBtn onClick={() => setHist(i)} /></span></td></tr>)}
        </Table>
      </>}
      {view && <InvoiceView inv={view} onClose={() => setView(null)} />}
      {hist && <LogDialog title={hist.no} log={byId(d.invoices, hist.id)?.log || []} onClose={() => setHist(null)} />}
      {cancel && <ActionDialog title={`Cancel ${cancel.no}`} perm="invoice.enter" confirm="Cancel Invoice" color="#c62828" onClose={() => setCancel(null)} fields={[{ key: 'r', label: 'Reason', req: true, type: 'textarea' }]} onSubmit={(v) => { cancelInvoice(cancel.id, user, v.r); setCancel(null); setMsg({ t: `${cancel.no} cancelled; its GRNs can be invoiced again.` }); }} />}
    </InvPage>
  );
}

// ================================================================ Invoice Verification
export function InvoiceVerificationPage() {
  const d = useInv(); const mounted = useMounted(); const user = useInvUser();
  const [tab, setTab] = useState('verify'); const [msg, setMsg] = useState<Msg>(null); const [view, setView] = useState<Rec | null>(null); const [appr, setAppr] = useState<Rec | null>(null);
  if (!mounted) return <Loading />;
  const run = (fn: () => void, t: string) => { try { fn(); setMsg({ t }); } catch (x) { setMsg({ t: errText(x), bad: true }); } };
  const lists: Record<string, Rec[]> = { verify: d.invoices.filter((i) => ['Pending Verification', 'Mismatch'].includes(i.status)), approve: d.invoices.filter((i) => i.status === 'Verified' || i.status === 'Mismatch'), send: d.invoices.filter((i) => i.status === 'Approved') };
  const list = lists[tab];
  return (
    <InvPage title="Invoice Verification" section="Accounts Integration" testid="iv" tabs={[['verify', `VERIFY (${lists.verify.length})`], ['approve', `APPROVE (${lists.approve.length})`], ['send', `SEND TO ACCOUNTS (${lists.send.length})`]]} tab={tab} onTab={setTab}
      info={<Stat label="Mismatch" value={d.invoices.filter((i) => i.status === 'Mismatch').length} color="#c62828" />}>
      <Note msg={msg} testid="iv" />
      <Table testid="iv-table" head={['SN', 'Booking No.', 'Vendor', 'Vendor Invoice', 'PO', 'Invoice Total', 'Expected (GRN)', 'Difference', 'Status', 'Action']} empty={!list.length && 'Nothing in this list.'}>
        {list.map((i, n) => { const m = threeWay(d, i); return <tr key={i.id}><td>{n + 1}</td><td><b>{i.no}</b></td><td>{venName(d, i.vendorId)}</td><td>{i.vendorInvoiceNo}<div className="evs-sub">{fmtDate(i.invoiceDate)}</div></td><td>{byId(d.pos, i.poId)?.no}</td>
          <td className="num">{rs(i.totalAmount)}</td><td className="num">{rs(m.expTotal)}</td><td className="num" style={{ color: Math.abs(m.diff) > m.tol ? '#c62828' : '#1d7a43', fontWeight: 700 }}>{rs(m.diff)}</td><td><StatusPill status={i.status} />{i.match?.failed?.length > 0 && <div className="evs-sub" style={{ color: '#c62828', maxWidth: 220 }}>{i.match.failed.join('; ')}</div>}</td>
          <td><span className="inline-flex gap-1.5"><IconBtn title="View match" color="#1b7fc7" onClick={() => setView(i)}><Eye size={15} /></IconBtn>
            {tab === 'verify' && <PBtn perm="invoice.verify" small onClick={() => run(() => verifyInvoice(i.id, user), m.matched ? `${i.no} verified: PO, GRN and invoice match.` : `${i.no} does not match. See the failed checks.`)} testid={`iv-verify-${n}`}><CheckCircle2 size={12} /><span>Verify Invoice</span></PBtn>}
            {tab === 'approve' && <PBtn perm="invoice.approve" small color="#1d7a43" onClick={() => setAppr(i)} testid={`iv-approve-${n}`}><span>Approve</span></PBtn>}
            {tab === 'send' && <PBtn perm="invoice.approve" small onClick={() => run(() => sendToAccounts(i.id, user), `${i.no} sent to Accounts for payment.`)} testid={`iv-send-${n}`}><Send size={12} /><span>Send to Accounts</span></PBtn>}
          </span></td></tr>; })}
      </Table>
      {view && <InvoiceView inv={view} onClose={() => setView(null)} />}
      {appr && <ActionDialog title={`Approve ${appr.no} for payment`} perm="invoice.approve" confirm="Approve" color="#1d7a43" onClose={() => setAppr(null)} testid="iv-dlg"
        intro={appr.status === 'Mismatch' ? <p className="evs-note bad" style={{ margin: 0 }}>This invoice did not match ({appr.match?.failed?.join('; ')}). Approve only with a recorded reason, e.g. a debit note agreed with the vendor.</p> : <p>Three-way match passed.</p>}
        fields={[{ key: 'r', label: 'Approval Remarks', req: appr.status === 'Mismatch', type: 'textarea' }]} onSubmit={(v) => { approveInvoice(appr.id, user, v.r); setAppr(null); setMsg({ t: `${appr.no} approved. Send it to Accounts next.` }); }} />}
    </InvPage>
  );
}

// ================================================================ Payment Tracking
export function PaymentsPage() {
  const d = useInv(); const mounted = useMounted(); const user = useInvUser();
  const [tab, setTab] = useState('due'); const [msg, setMsg] = useState<Msg>(null); const [pay, setPay] = useState<Rec | null>(null); const [view, setView] = useState<Rec | null>(null); const [q, setQ] = useState('');
  if (!mounted) return <Loading />;
  const open = d.invoices.filter((i) => ['Sent to Accounts', 'Partially Paid'].includes(i.status));
  const age = (i: Rec) => daysBetween(i.dueDate, today());
  const bucket = (i: Rec) => { const a = age(i); return a <= 0 ? 'Not due' : a <= 30 ? '1-30' : a <= 60 ? '31-60' : a <= 90 ? '61-90' : '90+'; };
  const buckets = ['Not due', '1-30', '31-60', '61-90', '90+'].map((b) => [b, open.filter((i) => bucket(i) === b).reduce((a, i) => a + balanceOf(i), 0)] as [string, number]);
  const payments = d.invoices.flatMap((i) => (i.payments || []).map((p: Rec) => ({ ...p, inv: i }))).filter((p) => match(q, p.no, p.reference, p.inv.no, venName(d, p.inv.vendorId))).sort((a, b) => String(b.no).localeCompare(String(a.no)));
  const list = open.filter((i) => match(q, i.no, i.vendorInvoiceNo, venName(d, i.vendorId))).sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)));
  return (
    <InvPage title="Payment Tracking" section="Accounts Integration" testid="pay" tabs={[['due', `OUTSTANDING (${open.length})`], ['paid', `PAYMENTS (${payments.length})`]]} tab={tab} onTab={setTab}
      info={<><Stat label="Outstanding" value={rs(open.reduce((a, i) => a + balanceOf(i), 0))} color="#d98a3a" /><Stat label="Overdue" value={rs(open.filter(isOverdue).reduce((a, i) => a + balanceOf(i), 0))} color="#c62828" /></>}>
      <Note msg={msg} testid="pay" />
      {tab === 'due' && <div className="flex flex-wrap gap-2" style={{ padding: '10px 10px 0' }}>{buckets.map(([b, v]) => <div key={b} className="inv-kpi" style={{ borderLeft: `4px solid ${b === 'Not due' ? '#1d7a43' : b === '1-30' ? '#d98a3a' : '#c62828'}` }}><b>{rs(v)}</b><span>{b === 'Not due' ? 'Not yet due' : `${b} days overdue`}</span></div>)}</div>}
      <Bar q={q} setQ={setQ} placeholder="Invoice, vendor, payment reference" testid="pay"
        right={tab === 'paid' && <Btn small onClick={() => downloadCsv('vendor-payments', ['Payment No.', 'Date', 'Invoice', 'Vendor', 'Mode', 'Reference', 'Paid', 'TDS', 'By'], payments.map((p) => [p.no, p.date, p.inv.no, venName(d, p.inv.vendorId), p.mode, p.reference, p.paid, p.tds, p.by]))}><Download size={13} /><span>CSV</span></Btn>} />
      {tab === 'due' && <Table testid="pay-table" head={['SN', 'Invoice', 'Vendor', 'Invoice Date', 'Due Date', 'Ageing', 'Total', 'Credit Adj.', 'Paid', 'Balance', 'Status', 'Action']} empty={!list.length && <>Nothing to pay. Invoices reach here after <Link href="/inventory/accounts/verification" className="evs-link">verification and approval</Link>.</> as any}>
        {list.map((i, n) => { const paid = (i.payments || []).reduce((a: number, p: Rec) => a + p.amount, 0); const a = age(i); return <tr key={i.id}><td>{n + 1}</td><td><b>{i.no}</b><div className="evs-sub">{i.vendorInvoiceNo}</div></td><td>{venName(d, i.vendorId)}</td><td>{fmtDate(i.invoiceDate)}</td><td>{fmtDate(i.dueDate)}</td>
          <td style={{ color: a > 0 ? '#c62828' : '#1d7a43', fontWeight: 700 }}>{a > 0 ? `${a} days overdue` : `due in ${-a} days`}</td><td className="num">{rs(i.totalAmount)}</td><td className="num">{rs(i.creditApplied)}</td><td className="num">{rs(paid)}</td><td className="num"><b>{rs(balanceOf(i))}</b></td><td><StatusPill status={isOverdue(i) ? 'Overdue' : i.status} /></td>
          <td><span className="inline-flex gap-1.5"><IconBtn title="View" color="#1b7fc7" onClick={() => setView(i)}><Eye size={15} /></IconBtn><PBtn perm="payment.record" small color="#1d7a43" onClick={() => setPay(i)} testid={`pay-rec-${n}`}><Wallet size={12} /><span>Record Payment</span></PBtn></span></td></tr>; })}
      </Table>}
      {tab === 'paid' && <Table testid="pay-hist" head={['SN', 'Payment No.', 'Date', 'Invoice', 'Vendor', 'Mode', 'Reference', 'Paid', 'TDS', 'By', '']} empty={!payments.length && 'No payment recorded yet.'}>
        {payments.map((p, n) => <tr key={p.id}><td>{n + 1}</td><td><b>{p.no}</b></td><td>{fmtDate(p.date)}</td><td>{p.inv.no}</td><td>{venName(d, p.inv.vendorId)}</td><td>{p.mode}</td><td>{p.reference || '-'}</td><td className="num">{rs(p.paid)}</td><td className="num">{rs(p.tds)}</td><td>{p.by}</td>
          <td><PrintBtn onClick={() => printDoc({ title: 'PAYMENT VOUCHER', no: p.no, meta: [['Date', fmtDate(p.date)], ['Vendor', venName(d, p.inv.vendorId)], ['Invoice', `${p.inv.no} / ${p.inv.vendorInvoiceNo}`], ['Mode', p.mode], ['Reference', p.reference], ['Remarks', p.remarks]], columns: ['Description', 'Amount'], rows: [['Paid to vendor', rs(p.paid)], ['TDS deducted', rs(p.tds)]], totals: [['Total settled', rs(p.amount)]], signs: ['Prepared by', 'Checked by', 'Authorised by'] })} /></td></tr>)}
      </Table>}
      {view && <InvoiceView inv={view} onClose={() => setView(null)} />}
      {pay && <ActionDialog title={`Record payment · ${pay.no}`} perm="payment.record" confirm="Record Payment" color="#1d7a43" onClose={() => setPay(null)} testid="pay-dlg"
        intro={<p>{venName(d, pay.vendorId)} · balance <b>{rs(balanceOf(pay))}</b> · due {fmtDate(pay.dueDate)}</p>}
        fields={[{ key: 'date', label: 'Payment Date', req: true, type: 'date', initial: today() }, { key: 'mode', label: 'Payment Mode', req: true, type: 'select', options: PAY_MODES, initial: 'NEFT' }, { key: 'reference', label: 'UTR / Cheque / Txn Ref.' }, { key: 'amount', label: 'Amount Paid', req: true, type: 'number', initial: String(balanceOf(pay)) }, { key: 'tds', label: 'TDS Deducted', type: 'number', initial: '0' }, { key: 'remarks', label: 'Remarks' }]}
        onSubmit={(v) => { const p = recordPayment(pay.id, v as any, user); setPay(null); setMsg({ t: `Payment ${p.no} recorded for ${pay.no}.` }); }} />}
    </InvPage>
  );
}
