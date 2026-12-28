"use client";

/**
 * Pharmacy UI kit: one eClinic page frame (breadcrumb, title, blue info strip with the role selector, one-line tabs),
 * one pager, one status badge and one permission-aware button, used by all 12 Pharmacy pages.
 * Form fields, tables, dialogs, search bars and print layout are the same components the Inventory module uses.
 */
import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';
import { useAuthStore } from '@/lib/store';
import { useInv } from '@/data/inventory/store';
import { useDb } from '@/data/db';
import { PH_ROLES, type PhPerm, phCan, phWhoCan, setPhRole, usePhRole } from '@/data/pharmacy/roles';
import { autoMovePharmacyGrns, ensureLinks, syncMirror, type PhUser } from '@/data/pharmacy/engine';
import { Btn, InvStyles, Note as InlineNote, type Msg } from '@/features/inventory/ui';
import { toast } from '@/lib/toast';

export {
  ActionDialog, Bar, Btn, Cell, Dialog, Fld, Footer, IconBtn, InfoBox, LogBtn, LogDialog, Pad, PrintBtn, Section, Stat, Table,
  dateTime, downloadCsv, errText, fmtDate, match, printDoc, qtyU, rs, type Msg, type AField,
} from '@/features/inventory/ui';

/**
 * Result of an action: success is a green toast at the top right (standard for the whole ERP); a failure is also kept as a
 * red banner on the page so the reason stays in view while the form is corrected.
 */
export function Note({ msg, testid }: { msg: Msg; testid: string }) {
  const last = useRef<Msg>(null);
  useEffect(() => {
    if (!msg || last.current === msg) return;
    last.current = msg;
    if (msg.bad) toast.error(msg.t); else toast.success(msg.t);
  }, [msg]);
  return msg?.bad ? <InlineNote msg={msg} testid={testid} /> : null;
}

/** The signed-in user, working as the pharmacy role chosen in the page header. The role is part of the name in logs. */
export function usePhUser(): PhUser {
  const u = useAuthStore((s) => s.user) as { name?: string } | null;
  const role = usePhRole();
  return { name: `${u?.name || 'Pharmacy user'} (${role})`, role, department: 'Pharmacy' };
}
export const usePhCan = () => { const role = usePhRole(); return (p: PhPerm) => phCan(role, p); };

export const Loading = () => <div className="evs"><p className="evs-hint">Loading...</p></div>;

/** Page frame used by every Pharmacy page. */
export function PhPage({ title, section, testid, info, tabs, tab, onTab, actions, children }: {
  title: string; section: string; testid: string; info?: React.ReactNode; tabs?: [string, string][]; tab?: string; onTab?: (k: string) => void; actions?: React.ReactNode; children: React.ReactNode;
}) {
  const role = usePhRole(); const user = usePhUser(); const inv = useInv(); const db = useDb();
  const linked = useRef(false);
  useEffect(() => { if (!linked.current) { linked.current = true; try { ensureLinks(user); } catch { /* shown on the next action */ } } }, [user]);
  // Goods received or moved by Inventory change the pharmacy stock: keep the medicine list that doctors see in step.
  // Goods bought on a Pharmacy purchase request but posted (GRN) into another store are moved into the Pharmacy Store.
  useEffect(() => { try { autoMovePharmacyGrns(user); } catch { /* each GRN can still be moved by hand */ } }, [inv.grns, user.name]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { try { syncMirror(); } catch { /* storage full: shown on the next save */ } }, [inv, db.medicineStock.length]);
  return (
    <div className="evs ph-page" data-testid={testid}>
      <InvStyles />
      <PhStyles />
      <h1 className="evs-h1" style={{ margin: 0 }}>{title}</h1>
      <div className="ph-head">
        <nav className="ph-crumb" aria-label="Breadcrumb"><Link href="/dashboard/pharmacy">Home</Link><span>›</span><Link href="/dashboard/pharmacy">Pharmacy</Link><span>›</span><span>{section}</span><span>›</span><b>{title}</b></nav>
        {actions && <span className="ph-actions">{actions}</span>}
      </div>
      <div className="evs-info" style={{ marginTop: 8 }}>
        <span style={{ marginRight: 'auto', fontWeight: 700, fontSize: 13 }}>Pharmacy Management · {section}</span>
        {info}
        <label className="inline-flex items-center gap-1.5" title="The role you are working as. Buttons for actions this role may not do are switched off.">
          <span>Working as</span>
          <select value={role} onChange={(e) => setPhRole(e.target.value)} className="ph-role" data-testid="ph-role">{PH_ROLES.map((r) => <option key={r}>{r}</option>)}</select>
        </label>
      </div>
      {tabs && <div className="evs-tabs ph-tabs" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }} role="tablist">
        {tabs.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={tab === k} className={`evs-tab ${tab === k ? 'on' : ''}`} onClick={() => onTab?.(k)} data-testid={`${testid}-tab-${k}`}>{l}</button>)}
      </div>}
      <div className="evs-panel" style={{ padding: 0, minHeight: 0 }}>{children}</div>
    </div>
  );
}

