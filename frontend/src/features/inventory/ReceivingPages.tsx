"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, ClipboardCheck, Eye, FileCheck2, PackageX, Plus, ShieldAlert, Trash2, Truck, XCircle } from 'lucide-react';
import { useMounted } from '@/features/admin/ui';
import { type InvDb, type Rec, byId, peekNo, today, useInv } from '@/data/inventory/store';
import { activeWarehouses, usableVendors } from '@/data/inventory/masters';
import { itemOf, needsBatch, unitOf } from '@/data/inventory/stock';
import { poPending } from '@/data/inventory/procurement';
import {
  QC_REJECT_REASONS, type QcForm, type ReceiptForm, cancelReceipt, closePurchaseReturn, dispatchPurchaseReturn, generateGRN, grnValue, receiptFromPO, receivablePOs, saveQC, savePurchaseReturn, saveReceipt, validateQC, validateReceipt,
} from '@/data/inventory/receiving';
import {
  ActionDialog, Bar, Btn, Cell, Dialog, Fld, Footer, IconBtn, InfoBox, InvPage, LogBtn, LogDialog, Note, PBtn, Pad, PrintBtn, Section, Stat, StatusPill, Table,
  errText, fmtDate, itemName, match, printDoc, rs, useInvUser, venName, whName, type Msg,
} from './ui';

const Loading = () => <div className="evs"><p className="evs-hint">Loading...</p></div>;
const LineErr = ({ e }: { e?: string }) => (e ? <div style={{ color: '#c62828', fontSize: 11 }}>{e}</div> : null);
const err1 = (e: Record<string, string>) => { const n = Object.keys(e).length; return n === 1 ? Object.values(e)[0] : `Please correct the ${n} fields marked in red.`; };

