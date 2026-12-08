"use client";

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Download, Eye, Plus, ShieldCheck, Trash2, Truck, XCircle } from 'lucide-react';
import { useMounted } from '@/features/admin/ui';
import { type Rec, byId, peekNo, today, useInv } from '@/data/inventory/store';
import { activeWarehouses, DEPARTMENTS } from '@/data/inventory/masters';
import { STATE_COLOR, activeItems, daysLeft, heldQty, isExpired, itemOf, needsBatch, onHand, reservedQty, expiredQty, stockState, unitOf } from '@/data/inventory/stock';
import {
  ADJ_REASONS, RETURN_CONDITIONS, type AdjForm, cancelTransfer, decideAdjustment, decideCount, decideDeptReturn, dispatchTransfer, receiveTransfer, releaseQuarantine, returnedQty, saveAdjustment, saveCount, saveDeptReturn, startCount,
} from '@/data/inventory/operations';
import {
  ActionDialog, Bar, Btn, Cell, Dialog, Fld, Footer, IconBtn, InfoBox, InvPage, ItemPicker, LogBtn, LogDialog, Note, PBtn, Pad, PrintBtn, Section, Stat, StatusPill, Table,
  dateTime, downloadCsv, errText, fmtDate, itemName, match, printDoc, qtyU, rs, useInvUser, whName, type Msg,
} from './ui';

