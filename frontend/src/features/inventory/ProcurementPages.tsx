"use client";

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Award, CheckCircle2, Eye, FileEdit, Pencil, Plus, RotateCcw, Scale, Send, Trash2, Truck, XCircle } from 'lucide-react';
import { useMounted } from '@/features/admin/ui';
import { type InvDb, type Rec, addDays, byId, peekNo, today, useInv } from '@/data/inventory/store';
import { DEPARTMENTS, PAYMENT_TERMS, activeWarehouses, mainWarehouse, usableVendors } from '@/data/inventory/masters';
import { avgRate, itemOf, lastRate, onHand, unitOf } from '@/data/inventory/stock';
import { PRIORITIES } from '@/data/inventory/requests';
import { GST_RATES } from '@/data/inventory/items';
import {
  type PoForm, type PrForm, type QuoteForm, type RfqForm, PO_RECEIVABLE, approvePO, budgetOf, cancelPO, cancelPR, cancelRFQ, compareRfq, decidePR, docTotals, freePRs, lineCalc, poPending, prFromRequest,
  prTotal, quoteFromRfq, receivedFor, rfqLinesFromPRs, savePO, savePR, saveQuote, saveRFQ, selectVendor, sendPO, sendRFQ, shortClosePO, validatePO, validatePR, validateQuote, validateRFQ,
} from '@/data/inventory/procurement';
import {
  ActionDialog, Bar, Btn, Cell, Dialog, Fld, Footer, IconBtn, InfoBox, InvPage, ItemPicker, LogBtn, LogDialog, Note, PBtn, Pad, PrintBtn, Section, Stat, StatusPill, Table,
  errText, fmtDate, itemName, match, printDoc, rs, useCan, useInvUser, venName, whName, type Msg,
} from './ui';

const err1 = (e: Record<string, string>) => { const n = Object.keys(e).length; return n === 1 ? Object.values(e)[0] : `Please correct the ${n} fields marked in red.`; };
const Loading = () => <div className="evs"><p className="evs-hint">Loading...</p></div>;
const LineErr = ({ e }: { e?: string }) => (e ? <div style={{ color: '#c62828', fontSize: 11 }}>{e}</div> : null);

// ================================================================ printing
export function printPR(d: InvDb, p: Rec) {
  printDoc({ title: 'PURCHASE REQUISITION', no: p.no, status: p.status, meta: [['Date', fmtDate(p.date)], ['Department', p.department], ['Reference Request', byId(d.requests, p.requestId)?.no], ['Required Date', fmtDate(p.requiredDate)], ['Priority', p.priority], ['Raised By', p.createdBy], ['Justification', p.justification], ['Decision', p.decidedBy ? `${p.status} by ${p.decidedBy}` : ''], ['Remarks', p.decisionRemarks]],
    columns: ['#', 'Item', 'Unit', 'Quantity', 'Est. Rate', 'Amount'], rows: p.lines.map((l: Rec, i: number) => [i + 1, itemName(d, l.itemId), unitOf(d, l.itemId), l.qty, rs(l.estRate), rs(l.amount)]), totals: [['Estimated amount', rs(p.estimate)]], signs: ['Requested by', 'Head of department', 'Approved by'] });
}
export function printRFQ(d: InvDb, r: Rec) {
  printDoc({ title: 'REQUEST FOR QUOTATION', no: r.no, status: r.status, meta: [['RFQ Date', fmtDate(r.date)], ['PR Reference', r.prIds.map((x: string) => byId(d.prs, x)?.no).join(', ')], ['Quotation Deadline', fmtDate(r.deadline)], ['Delivery Date', fmtDate(r.deliveryDate)], ['Vendors', r.vendorIds.map((v: string) => venName(d, v)).join(', ')], ['Terms', r.terms]],
    columns: ['#', 'Item', 'Unit', 'Required Qty', 'Technical Specifications'], rows: r.lines.map((l: Rec, i: number) => [i + 1, itemName(d, l.itemId), unitOf(d, l.itemId), l.qty, l.specs || '-']), notes: 'Please quote unit price, GST, discount, delivery period and payment terms before the deadline.', signs: ['Purchase Executive', 'Procurement Manager', ''] });
}
export function printPO(d: InvDb, po: Rec) {
  const v = byId(d.vendors, po.vendorId);
  printDoc({ title: 'PURCHASE ORDER', no: `${po.no}${po.revision ? ` (Rev. ${po.revision})` : ''}`, status: po.status, meta: [['PO Date', fmtDate(po.date)], ['Vendor', v?.name], ['Vendor GSTIN', v?.gstin], ['Vendor Address', v ? `${v.address}, ${v.city}` : ''], ['PR Reference', po.prIds.map((x: string) => byId(d.prs, x)?.no).join(', ')], ['RFQ Reference', byId(d.rfqs, po.rfqId)?.no], ['Delivery Location', whName(d, po.warehouseId)], ['Payment Terms', `${po.paymentTerms} (${po.creditDays} days)`], ['Approved By', po.approvedBy]],
    columns: ['#', 'Item', 'Qty', 'Unit', 'Rate', 'Disc %', 'GST %', 'Tax Amount', 'Net Amount', 'Expected Delivery'], rows: po.lines.map((l: Rec, i: number) => { const c = lineCalc(l); return [i + 1, itemName(d, l.itemId), l.qty, unitOf(d, l.itemId), rs(l.rate), l.discountPct, l.gstPct, rs(c.tax), rs(c.net), fmtDate(l.expectedDate)]; }),
    totals: [['Gross', rs(po.gross)], ['Discount', rs(po.disc)], ['Taxable', rs(po.taxable)], ['GST', rs(po.tax)], ['Freight', rs(po.freight)], ['Total', rs(po.total)]], notes: po.remarks, signs: ['Prepared by', 'Approved by', 'Vendor acceptance'] });
}