/** A button switched off when the current pharmacy role may not do the action. */
export function PPBtn({ perm, children, onClick, color, testid, disabled, title, small }: { perm: PhPerm; children: React.ReactNode; onClick: () => void; color?: string; testid?: string; disabled?: boolean; title?: string; small?: boolean }) {
  const role = usePhRole(); const ok = phCan(role, perm);
  return <Btn onClick={onClick} color={color} testid={testid} small={small} disabled={disabled || !ok} title={!ok ? `Your role (${role}) cannot do this. Allowed: ${phWhoCan(perm)}` : title}>{children}</Btn>;
}

// ---------------------------------------------------------------- pagination
export function usePager<T>(rows: T[], initial = 15) {
  const [page, setPage] = useState(1); const [size, setSize] = useState(initial);
  const pages = Math.max(1, Math.ceil(rows.length / size)); const cur = Math.min(page, pages);
  const offset = (cur - 1) * size;
  return { rows: rows.slice(offset, offset + size), offset, pager: <Pager page={cur} pages={pages} total={rows.length} size={size} onPage={setPage} onSize={(n) => { setSize(n); setPage(1); }} /> };
}
/** Kept with the pager, so it looks the same on pages outside the pharmacy. */
const PAGER_CSS = `
.ph-pager{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;padding:0 10px 12px;font-size:12px;color:#3d4a5c}
.ph-pager select{border:1px solid #b9c4d1;padding:1px 4px;font-size:12px}
.ph-pg{min-width:26px;height:26px;border:1px solid #b9c4d1;background:#fff;color:#0d3b6e;font-size:12px;display:inline-flex;align-items:center;justify-content:center;padding:0 6px}
.ph-pg.on{background:#1e9bea;color:#fff;border-color:#1e9bea;font-weight:700}.ph-pg:disabled{opacity:.4}
`;
function Pager({ page, pages, total, size, onPage, onSize }: { page: number; pages: number; total: number; size: number; onPage: (p: number) => void; onSize: (n: number) => void }) {
  if (!total) return null;
  const from = (page - 1) * size + 1; const to = Math.min(total, page * size);
  const nums = Array.from({ length: pages }, (_, i) => i + 1).filter((n) => n === 1 || n === pages || Math.abs(n - page) <= 2);
  const B = ({ n, children, off, label }: { n: number; children: React.ReactNode; off?: boolean; label: string }) =>
    <button type="button" className={`ph-pg ${n === page && typeof children === 'number' ? 'on' : ''}`} disabled={off} onClick={() => onPage(n)} aria-label={label}>{children}</button>;
  return (
    <div className="ph-pager" data-testid="ph-pager"><style>{PAGER_CSS}</style>
      <span>Showing <b>{from}</b>-<b>{to}</b> of <b>{total}</b></span>
      <span className="flex items-center gap-1">
        <label className="inline-flex items-center gap-1" style={{ marginRight: 8 }}>Rows <select value={size} onChange={(e) => onSize(Number(e.target.value))}>{[10, 15, 25, 50].map((n) => <option key={n}>{n}</option>)}</select></label>
        <B n={1} off={page === 1} label="First page"><ChevronsLeft size={13} /></B><B n={page - 1} off={page === 1} label="Previous page"><ChevronLeft size={13} /></B>
        {nums.map((n, i) => <React.Fragment key={n}>{i > 0 && n - nums[i - 1] > 1 && <span style={{ padding: '0 3px' }}>…</span>}<B n={n} label={`Page ${n}`}>{n}</B></React.Fragment>)}
        <B n={page + 1} off={page === pages} label="Next page"><ChevronRight size={13} /></B><B n={pages} off={page === pages} label="Last page"><ChevronsRight size={13} /></B>
      </span>
    </div>
  );
}

