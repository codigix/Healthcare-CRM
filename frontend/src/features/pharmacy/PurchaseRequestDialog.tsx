"use client";

import React, { useState } from 'react';
import { Plus, Send, Trash2 } from 'lucide-react';
import { useInv, addDays, byId, today, type Rec } from '@/data/inventory/store';
import { avgRate, lastRate, onHand } from '@/data/inventory/stock';
import { PRIORITIES } from '@/data/inventory/requests';
import { usePh } from '@/data/pharmacy/store';
import { onOrderQty, pharmacyStore, raisePurchaseRequest, type PurchaseLine } from '@/data/pharmacy/engine';
import { ItemPicker } from '@/features/inventory/ui';
import { Btn, Dialog, Fld, Footer, IconBtn, PPBtn, Section, errText, rs, usePhUser } from './ui';

/** Raise a Purchase Request for the pharmacy. It goes to Inventory procurement for review, quotations, PO and GRN. */
export function PurchaseRequestDialog({ lines: start, reason, onClose, onDone }: { lines: PurchaseLine[]; reason: string; onClose: () => void; onDone: (pr: Rec) => void }) {
  const inv = useInv(); const ph = usePh(); const user = usePhUser();
  const wh = pharmacyStore(inv)?.id || '';
  const rate = (id: string) => String(lastRate(inv, id) || avgRate(inv, id) || '');
  const [lines, setLines] = useState<PurchaseLine[]>(() => (start.length ? start : [{ itemId: '', qty: '', estRate: '' }]).map((l) => ({ ...l, estRate: l.estRate || (l.itemId ? rate(l.itemId) : '') })));
  const [priority, setPriority] = useState('Urgent'); const [req, setReq] = useState(addDays(today(), 3)); const [just, setJust] = useState(reason); const [err, setErr] = useState('');
  const medItems = Array.from(new Set(Object.values(ph.links)));
  const set = (i: number, p: Partial<PurchaseLine>) => setLines(lines.map((l, j) => (j === i ? { ...l, ...p } : l)));
  const total = lines.reduce((a, l) => a + Number(l.qty || 0) * Number(l.estRate || 0), 0);
  const submit = () => { setErr(''); try { const pr = raisePurchaseRequest({ priority, requiredDate: req, justification: just }, lines, user); onDone(pr); } catch (e) { setErr(errText(e)); } };
  return (
    <Dialog title="Raise Purchase Request · Pharmacy" onClose={onClose} testid="prq" width={980}>
      {err && <p className="evs-note bad" role="alert" data-testid="prq-error">{err}</p>}
      <p className="evs-sub" style={{ marginBottom: 8 }}>The request goes to Procurement for review, vendor quotations and a purchase order. Goods received against it (GRN) into the Main Pharmacy Store update the pharmacy stock automatically.</p>
      <Section title="Request Details">
        <div className="evs-grid3">
          <Fld label="Department"><input className="evs-ro" readOnly value="Pharmacy" /></Fld>
          <Fld label="Priority" req><select value={priority} onChange={(e) => { setPriority(e.target.value); if (e.target.value === 'Emergency') setReq(today()); }} data-testid="prq-priority">{PRIORITIES.map((p) => <option key={p}>{p}</option>)}</select></Fld>
          <Fld label="Required By" req><input type="date" min={today()} value={req} onChange={(e) => setReq(e.target.value)} data-testid="prq-date" /></Fld>
          <Fld label="Justification" req wide hint="At least 10 characters."><textarea rows={2} value={just} onChange={(e) => setJust(e.target.value)} data-testid="prq-just" /></Fld>
        </div>
      </Section>
      <Section title="Medicines" right={<Btn small onClick={() => setLines([...lines, { itemId: '', qty: '', estRate: '' }])}><Plus size={13} /><span>Add medicine</span></Btn>}>
        <table className="evs-table inv-grid"><thead><tr>{['Medicine', 'Pharmacy Stock', 'Central Store', 'On Order', 'Qty', 'Est. Rate', 'Amount', ''].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{lines.map((l, i) => { const it = byId(inv.items, l.itemId); return (
            <tr key={i}><td>{l.orderId ? <b>{it?.name}</b> : <ItemPicker d={inv} value={l.itemId} onChange={(v) => set(i, { itemId: v, estRate: rate(v) })} onlyIds={medItems} width={260} testid={`prq-item-${i}`} />}{l.remarks && <div className="evs-sub">{l.remarks}</div>}</td>
              <td>{it ? onHand(inv, it.id, wh) : '-'}</td><td>{it ? onHand(inv, it.id) - onHand(inv, it.id, wh) : '-'}</td><td>{it ? onOrderQty(inv, it.id, wh) : '-'}</td>
              <td style={{ width: 90 }}><input type="number" min={1} value={l.qty} onChange={(e) => set(i, { qty: e.target.value })} data-testid={`prq-qty-${i}`} /></td>
              <td style={{ width: 100 }}><input type="number" min={0} step="0.01" value={l.estRate} onChange={(e) => set(i, { estRate: e.target.value })} data-testid={`prq-rate-${i}`} /></td>
              <td className="num">{rs(Number(l.qty || 0) * Number(l.estRate || 0))}</td>
              <td style={{ width: 36 }}><IconBtn title="Remove" color="#c62828" disabled={lines.length === 1} onClick={() => setLines(lines.filter((_, j) => j !== i))}><Trash2 size={13} /></IconBtn></td></tr>); })}</tbody>
          <tfoot><tr><td colSpan={6}>Estimated total</td><td className="num">{rs(total)}</td><td /></tr></tfoot></table>
      </Section>
      <Footer><Btn color="#6b7480" onClick={onClose}><span>Cancel</span></Btn><PPBtn perm="purchase.create" onClick={submit} testid="prq-submit"><Send size={13} /><span>Submit for Procurement Review</span></PPBtn></Footer>
    </Dialog>
  );
}