const Loading = () => <div className="evs"><p className="evs-hint">Loading...</p></div>;
const WhSelect = ({ value, onChange, all, testid }: { value: string; onChange: (v: string) => void; all?: string; testid?: string }) => {
  const d = useInv();
  return <select value={value} onChange={(e) => onChange(e.target.value)} data-testid={testid}>{all !== undefined && <option value="">{all}</option>}{activeWarehouses(d).map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select>;
};

// ================================================================ Stock Overview
export function StockOverviewPage() {
  const d = useInv(); const mounted = useMounted();
  const [wh, setWh] = useState(''); const [cat, setCat] = useState(''); const [state, setState] = useState(''); const [q, setQ] = useState(''); const [view, setView] = useState<Rec | null>(null);
  const rows = useMemo(() => activeItems(d).map((it) => {
    const avail = onHand(d, it.id, wh || undefined); const quar = heldQty(d, it.id, wh || undefined, 'Quarantine'); const exp = expiredQty(d, it.id, wh || undefined);
    const res = wh ? reservedQty(d, it.id, wh) : activeWarehouses(d).reduce((a, w) => a + reservedQty(d, it.id, w.id), 0);
    const value = d.batches.filter((b) => b.itemId === it.id && (!wh || b.warehouseId === wh) && b.qty > 0).reduce((a, b) => a + b.qty * b.rate, 0);
    return { it, avail, quar, exp, res, free: Math.max(0, avail - res), value, st: stockState(it, avail) };
  }), [d, wh]);
  if (!mounted) return <Loading />;
  const list = rows.filter((r) => (!cat || r.it.categoryId === cat) && (!state || r.st === state) && match(q, r.it.code, r.it.name, r.it.genericName, r.it.barcode));
  const total = list.reduce((a, r) => a + r.value, 0);
  return (
    <InvPage title="Stock Overview" section="Inventory Management" testid="so"
      info={<><Stat label="Stock value" value={rs(total)} color="#1d7a43" /><Stat label="Below minimum / out" value={rows.filter((r) => ['Out of Stock', 'Below Minimum'].includes(r.st)).length} color="#c62828" /><Stat label="At reorder" value={rows.filter((r) => r.st === 'Reorder').length} color="#d98a3a" /></>}>
      <Bar q={q} setQ={setQ} placeholder="Code, name, generic, barcode" testid="so"
        right={<Btn small onClick={() => downloadCsv('stock-overview', ['Code', 'Item', 'Unit', 'Available', 'Reserved', 'Free', 'Quarantine', 'Expired', 'Min', 'Reorder', 'Max', 'Status', 'Value'], list.map((r) => [r.it.code, r.it.name, unitOf(d, r.it.id), r.avail, r.res, r.free, r.quar, r.exp, r.it.minStock, r.it.reorderLevel, r.it.maxStock, r.st, r.value.toFixed(2)]))}><Download size={13} /><span>CSV</span></Btn>}>
        <WhSelect value={wh} onChange={setWh} all="All warehouses" testid="so-wh" />
        <select value={cat} onChange={(e) => setCat(e.target.value)}><option value="">All categories</option>{d.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <select value={state} onChange={(e) => setState(e.target.value)} data-testid="so-state"><option value="">All stock levels</option>{Object.keys(STATE_COLOR).map((s) => <option key={s}>{s}</option>)}</select>
      </Bar>
      <Table testid="so-table" head={['SN', 'Code', 'Item', 'Category', 'Available', 'Reserved', 'Free', 'Quarantine', 'Expired', 'Min / Reorder / Max', 'Level', 'Value', 'Action']} empty={!list.length && 'No item matches.'}>
        {list.map((r, i) => <tr key={r.it.id}><td>{i + 1}</td><td>{r.it.code}</td><td><b>{r.it.name}</b><div className="evs-sub">{r.it.itemType}</div></td><td>{byId(d.categories, r.it.categoryId)?.name}</td>
          <td><b>{qtyU(r.avail, unitOf(d, r.it.id))}</b></td><td>{r.res || '-'}</td><td>{r.free}</td><td style={{ color: r.quar ? '#d98a3a' : undefined }}>{r.quar || '-'}</td><td style={{ color: r.exp ? '#c62828' : undefined }}>{r.exp || '-'}</td>
          <td>{r.it.minStock ?? '-'} / {r.it.reorderLevel ?? '-'} / {r.it.maxStock ?? '-'}</td><td><span style={{ color: STATE_COLOR[r.st], fontWeight: 700 }}>{r.st}</span></td><td className="num">{rs(r.value)}</td>
          <td><span className="inline-flex gap-1.5"><IconBtn title="Batches" color="#1b7fc7" onClick={() => setView(r.it)}><Eye size={15} /></IconBtn>
            {['Out of Stock', 'Below Minimum', 'Reorder'].includes(r.st) && <Link href="/inventory/procurement/requisition" className="evs-link" style={{ fontSize: 11 }}>Raise PR</Link>}</span></td></tr>)}
      </Table>
      {view && <Dialog title={`${view.name} · batches`} onClose={() => setView(null)} testid="so-view" width={900}>
        <table className="evs-table"><thead><tr>{['Warehouse', 'Batch', 'Expiry', 'Days left', 'Qty', 'Rate', 'Location', 'Status', 'Source'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{d.batches.filter((b) => b.itemId === view.id && b.qty > 0).map((b) => <tr key={b.id}><td>{whName(d, b.warehouseId)}</td><td>{b.batchNo || '-'}</td><td>{fmtDate(b.expiryDate)}</td><td>{b.expiryDate ? daysLeft(b) : '-'}</td><td>{b.qty}</td><td>{rs(b.rate)}</td><td>{b.location || '-'}</td><td><StatusPill status={isExpired(b) ? 'Expired' : b.status} /></td><td>{b.source}</td></tr>)}</tbody></table>
        <Footer left={<Link className="evs-link" href={`/inventory/stock/ledger?item=${view.id}`}>Open stock ledger</Link>}><Btn color="#6b7480" onClick={() => setView(null)}><span>Close</span></Btn></Footer>
      </Dialog>}
    </InvPage>
  );
}

// ================================================================ Stock Ledger
export function StockLedgerPage() {
  const d = useInv(); const mounted = useMounted();
  const [item, setItem] = useState(() => (typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('item') || '' : ''));
  const [wh, setWh] = useState(''); const [type, setType] = useState(''); const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [q, setQ] = useState('');
  if (!mounted) return <Loading />;
  const types = Array.from(new Set(d.ledger.map((l) => l.txnType))).sort();
  const list = d.ledger.filter((l) => (!item || l.itemId === item) && (!wh || l.warehouseId === wh) && (!type || l.txnType === type) && (!from || l.date >= from) && (!to || l.date <= to) && match(q, l.refNo, l.batchNo, l.party, l.department, l.by, l.remarks)).slice().reverse();
  const tin = list.reduce((a, l) => a + (l.qtyIn || 0), 0); const tout = list.reduce((a, l) => a + (l.qtyOut || 0), 0);
  return (
    <InvPage title="Stock Ledger" section="Inventory Management" testid="sl" info={<><Stat label="Entries" value={list.length} color="#1e9bea" /><Stat label="Qty in" value={tin} color="#1d7a43" /><Stat label="Qty out" value={tout} color="#c62828" /></>}>
      <Bar q={q} setQ={setQ} placeholder="Reference, batch, party, user" testid="sl"
        right={<Btn small onClick={() => downloadCsv('stock-ledger', ['Date', 'Type', 'Ref', 'Item', 'Warehouse', 'Batch', 'Expiry', 'In', 'Out', 'Balance', 'Rate', 'Value', 'Status', 'Party', 'By', 'Remarks'], list.map((l) => [l.date, l.txnType, l.refNo, itemName(d, l.itemId), whName(d, l.warehouseId), l.batchNo, l.expiryDate, l.qtyIn, l.qtyOut, l.balance, l.rate, l.value, l.stockStatus, l.party, l.by, l.remarks]))}><Download size={13} /><span>CSV</span></Btn>}>
        <ItemPicker d={d} value={item} onChange={setItem} width={240} testid="sl-item" />{item && <IconBtn title="Clear item" color="#c62828" onClick={() => setItem('')}><XCircle size={14} /></IconBtn>}
        <WhSelect value={wh} onChange={setWh} all="All warehouses" />
        <select value={type} onChange={(e) => setType(e.target.value)} data-testid="sl-type"><option value="">All transactions</option>{types.map((t) => <option key={t}>{t}</option>)}</select>
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} title="From" /><input type="date" value={to} onChange={(e) => setTo(e.target.value)} title="To" />
      </Bar>
      <Table testid="sl-table" head={['Date', 'Transaction', 'Reference', 'Item', 'Warehouse', 'Batch / Expiry', 'In', 'Out', 'Balance', 'Rate', 'Value', 'Party / Dept', 'By']} empty={!list.length && 'No ledger entry for this filter.'}>
        {list.slice(0, 500).map((l) => <tr key={l.id}><td style={{ whiteSpace: 'nowrap' }}>{fmtDate(l.date)}<div className="evs-sub">{dateTime(l.at).split(',')[1]}</div></td><td>{l.txnType}{l.stockStatus === 'Quarantine' && <div className="evs-sub" style={{ color: '#d98a3a' }}>quarantine</div>}</td><td><b>{l.refNo}</b><div className="evs-sub">{l.refType}</div></td>
          <td>{itemName(d, l.itemId)}</td><td>{whName(d, l.warehouseId)}</td><td>{l.batchNo || '-'}<div className="evs-sub">{fmtDate(l.expiryDate)}</div></td>
          <td style={{ color: '#1d7a43', fontWeight: 700 }}>{l.qtyIn || ''}</td><td style={{ color: '#c62828', fontWeight: 700 }}>{l.qtyOut || ''}</td><td><b>{l.balance}</b></td><td>{rs(l.rate)}</td><td className="num">{rs(l.value)}</td>
          <td>{l.party || '-'}{l.department && l.department !== l.party && <div className="evs-sub">{l.department}</div>}</td><td>{l.by}<div className="evs-sub">{l.role}</div></td></tr>)}
      </Table>
      {list.length > 500 && <p className="evs-hint">Showing the latest 500 entries. Narrow the filter or download the CSV for all.</p>}
    </InvPage>
  );
}

// ================================================================ Batch & Expiry
export function BatchExpiryPage() {
  const d = useInv(); const mounted = useMounted(); const user = useInvUser();
  const [tab, setTab] = useState('near'); const [wh, setWh] = useState(''); const [q, setQ] = useState(''); const [days, setDays] = useState('90'); const [msg, setMsg] = useState<Msg>(null); const [rel, setRel] = useState<Rec | null>(null);
  if (!mounted) return <Loading />;
  const base = d.batches.filter((b) => b.qty > 0 && (!wh || b.warehouseId === wh) && match(q, b.batchNo, itemName(d, b.itemId)));
  const near = base.filter((b) => b.status === 'Available' && !isExpired(b) && b.expiryDate && daysLeft(b) <= Number(days || 90));
  const expired = base.filter((b) => isExpired(b));
  const quar = base.filter((b) => b.status === 'Quarantine' && !isExpired(b));
  const list = tab === 'near' ? near : tab === 'expired' ? expired : tab === 'quar' ? quar : base;
  const sorted = [...list].sort((a, b) => String(a.expiryDate || '9999').localeCompare(String(b.expiryDate || '9999')));
  return (
    <InvPage title="Batch & Expiry" section="Inventory Management" testid="be" tabs={[['near', `NEAR EXPIRY (${near.length})`], ['expired', `EXPIRED (${expired.length})`], ['quar', `QUARANTINE (${quar.length})`], ['all', `ALL BATCHES (${base.length})`]]} tab={tab} onTab={setTab}
      info={<><Stat label="Expired value" value={rs(expired.reduce((a, b) => a + b.qty * b.rate, 0))} color="#c62828" /><Stat label="Near-expiry value" value={rs(near.reduce((a, b) => a + b.qty * b.rate, 0))} color="#d98a3a" /></>}>
      <Note msg={msg} testid="be" />
      <Bar q={q} setQ={setQ} placeholder="Item or batch" testid="be">
        <WhSelect value={wh} onChange={setWh} all="All warehouses" />
        {tab === 'near' && <label className="inline-flex items-center gap-1">Within <select value={days} onChange={(e) => setDays(e.target.value)}>{['30', '60', '90', '180'].map((x) => <option key={x}>{x}</option>)}</select> days</label>}
      </Bar>
      <Table testid="be-table" head={['SN', 'Item', 'Batch', 'Warehouse', 'Mfg', 'Expiry', 'Days left', 'Qty', 'Value', 'Status', 'Action']} empty={!sorted.length && 'No batch in this list.'}>
        {sorted.map((b, i) => { const dl = b.expiryDate ? daysLeft(b) : null; return <tr key={b.id}><td>{i + 1}</td><td><b>{itemName(d, b.itemId)}</b></td><td>{b.batchNo || '-'}</td><td>{whName(d, b.warehouseId)}<div className="evs-sub">{b.location}</div></td><td>{fmtDate(b.mfgDate)}</td><td>{fmtDate(b.expiryDate)}</td>
          <td style={{ color: dl === null ? undefined : dl < 0 ? '#c62828' : dl <= 30 ? '#c62828' : dl <= 90 ? '#d98a3a' : undefined, fontWeight: 700 }}>{dl === null ? '-' : dl < 0 ? `${-dl} days ago` : dl}</td><td>{qtyU(b.qty, unitOf(d, b.itemId))}</td><td className="num">{rs(b.qty * b.rate)}</td><td><StatusPill status={isExpired(b) ? 'Expired' : b.status} /></td>
          <td><span className="inline-flex gap-1.5">
            {b.status === 'Quarantine' && !isExpired(b) && <PBtn perm="batch.manage" small color="#1d7a43" onClick={() => setRel(b)} testid={`be-release-${i}`}><ShieldCheck size={12} /><span>Release</span></PBtn>}
            {(isExpired(b) || b.status === 'Quarantine' || tab === 'near') && <Link href="/inventory/receiving/returns" className="evs-link" style={{ fontSize: 11 }}>Return to vendor</Link>}
            {(isExpired(b) || b.status === 'Quarantine') && <Link href={`/inventory/stock/adjustment?batch=${b.id}`} className="evs-link" style={{ fontSize: 11, color: '#c62828' }}>Write off</Link>}
          </span></td></tr>; })}
      </Table>
      {rel && <ActionDialog title={`Release ${itemName(d, rel.itemId)} · ${rel.batchNo || '-'}`} perm="batch.manage" confirm="Release to stock" color="#1d7a43" onClose={() => setRel(null)} testid="be-rel"
        intro={<p>{rel.qty} in quarantine. Released stock becomes available for issue.</p>} fields={[{ key: 'qty', label: 'Quantity', req: true, type: 'number', initial: String(rel.qty) }, { key: 'remarks', label: 'Re-inspection result', req: true, type: 'textarea' }]}
        onSubmit={(v) => { releaseQuarantine(rel.id, Number(v.qty), user, v.remarks); setRel(null); setMsg({ t: 'Quarantine stock released to available stock.' }); }} />}
    </InvPage>
  );
}

// ================================================================ Stock Transfer
export function TransferPage() {
  const d = useInv(); const mounted = useMounted(); const user = useInvUser();
  const empty = () => ({ date: today(), fromWarehouseId: '', toWarehouseId: '', remarks: '', lines: [{ itemId: '', batchId: '', qty: '' }] });
  const [tab, setTab] = useState('list'); const [f, setF] = useState(empty); const [msg, setMsg] = useState<Msg>(null); const [act, setAct] = useState<{ k: string; t: Rec } | null>(null); const [hist, setHist] = useState<Rec | null>(null); const [q, setQ] = useState('');
  if (!mounted) return <Loading />;
  const setLine = (i: number, p: any) => setF({ ...f, lines: f.lines.map((l, j) => (j === i ? { ...l, ...p } : l)) });
  const save = () => { try { const t = dispatchTransfer(f, user); setMsg({ t: `Transfer ${t.no} dispatched · stock is in transit until ${whName(d, t.toWarehouseId)} receives it.` }); setF(empty()); setTab('list'); } catch (x) { setMsg({ t: errText(x), bad: true }); } };
  const rows = d.transfers.filter((t) => match(q, t.no, whName(d, t.fromWarehouseId), whName(d, t.toWarehouseId))).sort((a, b) => String(b.no).localeCompare(String(a.no)));
  return (
    <InvPage title="Stock Transfer" section="Inventory Management" testid="st" tabs={[['list', `TRANSFERS (${d.transfers.length})`], ['form', 'NEW TRANSFER']]} tab={tab} onTab={setTab}
      info={<Stat label="In transit" value={d.transfers.filter((t) => t.status === 'In Transit').length} color="#1e9bea" />}>
      <Note msg={msg} testid="st" />
      {tab === 'list' && <>
        <Bar q={q} setQ={setQ} placeholder="Transfer no., warehouse" testid="st" />
        <Table testid="st-table" head={['SN', 'Transfer No.', 'Date', 'From', 'To', 'Items', 'Value', 'Status', 'Received', 'Action']} empty={!rows.length && 'No transfer yet.'}>
          {rows.map((t, i) => <tr key={t.id}><td>{i + 1}</td><td><b>{t.no}</b></td><td>{fmtDate(t.date)}</td><td>{whName(d, t.fromWarehouseId)}</td><td>{whName(d, t.toWarehouseId)}</td><td>{t.lines.map((l: Rec) => `${itemName(d, l.itemId)} × ${l.qty}`).join(', ')}</td><td className="num">{rs(t.value)}</td><td><StatusPill status={t.status} /></td><td>{t.receivedBy ? `${t.receivedBy} · ${fmtDate(t.receivedAt)}` : '-'}</td>
            <td><span className="inline-flex gap-1.5">{t.status === 'In Transit' && <><PBtn perm="transfer.manage" small color="#1d7a43" onClick={() => setAct({ k: 'recv', t })} testid={`st-recv-${i}`}><CheckCircle2 size={12} /><span>Receive</span></PBtn><IconBtn title="Cancel" color="#c62828" onClick={() => setAct({ k: 'cancel', t })}><XCircle size={14} /></IconBtn></>}
              <PrintBtn onClick={() => printDoc({ title: 'STOCK TRANSFER NOTE', no: t.no, status: t.status, meta: [['Date', fmtDate(t.date)], ['From', whName(d, t.fromWarehouseId)], ['To', whName(d, t.toWarehouseId)], ['Dispatched by', t.dispatchedBy], ['Received by', t.receivedBy], ['Remarks', t.remarks]], columns: ['#', 'Item', 'Batch', 'Expiry', 'Qty', 'Rate', 'Value'], rows: t.lines.map((l: Rec, j: number) => [j + 1, itemName(d, l.itemId), l.batchNo || '-', fmtDate(l.expiryDate), l.qty, rs(l.rate), rs(l.qty * l.rate)]), totals: [['Total', rs(t.value)]], signs: ['Dispatched by', 'Carried by', 'Received by'] })} />
              <LogBtn onClick={() => setHist(t)} /></span></td></tr>)}
        </Table>
      </>}
      {tab === 'form' && <Pad>
        <Section title="Transfer Details">
          <div className="evs-grid3">
            <Fld label="Transfer Number"><input className="evs-ro" readOnly value={peekNo(d, 'ST', f.date)} /></Fld>
            <Fld label="Transfer Date" req><input type="date" value={f.date} max={today()} onChange={(e) => setF({ ...f, date: e.target.value })} /></Fld>
            <span />
            <Fld label="From Warehouse" req><WhSelect value={f.fromWarehouseId} onChange={(v) => setF({ ...f, fromWarehouseId: v, lines: [{ itemId: '', batchId: '', qty: '' }] })} all="Select" testid="st-from" /></Fld>
            <Fld label="To Warehouse" req><WhSelect value={f.toWarehouseId} onChange={(v) => setF({ ...f, toWarehouseId: v })} all="Select" testid="st-to" /></Fld>
            <Fld label="Remarks"><input value={f.remarks} onChange={(e) => setF({ ...f, remarks: e.target.value })} /></Fld>
          </div>
        </Section>
        <Section title="Items" right={<Btn small onClick={() => setF({ ...f, lines: [...f.lines, { itemId: '', batchId: '', qty: '' }] })}><Plus size={13} /><span>Add item</span></Btn>}>
          <table className="evs-table inv-grid"><thead><tr>{['Item', 'Batch (FEFO order)', 'Available', 'Transfer Qty', ''].map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>{f.lines.map((l, i) => { const bs = d.batches.filter((b) => b.itemId === l.itemId && b.warehouseId === f.fromWarehouseId && b.status === 'Available' && b.qty > 0 && !isExpired(b)).sort((a, b) => String(a.expiryDate || '9999').localeCompare(String(b.expiryDate || '9999'))); const b = byId(d.batches, l.batchId); return (
              <tr key={i}><td><ItemPicker d={d} value={l.itemId} onChange={(v) => { const first = d.batches.filter((x) => x.itemId === v && x.warehouseId === f.fromWarehouseId && x.status === 'Available' && x.qty > 0 && !isExpired(x)).sort((a, c) => String(a.expiryDate || '9999').localeCompare(String(c.expiryDate || '9999')))[0]; setLine(i, { itemId: v, batchId: first?.id || '' }); }} testid={`st-item-${i}`} onlyIds={Array.from(new Set(d.batches.filter((x) => x.warehouseId === f.fromWarehouseId && x.qty > 0 && x.status === 'Available').map((x) => x.itemId)))} /></td>
                <td><select value={l.batchId} onChange={(e) => setLine(i, { batchId: e.target.value })} data-testid={`st-batch-${i}`}><option value="">{bs.length ? 'Select batch' : 'No usable stock'}</option>{bs.map((x) => <option key={x.id} value={x.id}>{x.batchNo || '-'} · exp {fmtDate(x.expiryDate)} · {x.qty}</option>)}</select></td>
                <td>{b ? b.qty : '-'}</td><td style={{ width: 110 }}><input type="number" min={1} max={b?.qty} value={l.qty} onChange={(e) => setLine(i, { qty: e.target.value })} data-testid={`st-qty-${i}`} /></td>
                <td style={{ width: 40 }}><IconBtn title="Remove" color="#c62828" disabled={f.lines.length === 1} onClick={() => setF({ ...f, lines: f.lines.filter((_, j) => j !== i) })}><Trash2 size={13} /></IconBtn></td></tr>); })}</tbody></table>
          <p className="evs-sub" style={{ marginTop: 4 }}>Reserved stock in the source warehouse is not blocked here; check Stock Availability before moving stock that departments are waiting for.</p>
        </Section>
        <Footer><Btn color="#6b7480" onClick={() => setF(empty())}><span>Clear</span></Btn><PBtn perm="transfer.manage" onClick={save} testid="st-save"><Truck size={13} /><span>Dispatch Transfer</span></PBtn></Footer>
      </Pad>}
      {hist && <LogDialog title={hist.no} log={byId(d.transfers, hist.id)?.log || []} onClose={() => setHist(null)} />}
      {act?.k === 'recv' && <ActionDialog title={`Receive ${act.t.no} at ${whName(d, act.t.toWarehouseId)}`} perm="transfer.manage" confirm="Receive" color="#1d7a43" onClose={() => setAct(null)} fields={[{ key: 'by', label: 'Received By', req: true, initial: user.name }]} onSubmit={(v) => { receiveTransfer(act.t.id, user, v.by); setAct(null); setMsg({ t: `${act.t.no} received. Stock added to ${whName(d, act.t.toWarehouseId)}.` }); }} />}
      {act?.k === 'cancel' && <ActionDialog title={`Cancel ${act.t.no}`} perm="transfer.manage" confirm="Cancel Transfer" color="#c62828" onClose={() => setAct(null)} intro={<p>The stock goes back to {whName(d, act.t.fromWarehouseId)}.</p>} fields={[{ key: 'r', label: 'Reason', req: true, type: 'textarea' }]} onSubmit={(v) => { cancelTransfer(act.t.id, user, v.r); setAct(null); setMsg({ t: `${act.t.no} cancelled.` }); }} />}
    </InvPage>
  );
}

// ================================================================ Stock Adjustment
export function AdjustmentPage() {
  const d = useInv(); const mounted = useMounted(); const user = useInvUser();
  const empty = (): AdjForm => ({ date: today(), warehouseId: '', reason: '', remarks: '', lines: [{ mode: 'Decrease', batchId: '', itemId: '', batchNo: '', expiryDate: '', qty: '', rate: '' }] });
  const [tab, setTab] = useState('list'); const [f, setF] = useState<AdjForm>(empty); const [msg, setMsg] = useState<Msg>(null); const [act, setAct] = useState<{ k: string; a: Rec } | null>(null); const [hist, setHist] = useState<Rec | null>(null); const [view, setView] = useState<Rec | null>(null);
  const [init, setInit] = useState(false);
  if (!mounted) return <Loading />;
  if (!init) { setInit(true); const bid = new URLSearchParams(window.location.search).get('batch'); const b = bid && byId(d.batches, bid); if (b) { setF({ ...empty(), warehouseId: b.warehouseId, reason: isExpired(b) ? 'Expired - Write-off' : 'Damage / Breakage', lines: [{ mode: 'Decrease', batchId: b.id, itemId: b.itemId, batchNo: '', expiryDate: '', qty: String(b.qty), rate: '' }] }); setTab('form'); } }
  const setLine = (i: number, p: any) => setF({ ...f, lines: f.lines.map((l, j) => (j === i ? { ...l, ...p } : l)) as AdjForm['lines'] });
  const save = () => { try { const a = saveAdjustment(f, user); setMsg({ t: `Adjustment ${a.no} raised · ${rs(a.value)}. Stock changes only when it is approved.` }); setF(empty()); setTab('list'); } catch (x) { setMsg({ t: errText(x), bad: true }); } };
  const rows = [...d.adjustments].sort((a, b) => String(b.no).localeCompare(String(a.no)));
  const whBatches = d.batches.filter((b) => b.warehouseId === f.warehouseId && b.qty > 0);
  return (
    <InvPage title="Stock Adjustment" section="Inventory Management" testid="adj" tabs={[['list', `ADJUSTMENTS (${d.adjustments.length})`], ['form', 'NEW ADJUSTMENT']]} tab={tab} onTab={setTab}
      info={<Stat label="Pending approval" value={d.adjustments.filter((a) => a.status === 'Pending Approval').length} color="#d98a3a" />}>
      <Note msg={msg} testid="adj" />
      {tab === 'list' && <Table testid="adj-table" head={['SN', 'Adj. No.', 'Date', 'Warehouse', 'Reason', 'Lines', 'Value', 'Raised By', 'Status', 'Action']} empty={!rows.length && 'No adjustment yet.'}>
        {rows.map((a, i) => <tr key={a.id}><td>{i + 1}</td><td><b>{a.no}</b>{a.source && <div className="evs-sub">{a.source}</div>}</td><td>{fmtDate(a.date)}</td><td>{whName(d, a.warehouseId)}</td><td>{a.reason}<div className="evs-sub">{a.remarks}</div></td>
          <td>{a.lines.map((l: Rec) => `${l.mode === 'Increase' ? '+' : '-'}${l.qty} ${itemName(d, l.itemId)}`).join(', ')}</td><td className="num" style={{ color: a.value < 0 ? '#c62828' : '#1d7a43' }}>{rs(a.value)}</td><td>{a.createdBy}</td><td><StatusPill status={a.status} /></td>
          <td><span className="inline-flex gap-1.5"><IconBtn title="View" color="#1b7fc7" onClick={() => setView(a)}><Eye size={15} /></IconBtn>{a.status === 'Pending Approval' && <><PBtn perm="adjust.approve" small color="#1d7a43" onClick={() => setAct({ k: 'ok', a })} testid={`adj-approve-${i}`}><span>Approve</span></PBtn><PBtn perm="adjust.approve" small color="#c62828" onClick={() => setAct({ k: 'no', a })}><span>Reject</span></PBtn></>}<LogBtn onClick={() => setHist(a)} /></span></td></tr>)}
      </Table>}
      {tab === 'form' && <Pad>
        <Section title="Adjustment Details">
          <div className="evs-grid3">
            <Fld label="Adjustment Number"><input className="evs-ro" readOnly value={peekNo(d, 'ADJ', f.date)} /></Fld>
            <Fld label="Date" req><input type="date" value={f.date} max={today()} onChange={(e) => setF({ ...f, date: e.target.value })} /></Fld>
            <Fld label="Warehouse" req><WhSelect value={f.warehouseId} onChange={(v) => setF({ ...empty(), date: f.date, reason: f.reason, remarks: f.remarks, warehouseId: v })} all="Select" testid="adj-wh" /></Fld>
            <Fld label="Reason" req><select value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} data-testid="adj-reason"><option value="">Select</option>{ADJ_REASONS.map((r) => <option key={r}>{r}</option>)}</select></Fld>
            <Fld label="Remarks" req wide><input value={f.remarks} onChange={(e) => setF({ ...f, remarks: e.target.value })} placeholder="What happened, who found it, where the goods are now" data-testid="adj-remarks" /></Fld>
          </div>
        </Section>
        <Section title="Lines" right={<Btn small onClick={() => setF({ ...f, lines: [...f.lines, { mode: 'Decrease', batchId: '', itemId: '', batchNo: '', expiryDate: '', qty: '', rate: '' }] })}><Plus size={13} /><span>Add line</span></Btn>}>
          <table className="evs-table inv-grid"><thead><tr>{['Type', 'Existing batch / New item', 'New batch no.', 'Expiry', 'Unit cost', 'Qty', ''].map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>{f.lines.map((l, i) => { const newBatch = l.mode === 'Increase' && !l.batchId; return (
              <tr key={i}><td style={{ width: 110 }}><select value={l.mode} onChange={(e) => setLine(i, { mode: e.target.value, batchId: '', itemId: '' })} data-testid={`adj-mode-${i}`}><option>Decrease</option><option>Increase</option></select></td>
                <td>{l.mode === 'Increase' && <select value={l.batchId ? 'old' : 'new'} onChange={(e) => setLine(i, { batchId: '', itemId: '', _k: e.target.value })} style={{ marginBottom: 3 }}><option value="new">New batch</option><option value="old">Existing batch</option></select>}
                  {(l.mode === 'Decrease' || (l as any)._k === 'old' || l.batchId) ? <select value={l.batchId} onChange={(e) => setLine(i, { batchId: e.target.value })} data-testid={`adj-batch-${i}`}><option value="">{f.warehouseId ? 'Select batch' : 'Choose the warehouse first'}</option>{whBatches.map((b) => <option key={b.id} value={b.id}>{itemName(d, b.itemId)} · {b.batchNo || '-'} · {isExpired(b) ? 'Expired' : b.status} · {b.qty}</option>)}</select>
                    : <ItemPicker d={d} value={l.itemId} onChange={(v) => setLine(i, { itemId: v, rate: String(itemOf(d, v)?.purchasePrice || '') })} width={240} testid={`adj-item-${i}`} />}</td>
                <td style={{ width: 110 }}>{newBatch ? <input value={l.batchNo} onChange={(e) => setLine(i, { batchNo: e.target.value.toUpperCase() })} placeholder={needsBatch(itemOf(d, l.itemId)) ? 'Required' : 'Optional'} /> : '-'}</td>
                <td style={{ width: 130 }}>{newBatch ? <input type="date" value={l.expiryDate} onChange={(e) => setLine(i, { expiryDate: e.target.value })} /> : fmtDate(byId(d.batches, l.batchId)?.expiryDate)}</td>
                <td style={{ width: 100 }}>{newBatch ? <input type="number" min={0} value={l.rate} onChange={(e) => setLine(i, { rate: e.target.value })} /> : rs(byId(d.batches, l.batchId)?.rate)}</td>
                <td style={{ width: 90 }}><input type="number" min={1} value={l.qty} onChange={(e) => setLine(i, { qty: e.target.value })} data-testid={`adj-qty-${i}`} /></td>
                <td style={{ width: 40 }}><IconBtn title="Remove" color="#c62828" disabled={f.lines.length === 1} onClick={() => setF({ ...f, lines: f.lines.filter((_, j) => j !== i) })}><Trash2 size={13} /></IconBtn></td></tr>); })}</tbody></table>
        </Section>
        <Footer><Btn color="#6b7480" onClick={() => setF(empty())}><span>Clear</span></Btn><PBtn perm="adjust.create" onClick={save} testid="adj-save"><span>Submit for Approval</span></PBtn></Footer>
      </Pad>}
      {view && <Dialog title={`Adjustment ${view.no}`} onClose={() => setView(null)} width={860} testid="adj-view">
        <InfoBox><Cell k="Status" v={<StatusPill status={view.status} />} /><Cell k="Warehouse" v={whName(d, view.warehouseId)} /><Cell k="Reason" v={view.reason} /><Cell k="Raised by" v={view.createdBy} /><Cell k="Decided by" v={view.decidedBy} /><Cell k="Remarks" v={view.remarks} /></InfoBox>
        <table className="evs-table"><thead><tr>{['Type', 'Item', 'Batch', 'Expiry', 'Qty', 'Rate', 'Value'].map((h) => <th key={h}>{h}</th>)}</tr></thead><tbody>{view.lines.map((l: Rec, i: number) => <tr key={i}><td>{l.mode}</td><td>{itemName(d, l.itemId)}</td><td>{l.batchNo || '-'}</td><td>{fmtDate(l.expiryDate)}</td><td>{l.qty}</td><td>{rs(l.rate)}</td><td>{rs(l.qty * l.rate)}</td></tr>)}</tbody></table>
      </Dialog>}
      {hist && <LogDialog title={hist.no} log={byId(d.adjustments, hist.id)?.log || []} onClose={() => setHist(null)} />}
      {act && <ActionDialog title={`${act.k === 'ok' ? 'Approve' : 'Reject'} ${act.a.no}`} perm="adjust.approve" confirm={act.k === 'ok' ? 'Approve & Post' : 'Reject'} color={act.k === 'ok' ? '#1d7a43' : '#c62828'} onClose={() => setAct(null)}
        intro={act.k === 'ok' ? <p>Posting changes the stock by {rs(act.a.value)} and writes to the stock ledger.</p> : undefined} fields={[{ key: 'r', label: 'Remarks', req: act.k !== 'ok', type: 'textarea' }]}
        onSubmit={(v) => { decideAdjustment(act.a.id, act.k === 'ok', user, v.r); setAct(null); setMsg({ t: `${act.a.no} ${act.k === 'ok' ? 'approved and posted' : 'rejected'}.` }); }} />}
    </InvPage>
  );
}

// ================================================================ Physical Verification
export function VerificationPage() {
  const d = useInv(); const mounted = useMounted(); const user = useInvUser();
  const [sel, setSel] = useState(''); const [lines, setLines] = useState<{ physicalQty: string; reason: string }[]>([]); const [msg, setMsg] = useState<Msg>(null);
  const [nf, setNf] = useState<{ date: string; warehouseId: string; categoryId: string; countType: string; countedBy: string } | null>(null); const [act, setAct] = useState<string>(''); const [hist, setHist] = useState<Rec | null>(null);
  if (!mounted) return <Loading />;
  const pick = (id: string) => { setSel(id); const c = byId(d.counts, id); setLines(c ? c.lines.map((l: Rec) => ({ physicalQty: String(l.physicalQty ?? ''), reason: l.reason || '' })) : []); };
  const c = byId(d.counts, sel);
  const editable = c?.status === 'In Progress';
  const run = (fn: () => void, t: string) => { try { fn(); setMsg({ t }); } catch (x) { setMsg({ t: errText(x), bad: true }); } };
  const diffs = c ? c.lines.map((l: Rec, i: number) => (lines[i]?.physicalQty === '' || lines[i]?.physicalQty === undefined ? null : Number(lines[i].physicalQty) - l.systemQty)) : [];
  const varValue = c ? c.lines.reduce((a: number, l: Rec, i: number) => a + (diffs[i] || 0) * l.rate, 0) : 0;
  const rows = [...d.counts].sort((a, b) => String(b.no).localeCompare(String(a.no)));
  return (
    <InvPage title="Physical Verification" section="Inventory Management" testid="pv" info={<><Stat label="Open counts" value={d.counts.filter((x) => x.status === 'In Progress').length} color="#1e9bea" /><Stat label="Waiting approval" value={d.counts.filter((x) => x.status === 'Submitted').length} color="#d98a3a" /></>}>
      <Note msg={msg} testid="pv" />
      <div className="grid" style={{ gridTemplateColumns: 'minmax(260px, 340px) 1fr' }}>
        <div style={{ borderRight: '1px solid #dfe6ee' }}>
          <div style={{ padding: '8px 10px 0' }}><PBtn perm="count.do" small onClick={() => setNf({ date: today(), warehouseId: '', categoryId: '', countType: 'Full Count', countedBy: user.name })} testid="pv-new"><Plus size={13} /><span>New Count Sheet</span></PBtn></div>
          <Table testid="pv-list" head={['Count', 'Warehouse', 'Status']} empty={!rows.length && 'No count yet.'}>
            {rows.map((x) => <tr key={x.id} onClick={() => pick(x.id)} style={{ cursor: 'pointer', background: sel === x.id ? '#e8f2fd' : undefined }}><td><b>{x.no}</b><div className="evs-sub">{fmtDate(x.date)} · {x.countType}</div></td><td>{whName(d, x.warehouseId)}</td><td><StatusPill status={x.status} /></td></tr>)}
          </Table>
        </div>
        <div>{c ? <Pad>
          <InfoBox><Cell k="Count No." v={c.no} /><Cell k="Warehouse" v={whName(d, c.warehouseId)} /><Cell k="Category" v={byId(d.categories, c.categoryId)?.name || 'All'} /><Cell k="Count type" v={c.countType} /><Cell k="Counted by" v={c.countedBy} /><Cell k="Status" v={<StatusPill status={c.status} />} />{c.adjustmentNo && <Cell k="Adjustment" v={c.adjustmentNo} />}</InfoBox>
          <table className="evs-table inv-grid" data-testid="pv-grid"><thead><tr>{['Item', 'Batch', 'Expiry', 'Location', 'System Qty', 'Physical Qty', 'Difference', 'Value', 'Reason'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>{c.lines.map((l: Rec, i: number) => { const df = diffs[i]; return <tr key={i} className={df ? 'bad' : ''}><td>{itemName(d, l.itemId)}</td><td>{l.batchNo || '-'}</td><td>{fmtDate(l.expiryDate)}</td><td>{l.location || '-'}</td><td><b>{l.systemQty}</b></td>
              <td style={{ width: 90 }}>{editable ? <input type="number" min={0} value={lines[i]?.physicalQty ?? ''} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, physicalQty: e.target.value } : x)))} data-testid={`pv-qty-${i}`} /> : l.physicalQty}</td>
              <td style={{ color: df ? (df > 0 ? '#1d7a43' : '#c62828') : undefined, fontWeight: 700 }}>{df === null ? '' : df > 0 ? `+${df}` : df}</td><td className="num">{df ? rs(df * l.rate) : ''}</td>
              <td>{editable ? <input value={lines[i]?.reason ?? ''} disabled={!df} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, reason: e.target.value } : x)))} placeholder={df ? 'Required' : ''} data-testid={`pv-reason-${i}`} /> : l.reason || '-'}</td></tr>; })}</tbody>
            <tfoot><tr><td colSpan={7}>Net variance</td><td className="num" style={{ color: varValue < 0 ? '#c62828' : '#1d7a43' }}>{rs(varValue)}</td><td /></tr></tfoot></table>
          <Footer left={editable ? 'Save the sheet while counting; submit when every line is counted.' : c.status === 'Submitted' ? 'Approving posts every difference as an approved stock adjustment.' : ''}>
            {editable && <><PBtn perm="count.do" color="#6b7480" onClick={() => run(() => saveCount(c.id, lines, user, false), 'Count sheet saved.')} testid="pv-save"><span>Save</span></PBtn>
              <PBtn perm="count.do" onClick={() => run(() => saveCount(c.id, lines, user, true), `${c.no} submitted for approval.`)} testid="pv-submit"><span>Submit Count</span></PBtn></>}
            {c.status === 'Submitted' && <><PBtn perm="count.approve" color="#c62828" onClick={() => setAct('back')}><span>Send for Recount</span></PBtn><PBtn perm="count.approve" color="#1d7a43" onClick={() => setAct('ok')} testid="pv-approve"><span>Approve & Post</span></PBtn></>}
            <PrintBtn onClick={() => printDoc({ title: 'PHYSICAL VERIFICATION SHEET', no: c.no, status: c.status, meta: [['Date', fmtDate(c.date)], ['Warehouse', whName(d, c.warehouseId)], ['Count type', c.countType], ['Counted by', c.countedBy], ['Approved by', c.approvedBy], ['Adjustment', c.adjustmentNo]], columns: ['#', 'Item', 'Batch', 'Expiry', 'Location', 'System', 'Physical', 'Diff', 'Reason'], rows: c.lines.map((l: Rec, i: number) => [i + 1, itemName(d, l.itemId), l.batchNo || '-', fmtDate(l.expiryDate), l.location || '', l.systemQty, l.physicalQty, l.physicalQty === '' ? '' : Number(l.physicalQty) - l.systemQty, l.reason]), signs: ['Counted by', 'Verified by', 'Approved by'] })} />
            <LogBtn onClick={() => setHist(c)} />
          </Footer>
        </Pad> : <p className="evs-hint">Choose a count sheet or start a new one.</p>}</div>
      </div>
      {nf && <Dialog title="New Count Sheet" onClose={() => setNf(null)} width={620} testid="pv-new-dlg">
        <Fld label="Count Date" req><input type="date" value={nf.date} max={today()} onChange={(e) => setNf({ ...nf, date: e.target.value })} /></Fld>
        <Fld label="Warehouse" req><WhSelect value={nf.warehouseId} onChange={(v) => setNf({ ...nf, warehouseId: v })} all="Select" testid="pv-wh" /></Fld>
        <Fld label="Category"><select value={nf.categoryId} onChange={(e) => setNf({ ...nf, categoryId: e.target.value })}><option value="">All categories</option>{d.categories.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Fld>
        <Fld label="Count Type"><select value={nf.countType} onChange={(e) => setNf({ ...nf, countType: e.target.value })}>{['Full Count', 'Cycle Count', 'Surprise Check'].map((x) => <option key={x}>{x}</option>)}</select></Fld>
        <Fld label="Counted By" req><input value={nf.countedBy} onChange={(e) => setNf({ ...nf, countedBy: e.target.value })} /></Fld>
        <div className="flex justify-end gap-2" style={{ marginTop: 8 }}><Btn color="#6b7480" onClick={() => setNf(null)}><span>Cancel</span></Btn>
          <PBtn perm="count.do" onClick={() => { try { const x = startCount(nf, user); setNf(null); pick(x.id); setSel(x.id); setLines(x.lines.map(() => ({ physicalQty: '', reason: '' }))); setMsg({ t: `Count sheet ${x.no} created with ${x.lines.length} batch(es). The system quantity is frozen at this moment.` }); } catch (e) { setMsg({ t: errText(e), bad: true }); setNf(null); } }} testid="pv-create"><span>Create Sheet</span></PBtn></div>
      </Dialog>}
      {hist && <LogDialog title={hist.no} log={byId(d.counts, hist.id)?.log || []} onClose={() => setHist(null)} />}
      {act && c && <ActionDialog title={act === 'ok' ? `Approve ${c.no}` : `Send ${c.no} for recount`} perm="count.approve" confirm={act === 'ok' ? 'Approve & Post' : 'Send Back'} color={act === 'ok' ? '#1d7a43' : '#c62828'} onClose={() => setAct('')}
        fields={[{ key: 'r', label: 'Remarks', req: act !== 'ok', type: 'textarea' }]} onSubmit={(v) => { decideCount(c.id, act === 'ok', user, v.r); setAct(''); pick(c.id); setMsg({ t: act === 'ok' ? `${c.no} approved; differences posted as a stock adjustment.` : `${c.no} sent back for recount.` }); }} />}
    </InvPage>
  );
}

