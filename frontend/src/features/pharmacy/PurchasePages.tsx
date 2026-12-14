"use client";

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ArrowRight, Ban, CheckCircle2, Download, Eye, GitBranch, Pencil, Plus, Printer, RotateCcw, Save, ShoppingCart, XCircle } from 'lucide-react';
import { useMounted } from '@/features/admin/ui';
import { useDb } from '@/data/db';
import { useInv, byId, today, addDays, type Rec } from '@/data/inventory/store';
import { itemOf } from '@/data/inventory/stock';
import { INDIAN_STATES, PAYMENT_TERMS, VENDOR_TYPES, decideVendor, emptyVendor, saveVendor, setVendorStatus, validateVendor, vendorToForm } from '@/data/inventory/masters';
import { grnValue } from '@/data/inventory/receiving';
import { receivedFor } from '@/data/inventory/procurement';
import { usePh } from '@/data/pharmacy/store';
import { grnPharmacyState, moveGrnToPharmacy, pharmacyStore, prChain, stockRows, type PurchaseLine } from '@/data/pharmacy/engine';
import { POView, PRView, printPO, printPR } from '@/features/inventory/ProcurementPages';
import {
  ActionDialog, Bar, Btn, Cell, Dialog, Fld, Footer, IconBtn, InfoBox, Loading, LogBtn, LogDialog, Note, PPBtn, PhPage, PhPill, Section, Stat, Steps, Table,
  downloadCsv, errText, fmtDate, match, rs, usePager, usePhCan, usePhUser, type Msg,
} from './ui';
import { PurchaseRequestDialog } from './PurchaseRequestDialog';

const IN_PH = 'In Pharmacy Stock';
type Stage = { k: string; st: string; n: number; note: string; done?: boolean };
/** The process of one purchase document as clickable stages: click a stage to list only the documents in it. */
function ProcessStrip({ stages, active, onPick, testid }: { stages: Stage[]; active: string; onPick: (st: string) => void; testid: string }) {
  return (
    <ol className="ph-steps ph-stages" data-testid={testid}>
      {stages.map((s, i) => <li key={s.k} className={`${active === s.st ? 'on' : ''} ${s.done ? 'done' : ''}`}>
        <button type="button" onClick={() => onPick(active === s.st ? '' : s.st)} title={active === s.st ? 'Show all' : `Show only: ${s.k}`} data-testid={`${testid}-${i}`}>
          <span className="n">{s.done ? '✓' : i + 1}</span><span><b>{s.k} <span className="ph-stage-n">{s.n}</span></b><em>{s.note}</em></span>
        </button></li>)}
    </ol>
  );
}
const prItems = (inv: any, p: Rec) => p.lines.map((l: Rec) => `${itemOf(inv, l.itemId)?.name || '-'} × ${l.qty}`).join(', ');

// ================================================================ Purchase Management
/** Each purchase stage is its own page (own menu entry); the tab strip moves between them. */
export const PURCHASE_ROUTES: Record<string, string> = { reorder: '/pharmacy/purchase', prs: '/pharmacy/purchase/requests', pos: '/pharmacy/purchase/orders', grn: '/pharmacy/purchase/receipts' };
const PURCHASE_NOTES: Record<string, string> = {
  reorder: 'Select the medicines to buy and raise a purchase request. It then goes through procurement review, quotations, PO, goods receipt, quality check and GRN in Inventory & Procurement; follow each document in Purchase Requests, Purchase Orders and Goods Receipts.',
  prs: 'A purchase request is reviewed and approved by Procurement, then quotations are taken (RFQ) or a direct PO is made. Click a stage to list only the requests in it; Next Step opens the page where that step is done.',
  pos: 'A purchase order is approved, sent to the supplier and then received against it (partly or fully). Approval and sending are done in Inventory > Purchase Orders, receiving in Inventory > Goods Receipt. Click a stage to list only those orders.',
  grn: 'Goods received are quality-checked, then a GRN posts the accepted quantity to stock. Goods bought for the Pharmacy but received into another store are moved into the Pharmacy Store automatically. Click a stage to list only those receipts.',
};
const PURCHASE_TITLES: Record<string, string> = { reorder: 'Purchase Management', prs: 'Purchase Requests', pos: 'Purchase Orders', grn: 'Goods Receipts' };