export function printGRN(d: InvDb, g: Rec) {
  const po = byId(d.pos, g.poId);
  printDoc({ title: g.grnNo ? 'GOODS RECEIPT NOTE' : 'GOODS RECEIPT', no: g.grnNo || g.receiptNo, status: g.status, meta: [['Receipt No.', g.receiptNo], ['Receipt Date', fmtDate(g.date)], ['PO Number', po?.no], ['Vendor', venName(d, g.vendorId)], ['Invoice No. / Date', g.invoiceNo ? `${g.invoiceNo} / ${fmtDate(g.invoiceDate)}` : '-'], ['Challan No.', g.challanNo], ['Received By', g.receivedBy], ['Warehouse', whName(d, g.warehouseId)], ['Inspector', g.qc?.inspector]],
    columns: ['#', 'Item', 'Batch', 'Expiry', 'Ordered', 'Received', 'Accepted', 'Rejected', 'Quarantine', 'Rate', 'Accepted Value'], rows: g.lines.map((l: Rec, i: number) => [i + 1, itemName(d, l.itemId), l.batchNo || '-', fmtDate(l.expiryDate), l.orderedQty, l.receivedQty, l.acceptedQty, l.rejectedQty, l.quarantineQty, rs(l.rate), rs(l.acceptedQty * l.rate)]),
    totals: [['Accepted value (before GST)', rs(grnValue(g))]], notes: g.qc ? `Inspection: packaging ${g.qc.packaging}, quality ${g.qc.quality}, quantity verified ${g.qc.qtyVerified}. ${g.qc.remarks || ''}` : '', signs: ['Received by', 'Quality inspector', 'Store manager'] });
}
export function GRNView({ g, onClose }: { g: Rec; onClose: () => void }) {
  const d = useInv(); const live = byId(d.grns, g.id) || g;
  return (
    <Dialog title={`${live.grnNo ? `GRN ${live.grnNo}` : `Receipt ${live.receiptNo}`}`} onClose={onClose} testid="grn-view" width={1080}>
      <InfoBox><Cell k="Status" v={<StatusPill status={live.status} />} /><Cell k="Receipt No." v={live.receiptNo} /><Cell k="PO Number" v={byId(d.pos, live.poId)?.no} />
        <Cell k="Vendor" v={venName(d, live.vendorId)} /><Cell k="Invoice" v={live.invoiceNo ? `${live.invoiceNo} · ${fmtDate(live.invoiceDate)}` : '-'} /><Cell k="Challan" v={live.challanNo} />
        <Cell k="Receipt Date" v={fmtDate(live.date)} /><Cell k="Received By" v={live.receivedBy} /><Cell k="Warehouse" v={whName(d, live.warehouseId)} />
        {live.qc && <><Cell k="Packaging" v={live.qc.packaging} /><Cell k="Product quality" v={live.qc.quality} /><Cell k="Quantity verified" v={live.qc.qtyVerified} /><Cell k="Inspector" v={`${live.qc.inspector} · ${fmtDate(live.qc.at)}`} /><Cell k="Inspection remarks" v={live.qc.remarks} /></>}</InfoBox>
      <table className="evs-table"><thead><tr>{['Item', 'Batch', 'Mfg', 'Expiry', 'Ordered', 'Received', 'Accepted', 'Rejected', 'Quarantine', 'Reason', 'Rate'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{live.lines.map((l: Rec, i: number) => <tr key={i}><td>{itemName(d, l.itemId)}{l.shortExpiry && <div className="evs-sub" style={{ color: '#d98a3a' }}>short shelf life</div>}</td><td>{l.batchNo || '-'}</td><td>{fmtDate(l.mfgDate)}</td><td>{fmtDate(l.expiryDate)}</td><td>{l.orderedQty}</td><td>{l.receivedQty}</td><td style={{ color: '#1d7a43', fontWeight: 700 }}>{l.acceptedQty}</td><td style={{ color: l.rejectedQty ? '#c62828' : undefined }}>{l.rejectedQty}</td><td>{l.quarantineQty}</td><td>{l.rejectReason || '-'}</td><td>{rs(l.rate)}</td></tr>)}</tbody></table>
    </Dialog>
  );
}

// ================================================================ Goods Receipt
export function ReceiptPage() {
  const d = useInv(); const mounted = useMounted(); const user = useInvUser(); const sp = useSearchParams();
  const [tab, setTab] = useState('form'); const [f, setF] = useState<ReceiptForm | null>(null); const [errors, setErrors] = useState<Record<string, string>>({}); const [msg, setMsg] = useState<Msg>(null);
  const [q, setQ] = useState(''); const [view, setView] = useState<Rec | null>(null); const [hist, setHist] = useState<Rec | null>(null); const [cancel, setCancel] = useState<Rec | null>(null);
  useEffect(() => { const p = sp.get('po'); if (mounted && p) setF({ ...receiptFromPO(d, p), receivedBy: user.name }); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [mounted]);
  if (!mounted) return <Loading />;
  const pos = receivablePOs(d); const po = f ? byId(d.pos, f.poId) : null;
  const set = (k: keyof ReceiptForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => { setF({ ...f!, [k]: e.target.value }); setErrors((x) => { const n = { ...x }; delete n[k]; return n; }); };
  const setLine = (i: number, k: string, v: string) => { setF({ ...f!, lines: f!.lines.map((l, j) => (j === i ? { ...l, [k]: k === 'batchNo' ? v.toUpperCase() : v } : l)) }); setErrors((x) => { const n = { ...x }; delete n[`l${i}`]; delete n.lines; return n; }); };
  const save = () => {
    const e = validateReceipt(d, f!); setErrors(e);
    if (Object.keys(e).length) { setMsg({ t: err1(e), bad: true }); return; }
    try { const g = saveReceipt(f!, user); setMsg({ t: `Goods receipt ${g.receiptNo} saved. It now waits for Quality Inspection; nothing enters stock until the GRN is generated.` }); setF(null); } catch (x) { setMsg({ t: errText(x), bad: true }); }
  };
  const rows = d.grns.filter((g) => match(q, g.receiptNo, g.grnNo, g.invoiceNo, venName(d, g.vendorId), byId(d.pos, g.poId)?.no)).sort((a, b) => String(b.receiptNo).localeCompare(String(a.receiptNo)));
  return (
    <InvPage title="Goods Receipt" section="Goods Receiving" testid="gr" tabs={[['form', 'RECEIVE GOODS'], ['list', `RECEIPTS (${d.grns.length})`]]} tab={tab} onTab={setTab}
      info={<><Stat label="POs to receive" value={pos.length} color="#1e9bea" /><Stat label="Waiting inspection" value={d.grns.filter((g) => g.status === 'Pending QC').length} color="#d98a3a" /><Stat label="Waiting GRN" value={d.grns.filter((g) => g.status === 'Inspected').length} color="#5b4fc7" /></>}>
      <Note msg={msg} testid="gr" />
      {tab === 'form' && <Pad>
        <Section title="Receipt Details">
          <div className="evs-grid3">
            <Fld label="Receipt Number"><input className="evs-ro" readOnly value={peekNo(d, 'GR', f?.date)} /></Fld>
            <Fld label="PO Number" req error={errors.poId}><select value={f?.poId || ''} onChange={(e) => { setF(e.target.value ? { ...receiptFromPO(d, e.target.value), receivedBy: user.name } : null); setErrors({}); }} data-testid="gr-po"><option value="">{pos.length ? 'Select PO sent to the vendor' : 'No PO is waiting for goods'}</option>{pos.map((p) => <option key={p.id} value={p.id}>{p.no} · {venName(d, p.vendorId)}</option>)}</select></Fld>
            <Fld label="Vendor"><input className="evs-ro" readOnly value={po ? venName(d, po.vendorId) : ''} /></Fld>
          </div>
          {f && <div className="evs-grid3">
            <Fld label="Invoice Number" error={errors.invoiceNo} hint="Or the challan number"><input value={f.invoiceNo} onChange={set('invoiceNo')} data-testid="gr-inv" /></Fld>
            <Fld label="Invoice Date" error={errors.invoiceDate}><input type="date" value={f.invoiceDate} max={today()} onChange={set('invoiceDate')} /></Fld>
            <Fld label="Challan Number"><input value={f.challanNo} onChange={set('challanNo')} /></Fld>
            <Fld label="Receipt Date" req error={errors.date}><input type="date" value={f.date} max={today()} onChange={set('date')} /></Fld>
            <Fld label="Received By" req error={errors.receivedBy}><input value={f.receivedBy} onChange={set('receivedBy')} data-testid="gr-by" /></Fld>
            <Fld label="Warehouse" req error={errors.warehouseId}><select value={f.warehouseId} onChange={set('warehouseId')}>{activeWarehouses(d).map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select></Fld>
            <Fld label="Remarks" wide><input value={f.remarks} onChange={set('remarks')} /></Fld>
          </div>}
        </Section>
        {f && po && <Section title="Item Grid">
          {errors.lines && <LineErr e={errors.lines} />}
          <table className="evs-table inv-grid" data-testid="gr-grid"><thead><tr>{['Item', 'Ordered', 'Pending', 'Received', 'Batch Number', 'Mfg Date', 'Expiry Date', 'MRP'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>{f.lines.map((l, i) => { const pl = po.lines[l.lineIdx]; const it = itemOf(d, pl.itemId); const nb = needsBatch(it); const pend = poPending(d, po, l.lineIdx); return (
              <tr key={i} className={errors[`l${i}`] ? 'bad' : ''} style={pend === 0 ? { opacity: 0.5 } : undefined}>
                <td>{it?.name}<div className="evs-sub">{it?.itemType}{nb ? ' · batch & expiry required' : ''}</div><LineErr e={errors[`l${i}`]} /></td><td>{pl.qty} {unitOf(d, pl.itemId)}</td><td><b>{pend}</b></td>
                <td style={{ width: 90 }}><input type="number" min={0} max={pend} value={l.receivedQty} disabled={!pend} onChange={(e) => setLine(i, 'receivedQty', e.target.value)} data-testid={`gr-qty-${i}`} /></td>
                <td style={{ width: 120 }}><input value={l.batchNo} disabled={!pend} onChange={(e) => setLine(i, 'batchNo', e.target.value)} placeholder={nb ? 'Required' : 'Optional'} data-testid={`gr-batch-${i}`} /></td>
                <td style={{ width: 135 }}><input type="date" value={l.mfgDate} disabled={!pend} max={f.date} onChange={(e) => setLine(i, 'mfgDate', e.target.value)} /></td>
                <td style={{ width: 135 }}><input type="date" value={l.expiryDate} disabled={!pend} min={f.date} onChange={(e) => setLine(i, 'expiryDate', e.target.value)} data-testid={`gr-exp-${i}`} /></td>
                <td style={{ width: 90 }}><input type="number" min={0} value={l.mrp} disabled={!pend} onChange={(e) => setLine(i, 'mrp', e.target.value)} /></td></tr>); })}</tbody></table>
          <p className="evs-sub" style={{ marginTop: 4 }}>Excess quantity cannot be received. Expired goods cannot be received. Items with less than 6 months of shelf life are flagged for the inspector.</p>
          <Footer><Btn color="#6b7480" onClick={() => setF(null)}><span>Cancel</span></Btn><PBtn perm="grn.receive" onClick={save} testid="gr-save"><span>Save Receipt</span></PBtn></Footer>
        </Section>}
      </Pad>}
      {tab === 'list' && <>
        <Bar q={q} setQ={setQ} placeholder="Receipt, GRN, invoice, vendor, PO" testid="gr" />
        <Table testid="gr-table" head={['SN', 'Receipt No.', 'Date', 'PO', 'Vendor', 'Invoice / Challan', 'Items', 'Received By', 'Status', 'Action']} empty={!rows.length && 'No goods received yet.'}>
          {rows.map((g, i) => <tr key={g.id}><td>{i + 1}</td><td><b>{g.receiptNo}</b>{g.grnNo && <div className="evs-sub">{g.grnNo}</div>}</td><td>{fmtDate(g.date)}</td><td>{byId(d.pos, g.poId)?.no}</td><td>{venName(d, g.vendorId)}</td><td>{g.invoiceNo || '-'}<div className="evs-sub">{g.challanNo}</div></td>
            <td>{g.lines.map((l: Rec) => `${itemName(d, l.itemId)} × ${l.receivedQty}`).join(', ')}</td><td>{g.receivedBy}</td><td><StatusPill status={g.status} /></td>
            <td><span className="inline-flex items-center gap-1.5"><IconBtn title="View" color="#1b7fc7" onClick={() => setView(g)}><Eye size={15} /></IconBtn>
              {g.status === 'Pending QC' && <Link href={`/inventory/receiving/inspection?grn=${g.id}`} className="ecl-ibtn evs-save" style={{ height: 26, fontSize: 11.5, background: '#d98a3a' }}><ClipboardCheck size={13} /><span>Inspect</span></Link>}
              {['Pending QC', 'Inspected'].includes(g.status) && <IconBtn title="Cancel receipt" color="#c62828" onClick={() => setCancel(g)}><XCircle size={14} /></IconBtn>}
              <PrintBtn onClick={() => printGRN(d, g)} /><LogBtn onClick={() => setHist(g)} /></span></td></tr>)}
        </Table>
      </>}
      {view && <GRNView g={view} onClose={() => setView(null)} />}
      {hist && <LogDialog title={hist.receiptNo} log={byId(d.grns, hist.id)?.log || []} onClose={() => setHist(null)} />}
      {cancel && <ActionDialog title={`Cancel receipt ${cancel.receiptNo}`} perm="grn.receive" confirm="Cancel Receipt" color="#c62828" onClose={() => setCancel(null)} intro={<p>The goods were not accepted; the PO quantity becomes pending again.</p>} fields={[{ key: 'reason', label: 'Reason', req: true, type: 'textarea' }]} onSubmit={(v) => { cancelReceipt(cancel.id, user, v.reason); setCancel(null); setMsg({ t: `Receipt ${cancel.receiptNo} cancelled.` }); }} />}
    </InvPage>
  );
}

// ================================================================ Quality Inspection
export function InspectionPage() {
  const d = useInv(); const mounted = useMounted(); const user = useInvUser(); const sp = useSearchParams();
  const [sel, setSel] = useState(''); const [f, setF] = useState<QcForm | null>(null); const [errors, setErrors] = useState<Record<string, string>>({}); const [msg, setMsg] = useState<Msg>(null);
  const pick = (id: string) => { setSel(id); const g = byId(d.grns, id); setErrors({}); setF(g ? { packaging: g.qc?.packaging || '', quality: g.qc?.quality || '', qtyVerified: g.qc?.qtyVerified || '', remarks: g.qc?.remarks || '', inspector: g.qc?.inspector || user.name, lines: g.lines.map((l: Rec) => ({ acceptedQty: String(g.qc ? l.acceptedQty : l.receivedQty), rejectedQty: String(g.qc ? l.rejectedQty : 0), quarantineQty: String(g.qc ? l.quarantineQty : 0), rejectReason: l.rejectReason || '' })) } : null); };
  useEffect(() => { const g = sp.get('grn'); if (mounted && g) pick(g); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [mounted]);
  if (!mounted) return <Loading />;
  const list = d.grns.filter((g) => ['Pending QC', 'Inspected'].includes(g.status)).sort((a, b) => String(a.receiptNo).localeCompare(String(b.receiptNo)));
  const g = byId(d.grns, sel);
  const setLine = (i: number, k: string, v: string) => { setF({ ...f!, lines: f!.lines.map((l, j) => (j === i ? { ...l, [k]: v } : l)) }); setErrors((x) => { const n = { ...x }; delete n[`l${i}`]; return n; }); };
  const all = (mode: 'accept' | 'reject' | 'quarantine', i?: number) => setF({ ...f!, lines: f!.lines.map((l, j) => { if (i !== undefined && j !== i) return l; const r = String(g!.lines[j].receivedQty); return { ...l, acceptedQty: mode === 'accept' ? r : '0', rejectedQty: mode === 'reject' ? r : '0', quarantineQty: mode === 'quarantine' ? r : '0', rejectReason: mode === 'reject' ? l.rejectReason || 'Quality not acceptable' : '' }; }) });
  const save = () => {
    const e = validateQC(d, g!, f!); setErrors(e);
    if (Object.keys(e).length) { setMsg({ t: err1(e), bad: true }); return; }
    try { saveQC(g!.id, f!, user); setMsg({ t: `Inspection of ${g!.receiptNo} saved. Generate the GRN to post accepted goods to stock.` }); setSel(''); setF(null); } catch (x) { setMsg({ t: errText(x), bad: true }); }
  };
  const sel3 = (k: keyof QcForm, opts: string[]) => <select value={f![k] as string} onChange={(e) => { setF({ ...f!, [k]: e.target.value }); setErrors((x) => { const n = { ...x }; delete n[k]; return n; }); }} data-testid={`qc-${k}`}><option value="">Select</option>{opts.map((o) => <option key={o}>{o}</option>)}</select>;
  return (
    <InvPage title="Quality Inspection" section="Goods Receiving" testid="qc" info={<><Stat label="Waiting inspection" value={d.grns.filter((x) => x.status === 'Pending QC').length} color="#d98a3a" /><Stat label="Inspected, waiting GRN" value={d.grns.filter((x) => x.status === 'Inspected').length} color="#5b4fc7" /></>}>
      <Note msg={msg} testid="qc" />
      <div className="grid" style={{ gridTemplateColumns: 'minmax(260px, 330px) 1fr' }}>
        <div style={{ borderRight: '1px solid #dfe6ee' }}>
          <Table testid="qc-list" head={['Receipt', 'Vendor', 'Status']} empty={!list.length && 'Nothing to inspect.'}>
            {list.map((x) => <tr key={x.id} onClick={() => pick(x.id)} style={{ cursor: 'pointer', background: sel === x.id ? '#e8f2fd' : undefined }} data-testid={`qc-pick-${x.receiptNo}`}><td><b>{x.receiptNo}</b><div className="evs-sub">{byId(d.pos, x.poId)?.no}</div></td><td>{venName(d, x.vendorId)}</td><td><StatusPill status={x.status} /></td></tr>)}
          </Table>
        </div>
        <div>{g && f ? <Pad>
          <InfoBox><Cell k="Receipt" v={g.receiptNo} /><Cell k="PO" v={byId(d.pos, g.poId)?.no} /><Cell k="Vendor" v={venName(d, g.vendorId)} /><Cell k="Invoice" v={g.invoiceNo || g.challanNo} /><Cell k="Received" v={`${fmtDate(g.date)} · ${g.receivedBy}`} /><Cell k="Warehouse" v={whName(d, g.warehouseId)} /></InfoBox>
          <Section title="Inspection Checklist">
            <div className="evs-grid3">
              <Fld label="Packaging condition" req error={errors.packaging}>{sel3('packaging', ['Intact', 'Minor damage', 'Damaged'])}</Fld>
              <Fld label="Product quality" req error={errors.quality}>{sel3('quality', ['Acceptable', 'Partly acceptable', 'Not Acceptable'])}</Fld>
              <Fld label="Quantity verification" req error={errors.qtyVerified}>{sel3('qtyVerified', ['Matches challan / invoice', 'Short supply', 'Excess supply'])}</Fld>
              <Fld label="Inspector" req error={errors.inspector}><input value={f.inspector} onChange={(e) => setF({ ...f, inspector: e.target.value })} data-testid="qc-inspector" /></Fld>
              <Fld label="Inspection Remarks" error={errors.remarks} wide><textarea rows={2} value={f.remarks} onChange={(e) => setF({ ...f, remarks: e.target.value })} data-testid="qc-remarks" /></Fld>
            </div>
          </Section>
          <Section title="Item Inspection" right={<span className="flex gap-1.5"><Btn small color="#1d7a43" onClick={() => all('accept')} testid="qc-all-accept"><span>Accept all</span></Btn><Btn small color="#d98a3a" onClick={() => all('quarantine')}><span>Quarantine all</span></Btn><Btn small color="#c62828" onClick={() => all('reject')}><span>Reject all</span></Btn></span>}>
            <table className="evs-table inv-grid" data-testid="qc-grid"><thead><tr>{['Item', 'Batch / Expiry', 'Ordered', 'Received', 'Accepted', 'Rejected', 'Quarantine', 'Rejection reason', ''].map((h) => <th key={h}>{h}</th>)}</tr></thead>
              <tbody>{g.lines.map((l: Rec, i: number) => { const x = f.lines[i]; return (
                <tr key={i} className={errors[`l${i}`] ? 'bad' : ''}><td>{itemName(d, l.itemId)}{l.shortExpiry && <div style={{ color: '#d98a3a', fontSize: 11 }}><ShieldAlert size={11} style={{ display: 'inline' }} /> less than 6 months shelf life</div>}<LineErr e={errors[`l${i}`]} /></td>
                  <td>{l.batchNo || '-'}<div className="evs-sub">{fmtDate(l.expiryDate)}</div></td><td>{l.orderedQty}</td><td><b>{l.receivedQty}</b></td>
                  <td style={{ width: 80 }}><input type="number" min={0} value={x.acceptedQty} onChange={(e) => setLine(i, 'acceptedQty', e.target.value)} data-testid={`qc-acc-${i}`} /></td>
                  <td style={{ width: 80 }}><input type="number" min={0} value={x.rejectedQty} onChange={(e) => setLine(i, 'rejectedQty', e.target.value)} data-testid={`qc-rej-${i}`} /></td>
                  <td style={{ width: 80 }}><input type="number" min={0} value={x.quarantineQty} onChange={(e) => setLine(i, 'quarantineQty', e.target.value)} data-testid={`qc-qua-${i}`} /></td>
                  <td style={{ minWidth: 170 }}><select value={x.rejectReason} disabled={!Number(x.rejectedQty)} onChange={(e) => setLine(i, 'rejectReason', e.target.value)}><option value="">-</option>{QC_REJECT_REASONS.map((r) => <option key={r}>{r}</option>)}</select></td>
                  <td style={{ whiteSpace: 'nowrap' }}><IconBtn title="Accept" color="#1d7a43" onClick={() => all('accept', i)}><CheckCircle2 size={13} /></IconBtn> <IconBtn title="Quarantine" color="#d98a3a" onClick={() => all('quarantine', i)}><ShieldAlert size={13} /></IconBtn> <IconBtn title="Reject" color="#c62828" onClick={() => all('reject', i)}><PackageX size={13} /></IconBtn></td></tr>); })}</tbody></table>
            <p className="evs-sub" style={{ marginTop: 4 }}>Accepted goods go to available stock; quarantined goods are stored but cannot be issued; rejected goods never enter stock and a purchase return is created.</p>
          </Section>
          <Footer><Btn color="#6b7480" onClick={() => { setSel(''); setF(null); }}><span>Cancel</span></Btn><PBtn perm="qc.inspect" onClick={save} testid="qc-save"><span>Save Inspection</span></PBtn></Footer>
        </Pad> : <p className="evs-hint">Choose a receipt to inspect.</p>}</div>
      </div>
    </InvPage>
  );
}

// ================================================================ GRN
export function GRNPage() {
  const d = useInv(); const mounted = useMounted(); const user = useInvUser();
  const [tab, setTab] = useState('ready'); const [msg, setMsg] = useState<Msg>(null); const [q, setQ] = useState(''); const [view, setView] = useState<Rec | null>(null); const [gen, setGen] = useState<Rec | null>(null); const [hist, setHist] = useState<Rec | null>(null);
  if (!mounted) return <Loading />;
  const ready = d.grns.filter((g) => g.status === 'Inspected');
  const done = d.grns.filter((g) => g.status === 'GRN Generated' && match(q, g.grnNo, g.receiptNo, g.invoiceNo, venName(d, g.vendorId), byId(d.pos, g.poId)?.no)).sort((a, b) => String(b.grnNo).localeCompare(String(a.grnNo)));
  const sum = (g: Rec, k: string) => g.lines.reduce((a: number, l: Rec) => a + (l[k] || 0), 0);
  return (
    <InvPage title="GRN" section="Goods Receiving" testid="grn" tabs={[['ready', `READY FOR GRN (${ready.length})`], ['list', `GRN REGISTER (${d.grns.filter((g) => g.status === 'GRN Generated').length})`]]} tab={tab} onTab={setTab}
      info={<Stat label="GRN value this month" value={rs(d.grns.filter((g) => g.status === 'GRN Generated' && String(g.grnAt || '').slice(0, 7) === today().slice(0, 7)).reduce((a, g) => a + grnValue(g), 0))} color="#1d7a43" />}>
      <Note msg={msg} testid="grn" />
      {tab === 'ready' && <Table testid="grn-ready" head={['Receipt', 'PO', 'Vendor', 'Invoice', 'Accepted', 'Rejected', 'Quarantine', 'Accepted Value', 'Inspector', 'Action']} empty={!ready.length && 'No inspected receipt is waiting. Inspect goods in Quality Inspection first.'}>
        {ready.map((g, i) => <tr key={g.id}><td><b>{g.receiptNo}</b><div className="evs-sub">{fmtDate(g.date)}</div></td><td>{byId(d.pos, g.poId)?.no}</td><td>{venName(d, g.vendorId)}</td><td>{g.invoiceNo || g.challanNo}</td>
          <td style={{ color: '#1d7a43', fontWeight: 700 }}>{sum(g, 'acceptedQty')}</td><td style={{ color: sum(g, 'rejectedQty') ? '#c62828' : undefined }}>{sum(g, 'rejectedQty')}</td><td>{sum(g, 'quarantineQty')}</td><td className="num">{rs(grnValue(g))}</td><td>{g.qc?.inspector}</td>
          <td><span className="inline-flex gap-1.5"><IconBtn title="View" color="#1b7fc7" onClick={() => setView(g)}><Eye size={15} /></IconBtn><PBtn perm="grn.generate" small color="#1d7a43" onClick={() => setGen(g)} testid={`grn-gen-${i}`}><FileCheck2 size={12} /><span>Generate GRN</span></PBtn></span></td></tr>)}
      </Table>}
      {tab === 'list' && <>
        <Bar q={q} setQ={setQ} placeholder="GRN, receipt, invoice, vendor, PO" testid="grn" />
        <Table testid="grn-table" head={['SN', 'GRN No.', 'Receipt', 'PO', 'Vendor', 'Invoice', 'Warehouse', 'Accepted Value', 'Generated', 'Invoice booked', 'Action']} empty={!done.length && 'No GRN yet.'}>
          {done.map((g, i) => { const inv = d.invoices.find((x) => x.status !== 'Cancelled' && x.grnIds.includes(g.id)); return <tr key={g.id}><td>{i + 1}</td><td><b>{g.grnNo}</b></td><td>{g.receiptNo}</td><td>{byId(d.pos, g.poId)?.no}</td><td>{venName(d, g.vendorId)}</td><td>{g.invoiceNo || '-'}</td><td>{whName(d, g.warehouseId)}</td><td className="num">{rs(grnValue(g))}</td><td>{fmtDate(g.grnAt)}<div className="evs-sub">{g.grnBy}</div></td>
            <td>{inv ? inv.no : <Link href={`/inventory/accounts/invoice?grn=${g.id}`} className="evs-link">Book invoice</Link>}</td>
            <td><span className="inline-flex gap-1.5"><IconBtn title="View" color="#1b7fc7" onClick={() => setView(g)}><Eye size={15} /></IconBtn><PrintBtn onClick={() => printGRN(d, g)} testid={`grn-print-${i}`} /><LogBtn onClick={() => setHist(g)} /></span></td></tr>; })}
        </Table>
      </>}
      {view && <GRNView g={view} onClose={() => setView(null)} />}
      {hist && <LogDialog title={hist.grnNo || hist.receiptNo} log={byId(d.grns, hist.id)?.log || []} onClose={() => setHist(null)} />}
      {gen && <ActionDialog title={`Generate GRN for ${gen.receiptNo}`} perm="grn.generate" confirm="Generate GRN" color="#1d7a43" onClose={() => setGen(null)} testid="grn-dlg"
        intro={<><p>Accepted <b>{sum(gen, 'acceptedQty')}</b> → available stock in <b>{whName(d, gen.warehouseId)}</b>. Quarantine <b>{sum(gen, 'quarantineQty')}</b> → held, not available. Rejected <b>{sum(gen, 'rejectedQty')}</b> → purchase return to vendor.</p><p className="evs-sub">The stock ledger is updated and the PO receipt status changes.</p></>}
        fields={[{ key: 'location', label: 'Rack / Shelf', type: 'select', options: (byId(d.warehouses, gen.warehouseId)?.locations || []).map((l: Rec) => l.code) }]}
        onSubmit={(v) => { const g = generateGRN(gen.id, user, v.location); setGen(null); setMsg({ t: `GRN ${g.grnNo} generated. Stock updated${g.lines.some((l: Rec) => l.rejectedQty) ? '; a purchase return was created for the rejected goods' : ''}.` }); }} />}
    </InvPage>
  );
}

// ================================================================ Purchase Returns
export function PurchaseReturnsPage() {
  const d = useInv(); const mounted = useMounted(); const user = useInvUser();
  const [tab, setTab] = useState('list'); const [msg, setMsg] = useState<Msg>(null); const [act, setAct] = useState<{ k: string; r: Rec } | null>(null); const [hist, setHist] = useState<Rec | null>(null);
  const [f, setF] = useState({ vendorId: '', warehouseId: '', reason: '', lines: [{ batchId: '', qty: '' }] });
  if (!mounted) return <Loading />;
  const batches = d.batches.filter((b) => b.warehouseId === f.warehouseId && b.qty > 0 && ['Available', 'Quarantine'].includes(b.status));
  const save = () => { try { const r = savePurchaseReturn(f, user); setMsg({ t: `Purchase return ${r.no} created · ${rs(r.amount)}. Dispatch it when the goods leave.` }); setTab('list'); setF({ vendorId: '', warehouseId: '', reason: '', lines: [{ batchId: '', qty: '' }] }); } catch (x) { setMsg({ t: errText(x), bad: true }); } };
  const rows = [...d.purchaseReturns].sort((a, b) => String(b.no).localeCompare(String(a.no)));
  return (
    <InvPage title="Purchase Returns" section="Goods Receiving" testid="prt" tabs={[['list', `RETURNS (${d.purchaseReturns.length})`], ['form', 'RETURN FROM STOCK']]} tab={tab} onTab={setTab}
      info={<><Stat label="To dispatch" value={d.purchaseReturns.filter((r) => r.status === 'Pending Dispatch').length} color="#d98a3a" /><Stat label="Awaiting credit note" value={d.purchaseReturns.filter((r) => r.status === 'Dispatched').length} color="#1e9bea" /></>}>
      <Note msg={msg} testid="prt" />
      {tab === 'list' && <Table testid="prt-table" head={['SN', 'Return No.', 'Date', 'Vendor', 'Source', 'Items', 'Amount', 'Gate Pass', 'Credit Note', 'Status', 'Action']} empty={!rows.length && 'No purchase return. QC rejections create one automatically.'}>
        {rows.map((r, i) => <tr key={r.id}><td>{i + 1}</td><td><b>{r.no}</b></td><td>{fmtDate(r.date)}</td><td>{venName(d, r.vendorId)}</td><td>{r.source}<div className="evs-sub">{byId(d.grns, r.grnId)?.grnNo || ''}</div></td>
          <td>{r.lines.map((l: Rec) => `${itemName(d, l.itemId)} × ${l.qty} (${l.batchNo || '-'})`).join(', ')}<div className="evs-sub">{r.reason}</div></td><td className="num">{rs(r.amount)}</td><td>{r.gatePass || '-'}</td><td>{r.creditNoteNo ? `${r.creditNoteNo} · ${rs(r.creditAmount)}` : '-'}</td><td><StatusPill status={r.status} /></td>
          <td><span className="inline-flex gap-1.5">
            {r.status === 'Pending Dispatch' && <PBtn perm="preturn.manage" small onClick={() => setAct({ k: 'dispatch', r })} testid={`prt-dispatch-${i}`}><Truck size={12} /><span>Dispatch</span></PBtn>}
            {r.status === 'Dispatched' && <PBtn perm="preturn.manage" small color="#1d7a43" onClick={() => setAct({ k: 'credit', r })} testid={`prt-credit-${i}`}><span>Credit Note</span></PBtn>}
            <PrintBtn onClick={() => printDoc({ title: 'PURCHASE RETURN / DEBIT NOTE', no: r.no, status: r.status, meta: [['Date', fmtDate(r.date)], ['Vendor', venName(d, r.vendorId)], ['GRN', byId(d.grns, r.grnId)?.grnNo], ['Warehouse', whName(d, r.warehouseId)], ['Reason', r.reason], ['Gate Pass', r.gatePass]], columns: ['#', 'Item', 'Batch', 'Qty', 'Rate', 'GST %', 'Amount'], rows: r.lines.map((l: Rec, j: number) => [j + 1, itemName(d, l.itemId), l.batchNo || '-', l.qty, rs(l.rate), l.gstPct, rs(l.qty * l.rate * (1 + l.gstPct / 100))]), totals: [['Total', rs(r.amount)]] })} />
            <LogBtn onClick={() => setHist(r)} /></span></td></tr>)}
      </Table>}
      {tab === 'form' && <Pad>
        <Section title="Return Details">
          <div className="evs-grid3">
            <Fld label="Return Number"><input className="evs-ro" readOnly value={peekNo(d, 'PRT')} /></Fld>
            <Fld label="Vendor" req><select value={f.vendorId} onChange={(e) => setF({ ...f, vendorId: e.target.value })} data-testid="prt-vendor"><option value="">Select</option>{usableVendors(d).map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select></Fld>
            <Fld label="Warehouse" req><select value={f.warehouseId} onChange={(e) => setF({ ...f, warehouseId: e.target.value, lines: [{ batchId: '', qty: '' }] })} data-testid="prt-wh"><option value="">Select</option>{activeWarehouses(d).map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select></Fld>
            <Fld label="Reason" req wide><input value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} placeholder="e.g. Damaged in storage / near expiry return as per agreement" data-testid="prt-reason" /></Fld>
          </div>
        </Section>
        <Section title="Items" right={<Btn small onClick={() => setF({ ...f, lines: [...f.lines, { batchId: '', qty: '' }] })}><Plus size={13} /><span>Add</span></Btn>}>
          <table className="evs-table inv-grid"><thead><tr>{['Batch (item · batch · status · qty)', 'Return Qty', ''].map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>{f.lines.map((l, i) => <tr key={i}><td><select value={l.batchId} onChange={(e) => setF({ ...f, lines: f.lines.map((x, j) => (j === i ? { ...x, batchId: e.target.value } : x)) })} data-testid={`prt-batch-${i}`}><option value="">{f.warehouseId ? 'Select batch' : 'Choose the warehouse first'}</option>{batches.map((b) => <option key={b.id} value={b.id}>{itemName(d, b.itemId)} · {b.batchNo || '-'} · {b.status} · {b.qty} left · exp {fmtDate(b.expiryDate)}</option>)}</select></td>
              <td style={{ width: 120 }}><input type="number" min={1} value={l.qty} onChange={(e) => setF({ ...f, lines: f.lines.map((x, j) => (j === i ? { ...x, qty: e.target.value } : x)) })} data-testid={`prt-qty-${i}`} /></td>
              <td style={{ width: 40 }}><IconBtn title="Remove" color="#c62828" onClick={() => setF({ ...f, lines: f.lines.filter((_, j) => j !== i) })} disabled={f.lines.length === 1}><Trash2 size={13} /></IconBtn></td></tr>)}</tbody></table>
        </Section>
        <Footer><PBtn perm="preturn.manage" onClick={save} testid="prt-save"><span>Create Purchase Return</span></PBtn></Footer>
      </Pad>}
      {hist && <LogDialog title={hist.no} log={byId(d.purchaseReturns, hist.id)?.log || []} onClose={() => setHist(null)} />}
      {act?.k === 'dispatch' && <ActionDialog title={`Dispatch ${act.r.no}`} perm="preturn.manage" confirm="Dispatch" onClose={() => setAct(null)} intro={<p>{act.r.lines.some((l: Rec) => l.fromStock) ? 'Goods taken from stock leave the stock ledger now.' : 'These goods were rejected at inspection and never entered stock.'}</p>} fields={[{ key: 'gp', label: 'Gate Pass / Dispatch Ref.', req: true }]} onSubmit={(v) => { dispatchPurchaseReturn(act.r.id, user, v.gp); setAct(null); setMsg({ t: `${act.r.no} dispatched.` }); }} />}
      {act?.k === 'credit' && <ActionDialog title={`Credit note for ${act.r.no}`} perm="preturn.manage" confirm="Save Credit Note" color="#1d7a43" onClose={() => setAct(null)} intro={<p>Return value {rs(act.r.amount)}. The credit is set off against this vendor's next invoice for the same PO.</p>} fields={[{ key: 'no', label: 'Credit Note No.', req: true }, { key: 'amt', label: 'Credit Amount', req: true, type: 'number', initial: String(act.r.amount) }]} onSubmit={(v) => { closePurchaseReturn(act.r.id, user, v.no, v.amt); setAct(null); setMsg({ t: `Credit note recorded for ${act.r.no}.` }); }} />}
    </InvPage>
  );
}
export { XCircle };
