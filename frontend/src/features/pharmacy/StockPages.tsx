"use client";

import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, Download, Eye, History, MapPin, Plus, ShieldAlert, ShieldCheck, ShoppingCart, Trash2, Truck, Undo2, XCircle } from 'lucide-react';
import { useMounted } from '@/features/admin/ui';
import { useDb } from '@/data/db';
import { useInv, byId, peekNo, today, type Rec } from '@/data/inventory/store';
import { daysLeft, isExpired, itemOf, unitOf } from '@/data/inventory/stock';
import { ADJ_REASONS, type AdjForm, decideAdjustment, dispatchTransfer, receiveTransfer, releaseQuarantine, saveAdjustment } from '@/data/inventory/operations';
import { savePurchaseReturn } from '@/data/inventory/receiving';
import { usableVendors } from '@/data/inventory/masters';
import { usePh } from '@/data/pharmacy/store';
import { CATEGORIES, SCHEDULES, mainStoreId, pharmacyStore, quarantineBatch, setBatchRack, stockRows, syncMirror, type PurchaseLine } from '@/data/pharmacy/engine';
import { ItemPicker } from '@/features/inventory/ui';
import {
  ActionDialog, Bar, Btn, Cell, Dialog, Fld, Footer, IconBtn, InfoBox, Loading, LogBtn, LogDialog, Note, PPBtn, Pad, PhPage, PhPill, Section, Stat, Table,
  dateTime, downloadCsv, errText, fmtDate, match, qtyU, rs, usePager, usePhCan, usePhUser, type Msg,
} from './ui';
import { PurchaseRequestDialog } from './PurchaseRequestDialog';

