"use client";

import React, { useMemo } from 'react';
import Link from 'next/link';
import { type LucideIcon, AlertTriangle, BadgeIndianRupee, Boxes, CalendarClock, ClipboardList, PackageCheck, Pill, RotateCcw, ScrollText, ShieldAlert, ShoppingCart, SlidersHorizontal, Truck } from 'lucide-react';
import { useMounted } from '@/features/admin/ui';
import { useDb } from '@/data/db';
import { useInv, today } from '@/data/inventory/store';
import { daysLeft, isExpired, itemOf } from '@/data/inventory/stock';
import { usePh } from '@/data/pharmacy/store';
import { useFin } from '@/data/finance/store';
import { orderAvailability, patientName, pharmacyStore, stockRows, withHospitalBill } from '@/data/pharmacy/engine';
import { Kpi } from '@/features/inventory/ui';
import { Loading, PhPage, PhPill, Section, Stat, Steps, dateTime, fmtDate, rs } from './ui';

export const PHARMACY_PAGES: [string, string, string, LucideIcon][] = [
  ['Medicine Master', '/pharmacy/medicines', 'Medicines, schedules, prices, stock levels', Pill],
  ['Prescription Queue', '/pharmacy/prescription-queue', 'Prescriptions sent by doctors', ClipboardList],
  ['Medicine Dispensing', '/pharmacy/dispensing', 'Batch & expiry checked dispensing', PackageCheck],
  ['Batch Management', '/pharmacy/batches', 'Batch stock, rack, quarantine', Boxes],
  ['Expiry Management', '/pharmacy/expiry', 'Expired and near-expiry stock', CalendarClock],
  ['Stock Management', '/pharmacy/stock', 'Stock summary, ledger, transfers', Truck],
  ['Purchase Management', '/pharmacy/purchase', 'Reorder, PR, PO, GRN tracking', ShoppingCart],
  ['Pharmacy Billing', '/pharmacy/billing', 'Bills, payments, IPD posting', BadgeIndianRupee],
  ['Controlled Drugs', '/pharmacy/controlled-drugs', 'Register, counts, audit trail', ShieldAlert],
  ['Medicine Returns', '/pharmacy/returns', 'Patient and supplier returns', RotateCcw],
  ['Supplier Management', '/pharmacy/suppliers', 'Drug-licensed suppliers', ScrollText],
  ['Stock Adjustment', '/pharmacy/stock-adjustment', 'Approved stock corrections', SlidersHorizontal],
];

