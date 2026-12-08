"use client";

import React, { useState } from 'react';
import { Download, Pencil, Printer } from 'lucide-react';
import { useMounted } from '@/features/admin/ui';
import { type Rec, addDays, byId, today, useInv } from '@/data/inventory/store';
import { DEPARTMENTS } from '@/data/inventory/masters';
import { daysLeft, isExpired, unitOf } from '@/data/inventory/stock';
import { receivedFor } from '@/data/inventory/procurement';
import { grnValue } from '@/data/inventory/receiving';
import { balanceOf } from '@/data/inventory/accounts';
import { saveAsset } from '@/data/inventory/operations';
import { ActionDialog, Bar, Btn, IconBtn, InvPage, LogBtn, LogDialog, Note, StatusPill, Table, downloadCsv, fmtDate, itemName, match, printDoc, rs, useInvUser, venName, whName, type Msg } from './ui';

const Loading = () => <div className="evs"><p className="evs-hint">Loading...</p></div>;
const monthStart = () => `${today().slice(0, 8)}01`;

/** Shared frame for a report: date range, search, CSV and print of exactly what is shown. */
function Report({ title, testid, head, rows, render, q, setQ, filters, from, to, setFrom, setTo, totals, info }: {
  title: string; testid: string; head: string[]; rows: (string | number)[][]; render?: React.ReactNode; q: string; setQ: (v: string) => void; filters?: React.ReactNode;
  from?: string; to?: string; setFrom?: (v: string) => void; setTo?: (v: string) => void; totals?: [string, string][]; info?: React.ReactNode;
}) {
  return (
    <InvPage title={title} section="Reports" testid={testid} info={info}>
      <Bar q={q} setQ={setQ} placeholder="Search" testid={testid}
        right={<><Btn small onClick={() => downloadCsv(title.toLowerCase().replace(/\W+/g, '-'), head, rows)} testid={`${testid}-csv`}><Download size={13} /><span>CSV</span></Btn>
          <Btn small color="#3d4a5c" onClick={() => printDoc({ title: title.toUpperCase(), no: from && to ? `${fmtDate(from)} - ${fmtDate(to)}` : fmtDate(today()), meta: [['Generated', fmtDate(today())], ['Rows', rows.length]], columns: head, rows, totals })}><Printer size={13} /><span>Print</span></Btn></>}>
        {setFrom && <><span>From</span><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /><span>To</span><input type="date" value={to} onChange={(e) => setTo!(e.target.value)} /></>}
        {filters}
      </Bar>
      {render ?? <Table testid={`${testid}-table`} head={head} empty={!rows.length && 'No data for this filter.'}>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</Table>}
      {totals && rows.length > 0 && <div className="flex flex-wrap justify-end gap-6" style={{ padding: '0 14px 14px', fontWeight: 700, color: '#0d3b6e' }}>{totals.map(([k, v]) => <span key={k}>{k}: {v}</span>)}</div>}
    </InvPage>
  );
}

