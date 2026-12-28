"use client";

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, History, Printer } from 'lucide-react';
import { useAuthStore } from '@/lib/store';
import { InvError, type InvDb, type Rec, byId } from '@/data/inventory/store';
import { INV_ROLES, type Perm, can, setActingRole, useActingRole, whoCan } from '@/data/inventory/roles';
import { Btn, Dialog, Note, Section, Stat } from '@/features/ipd/parts';
import { SearchSelect } from '@/features/reception/parts';

export { Btn, Dialog, Note, Section, Stat };
export type Msg = { t: string; bad?: boolean } | null;

/** The signed-in user, working as the role chosen in the page header. */
export function useInvUser() {
  const u = useAuthStore((s) => s.user) as { name?: string; department?: string } | null;
  const role = useActingRole();
  return { name: u?.name || 'Inventory user', role, department: u?.department };
}
export const useCan = () => { const role = useActingRole(); return (p: Perm) => can(role, p); };
export const errText = (e: unknown) => (e instanceof InvError || e instanceof Error ? e.message : 'Something went wrong. Please try again.');
export const dateTime = (iso?: string) => (iso ? new Date(iso).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-');
export const fmtDate = (s?: string) => (s ? new Date(s.length === 10 ? `${s}T00:00:00` : s).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '-');
export const rs = (n: any) => `Rs. ${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const qtyU = (q: any, unit?: string) => `${Number(q || 0).toLocaleString('en-IN')}${unit ? ` ${unit}` : ''}`;
export const itemName = (d: InvDb, id: string) => byId(d.items, id)?.name || '-';
export const whName = (d: InvDb, id: string) => byId(d.warehouses, id)?.name || '-';
export const venName = (d: InvDb, id: string) => byId(d.vendors, id)?.name || '-';

/** Back to the previous page of this site, or to `fallback` when there is none (page opened in a new tab or from another site). */
function BackBtn({ fallback }: { fallback: string }) {
  const router = useRouter();
  const back = () => {
    // canGoBack knows only this site's pages; browsers without it get the plain history length
    const nav = (window as unknown as { navigation?: { canGoBack: boolean } }).navigation;
    if (nav ? nav.canGoBack : window.history.length > 1) router.back(); else router.push(fallback);
  };
  return <Btn small color="#0d59a0" onClick={back} title="Go back to the previous page" testid="inv-back"><ArrowLeft size={13} /><span>Back</span></Btn>;
}

/** Page frame in the eClinic style: blue info strip with the role selector, one-line tabs, then the body. */
export function InvPage({ title, section, testid, info, tabs, tab, onTab, backTo, children }: {
  /** Shows a Back button; this page opens when there is no previous page. */
  backTo?: string; title: string; section: string; testid: string; info?: React.ReactNode; tabs?: [string, string][]; tab?: string; onTab?: (k: string) => void; children: React.ReactNode;
}) {
  const role = useActingRole();
  return (
    <div className="evs" data-testid={testid}>
      <InvStyles />
      <h1 className="evs-h1">{title}</h1>
      <div className="evs-info">
        {backTo && <span style={{ marginRight: -14 }}><BackBtn fallback={backTo} /></span>}
        <span style={{ marginRight: 'auto', fontWeight: 700, fontSize: 13 }}>Inventory &amp; Procurement · {section} · {title}</span>
        {info}
        <label className="inline-flex items-center gap-1.5" title="The role you are working as. Buttons for actions this role may not do are switched off.">
          <span>Working as</span>
          <select value={role} onChange={(e) => setActingRole(e.target.value)} style={{ border: '1px solid #8fb5dc', background: '#fff', fontSize: 12, padding: '2px 4px', color: '#0d3b6e', fontWeight: 600 }} data-testid="inv-role">
            {INV_ROLES.map((r) => <option key={r}>{r}</option>)}
          </select>
        </label>
      </div>
      {tabs && <div className="evs-tabs" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }} role="tablist">
        {tabs.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={tab === k} className={`evs-tab ${tab === k ? 'on' : ''}`} style={{ whiteSpace: 'nowrap' }} onClick={() => onTab?.(k)} data-testid={`${testid}-tab-${k}`}>{l}</button>)}
      </div>}
      <div className="evs-panel" style={{ padding: 0, minHeight: 0 }}>{children}</div>
    </div>
  );
}

/** A button that is switched off when the current role may not do the action. */
export function PBtn({ perm, children, onClick, color, testid, disabled, title, small }: { perm: Perm; children: React.ReactNode; onClick: () => void; color?: string; testid?: string; disabled?: boolean; title?: string; small?: boolean }) {
  const role = useActingRole(); const ok = can(role, perm);
  return <Btn onClick={onClick} color={color} testid={testid} small={small} disabled={disabled || !ok} title={!ok ? `Your role (${role}) cannot do this. Allowed: ${whoCan(perm)}` : title}>{children}</Btn>;
}

/** Form field: label on the left, input on the right, the field's error under it. */
export function Fld({ label, req, error, hint, children, wide }: { label: string; req?: boolean; error?: string; hint?: React.ReactNode; children: React.ReactNode; wide?: boolean }) {
  return (
    <label className="evs-f" style={{ alignItems: 'start', ...(wide ? { gridColumn: '1 / -1' } : {}) }}>
      <span style={{ paddingTop: 5 }}>{label}{req && <b style={{ color: '#c62828' }}> *</b>}</span>
      <div className={error ? 'inv-bad' : undefined}>
        {children}
        {error ? <div style={{ color: '#c62828', fontSize: 11, marginTop: 2 }} role="alert">{error}</div> : hint ? <div className="evs-sub" style={{ marginTop: 2 }}>{hint}</div> : null}
      </div>
    </label>
  );
}
/** Read-only value in the same layout as a form field. */
export const Cell = ({ k, v }: { k: string; v: React.ReactNode }) => <div className="evs-f" style={{ marginBottom: 4 }}><span>{k}</span><b style={{ fontWeight: 600 }}>{v === '' || v === undefined || v === null ? '-' : v}</b></div>;
export const InfoBox = ({ children }: { children: React.ReactNode }) => <div style={{ background: '#f5f8fc', border: '1px solid #cfd8e3', padding: '10px 14px', marginBottom: 12 }}><div className="evs-grid3">{children}</div></div>;

export const InvStyles = () => (
  <style>{`.inv-bad input,.inv-bad select,.inv-bad textarea{border-color:#c62828!important;background:#fff8f7!important}
.inv-pill{display:inline-block;padding:1px 8px;border-radius:10px;font-size:11px;font-weight:600;border:1px solid;white-space:nowrap}
.inv-grid td input,.inv-grid td select{width:100%;min-width:60px;border:1px solid #b9c4d1;padding:3px 5px;font-size:12px;background:#fff}
.inv-grid td.num{text-align:right;white-space:nowrap}.inv-grid tr.bad td{background:#fff3f2}.inv-grid tfoot td{background:#f1f6fb;font-weight:700}
.inv-kpi{border:1px solid #cfd8e3;background:#fff;padding:10px 12px;min-width:150px}.inv-kpi b{display:block;font-size:20px;color:#0d3b6e}.inv-kpi span{font-size:11px;color:#6b7480}`}</style>
);

const PILL: Record<string, [string, string, string]> = {
  green: ['#1d7a43', '#e9f7ee', '#b6e0c4'], blue: ['#0d59a0', '#e8f2fd', '#b9d6f2'], amber: ['#9a5a17', '#fdf3e6', '#f0d2a8'],
  red: ['#b3261e', '#fdeceb', '#f3b8b4'], grey: ['#5d6673', '#f1f3f6', '#d5dbe3'], purple: ['#5b4fc7', '#f0eefc', '#cfc9f2'],
};
const TONE: Record<string, string> = {
  Active: 'green', Approved: 'green', Issued: 'green', Received: 'green', 'Fully Received': 'green', Closed: 'grey', 'GRN Generated': 'green', Verified: 'green', Paid: 'green', Accepted: 'green', Selected: 'green', 'Credit Note Received': 'green', Available: 'green', OK: 'green', Allocated: 'blue',
  Draft: 'grey', Inactive: 'grey', Cancelled: 'grey', 'Not Selected': 'grey', 'In Store': 'grey',
  Submitted: 'blue', 'Sent to Vendor': 'blue', Sent: 'blue', 'Quotations Received': 'blue', 'RFQ Created': 'blue', 'PO Created': 'blue', 'In Progress': 'blue', 'Sent to Accounts': 'blue', Inspected: 'blue', 'In Transit': 'blue', Dispatched: 'blue',
  'Pending Approval': 'amber', Pending: 'amber', 'Pending QC': 'amber', 'Pending Verification': 'amber', 'Partially Issued': 'amber', 'Partially Received': 'amber', 'Partially Paid': 'amber', 'Sent Back': 'amber', 'Pending Dispatch': 'amber', Quarantine: 'amber', Reorder: 'amber',
  Rejected: 'red', Mismatch: 'red', Expired: 'red', 'Out of Stock': 'red', 'Below Minimum': 'red', Overdue: 'red', Blocked: 'red',
  'Over Maximum': 'purple', 'Short-closed': 'grey',
};
export const StatusPill = ({ status }: { status: string }) => { const [c, bg, bd] = PILL[TONE[status] || 'grey']; return <span className="inv-pill" style={{ color: c, background: bg, borderColor: bd }}>{status}</span>; };

/** Search an item by code, name, generic name or barcode. */
export function ItemPicker({ d, value, onChange, testid, width = 300, onlyIds }: { d: InvDb; value: string; onChange: (id: string) => void; testid?: string; width?: number; onlyIds?: string[] }) {
  const opts = d.items.filter((i) => (i.status === 'Active' || i.id === value) && (!onlyIds || onlyIds.includes(i.id)))
    .map((i) => ({ value: i.id, label: `${i.code} · ${i.name}${i.genericName ? ` (${i.genericName})` : ''}` }));
  return <div style={{ width, minWidth: 180 }}><SearchSelect value={value} onChange={onChange} options={opts} placeholder="Search item by code, name, generic" testId={testid} /></div>;
}

/** History of one document (its log). */
export function LogDialog({ title, log, onClose }: { title: string; log: Rec[]; onClose: () => void }) {
  const rows = [...(log || [])].reverse();
  return (
    <Dialog title={`History · ${title}`} onClose={onClose} testid="inv-log" width={820}>
      <table className="evs-table"><thead><tr>{['When', 'Action', 'Details', 'By'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((h, i) => <tr key={i}><td style={{ whiteSpace: 'nowrap' }}>{dateTime(h.at)}</td><td><b>{h.action}</b></td><td>{h.note || '-'}</td><td>{h.by}{h.role && <div className="evs-sub">{h.role}</div>}</td></tr>)}
          {!rows.length && <tr><td colSpan={4} className="evs-none">No history.</td></tr>}</tbody></table>
    </Dialog>
  );
}
export const LogBtn = ({ onClick, testid }: { onClick: () => void; testid?: string }) => <button type="button" className="ipd-ico" style={{ color: '#0d3b6e' }} onClick={onClick} title="View history" aria-label="View history" data-testid={testid}><History size={14} /></button>;
export const PrintBtn = ({ onClick, testid }: { onClick: () => void; testid?: string }) => <button type="button" className="ipd-ico" style={{ color: '#3d4a5c' }} onClick={onClick} title="Print" aria-label="Print" data-testid={testid}><Printer size={14} /></button>;
export const IconBtn = ({ onClick, title, color, children, testid, disabled }: { onClick: () => void; title: string; color: string; children: React.ReactNode; testid?: string; disabled?: boolean }) =>
  <button type="button" className="ipd-ico" style={{ color, opacity: disabled ? 0.35 : 1 }} disabled={disabled} onClick={onClick} title={title} aria-label={title} data-testid={testid}>{children}</button>;

export type AField = { key: string; label: string; req?: boolean; type?: 'text' | 'textarea' | 'date' | 'number' | 'select'; options?: string[]; placeholder?: string; initial?: string };
/** A small dialog that asks for a few values (reason, remarks, reference...) and runs an action. */
export function ActionDialog({ title, intro, fields, confirm, color, perm, onClose, onSubmit, testid = 'inv-act', width = 560 }: {
  title: string; intro?: React.ReactNode; fields: AField[]; confirm: string; color?: string; perm?: Perm; onClose: () => void; onSubmit: (v: Record<string, string>) => void; testid?: string; width?: number;
}) {
  const [v, setV] = useState<Record<string, string>>(() => Object.fromEntries(fields.map((f) => [f.key, f.initial ?? ''])));
  const [err, setErr] = useState('');
  const go = () => { setErr(''); const miss = fields.find((f) => f.req && !String(v[f.key] || '').trim()); if (miss) { setErr(`${miss.label} is required`); return; } try { onSubmit(v); } catch (e) { setErr(errText(e)); } };
  return (
    <Dialog title={title} onClose={onClose} testid={testid} width={width}>
      {err && <p className="evs-note bad" role="alert" style={{ margin: '0 0 8px' }}>{err}</p>}
      {intro && <div style={{ marginBottom: 8 }}>{intro}</div>}
      {fields.map((f) => (
        <Fld key={f.key} label={f.label} req={f.req}>
          {f.type === 'textarea' ? <textarea rows={3} value={v[f.key]} placeholder={f.placeholder} onChange={(e) => setV({ ...v, [f.key]: e.target.value })} data-testid={`${testid}-${f.key}`} />
            : f.type === 'select' ? <select value={v[f.key]} onChange={(e) => setV({ ...v, [f.key]: e.target.value })} data-testid={`${testid}-${f.key}`}><option value="">Select</option>{(f.options || []).map((o) => <option key={o}>{o}</option>)}</select>
              : <input type={f.type || 'text'} value={v[f.key]} placeholder={f.placeholder} onChange={(e) => setV({ ...v, [f.key]: e.target.value })} data-testid={`${testid}-${f.key}`} />}
        </Fld>
      ))}
      <div className="flex justify-end gap-2" style={{ marginTop: 8 }}>
        <Btn color="#6b7480" onClick={onClose}><span>Cancel</span></Btn>
        {perm ? <PBtn perm={perm} color={color} onClick={go} testid={`${testid}-ok`}><span>{confirm}</span></PBtn> : <Btn color={color} onClick={go} testid={`${testid}-ok`}><span>{confirm}</span></Btn>}
      </div>
    </Dialog>
  );
}

/** Filter bar with a search box; children are extra filters, right is the buttons on the right. */
export function Bar({ q, setQ, placeholder, children, right, testid }: { q: string; setQ: (v: string) => void; placeholder: string; children?: React.ReactNode; right?: React.ReactNode; testid: string }) {
  return (
    <div className="evs-bar" style={{ flexWrap: 'wrap', gap: 8 }}>
      <span className="flex flex-wrap items-center gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} style={{ width: 260 }} data-testid={`${testid}-q`} />
        {children}
      </span>
      <span className="flex items-center gap-2">{right}</span>
    </div>
  );
}
export const match = (q: string, ...parts: any[]) => !q.trim() || parts.join(' ').toLowerCase().includes(q.trim().toLowerCase());
export const Table = ({ head, children, testid, empty, cols }: { head: string[]; children: React.ReactNode; testid: string; empty?: string | false; cols?: number }) => (
  <div style={{ overflowX: 'auto', padding: '8px 10px 12px' }}>
    <table className="evs-table" data-testid={testid}><thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{children}{empty && <tr><td colSpan={cols || head.length} className="evs-none">{empty}</td></tr>}</tbody></table>
  </div>
);
export const Pad = ({ children }: { children: React.ReactNode }) => <div style={{ padding: '6px 16px 16px' }}>{children}</div>;
export const Footer = ({ left, children }: { left?: React.ReactNode; children: React.ReactNode }) => (
  <div className="flex flex-wrap items-center justify-between gap-2" style={{ borderTop: '1px solid #dfe6ee', paddingTop: 10, marginTop: 8 }}>
    <span className="evs-sub">{left ?? <>Fields marked <b style={{ color: '#c62828' }}>*</b> are required.</>}</span><span className="flex flex-wrap gap-2">{children}</span>
  </div>
);
export const Kpi = ({ label, value, color, onClick }: { label: string; value: React.ReactNode; color?: string; onClick?: () => void }) => (
  <button type="button" className="inv-kpi" style={{ textAlign: 'left', cursor: onClick ? 'pointer' : 'default', borderLeft: `4px solid ${color || '#1e9bea'}` }} onClick={onClick}><b>{value}</b><span>{label}</span></button>
);

export function downloadCsv(name: string, header: string[], rows: (string | number)[][]) {
  const cell = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [header.map(cell).join(','), ...rows.map((r) => r.map(cell).join(','))];
  const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' }));
  const a = document.createElement('a'); a.href = url; a.download = `${name}.csv`; a.click(); URL.revokeObjectURL(url);
}

const esc = (s: any) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));
/** Prints a document (issue slip, PO, GRN, ...) in a clean A4 layout. */
export function printDoc(o: { title: string; no: string; status?: string; meta: [string, any][]; columns: string[]; rows: any[][]; totals?: [string, any][]; notes?: string; signs?: string[] }) {
  const w = window.open('', '_blank', 'width=900,height=700');
  if (!w) { alert('Allow pop-ups to print.'); return; }
  const html = `<!DOCTYPE html><html><head><title>${esc(o.title)} ${esc(o.no)}</title><style>
body{font-family:Arial,sans-serif;font-size:12px;color:#222;margin:24px}h1{font-size:18px;margin:0;color:#0d3b6e}.top{display:flex;justify-content:space-between;border-bottom:2px solid #0d3b6e;padding-bottom:8px;margin-bottom:12px}
.meta{display:grid;grid-template-columns:repeat(3,1fr);gap:4px 18px;margin-bottom:12px}.meta div span{color:#666;display:block;font-size:10.5px}table{width:100%;border-collapse:collapse;margin-top:6px}
th{background:#e3edf7;text-align:left}th,td{border:1px solid #b8c6d6;padding:5px 6px;font-size:11.5px}.tot{margin-left:auto;width:320px;margin-top:8px}.tot td:last-child{text-align:right;font-weight:bold}
.signs{display:flex;justify-content:space-between;margin-top:60px}.signs div{border-top:1px solid #333;width:30%;text-align:center;padding-top:4px}.notes{margin-top:10px;font-size:11px;color:#444}@media print{button{display:none}}
</style></head><body><div class="top"><div><h1>MedixPro Hospital</h1><div>Inventory &amp; Procurement</div></div><div style="text-align:right"><h1>${esc(o.title)}</h1><div><b>${esc(o.no)}</b>${o.status ? ` · ${esc(o.status)}` : ''}</div></div></div>
<div class="meta">${o.meta.map(([k, v]) => `<div><span>${esc(k)}</span>${esc(v || '-')}</div>`).join('')}</div>
<table><thead><tr>${o.columns.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${o.rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>
${o.totals ? `<table class="tot">${o.totals.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</table>` : ''}
${o.notes ? `<div class="notes">${esc(o.notes)}</div>` : ''}<div class="signs">${(o.signs || ['Prepared by', 'Checked by', 'Authorised signatory']).map((s) => `<div>${esc(s)}</div>`).join('')}</div>
<p style="margin-top:20px;font-size:10px;color:#888">Printed ${esc(new Date().toLocaleString('en-GB'))}</p><button onclick="window.print()">Print</button></body></html>`;
  w.document.write(html); w.document.close(); w.focus(); setTimeout(() => w.print(), 300);
}