const medName = (inv: any, itemId: string) => itemOf(inv, itemId)?.name || '-';
const dl = (b: Rec) => (b.expiryDate ? daysLeft(b) : null);
const dlColor = (d: number | null) => (d === null ? undefined : d < 0 || d <= 30 ? '#c62828' : d <= 90 ? '#d98a3a' : undefined);
const DaysLeft = ({ b }: { b: Rec }) => { const d = dl(b); return <span style={{ color: dlColor(d), fontWeight: 700 }}>{d === null ? '-' : d < 0 ? `${-d} d ago` : `${d} d`}</span>; };
/** Inventory batches of medicines in the Pharmacy Store. */
function usePhBatches() {
  const inv = useInv(); const ph = usePh();
  const wh = pharmacyStore(inv)?.id || '';
  const items = useMemo(() => new Set(Object.values(ph.links)), [ph.links]);
  return { wh, batches: inv.batches.filter((b) => b.warehouseId === wh && items.has(b.itemId)) };
}
function BatchHistory({ b, onClose }: { b: Rec; onClose: () => void }) {
  const inv = useInv();
  const rows = inv.ledger.filter((l) => l.itemId === b.itemId && l.warehouseId === b.warehouseId && l.batchNo === b.batchNo).slice().reverse();
  return (
    <Dialog title={`Batch ${b.batchNo} · ${medName(inv, b.itemId)}`} onClose={onClose} testid="bh" width={920}>
      <InfoBox><Cell k="Expiry" v={fmtDate(b.expiryDate)} /><Cell k="Mfg" v={fmtDate(b.mfgDate)} /><Cell k="Quantity" v={b.qty} /><Cell k="Cost / MRP" v={`${rs(b.rate)} / ${rs(b.mrp)}`} /><Cell k="Rack" v={b.location} /><Cell k="Source" v={b.source} /></InfoBox>
      <table className="evs-table"><thead><tr>{['When', 'Transaction', 'Reference', 'In', 'Out', 'Item Balance', 'Party', 'By'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((l) => <tr key={l.id}><td>{dateTime(l.at)}</td><td>{l.txnType}</td><td>{l.refNo}</td><td style={{ color: '#1d7a43', fontWeight: 700 }}>{l.qtyIn || ''}</td><td style={{ color: '#c62828', fontWeight: 700 }}>{l.qtyOut || ''}</td><td>{l.balance}</td><td>{l.party || '-'}</td><td>{l.by}</td></tr>)}
          {!rows.length && <tr><td colSpan={8} className="evs-none">No movement.</td></tr>}</tbody></table>
    </Dialog>
  );
}

// ================================================================ Batch Management
export function BatchManagementPage() {
  const inv = useInv(); const mounted = useMounted(); const user = usePhUser(); const { batches } = usePhBatches();
  const [q, setQ] = useState(''); const [st, setSt] = useState(''); const [empty, setEmpty] = useState(false); const [msg, setMsg] = useState<Msg>(null);
  const [act, setAct] = useState<{ k: 'rack' | 'quar' | 'rel' | 'hist'; b: Rec } | null>(null);
  const status = (b: Rec) => (isExpired(b) && b.status === 'Available' ? 'Expired' : b.status);
  const list = batches.filter((b) => (empty || b.qty > 0) && (!st || status(b) === st) && match(q, medName(inv, b.itemId), b.batchNo, b.location, b.source))
    .sort((a, b) => medName(inv, a.itemId).localeCompare(medName(inv, b.itemId)) || String(a.expiryDate).localeCompare(String(b.expiryDate)));
  const pg = usePager(list);
  if (!mounted) return <Loading />;
  const live = batches.filter((b) => b.qty > 0);
  const run = (f: () => void, t: string) => { f(); setAct(null); setMsg({ t }); };
  return (
    <PhPage title="Batch Management" section="Medicines" testid="bm"
      info={<><Stat label="Batches in stock" value={live.length} color="#1e9bea" /><Stat label="Stock value" value={rs(live.reduce((a, b) => a + b.qty * b.rate, 0))} color="#1d7a43" /><Stat label="Quarantine" value={live.filter((b) => b.status === 'Quarantine').length} color="#d98a3a" /><Stat label="Expired" value={live.filter((b) => status(b) === 'Expired').length} color="#c62828" /></>}>
      <Note msg={msg} testid="bm" />
      <Bar q={q} setQ={setQ} placeholder="Medicine, batch, rack, GRN" testid="bm" right={<Btn small onClick={() => downloadCsv('pharmacy-batches', ['Medicine', 'Batch', 'Mfg', 'Expiry', 'Qty', 'Cost', 'MRP', 'Rack', 'Status', 'Source'], list.map((b) => [medName(inv, b.itemId), b.batchNo, b.mfgDate, b.expiryDate, b.qty, b.rate, b.mrp, b.location, status(b), b.source]))}><Download size={13} /><span>CSV</span></Btn>}>
        <select value={st} onChange={(e) => setSt(e.target.value)} data-testid="bm-status"><option value="">All statuses</option>{['Available', 'Quarantine', 'Expired'].map((x) => <option key={x}>{x}</option>)}</select>
        <label className="inline-flex items-center gap-1"><input type="checkbox" checked={empty} onChange={(e) => setEmpty(e.target.checked)} /> Show used-up batches</label>
      </Bar>
      <Table testid="bm-table" head={['SN', 'Medicine', 'Batch No.', 'Mfg', 'Expiry', 'Days Left', 'Qty', 'Cost', 'MRP', 'Value', 'Rack', 'Source', 'Status', 'Action']} empty={!list.length && 'No batch matches.'}>
        {pg.rows.map((b, i) => <tr key={b.id}><td>{pg.offset + i + 1}</td><td><b>{medName(inv, b.itemId)}</b></td><td>{b.batchNo || '-'}</td><td>{fmtDate(b.mfgDate)}</td><td>{fmtDate(b.expiryDate)}</td><td><DaysLeft b={b} /></td>
          <td>{qtyU(b.qty, unitOf(inv, b.itemId))}</td><td className="num">{rs(b.rate)}</td><td className="num">{rs(b.mrp)}</td><td className="num">{rs(b.qty * b.rate)}</td><td>{b.location || '-'}</td><td>{b.source}</td><td><PhPill status={status(b)} /></td>
          <td><span className="inline-flex gap-1.5"><IconBtn title="Batch history" color="#1b7fc7" onClick={() => setAct({ k: 'hist', b })}><History size={14} /></IconBtn>
            {b.qty > 0 && <IconBtn title="Change rack" color="#3d4a5c" onClick={() => setAct({ k: 'rack', b })} testid={`bm-rack-${i}`}><MapPin size={14} /></IconBtn>}
            {b.qty > 0 && b.status === 'Available' && <PPBtn perm="batch.manage" small color="#d98a3a" onClick={() => setAct({ k: 'quar', b })} testid={`bm-quar-${i}`}><ShieldAlert size={12} /><span>Quarantine</span></PPBtn>}
            {b.qty > 0 && b.status === 'Quarantine' && !isExpired(b) && <PPBtn perm="batch.manage" small color="#1d7a43" onClick={() => setAct({ k: 'rel', b })} testid={`bm-rel-${i}`}><ShieldCheck size={12} /><span>Release</span></PPBtn>}</span></td></tr>)}
      </Table>
      {pg.pager}
      {act?.k === 'hist' && <BatchHistory b={act.b} onClose={() => setAct(null)} />}
      {act?.k === 'rack' && <ActionDialog title={`Rack location · ${act.b.batchNo}`} confirm="Save" onClose={() => setAct(null)} testid="bm-rackd" fields={[{ key: 'r', label: 'Rack / Bin', req: true, initial: act.b.location || '' }]} onSubmit={(v) => run(() => setBatchRack(act.b.id, v.r, user), `Batch ${act.b.batchNo} moved to ${v.r.toUpperCase()}.`)} />}
      {act?.k === 'quar' && <ActionDialog title={`Quarantine ${medName(inv, act.b.itemId)} · ${act.b.batchNo}`} confirm="Move to Quarantine" color="#d98a3a" onClose={() => setAct(null)} testid="bm-quard"
        intro={<p>Quarantined stock cannot be dispensed until it is released after re-inspection.</p>} fields={[{ key: 'qty', label: 'Quantity', req: true, type: 'number', initial: String(act.b.qty) }, { key: 'r', label: 'Reason', req: true, type: 'select', options: ['Drug alert / recall', 'Damaged packaging', 'Storage temperature excursion', 'Quality complaint', 'Near expiry - segregated', 'Other'] }]}
        onSubmit={(v) => run(() => quarantineBatch(act.b.id, Number(v.qty), v.r, user), `${v.qty} of batch ${act.b.batchNo} moved to quarantine.`)} />}
      {act?.k === 'rel' && <ActionDialog title={`Release ${act.b.batchNo} from quarantine`} confirm="Release to Stock" color="#1d7a43" onClose={() => setAct(null)} testid="bm-reld"
        fields={[{ key: 'qty', label: 'Quantity', req: true, type: 'number', initial: String(act.b.qty) }, { key: 'r', label: 'Re-inspection result', req: true, type: 'textarea' }]}
        onSubmit={(v) => run(() => { releaseQuarantine(act.b.id, Number(v.qty), user, v.r); syncMirror(); }, `${v.qty} of batch ${act.b.batchNo} released to available stock.`)} />}
    </PhPage>
  );
}

// ================================================================ Expiry Management
export function ExpiryManagementPage() {
  const inv = useInv(); const mounted = useMounted(); const user = usePhUser(); const { wh, batches } = usePhBatches();
  const [tab, setTab] = useState('expired'); const [q, setQ] = useState(''); const [msg, setMsg] = useState<Msg>(null);
  const [act, setAct] = useState<{ k: 'quar' | 'ret' | 'off'; b: Rec } | null>(null);
  const live = batches.filter((b) => b.qty > 0);
  const bucket = (b: Rec) => { const d = dl(b); return d === null ? '' : d < 0 ? 'expired' : d <= 30 ? '30' : d <= 90 ? '90' : d <= 180 ? '180' : ''; };
  const count = (k: string) => live.filter((b) => bucket(b) === k).length;
  const list = live.filter((b) => bucket(b) === tab && match(q, medName(inv, b.itemId), b.batchNo, b.location)).sort((a, b) => String(a.expiryDate).localeCompare(String(b.expiryDate)));
  const pg = usePager(list);
  if (!mounted) return <Loading />;
  const vendorOf = (b: Rec) => inv.grns.find((g) => g.grnNo && g.grnNo === b.source)?.vendorId || '';
  const val = (k: string) => rs(live.filter((b) => bucket(b) === k).reduce((a, b) => a + b.qty * b.rate, 0));
  const run = (f: () => void, t: string) => { f(); setAct(null); setMsg({ t }); };
  return (
    <PhPage title="Expiry Management" section="Medicines" testid="ex" tabs={[['expired', `EXPIRED (${count('expired')})`], ['30', `WITHIN 30 DAYS (${count('30')})`], ['90', `31-90 DAYS (${count('90')})`], ['180', `91-180 DAYS (${count('180')})`]]} tab={tab} onTab={setTab}
      info={<><Stat label="Expired value" value={val('expired')} color="#c62828" /><Stat label="Expiring in 30 days" value={val('30')} color="#d98a3a" /><Stat label="Pending supplier returns" value={inv.purchaseReturns.filter((r) => r.warehouseId === wh && r.status === 'Pending Dispatch').length} color="#1e9bea" /></>}>
      <Note msg={msg} testid="ex" />
      <p className="evs-sub" style={{ padding: '6px 12px 0' }}>Expired batches can never be dispensed (the dispensing screen blocks them). Move them to quarantine, return them to the supplier for credit, or write them off through a stock adjustment.</p>
      <Bar q={q} setQ={setQ} placeholder="Medicine, batch, rack" testid="ex" right={<Btn small onClick={() => downloadCsv(`expiry-${tab}`, ['Medicine', 'Batch', 'Expiry', 'Days left', 'Qty', 'Value', 'Status', 'Rack'], list.map((b) => [medName(inv, b.itemId), b.batchNo, b.expiryDate, dl(b) ?? '', b.qty, (b.qty * b.rate).toFixed(2), b.status, b.location]))}><Download size={13} /><span>CSV</span></Btn>} />
      <Table testid="ex-table" head={['SN', 'Medicine', 'Batch No.', 'Expiry', 'Days Left', 'Qty', 'Value', 'Supplier', 'Rack', 'Status', 'Action']} empty={!list.length && 'No batch in this expiry window.'}>
        {pg.rows.map((b, i) => <tr key={b.id}><td>{pg.offset + i + 1}</td><td><b>{medName(inv, b.itemId)}</b></td><td>{b.batchNo}</td><td>{fmtDate(b.expiryDate)}</td><td><DaysLeft b={b} /></td><td>{b.qty}</td><td className="num">{rs(b.qty * b.rate)}</td>
          <td>{byId(inv.vendors, vendorOf(b))?.name || '-'}</td><td>{b.location || '-'}</td><td><PhPill status={isExpired(b) && b.status === 'Available' ? 'Expired' : b.status} /></td>
          <td><span className="inline-flex flex-wrap gap-1">{b.status === 'Available' && <PPBtn perm="batch.manage" small color="#d98a3a" onClick={() => setAct({ k: 'quar', b })} testid={`ex-quar-${i}`}><ShieldAlert size={12} /><span>Quarantine</span></PPBtn>}
            <PPBtn perm="supplier.return" small color="#0d59a0" onClick={() => setAct({ k: 'ret', b })} testid={`ex-ret-${i}`}><Undo2 size={12} /><span>Return</span></PPBtn>
            <PPBtn perm="adjust.create" small color="#c62828" onClick={() => setAct({ k: 'off', b })} testid={`ex-off-${i}`}><Trash2 size={12} /><span>Write off</span></PPBtn></span></td></tr>)}
      </Table>
      {pg.pager}
      {act?.k === 'quar' && <ActionDialog title={`Quarantine ${act.b.batchNo}`} confirm="Move to Quarantine" color="#d98a3a" onClose={() => setAct(null)} testid="ex-quard" fields={[{ key: 'qty', label: 'Quantity', req: true, type: 'number', initial: String(act.b.qty) }, { key: 'r', label: 'Reason', req: true, initial: isExpired(act.b) ? 'Expired - segregated' : 'Near expiry - segregated' }]}
        onSubmit={(v) => run(() => quarantineBatch(act.b.id, Number(v.qty), v.r, user), `${v.qty} of ${act.b.batchNo} moved to quarantine.`)} />}
      {act?.k === 'ret' && <ActionDialog title={`Return ${medName(inv, act.b.itemId)} · ${act.b.batchNo} to supplier`} confirm="Create Supplier Return" color="#0d59a0" onClose={() => setAct(null)} testid="ex-retd"
        intro={<p>A supplier return is created (pending dispatch). The stock leaves the pharmacy when it is dispatched in Medicine Returns &gt; Supplier Returns.</p>}
        fields={[{ key: 'v', label: 'Supplier', req: true, type: 'select', options: usableVendors(inv).map((v) => v.name), initial: byId(inv.vendors, vendorOf(act.b))?.name || '' }, { key: 'qty', label: 'Quantity', req: true, type: 'number', initial: String(act.b.qty) }, { key: 'r', label: 'Reason', req: true, initial: isExpired(act.b) ? 'Expired stock returned for credit' : 'Near-expiry stock returned for credit' }]}
        onSubmit={(v) => run(() => savePurchaseReturn({ vendorId: usableVendors(inv).find((x) => x.name === v.v)?.id || '', warehouseId: wh, reason: v.r, lines: [{ batchId: act.b.id, qty: v.qty }] }, user), 'Supplier return created. Dispatch it from Medicine Returns > Supplier Returns.')} />}
      {act?.k === 'off' && <ActionDialog title={`Write off ${act.b.batchNo}`} confirm="Submit Write-off" color="#c62828" onClose={() => setAct(null)} testid="ex-offd"
        intro={<p>A stock adjustment is raised for approval. The stock is removed only when it is approved (Stock Adjustment page).</p>}
        fields={[{ key: 'qty', label: 'Quantity', req: true, type: 'number', initial: String(act.b.qty) }, { key: 'r', label: 'Remarks', req: true, type: 'textarea', initial: `${isExpired(act.b) ? 'Expired' : 'Near-expiry'} stock to be destroyed as per policy` }]}
        onSubmit={(v) => run(() => saveAdjustment({ date: today(), warehouseId: wh, reason: isExpired(act.b) ? 'Expired - Write-off' : 'Damage / Breakage', remarks: v.r, lines: [{ mode: 'Decrease', batchId: act.b.id, itemId: act.b.itemId, batchNo: '', expiryDate: '', qty: v.qty, rate: '' }] }, user, 'Pharmacy expiry management'), 'Write-off submitted for approval in Stock Adjustment.')} />}
    </PhPage>
  );
}

// ================================================================ Stock Management
export function StockManagementPage() {
  const db = useDb(); const inv = useInv(); const ph = usePh(); const mounted = useMounted(); const user = usePhUser(); const can = usePhCan();
  const urlTab = useSearchParams().get('tab') || ''; // read with Next's hook: window.location is not updated yet on an in-app click
  const [tab, setTab] = useState(urlTab || 'summary');
  useEffect(() => { if (urlTab) setTab(urlTab); }, [urlTab]);
  const [q, setQ] = useState(''); const [lvl, setLvl] = useState(''); const [cat, setCat] = useState(''); const [sch, setSch] = useState(''); const [msg, setMsg] = useState<Msg>(null);
  const [item, setItem] = useState(''); const [type, setType] = useState(''); const [from, setFrom] = useState(''); const [to, setTo] = useState('');
  const [pr, setPr] = useState<PurchaseLine[] | null>(null); const [tf, setTf] = useState<{ itemId: string } | null>(null); const [recv, setRecv] = useState<Rec | null>(null); const [hist, setHist] = useState<Rec | null>(null);
  const wh = pharmacyStore(inv)?.id || '';
  const rows = useMemo(() => stockRows(db, inv, ph).filter((r) => r.med.status !== 'Inactive'), [db, inv, ph]);
  const list = rows.filter((r) => (!lvl || r.state === lvl) && (!cat || r.med.category === cat) && (!sch || r.meta.schedule === sch) && match(q, r.item.code, r.med.name, r.med.generic)).sort((a, b) => a.med.name.localeCompare(b.med.name));
  const itemSet = useMemo(() => new Set(Object.values(ph.links)), [ph.links]);
  const led = inv.ledger.filter((l) => l.warehouseId === wh && itemSet.has(l.itemId) && (!item || l.itemId === item) && (!type || l.txnType === type) && (!from || l.date >= from) && (!to || l.date <= to)).slice().reverse();
  const transfers = inv.transfers.filter((t) => t.toWarehouseId === wh || t.fromWarehouseId === wh).sort((a, b) => String(b.no).localeCompare(String(a.no)));
  const spg = usePager(list); const lpg = usePager(led, 25); const tpg = usePager(transfers);
  if (!mounted) return <Loading />;
  const types = Array.from(new Set(inv.ledger.filter((l) => l.warehouseId === wh).map((l) => l.txnType))).sort();
  return (
    <PhPage title="Stock Management" section="Stock" testid="sm" tabs={[['summary', 'STOCK SUMMARY'], ['ledger', 'STOCK MOVEMENT HISTORY'], ['transfer', `TRANSFERS (${transfers.filter((t) => t.status === 'In Transit').length} IN TRANSIT)`]]} tab={tab} onTab={setTab}
      info={<><Stat label="Stock value" value={rs(rows.reduce((a, r) => a + r.value, 0))} color="#1d7a43" /><Stat label="Out / below minimum" value={rows.filter((r) => ['Out of Stock', 'Below Minimum'].includes(r.state)).length} color="#c62828" /><Stat label="At reorder" value={rows.filter((r) => r.state === 'Reorder').length} color="#d98a3a" /></>}>
      <Note msg={msg} testid="sm" />
      {tab === 'summary' && <>
        <Bar q={q} setQ={setQ} placeholder="Code, medicine, generic" testid="sm" right={<><PPBtn perm="purchase.create" small color="#d98a3a" disabled={!rows.some((r) => r.suggest > 0)} onClick={() => setPr(rows.filter((r) => r.suggest > 0).map((r) => ({ itemId: r.item.id, qty: String(r.suggest), estRate: '' })))} testid="sm-pr"><ShoppingCart size={12} /><span>PR for all low stock</span></PPBtn>
          <Btn small onClick={() => downloadCsv('pharmacy-stock', ['Code', 'Medicine', 'Available', 'Pending Rx', 'Quarantine', 'Expired', 'Central Store', 'On Order', 'Min', 'Reorder', 'Max', 'Level', 'Value'], list.map((r) => [r.item.code, r.med.name, r.avail, r.pendingRx, r.quarantine, r.expired, r.central, r.onOrder, r.item.minStock, r.item.reorderLevel, r.item.maxStock, r.state, r.value]))}><Download size={13} /><span>CSV</span></Btn></>}>
          <select value={lvl} onChange={(e) => setLvl(e.target.value)} data-testid="sm-level"><option value="">All stock levels</option>{['OK', 'Reorder', 'Below Minimum', 'Out of Stock', 'Over Maximum'].map((x) => <option key={x}>{x}</option>)}</select>
          <select value={cat} onChange={(e) => setCat(e.target.value)}><option value="">All categories</option>{CATEGORIES.map((x) => <option key={x}>{x}</option>)}</select>
          <select value={sch} onChange={(e) => setSch(e.target.value)}><option value="">All schedules</option>{SCHEDULES.map((x) => <option key={x}>{x}</option>)}</select>
        </Bar>
        <Table testid="sm-table" head={['SN', 'Code', 'Medicine', 'Available', 'Pending Rx', 'Quarantine', 'Expired', 'Central Store', 'On Order', 'Min / Reorder / Max', 'Level', 'Value', 'Action']} empty={!list.length && 'No medicine matches.'}>
          {spg.rows.map((r, i) => <tr key={r.med.id}><td>{spg.offset + i + 1}</td><td>{r.item.code}</td><td><b>{r.med.name}</b><div className="evs-sub">{r.med.generic}</div></td><td><b>{r.avail}</b></td><td>{r.pendingRx || '-'}</td>
            <td style={{ color: r.quarantine ? '#d98a3a' : undefined }}>{r.quarantine || '-'}</td><td style={{ color: r.expired ? '#c62828' : undefined }}>{r.expired || '-'}</td><td>{r.central || '-'}</td><td>{r.onOrder || '-'}</td>
            <td>{r.item.minStock} / {r.item.reorderLevel} / {r.item.maxStock}</td><td><PhPill status={r.state} /></td><td className="num">{rs(r.value)}</td>
            <td><span className="inline-flex flex-wrap gap-1">{r.suggest > 0 && <PPBtn perm="purchase.create" small color="#d98a3a" onClick={() => setPr([{ itemId: r.item.id, qty: String(r.suggest), estRate: '' }])} testid={`sm-pr-${i}`}><ShoppingCart size={12} /><span>PR</span></PPBtn>}
              {r.central > 0 && r.avail < r.item.maxStock && <PPBtn perm="stock.transfer" small color="#0d59a0" onClick={() => setTf({ itemId: r.item.id })} testid={`sm-tf-${i}`}><Truck size={12} /><span>From Central</span></PPBtn>}</span></td></tr>)}
        </Table>
        {spg.pager}
      </>}
      {tab === 'ledger' && <>
        <div className="evs-bar" style={{ flexWrap: 'wrap', gap: 8 }} data-testid="sml-bar"><span className="flex flex-wrap items-center gap-2">
          <ItemPicker d={inv} value={item} onChange={setItem} onlyIds={Array.from(itemSet)} width={240} testid="sml-item" />{item && <IconBtn title="Clear" color="#c62828" onClick={() => setItem('')}><XCircle size={14} /></IconBtn>}
          <select value={type} onChange={(e) => setType(e.target.value)} data-testid="sml-type"><option value="">All transactions</option>{types.map((t) => <option key={t}>{t}</option>)}</select>
          <label className="inline-flex items-center gap-1 text-xs">From <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} title="From" /></label><label className="inline-flex items-center gap-1 text-xs">To<input type="date" value={to} onChange={(e) => setTo(e.target.value)} title="To" /></label>
        </span><span className="flex items-center gap-2"><Btn small onClick={() => downloadCsv('pharmacy-stock-ledger', ['Date', 'Transaction', 'Reference', 'Medicine', 'Batch', 'Expiry', 'In', 'Out', 'Balance', 'Party', 'By'], led.map((l) => [l.date, l.txnType, l.refNo, medName(inv, l.itemId), l.batchNo, l.expiryDate, l.qtyIn, l.qtyOut, l.balance, l.party, l.by]))}><Download size={13} /><span>CSV</span></Btn></span></div>
        <Table testid="sml-table" head={['Date', 'Transaction', 'Reference', 'Medicine', 'Batch / Expiry', 'In', 'Out', 'Balance', 'Party', 'By']} empty={!led.length && 'No stock movement for this filter.'}>
          {lpg.rows.map((l) => <tr key={l.id}><td style={{ whiteSpace: 'nowrap' }}>{dateTime(l.at)}</td><td>{l.txnType}</td><td><b>{l.refNo}</b><div className="evs-sub">{l.refType}</div></td><td>{medName(inv, l.itemId)}</td><td>{l.batchNo || '-'}<div className="evs-sub">{fmtDate(l.expiryDate)}</div></td>
            <td style={{ color: '#1d7a43', fontWeight: 700 }}>{l.qtyIn || ''}</td><td style={{ color: '#c62828', fontWeight: 700 }}>{l.qtyOut || ''}</td><td><b>{l.balance}</b></td><td>{l.party || '-'}</td><td>{l.by}<div className="evs-sub">{l.role}</div></td></tr>)}
        </Table>
        {lpg.pager}
      </>}
      {tab === 'transfer' && <>
        <div className="evs-bar"><span className="evs-sub">Stock moved between the Central Warehouse and the Pharmacy Store. Goods received from a PO into the Central Warehouse reach the pharmacy through a transfer.</span><PPBtn perm="stock.transfer" small onClick={() => setTf({ itemId: '' })} testid="sm-new-tf"><Plus size={12} /><span>Transfer from Central Store</span></PPBtn></div>
        <Table testid="smt-table" head={['SN', 'Transfer No.', 'Date', 'From', 'To', 'Items', 'Value', 'Status', 'Received', 'Action']} empty={!transfers.length && 'No transfer yet.'}>
          {tpg.rows.map((t, i) => <tr key={t.id}><td>{tpg.offset + i + 1}</td><td><b>{t.no}</b></td><td>{fmtDate(t.date)}</td><td>{byId(inv.warehouses, t.fromWarehouseId)?.name}</td><td>{byId(inv.warehouses, t.toWarehouseId)?.name}</td>
            <td>{t.lines.map((l: Rec) => `${medName(inv, l.itemId)} × ${l.qty}`).join(', ')}</td><td className="num">{rs(t.value)}</td><td><PhPill status={t.status} /></td><td>{t.receivedBy ? `${t.receivedBy} · ${fmtDate(t.receivedAt)}` : '-'}</td>
            <td><span className="inline-flex gap-1.5">{t.status === 'In Transit' && t.toWarehouseId === wh && <PPBtn perm="stock.transfer" small color="#1d7a43" onClick={() => setRecv(t)} testid={`smt-recv-${i}`}><CheckCircle2 size={12} /><span>Receive</span></PPBtn>}<LogBtn onClick={() => setHist(t)} /></span></td></tr>)}
        </Table>
        {tpg.pager}
      </>}
      {pr && <PurchaseRequestDialog lines={pr} reason="Pharmacy stock at or below the reorder level" onClose={() => setPr(null)} onDone={(p) => { setPr(null); setMsg({ t: `Purchase request ${p.no} submitted for procurement review. Track it in Purchase Management.` }); }} />}
      {tf && <TransferDialog itemId={tf.itemId} onClose={() => setTf(null)} onDone={(t) => { setTf(null); setTab('transfer'); setMsg({ t: `Transfer ${t} dispatched from the Central Store. Receive it here when the goods reach the pharmacy.` }); }} />}
      {recv && <ActionDialog title={`Receive ${recv.no} at the Pharmacy Store`} confirm="Receive" color="#1d7a43" onClose={() => setRecv(null)} testid="smt-recvd" fields={[{ key: 'by', label: 'Received By', req: true, initial: user.name }]}
        onSubmit={(v) => { if (!can('stock.transfer')) throw new Error('Your role cannot receive transfers'); receiveTransfer(recv.id, user, v.by); syncMirror(); setRecv(null); setMsg({ t: `${recv.no} received. Stock added to the Pharmacy Store.` }); }} />}
      {hist && <LogDialog title={hist.no} log={byId(inv.transfers, hist.id)?.log || []} onClose={() => setHist(null)} />}
    </PhPage>
  );
}