// ================================================================ Department Returns
export function DeptReturnsPage() {
  const d = useInv(); const mounted = useMounted(); const user = useInvUser();
  const [tab, setTab] = useState('list'); const [issueId, setIssueId] = useState(''); const [f, setF] = useState({ date: today(), reason: '', returnedBy: '', lines: [] as { issueLineIdx: number; qty: string; condition: string }[] });
  const [msg, setMsg] = useState<Msg>(null); const [act, setAct] = useState<{ k: string; r: Rec } | null>(null); const [hist, setHist] = useState<Rec | null>(null); const [dept, setDept] = useState('');
  if (!mounted) return <Loading />;
  const iss = byId(d.issues, issueId);
  const pickIssue = (id: string) => { setIssueId(id); const x = byId(d.issues, id); setF({ ...f, lines: x ? x.lines.map((_: Rec, i: number) => ({ issueLineIdx: i, qty: '', condition: 'Good' })) : [] }); };
  const save = () => { try { const r = saveDeptReturn({ ...f, issueId }, user); setMsg({ t: `Return ${r.no} raised. The store accepts it to put the goods back.` }); setIssueId(''); setF({ date: today(), reason: '', returnedBy: '', lines: [] }); setTab('list'); } catch (x) { setMsg({ t: errText(x), bad: true }); } };
  const issues = d.issues.filter((x) => (!dept || x.department === dept) && x.lines.some((l: Rec, i: number) => l.qty - returnedQty(d, x.id, i) > 0)).sort((a, b) => String(b.no).localeCompare(String(a.no)));
  const rows = [...d.deptReturns].sort((a, b) => String(b.no).localeCompare(String(a.no)));
  return (
    <InvPage title="Department Returns" section="Inventory Management" testid="dr" tabs={[['list', `RETURNS (${d.deptReturns.length})`], ['form', 'NEW RETURN']]} tab={tab} onTab={setTab}
      info={<Stat label="Waiting acceptance" value={d.deptReturns.filter((r) => r.status === 'Pending').length} color="#d98a3a" />}>
      <Note msg={msg} testid="dr" />
      {tab === 'list' && <Table testid="dr-table" head={['SN', 'Return No.', 'Date', 'Department', 'Issue', 'Items', 'Returned By', 'Status', 'Action']} empty={!rows.length && 'No department return yet.'}>
        {rows.map((r, i) => <tr key={r.id}><td>{i + 1}</td><td><b>{r.no}</b></td><td>{fmtDate(r.date)}</td><td>{r.department}</td><td>{byId(d.issues, r.issueId)?.no}</td><td>{r.lines.map((l: Rec) => `${itemName(d, l.itemId)} × ${l.qty} (${l.condition})`).join(', ')}<div className="evs-sub">{r.reason}</div></td><td>{r.returnedBy}</td><td><StatusPill status={r.status} /></td>
          <td><span className="inline-flex gap-1.5">{r.status === 'Pending' && <><PBtn perm="deptreturn.accept" small color="#1d7a43" onClick={() => setAct({ k: 'ok', r })} testid={`dr-accept-${i}`}><span>Accept</span></PBtn><PBtn perm="deptreturn.accept" small color="#c62828" onClick={() => setAct({ k: 'no', r })}><span>Reject</span></PBtn></>}<LogBtn onClick={() => setHist(r)} /></span></td></tr>)}
      </Table>}
      {tab === 'form' && <Pad>
        <Section title="Return Details">
          <div className="evs-grid3">
            <Fld label="Return Number"><input className="evs-ro" readOnly value={peekNo(d, 'DR', f.date)} /></Fld>
            <Fld label="Department"><select value={dept} onChange={(e) => { setDept(e.target.value); pickIssue(''); }}><option value="">All departments</option>{DEPARTMENTS.map((x) => <option key={x}>{x}</option>)}</select></Fld>
            <Fld label="Issue Slip" req><select value={issueId} onChange={(e) => pickIssue(e.target.value)} data-testid="dr-issue"><option value="">Select issue</option>{issues.map((x) => <option key={x.id} value={x.id}>{x.no} · {x.department} · {fmtDate(x.date)}</option>)}</select></Fld>
            <Fld label="Return Date" req><input type="date" value={f.date} max={today()} onChange={(e) => setF({ ...f, date: e.target.value })} /></Fld>
            <Fld label="Returned By" req><input value={f.returnedBy} onChange={(e) => setF({ ...f, returnedBy: e.target.value })} data-testid="dr-by" /></Fld>
            <Fld label="Reason" req><input value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} placeholder="Excess / not used / patient discharged" data-testid="dr-reason" /></Fld>
          </div>
        </Section>
        {iss && <Section title="Items Issued">
          <table className="evs-table inv-grid"><thead><tr>{['Item', 'Batch', 'Expiry', 'Issued', 'Already Returned', 'Return Qty', 'Condition'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>{iss.lines.map((l: Rec, i: number) => { const ret = returnedQty(d, iss.id, i); return <tr key={i}><td>{itemName(d, l.itemId)}</td><td>{l.batchNo || '-'}</td><td>{fmtDate(l.expiryDate)}</td><td>{l.qty}</td><td>{ret}</td>
              <td style={{ width: 100 }}><input type="number" min={0} max={l.qty - ret} disabled={l.qty - ret <= 0} value={f.lines[i]?.qty || ''} onChange={(e) => setF({ ...f, lines: f.lines.map((x, j) => (j === i ? { ...x, qty: e.target.value } : x)) })} data-testid={`dr-qty-${i}`} /></td>
              <td style={{ width: 130 }}><select value={f.lines[i]?.condition || 'Good'} onChange={(e) => setF({ ...f, lines: f.lines.map((x, j) => (j === i ? { ...x, condition: e.target.value } : x)) })}>{RETURN_CONDITIONS.map((c) => <option key={c}>{c}</option>)}</select></td></tr>; })}</tbody></table>
          <p className="evs-sub" style={{ marginTop: 4 }}>Good items go back to available stock in {whName(d, iss.warehouseId)}; damaged or expired items are held in quarantine.</p>
        </Section>}
        <Footer><PBtn perm="deptreturn.create" onClick={save} testid="dr-save"><span>Raise Return</span></PBtn></Footer>
      </Pad>}
      {hist && <LogDialog title={hist.no} log={byId(d.deptReturns, hist.id)?.log || []} onClose={() => setHist(null)} />}
      {act && <ActionDialog title={`${act.k === 'ok' ? 'Accept' : 'Reject'} ${act.r.no}`} perm="deptreturn.accept" confirm={act.k === 'ok' ? 'Accept Return' : 'Reject'} color={act.k === 'ok' ? '#1d7a43' : '#c62828'} onClose={() => setAct(null)}
        fields={[{ key: 'r', label: 'Remarks', req: act.k !== 'ok', type: 'textarea' }]} onSubmit={(v) => { decideDeptReturn(act.r.id, act.k === 'ok', user, v.r); setAct(null); setMsg({ t: `${act.r.no} ${act.k === 'ok' ? 'accepted; stock updated' : 'rejected'}.` }); }} />}
    </InvPage>
  );
}
