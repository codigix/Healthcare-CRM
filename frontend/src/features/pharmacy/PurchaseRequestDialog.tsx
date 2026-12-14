"use client";

import React, { useState } from 'react';
import { Plus, Send, Trash2 } from 'lucide-react';
import { useInv, addDays, byId, today, type Rec } from '@/data/inventory/store';
import { avgRate, lastRate, onHand } from '@/data/inventory/stock';
import { PRIORITIES } from '@/data/inventory/requests';
import { useDb } from '@/data/db';
import { usePh, getPh } from '@/data/pharmacy/store';
import { emptyMed, onOrderQty, pharmacyStore, raisePurchaseRequest, saveMedicine, type PurchaseLine } from '@/data/pharmacy/engine';
import { Btn, Dialog, Fld, Footer, IconBtn, PPBtn, Section, errText, rs, usePhUser } from './ui';

/** Raise a Purchase Request for the pharmacy. It goes to Inventory procurement for review, quotations, PO and GRN. */
export function PurchaseRequestDialog({ lines: start, reason, onClose, onDone }: { lines: PurchaseLine[]; reason: string; onClose: () => void; onDone: (pr: Rec) => void }) {
  const inv = useInv(); const ph = usePh(); const user = usePhUser();
  const wh = pharmacyStore(inv)?.id || '';
  const rate = (id: string) => String(lastRate(inv, id) || avgRate(inv, id) || '');
  const [lines, setLines] = useState<PurchaseLine[]>(() => (start.length ? start : [{ itemId: '', qty: '', estRate: '' }]).map((l) => ({ ...l, estRate: l.estRate || (l.itemId ? rate(l.itemId) : '') })));
  const [priority, setPriority] = useState('Urgent'); const [req, setReq] = useState(addDays(today(), 3)); const [just, setJust] = useState(reason); const [err, setErr] = useState('');
  const medItems = Array.from(new Set(Object.values(ph.links)));
  const db = useDb(); const [rxNo, setRxNo] = useState('');
  const rxOpts = db.pharmacyOrders.filter((o) => o.rxNo).map((o) => { const p = db.patients.find((x) => x.id === o.patientId); return { id: o.id, rxNo: String(o.rxNo), label: `${o.rxNo}${p ? ` · ${[p.firstName, p.lastName].filter(Boolean).join(' ')}` : ''}` }; });
  const [rxNote, setRxNote] = useState('');
  // Choosing a prescription fetches its medicines that are out of stock (or short) in the pharmacy store, with the quantity still needed.
  const pickRx = (no: string) => {
    setRxNo(no); setRxNote('');
    if (!no) return;
    const order = db.pharmacyOrders.find((o) => String(o.rxNo) === no); if (!order) return;
    const need = new Map<string, number>(); const fresh: PurchaseLine[] = [];
    for (const ln of (order.lines || []) as Rec[]) {
      const med = db.medicineStock.find((m) => String(m.name).toLowerCase() === String(ln.medicine).toLowerCase());
      const itemId = med ? ph.links[med.id] : '';
      if (!itemId) { const q = Number(ln.prescribedQty || 0) - Number(ln.dispensedQty || 0); if (q > 0) fresh.push({ itemId: '', qty: String(q), estRate: '', text: String(ln.medicine) } as PurchaseLine); continue; }
      const short = Number(ln.prescribedQty || 0) - Number(ln.dispensedQty || 0) - onHand(inv, itemId, wh);
      if (short > 0) need.set(itemId, (need.get(itemId) || 0) + short);
    }
    if (!need.size && !fresh.length) { setRxNote('All medicines of this prescription are in stock.'); return; }
    const fetched = [...Array.from(need.entries()).map(([itemId, q]) => ({ itemId, qty: String(q), estRate: rate(itemId), text: byId(inv.items, itemId)?.name || '' } as PurchaseLine)), ...fresh];
    setLines((cur) => [...cur.filter((l: any) => l.itemId && !need.has(l.itemId)), ...fetched]);
    setRxNote(`${fetched.length} medicine(s) fetched from ${no}.${fresh.length ? ` ${fresh.length} new (enter the rate).` : ''}`);
  };
  const medOpts = inv.items.filter((x) => x.status === 'Active' && medItems.includes(x.id)).map((x) => ({ id: x.id, name: x.name, label: `${x.code} · ${x.name}` }));
  const set = (i: number, p: Partial<PurchaseLine>) => setLines(lines.map((l, j) => (j === i ? { ...l, ...p } : l)));
  const total = lines.reduce((a, l) => a + Number(l.qty || 0) * Number(l.estRate || 0), 0);
  const submit = () => {
    setErr('');
    const fresh = lines.filter((l: any) => !l.itemId && l.text?.trim());
    const noRate = fresh.find((l) => !(Number(l.estRate) > 0));
    if (noRate) { setErr(`Enter the estimated rate for the new medicine "${(noRate as any).text.trim()}".`); return; }
    try {
      // A medicine that is not in the Medicine Master yet is added to it first (so procurement, PO and GRN have an item to work with).
      const use = lines.map((l: any) => {
        if (l.itemId || !l.text?.trim()) return l;
        const nm = String(l.text).trim(); const r = String(Number(l.estRate));
        const old = db.medicineStock.find((m) => String(m.name).toLowerCase() === nm.toLowerCase());
        let id = old ? ph.links[old.id] : '';
        if (!id) { const row = saveMedicine({ ...emptyMed(), name: nm, generic: nm, strength: '-', category: 'General', manufacturer: 'Not specified', unitPrice: r, mrp: r, minStock: '0', reorderLevel: '5', maxStock: '1000' }, user); id = getPh().links[row.id]; }
        return { ...l, itemId: id };
      });
      const pr = raisePurchaseRequest({ priority, requiredDate: req, justification: rxNo ? `${just.trim()} (Prescription ${rxNo})` : just }, use, user); onDone(pr);
    } catch (e) { setErr(errText(e)); }
  };
  return (
    <Dialog title="Raise Purchase Request · Pharmacy" onClose={onClose} testid="prq" width={980}>
      {err && <p className="evs-note bad" role="alert" data-testid="prq-error">{err}</p>}
      <p className="evs-sub" style={{ marginBottom: 8 }}>The request goes to Procurement for review, vendor quotations and a purchase order. Goods received against it (GRN) into the Main Pharmacy Store update the pharmacy stock automatically.</p>
      <Section title="Request Details">
        <div className="evs-grid3">
          <Fld label="Department"><input className="evs-ro" readOnly value="Pharmacy" /></Fld>
          <Fld label="Priority" req><select value={priority} onChange={(e) => { setPriority(e.target.value); if (e.target.value === 'Emergency') setReq(today()); }} data-testid="prq-priority">{PRIORITIES.map((p) => <option key={p}>{p}</option>)}</select></Fld>
          <Fld label="Required By" req><input type="date" min={today()} value={req} onChange={(e) => setReq(e.target.value)} data-testid="prq-date" /></Fld>
          <Fld label="Prescription (Queue No.)" hint={rxNote || 'Optional: fetches the out-of-stock medicines'}><select value={rxNo} onChange={(e) => pickRx(e.target.value)} data-testid="prq-rx" style={{ minWidth: 260 }}><option value="">Select prescription (optional)</option>{rxOpts.map((o) => <option key={o.id} value={o.rxNo}>{o.label}</option>)}</select></Fld>
          <Fld label="Justification" req wide hint="At least 10 characters."><textarea rows={2} value={just} onChange={(e) => setJust(e.target.value)} data-testid="prq-just" /></Fld>
        </div>
      </Section>
      <Section title="Medicines" right={<Btn small onClick={() => setLines([...lines, { itemId: '', qty: '', estRate: '' }])}><Plus size={13} /><span>Add medicine</span></Btn>}>
        <table className="evs-table inv-grid"><thead><tr>{['Medicine', 'Pharmacy Stock', 'Central Store', 'On Order', 'Qty', 'Est. Rate', 'Amount', ''].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{lines.map((l, i) => { const it = byId(inv.items, l.itemId); return (
            <tr key={i}><td>{l.orderId ? <b>{it?.name}</b> : <><input list="prq-meds" autoComplete="off" value={(l as any).text ?? it?.name ?? ''} placeholder="Search or type medicine name" data-testid={`prq-item-${i}`} style={{ width: 260 }}
                onChange={(e) => { const t = e.target.value; const f = medOpts.find((o) => o.label.toLowerCase() === t.trim().toLowerCase() || String(o.name).toLowerCase() === t.trim().toLowerCase()); set(i, { text: t, itemId: f ? f.id : '', ...(f ? { estRate: rate(f.id) } : {}) } as any); }} />
                {!l.itemId && (l as any).text?.trim() && <div style={{ color: '#1b5fa8', fontSize: 10.5 }}>New medicine: it will be added to the Medicine Master. Enter qty and rate.</div>}</>}{l.remarks && <div className="evs-sub">{l.remarks}</div>}</td>
              <td>{it ? onHand(inv, it.id, wh) : '-'}</td><td>{it ? onHand(inv, it.id) - onHand(inv, it.id, wh) : '-'}</td><td>{it ? onOrderQty(inv, it.id, wh) : '-'}</td>
              <td style={{ width: 90 }}><input type="number" min={1} value={l.qty} onChange={(e) => set(i, { qty: e.target.value })} data-testid={`prq-qty-${i}`} /></td>
              <td style={{ width: 100 }}><input type="number" min={0} step="0.01" value={l.estRate} onChange={(e) => set(i, { estRate: e.target.value })} data-testid={`prq-rate-${i}`} /></td>
              <td className="num">{rs(Number(l.qty || 0) * Number(l.estRate || 0))}</td>
              <td style={{ width: 36 }}><IconBtn title="Remove" color="#c62828" disabled={lines.length === 1} onClick={() => setLines(lines.filter((_, j) => j !== i))}><Trash2 size={13} /></IconBtn></td></tr>); })}</tbody>
          <tfoot><tr><td colSpan={6}>Estimated total</td><td className="num">{rs(total)}</td><td /></tr></tfoot></table>
        <datalist id="prq-meds">{medOpts.map((o) => <option key={o.id} value={o.label} />)}</datalist>
      </Section>
      <Footer><Btn color="#6b7480" onClick={onClose}><span>Cancel</span></Btn><PPBtn perm="purchase.create" onClick={submit} testid="prq-submit"><Send size={13} /><span>Submit for Procurement Review</span></PPBtn></Footer>
    </Dialog>
  );
}