/** Move stock from the Central Warehouse to the Pharmacy Store (FEFO batches of the central store). */
function TransferDialog({ itemId, onClose, onDone }: { itemId: string; onClose: () => void; onDone: (no: string) => void }) {
  const inv = useInv(); const ph = usePh(); const user = usePhUser();
  const wh = pharmacyStore(inv)?.id || ''; const main = mainStoreId(inv);
  const [lines, setLines] = useState([{ itemId, batchId: '', qty: '' }]); const [remarks, setRemarks] = useState('Pharmacy replenishment'); const [err, setErr] = useState('');
  const items = Array.from(new Set(Object.values(ph.links)));
  const bs = (id: string) => inv.batches.filter((b) => b.itemId === id && b.warehouseId === main && b.status === 'Available' && b.qty > 0 && !isExpired(b)).sort((a, b) => String(a.expiryDate).localeCompare(String(b.expiryDate)));
  const set = (i: number, p: any) => setLines(lines.map((l, j) => (j === i ? { ...l, ...p } : l)));
  const go = () => { setErr(''); try { const f = { date: today(), fromWarehouseId: main, toWarehouseId: wh, remarks, lines: lines.map((l) => ({ ...l, batchId: l.batchId || bs(l.itemId)[0]?.id || '' })) }; const t = dispatchTransfer(f, user); onDone(t.no); } catch (e) { setErr(errText(e)); } };
  return (
    <Dialog title="Transfer from Central Store to Pharmacy" onClose={onClose} testid="tfd" width={900}>
      {err && <p className="evs-note bad" role="alert">{err}</p>}
      <div className="evs-grid3"><Fld label="Transfer No."><input className="evs-ro" readOnly value={peekNo(inv, 'ST')} /></Fld><Fld label="From"><input className="evs-ro" readOnly value={byId(inv.warehouses, main)?.name || '-'} /></Fld><Fld label="To"><input className="evs-ro" readOnly value={byId(inv.warehouses, wh)?.name || '-'} /></Fld><Fld label="Remarks" wide><input value={remarks} onChange={(e) => setRemarks(e.target.value)} /></Fld></div>
      <Section title="Medicines" right={<Btn small onClick={() => setLines([...lines, { itemId: '', batchId: '', qty: '' }])}><Plus size={13} /><span>Add</span></Btn>}>
        <table className="evs-table inv-grid"><thead><tr>{['Medicine', 'Central Batch (FEFO)', 'Available', 'Qty', ''].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{lines.map((l, i) => { const list = bs(l.itemId); const b = byId(inv.batches, l.batchId) || list[0]; return (
            <tr key={i}><td><ItemPicker d={inv} value={l.itemId} onChange={(v) => set(i, { itemId: v, batchId: '' })} onlyIds={items.filter((id) => bs(id).length)} width={260} testid={`tfd-item-${i}`} /></td>
              <td><select value={l.batchId} onChange={(e) => set(i, { batchId: e.target.value })}><option value="">{list.length ? `Auto: ${list[0].batchNo}` : 'No stock in Central Store'}</option>{list.map((x) => <option key={x.id} value={x.id}>{x.batchNo} · exp {fmtDate(x.expiryDate)} · {x.qty}</option>)}</select></td>
              <td>{b ? b.qty : '-'}</td><td style={{ width: 90 }}><input type="number" min={1} value={l.qty} onChange={(e) => set(i, { qty: e.target.value })} data-testid={`tfd-qty-${i}`} /></td>
              <td style={{ width: 36 }}><IconBtn title="Remove" color="#c62828" disabled={lines.length === 1} onClick={() => setLines(lines.filter((_, j) => j !== i))}><Trash2 size={13} /></IconBtn></td></tr>); })}</tbody></table>
      </Section>
      <Footer><Btn color="#6b7480" onClick={onClose}><span>Cancel</span></Btn><PPBtn perm="stock.transfer" onClick={go} testid="tfd-save"><Truck size={13} /><span>Dispatch Transfer</span></PPBtn></Footer>
    </Dialog>
  );
}

// ================================================================ Stock Adjustment
export function StockAdjustmentPage() {
  const inv = useInv(); const mounted = useMounted(); const user = usePhUser(); const { wh, batches } = usePhBatches(); const ph = usePh();
  const empty = (): AdjForm => ({ date: today(), warehouseId: wh, reason: '', remarks: '', lines: [{ mode: 'Decrease', batchId: '', itemId: '', batchNo: '', expiryDate: '', qty: '', rate: '' }] });
  const [tab, setTab] = useState('list'); const [f, setF] = useState<AdjForm>(empty); const [msg, setMsg] = useState<Msg>(null); const [act, setAct] = useState<{ k: string; a: Rec } | null>(null);
  const [hist, setHist] = useState<Rec | null>(null); const [view, setView] = useState<Rec | null>(null); const [st, setSt] = useState(''); const [q, setQ] = useState('');
  const rows = inv.adjustments.filter((a) => a.warehouseId === wh && (!st || a.status === st) && match(q, a.no, a.reason, a.remarks, a.createdBy, a.lines.map((l: Rec) => medName(inv, l.itemId)).join(' '))).sort((a, b) => String(b.no).localeCompare(String(a.no)));
  const pg = usePager(rows);
  if (!mounted) return <Loading />;
  const setLine = (i: number, p: any) => setF({ ...f, lines: f.lines.map((l, j) => (j === i ? { ...l, ...p } : l)) as AdjForm['lines'] });
  const save = () => { try { const a = saveAdjustment({ ...f, warehouseId: wh }, user, 'Pharmacy'); setMsg({ t: `Adjustment ${a.no} raised for ${rs(a.value)}. Stock changes only after approval.` }); setF(empty()); setTab('list'); } catch (x) { setMsg({ t: errText(x), bad: true }); } };
  const live = batches.filter((b) => b.qty > 0);
  return (
    <PhPage title="Stock Adjustment" section="Stock" testid="sa" tabs={[['list', `ADJUSTMENTS (${inv.adjustments.filter((a) => a.warehouseId === wh).length})`], ['form', 'NEW ADJUSTMENT']]} tab={tab} onTab={setTab}
      info={<Stat label="Pending approval" value={inv.adjustments.filter((a) => a.warehouseId === wh && a.status === 'Pending Approval').length} color="#d98a3a" />}>
      <Note msg={msg} testid="sa" />
      {tab === 'list' && <>
        <Bar q={q} setQ={setQ} placeholder="Adj. no., reason, medicine, user" testid="sa"><select value={st} onChange={(e) => setSt(e.target.value)} data-testid="sa-status"><option value="">All statuses</option>{['Pending Approval', 'Approved', 'Rejected'].map((x) => <option key={x}>{x}</option>)}</select></Bar>
        <Table testid="sa-table" head={['SN', 'Adj. No.', 'Date', 'Reason', 'Lines', 'Value', 'Raised By', 'Status', 'Action']} empty={!rows.length && 'No adjustment for the pharmacy yet.'}>
          {pg.rows.map((a, i) => <tr key={a.id}><td>{pg.offset + i + 1}</td><td><b>{a.no}</b>{a.source && <div className="evs-sub">{a.source}</div>}</td><td>{fmtDate(a.date)}</td><td>{a.reason}<div className="evs-sub">{a.remarks}</div></td>
            <td>{a.lines.map((l: Rec) => `${l.mode === 'Increase' ? '+' : '-'}${l.qty} ${medName(inv, l.itemId)} (${l.batchNo || '-'})`).join(', ')}</td><td className="num" style={{ color: a.value < 0 ? '#c62828' : '#1d7a43' }}>{rs(a.value)}</td><td>{a.createdBy}</td><td><PhPill status={a.status} /></td>
            <td><span className="inline-flex gap-1.5"><IconBtn title="View" color="#1b7fc7" onClick={() => setView(a)}><Eye size={15} /></IconBtn>
              {a.status === 'Pending Approval' && <><PPBtn perm="adjust.approve" small color="#1d7a43" onClick={() => setAct({ k: 'ok', a })} testid={`sa-approve-${i}`}><span>Approve</span></PPBtn><PPBtn perm="adjust.approve" small color="#c62828" onClick={() => setAct({ k: 'no', a })} testid={`sa-reject-${i}`}><span>Reject</span></PPBtn></>}
              <LogBtn onClick={() => setHist(a)} /></span></td></tr>)}
        </Table>
        {pg.pager}
      </>}
      {tab === 'form' && <Pad>
        <Section title="Adjustment Details">
          <div className="evs-grid3">
            <Fld label="Adjustment No."><input className="evs-ro" readOnly value={peekNo(inv, 'ADJ', f.date)} /></Fld>
            <Fld label="Date" req><input type="date" value={f.date} max={today()} onChange={(e) => setF({ ...f, date: e.target.value })} /></Fld>
            <Fld label="Store"><input className="evs-ro" readOnly value={pharmacyStore(inv)?.name || '-'} /></Fld>
            <Fld label="Reason" req><select value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} data-testid="sa-reason"><option value="">Select</option>{ADJ_REASONS.map((r) => <option key={r}>{r}</option>)}</select></Fld>
            <Fld label="Remarks" req wide><input value={f.remarks} onChange={(e) => setF({ ...f, remarks: e.target.value })} placeholder="What happened, who found it, where the goods are now" data-testid="sa-remarks" /></Fld>
          </div>
        </Section>
        <Section title="Lines" right={<Btn small onClick={() => setF({ ...f, lines: [...f.lines, { mode: 'Decrease', batchId: '', itemId: '', batchNo: '', expiryDate: '', qty: '', rate: '' }] })}><Plus size={13} /><span>Add line</span></Btn>}>
          <table className="evs-table inv-grid"><thead><tr>{['Type', 'Batch / New Medicine', 'New Batch No.', 'Expiry', 'Unit Cost', 'Qty', ''].map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>{f.lines.map((l, i) => { const nb = l.mode === 'Increase' && (l as any)._k !== 'old' && !l.batchId; return (
              <tr key={i}><td style={{ width: 110 }}><select value={l.mode} onChange={(e) => setLine(i, { mode: e.target.value, batchId: '', itemId: '', _k: '' })} data-testid={`sa-mode-${i}`}><option>Decrease</option><option>Increase</option></select></td>
                <td>{l.mode === 'Increase' && <select value={(l as any)._k === 'old' || l.batchId ? 'old' : 'new'} onChange={(e) => setLine(i, { batchId: '', itemId: '', _k: e.target.value })} style={{ marginBottom: 3 }}><option value="new">New batch</option><option value="old">Existing batch</option></select>}
                  {!nb ? <select value={l.batchId} onChange={(e) => setLine(i, { batchId: e.target.value })} data-testid={`sa-batch-${i}`}><option value="">Select batch</option>{live.map((b) => <option key={b.id} value={b.id}>{medName(inv, b.itemId)} · {b.batchNo || '-'} · {isExpired(b) ? 'Expired' : b.status} · {b.qty}</option>)}</select>
                    : <ItemPicker d={inv} value={l.itemId} onChange={(v) => setLine(i, { itemId: v })} onlyIds={Object.values(ph.links)} width={240} testid={`sa-item-${i}`} />}</td>
                <td style={{ width: 110 }}>{nb ? <input value={l.batchNo} onChange={(e) => setLine(i, { batchNo: e.target.value.toUpperCase() })} placeholder="Required" /> : '-'}</td>
                <td style={{ width: 130 }}>{nb ? <input type="date" value={l.expiryDate} onChange={(e) => setLine(i, { expiryDate: e.target.value })} /> : fmtDate(byId(inv.batches, l.batchId)?.expiryDate)}</td>
                <td style={{ width: 100 }}>{nb ? <input type="number" min={0} value={l.rate} onChange={(e) => setLine(i, { rate: e.target.value })} /> : rs(byId(inv.batches, l.batchId)?.rate)}</td>
                <td style={{ width: 90 }}><input type="number" min={1} value={l.qty} onChange={(e) => setLine(i, { qty: e.target.value })} data-testid={`sa-qty-${i}`} /></td>
                <td style={{ width: 36 }}><IconBtn title="Remove" color="#c62828" disabled={f.lines.length === 1} onClick={() => setF({ ...f, lines: f.lines.filter((_, j) => j !== i) })}><Trash2 size={13} /></IconBtn></td></tr>); })}</tbody></table>
        </Section>
        <Footer><Btn color="#6b7480" onClick={() => setF(empty())}><span>Clear</span></Btn><PPBtn perm="adjust.create" onClick={save} testid="sa-save"><span>Submit for Approval</span></PPBtn></Footer>
      </Pad>}
      {view && <Dialog title={`Adjustment ${view.no}`} onClose={() => setView(null)} width={860} testid="sa-view">
        <InfoBox><Cell k="Status" v={<PhPill status={view.status} />} /><Cell k="Reason" v={view.reason} /><Cell k="Raised by" v={view.createdBy} /><Cell k="Decided by" v={view.decidedBy} /><Cell k="Value" v={rs(view.value)} /><Cell k="Remarks" v={view.remarks} /></InfoBox>
        <table className="evs-table"><thead><tr>{['Type', 'Medicine', 'Batch', 'Expiry', 'Qty', 'Rate', 'Value'].map((h) => <th key={h}>{h}</th>)}</tr></thead><tbody>{view.lines.map((l: Rec, i: number) => <tr key={i}><td>{l.mode}</td><td>{medName(inv, l.itemId)}</td><td>{l.batchNo || '-'}</td><td>{fmtDate(l.expiryDate)}</td><td>{l.qty}</td><td>{rs(l.rate)}</td><td>{rs(l.qty * l.rate)}</td></tr>)}</tbody></table>
      </Dialog>}
      {hist && <LogDialog title={hist.no} log={byId(inv.adjustments, hist.id)?.log || []} onClose={() => setHist(null)} />}
      {act && <ActionDialog title={`${act.k === 'ok' ? 'Approve' : 'Reject'} ${act.a.no}`} confirm={act.k === 'ok' ? 'Approve & Post' : 'Reject'} color={act.k === 'ok' ? '#1d7a43' : '#c62828'} onClose={() => setAct(null)} testid="sa-act"
        intro={act.k === 'ok' ? <p>Posting changes the stock by {rs(act.a.value)} and writes it to the stock ledger.</p> : undefined} fields={[{ key: 'r', label: 'Remarks', req: act.k !== 'ok', type: 'textarea' }]}
        onSubmit={(v) => { decideAdjustment(act.a.id, act.k === 'ok', user, v.r); syncMirror(); setAct(null); setMsg({ t: `${act.a.no} ${act.k === 'ok' ? 'approved and posted' : 'rejected'}.` }); }} />}
    </PhPage>
  );
}