export default function PharmacyDashboard() {
  const db = useDb(); const inv = useInv(); const ph = usePh(); const mounted = useMounted(); useFin(); // follows payments of hospital bills
  const rows = useMemo(() => stockRows(db, inv, ph).filter((r) => r.med.status !== 'Inactive'), [db, inv, ph]);
  if (!mounted) return <Loading />;
  const wh = pharmacyStore(inv)?.id || ''; const t = today();
  const open = db.pharmacyOrders.filter((o) => !o.closed && o.status !== 'Cancelled').sort((a, b) => String(a.sentAt || a.createdAt).localeCompare(String(b.sentAt || b.createdAt)));
  const low = rows.filter((r) => ['Out of Stock', 'Below Minimum', 'Reorder'].includes(r.state)).sort((a, b) => a.avail - b.avail);
  const items = new Set(Object.values(ph.links));
  const exp = inv.batches.filter((b) => b.warehouseId === wh && items.has(b.itemId) && b.qty > 0 && b.expiryDate && daysLeft(b) <= 90).sort((a, b) => String(a.expiryDate).localeCompare(String(b.expiryDate)));
  const prs = inv.prs.filter((p) => p.department === 'Pharmacy' && !['Closed', 'Rejected', 'Cancelled'].includes(p.status));
  const bills = ph.bills.map(withHospitalBill);
  const billedToday = ph.bills.filter((b) => b.date === t).reduce((a, b) => a + b.net, 0);
  return (
    <PhPage title="Pharmacy Dashboard" section="Dashboard" testid="phd"
      info={<><Stat label="Stock value" value={rs(rows.reduce((a, r) => a + r.value, 0))} color="#1d7a43" /><Stat label="Medicines" value={rows.length} color="#1e9bea" /></>}>
      <div className="ph-kpis">
        <Kpi label="Prescriptions waiting" value={open.length} color="#1e9bea" />
        <Kpi label="Ready to dispense" value={open.filter((o) => orderAvailability(db, inv, ph, o) === 'All Available').length} color="#1d7a43" />
        <Kpi label="Dispensed today" value={ph.dispenses.filter((d) => d.date === t).length} color="#1d7a43" />
        <Kpi label="Billed today" value={rs(billedToday)} color="#5b4fc7" />
        <Kpi label="Outstanding bills" value={rs(bills.reduce((a, b) => a + (b.balance || 0), 0))} color="#c62828" />
        <Kpi label="Low / out of stock" value={low.length} color="#d98a3a" />
        <Kpi label="Expired batches" value={exp.filter((b) => isExpired(b)).length} color="#c62828" />
        <Kpi label="Open purchase requests" value={prs.length} color="#0d59a0" />
      </div>
      <div style={{ padding: '0 10px' }}>
        <Steps steps={[
          { k: 'Doctor Prescription', done: true, note: `${db.pharmacyOrders.length} received` },
          { k: 'Prescription Queue', done: !open.length, note: `${open.length} waiting` },
          { k: 'Availability Check', done: true, note: `${open.filter((o) => orderAvailability(db, inv, ph, o) !== 'All Available').length} short` },
          { k: 'Batch & Expiry', done: !exp.some((b) => isExpired(b)), note: `${exp.filter((b) => isExpired(b)).length} expired blocked` },
          { k: 'Dispensing', done: true, note: `${ph.dispenses.length} total` },
          { k: 'Billing', done: !bills.some((b) => b.balance > 0), note: `${bills.filter((b) => b.balance > 0).length} unpaid` },
          { k: 'Stock Deduction', done: true, note: 'Automatic' },
        ]} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: 8, padding: '0 10px 10px' }}>
        {PHARMACY_PAGES.map(([label, href, sub, Icon]) => <Link key={href} href={href} className="inv-kpi" style={{ display: 'flex', gap: 10, alignItems: 'center', borderLeft: '4px solid #1e9bea' }} data-testid={`phd-link-${href.split('/').pop()}`}><Icon size={20} /><span style={{ display: 'block' }}><b style={{ fontSize: 13 }}>{label}</b><span>{sub}</span></span></Link>)}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(380px, 1fr))', gap: 12, padding: '0 10px 12px' }}>
        <Section title={`Prescriptions Waiting (${open.length})`} right={<Link href="/pharmacy/prescription-queue" className="evs-link" style={{ fontSize: 12 }}>Open queue</Link>}>
          <table className="evs-table"><thead><tr>{['Rx No.', 'Patient', 'Received', 'Availability'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>{open.slice(0, 8).map((o) => <tr key={o.id}><td><Link className="evs-link" href={`/pharmacy/dispensing?order=${o.id}`}>{o.rxNo}</Link></td><td>{patientName(db, o.patientId)}</td><td>{dateTime(o.sentAt || o.createdAt)}</td><td><PhPill status={orderAvailability(db, inv, ph, o)} /></td></tr>)}
              {!open.length && <tr><td colSpan={4} className="evs-none">No prescription waiting.</td></tr>}</tbody></table>
        </Section>
        <Section title={`Low Stock (${low.length})`} right={<Link href="/pharmacy/purchase" className="evs-link" style={{ fontSize: 12 }}>Raise purchase request</Link>}>
          <table className="evs-table"><thead><tr>{['Medicine', 'Available', 'Reorder', 'On Order', 'Level'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>{low.slice(0, 8).map((r) => <tr key={r.med.id}><td>{r.med.name}</td><td><b>{r.avail}</b></td><td>{r.item.reorderLevel}</td><td>{r.onOrder || '-'}</td><td><PhPill status={r.state} /></td></tr>)}
              {!low.length && <tr><td colSpan={5} className="evs-none">All medicines are above their reorder level.</td></tr>}</tbody></table>
        </Section>
        <Section title={`Expiring within 90 days (${exp.length})`} right={<Link href="/pharmacy/expiry" className="evs-link" style={{ fontSize: 12 }}>Expiry management</Link>}>
          <table className="evs-table"><thead><tr>{['Medicine', 'Batch', 'Expiry', 'Qty', ''].map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>{exp.slice(0, 8).map((b) => <tr key={b.id}><td>{itemOf(inv, b.itemId)?.name}</td><td>{b.batchNo}</td><td>{fmtDate(b.expiryDate)}</td><td>{b.qty}</td><td>{isExpired(b) ? <PhPill status="Expired" /> : <span style={{ color: '#d98a3a', fontWeight: 700 }}>{daysLeft(b)} d</span>}</td></tr>)}
              {!exp.length && <tr><td colSpan={5} className="evs-none">Nothing expires in the next 90 days.</td></tr>}</tbody></table>
        </Section>
        <Section title={`Purchase Pipeline (${prs.length} open)`} right={<Link href="/pharmacy/purchase/requests" className="evs-link" style={{ fontSize: 12 }}>Purchase management</Link>}>
          <table className="evs-table"><thead><tr>{['PR No.', 'Date', 'Estimate', 'Status'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>{prs.slice(-8).reverse().map((p) => <tr key={p.id}><td>{p.no}</td><td>{fmtDate(p.date)}</td><td>{rs(p.estimate)}</td><td><PhPill status={p.status} /></td></tr>)}
              {!prs.length && <tr><td colSpan={4} className="evs-none">No open purchase request.</td></tr>}</tbody></table>
        </Section>
      </div>
      {!wh && <p className="ph-warn" style={{ margin: 10 }}><AlertTriangle size={13} style={{ display: 'inline' }} /> No Pharmacy Store warehouse is set up in Inventory, so stock cannot be shown.</p>}
    </PhPage>
  );
}