// ================================================================ Purchase Requisition
const blankPR = (): PrForm => ({ date: today(), department: '', requestId: '', requiredDate: addDays(today(), 7), priority: 'Routine', justification: '', attachments: [], lines: [{ itemId: '', qty: '', estRate: '' }] });
export function PRView({ p, onClose }: { p: Rec; onClose: () => void }) {
  const d = useInv(); const live = byId(d.prs, p.id) || p; const b = budgetOf(d, live.department, live.id, live.date);
  return (
    <Dialog title={`Purchase Requisition ${live.no}`} onClose={onClose} testid="pr-view" width={980}>
      <InfoBox><Cell k="Status" v={<StatusPill status={live.status} />} /><Cell k="Department" v={live.department} /><Cell k="Reference Request" v={byId(d.requests, live.requestId)?.no} />
        <Cell k="Date" v={fmtDate(live.date)} /><Cell k="Required Date" v={fmtDate(live.requiredDate)} /><Cell k="Priority" v={live.priority} />
        <Cell k="Estimate" v={rs(live.estimate)} /><Cell k={`Budget FY ${b.fy}`} v={`${rs(b.total)} · left ${rs(b.available)}`} /><Cell k="Raised By" v={live.createdBy} />
        <Cell k="Justification" v={live.justification} /><Cell k="Decision" v={live.decidedBy ? `${live.decidedBy} · ${live.decisionRemarks || ''}` : '-'} /><Cell k="Attachments" v={(live.attachments || []).map((a: Rec) => a.name).join(', ')} /></InfoBox>
      <table className="evs-table"><thead><tr>{['Item', 'Unit', 'Quantity', 'Stock at PR', 'Stock now', 'Est. Rate', 'Amount'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{live.lines.map((l: Rec, i: number) => <tr key={i}><td>{itemName(d, l.itemId)}</td><td>{unitOf(d, l.itemId)}</td><td>{l.qty}</td><td>{l.stockAtPr}</td><td>{onHand(d, l.itemId)}</td><td>{rs(l.estRate)}</td><td>{rs(l.amount)}</td></tr>)}</tbody></table>
    </Dialog>
  );
}
export function PRPage() {
  const d = useInv(); const mounted = useMounted(); const user = useInvUser(); const sp = useSearchParams();
  const [tab, setTab] = useState('list'); const [editId, setEditId] = useState(''); const [f, setF] = useState<PrForm>(blankPR); const [errors, setErrors] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<Msg>(null); const [q, setQ] = useState(''); const [fs, setFs] = useState('Open'); const [view, setView] = useState<Rec | null>(null); const [hist, setHist] = useState<Rec | null>(null); const [cancel, setCancel] = useState<Rec | null>(null);
  useEffect(() => { const r = sp.get('fromReq'); if (mounted && r) { try { const pf = prFromRequest(d, r); setF(pf); setEditId(''); setTab('form'); setMsg(pf.lines.length ? { t: `Filled from request ${byId(d.requests, r)?.no}: ${pf.lines.length} item(s) short.` } : { t: 'This request has no uncovered shortage.', bad: true }); } catch (x) { setMsg({ t: errText(x), bad: true }); } } /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [mounted]);
  const rows = useMemo(() => d.prs.filter((p) => match(q, p.no, p.department, byId(d.requests, p.requestId)?.no, ...p.lines.map((l: Rec) => itemName(d, l.itemId))) && (fs === 'All' || (fs === 'Open' ? ['Draft', 'Sent Back', 'Pending Approval', 'Approved', 'RFQ Created'].includes(p.status) : p.status === fs))).sort((a, b) => String(b.no).localeCompare(String(a.no))), [d, q, fs]);
  if (!mounted) return <Loading />;
  const editing = editId ? byId(d.prs, editId) : null;
  const open = (p?: Rec) => { setEditId(p?.id || ''); setF(p ? { date: p.date, department: p.department, requestId: p.requestId, requiredDate: p.requiredDate, priority: p.priority, justification: p.justification, attachments: p.attachments || [], lines: p.lines.map((l: Rec) => ({ itemId: l.itemId, qty: String(l.qty), estRate: String(l.estRate), remarks: l.remarks })) } : blankPR()); setErrors({}); setMsg(null); setTab('form'); };
  const set = (k: keyof PrForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => { setF({ ...f, [k]: e.target.value }); setErrors((x) => { const n = { ...x }; delete n[k]; return n; }); };
  const setLine = (i: number, k: string, v: string) => { setF({ ...f, lines: f.lines.map((l, j) => (j === i ? { ...l, [k]: v, ...(k === 'itemId' && v && !l.estRate ? { estRate: String(lastRate(d, v) || avgRate(d, v) || '') } : {}) } : l)) }); setErrors((x) => { const n = { ...x }; delete n[`l${i}`]; delete n.lines; return n; }); };
  const pickRequest = (id: string) => { if (!id) { setF({ ...f, requestId: '' }); return; } const pf = prFromRequest(d, id); setF({ ...pf, justification: f.justification || pf.justification, attachments: f.attachments }); };
  const save = (submit: boolean) => {
    const e = validatePR(d, f, editId || undefined); setErrors(e);
    if (Object.keys(e).length) { setMsg({ t: err1(e), bad: true }); return; }
    try { const p = savePR(f, user, submit, editId || undefined); setMsg({ t: `PR ${p.no} ${submit ? 'submitted for approval' : 'saved as draft'} · estimate ${rs(p.estimate)}.` }); setTab('list'); setEditId(''); setF(blankPR()); } catch (x) { setMsg({ t: errText(x), bad: true }); }
  };
  const submit = (p: Rec) => { try { savePR({ ...(p as any), lines: p.lines.map((l: Rec) => ({ itemId: l.itemId, qty: String(l.qty), estRate: String(l.estRate), remarks: l.remarks })) }, user, true, p.id); setMsg({ t: `PR ${p.no} submitted for approval.` }); } catch (x) { setMsg({ t: errText(x), bad: true }); } };
  const reqOpts = d.requests.filter((r) => ['Submitted', 'Partially Issued'].includes(r.status) || r.id === f.requestId);
  const b = f.department ? budgetOf(d, f.department, editId || undefined, f.date) : null; const est = prTotal(f.lines);
  return (
    <InvPage title="Purchase Requisition" section="Procurement" backTo="/inventory/dashboard" testid="pr" tabs={[['list', `REQUISITIONS (${d.prs.length})`], ['form', editing ? `EDIT · ${editing.no}` : 'NEW PURCHASE REQUISITION']]} tab={tab} onTab={(k) => (k === 'list' ? setTab('list') : open())}
      info={<><Stat label="Pending approval" value={d.prs.filter((p) => p.status === 'Pending Approval').length} color="#d98a3a" /><Stat label="Sent back" value={d.prs.filter((p) => p.status === 'Sent Back').length} color="#c62828" /><Stat label="Approved, waiting RFQ / PO" value={freePRs(d).length} color="#1d7a43" /></>}>
      <Note msg={msg} testid="pr" />
      {tab === 'list' && <>
        <Bar q={q} setQ={setQ} placeholder="PR no., department, request, item" testid="pr" right={<PBtn perm="pr.create" onClick={() => open()} testid="pr-new"><Plus size={14} /><span>New PR</span></PBtn>}>
          <select value={fs} onChange={(e) => setFs(e.target.value)} style={{ width: 150 }}>{['Open', 'Draft', 'Pending Approval', 'Sent Back', 'Approved', 'RFQ Created', 'PO Created', 'Closed', 'Rejected', 'Cancelled', 'All'].map((x) => <option key={x}>{x}</option>)}</select>
        </Bar>
        <Table testid="pr-table" head={['SN', 'PR No.', 'Date', 'Department', 'Ref. Request', 'Items', 'Estimate', 'Required', 'Priority', 'Status', 'Action']} empty={!rows.length && 'No requisition matches.'}>
          {rows.map((p, i) => <tr key={p.id}><td>{i + 1}</td><td><b>{p.no}</b></td><td>{fmtDate(p.date)}</td><td>{p.department}</td><td>{byId(d.requests, p.requestId)?.no || '-'}</td>
            <td>{p.lines.map((l: Rec) => `${itemName(d, l.itemId)} × ${l.qty}`).join(', ')}</td><td className="num">{rs(p.estimate)}</td><td>{fmtDate(p.requiredDate)}</td><td>{p.priority}</td>
            <td><StatusPill status={p.status} />{p.status === 'Sent Back' && <div className="evs-sub" style={{ color: '#c62828' }}>{p.decisionRemarks}</div>}</td>
            <td style={{ whiteSpace: 'nowrap' }}><span className="inline-flex items-center gap-1.5">
              <IconBtn title="View" color="#1b7fc7" onClick={() => setView(p)}><Eye size={15} /></IconBtn>
              {['Draft', 'Sent Back'].includes(p.status) && <><IconBtn title="Edit" color="#5b4fc7" onClick={() => open(p)} testid={`pr-edit-${i}`}><Pencil size={14} /></IconBtn><PBtn perm="pr.create" small onClick={() => submit(p)} testid={`pr-submit-${i}`}><Send size={12} /><span>Submit</span></PBtn></>}
              {['Draft', 'Sent Back', 'Pending Approval', 'Approved'].includes(p.status) && <IconBtn title="Cancel" color="#c62828" onClick={() => setCancel(p)}><XCircle size={14} /></IconBtn>}
              <PrintBtn onClick={() => printPR(d, p)} /><LogBtn onClick={() => setHist(p)} />
            </span></td></tr>)}
        </Table>
      </>}
      {tab === 'form' && <Pad>
        {errors.form && <p className="evs-note bad" style={{ margin: '0 0 8px' }}>{errors.form}</p>}
        {editing?.status === 'Sent Back' && <p className="evs-note bad" style={{ margin: '0 0 8px' }}>Sent back by {editing.decidedBy}: {editing.decisionRemarks}</p>}
        <Section title="Requisition Details">
          <div className="evs-grid3">
            <Fld label="PR Number"><input className="evs-ro" readOnly value={editing ? editing.no : peekNo(d, 'PR', f.date)} /></Fld>
            <Fld label="Request Date" req><input type="date" value={f.date} max={today()} onChange={set('date')} /></Fld>
            <Fld label="Department" req error={errors.department}><select value={f.department} onChange={set('department')} disabled={!!f.requestId} data-testid="pr-dept"><option value="">Select</option>{DEPARTMENTS.map((x) => <option key={x}>{x}</option>)}</select></Fld>
            <Fld label="Reference Stock Request" error={errors.requestId} hint="Fills the items with the request's shortage"><select value={f.requestId} onChange={(e) => pickRequest(e.target.value)} data-testid="pr-req"><option value="">None (direct requirement)</option>{reqOpts.map((r) => <option key={r.id} value={r.id}>{r.no} · {r.department}</option>)}</select></Fld>
            <Fld label="Required Date" req error={errors.requiredDate}><input type="date" value={f.requiredDate} min={f.date} onChange={set('requiredDate')} /></Fld>
            <Fld label="Priority" req><select value={f.priority} onChange={set('priority')}>{PRIORITIES.map((x) => <option key={x}>{x}</option>)}</select></Fld>
            <Fld label="Justification" req error={errors.justification} wide><textarea rows={2} value={f.justification} onChange={set('justification')} data-testid="pr-just" /></Fld>
            <Fld label="Attachment" wide hint="Quotation, specification sheet... (file name is stored)"><span className="flex flex-wrap items-center gap-2"><input type="file" multiple style={{ border: 0, width: 'auto' }} onChange={(e) => setF({ ...f, attachments: [...f.attachments, ...Array.from(e.target.files || []).map((x) => ({ name: x.name }))] })} />
              {f.attachments.map((a, i) => <span key={i} className="inv-pill" style={{ color: '#0d59a0', borderColor: '#b9d6f2' }}>{a.name} <button type="button" onClick={() => setF({ ...f, attachments: f.attachments.filter((_, j) => j !== i) })}>×</button></span>)}</span></Fld>
          </div>
        </Section>
        <Section title="Items" right={!f.requestId && <Btn small onClick={() => setF({ ...f, lines: [...f.lines, { itemId: '', qty: '', estRate: '' }] })}><Plus size={13} /><span>Add Item</span></Btn>}>
          {errors.lines && <p style={{ color: '#c62828', fontSize: 11.5 }}>{errors.lines}</p>}
          <table className="evs-table inv-grid" data-testid="pr-grid"><thead><tr>{['#', 'Item', 'Unit', 'Available Stock', 'Shortage Quantity', 'Estimated Rate', 'Amount', 'Remarks', ''].map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>{f.lines.map((l, i) => <tr key={i} className={errors[`l${i}`] ? 'bad' : ''}><td>{i + 1}</td>
              <td>{f.requestId ? <b>{itemName(d, l.itemId)}</b> : <ItemPicker d={d} value={l.itemId} onChange={(v) => setLine(i, 'itemId', v)} testid={`pr-item-${i}`} />}<LineErr e={errors[`l${i}`]} /></td>
              <td>{unitOf(d, l.itemId) || '-'}</td><td className="num">{l.itemId ? onHand(d, l.itemId) : '-'}</td>
              <td style={{ width: 110 }}><input type="number" min={1} value={l.qty} onChange={(e) => setLine(i, 'qty', e.target.value)} data-testid={`pr-qty-${i}`} /></td>
              <td style={{ width: 120 }}><input type="number" min={0} step="0.01" value={l.estRate} onChange={(e) => setLine(i, 'estRate', e.target.value)} data-testid={`pr-rate-${i}`} /></td>
              <td className="num">{rs(Number(l.qty || 0) * Number(l.estRate || 0))}</td><td><input value={l.remarks || ''} onChange={(e) => setLine(i, 'remarks', e.target.value)} /></td>
              <td><IconBtn title="Remove" color="#c62828" onClick={() => setF({ ...f, lines: f.lines.filter((_, j) => j !== i) })} disabled={f.lines.length === 1}><Trash2 size={13} /></IconBtn></td></tr>)}</tbody>
            <tfoot><tr><td colSpan={6} style={{ textAlign: 'right' }}>Estimated purchase amount</td><td className="num">{rs(est)}</td><td colSpan={2}>{b && <span style={{ color: est > b.available ? '#c62828' : '#1d7a43' }}>{f.department} budget left: {rs(b.available)}{est > b.available ? ' – over budget' : ''}</span>}</td></tr></tfoot></table>
        </Section>
        <Footer><Btn color="#6b7480" onClick={() => setTab('list')}><span>Cancel</span></Btn><PBtn perm="pr.create" color="#3d4a5c" onClick={() => save(false)} testid="pr-draft"><span>Save Draft</span></PBtn><PBtn perm="pr.create" onClick={() => save(true)} testid="pr-submit"><Send size={13} /><span>Submit for Approval</span></PBtn></Footer>
      </Pad>}
      {view && <PRView p={view} onClose={() => setView(null)} />}
      {hist && <LogDialog title={hist.no} log={byId(d.prs, hist.id)?.log || []} onClose={() => setHist(null)} />}
      {cancel && <ActionDialog title={`Cancel PR ${cancel.no}`} perm="pr.create" confirm="Cancel PR" color="#c62828" onClose={() => setCancel(null)} fields={[{ key: 'reason', label: 'Reason', req: true, type: 'textarea' }]} onSubmit={(v) => { cancelPR(cancel.id, user, v.reason); setCancel(null); setMsg({ t: `PR ${cancel.no} cancelled.` }); }} />}
    </InvPage>
  );
}

// ================================================================ PR Approval
export function PRApprovalPage() {
  const d = useInv(); const mounted = useMounted(); const user = useInvUser(); const can = useCan();
  const [tab, setTab] = useState('pending'); const [sel, setSel] = useState(''); const [remarks, setRemarks] = useState(''); const [msg, setMsg] = useState<Msg>(null); const [hist, setHist] = useState<Rec | null>(null); const [view, setView] = useState<Rec | null>(null);
  if (!mounted) return <Loading />;
  const pending = d.prs.filter((p) => p.status === 'Pending Approval').sort((a, b) => (a.priority === 'Emergency' ? -1 : 0) - (b.priority === 'Emergency' ? -1 : 0) || String(a.date).localeCompare(String(b.date)));
  const decided = d.prs.filter((p) => p.decidedBy).sort((a, b) => String(b.decidedAt).localeCompare(String(a.decidedAt)));
  const cur = byId(d.prs, sel) && byId(d.prs, sel)!.status === 'Pending Approval' ? byId(d.prs, sel)! : pending[0];
  const b = cur ? budgetOf(d, cur.department, cur.id, cur.date) : null;
  const decide = (k: 'Approve' | 'Reject' | 'Send Back') => { try { decidePR(cur!.id, k, user, remarks); setMsg({ t: `PR ${cur!.no} ${k === 'Approve' ? 'approved' : k === 'Reject' ? 'rejected' : 'sent back'}.` }); setRemarks(''); setSel(''); } catch (x) { setMsg({ t: errText(x), bad: true }); } };
  return (
    <InvPage title="PR Approval" section="Procurement" backTo="/inventory/procurement/requisition" testid="pra" tabs={[['pending', `PENDING APPROVAL (${pending.length})`], ['done', `DECIDED (${decided.length})`]]} tab={tab} onTab={setTab}
      info={<><Stat label="Pending value" value={rs(pending.reduce((a, p) => a + p.estimate, 0))} color="#d98a3a" />{!can('pr.approve') && <span style={{ color: '#c62828', fontWeight: 600 }}>Your role cannot approve PRs</span>}</>}>
      <Note msg={msg} testid="pra" />
      {tab === 'pending' && <div className="grid" style={{ gridTemplateColumns: 'minmax(260px, 340px) 1fr' }}>
        <div style={{ borderRight: '1px solid #dfe6ee' }}>
          <Table testid="pra-list" head={['PR', 'Department', 'Estimate']} empty={!pending.length && 'Nothing waiting for approval.'}>
            {pending.map((p) => <tr key={p.id} onClick={() => { setSel(p.id); setRemarks(''); }} style={{ cursor: 'pointer', background: cur?.id === p.id ? '#e8f2fd' : undefined }} data-testid={`pra-pr-${p.no}`}><td><b>{p.no}</b><div className="evs-sub">{p.priority} · {fmtDate(p.date)}</div></td><td>{p.department}</td><td className="num">{rs(p.estimate)}</td></tr>)}
          </Table>
        </div>
        <div>{cur && b ? <Pad>
          <InfoBox><Cell k="PR Number" v={cur.no} /><Cell k="Department" v={cur.department} /><Cell k="Raised By" v={`${cur.createdBy} · ${fmtDate(cur.date)}`} />
            <Cell k="Priority" v={cur.priority} /><Cell k="Required Date" v={fmtDate(cur.requiredDate)} /><Cell k="Reference Request" v={byId(d.requests, cur.requestId)?.no} />
            <Cell k="Justification" v={cur.justification} /></InfoBox>
          <Section title="Requested Items">
            <table className="evs-table" data-testid="pra-items"><thead><tr>{['Item', 'Requested Quantity', 'Available Stock (all stores)', 'Reorder Level', 'Est. Rate', 'Amount'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
              <tbody>{cur.lines.map((l: Rec, i: number) => { const s = onHand(d, l.itemId); return <tr key={i}><td>{itemName(d, l.itemId)}</td><td>{l.qty} {unitOf(d, l.itemId)}</td><td style={{ color: s >= l.qty ? '#d98a3a' : undefined }}>{s}{s >= l.qty ? ' (enough in stock?)' : ''}</td><td>{itemOf(d, l.itemId)?.reorderLevel}</td><td>{rs(l.estRate)}</td><td>{rs(l.amount)}</td></tr>; })}</tbody>
              <tfoot><tr><td colSpan={5} style={{ textAlign: 'right' }}>Estimated Purchase Amount</td><td className="num">{rs(cur.estimate)}</td></tr></tfoot></table>
          </Section>
          <Section title={`Budget · ${cur.department} · FY ${b.fy}`}>
            <div className="flex flex-wrap gap-6" data-testid="pra-budget"><span>Budget <b>{rs(b.total)}</b></span><span>Committed <b>{rs(b.committed)}</b></span><span>Available <b>{rs(b.available)}</b></span>
              <span style={{ color: b.available - cur.estimate < 0 ? '#c62828' : '#1d7a43' }}>After this PR <b>{rs(b.available - cur.estimate)}</b>{b.available - cur.estimate < 0 ? ' – over budget: remarks required' : ''}</span></div>
          </Section>
          <Section title="Decision">
            <Fld label="Approval Remarks" req={b.available - cur.estimate < 0} wide><textarea rows={2} value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Required to reject, send back or approve over budget" data-testid="pra-remarks" /></Fld>
            <Fld label="Approver"><input className="evs-ro" readOnly value={`${user.name} (${user.role})`} /></Fld>
          </Section>
          <Footer left=" ">
            <Btn color="#3d4a5c" onClick={() => setHist(cur)}><span>View History</span></Btn><Btn color="#3d4a5c" onClick={() => setView(cur)}><span>View PR</span></Btn>
            <PBtn perm="pr.approve" color="#d98a3a" onClick={() => decide('Send Back')} testid="pra-back"><RotateCcw size={13} /><span>Send Back</span></PBtn>
            <PBtn perm="pr.approve" color="#c62828" onClick={() => decide('Reject')} testid="pra-reject"><XCircle size={13} /><span>Reject</span></PBtn>
            <PBtn perm="pr.approve" color="#1d7a43" onClick={() => decide('Approve')} testid="pra-approve"><CheckCircle2 size={13} /><span>Approve</span></PBtn>
          </Footer>
        </Pad> : <p className="evs-hint">Nothing waiting for approval.</p>}</div>
      </div>}
      {tab === 'done' && <Table testid="pra-done" head={['PR No.', 'Department', 'Estimate', 'Decision', 'By', 'When', 'Remarks', 'Current status', '']} empty={!decided.length && 'No decision yet.'}>
        {decided.map((p) => { const dec = [...(p.log || [])].reverse().find((l: Rec) => ['Approved', 'Rejected', 'Sent back'].includes(l.action)); return <tr key={p.id}><td><b>{p.no}</b></td><td>{p.department}</td><td className="num">{rs(p.estimate)}</td><td>{dec?.action || '-'}</td><td>{p.decidedBy}</td><td>{fmtDate(p.decidedAt)}</td><td>{p.decisionRemarks || '-'}</td><td><StatusPill status={p.status} /></td><td><LogBtn onClick={() => setHist(p)} /></td></tr>; })}
      </Table>}
      {hist && <LogDialog title={hist.no} log={byId(d.prs, hist.id)?.log || []} onClose={() => setHist(null)} />}
      {view && <PRView p={view} onClose={() => setView(null)} />}
    </InvPage>
  );
}

// ================================================================ RFQ Management
const blankRFQ = (): RfqForm => ({ date: today(), prIds: [], vendorIds: [], lines: [], deadline: addDays(today(), 5), deliveryDate: addDays(today(), 15), terms: 'Prices inclusive of packing; freight extra if any. Quote GST separately.' });
export function RFQPage() {
  const d = useInv(); const mounted = useMounted(); const user = useInvUser();
  const [tab, setTab] = useState('list'); const [editId, setEditId] = useState(''); const [f, setF] = useState<RfqForm>(blankRFQ); const [errors, setErrors] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<Msg>(null); const [q, setQ] = useState(''); const [hist, setHist] = useState<Rec | null>(null); const [cancel, setCancel] = useState<Rec | null>(null);
  if (!mounted) return <Loading />;
  const editing = editId ? byId(d.rfqs, editId) : null;
  const prOpts = freePRs(d, editId || undefined); const vens = usableVendors(d);
  const open = (r?: Rec) => { setEditId(r?.id || ''); setF(r ? { date: r.date, prIds: [...r.prIds], vendorIds: [...r.vendorIds], lines: r.lines.map((l: Rec) => ({ ...l })), deadline: r.deadline, deliveryDate: r.deliveryDate, terms: r.terms } : blankRFQ()); setErrors({}); setMsg(null); setTab('form'); };
  const togglePR = (id: string) => { const prIds = f.prIds.includes(id) ? f.prIds.filter((x) => x !== id) : [...f.prIds, id]; setF({ ...f, prIds, lines: rfqLinesFromPRs(d, prIds, f.lines) }); setErrors((x) => { const n = { ...x }; delete n.prIds; delete n.lines; return n; }); };
  const toggleVen = (id: string) => { setF({ ...f, vendorIds: f.vendorIds.includes(id) ? f.vendorIds.filter((x) => x !== id) : [...f.vendorIds, id] }); setErrors((x) => { const n = { ...x }; delete n.vendorIds; return n; }); };
  const save = (send: boolean) => {
    const e = validateRFQ(d, f, editId || undefined); setErrors(e);
    if (Object.keys(e).length) { setMsg({ t: err1(e), bad: true }); return; }
    try { const r = saveRFQ(f, user, send, editId || undefined); setMsg({ t: `RFQ ${r.no} ${send ? `sent to ${r.vendorIds.length} vendor(s)` : 'saved as draft'}.${send && r.vendorIds.length < 3 ? ' Tip: invite at least 3 vendors for a fair comparison.' : ''}` }); setTab('list'); } catch (x) { setMsg({ t: errText(x), bad: true }); }
  };
  const rows = d.rfqs.filter((r) => match(q, r.no, ...r.prIds.map((x: string) => byId(d.prs, x)?.no), ...r.vendorIds.map((v: string) => venName(d, v)))).sort((a, b) => String(b.no).localeCompare(String(a.no)));
  return (
    <InvPage title="RFQ Management" section="Procurement" backTo="/inventory/procurement/requisition" testid="rfq" tabs={[['list', `RFQs (${d.rfqs.length})`], ['form', editing ? `EDIT · ${editing.no}` : 'CREATE RFQ']]} tab={tab} onTab={(k) => (k === 'list' ? setTab('list') : open())}
      info={<><Stat label="Approved PRs waiting" value={freePRs(d).length} color="#d98a3a" /><Stat label="RFQs awaiting quotes" value={d.rfqs.filter((r) => r.status === 'Sent').length} color="#1e9bea" /><Stat label="Ready to compare" value={d.rfqs.filter((r) => r.status === 'Quotations Received').length} color="#1d7a43" /></>}>
      <Note msg={msg} testid="rfq" />
      {tab === 'list' && <>
        <Bar q={q} setQ={setQ} placeholder="RFQ no., PR no., vendor" testid="rfq" right={<PBtn perm="rfq.manage" onClick={() => open()} testid="rfq-new"><Plus size={14} /><span>Create RFQ</span></PBtn>} />
        <Table testid="rfq-table" head={['SN', 'RFQ No.', 'Date', 'PR Reference', 'Items', 'Vendors', 'Quotes', 'Deadline', 'Status', 'Action']} empty={!rows.length && 'No RFQ yet. Approved PRs appear in Create RFQ.'}>
          {rows.map((r, i) => { const nq = d.quotations.filter((x) => x.rfqId === r.id).length; return <tr key={r.id}><td>{i + 1}</td><td><b>{r.no}</b></td><td>{fmtDate(r.date)}</td><td>{r.prIds.map((x: string) => byId(d.prs, x)?.no).join(', ')}</td>
            <td>{r.lines.map((l: Rec) => `${itemName(d, l.itemId)} × ${l.qty}`).join(', ')}</td><td>{r.vendorIds.map((v: string) => venName(d, v)).join(', ')}</td><td>{nq} / {r.vendorIds.length}</td>
            <td style={{ color: r.deadline < today() && r.status === 'Sent' ? '#c62828' : undefined }}>{fmtDate(r.deadline)}</td><td><StatusPill status={r.status} /></td>
            <td style={{ whiteSpace: 'nowrap' }}><span className="inline-flex items-center gap-1.5">
              {r.status === 'Draft' && <><IconBtn title="Edit" color="#5b4fc7" onClick={() => open(r)}><Pencil size={14} /></IconBtn><PBtn perm="rfq.manage" small onClick={() => { try { sendRFQ(r.id, user); setMsg({ t: `RFQ ${r.no} sent.` }); } catch (x) { setMsg({ t: errText(x), bad: true }); } }} testid={`rfq-send-${i}`}><Send size={12} /><span>Send RFQ</span></PBtn></>}
              {['Sent', 'Quotations Received'].includes(r.status) && <Link href={`/inventory/procurement/quotations?rfq=${r.id}`} className="ecl-ibtn evs-save" style={{ height: 26, fontSize: 11.5 }} data-testid={`rfq-quote-${i}`}><FileEdit size={13} /><span>Enter Quotation</span></Link>}
              {r.status === 'Quotations Received' && <Link href={`/inventory/procurement/comparison?rfq=${r.id}`} className="ecl-ibtn evs-save" style={{ height: 26, fontSize: 11.5, background: '#1d7a43' }} data-testid={`rfq-compare-${i}`}><Scale size={13} /><span>Compare</span></Link>}
              {['Draft', 'Sent', 'Quotations Received'].includes(r.status) && <IconBtn title="Cancel RFQ" color="#c62828" onClick={() => setCancel(r)}><XCircle size={14} /></IconBtn>}
              <PrintBtn onClick={() => printRFQ(d, r)} /><LogBtn onClick={() => setHist(r)} />
            </span></td></tr>; })}
        </Table>
      </>}
      {tab === 'form' && <Pad>
        {errors.form && <p className="evs-note bad" style={{ margin: '0 0 8px' }}>{errors.form}</p>}
        <Section title="RFQ Details">
          <div className="evs-grid3">
            <Fld label="RFQ Number"><input className="evs-ro" readOnly value={editing ? editing.no : peekNo(d, 'RFQ', f.date)} /></Fld>
            <Fld label="Quotation Deadline" req error={errors.deadline}><input type="date" value={f.deadline} min={f.date} onChange={(e) => setF({ ...f, deadline: e.target.value })} data-testid="rfq-deadline" /></Fld>
            <Fld label="Delivery Date" req error={errors.deliveryDate}><input type="date" value={f.deliveryDate} min={f.deadline} onChange={(e) => setF({ ...f, deliveryDate: e.target.value })} data-testid="rfq-delivery" /></Fld>
            <Fld label="Terms" wide><textarea rows={2} value={f.terms} onChange={(e) => setF({ ...f, terms: e.target.value })} /></Fld>
          </div>
        </Section>
        <div className="evs-grid2">
          <Section title={`PR Reference (${f.prIds.length})`}>
            {errors.prIds && <LineErr e={errors.prIds} />}
            <table className="evs-table" data-testid="rfq-prs"><tbody>{prOpts.map((p) => <tr key={p.id}><td style={{ width: 24 }}><input type="checkbox" checked={f.prIds.includes(p.id)} onChange={() => togglePR(p.id)} data-testid={`rfq-pr-${p.no}`} /></td><td><b>{p.no}</b> · {p.department}<div className="evs-sub">{p.lines.map((l: Rec) => `${itemName(d, l.itemId)} × ${l.qty}`).join(', ')}</div></td><td className="num">{rs(p.estimate)}</td></tr>)}
              {!prOpts.length && <tr><td className="evs-none">No approved PR is waiting. PRs must be approved first.</td></tr>}</tbody></table>
          </Section>
          <Section title={`Vendor Selection (${f.vendorIds.length})`}>
            {errors.vendorIds && <LineErr e={errors.vendorIds} />}
            <table className="evs-table" data-testid="rfq-vendors"><tbody>{vens.map((v) => <tr key={v.id}><td style={{ width: 24 }}><input type="checkbox" checked={f.vendorIds.includes(v.id)} onChange={() => toggleVen(v.id)} data-testid={`rfq-ven-${v.code}`} /></td><td><b>{v.name}</b><div className="evs-sub">{v.vendorType} · {v.city} · {v.paymentTerms}</div></td><td>{'★'.repeat(v.rating || 0)}</td></tr>)}</tbody></table>
            <p className="evs-sub">Only approved, active vendors are listed. Invite at least 3 for a fair comparison.</p>
          </Section>
        </div>
        <Section title="Item Details">
          {errors.lines && <LineErr e={errors.lines} />}
          <table className="evs-table inv-grid" data-testid="rfq-grid"><thead><tr>{['#', 'Item', 'Unit', 'Required Quantity', 'Technical Specifications'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>{f.lines.map((l, i) => <tr key={l.itemId} className={errors[`l${i}`] ? 'bad' : ''}><td>{i + 1}</td><td>{itemName(d, l.itemId)}<div className="evs-sub">{itemOf(d, l.itemId)?.genericName}</div></td><td>{unitOf(d, l.itemId)}</td>
              <td style={{ width: 120 }}><input type="number" value={l.qty} onChange={(e) => setF({ ...f, lines: f.lines.map((x, j) => (j === i ? { ...x, qty: e.target.value } : x)) })} /><LineErr e={errors[`l${i}`]} /></td>
              <td><input value={l.specs} onChange={(e) => setF({ ...f, lines: f.lines.map((x, j) => (j === i ? { ...x, specs: e.target.value } : x)) })} placeholder="Brand preference, size, sterility, shelf life..." data-testid={`rfq-spec-${i}`} /></td></tr>)}
              {!f.lines.length && <tr><td colSpan={5} className="evs-none">Choose PRs: their items are filled here.</td></tr>}</tbody></table>
        </Section>
        <Footer><Btn color="#6b7480" onClick={() => setTab('list')}><span>Cancel</span></Btn><PBtn perm="rfq.manage" color="#3d4a5c" onClick={() => save(false)} testid="rfq-draft"><span>Create RFQ (Draft)</span></PBtn><PBtn perm="rfq.manage" onClick={() => save(true)} testid="rfq-send"><Send size={13} /><span>Send RFQ</span></PBtn></Footer>
      </Pad>}
      {hist && <LogDialog title={hist.no} log={byId(d.rfqs, hist.id)?.log || []} onClose={() => setHist(null)} />}
      {cancel && <ActionDialog title={`Cancel RFQ ${cancel.no}`} perm="rfq.manage" confirm="Cancel RFQ" color="#c62828" onClose={() => setCancel(null)} intro={<p>The PRs go back to "Approved" so they can be used again.</p>} fields={[{ key: 'reason', label: 'Reason', req: true, type: 'textarea' }]} onSubmit={(v) => { cancelRFQ(cancel.id, user, v.reason); setCancel(null); setMsg({ t: `RFQ ${cancel.no} cancelled.` }); }} />}
    </InvPage>
  );
}

// ================================================================ Vendor Quotations
export function QuotationsPage() {
  const d = useInv(); const mounted = useMounted(); const user = useInvUser(); const sp = useSearchParams(); const router = useRouter();
  const [tab, setTab] = useState('form'); const [editId, setEditId] = useState(''); const [f, setF] = useState<QuoteForm | null>(null); const [rfqId, setRfqId] = useState(''); const [errors, setErrors] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<Msg>(null); const [q, setQ] = useState(''); const [hist, setHist] = useState<Rec | null>(null);
  useEffect(() => { const r = sp.get('rfq'); if (mounted && r) setRfqId(r); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [mounted]);
  if (!mounted) return <Loading />;
  const rfqs = d.rfqs.filter((r) => ['Sent', 'Quotations Received'].includes(r.status));
  const r = byId(d.rfqs, rfqId);
  const quoted = new Set(d.quotations.filter((x) => x.rfqId === rfqId && x.id !== editId).map((x) => x.vendorId));
  const pickVendor = (v: string) => { setF(v ? quoteFromRfq(d, rfqId, v) : null); setEditId(''); setErrors({}); };
  const edit = (x: Rec) => { setTab('form'); setRfqId(x.rfqId); setEditId(x.id); setF({ rfqId: x.rfqId, vendorId: x.vendorId, quoteRef: x.quoteRef, quoteDate: x.quoteDate, validTill: x.validTill, deliveryDays: String(x.deliveryDays), paymentTerms: x.paymentTerms, creditDays: String(x.creditDays), freight: String(x.freight), remarks: x.remarks, lines: x.lines.map((l: Rec) => ({ ...l, rate: String(l.rate), discountPct: String(l.discountPct), gstPct: String(l.gstPct) })) }); setErrors({}); };
  const set = (k: keyof QuoteForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => { setF({ ...f!, [k]: e.target.value }); setErrors((x) => { const n = { ...x }; delete n[k]; return n; }); };
  const setLine = (i: number, k: string, v: string) => { setF({ ...f!, lines: f!.lines.map((l, j) => (j === i ? { ...l, [k]: v } : l)) }); setErrors((x) => { const n = { ...x }; delete n[`l${i}`]; return n; }); };
  const save = () => {
    const e = validateQuote(d, f!, editId || undefined); setErrors(e);
    if (Object.keys(e).length) { setMsg({ t: err1(e), bad: true }); return; }
    try { const x = saveQuote(f!, user, editId || undefined); setMsg({ t: `Quotation ${x.no} of ${venName(d, x.vendorId)} saved · total ${rs(x.total)}.${x.lateEntry ? ' Note: received after the RFQ deadline.' : ''}` }); setF(null); setEditId('');
      if (sp.get('from') === 'pharmacy') router.push('/pharmacy/purchase/requests?stage=RFQ%20Created'); // came from Pharmacy Purchase Requests: go back to its Quotations (RFQ) list
    } catch (x) { setMsg({ t: errText(x), bad: true }); }
  };
  const t = f ? docTotals(f.lines, f.freight) : null;
  const rows = d.quotations.filter((x) => match(q, x.no, x.quoteRef, venName(d, x.vendorId), byId(d.rfqs, x.rfqId)?.no)).sort((a, b) => String(b.no).localeCompare(String(a.no)));
  return (
    <InvPage title="Vendor Quotations" section="Procurement" backTo="/inventory/procurement/requisition" testid="qt" tabs={[['form', 'ENTER QUOTATION'], ['list', `QUOTATIONS (${d.quotations.length})`]]} tab={tab} onTab={setTab}
      info={<><Stat label="RFQs open for quotes" value={rfqs.length} color="#1e9bea" /><Stat label="Quotations received" value={d.quotations.filter((x) => x.status === 'Received').length} color="#1d7a43" /></>}>
      <Note msg={msg} testid="qt" />
      {tab === 'form' && <Pad>
        <Section title="Quotation Header">
          <div className="evs-grid3">
            <Fld label="RFQ" req error={errors.rfqId}><select value={rfqId} onChange={(e) => { setRfqId(e.target.value); setF(null); setEditId(''); }} data-testid="qt-rfq"><option value="">{rfqs.length ? 'Select RFQ' : 'No RFQ is open'}</option>{rfqs.map((x) => <option key={x.id} value={x.id}>{x.no} · deadline {fmtDate(x.deadline)}</option>)}</select></Fld>
            <Fld label="Vendor" req error={errors.vendorId}><select value={f?.vendorId || ''} onChange={(e) => pickVendor(e.target.value)} disabled={!r || !!editId} data-testid="qt-vendor"><option value="">Select</option>{(r?.vendorIds || []).map((v: string) => <option key={v} value={v} disabled={quoted.has(v)}>{venName(d, v)}{quoted.has(v) ? ' (entered)' : ''}</option>)}</select></Fld>
            {r && <Fld label="RFQ status"><span><StatusPill status={r.status} /> {d.quotations.filter((x) => x.rfqId === r.id).length} of {r.vendorIds.length} quoted</span></Fld>}
          </div>
          {f && <div className="evs-grid3">
            <Fld label="Vendor Quote No." req error={errors.quoteRef}><input value={f.quoteRef} onChange={set('quoteRef')} data-testid="qt-ref" /></Fld>
            <Fld label="Quotation Date" req error={errors.quoteDate}><input type="date" value={f.quoteDate} max={today()} onChange={set('quoteDate')} /></Fld>
            <Fld label="Valid Till" req error={errors.validTill}><input type="date" value={f.validTill} onChange={set('validTill')} /></Fld>
            <Fld label="Delivery (days)" req error={errors.deliveryDays}><input type="number" min={0} value={f.deliveryDays} onChange={set('deliveryDays')} data-testid="qt-days" /></Fld>
            <Fld label="Payment Terms" req error={errors.paymentTerms}><select value={f.paymentTerms} onChange={(e) => { const tdays = PAYMENT_TERMS.find(([p]) => p === e.target.value)?.[1]; setF({ ...f, paymentTerms: e.target.value, creditDays: String(tdays ?? f.creditDays) }); }}>{PAYMENT_TERMS.map(([p]) => <option key={p}>{p}</option>)}</select></Fld>
            <Fld label="Credit Days" error={errors.creditDays}><input type="number" min={0} value={f.creditDays} onChange={set('creditDays')} /></Fld>
            <Fld label="Freight" error={errors.freight}><input type="number" min={0} value={f.freight} onChange={set('freight')} /></Fld>
            <Fld label="Remarks" wide><input value={f.remarks} onChange={set('remarks')} /></Fld>
          </div>}
        </Section>
        {f && t && <Section title="Quoted Items">
          <table className="evs-table inv-grid" data-testid="qt-grid"><thead><tr>{['Item', 'Qty', 'Unit Price', 'Disc %', 'GST %', 'Brand Offered', 'Meets Spec', 'Taxable', 'Tax', 'Net'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>{f.lines.map((l, i) => { const c = lineCalc(l); const spec = r?.lines.find((x: Rec) => x.itemId === l.itemId)?.specs; return (
              <tr key={i} className={errors[`l${i}`] ? 'bad' : ''}><td>{itemName(d, l.itemId)}{spec && <div className="evs-sub">Spec: {spec}</div>}<LineErr e={errors[`l${i}`]} /></td><td>{l.qty} {unitOf(d, l.itemId)}</td>
                <td style={{ width: 100 }}><input type="number" min={0} step="0.01" value={l.rate} onChange={(e) => setLine(i, 'rate', e.target.value)} data-testid={`qt-rate-${i}`} /></td>
                <td style={{ width: 70 }}><input type="number" min={0} max={100} value={l.discountPct} onChange={(e) => setLine(i, 'discountPct', e.target.value)} /></td>
                <td style={{ width: 75 }}><select value={l.gstPct} onChange={(e) => setLine(i, 'gstPct', e.target.value)}>{GST_RATES.map((g) => <option key={g} value={String(g)}>{g}%</option>)}</select></td>
                <td><input value={l.brandOffered} onChange={(e) => setLine(i, 'brandOffered', e.target.value)} /></td>
                <td style={{ width: 70 }}><select value={l.specCompliant} onChange={(e) => setLine(i, 'specCompliant', e.target.value)}><option>Yes</option><option>No</option></select></td>
                <td className="num">{rs(c.taxable)}</td><td className="num">{rs(c.tax)}</td><td className="num">{rs(c.net)}</td></tr>); })}</tbody>
            <tfoot><tr><td colSpan={7} style={{ textAlign: 'right' }}>Taxable {rs(t.taxable)} · GST {rs(t.tax)} · Freight {rs(t.freight)}</td><td colSpan={3} className="num">Total {rs(t.total)}</td></tr></tfoot></table>
          <Footer><Btn color="#6b7480" onClick={() => { setF(null); setEditId(''); }}><span>Cancel</span></Btn><PBtn perm="quote.enter" onClick={save} testid="qt-save"><span>{editId ? 'Update Quotation' : 'Save Quotation'}</span></PBtn>
            {r?.status === 'Quotations Received' && <Link href={`/inventory/procurement/comparison?rfq=${r.id}`} className="ecl-ibtn evs-save" style={{ background: '#1d7a43' }}><Scale size={13} /><span>Compare</span></Link>}</Footer>
        </Section>}
      </Pad>}
      {tab === 'list' && <>
        <Bar q={q} setQ={setQ} placeholder="Quotation, vendor, RFQ" testid="qt" />
        <Table testid="qt-table" head={['SN', 'Quotation', 'RFQ', 'Vendor', 'Vendor Ref.', 'Date', 'Valid Till', 'Delivery', 'Payment', 'Total', 'Status', 'Action']} empty={!rows.length && 'No quotation yet.'}>
          {rows.map((x, i) => <tr key={x.id}><td>{i + 1}</td><td><b>{x.no}</b>{x.lateEntry && <div className="evs-sub" style={{ color: '#d98a3a' }}>after deadline</div>}</td><td>{byId(d.rfqs, x.rfqId)?.no}</td><td>{venName(d, x.vendorId)}</td><td>{x.quoteRef}</td><td>{fmtDate(x.quoteDate)}</td>
            <td style={{ color: x.validTill < today() ? '#c62828' : undefined }}>{fmtDate(x.validTill)}</td><td>{x.deliveryDays} days</td><td>{x.paymentTerms}</td><td className="num">{rs(x.total)}</td><td><StatusPill status={x.status} /></td>
            <td><span className="inline-flex gap-1.5">{x.status === 'Received' && <IconBtn title="Edit" color="#5b4fc7" onClick={() => edit(x)}><Pencil size={14} /></IconBtn>}<LogBtn onClick={() => setHist(x)} /></span></td></tr>)}
        </Table>
      </>}
      {hist && <LogDialog title={hist.no} log={byId(d.quotations, hist.id)?.log || []} onClose={() => setHist(null)} />}
    </InvPage>
  );
}

// ================================================================ Quotation Comparison
export function ComparisonPage() {
  const d = useInv(); const mounted = useMounted(); const user = useInvUser(); const sp = useSearchParams();
  const [rfqId, setRfqId] = useState(''); const [pick, setPick] = useState(''); const [just, setJust] = useState(''); const [wh, setWh] = useState(''); const [msg, setMsg] = useState<Msg>(null); const [po, setPo] = useState<Rec | null>(null);
  useEffect(() => { const r = sp.get('rfq'); if (mounted && r) setRfqId(r); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [mounted]);
  if (!mounted) return <Loading />;
  const rfqs = d.rfqs.filter((r) => ['Quotations Received', 'Closed'].includes(r.status)).sort((a, b) => String(b.no).localeCompare(String(a.no)));
  const r = byId(d.rfqs, rfqId); const cmp = r ? compareRfq(d, r.id) : [];
  const l1 = cmp.find((c) => c.rank === 1); const chosen = cmp.find((c) => c.q.id === (pick || l1?.q.id));
  const select = () => { try { const p = selectVendor(r!.id, chosen!.q.id, user, just, wh || mainWarehouse(d)?.id || ''); setPo(p); setMsg({ t: `${venName(d, p.vendorId)} selected. Purchase Order ${p.no} created as draft (${rs(p.total)}).` }); } catch (x) { setMsg({ t: errText(x), bad: true }); } };
  const minRate = (itemId: string) => Math.min(...cmp.map((c) => c.q.lines.find((l: Rec) => l.itemId === itemId)?.rate ?? Infinity));
  return (
    <InvPage title="Quotation Comparison" section="Procurement" backTo="/inventory/procurement/requisition" testid="cmp" info={<Stat label="RFQs ready to compare" value={d.rfqs.filter((x) => x.status === 'Quotations Received').length} color="#1d7a43" />}>
      <Note msg={msg} testid="cmp" />
      {po && <div className="evs-bar" style={{ background: '#f4fbf6' }}><span>Purchase Order <b>{po.no}</b> is ready for approval.</span><Link href="/inventory/procurement/orders" className="ecl-ibtn evs-save" style={{ height: 26, fontSize: 11.5 }}><span>Open Purchase Orders</span></Link></div>}
      <Pad>
        <Section title="RFQ"><div className="evs-grid3"><Fld label="RFQ"><select value={rfqId} onChange={(e) => { setRfqId(e.target.value); setPick(''); setJust(''); setPo(null); }} data-testid="cmp-rfq"><option value="">Select</option>{rfqs.map((x) => <option key={x.id} value={x.id}>{x.no} · {x.status}</option>)}</select></Fld>
          {r && <Fld label="Delivery Date"><input className="evs-ro" readOnly value={fmtDate(r.deliveryDate)} /></Fld>}</div></Section>
        {r && !cmp.length && <p className="evs-hint">No quotation entered for this RFQ yet.</p>}
        {r && cmp.length > 0 && <>
          <div style={{ overflowX: 'auto' }}>
            <table className="evs-table" data-testid="cmp-table">
              <thead><tr><th>Particulars</th>{cmp.map((c) => <th key={c.q.id} style={{ background: c.rank === 1 ? '#cdebd7' : undefined }}>{venName(d, c.q.vendorId)}<div style={{ fontWeight: 400 }}>{c.q.quoteRef} · {c.rank ? `L${c.rank}` : 'Not compliant'}</div></th>)}</tr></thead>
              <tbody>
                {r.lines.map((l: Rec) => { const m = minRate(l.itemId); return <tr key={l.itemId}><td><b>{itemName(d, l.itemId)}</b> × {l.qty}<div className="evs-sub">Unit price</div></td>{cmp.map((c) => { const ql = c.q.lines.find((x: Rec) => x.itemId === l.itemId); return <td key={c.q.id} style={{ background: ql?.rate === m ? '#eaf7ef' : undefined }}>{ql ? <><b>{rs(ql.rate)}</b>{ql.discountPct ? ` −${ql.discountPct}%` : ''}<div className="evs-sub">{ql.brandOffered || '-'} · spec {ql.specCompliant}</div></> : '-'}</td>; })}</tr>; })}
                <tr><td>GST</td>{cmp.map((c) => <td key={c.q.id}>{[...new Set(c.q.lines.map((x: Rec) => `${x.gstPct}%`))].join(', ')} · {rs(c.t.tax)}</td>)}</tr>
                <tr><td>Taxable value</td>{cmp.map((c) => <td key={c.q.id}>{rs(c.t.taxable)}</td>)}</tr>
                <tr><td>Freight</td>{cmp.map((c) => <td key={c.q.id}>{rs(c.t.freight)}</td>)}</tr>
                <tr><td><b>Grand Total</b></td>{cmp.map((c) => <td key={c.q.id} style={{ fontWeight: 700, color: c.rank === 1 ? '#1d7a43' : undefined }}>{rs(c.t.total)}</td>)}</tr>
                <tr><td>Delivery</td>{cmp.map((c) => <td key={c.q.id}>{c.q.deliveryDays} days</td>)}</tr>
                <tr><td>Payment</td>{cmp.map((c) => <td key={c.q.id}>{c.q.paymentTerms} ({c.q.creditDays} days)</td>)}</tr>
                <tr><td>Valid till</td>{cmp.map((c) => <td key={c.q.id} style={{ color: c.expired ? '#c62828' : undefined }}>{fmtDate(c.q.validTill)}{c.expired ? ' (expired)' : ''}</td>)}</tr>
                <tr><td>Vendor rating</td>{cmp.map((c) => <td key={c.q.id}>{'★'.repeat(byId(d.vendors, c.q.vendorId)?.rating || 0) || '-'}</td>)}</tr>
                {r.status === 'Quotations Received' && <tr><td><b>Select</b></td>{cmp.map((c) => <td key={c.q.id}><label className="inline-flex items-center gap-1.5"><input type="radio" name="cmp-pick" checked={chosen?.q.id === c.q.id} onChange={() => setPick(c.q.id)} data-testid={`cmp-pick-${c.q.no}`} />{c.rank === 1 ? 'L1 – recommended' : 'Choose'}</label></td>)}</tr>}
                {r.status === 'Closed' && <tr><td><b>Result</b></td>{cmp.map((c) => <td key={c.q.id}><StatusPill status={c.q.status} /></td>)}</tr>}
              </tbody>
            </table>
          </div>
          {r.status === 'Quotations Received' && chosen && <Section title="Vendor Selection">
            <div className="evs-grid3">
              <Fld label="Selected vendor"><input className="evs-ro" readOnly value={`${venName(d, chosen.q.vendorId)} · ${rs(chosen.t.total)}`} /></Fld>
              <Fld label="Delivery Location" req><select value={wh || mainWarehouse(d)?.id || ''} onChange={(e) => setWh(e.target.value)}>{activeWarehouses(d).map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select></Fld>
              <Fld label="Justification" req={chosen.rank !== 1} wide><textarea rows={2} value={just} onChange={(e) => setJust(e.target.value)} placeholder={chosen.rank === 1 ? 'Optional (L1 selected)' : 'Required: why not the lowest compliant quotation?'} data-testid="cmp-just" /></Fld>
            </div>
            <Footer left={cmp.length < 2 ? <span style={{ color: '#d98a3a' }}>Only one quotation: a single-quote purchase.</span> : ' '}><PBtn perm="quote.select" color="#1d7a43" onClick={select} testid="cmp-select"><Award size={14} /><span>Select Vendor &amp; Create PO</span></PBtn></Footer>
          </Section>}
        </>}
      </Pad>
    </InvPage>
  );
}

// ================================================================ Purchase Orders
const blankPO = (d: InvDb): PoForm => ({ vendorId: '', prIds: [], warehouseId: mainWarehouse(d)?.id || '', paymentTerms: 'Net 30', creditDays: '30', freight: '0', remarks: '', lines: [] });
export function POView({ po, onClose }: { po: Rec; onClose: () => void }) {
  const d = useInv(); const live = byId(d.pos, po.id) || po; const grns = d.grns.filter((g) => g.poId === live.id);
  return (
    <Dialog title={`Purchase Order ${live.no}${live.revision ? ` · Rev. ${live.revision}` : ''}`} onClose={onClose} testid="po-view" width={1080}>
      <InfoBox><Cell k="Status" v={<StatusPill status={live.status} />} /><Cell k="Vendor" v={venName(d, live.vendorId)} /><Cell k="PO Date" v={fmtDate(live.date)} />
        <Cell k="PR Reference" v={live.prIds.map((x: string) => byId(d.prs, x)?.no).join(', ')} /><Cell k="RFQ Reference" v={byId(d.rfqs, live.rfqId)?.no} /><Cell k="Delivery Location" v={whName(d, live.warehouseId)} />
        <Cell k="Payment Terms" v={`${live.paymentTerms} (${live.creditDays} days)`} /><Cell k="Approved By" v={live.approvedBy} /><Cell k="Sent" v={live.sentAt ? `${fmtDate(live.sentAt)} · ${live.sentVia}` : '-'} /></InfoBox>
      <table className="evs-table"><thead><tr>{['Item', 'Qty', 'Rate', 'Disc %', 'GST %', 'Net Amount', 'Expected', 'Received', 'Pending'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{live.lines.map((l: Rec, i: number) => <tr key={i}><td>{itemName(d, l.itemId)}</td><td>{l.qty} {unitOf(d, l.itemId)}</td><td>{rs(l.rate)}</td><td>{l.discountPct}</td><td>{l.gstPct}</td><td>{rs(lineCalc(l).net)}</td><td>{fmtDate(l.expectedDate)}</td><td>{receivedFor(d, live.id, i)}</td><td>{poPending(d, live, i)}</td></tr>)}</tbody>
        <tfoot><tr><td colSpan={5} style={{ textAlign: 'right' }}>Taxable {rs(live.taxable)} · GST {rs(live.tax)} · Freight {rs(live.freight)}</td><td colSpan={4}>Total {rs(live.total)}</td></tr></tfoot></table>
      <Section title={`Receipts (${grns.length})`}><p className="evs-sub">{grns.map((g) => `${g.receiptNo}${g.grnNo ? ` / ${g.grnNo}` : ''} (${g.status})`).join(' · ') || 'Nothing received yet.'}</p></Section>
      {live.amendments?.length > 0 && <Section title="Amendments"><table className="evs-table"><tbody>{live.amendments.map((a: Rec) => <tr key={a.revision}><td>Rev. {a.revision}</td><td>{fmtDate(a.at)}</td><td>{a.by}</td><td>{a.reason}</td><td>{a.changes.join('; ') || '-'}</td><td>was {rs(a.previousTotal)}</td></tr>)}</tbody></table></Section>}
    </Dialog>
  );
}
export function PurchaseOrdersPage() {
  const d = useInv(); const mounted = useMounted(); const user = useInvUser();
  const [tab, setTab] = useState('list'); const [editId, setEditId] = useState(''); const [amend, setAmend] = useState(false); const [f, setF] = useState<PoForm | null>(null); const [errors, setErrors] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<Msg>(null); const [q, setQ] = useState(''); const [fs, setFs] = useState('Open'); const [view, setView] = useState<Rec | null>(null); const [hist, setHist] = useState<Rec | null>(null); const [act, setAct] = useState<{ k: string; po: Rec } | null>(null);
  if (!mounted) return <Loading />;
  const form = f || blankPO(d); const editing = editId ? byId(d.pos, editId) : null;
  const open = (po?: Rec, isAmend = false) => { setEditId(po?.id || ''); setAmend(isAmend); setF(po ? { vendorId: po.vendorId, prIds: po.prIds, rfqId: po.rfqId, quotationId: po.quotationId, warehouseId: po.warehouseId, paymentTerms: po.paymentTerms, creditDays: String(po.creditDays), freight: String(po.freight), remarks: po.remarks, lines: po.lines.map((l: Rec) => ({ ...l, qty: String(l.qty), rate: String(l.rate), discountPct: String(l.discountPct), gstPct: String(l.gstPct) })), ...(isAmend ? { amendReason: '' } : {}) } : blankPO(d)); setErrors({}); setMsg(null); setTab('form'); };
  const setH = (k: keyof PoForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => { const v = e.target.value; const n: any = { ...form, [k]: v }; if (k === 'vendorId') { const vv = byId(d.vendors, v); if (vv) { n.paymentTerms = vv.paymentTerms; n.creditDays = String(vv.creditDays); } } if (k === 'paymentTerms') n.creditDays = String(PAYMENT_TERMS.find(([p]) => p === v)?.[1] ?? form.creditDays); setF(n); setErrors((x) => { const m = { ...x }; delete m[k]; return m; }); };
  const setLine = (i: number, k: string, v: string) => { setF({ ...form, lines: form.lines.map((l, j) => (j === i ? { ...l, [k]: v } : l)) }); setErrors((x) => { const n = { ...x }; delete n[`l${i}`]; return n; }); };
  const togglePR = (id: string) => {
    const prIds = form.prIds.includes(id) ? form.prIds.filter((x) => x !== id) : [...form.prIds, id];
    const lines = rfqLinesFromPRs(d, prIds).map((l) => { const old = form.lines.find((x) => x.itemId === l.itemId); return old ? { ...old, qty: String(l.qty) } : { itemId: l.itemId, qty: String(l.qty), rate: String(lastRate(d, l.itemId) || ''), discountPct: '0', gstPct: String(itemOf(d, l.itemId)?.gstRate ?? 12), expectedDate: addDays(today(), 7) }; });
    setF({ ...form, prIds, lines }); setErrors((x) => { const n = { ...x }; delete n.prIds; delete n.lines; return n; });
  };
  const save = () => {
    const e = validatePO(d, form, editId || undefined); setErrors(e);
    if (Object.keys(e).length) { setMsg({ t: err1(e), bad: true }); return; }
    try { const po = savePO(form, user, editId || undefined); setMsg({ t: `PO ${po.no} ${amend ? `amended (rev. ${po.revision}) and waiting for approval again` : 'saved as draft'} · ${rs(po.total)}.` }); setTab('list'); setF(null); setEditId(''); setAmend(false); } catch (x) { setMsg({ t: errText(x), bad: true }); }
  };
  const t = docTotals(form.lines, form.freight);
  const rows = d.pos.filter((p) => match(q, p.no, venName(d, p.vendorId), ...p.prIds.map((x: string) => byId(d.prs, x)?.no)) && (fs === 'All' || (fs === 'Open' ? ['Draft', 'Approved', 'Sent to Vendor', 'Partially Received'].includes(p.status) : p.status === fs))).sort((a, b) => String(b.no).localeCompare(String(a.no)));
  const pct = (p: Rec) => { const o = p.lines.reduce((a: number, l: Rec) => a + l.qty, 0); const r = p.lines.reduce((a: number, _: Rec, i: number) => a + receivedFor(d, p.id, i), 0); return o ? Math.round((r / o) * 100) : 0; };
  return (
    <InvPage title="Purchase Orders" section="Procurement" backTo="/inventory/procurement/requisition" testid="po" tabs={[['list', `PURCHASE ORDERS (${d.pos.length})`], ['form', editing ? `${amend ? 'AMEND' : 'EDIT'} · ${editing.no}` : 'NEW DIRECT PO']]} tab={tab} onTab={(k) => (k === 'list' ? setTab('list') : open())}
      info={<><Stat label="Waiting approval" value={d.pos.filter((p) => p.status === 'Draft').length} color="#d98a3a" /><Stat label="Open with vendors" value={d.pos.filter((p) => PO_RECEIVABLE.includes(p.status)).length} color="#1e9bea" /><Stat label="Open value" value={rs(d.pos.filter((p) => ['Approved', ...PO_RECEIVABLE].includes(p.status)).reduce((a, p) => a + p.total, 0))} color="#1d7a43" /></>}>
      <Note msg={msg} testid="po" />
      {tab === 'list' && <>
        <Bar q={q} setQ={setQ} placeholder="PO no., vendor, PR no." testid="po" right={<PBtn perm="po.create" onClick={() => open()} testid="po-new"><Plus size={14} /><span>New Direct PO</span></PBtn>}>
          <select value={fs} onChange={(e) => setFs(e.target.value)} style={{ width: 160 }}>{['Open', 'Draft', 'Approved', 'Sent to Vendor', 'Partially Received', 'Fully Received', 'Closed', 'Cancelled', 'All'].map((x) => <option key={x}>{x}</option>)}</select>
        </Bar>
        <Table testid="po-table" head={['SN', 'PO No.', 'Date', 'Vendor', 'PR / RFQ', 'Delivery', 'Total', 'Received', 'Status', 'Action']} empty={!rows.length && 'No purchase order. POs are created from Quotation Comparison or as a direct PO.'}>
          {rows.map((p, i) => <tr key={p.id} data-no={p.no}><td>{i + 1}</td><td><b>{p.no}</b>{p.revision > 0 && <div className="evs-sub">Rev. {p.revision}</div>}</td><td>{fmtDate(p.date)}</td><td>{venName(d, p.vendorId)}</td>
            <td>{p.prIds.map((x: string) => byId(d.prs, x)?.no).join(', ')}<div className="evs-sub">{byId(d.rfqs, p.rfqId)?.no || 'Direct'}</div></td><td>{whName(d, p.warehouseId)}</td><td className="num">{rs(p.total)}</td><td>{pct(p)}%</td><td><StatusPill status={p.status} /></td>
            <td style={{ whiteSpace: 'nowrap' }}><span className="inline-flex items-center gap-1.5">
              <IconBtn title="View" color="#1b7fc7" onClick={() => setView(p)} testid={`po-view-${i}`}><Eye size={15} /></IconBtn>
              {p.status === 'Draft' && <IconBtn title="Edit" color="#5b4fc7" onClick={() => open(p)}><Pencil size={14} /></IconBtn>}
              {p.status === 'Draft' && <PBtn perm="po.approve" small color="#1d7a43" onClick={() => setAct({ k: 'approve', po: p })} testid={`po-approve-${i}`}><CheckCircle2 size={12} /><span>Approve</span></PBtn>}
              {p.status === 'Approved' && <PBtn perm="po.send" small onClick={() => setAct({ k: 'send', po: p })} testid={`po-send-${i}`}><Truck size={12} /><span>Send to Vendor</span></PBtn>}
              {['Approved', 'Sent to Vendor', 'Partially Received'].includes(p.status) && <PBtn perm="po.create" small color="#d98a3a" onClick={() => open(p, true)} testid={`po-amend-${i}`}><FileEdit size={12} /><span>Amend PO</span></PBtn>}
              {['Draft', 'Approved', 'Sent to Vendor'].includes(p.status) && <IconBtn title="Cancel PO" color="#c62828" onClick={() => setAct({ k: 'cancel', po: p })}><XCircle size={14} /></IconBtn>}
              {p.status === 'Partially Received' && <IconBtn title="Short-close" color="#6b7480" onClick={() => setAct({ k: 'close', po: p })}><XCircle size={14} /></IconBtn>}
              <PrintBtn onClick={() => printPO(d, p)} testid={`po-print-${i}`} /><LogBtn onClick={() => setHist(p)} />
            </span></td></tr>)}
        </Table>
      </>}
      {tab === 'form' && <Pad>
        {errors.form && <p className="evs-note bad" style={{ margin: '0 0 8px' }}>{errors.form}</p>}
        <Section title="Purchase Order Header">
          <div className="evs-grid3">
            <Fld label="PO Number"><input className="evs-ro" readOnly value={editing ? `${editing.no}${amend ? ` (rev. ${editing.revision + 1})` : ''}` : peekNo(d, 'PO')} /></Fld>
            <Fld label="PO Date"><input className="evs-ro" readOnly value={fmtDate(editing?.date || today())} /></Fld>
            <Fld label="Vendor Name" req error={errors.vendorId}><select value={form.vendorId} onChange={setH('vendorId')} disabled={!!editing} data-testid="po-vendor"><option value="">Select</option>{usableVendors(d).map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select></Fld>
            <Fld label="PR Reference" error={errors.prIds}>{editing ? <input className="evs-ro" readOnly value={form.prIds.map((x) => byId(d.prs, x)?.no).join(', ')} /> : <span className="evs-sub">Choose approved PRs below</span>}</Fld>
            <Fld label="RFQ Reference"><input className="evs-ro" readOnly value={byId(d.rfqs, form.rfqId || '')?.no || 'Direct PO'} /></Fld>
            <Fld label="Delivery Location" req error={errors.warehouseId}><select value={form.warehouseId} onChange={setH('warehouseId')} data-testid="po-wh">{activeWarehouses(d).map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select></Fld>
            <Fld label="Payment Terms" req error={errors.paymentTerms}><select value={form.paymentTerms} onChange={setH('paymentTerms')}>{PAYMENT_TERMS.map(([p]) => <option key={p}>{p}</option>)}</select></Fld>
            <Fld label="Credit Days" error={errors.creditDays}><input type="number" min={0} value={form.creditDays} onChange={setH('creditDays')} /></Fld>
            <Fld label="Freight" error={errors.freight}><input type="number" min={0} value={form.freight} onChange={setH('freight')} /></Fld>
            <Fld label={editing ? 'Remarks' : 'Reason for direct PO'} req={!editing} error={errors.remarks} wide><textarea rows={2} value={form.remarks} onChange={setH('remarks')} placeholder={editing ? '' : 'e.g. Annual rate contract with this vendor / single source'} data-testid="po-remarks" /></Fld>
            {amend && <Fld label="Amendment Reason" req error={errors.amendReason} wide><textarea rows={2} value={form.amendReason || ''} onChange={(e) => setF({ ...form, amendReason: e.target.value })} data-testid="po-amend-reason" /></Fld>}
          </div>
        </Section>
        {!editing && <Section title="Approved PRs (direct purchase without RFQ)">
          <table className="evs-table"><tbody>{freePRs(d).map((p) => <tr key={p.id}><td style={{ width: 24 }}><input type="checkbox" checked={form.prIds.includes(p.id)} onChange={() => togglePR(p.id)} data-testid={`po-pr-${p.no}`} /></td><td><b>{p.no}</b> · {p.department}</td><td>{p.lines.map((l: Rec) => `${itemName(d, l.itemId)} × ${l.qty}`).join(', ')}</td><td className="num">{rs(p.estimate)}</td></tr>)}
            {!freePRs(d).length && <tr><td className="evs-none">No approved PR is free. Normally POs come from Quotation Comparison.</td></tr>}</tbody></table>
        </Section>}
        <Section title="Item Grid">
          {errors.lines && <LineErr e={errors.lines} />}
          <table className="evs-table inv-grid" data-testid="po-grid"><thead><tr>{['Item Name', 'Quantity', 'Unit', 'Rate', 'Discount %', 'GST %', 'Tax Amount', 'Net Amount', 'Expected Delivery', ...(editing ? ['Received'] : [])].map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>{form.lines.map((l, i) => { const c = lineCalc(l); return <tr key={i} className={errors[`l${i}`] ? 'bad' : ''}><td>{itemName(d, l.itemId)}<LineErr e={errors[`l${i}`]} /></td>
              <td style={{ width: 90 }}><input type="number" min={1} value={l.qty} onChange={(e) => setLine(i, 'qty', e.target.value)} data-testid={`po-qty-${i}`} /></td><td>{unitOf(d, l.itemId)}</td>
              <td style={{ width: 100 }}><input type="number" min={0} step="0.01" value={l.rate} onChange={(e) => setLine(i, 'rate', e.target.value)} data-testid={`po-rate-${i}`} /></td>
              <td style={{ width: 70 }}><input type="number" min={0} max={100} value={l.discountPct} onChange={(e) => setLine(i, 'discountPct', e.target.value)} /></td>
              <td style={{ width: 75 }}><select value={l.gstPct} onChange={(e) => setLine(i, 'gstPct', e.target.value)}>{GST_RATES.map((g) => <option key={g} value={String(g)}>{g}%</option>)}</select></td>
              <td className="num">{rs(c.tax)}</td><td className="num">{rs(c.net)}</td><td style={{ width: 140 }}><input type="date" value={l.expectedDate} min={today()} onChange={(e) => setLine(i, 'expectedDate', e.target.value)} /></td>
              {editing && <td>{receivedFor(d, editing.id, i)}</td>}</tr>; })}
              {!form.lines.length && <tr><td colSpan={10} className="evs-none">Choose approved PRs to fill the items.</td></tr>}</tbody>
            <tfoot><tr><td colSpan={10} style={{ textAlign: 'right' }}>Gross {rs(t.gross)} · Discount {rs(t.disc)} · Taxable {rs(t.taxable)} · GST {rs(t.tax)} · Freight {rs(t.freight)} · <b>Total {rs(t.total)}</b></td></tr></tfoot></table>
        </Section>
        <Footer><Btn color="#6b7480" onClick={() => { setTab('list'); setF(null); }}><span>Cancel</span></Btn>{editing && <Btn color="#3d4a5c" onClick={() => printPO(d, editing)}><span>Print PO</span></Btn>}<PBtn perm="po.create" onClick={save} testid="po-save"><span>{amend ? 'Save Amendment' : 'Save Draft'}</span></PBtn></Footer>
      </Pad>}
      {view && <POView po={view} onClose={() => setView(null)} />}
      {hist && <LogDialog title={hist.no} log={byId(d.pos, hist.id)?.log || []} onClose={() => setHist(null)} />}
      {act?.k === 'approve' && <ActionDialog title={`Approve PO ${act.po.no}`} perm="po.approve" confirm="Approve" color="#1d7a43" onClose={() => setAct(null)} intro={<p>{venName(d, act.po.vendorId)} · <b>{rs(act.po.total)}</b> · {act.po.lines.length} item(s){act.po.revision ? ` · amendment rev. ${act.po.revision}` : ''}</p>} fields={[{ key: 'remarks', label: 'Remarks', type: 'textarea' }]} onSubmit={(v) => { approvePO(act.po.id, user, v.remarks); setAct(null); setMsg({ t: `PO ${act.po.no} approved.` }); }} />}
      {act?.k === 'send' && <ActionDialog title={`Send PO ${act.po.no} to vendor`} perm="po.send" confirm="Mark as Sent" onClose={() => setAct(null)} intro={<p>Print or email the PO to <b>{venName(d, act.po.vendorId)}</b> ({byId(d.vendors, act.po.vendorId)?.email || 'no email'}), then confirm here. <button type="button" className="evs-link" onClick={() => printPO(d, act.po)}>Print PO</button></p>} fields={[{ key: 'via', label: 'Sent via', req: true, type: 'select', options: ['Email', 'Vendor portal', 'Courier', 'By hand'] }]} onSubmit={(v) => { sendPO(act.po.id, user, v.via); setAct(null); setMsg({ t: `PO ${act.po.no} sent to the vendor. Goods can now be received against it.` }); }} />}
      {act?.k === 'cancel' && <ActionDialog title={`Cancel PO ${act.po.no}`} perm="po.approve" confirm="Cancel PO" color="#c62828" onClose={() => setAct(null)} fields={[{ key: 'reason', label: 'Reason', req: true, type: 'textarea' }]} onSubmit={(v) => { cancelPO(act.po.id, user, v.reason); setAct(null); setMsg({ t: `PO ${act.po.no} cancelled; its PRs are free again.` }); }} />}
      {act?.k === 'close' && <ActionDialog title={`Short-close PO ${act.po.no}`} perm="po.approve" confirm="Short-close" color="#6b7480" onClose={() => setAct(null)} intro={<p>The pending quantity will not be received any more.</p>} fields={[{ key: 'reason', label: 'Reason', req: true, type: 'textarea' }]} onSubmit={(v) => { shortClosePO(act.po.id, user, v.reason); setAct(null); setMsg({ t: `PO ${act.po.no} short-closed.` }); }} />}
    </InvPage>
  );
}
export { Trash2 };