export function PurchaseReportPage() {
  const d = useInv(); const mounted = useMounted();
  const [q, setQ] = useState(''); const [from, setFrom] = useState(addDays(today(), -90)); const [to, setTo] = useState(today()); const [ven, setVen] = useState(''); const [st, setSt] = useState('');
  if (!mounted) return <Loading />;
  const pos = d.pos.filter((p) => p.date >= from && p.date <= to && (!ven || p.vendorId === ven) && (!st || p.status === st) && match(q, p.no, venName(d, p.vendorId)));
  const rows = pos.map((p) => { const ord = p.lines.reduce((a: number, l: Rec) => a + l.qty, 0); const rec = p.lines.reduce((a: number, _l: Rec, i: number) => a + receivedFor(d, p.id, i), 0); const grnV = d.grns.filter((g) => g.poId === p.id && g.status === 'GRN Generated').reduce((a, g) => a + grnValue(g), 0); const inv = d.invoices.filter((x) => x.poId === p.id && x.status !== 'Cancelled').reduce((a, x) => a + x.totalAmount, 0);
    return [p.no, fmtDate(p.date), venName(d, p.vendorId), p.lines.length, ord, rec, p.total.toFixed(2), grnV.toFixed(2), inv.toFixed(2), p.status]; });
  return <Report title="Purchase Report" testid="rp-pur" q={q} setQ={setQ} from={from} to={to} setFrom={setFrom} setTo={setTo} head={['PO No.', 'Date', 'Vendor', 'Lines', 'Ordered Qty', 'Received Qty', 'PO Value', 'GRN Value', 'Invoiced', 'Status']} rows={rows}
    filters={<><select value={ven} onChange={(e) => setVen(e.target.value)}><option value="">All vendors</option>{d.vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select><select value={st} onChange={(e) => setSt(e.target.value)}><option value="">All statuses</option>{Array.from(new Set(d.pos.map((p) => p.status))).map((s) => <option key={s}>{s}</option>)}</select></>}
    totals={[['PO value', rs(pos.reduce((a, p) => a + p.total, 0))], ['POs', String(pos.length)]]} />;
}

export function StockReportPage() {
  const d = useInv(); const mounted = useMounted(); const [q, setQ] = useState(''); const [wh, setWh] = useState(''); const [cat, setCat] = useState('');
  if (!mounted) return <Loading />;
  const bs = d.batches.filter((b) => b.qty > 0 && (!wh || b.warehouseId === wh) && (!cat || byId(d.items, b.itemId)?.categoryId === cat) && match(q, itemName(d, b.itemId), b.batchNo));
  const rows = bs.sort((a, b) => itemName(d, a.itemId).localeCompare(itemName(d, b.itemId))).map((b) => [byId(d.items, b.itemId)?.code, itemName(d, b.itemId), byId(d.categories, byId(d.items, b.itemId)?.categoryId)?.name || '', whName(d, b.warehouseId), b.batchNo || '-', fmtDate(b.expiryDate), b.qty, unitOf(d, b.itemId), b.rate.toFixed(2), (b.qty * b.rate).toFixed(2), isExpired(b) ? 'Expired' : b.status]);
  return <Report title="Stock Report" testid="rp-stock" q={q} setQ={setQ} head={['Code', 'Item', 'Category', 'Warehouse', 'Batch', 'Expiry', 'Qty', 'Unit', 'Rate', 'Value', 'Status']} rows={rows}
    filters={<><select value={wh} onChange={(e) => setWh(e.target.value)}><option value="">All warehouses</option>{d.warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select><select value={cat} onChange={(e) => setCat(e.target.value)}><option value="">All categories</option>{d.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></>}
    totals={[['Stock value', rs(bs.reduce((a, b) => a + b.qty * b.rate, 0))]]} />;
}

export function ConsumptionReportPage() {
  const d = useInv(); const mounted = useMounted(); const [q, setQ] = useState(''); const [from, setFrom] = useState(monthStart()); const [to, setTo] = useState(today()); const [dept, setDept] = useState(''); const [by, setBy] = useState('item');
  if (!mounted) return <Loading />;
  const out = d.ledger.filter((l) => ['Stock Issue', 'Issue'].includes(l.txnType) || l.refType === 'Stock Issue').filter((l) => l.date >= from && l.date <= to && (!dept || l.department === dept));
  const back = d.ledger.filter((l) => l.refType === 'Department Return' && l.date >= from && l.date <= to && (!dept || l.department === dept));
  const key = (l: Rec) => (by === 'item' ? l.itemId : l.department || '-');
  const map = new Map<string, { qty: number; ret: number; value: number; n: Set<string> }>();
  for (const l of out) { const k = key(l); const m = map.get(k) || { qty: 0, ret: 0, value: 0, n: new Set() }; m.qty += l.qtyOut || 0; m.value += (l.qtyOut || 0) * l.rate; m.n.add(l.refNo); map.set(k, m); }
  for (const l of back) { const k = key(l); const m = map.get(k) || { qty: 0, ret: 0, value: 0, n: new Set() }; m.ret += l.qtyIn || 0; m.value -= (l.qtyIn || 0) * l.rate; map.set(k, m); }
  const rows = Array.from(map.entries()).map(([k, m]) => [by === 'item' ? itemName(d, k) : k, by === 'item' ? unitOf(d, k) : '', m.n.size, m.qty, m.ret, m.qty - m.ret, m.value.toFixed(2)]).filter((r) => match(q, r[0])).sort((a, b) => Number(b[6]) - Number(a[6]));
  return <Report title="Consumption Report" testid="rp-cons" q={q} setQ={setQ} from={from} to={to} setFrom={setFrom} setTo={setTo} head={[by === 'item' ? 'Item' : 'Department', 'Unit', 'Issue slips', 'Issued', 'Returned', 'Net consumed', 'Net value']} rows={rows}
    filters={<><select value={by} onChange={(e) => setBy(e.target.value)} data-testid="rp-cons-by"><option value="item">By item</option><option value="dept">By department</option></select><select value={dept} onChange={(e) => setDept(e.target.value)}><option value="">All departments</option>{DEPARTMENTS.map((x) => <option key={x}>{x}</option>)}</select></>}
    totals={[['Net consumption value', rs(rows.reduce((a, r) => a + Number(r[6]), 0))]]} />;
}

export function VendorReportPage() {
  const d = useInv(); const mounted = useMounted(); const [q, setQ] = useState('');
  if (!mounted) return <Loading />;
  const rows = d.vendors.filter((v) => match(q, v.name, v.code, v.gstin)).map((v) => {
    const pos = d.pos.filter((p) => p.vendorId === v.id && p.status !== 'Cancelled'); const grns = d.grns.filter((g) => g.vendorId === v.id && g.status === 'GRN Generated');
    const recv = grns.reduce((a, g) => a + g.lines.reduce((s: number, l: Rec) => s + l.receivedQty, 0), 0); const rej = grns.reduce((a, g) => a + g.lines.reduce((s: number, l: Rec) => s + l.rejectedQty, 0), 0);
    const late = grns.filter((g) => { const p = byId(d.pos, g.poId); return p?.expectedDate && g.date > p.expectedDate; }).length;
    const quotes = d.quotations.filter((x) => x.vendorId === v.id); const won = quotes.filter((x) => x.status === 'Selected').length;
    const out = d.invoices.filter((i) => i.vendorId === v.id && !['Paid', 'Cancelled'].includes(i.status)).reduce((a, i) => a + balanceOf(i), 0);
    return [v.code, v.name, v.status, pos.length, pos.reduce((a, p) => a + p.total, 0).toFixed(2), grns.length, recv ? `${((rej / recv) * 100).toFixed(1)}%` : '-', grns.length ? `${(((grns.length - late) / grns.length) * 100).toFixed(0)}%` : '-', `${won}/${quotes.length}`, out.toFixed(2)];
  });
  return <Report title="Vendor Report" testid="rp-ven" q={q} setQ={setQ} head={['Code', 'Vendor', 'Status', 'POs', 'PO Value', 'GRNs', 'Rejection %', 'On-time %', 'Quotes won', 'Outstanding']} rows={rows} />;
}

export function ExpiryReportPage() {
  const d = useInv(); const mounted = useMounted(); const [q, setQ] = useState(''); const [days, setDays] = useState('90');
  if (!mounted) return <Loading />;
  const bs = d.batches.filter((b) => b.qty > 0 && b.expiryDate && (isExpired(b) || daysLeft(b) <= Number(days)) && match(q, itemName(d, b.itemId), b.batchNo)).sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
  const rows = bs.map((b) => [itemName(d, b.itemId), b.batchNo || '-', whName(d, b.warehouseId), fmtDate(b.expiryDate), isExpired(b) ? 'Expired' : daysLeft(b), b.qty, (b.qty * b.rate).toFixed(2), b.status]);
  return <Report title="Expiry Report" testid="rp-exp" q={q} setQ={setQ} head={['Item', 'Batch', 'Warehouse', 'Expiry', 'Days left', 'Qty', 'Value', 'Stock status']} rows={rows}
    filters={<label className="inline-flex items-center gap-1">Expiring within <select value={days} onChange={(e) => setDays(e.target.value)}>{['30', '60', '90', '180', '365'].map((x) => <option key={x}>{x}</option>)}</select> days (and expired)</label>}
    totals={[['Expired value', rs(bs.filter(isExpired).reduce((a, b) => a + b.qty * b.rate, 0))], ['At-risk value', rs(bs.filter((b) => !isExpired(b)).reduce((a, b) => a + b.qty * b.rate, 0))]]} />;
}

export function AssetRegisterPage() {
  const d = useInv(); const mounted = useMounted(); const user = useInvUser();
  const [q, setQ] = useState(''); const [st, setSt] = useState(''); const [edit, setEdit] = useState<Rec | null>(null); const [hist, setHist] = useState<Rec | null>(null); const [msg, setMsg] = useState<Msg>(null);
  if (!mounted) return <Loading />;
  const list = d.assets.filter((a) => (!st || a.status === st) && match(q, a.tag, a.serialNo, itemName(d, a.itemId), a.department));
  const head = ['Asset Tag', 'Item', 'Serial No.', 'Vendor', 'GRN / PO', 'Purchase Date', 'Cost', 'Warranty Till', 'Location / Dept', 'Status'];
  const rows = list.map((a) => [a.tag, itemName(d, a.itemId), a.serialNo || '-', venName(d, a.vendorId), `${a.grnNo || ''} ${a.poNo || ''}`.trim(), fmtDate(a.purchaseDate), Number(a.cost || 0).toFixed(2), fmtDate(a.warrantyTill), a.department || whName(d, a.warehouseId), a.status]);
  return (
    <Report title="Asset Register" testid="rp-ast" q={q} setQ={setQ} head={head} rows={rows} totals={[['Assets', String(list.length)], ['Cost', rs(list.reduce((a, x) => a + Number(x.cost || 0), 0))]]}
      filters={<select value={st} onChange={(e) => setSt(e.target.value)}><option value="">All statuses</option>{['In Store', 'Allocated', 'Under Repair', 'Condemned'].map((s) => <option key={s}>{s}</option>)}</select>}
      render={<>
        <Note msg={msg} testid="rp-ast" />
        <Table testid="rp-ast-table" head={[...head, 'Action']} empty={!list.length && 'No asset. Equipment received through a GRN is registered here automatically.'}>
          {list.map((a, i) => <tr key={a.id}><td><b>{a.tag}</b></td><td>{itemName(d, a.itemId)}</td><td>{a.serialNo || <span style={{ color: '#c62828' }}>missing</span>}</td><td>{venName(d, a.vendorId)}</td><td>{a.grnNo}<div className="evs-sub">{a.poNo}</div></td><td>{fmtDate(a.purchaseDate)}</td><td>{rs(a.cost)}</td>
            <td style={{ color: a.warrantyTill && a.warrantyTill < today() ? '#c62828' : undefined }}>{fmtDate(a.warrantyTill)}</td><td>{a.department || whName(d, a.warehouseId)}</td><td><StatusPill status={a.status} /></td>
            <td><span className="inline-flex gap-1.5"><IconBtn title="Edit" color="#1b7fc7" onClick={() => setEdit(a)} testid={`rp-ast-edit-${i}`}><Pencil size={14} /></IconBtn><LogBtn onClick={() => setHist(a)} /></span></td></tr>)}
        </Table>
        {edit && <ActionDialog title={`Asset ${edit.tag}`} perm="asset.edit" confirm="Save" onClose={() => setEdit(null)} testid="rp-ast-dlg"
          fields={[{ key: 'serialNo', label: 'Serial Number', req: true, initial: edit.serialNo }, { key: 'warrantyTill', label: 'Warranty Till', type: 'date', initial: edit.warrantyTill }, { key: 'department', label: 'Department', type: 'select', options: DEPARTMENTS, initial: edit.department }, { key: 'status', label: 'Status', type: 'select', options: ['In Store', 'Allocated', 'Under Repair', 'Condemned'], initial: edit.status }]}
          onSubmit={(v) => { saveAsset(edit.id, v as any, user); setEdit(null); setMsg({ t: `Asset ${edit.tag} updated.` }); }} />}
        {hist && <LogDialog title={hist.tag} log={byId(d.assets, hist.id)?.log || []} onClose={() => setHist(null)} />}
      </>} />
  );
}
