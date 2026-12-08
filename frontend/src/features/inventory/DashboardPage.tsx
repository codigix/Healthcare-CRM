"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertTriangle, ArrowRight, Download, RotateCcw } from 'lucide-react';
import { useMounted } from '@/features/admin/ui';
import { exportInventoryJson, resetInventory, today, useInv } from '@/data/inventory/store';
import { type Perm, can } from '@/data/inventory/roles';
import { activeItems, daysLeft, isExpired, onHand, stockState } from '@/data/inventory/stock';
import { balanceOf, isOverdue } from '@/data/inventory/accounts';
import { Btn, Dialog, InvPage, Kpi, Note, Section, Stat, fmtDate, itemName, rs, useInvUser, whName, type Msg } from './ui';

type Task = { label: string; n: number; href: string; perm: Perm; color: string };

export function InventoryDashboardPage() {
  const d = useInv(); const mounted = useMounted(); const user = useInvUser(); const router = useRouter();
  const [msg, setMsg] = useState<Msg>(null); const [reset, setReset] = useState(false);
  if (!mounted) return <div className="evs"><p className="evs-hint">Loading...</p></div>;
  const stockValue = d.batches.filter((b) => b.qty > 0).reduce((a, b) => a + b.qty * b.rate, 0);
  const low = activeItems(d).map((it) => ({ it, q: onHand(d, it.id), st: stockState(it, onHand(d, it.id)) })).filter((x) => ['Out of Stock', 'Below Minimum', 'Reorder'].includes(x.st));
  const expiring = d.batches.filter((b) => b.qty > 0 && b.expiryDate && !isExpired(b) && daysLeft(b) <= 90).sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
  const expired = d.batches.filter((b) => b.qty > 0 && isExpired(b));
  const month = today().slice(0, 7);
  const monthPurchase = d.grns.filter((g) => g.status === 'GRN Generated' && String(g.grnAt || '').slice(0, 7) === month).reduce((a, g) => a + g.lines.reduce((s: number, l: any) => s + l.acceptedQty * l.rate, 0), 0);
  const monthIssue = d.ledger.filter((l) => l.refType === 'Stock Issue' && String(l.date).slice(0, 7) === month).reduce((a, l) => a + (l.qtyOut || 0) * l.rate, 0);
  const outstanding = d.invoices.filter((i) => ['Sent to Accounts', 'Partially Paid'].includes(i.status)).reduce((a, i) => a + balanceOf(i), 0);

  const tasks: Task[] = [
    { label: 'Requests waiting for issue', n: d.requests.filter((r) => ['Submitted', 'Partially Issued'].includes(r.status)).length, href: '/inventory/requests/issue', perm: 'stock.issue', color: '#1e9bea' },
    { label: 'Purchase requisitions to approve', n: d.prs.filter((p) => p.status === 'Pending Approval').length, href: '/inventory/procurement/approval', perm: 'pr.approve', color: '#d98a3a' },
    { label: 'Approved PRs without RFQ / PO', n: d.prs.filter((p) => p.status === 'Approved').length, href: '/inventory/procurement/rfq', perm: 'rfq.manage', color: '#5b4fc7' },
    { label: 'RFQs waiting for quotations / selection', n: d.rfqs.filter((r) => ['Sent', 'Quotations Received'].includes(r.status)).length, href: '/inventory/procurement/comparison', perm: 'quote.select', color: '#5b4fc7' },
    { label: 'Draft POs to approve', n: d.pos.filter((p) => p.status === 'Draft').length, href: '/inventory/procurement/orders', perm: 'po.approve', color: '#d98a3a' },
    { label: 'Approved POs to send to vendor', n: d.pos.filter((p) => p.status === 'Approved').length, href: '/inventory/procurement/orders', perm: 'po.send', color: '#1e9bea' },
    { label: 'POs waiting for goods', n: d.pos.filter((p) => ['Sent to Vendor', 'Partially Received'].includes(p.status)).length, href: '/inventory/receiving/receipt', perm: 'grn.receive', color: '#1e9bea' },
    { label: 'Receipts waiting for inspection', n: d.grns.filter((g) => g.status === 'Pending QC').length, href: '/inventory/receiving/inspection', perm: 'qc.inspect', color: '#d98a3a' },
    { label: 'Inspected receipts waiting for GRN', n: d.grns.filter((g) => g.status === 'Inspected').length, href: '/inventory/receiving/grn', perm: 'grn.generate', color: '#1d7a43' },
    { label: 'Purchase returns to dispatch / close', n: d.purchaseReturns.filter((r) => ['Pending Dispatch', 'Dispatched'].includes(r.status)).length, href: '/inventory/receiving/returns', perm: 'preturn.manage', color: '#c62828' },
    { label: 'Transfers in transit', n: d.transfers.filter((t) => t.status === 'In Transit').length, href: '/inventory/stock/transfer', perm: 'transfer.manage', color: '#1e9bea' },
    { label: 'Adjustments to approve', n: d.adjustments.filter((a) => a.status === 'Pending Approval').length, href: '/inventory/stock/adjustment', perm: 'adjust.approve', color: '#d98a3a' },
    { label: 'Counts to approve', n: d.counts.filter((c) => c.status === 'Submitted').length, href: '/inventory/stock/verification', perm: 'count.approve', color: '#d98a3a' },
    { label: 'Department returns to accept', n: d.deptReturns.filter((r) => r.status === 'Pending').length, href: '/inventory/stock/dept-returns', perm: 'deptreturn.accept', color: '#1e9bea' },
    { label: 'Invoices to verify', n: d.invoices.filter((i) => ['Pending Verification', 'Mismatch'].includes(i.status)).length, href: '/inventory/accounts/verification', perm: 'invoice.verify', color: '#d98a3a' },
    { label: 'Invoices to approve / send', n: d.invoices.filter((i) => ['Verified', 'Approved'].includes(i.status)).length, href: '/inventory/accounts/verification', perm: 'invoice.approve', color: '#5b4fc7' },
    { label: 'Invoices to pay', n: d.invoices.filter((i) => ['Sent to Accounts', 'Partially Paid'].includes(i.status)).length, href: '/inventory/accounts/payments', perm: 'payment.record', color: '#1d7a43' },
    { label: 'Vendors waiting for approval', n: d.vendors.filter((v) => v.status === 'Pending Approval').length, href: '/inventory/masters/vendors', perm: 'vendor.approve', color: '#d98a3a' },
  ];
  const mine = tasks.filter((t) => t.n > 0 && can(user.role, t.perm));
  const pipeline: [string, number, string][] = [
    ['Requests', d.requests.filter((r) => r.status !== 'Draft').length, '/inventory/requests/requirement'], ['Purchase Requisitions', d.prs.length, '/inventory/procurement/requisition'], ['RFQs', d.rfqs.length, '/inventory/procurement/rfq'],
    ['Quotations', d.quotations.length, '/inventory/procurement/quotations'], ['Purchase Orders', d.pos.length, '/inventory/procurement/orders'], ['Goods Receipts', d.grns.length, '/inventory/receiving/receipt'],
    ['GRNs', d.grns.filter((g) => g.status === 'GRN Generated').length, '/inventory/receiving/grn'], ['Invoices', d.invoices.length, '/inventory/accounts/invoice'], ['Paid', d.invoices.filter((i) => i.status === 'Paid').length, '/inventory/accounts/payments'],
  ];
  const exportJson = () => exportInventoryJson();

  return (
    <InvPage title="Inventory Dashboard" section="Dashboard" testid="inv-dash" info={<Stat label="Today" value={fmtDate(today())} color="#0d3b6e" />}>
      <Note msg={msg} testid="inv-dash" />
      <div className="flex flex-wrap gap-2" style={{ padding: '12px 14px 0' }}>
        <Kpi label="Stock value" value={rs(stockValue)} color="#1d7a43" onClick={() => router.push('/inventory/stock/overview')} />
        <Kpi label="Items low / out of stock" value={low.length} color="#c62828" onClick={() => router.push('/inventory/stock/overview')} />
        <Kpi label="Batches expiring in 90 days" value={expiring.length} color="#d98a3a" onClick={() => router.push('/inventory/stock/batches')} />
        <Kpi label="Expired batches in stock" value={expired.length} color="#c62828" onClick={() => router.push('/inventory/stock/batches')} />
        <Kpi label="Purchases this month (GRN)" value={rs(monthPurchase)} color="#1e9bea" onClick={() => router.push('/inventory/mis/purchase')} />
        <Kpi label="Issued this month" value={rs(monthIssue)} color="#5b4fc7" onClick={() => router.push('/inventory/mis/consumption')} />
        <Kpi label="Vendor payables" value={rs(outstanding)} color={d.invoices.some(isOverdue) ? '#c62828' : '#d98a3a'} onClick={() => router.push('/inventory/accounts/payments')} />
      </div>
      <div style={{ padding: '0 14px 14px' }}>
        <Section title="Procurement Pipeline">
          <div className="flex flex-wrap items-center gap-1.5">{pipeline.map(([k, n, href], i) => <React.Fragment key={k}>{i > 0 && <ArrowRight size={14} color="#8fa3b8" />}<Link href={href} className="inv-kpi" style={{ minWidth: 110, borderLeft: '4px solid #1e9bea' }}><b>{n}</b><span>{k}</span></Link></React.Fragment>)}</div>
        </Section>
        <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))' }}>
          <Section title={`My Tasks · ${user.role}`}>
            {mine.length ? <table className="evs-table"><tbody>{mine.map((t) => <tr key={t.label}><td><Link href={t.href} className="evs-link">{t.label}</Link></td><td style={{ width: 60, textAlign: 'right' }}><b style={{ color: t.color, fontSize: 15 }}>{t.n}</b></td></tr>)}</tbody></table>
              : <p className="evs-hint">Nothing is waiting for {user.role}. Change "Working as" above to see other roles' tasks.</p>}
          </Section>
          <Section title="Reorder Alerts">
            <table className="evs-table"><thead><tr><th>Item</th><th>On hand</th><th>Reorder</th><th>Level</th></tr></thead>
              <tbody>{low.slice(0, 8).map((x) => <tr key={x.it.id}><td>{x.it.name}</td><td>{x.q}</td><td>{x.it.reorderLevel}</td><td style={{ color: x.st === 'Reorder' ? '#d98a3a' : '#c62828', fontWeight: 700 }}>{x.st}</td></tr>)}
                {!low.length && <tr><td colSpan={4} className="evs-none">All items are above the reorder level.</td></tr>}</tbody></table>
            {low.length > 0 && <Link href="/inventory/procurement/requisition" className="evs-link" style={{ fontSize: 12 }}>Raise purchase requisition →</Link>}
          </Section>
          <Section title="Expiry Alerts">
            <table className="evs-table"><thead><tr><th>Item</th><th>Batch</th><th>Warehouse</th><th>Expiry</th><th>Qty</th></tr></thead>
              <tbody>{[...expired, ...expiring].slice(0, 8).map((b) => <tr key={b.id}><td>{itemName(d, b.itemId)}</td><td>{b.batchNo}</td><td>{whName(d, b.warehouseId)}</td><td style={{ color: isExpired(b) ? '#c62828' : daysLeft(b) <= 30 ? '#c62828' : '#d98a3a', fontWeight: 700 }}>{isExpired(b) ? 'Expired' : `${daysLeft(b)} d`}</td><td>{b.qty}</td></tr>)}
                {!expired.length && !expiring.length && <tr><td colSpan={5} className="evs-none">No batch expires in the next 90 days.</td></tr>}</tbody></table>
          </Section>
        </div>
        <Section title="Demo Data" right={<span className="flex gap-2"><Btn small onClick={exportJson} testid="inv-export"><Download size={13} /><span>Export JSON</span></Btn><Btn small color="#c62828" onClick={() => setReset(true)} testid="inv-reset"><RotateCcw size={13} /><span>Reset demo data</span></Btn></span>}>
          <p className="evs-sub" style={{ margin: 0 }}>All inventory records are stored as JSON in this browser (no server). Export keeps a copy; reset restores the opening demo data.</p>
        </Section>
      </div>
      {reset && <Dialog title="Reset inventory demo data" onClose={() => setReset(false)} width={480} testid="inv-reset-dlg">
        <p><AlertTriangle size={14} style={{ display: 'inline', color: '#c62828' }} /> Every inventory record entered in this browser will be replaced with the opening demo data. Other modules are not affected.</p>
        <div className="flex justify-end gap-2" style={{ marginTop: 10 }}><Btn color="#6b7480" onClick={() => setReset(false)}><span>Cancel</span></Btn><Btn color="#c62828" onClick={() => { resetInventory(); setReset(false); setMsg({ t: 'Inventory data reset to the opening demo data.' }); }} testid="inv-reset-ok"><span>Reset</span></Btn></div>
      </Dialog>}
    </InvPage>
  );
}
