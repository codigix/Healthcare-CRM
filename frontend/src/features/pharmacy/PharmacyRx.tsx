"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import { ClipboardList, PackageCheck, Pill as PillIcon, Receipt, Search } from 'lucide-react';
import { useAuthStore } from '@/lib/store';
import { useDb, DbError, type Row } from '@/data/db';
import { dateTimeOf, fullName, patientOf, staffName } from '@/data/receptionActions';
import { dispense, markUnavailable, restockMedicine, stockFor } from '@/data/consultation';
import { downloadPdf, printPdf, viewPdf } from '@/data/prescriptionPdf';
import { Tabs, useMounted } from '@/features/admin/ui';
import { Alert, Pill, SmallBtn, btnGhost, btnPrimary, inputCls } from '@/features/reception/parts';

const card = 'bg-dark-secondary border border-gray-800 rounded-2xl';
const msg = (e: unknown) => (e instanceof DbError ? e.message : 'Something went wrong. Please try again.');
const tone = (s: string) => (s === 'Dispensed' ? 'Completed' : s === 'Partially dispensed' || s === 'Partial' ? 'In consultation' : s === 'Cancelled' || s === 'Unavailable' ? 'Cancelled' : 'Checked-in');

/** The pharmacy's view of prescriptions sent by doctors: verify stock, dispense (fully or partly), bill, and keep the stock ledger. */
export default function PharmacyRx({ tab = 'incoming' }: { tab?: 'incoming' | 'dispensed' | 'stock' }) {
  const db = useDb();
  const mounted = useMounted();
  const user = useAuthStore((s) => s.user);
  const [open, setOpen] = useState('');
  const [qtys, setQtys] = useState<Record<string, string>>({});
  const [flash, setFlash] = useState<{ k: 'ok' | 'err'; t: string } | null>(null);
  const [q, setQ] = useState('');
  const [add, setAdd] = useState<Record<string, string>>({});
  if (!mounted) return <div className="py-16 text-center text-sm text-gray-400">Loading...</div>;

  const by = user?.name || 'Pharmacist';
  const orders = [...db.pharmacyOrders].sort((a, b) => String(b.sentAt).localeCompare(String(a.sentAt)));
  const incoming = orders.filter((o) => !o.closed && o.status !== 'Cancelled');
  const finished = orders.filter((o) => o.closed || o.status === 'Cancelled');
  const match = (o: Row) => !q.trim() || `${fullName(patientOf(db, o.patientId))} ${patientOf(db, o.patientId)?.uhid} ${o.rxNo} ${o.billNo}`.toLowerCase().includes(q.trim().toLowerCase());
  const key = (o: Row, i: number) => `${o.id}:${i}`;
  const run = (fn: () => void, ok: string) => { try { fn(); setFlash({ k: 'ok', t: ok }); } catch (e) { setFlash({ k: 'err', t: msg(e) }); } };

  const dispenseAll = (o: Row) => {
    const lines = o.lines.map((l: any, i: number) => ({ index: i, qty: Number(qtys[key(o, i)] ?? Math.min(l.prescribedQty - l.dispensedQty, Number(stockFor(db, l)?.stock ?? 0))) || 0 })).filter((x: any) => x.qty > 0);
    run(() => { dispense(o.id, lines, by); setQtys({}); }, `Dispensed for ${o.rxNo}`);
  };

  const orderCard = (o: Row) => {
    const p = patientOf(db, o.patientId); const isOpen = open === o.id;
    return (
      <section key={o.id} className={`${card} p-5`} data-order={o.id}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0"><p className="font-semibold text-white">{o.rxNo} <span className="font-normal text-gray-500">· {fullName(p)} ({p?.uhid})</span></p><p className="text-xs text-gray-500">Dr. {String(staffName(db, o.doctorId)).replace(/^Dr\.?\s*/, '')} · sent {dateTimeOf(o.sentAt)} · {o.lines.length} medicine{o.lines.length === 1 ? '' : 's'}{o.billNo ? ` · Bill ${o.billNo} (Rs. ${o.billAmount})` : ''}</p></div>
          <div className="flex items-center gap-2"><Pill value={tone(o.status)} label={o.status} /><button type="button" onClick={() => setOpen(isOpen ? '' : o.id)} className={btnPrimary} data-testid={`open-${o.rxNo}`}>{isOpen ? 'Close' : o.closed || o.status === 'Cancelled' ? 'View' : 'Verify and dispense'}</button></div>
        </div>
        {isOpen && (
          <div className="mt-4 space-y-3">
            <div className="overflow-x-auto"><table className="w-full text-sm" data-testid="dispense-table"><thead><tr className="text-left">{['Medicine', 'Dosage', 'Prescribed', 'Dispensed', 'In stock', 'Availability', 'Dispense now', ''].map((h) => <th key={h} className="px-3 py-2">{h}</th>)}</tr></thead>
              <tbody>{o.lines.map((l: any, i: number) => { const s = stockFor(db, l); const left = l.prescribedQty - l.dispensedQty; const stock = Number(s?.stock ?? 0); const done = l.status === 'Dispensed' || l.status === 'Unavailable' || o.closed || o.status === 'Cancelled';
                const avail = l.status === 'Unavailable' ? 'Marked unavailable' : l.status === 'Dispensed' ? 'Done' : !s ? 'Not in stock list' : stock >= left ? 'Available' : stock > 0 ? `Only ${stock}` : 'Out of stock'; return (
                <tr key={i} className="border-b border-gray-800" data-line={i}>
                  <td className="px-3 py-2 text-white">{l.medicine}{l.strength ? ` ${l.strength}` : ''}<span className="block text-[11px] text-gray-400">{[l.route, l.frequency, `${l.duration} days`, l.food, l.notes].filter(Boolean).join(' · ')}</span></td><td className="px-3 py-2">{l.dosage}</td><td className="px-3 py-2">{l.prescribedQty}</td><td className="px-3 py-2">{l.dispensedQty}</td><td className="px-3 py-2">{s ? stock : '-'}</td>
                  <td className="px-3 py-2"><Pill value={avail === 'Available' || avail === 'Done' ? 'Completed' : avail.startsWith('Only') ? 'Checked-in' : 'Cancelled'} label={avail} />{l.note && <span className="block text-[11px] text-gray-400">{l.note}</span>}</td>
                  <td className="px-3 py-2">{done ? '-' : <input type="number" min={0} max={Math.min(left, stock)} value={qtys[key(o, i)] ?? String(Math.max(0, Math.min(left, stock)))} onChange={(e) => setQtys((x) => ({ ...x, [key(o, i)]: e.target.value }))} className={`${inputCls} !w-24`} data-testid={`qty-${i}`} />}</td>
                  <td className="px-3 py-2 text-right">{!done && <SmallBtn tone="red" onClick={() => run(() => markUnavailable(o.id, i, stock <= 0 ? 'Out of stock' : 'Not supplied'), `${l.medicine} marked unavailable`)} data-testid={`unavail-${i}`}>Mark unavailable</SmallBtn>}</td>
                </tr>); })}</tbody></table></div>
            {!o.closed && o.status !== 'Cancelled' && <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-gray-500">Partial dispensing is allowed: enter what you can supply now. The order stays open for the rest.</p><button type="button" onClick={() => dispenseAll(o)} className={btnPrimary} data-testid="dispense-btn"><PackageCheck size={16} /> Dispense and bill</button></div>}
            {o.billNo && <div className="flex items-center gap-3 p-3 rounded-xl bg-[#e9fbfa] text-sm" data-testid="bill"><Receipt size={16} className="text-[#0e4f55]" /><span className="text-white">Pharmacy bill <b>{o.billNo}</b></span><span className="text-gray-500">{o.lines.filter((l: any) => l.dispensedQty > 0).map((l: any) => `${l.medicine} x${l.dispensedQty}`).join(', ')}</span><b className="ml-auto text-white">Rs. {o.billAmount}</b></div>}
            {(() => { const rx = db.prescriptions.find((r) => r.id === o.prescriptionId); return rx?.pdfData ? <div className="flex gap-2"><button type="button" className={btnGhost} onClick={() => viewPdf(rx.pdfData)}>View prescription PDF</button><button type="button" className={btnGhost} onClick={() => downloadPdf(rx.pdfData, rx.pdfFileName)}>Download</button><button type="button" className={btnGhost} onClick={() => printPdf(rx.pdfData)}>Print</button></div> : null; })()}
          </div>)}
      </section>
    );
  };

  const search = <div className="relative max-w-sm"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search patient, UHID, Rx or bill no." className="pl-9 pr-3 py-2 w-full text-sm" data-testid="pharm-search" /></div>;
  const incomingTab = <div className="space-y-4" data-testid="incoming">{search}{incoming.filter(match).map(orderCard)}{!incoming.filter(match).length && <p className={`${card} p-10 text-center text-sm text-gray-500`}>No prescription is waiting. Approved prescriptions from doctors appear here by themselves.</p>}</div>;
  const dispensedTab = <div className="space-y-4" data-testid="dispensed">{search}{finished.filter(match).map(orderCard)}{!finished.filter(match).length && <p className={`${card} p-10 text-center text-sm text-gray-500`}>Nothing dispensed yet.</p>}</div>;
  const ledger = [...db.stockLedger].sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 40);
  const low = db.medicineStock.filter((m) => Number(m.stock) <= Number(m.reorderLevel || 0));
  const stockTab = (
    <div className="space-y-6" data-testid="stock-tab">
      {low.length > 0 && <Alert kind="warn">{low.length} medicine{low.length === 1 ? ' is' : 's are'} at or below the reorder level: {low.map((m) => m.name).join(', ')}.</Alert>}
      <section className={`${card} overflow-hidden`}><div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left">{['Medicine', 'Generic', 'Form', 'In stock', 'Reorder at', 'Unit price', 'Add stock'].map((h) => <th key={h} className="px-4 py-3">{h}</th>)}</tr></thead>
        <tbody>{db.medicineStock.filter((m) => !q.trim() || `${m.name} ${m.generic}`.toLowerCase().includes(q.trim().toLowerCase())).map((m) => (
          <tr key={m.id} className="border-b border-gray-800" data-med={m.name}><td className="px-4 py-2 text-white">{m.name}</td><td className="px-4 py-2">{m.generic}</td><td className="px-4 py-2">{m.form}</td>
            <td className={`px-4 py-2 font-medium ${Number(m.stock) <= Number(m.reorderLevel) ? 'text-red-500' : 'text-white'}`}>{m.stock}</td><td className="px-4 py-2">{m.reorderLevel}</td><td className="px-4 py-2">Rs. {m.unitPrice}</td>
            <td className="px-4 py-2"><span className="flex gap-2"><input type="number" min={1} value={add[m.id] || ''} onChange={(e) => setAdd((x) => ({ ...x, [m.id]: e.target.value }))} className={`${inputCls} !w-20`} placeholder="Qty" /><SmallBtn onClick={() => run(() => { restockMedicine(m.id, Number(add[m.id]), by); setAdd((x) => ({ ...x, [m.id]: '' })); }, `Stock of ${m.name} updated`)}>Add</SmallBtn></span></td></tr>))}</tbody></table></div></section>
      <section className={`${card} p-5`}><h3 className="text-base font-semibold text-white mb-3">Stock ledger</h3>
        <ul className="divide-y divide-gray-800 text-sm" data-testid="ledger">{ledger.map((l) => <li key={l.id} className="py-2 flex flex-wrap items-center gap-3"><Pill value={l.type === 'OUT' ? 'Cancelled' : 'Completed'} label={l.type} /><span className="text-white">{l.medicineName}</span><span className="text-gray-500">{l.type === 'OUT' ? '-' : '+'}{l.quantity} (balance {l.balance})</span><span className="text-gray-400 text-xs">{l.reference} · {l.by} · {dateTimeOf(l.at)}</span></li>)}{!ledger.length && <li className="py-6 text-center text-gray-500">No stock movement yet.</li>}</ul></section>
    </div>
  );

  return (
    <div className="space-y-5">
      <div><h1 className="text-2xl font-semibold text-white flex items-center gap-2"><ClipboardList size={24} className="text-blue-500" />Prescription Queue</h1>
        <p className="text-sm text-gray-400 mt-1">Prescriptions approved by doctors arrive here automatically. Verify stock, dispense, bill, and the doctor and patient see the status at once.</p></div>
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4" data-testid="pharm-tiles">{[['Waiting', incoming.filter((o) => o.status === 'Pending').length, PillIcon], ['Partially dispensed', incoming.filter((o) => o.status === 'Partially dispensed').length, PackageCheck], ['Completed', finished.filter((o) => o.status === 'Dispensed' || o.closed).length, Receipt], ['Low stock', low.length, ClipboardList]].map(([l, n, I]: any) => <div key={l} className={`${card} p-5`}><div className="flex items-center gap-2 text-sm text-gray-400"><I size={16} />{l}</div><p className="text-3xl font-semibold text-white mt-3">{n}</p></div>)}</div>
      {flash && <Alert kind={flash.k}><span data-testid="pharm-flash">{flash.t}</span></Alert>}
      <Tabs key={tab} tabs={(tab === 'dispensed' ? [{ id: 'd', label: `Dispensed (${finished.length})`, node: dispensedTab }, { id: 'i', label: `Incoming (${incoming.length})`, node: incomingTab }, { id: 's', label: 'Stock and ledger', node: stockTab }] : tab === 'stock' ? [{ id: 's', label: 'Stock and ledger', node: stockTab }, { id: 'i', label: `Incoming (${incoming.length})`, node: incomingTab }, { id: 'd', label: `Dispensed (${finished.length})`, node: dispensedTab }] : [{ id: 'i', label: `Incoming (${incoming.length})`, node: incomingTab }, { id: 'd', label: `Dispensed (${finished.length})`, node: dispensedTab }, { id: 's', label: 'Stock and ledger', node: stockTab }])} />
      <p className="text-xs text-gray-400">Patient: <Link href="/front-office/search" className="underline">find a patient</Link> to see their prescription history.</p>
    </div>
  );
}