export function PurchaseManagementPage({ tab: page }: { tab?: string } = {}) {
  const db = useDb(); const inv = useInv(); const ph = usePh(); const mounted = useMounted(); const router = useRouter(); const params = useSearchParams(); const pathname = usePathname();
  // Older links (/pharmacy/purchase?tab=prs) still open the right stage.
  const [tab, setTabState] = useState(() => page || params.get('tab') || 'reorder');
  const setTab = (k: string) => { setTabState(k); if (PURCHASE_ROUTES[k]) router.push(PURCHASE_ROUTES[k]); }; const [q, setQ] = useState(''); const [st, setSt] = useState(() => params.get('stage') || '');
  const [msg, setMsg] = useState<Msg>(() => { const c = params.get('created'); return c ? { t: `Purchase request ${c} submitted for procurement review.` } : null; });
  // The submitted-request message came in the address; drop it so a refresh does not show it again.
  useEffect(() => { if (params.get('created') && typeof window !== 'undefined') window.history.replaceState(null, '', pathname); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [sel, setSel] = useState<Record<string, boolean>>({}); const [qty, setQty] = useState<Record<string, string>>({});
  const user = usePhUser(); const can = usePhCan();
  const [pr, setPr] = useState<PurchaseLine[] | null>(null); const [track, setTrack] = useState<Rec | null>(null); const [prv, setPrv] = useState<Rec | null>(null); const [pov, setPov] = useState<Rec | null>(null);
  const wh = pharmacyStore(inv)?.id || '';
  const rows = useMemo(() => stockRows(db, inv, ph).filter((r) => r.med.status !== 'Inactive' && (r.suggest > 0 || r.pendingRx > r.avail)), [db, inv, ph]);
  const prs = inv.prs.filter((p) => p.department === 'Pharmacy').sort((a, b) => String(b.no).localeCompare(String(a.no)));
  const prIds = new Set(prs.map((p) => p.id));
  const pos = inv.pos.filter((o) => o.warehouseId === wh || (o.prIds || []).some((id: string) => prIds.has(id))).sort((a, b) => String(b.no).localeCompare(String(a.no)));
  const poIds = new Set(pos.map((o) => o.id));
  const grns = inv.grns.filter((g) => g.warehouseId === wh || poIds.has(g.poId)).sort((a, b) => String(b.receiptNo).localeCompare(String(a.receiptNo)));
  const fPr = prs.filter((p) => (!st || p.status === st) && match(q, p.no, prItems(inv, p), p.justification, p.createdBy));
  const fPo = pos.filter((o) => (!st || o.status === st) && match(q, o.no, byId(inv.vendors, o.vendorId)?.name, prItems(inv, o)));
  const fGr = grns.filter((g) => (!st || (st === IN_PH ? ['In Pharmacy', 'Moved to Pharmacy'].includes(grnPharmacyState(inv, ph, g)) : g.status === st)) && match(q, g.receiptNo, g.grnNo, g.invoiceNo, byId(inv.vendors, g.vendorId)?.name));
  const p1 = usePager(fPr); const p2 = usePager(fPo); const p3 = usePager(fGr);
  if (!mounted) return <Loading />;
  const chains = prs.map((p) => prChain(inv, p));
  const stage = (k: number) => chains.filter((c) => c.stages.slice(0, k).every((s) => s.done) && !c.stages[k]?.done && !c.stages.some((s) => s.bad)).length;
  const picked = rows.filter((r) => sel[r.med.id]);
  const statuses = tab === 'prs' ? ['Draft', 'Pending Approval', 'Sent Back', 'Approved', 'RFQ Created', 'PO Created', 'Closed', 'Rejected', 'Cancelled'] : tab === 'pos' ? ['Draft', 'Approved', 'Sent to Vendor', 'Partially Received', 'Fully Received', 'Closed', 'Cancelled'] : ['Pending QC', 'Inspected', 'GRN Generated', IN_PH, 'Cancelled'];
  return (
    <PhPage title={PURCHASE_TITLES[tab] || 'Purchase Management'} section={tab === 'reorder' ? 'Purchase' : 'Purchase Management'} testid="pm" tabs={tab !== 'reorder' ? undefined : [['reorder', `REORDER & SHORTAGES (${rows.length})`], ['prs', `PURCHASE REQUESTS (${prs.length})`], ['pos', `PURCHASE ORDERS (${pos.length})`], ['grn', `GOODS RECEIPTS (${grns.length})`]]} tab={tab} onTab={(k) => { setTab(k); setSt(''); setQ(''); }}
      info={<><Stat label="Open requests" value={prs.filter((p) => !['Closed', 'Rejected', 'Cancelled'].includes(p.status)).length} color="#1e9bea" /><Stat label="Open POs" value={pos.filter((o) => ['Approved', 'Sent to Vendor', 'Partially Received'].includes(o.status)).length} color="#d98a3a" /></>}>
      <Note msg={msg} testid="pm" />
      <div style={{ padding: '8px 10px 0' }}>
        {tab === 'reorder' && <Steps steps={[
          { k: 'Purchase Request', done: false, note: `${prs.filter((p) => ['Draft', 'Sent Back'].includes(p.status)).length} draft` },
          { k: 'Procurement Review', done: false, note: `${prs.filter((p) => p.status === 'Pending Approval').length} waiting` },
          { k: 'Vendor Quotations', done: false, note: `${stage(2)} waiting` },
          { k: 'PO Approval', done: false, note: `${pos.filter((o) => o.status === 'Draft').length} waiting` },
          { k: 'Goods Receipt & QC', done: false, note: `${pos.filter((o) => ['Sent to Vendor', 'Partially Received'].includes(o.status)).length} to receive` },
          { k: 'GRN & Stock Update', done: false, note: `${grns.filter((g) => g.status === 'GRN Generated').length} GRN(s)` },
        ]} />}
        {tab === 'prs' && <ProcessStrip active={st} onPick={setSt} testid="pm-prs-stage" stages={[
          { k: 'Draft / Sent Back', st: 'Draft', n: prs.filter((p) => ['Draft', 'Sent Back'].includes(p.status)).length, note: 'to submit' },
          { k: 'Procurement Review', st: 'Pending Approval', n: prs.filter((p) => p.status === 'Pending Approval').length, note: 'waiting for approval' },
          { k: 'Approved', st: 'Approved', n: prs.filter((p) => p.status === 'Approved').length, note: 'RFQ / PO to create' },
          { k: 'Quotations (RFQ)', st: 'RFQ Created', n: prs.filter((p) => p.status === 'RFQ Created').length, note: 'quotes awaited' },
          { k: 'PO Created', st: 'PO Created', n: prs.filter((p) => p.status === 'PO Created').length, note: 'goods awaited' },
          { k: 'Closed', st: 'Closed', n: prs.filter((p) => p.status === 'Closed').length, note: 'completed', done: true },
        ]} />}
        {tab === 'pos' && <ProcessStrip active={st} onPick={setSt} testid="pm-pos-stage" stages={[
          { k: 'PO Approval', st: 'Draft', n: pos.filter((o) => o.status === 'Draft').length, note: 'draft, to approve' },
          { k: 'Approved', st: 'Approved', n: pos.filter((o) => o.status === 'Approved').length, note: 'to send to supplier' },
          { k: 'Sent to Supplier', st: 'Sent to Vendor', n: pos.filter((o) => o.status === 'Sent to Vendor').length, note: 'delivery awaited' },
          { k: 'Partially Received', st: 'Partially Received', n: pos.filter((o) => o.status === 'Partially Received').length, note: 'balance awaited' },
          { k: 'Fully Received', st: 'Fully Received', n: pos.filter((o) => o.status === 'Fully Received').length, note: 'all goods in', done: true },
          { k: 'Closed', st: 'Closed', n: pos.filter((o) => o.status === 'Closed').length, note: 'completed', done: true },
        ]} />}
        {tab === 'grn' && <ProcessStrip active={st} onPick={setSt} testid="pm-grn-stage" stages={[
          { k: 'Goods Received', st: 'Pending QC', n: grns.filter((g) => g.status === 'Pending QC').length, note: 'quality check pending' },
          { k: 'Quality Checked', st: 'Inspected', n: grns.filter((g) => g.status === 'Inspected').length, note: 'GRN to generate' },
          { k: 'GRN Generated', st: 'GRN Generated', n: grns.filter((g) => g.status === 'GRN Generated').length, note: 'posted to stock' },
          { k: 'In Pharmacy Stock', st: IN_PH, n: grns.filter((g) => ['In Pharmacy', 'Moved to Pharmacy'].includes(grnPharmacyState(inv, ph, g))).length, note: 'ready to dispense', done: true },
        ]} />}
      </div>
      {tab === 'reorder' && <>
        <div className="evs-bar"><span className="evs-sub">Medicines at or below the reorder level (after pending prescriptions and stock already on order), and medicines that open prescriptions need more of than is in stock.</span>
          <PPBtn perm="purchase.create" disabled={!picked.length} onClick={() => setPr(picked.map((r) => ({ itemId: r.item.id, qty: qty[r.med.id] || String(Math.max(r.suggest, r.pendingRx - r.avail)), estRate: '' })))} testid="pm-create"><ShoppingCart size={13} /><span>Create Purchase Request ({picked.length})</span></PPBtn></div>
        <Table testid="pm-reorder" head={['', 'Medicine', 'Available', 'Pending Rx', 'On Order', 'Central Store', 'Min / Reorder / Max', 'Level', 'Suggested Qty']} empty={!rows.length && 'Every medicine is above its reorder level. Nothing to buy.'}>
          {rows.map((r) => <tr key={r.med.id}><td style={{ width: 30 }}><input type="checkbox" checked={!!sel[r.med.id]} onChange={(e) => setSel({ ...sel, [r.med.id]: e.target.checked })} data-testid={`pm-sel-${r.item.code}`} /></td>
            <td><b>{r.med.name}</b><div className="evs-sub">{r.item.code} · {r.med.generic}</div></td><td><b>{r.avail}</b></td><td>{r.pendingRx || '-'}</td><td>{r.onOrder || '-'}</td><td>{r.central || '-'}</td>
            <td>{r.item.minStock} / {r.item.reorderLevel} / {r.item.maxStock}</td><td><PhPill status={r.pendingRx > r.avail ? 'Not Available' : r.state} /></td>
            <td style={{ width: 110 }}><input type="number" min={1} value={qty[r.med.id] ?? String(Math.max(r.suggest, r.pendingRx - r.avail))} onChange={(e) => setQty({ ...qty, [r.med.id]: e.target.value })} /></td></tr>)}
        </Table>
      </>}
      {tab !== 'reorder' && <Bar q={q} setQ={setQ} placeholder={tab === 'prs' ? 'PR no., medicine, justification' : tab === 'pos' ? 'PO no., supplier, medicine' : 'Receipt / GRN no., invoice, supplier'} testid="pm"
        right={tab === 'prs' ? <PPBtn perm="purchase.create" small onClick={() => setPr([])} testid="pm-new-pr"><Plus size={12} /><span>New Purchase Request</span></PPBtn> : undefined}>
        <select value={st} onChange={(e) => setSt(e.target.value)} data-testid="pm-status"><option value="">All statuses</option>{statuses.map((x) => <option key={x}>{x}</option>)}</select>
      </Bar>}
      {tab === 'prs' && <>
        <Table testid="pm-prs" head={['SN', 'PR No.', 'Date', 'Medicines', 'Estimate', 'Priority', 'Status', 'Procurement Stage', 'Next Step', 'Action']} empty={!fPr.length && 'No pharmacy purchase request yet.'}>
          {p1.rows.map((p, i) => { const c = prChain(inv, p); const cur = c.stages.find((s) => !s.done); return (
            <tr key={p.id}><td>{p1.offset + i + 1}</td><td><b>{p.no}</b><div className="evs-sub">{p.createdBy}</div></td><td>{fmtDate(p.date)}<div className="evs-sub">Need by {fmtDate(p.requiredDate)}</div></td><td>{prItems(inv, p)}</td><td className="num">{rs(p.estimate)}</td>
              <td><PhPill status={p.priority} /></td><td><PhPill status={p.status} /></td>
              <td>{c.stages.some((s) => s.bad) ? <b style={{ color: '#c62828' }}>Stopped</b> : c.done ? <b style={{ color: '#1d7a43' }}>Stock updated</b> : <>{cur?.k}<div className="evs-sub">{c.stages.filter((s) => s.done).length} of {c.stages.length} done</div></>}</td>
              <td>{c.next ? <Link href={c.next.href} className="ph-next" title={`Open the page where this step is done: ${c.next.label}`} data-testid={`pm-next-${i}`}>{c.next.label}<ArrowRight size={13} /></Link> : '-'}</td>
              <td><span className="inline-flex gap-1.5"><IconBtn title="Track workflow" color="#0d59a0" onClick={() => setTrack(p)} testid={`pm-track-${i}`}><GitBranch size={14} /></IconBtn><IconBtn title="View" color="#1b7fc7" onClick={() => setPrv(p)}><Eye size={15} /></IconBtn><IconBtn title="Print" color="#3d4a5c" onClick={() => printPR(inv, p)}><Printer size={14} /></IconBtn></span></td></tr>); })}
        </Table>{p1.pager}
      </>}
      {tab === 'pos' && <>
        <Table testid="pm-pos" head={['SN', 'PO No.', 'Date', 'Supplier', 'Medicines', 'Total', 'Deliver To', 'Received', 'Status', 'Action']} empty={!fPo.length && 'No purchase order for the pharmacy yet.'}>
          {p2.rows.map((o, i) => { const tot = o.lines.reduce((a: number, l: Rec) => a + l.qty, 0); const rec = o.lines.reduce((a: number, _: Rec, j: number) => a + Math.min(o.lines[j].qty, receivedFor(inv, o.id, j)), 0); return (
            <tr key={o.id}><td>{p2.offset + i + 1}</td><td><b>{o.no}</b>{o.revision ? <div className="evs-sub">rev. {o.revision}</div> : null}</td><td>{fmtDate(o.date)}</td><td>{byId(inv.vendors, o.vendorId)?.name}</td><td>{prItems(inv, o)}</td><td className="num">{rs(o.total)}</td>
              <td>{byId(inv.warehouses, o.warehouseId)?.name}{o.warehouseId !== wh && ((o.prIds || []).some((id: string) => prIds.has(id)) ? <div className="evs-sub" style={{ color: '#1d7a43' }}>Moves to Pharmacy Store after GRN</div> : <div className="evs-sub" style={{ color: '#9a5a17' }}>Transfer to pharmacy needed</div>)}</td><td>{rec} / {tot}</td><td><PhPill status={o.status} /></td>
              <td><span className="inline-flex gap-1.5"><IconBtn title="View" color="#1b7fc7" onClick={() => setPov(o)}><Eye size={15} /></IconBtn><IconBtn title="Print" color="#3d4a5c" onClick={() => printPO(inv, o)}><Printer size={14} /></IconBtn>
                {o.status === 'Draft' && <Link href="/inventory/procurement/orders" className="ph-next">Approve PO<ArrowRight size={13} /></Link>}{['Sent to Vendor', 'Partially Received'].includes(o.status) && <Link href={`/inventory/receiving/receipt?po=${o.id}`} className="ph-next">Receive Goods<ArrowRight size={13} /></Link>}</span></td></tr>); })}
        </Table>{p2.pager}
      </>}
      {tab === 'grn' && <>
        <Table testid="pm-grn" head={['SN', 'Receipt No.', 'GRN No.', 'Date', 'Supplier', 'PO', 'Invoice', 'Accepted / Rejected', 'Value', 'Received Into', 'Status', 'Pharmacy Stock', 'Action']} empty={!fGr.length && 'No goods received for the pharmacy yet.'}>
          {p3.rows.map((g, i) => <tr key={g.id}><td>{p3.offset + i + 1}</td><td><b>{g.receiptNo}</b></td><td>{g.grnNo || '-'}</td><td>{fmtDate(g.date)}</td><td>{byId(inv.vendors, g.vendorId)?.name}</td><td>{byId(inv.pos, g.poId)?.no}</td><td>{g.invoiceNo || '-'}</td>
            <td>{g.lines.reduce((a: number, l: Rec) => a + (l.acceptedQty || 0), 0)} / {g.lines.reduce((a: number, l: Rec) => a + (l.rejectedQty || 0), 0)}</td><td className="num">{rs(grnValue(g))}</td><td>{byId(inv.warehouses, g.warehouseId)?.name}</td><td><PhPill status={g.status} /></td>
            <td>{(() => { const ps = grnPharmacyState(inv, ph, g); const mv = ph.grnMoves?.[g.id]; return ps ? <><PhPill status={ps} />{mv && <div className="evs-sub">{mv.qty} unit(s) · {mv.transferNo}</div>}</> : '-'; })()}</td>
            <td>{g.status === 'Pending QC' ? <Link href={`/inventory/receiving/inspection?grn=${g.id}`} className="ph-next">Quality Check<ArrowRight size={13} /></Link> : g.status === 'Inspected' ? <Link href="/inventory/receiving/grn" className="ph-next">Generate GRN<ArrowRight size={13} /></Link> : grnPharmacyState(inv, ph, g) === 'To Move' ? <PPBtn perm="stock.transfer" small onClick={() => { try { const r = moveGrnToPharmacy(g.id, user); setMsg({ t: ` unit(s) of ${g.grnNo} moved into the Pharmacy Store (transfer ${r.transferNo}). Stock is updated.` }); } catch (e) { setMsg({ t: errText(e), bad: true }); } }} testid={`pm-move-${i}`}><span>Move to Pharmacy</span></PPBtn> : '-'}</td></tr>)}
        </Table>{p3.pager}
      </>}
      {pr && <PurchaseRequestDialog lines={pr} reason={pr.length ? 'Pharmacy stock at or below the reorder level / short for prescriptions' : ''} onClose={() => setPr(null)} onDone={(p) => { setPr(null); setSel({}); if (tab === 'prs') setMsg({ t: `Purchase request ${p.no} submitted for procurement review.` }); else router.push(`/pharmacy/purchase/requests?created=${encodeURIComponent(p.no)}`); }} />}
      {track && <TrackDialog pr={byId(inv.prs, track.id) || track} onClose={() => setTrack(null)} />}
      {prv && <PRView p={byId(inv.prs, prv.id) || prv} onClose={() => setPrv(null)} />}
      {pov && <POView po={byId(inv.pos, pov.id) || pov} onClose={() => setPov(null)} />}
      <p className="evs-sub" style={{ padding: '0 12px 12px' }}>{PURCHASE_NOTES[tab]}</p>
    </PhPage>
  );
}

function TrackDialog({ pr, onClose }: { pr: Rec; onClose: () => void }) {
  const inv = useInv(); const c = prChain(inv, pr); const [log, setLog] = useState<Rec | null>(null);
  return (
    <Dialog title={`Purchase workflow · ${pr.no}`} onClose={onClose} testid="pm-trk" width={1000}>
      <InfoBox><Cell k="Status" v={<PhPill status={pr.status} />} /><Cell k="Priority" v={pr.priority} /><Cell k="Estimate" v={rs(pr.estimate)} /><Cell k="Raised by" v={pr.createdBy} /><Cell k="Required by" v={fmtDate(pr.requiredDate)} /><Cell k="Justification" v={pr.justification} /></InfoBox>
      <Steps steps={c.stages} />
      <table className="evs-table"><thead><tr>{['Stage', 'Document', 'Status', 'Details'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>
          <tr><td>Purchase Request</td><td><b>{pr.no}</b></td><td><PhPill status={pr.status} /></td><td>{prItems(inv, pr)} <LogBtn onClick={() => setLog(pr)} /></td></tr>
          <tr><td>RFQ</td><td>{c.rfq?.no || '-'}</td><td>{c.rfq ? <PhPill status={c.rfq.status} /> : '-'}</td><td>{c.rfq ? `${c.rfq.vendorIds?.length || 0} supplier(s) invited` : c.po && !c.po.rfqId ? 'Direct PO' : '-'}</td></tr>
          {c.quotes.map((q) => <tr key={q.id}><td>Quotation</td><td>{q.no} · {q.quoteRef}</td><td><PhPill status={q.status} /></td><td>{byId(inv.vendors, q.vendorId)?.name} · valid till {fmtDate(q.validTill)}</td></tr>)}
          <tr><td>Purchase Order</td><td>{c.po?.no || '-'}</td><td>{c.po ? <PhPill status={c.po.status} /> : '-'}</td><td>{c.po ? `${byId(inv.vendors, c.po.vendorId)?.name} · ${rs(c.po.total)} · deliver to ${byId(inv.warehouses, c.po.warehouseId)?.name}${c.po.approvedBy ? ` · approved by ${c.po.approvedBy}` : ''}` : '-'}</td></tr>
          {c.grns.map((g) => <tr key={g.id}><td>Receipt / GRN</td><td>{g.receiptNo}{g.grnNo ? ` · ${g.grnNo}` : ''}</td><td><PhPill status={g.status} /></td><td>Invoice {g.invoiceNo || '-'} · accepted {g.lines.reduce((a: number, l: Rec) => a + (l.acceptedQty || 0), 0)}, rejected {g.lines.reduce((a: number, l: Rec) => a + (l.rejectedQty || 0), 0)}</td></tr>)}
        </tbody></table>
      <Footer left="">{c.next && <Link href={c.next.href} className="ecl-ibtn evs-save" data-testid="pm-trk-next"><span>{c.next.label}</span><ArrowRight size={14} /></Link>}<Btn color="#6b7480" onClick={onClose}><span>Close</span></Btn></Footer>
      {log && <LogDialog title={log.no} log={log.log || []} onClose={() => setLog(null)} />}
    </Dialog>
  );
}

// ================================================================ Supplier Management
const dlOf = (v: Rec) => (v.documents || []).find((x: Rec) => x.type === 'Drug Licence');
const dlState = (v: Rec) => { const d = dlOf(v); if (!d) return 'Missing'; if (d.validTill && d.validTill < today()) return 'Expired'; if (d.validTill && d.validTill <= addDays(today(), 60)) return 'Expiring'; return 'Valid'; };

export function SupplierManagementPage() {
  const inv = useInv(); const mounted = useMounted(); const user = usePhUser(); const can = usePhCan();
  const [q, setQ] = useState(''); const [type, setType] = useState(''); const [ap, setAp] = useState(''); const [st, setSt] = useState(''); const [dl, setDl] = useState(''); const [msg, setMsg] = useState<Msg>(null);
  const [edit, setEdit] = useState<{ id: string } | null>(null); const [view, setView] = useState<Rec | null>(null); const [act, setAct] = useState<{ k: string; v: Rec } | null>(null);
  const wh = pharmacyStore(inv)?.id || '';
  const list = inv.vendors.filter((v) => v.vendorType !== 'Service Provider' && (!type || v.vendorType === type) && (!ap || v.approval === ap) && (!st || v.status === st) && (!dl || dlState(v) === dl) && match(q, v.code, v.name, v.contactPerson, v.mobile, v.gstin, v.city, dlOf(v)?.number))
    .sort((a, b) => String(a.name).localeCompare(String(b.name)));
  const pg = usePager(list);
  if (!mounted) return <Loading />;
  const phPos = (vid: string) => inv.pos.filter((o) => o.vendorId === vid && o.warehouseId === wh && o.status !== 'Cancelled');
  const run = (f: () => void, t: string) => { f(); setAct(null); setMsg({ t }); };
  return (
    <PhPage title="Supplier Management" section="Purchase" testid="sup"
      info={<><Stat label="Approved suppliers" value={inv.vendors.filter((v) => v.approval === 'Approved' && v.status === 'Active').length} color="#1d7a43" /><Stat label="Pending approval" value={inv.vendors.filter((v) => v.approval === 'Pending Approval').length} color="#d98a3a" /><Stat label="Drug licence expired / missing" value={inv.vendors.filter((v) => v.vendorType !== 'Service Provider' && ['Expired', 'Missing'].includes(dlState(v))).length} color="#c62828" /></>}
      actions={<PPBtn perm="supplier.edit" onClick={() => setEdit({ id: '' })} testid="sup-add"><Plus size={14} /><span>Add Supplier</span></PPBtn>}>
      <Note msg={msg} testid="sup" />
      <Bar q={q} setQ={setQ} placeholder="Code, name, contact, GSTIN, licence, city" testid="sup" right={<Btn small onClick={() => downloadCsv('pharmacy-suppliers', ['Code', 'Supplier', 'Type', 'Contact', 'Mobile', 'GSTIN', 'Drug Licence', 'Valid Till', 'Terms', 'Approval', 'Status'], list.map((v) => [v.code, v.name, v.vendorType, v.contactPerson, v.mobile, v.gstin, dlOf(v)?.number || '', dlOf(v)?.validTill || '', v.paymentTerms, v.approval, v.status]))}><Download size={13} /><span>CSV</span></Btn>}>
        <select value={type} onChange={(e) => setType(e.target.value)}><option value="">All types</option>{VENDOR_TYPES.filter((t) => t !== 'Service Provider').map((t) => <option key={t}>{t}</option>)}</select>
        <select value={ap} onChange={(e) => setAp(e.target.value)} data-testid="sup-approval"><option value="">All approvals</option>{['Approved', 'Pending Approval', 'Rejected'].map((t) => <option key={t}>{t}</option>)}</select>
        <select value={st} onChange={(e) => setSt(e.target.value)}><option value="">All statuses</option><option>Active</option><option>Inactive</option></select>
        <select value={dl} onChange={(e) => setDl(e.target.value)}><option value="">Drug licence: all</option>{['Valid', 'Expiring', 'Expired', 'Missing'].map((t) => <option key={t}>{t}</option>)}</select>
      </Bar>
      <Table testid="sup-table" head={['SN', 'Code', 'Supplier', 'Type', 'Contact', 'GSTIN', 'Drug Licence', 'Terms', 'Pharmacy POs', 'Approval', 'Status', 'Action']} empty={!list.length && 'No supplier matches.'}>
        {pg.rows.map((v, i) => { const d = dlOf(v); const ps = phPos(v.id); return (
          <tr key={v.id}><td>{pg.offset + i + 1}</td><td>{v.code}</td><td><b>{v.name}</b><div className="evs-sub">{v.city}, {v.state}</div></td><td>{v.vendorType}</td><td>{v.contactPerson}<div className="evs-sub">{v.mobile}</div></td><td>{v.gstin}</td>
            <td>{d ? <>{d.number}<div className="evs-sub">till {fmtDate(d.validTill)}</div></> : '-'} <PhPill status={dlState(v)} /></td>
            <td>{v.paymentTerms}</td><td>{ps.length}<div className="evs-sub">{rs(ps.reduce((a, o) => a + o.total, 0))}</div></td><td><PhPill status={v.approval} /></td><td><PhPill status={v.status} /></td>
            <td><span className="inline-flex flex-wrap gap-1.5"><IconBtn title="View" color="#1b7fc7" onClick={() => setView(v)} testid={`sup-view-${i}`}><Eye size={15} /></IconBtn>
              <IconBtn title="Edit" color="#0d59a0" disabled={!can('supplier.edit')} onClick={() => setEdit({ id: v.id })} testid={`sup-edit-${i}`}><Pencil size={14} /></IconBtn>
              {v.approval === 'Pending Approval' && <><PPBtn perm="supplier.approve" small color="#1d7a43" onClick={() => setAct({ k: 'ok', v })} testid={`sup-approve-${i}`}><CheckCircle2 size={12} /><span>Approve</span></PPBtn><IconBtn title="Reject" color="#c62828" disabled={!can('supplier.approve')} onClick={() => setAct({ k: 'no', v })}><XCircle size={14} /></IconBtn></>}
              <IconBtn title={v.status === 'Active' ? 'Deactivate' : 'Activate'} color={v.status === 'Active' ? '#c62828' : '#1d7a43'} disabled={!can('supplier.edit')} onClick={() => setAct({ k: 'status', v })}>{v.status === 'Active' ? <Ban size={14} /> : <RotateCcw size={14} />}</IconBtn>
              <LogBtn onClick={() => setAct({ k: 'log', v })} /></span></td></tr>); })}
      </Table>
      {pg.pager}
      {edit && <SupplierForm id={edit.id} onClose={() => setEdit(null)} onSaved={(t) => { setEdit(null); setMsg({ t }); }} />}
      {view && <Dialog title={`Supplier · ${view.name}`} onClose={() => setView(null)} testid="sup-v" width={940}>
        <InfoBox><Cell k="Code" v={view.code} /><Cell k="Type" v={view.vendorType} /><Cell k="Approval" v={<PhPill status={view.approval} />} /><Cell k="Contact" v={`${view.contactPerson} · ${view.mobile}`} /><Cell k="Email" v={view.email} /><Cell k="Address" v={`${view.address}, ${view.city}, ${view.state} ${view.pincode}`} />
          <Cell k="GSTIN / PAN" v={`${view.gstin} / ${view.pan}`} /><Cell k="Bank" v={`${view.bankName} · ${view.accountNo} · ${view.ifsc}`} /><Cell k="Terms" v={`${view.paymentTerms} · ${view.creditDays} days`} /></InfoBox>
        <Section title="Documents"><table className="evs-table"><thead><tr>{['Document', 'Number', 'Valid Till', 'File'].map((h) => <th key={h}>{h}</th>)}</tr></thead><tbody>{(view.documents || []).map((x: Rec, i: number) => <tr key={i}><td>{x.type}</td><td>{x.number || '-'}</td><td>{fmtDate(x.validTill)}</td><td>{x.fileName || '-'}</td></tr>)}{!(view.documents || []).length && <tr><td colSpan={4} className="evs-none">No document.</td></tr>}</tbody></table></Section>
        <Section title="Pharmacy Purchase Orders"><table className="evs-table"><thead><tr>{['PO', 'Date', 'Total', 'Status'].map((h) => <th key={h}>{h}</th>)}</tr></thead><tbody>{phPos(view.id).map((o) => <tr key={o.id}><td>{o.no}</td><td>{fmtDate(o.date)}</td><td>{rs(o.total)}</td><td><PhPill status={o.status} /></td></tr>)}{!phPos(view.id).length && <tr><td colSpan={4} className="evs-none">No pharmacy PO yet.</td></tr>}</tbody></table></Section>
      </Dialog>}
      {act?.k === 'log' && <LogDialog title={act.v.name} log={byId(inv.vendors, act.v.id)?.log || []} onClose={() => setAct(null)} />}
      {act?.k === 'ok' && <ActionDialog title={`Approve ${act.v.name}`} confirm="Approve Supplier" color="#1d7a43" onClose={() => setAct(null)} testid="sup-okd"
        intro={<p>Check the GST certificate and a valid Drug Licence before approving. An approved supplier can receive RFQs and purchase orders.</p>} fields={[{ key: 'r', label: 'Remarks' }]}
        onSubmit={(v) => { if (['Expired', 'Missing'].includes(dlState(act.v))) throw new Error('A pharmacy supplier needs a valid Drug Licence document before approval. Edit the supplier and add it.'); run(() => decideVendor(act.v.id, true, user, v.r), `${act.v.name} approved.`); }} />}
      {act?.k === 'no' && <ActionDialog title={`Reject ${act.v.name}`} confirm="Reject" color="#c62828" onClose={() => setAct(null)} fields={[{ key: 'r', label: 'Reason', req: true, type: 'textarea' }]} onSubmit={(v) => run(() => decideVendor(act.v.id, false, user, v.r), `${act.v.name} rejected.`)} />}
      {act?.k === 'status' && <ActionDialog title={`${act.v.status === 'Active' ? 'Deactivate' : 'Activate'} ${act.v.name}`} confirm={act.v.status === 'Active' ? 'Deactivate' : 'Activate'} color={act.v.status === 'Active' ? '#c62828' : '#1d7a43'} onClose={() => setAct(null)}
        fields={[{ key: 'r', label: 'Reason', req: act.v.status === 'Active', type: 'textarea' }]} onSubmit={(v) => run(() => setVendorStatus(act.v.id, act.v.status === 'Active' ? 'Inactive' : 'Active', user, v.r), `${act.v.name} ${act.v.status === 'Active' ? 'deactivated' : 'activated'}.`)} />}
    </PhPage>
  );
}

/** Add / Edit Supplier: the inventory vendor record, with the Drug Licence and GST certificate captured as documents. */
function SupplierForm({ id, onClose, onSaved }: { id: string; onClose: () => void; onSaved: (t: string) => void }) {
  const inv = useInv(); const user = usePhUser();
  const start = () => { const v = id ? byId(inv.vendors, id) : null; const f: any = v ? vendorToForm(v) : { ...emptyVendor(), vendorType: 'Distributor' }; const d = (f.documents || []).find((x: Rec) => x.type === 'Drug Licence'); return { ...f, dlNo: d?.number || '', dlTill: d?.validTill || '' }; };
  const [f, setF] = useState<any>(start); const [errs, setErrs] = useState<Record<string, string>>({}); const [err, setErr] = useState('');
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => { setF({ ...f, [k]: e.target.value }); if (errs[k]) setErrs({ ...errs, [k]: '' }); };
  const build = () => {
    const docs = (f.documents || []).filter((x: Rec) => !['Drug Licence', 'GST Certificate'].includes(x.type));
    const old = (f.documents || []); const gst = old.find((x: Rec) => x.type === 'GST Certificate');
    if (String(f.gstin || '').trim()) docs.unshift({ type: 'GST Certificate', number: String(f.gstin).trim().toUpperCase(), validTill: '', fileName: gst?.fileName || '' });
    if (String(f.dlNo || '').trim()) docs.unshift({ type: 'Drug Licence', number: String(f.dlNo).trim().toUpperCase(), validTill: f.dlTill, fileName: old.find((x: Rec) => x.type === 'Drug Licence')?.fileName || '' });
    const { dlNo, dlTill, ...rest } = f; void dlNo; void dlTill;
    return { ...rest, documents: docs };
  };
  const save = () => {
    setErr(''); const data = build(); const e = validateVendor(inv, data, id || undefined);
    if (!String(f.dlNo || '').trim()) e.dlNo = 'Drug Licence No. is required for a pharmacy supplier';
    if (!f.dlTill) e.dlTill = 'Drug Licence validity is required'; else if (f.dlTill < today()) e.dlTill = 'This Drug Licence has expired';
    setErrs(e); if (Object.keys(e).length) { setErr(`Please correct the ${Object.keys(e).length} field(s) marked in red.`); return; }
    try { const v = saveVendor(data, user, id || undefined); onSaved(id ? `${v.name} updated${v.approval === 'Pending Approval' ? ' (sent for approval again)' : ''}.` : `${v.name} added. It can be used for purchases after approval.`); } catch (x) { setErr(errText(x)); }
  };
  const inp = (k: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => <input value={f[k] ?? ''} onChange={set(k)} data-testid={`sf-${k}`} {...props} />;
  return (
    <Dialog title={id ? `Edit Supplier · ${f.name}` : 'Add Supplier'} onClose={onClose} testid="sf" width={980}>
      {err && <p className="evs-note bad" role="alert" data-testid="sf-error">{err}</p>}
      <Section title="Supplier Details"><div className="evs-grid3">
        <Fld label="Supplier Name" req error={errs.name}>{inp('name')}</Fld>
        <Fld label="Supplier Type" req error={errs.vendorType}><select value={f.vendorType} onChange={set('vendorType')} data-testid="sf-vendorType"><option value="">Select</option>{VENDOR_TYPES.filter((t) => t !== 'Service Provider').map((t) => <option key={t}>{t}</option>)}</select></Fld>
        <Fld label="Contact Person" req error={errs.contactPerson}>{inp('contactPerson')}</Fld>
        <Fld label="Mobile Number" req error={errs.mobile}>{inp('mobile', { maxLength: 10 })}</Fld>
        <Fld label="Email" error={errs.email}>{inp('email', { type: 'email' })}</Fld>
      </div></Section>
      <Section title="Licence & Tax"><div className="evs-grid3">
        <Fld label="Drug Licence No." req error={errs.dlNo}>{inp('dlNo', { placeholder: 'e.g. MH-PZ-20-1000' })}</Fld>
        <Fld label="Licence Valid Till" req error={errs.dlTill}>{inp('dlTill', { type: 'date' })}</Fld>
        <Fld label="GSTIN" req error={errs.gstin}>{inp('gstin', { maxLength: 15 })}</Fld>
        <Fld label="PAN" req error={errs.pan}>{inp('pan', { maxLength: 10 })}</Fld>
      </div></Section>
      <Section title="Address"><div className="evs-grid3">
        <Fld label="Address" req error={errs.address} wide>{inp('address')}</Fld>
        <Fld label="City" req error={errs.city}>{inp('city')}</Fld>
        <Fld label="State" req error={errs.state}><select value={f.state} onChange={set('state')}>{INDIAN_STATES.map((s) => <option key={s}>{s}</option>)}</select></Fld>
        <Fld label="PIN Code" req error={errs.pincode}>{inp('pincode', { maxLength: 6 })}</Fld>
      </div></Section>
      <Section title="Bank & Payment Terms"><div className="evs-grid3">
        <Fld label="Bank Name" req error={errs.bankName}>{inp('bankName')}</Fld>
        <Fld label="Account Holder" req error={errs.accountHolder}>{inp('accountHolder')}</Fld>
        <Fld label="Account Number" req error={errs.accountNo}>{inp('accountNo')}</Fld>
        <Fld label="IFSC" req error={errs.ifsc}>{inp('ifsc', { maxLength: 11 })}</Fld>
        <Fld label="Payment Terms" req error={errs.paymentTerms}><select value={f.paymentTerms} onChange={(e) => setF({ ...f, paymentTerms: e.target.value, creditDays: String(PAYMENT_TERMS.find(([k]) => k === e.target.value)?.[1] ?? f.creditDays) })}>{PAYMENT_TERMS.map(([k]) => <option key={k}>{k}</option>)}</select></Fld>
        <Fld label="Credit Period (days)" req error={errs.creditDays}>{inp('creditDays', { type: 'number', min: 0 })}</Fld>
      </div></Section>
      {id && <p className="evs-sub">Changing bank or tax details sends an approved supplier back for approval.</p>}
      <Footer><Btn color="#6b7480" onClick={onClose}><span>Cancel</span></Btn><PPBtn perm="supplier.edit" onClick={save} testid="sf-save"><Save size={14} /><span>{id ? 'Update Supplier' : 'Save Supplier'}</span></PPBtn></Footer>
    </Dialog>
  );
}