// ---------------------------------------------------------------- status badges
const PILL: Record<string, [string, string, string]> = {
  green: ['#1d7a43', '#e9f7ee', '#b6e0c4'], blue: ['#0d59a0', '#e8f2fd', '#b9d6f2'], amber: ['#9a5a17', '#fdf3e6', '#f0d2a8'],
  red: ['#b3261e', '#fdeceb', '#f3b8b4'], grey: ['#5d6673', '#f1f3f6', '#d5dbe3'], purple: ['#5b4fc7', '#f0eefc', '#cfc9f2'],
};
const TONE: Record<string, string> = {
  Active: 'green', Approved: 'green', Available: 'green', 'All Available': 'green', Dispensed: 'green', Paid: 'green', Completed: 'green', OK: 'green', 'In stock': 'green', Matched: 'green', Received: 'green', 'GRN Generated': 'green', 'Fully Received': 'green', Closed: 'grey', 'Credit Note Received': 'green',
  Pending: 'amber', 'Pending Approval': 'amber', 'Partially dispensed': 'amber', 'Partly Available': 'amber', 'Partial Stock': 'amber', 'Partially Paid': 'amber', Reorder: 'amber', Quarantine: 'amber', 'Short Expiry': 'amber', 'Awaiting Stock': 'amber', 'Pending Dispatch': 'amber', 'Pending QC': 'amber', 'Sent Back': 'amber', 'Partially Received': 'amber', 'Refund Due': 'amber',
  Unpaid: 'red', Rejected: 'red', Cancelled: 'grey', Inactive: 'grey', Expired: 'red', 'Out of Stock': 'red', 'Below Minimum': 'red', 'Not Available': 'red', 'Not in Master': 'red', Unavailable: 'red', Difference: 'red',
  'Posted to IPD Bill': 'purple', 'Posted to OPD Bill': 'purple', 'Over Maximum': 'purple', OPD: 'blue', IPD: 'purple', Draft: 'grey', 'RFQ Created': 'blue', 'PO Created': 'blue', 'Sent to Vendor': 'blue', Inspected: 'blue', Dispatched: 'blue', 'In Transit': 'blue', 'Quotations Received': 'blue', Sent: 'blue',
  'In Pharmacy': 'green', 'Moved to Pharmacy': 'green', 'To Move': 'amber', 'Not Moved': 'grey',
  Valid: 'green', Expiring: 'amber', Missing: 'red', Routine: 'grey', Urgent: 'amber', Emergency: 'red',
  'Schedule H': 'blue', 'Schedule H1': 'red', 'Schedule X': 'red', NDPS: 'red', 'Schedule G': 'blue', OTC: 'green',
};
export const PhPill = ({ status, testid }: { status: string; testid?: string }) => { const [c, bg, bd] = PILL[TONE[status] || 'grey']; return <span className="inv-pill" style={{ color: c, background: bg, borderColor: bd }} data-testid={testid}>{status}</span>; };

/** Workflow strip: each step green when done, red when stopped, grey when not reached. */
export function Steps({ steps }: { steps: { k: string; done: boolean; bad?: boolean; note?: string }[] }) {
  return (
    <ol className="ph-steps">
      {steps.map((s, i) => <li key={s.k} className={s.bad ? 'bad' : s.done ? 'done' : ''}><span className="n">{s.bad ? '✕' : s.done ? '✓' : i + 1}</span><span><b>{s.k}</b>{s.note && <em>{s.note}</em>}</span></li>)}
    </ol>
  );
}

export const PhStyles = () => (
  <style>{`.ph-next{display:inline-flex;align-items:center;gap:5px;white-space:nowrap;padding:5px 10px;font-size:12px;font-weight:600;color:#fff;background:#1e9bea;border:1px solid #1b7fc7;border-radius:3px;text-decoration:none}.ph-next:hover{background:#0d59a0;color:#fff}
.ph-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px}
.ph-actions{display:flex;flex-wrap:wrap;gap:8px;margin-left:auto;justify-content:flex-end}
.ph-page .evs-bar > span:first-child{flex:1 1 auto;min-width:0}
.ph-page .evs-bar select{width:auto;min-width:140px;max-width:220px;flex:0 1 auto}
.ph-page .evs-bar input[type=date]{width:150px}
.ph-page .evs-bar > span:last-child{margin-left:auto}
@media (max-width:760px){.ph-page .evs-bar input,.ph-page .evs-bar select{width:100%!important;max-width:none}.ph-actions{margin-left:0;width:100%}}
.ph-crumb{display:flex;gap:6px;align-items:center;font-size:11.5px;color:#6b7480;margin-bottom:4px;flex-wrap:wrap}.ph-crumb a{color:#1b7fc7}.ph-crumb a:hover{text-decoration:underline}.ph-crumb b{color:#0d3b6e}
.ph-role{border:1px solid #8fb5dc;background:#fff;font-size:12px;padding:2px 4px;color:#0d3b6e;font-weight:600}
.ph-tabs .evs-tab{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ph-steps{display:flex;flex-wrap:wrap;gap:0;list-style:none;margin:0 0 10px;padding:0;border:1px solid #cfd8e3;background:#f8fbfe}
.ph-steps li{flex:1 1 140px;display:flex;gap:8px;align-items:flex-start;padding:8px 10px;border-right:1px solid #dfe6ee;font-size:12px;color:#6b7480}
.ph-steps li:last-child{border-right:0}.ph-steps li b{display:block;color:#3d4a5c;font-size:12px}.ph-steps li em{display:block;font-style:normal;font-size:11px}
.ph-steps .n{flex:none;width:20px;height:20px;border-radius:50%;background:#d5dbe3;color:#fff;font-size:11px;font-weight:700;display:inline-flex;align-items:center;justify-content:center}
.ph-stages li{padding:0}.ph-stages li button{display:flex;gap:8px;align-items:flex-start;width:100%;height:100%;padding:8px 10px;text-align:left;background:none;border:0;cursor:pointer;color:inherit}.ph-stages li:hover{background:#eef5fc}.ph-stages li.on{background:#e3f1fc;box-shadow:inset 0 -3px 0 #1e9bea}.ph-stages li.on b{color:#0d59a0}.ph-stage-n{display:inline-block;min-width:20px;padding:0 6px;margin-left:4px;border-radius:10px;background:#1e9bea;color:#fff;font-size:11px;text-align:center}
.ph-steps li.done .n{background:#1d7a43}.ph-steps li.done b{color:#1d7a43}.ph-steps li.bad .n{background:#c62828}.ph-steps li.bad b{color:#c62828}
.ph-banner{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:4px 16px;background:#f5f8fc;border:1px solid #cfd8e3;border-left:4px solid #1e9bea;padding:8px 12px;margin-bottom:10px;font-size:12px}
.ph-banner span{color:#6b7480;display:block;font-size:10.5px}.ph-banner b{color:#0d3b6e}
.ph-warn{background:#fff8e6;border:1px solid #f0d2a8;color:#7a4a10;padding:6px 10px;font-size:12px;margin:6px 0}
.ph-kpis{display:flex;flex-wrap:wrap;gap:10px;padding:10px}
@media (max-width:760px){.evs-grid3,.evs-grid2{grid-template-columns:1fr!important}.ph-tabs{grid-template-columns:repeat(2,minmax(0,1fr))!important}}`}</style>
);
