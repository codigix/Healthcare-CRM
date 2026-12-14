"use client";

import { SearchSelect } from '@/features/reception/parts';
import React, { useEffect, useState } from 'react';
import { syncDepartmentsFromAdmin } from '@/data/hr/deptSync';
import Link from 'next/link';
import { useAuthStore } from '@/lib/store';
import { type Rec } from '@/data/hr/store';
import { HR_ROLES, type Perm, can, setActingRole, useActingRole, whoCan } from '@/data/hr/roles';
import { Btn, Dialog, Note, Section, Stat } from '@/features/ipd/parts';
import { Cell, Fld, Footer, InfoBox, InvStyles, Kpi, LogBtn, LogDialog, Pad, PrintBtn, Table, IconBtn, dateTime, downloadCsv, errText, fmtDate, match, rs } from '@/features/inventory/ui';

export { Btn, Dialog, Note, Section, Stat, Cell, Fld, Footer, InfoBox, Kpi, LogBtn, LogDialog, Pad, PrintBtn, Table, IconBtn, dateTime, downloadCsv, errText, fmtDate, match, rs };
export type Msg = { t: string; bad?: boolean } | null;

export function useHrUser() {
  const u = useAuthStore((s) => s.user) as { name?: string; department?: string } | null;
  const role = useActingRole();
  return { name: u?.name || 'HR user', role, department: u?.department };
}
/** Runs an action, shows its result message and returns the value (undefined when it failed). */
export function useAct() {
  const [msg, setMsg] = useState<Msg>(null);
  const act = <T,>(fn: () => T, ok: string | ((r: T) => string)): T | undefined => {
    try { const r = fn(); setMsg({ t: typeof ok === 'function' ? ok(r) : ok }); return r; } catch (e) { setMsg({ t: errText(e), bad: true }); return undefined; }
  };
  return { msg, setMsg, act };
}

/** The 9 steps of the HR workflow, shown at the top of every workflow page. */
export const STEPS: [string, string][] = [
  ['Employee Registration', '/hr/employees'], ['Document Verification', '/hr/employees/documents'], ['Department Assignment', '/hr/employees/assignment'],
  ['Shift Scheduling', '/hr/time/roster'], ['Attendance', '/hr/time/attendance'], ['Leave', '/hr/time/leave-apply'], ['Payroll', '/hr/payroll/run'], ['Performance Review', '/hr/people/performance'], ['Exit Management', '/hr/people/exit'],
];
function Stepper({ step }: { step: number }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, padding: '8px 10px', background: '#f5f8fc', borderBottom: '1px solid #dfe6ee' }} aria-label="HR workflow steps">
      {STEPS.map(([l, href], i) => {
        const on = i + 1 === step;
        return <Link key={l} href={href} style={{ fontSize: 11, padding: '2px 8px', borderRadius: 10, border: `1px solid ${on ? '#0d59a0' : '#cfd8e3'}`, background: on ? '#0d59a0' : '#fff', color: on ? '#fff' : '#3d4a5c', fontWeight: on ? 700 : 500, textDecoration: 'none', whiteSpace: 'nowrap' }}>{i + 1}. {l}</Link>;
      })}
    </div>
  );
}

export function HrPage({ title, section, testid, step, info, tabs, tab, onTab, children }: {
  title: string; section: string; testid: string; step?: number; info?: React.ReactNode; tabs?: [string, string][]; tab?: string; onTab?: (k: string) => void; children: React.ReactNode;
}) {
  const role = useActingRole();
  useEffect(() => { try { syncDepartmentsFromAdmin(); } catch { /* the Department Master is not available: keep HR's own list */ } }, []);
  return (
    <div className="evs" data-testid={testid}>
      <InvStyles />
      <h1 className="evs-h1">{title}</h1>
      <div className="evs-info">
        <span style={{ marginRight: 'auto', fontWeight: 700, fontSize: 13 }}>Human Resources · {section} · {title}</span>
        {info}
        <label className="inline-flex items-center gap-1.5" title="The role you are working as. Buttons for actions this role may not do are switched off.">
          <span>Working as</span>
          <select value={role} onChange={(e) => setActingRole(e.target.value)} style={{ border: '1px solid #8fb5dc', background: '#fff', fontSize: 12, padding: '2px 4px', color: '#0d3b6e', fontWeight: 600 }} data-testid="hr-role">
            {HR_ROLES.map((r) => <option key={r}>{r}</option>)}
          </select>
        </label>
      </div>
      {step ? <Stepper step={step} /> : null}
      {tabs && <div className="evs-tabs" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }} role="tablist">
        {tabs.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={tab === k} className={`evs-tab ${tab === k ? 'on' : ''}`} style={{ whiteSpace: 'nowrap' }} onClick={() => onTab?.(k)} data-testid={`${testid}-tab-${k}`}>{l}</button>)}
      </div>}
      <div className="evs-panel" style={{ padding: 0, minHeight: 0 }}>{children}</div>
    </div>
  );
}

export function PBtn({ perm, children, onClick, color, testid, disabled, title, small }: { perm: Perm; children: React.ReactNode; onClick: () => void; color?: string; testid?: string; disabled?: boolean; title?: string; small?: boolean }) {
  const role = useActingRole(); const ok = can(role, perm);
  return <Btn onClick={onClick} color={color} testid={testid} small={small} disabled={disabled || !ok} title={!ok ? `Your role (${role}) cannot do this. Allowed: ${whoCan(perm)}` : title}>{children}</Btn>;
}

const PILL: Record<string, [string, string, string]> = {
  green: ['#1d7a43', '#e9f7ee', '#b6e0c4'], blue: ['#0d59a0', '#e8f2fd', '#b9d6f2'], amber: ['#9a5a17', '#fdf3e6', '#f0d2a8'],
  red: ['#b3261e', '#fdeceb', '#f3b8b4'], grey: ['#5d6673', '#f1f3f6', '#d5dbe3'], purple: ['#5b4fc7', '#f0eefc', '#cfc9f2'],
};
const TONE: Record<string, string> = {
  Active: 'green', Approved: 'green', Verified: 'green', Paid: 'green', Accepted: 'green', Selected: 'green', Completed: 'green', Passed: 'green', Joined: 'green', Cleared: 'green', Valid: 'green', Locked: 'green', Published: 'green', Present: 'green', Leave: 'blue',
  Draft: 'grey', Inactive: 'grey', Cancelled: 'grey', Closed: 'grey', Withdrawn: 'grey', Superseded: 'grey', Open: 'blue', 'Weekly Off': 'grey', Holiday: 'purple', 'Not employed': 'grey', Onboarding: 'blue',
  Submitted: 'blue', Applied: 'blue', Shortlisted: 'blue', Interview: 'blue', Scheduled: 'blue', Offered: 'blue', Sent: 'blue', Calculated: 'blue', 'In Progress': 'blue', 'Notice Period': 'amber', 'On Notice': 'amber', 'Pending Self': 'amber', 'Pending Manager': 'blue',
  'Pending Approval': 'amber', Pending: 'amber', 'On Hold': 'amber', 'Half Day': 'amber', LWP: 'amber', Late: 'amber', 'Due soon': 'amber', 'Expiring soon': 'amber', Unmarked: 'amber',
  Rejected: 'red', Declined: 'red', Failed: 'red', Absent: 'red', Overdue: 'red', Expired: 'red', Revoked: 'red', Terminated: 'red', Relieved: 'grey',
};
export const StatusPill = ({ status }: { status: string }) => { const [c, bg, bd] = PILL[TONE[status] || 'grey']; return <span className="inv-pill" style={{ color: c, background: bg, borderColor: bd }}>{status}</span>; };

export type AField = { key: string; label: string; req?: boolean; type?: 'text' | 'textarea' | 'date' | 'number' | 'select'; options?: string[]; placeholder?: string; initial?: string };
export function ActionDialog({ title, intro, fields, confirm, color, perm, onClose, onSubmit, testid = 'hr-act', width = 560 }: {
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

/** Filter bar with a search box. Browser autofill is switched off so saved emails or names never end up in the search. */
export function Bar({ q, setQ, placeholder, children, right, testid }: { q: string; setQ: (v: string) => void; placeholder: string; children?: React.ReactNode; right?: React.ReactNode; testid: string }) {
  return (
    <div className="evs-bar" style={{ flexWrap: 'wrap', gap: 8 }}>
      <span className="flex flex-wrap items-center gap-2">
        {placeholder ? <span className="inline-flex items-center gap-1"><input type="search" name={`hr-search-${testid}`} autoComplete="off" autoCorrect="off" spellCheck={false} value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} style={{ width: 260 }} data-testid={`${testid}-q`} />{q && <button type="button" className="evs-sub" style={{ textDecoration: 'underline', color: '#0d59a0' }} onClick={() => setQ('')}>Clear</button>}</span> : null}
        {children}
      </span>
      <span className="flex items-center gap-2">{right}</span>
    </div>
  );
}
export type FF = { key: string; label: string; type?: 'text' | 'number' | 'date' | 'time' | 'select' | 'textarea' | 'check' | 'multi' | 'file' | 'search'; req?: boolean; options?: { v: string; l: string }[]; hint?: React.ReactNode; wide?: boolean; placeholder?: string; step?: string; disabled?: boolean; show?: (v: Record<string, any>) => boolean; upper?: boolean; dependsOn?: string; optionsFor?: (v: Record<string, any>) => { v: string; l: string }[] };
/** A form in a dialog. `validate` returns errors per field (shown in red once Save was tried); `onSubmit` may throw a message. */
export function FormDialog({ title, intro, fields, initial, confirm = 'Save', perm, onClose, onSubmit, validate, testid = 'hr-form', width = 760, cols = 2, extra }: {
  title: string; intro?: React.ReactNode; fields: FF[]; initial: Record<string, any>; confirm?: string; perm?: Perm; onClose: () => void; onSubmit: (v: Record<string, any>) => void;
  validate?: (v: Record<string, any>) => Record<string, string>; testid?: string; width?: number; cols?: 1 | 2; extra?: (v: Record<string, any>, set: (p: Record<string, any>) => void) => React.ReactNode;
}) {
  const [v, setV] = useState<Record<string, any>>(initial); const [tried, setTried] = useState(false); const [err, setErr] = useState('');
  const set = (p: Record<string, any>) => setV((x) => { const n = { ...x, ...p }; for (const f of fields) if (f.dependsOn && f.dependsOn in p && p[f.dependsOn] !== x[f.dependsOn] && n[f.key] && f.optionsFor && !f.optionsFor(n).some((o) => o.v === n[f.key])) n[f.key] = ''; return n; });
  const errs = tried && validate ? validate(v) : {};
  const go = () => {
    setTried(true); setErr('');
    const e = validate ? validate(v) : {}; const k = Object.keys(e);
    if (k.length) { setErr(k.length === 1 ? e[k[0]] : `Please correct the ${k.length} fields marked in red`); return; }
    try { onSubmit(v); } catch (x) { setErr(errText(x)); }
  };
  return (
    <Dialog title={title} onClose={onClose} testid={testid} width={width}>
      {err && <p className="evs-note bad" role="alert" style={{ margin: '0 0 8px' }}>{err}</p>}
      {intro && <div style={{ marginBottom: 8 }}>{intro}</div>}
      <div className={cols === 2 ? 'evs-grid2' : undefined}>
        {fields.filter((f) => !f.show || f.show(v)).map((f) => (
          <Fld key={f.key} label={f.label} req={f.req} error={errs[f.key]} hint={f.hint} wide={f.wide}>
            {f.type === 'check' ? <input type="checkbox" checked={!!v[f.key]} disabled={f.disabled} onChange={(e) => set({ [f.key]: e.target.checked })} data-testid={`${testid}-${f.key}`} />
              : f.type === 'textarea' ? <textarea rows={3} value={v[f.key] ?? ''} placeholder={f.placeholder} disabled={f.disabled} onChange={(e) => set({ [f.key]: e.target.value })} data-testid={`${testid}-${f.key}`} />
                : f.type === 'select' ? <select value={v[f.key] ?? ''} disabled={f.disabled || (!!f.dependsOn && !v[f.dependsOn])} onChange={(e) => set({ [f.key]: e.target.value })} data-testid={`${testid}-${f.key}`}><option value="">{f.dependsOn && !v[f.dependsOn] ? 'Choose the department first' : 'Select'}</option>{(f.optionsFor ? f.optionsFor(v) : f.options || []).map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}</select>
                  : f.type === 'multi' ? <div style={{ maxHeight: 120, overflow: 'auto', border: '1px solid #b9c4d1', padding: 4, background: '#fff' }}>{(f.options || []).map((o) => <label key={o.v} style={{ display: 'block', fontSize: 12 }}><input type="checkbox" checked={(v[f.key] || []).includes(o.v)} onChange={(e) => set({ [f.key]: e.target.checked ? [...(v[f.key] || []), o.v] : (v[f.key] || []).filter((x: string) => x !== o.v) })} data-testid={`${testid}-${f.key}-${o.v}`} /> {o.l}</label>)}</div>
                    : f.type === 'search' ? <SearchSelect value={v[f.key] ?? ''} onChange={(val: string) => set({ [f.key]: val })} placeholder={f.placeholder || 'Type to search'} testId={`${testid}-${f.key}`} options={(f.optionsFor ? f.optionsFor(v) : f.options || []).map((o) => ({ value: o.v, label: o.l }))} />
                    : f.type === 'file' ? <div><input type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" onChange={(e) => set({ [f.key]: e.target.files?.[0]?.name || '' })} data-testid={`${testid}-${f.key}`} />{v[f.key] && <div style={{ fontSize: 11.5, marginTop: 3 }}>Selected: <b>{v[f.key]}</b></div>}</div>
                    : <input type={f.type || 'text'} step={f.step} value={v[f.key] ?? ''} placeholder={f.placeholder} disabled={f.disabled} onChange={(e) => set({ [f.key]: f.upper ? e.target.value.toUpperCase() : e.target.value })} data-testid={`${testid}-${f.key}`} />}
          </Fld>
        ))}
      </div>
      {extra?.(v, set)}
      <Footer><Btn color="#6b7480" onClick={onClose}><span>Cancel</span></Btn>{perm ? <PBtn perm={perm} onClick={go} testid={`${testid}-ok`}><span>{confirm}</span></PBtn> : <Btn onClick={go} testid={`${testid}-ok`}><span>{confirm}</span></Btn>}</Footer>
    </Dialog>
  );
}
export const opts = (rows: Rec[], label: string | ((r: Rec) => string) = 'name') => rows.map((r) => ({ v: r.id, l: typeof label === 'function' ? label(r) : r[label] }));

const esc = (s: any) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));
/** Prints a document (salary slip, offer letter, F&F statement, report) in a clean A4 layout. */
export function printDoc(o: { title: string; no: string; status?: string; meta: [string, any][]; columns?: string[]; rows?: any[][]; blocks?: { heading: string; columns: string[]; rows: any[][] }[]; totals?: [string, any][]; notes?: string; signs?: string[] }) {
  const w = window.open('', '_blank', 'width=900,height=700'); if (!w) { alert('Allow pop-ups to print.'); return; }
  const tbl = (c: string[], r: any[][]) => `<table><thead><tr>${c.map((x) => `<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>${r.map((x) => `<tr>${x.map((y) => `<td>${esc(y)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  const html = `<!DOCTYPE html><html><head><title>${esc(o.title)} ${esc(o.no)}</title><style>
body{font-family:Arial,sans-serif;font-size:12px;color:#222;margin:24px}h1{font-size:18px;margin:0;color:#0d3b6e}h3{font-size:13px;margin:14px 0 2px;color:#0d3b6e}.top{display:flex;justify-content:space-between;border-bottom:2px solid #0d3b6e;padding-bottom:8px;margin-bottom:12px}
.meta{display:grid;grid-template-columns:repeat(3,1fr);gap:4px 18px;margin-bottom:12px}.meta div span{color:#666;display:block;font-size:10.5px}table{width:100%;border-collapse:collapse;margin-top:6px}
th{background:#e3edf7;text-align:left}th,td{border:1px solid #b8c6d6;padding:5px 6px;font-size:11.5px}.tot{margin-left:auto;width:340px;margin-top:8px}.tot td:last-child{text-align:right;font-weight:bold}
.signs{display:flex;justify-content:space-between;margin-top:60px}.signs div{border-top:1px solid #333;width:30%;text-align:center;padding-top:4px}.notes{margin-top:10px;font-size:11px;color:#444}@media print{button{display:none}}
</style></head><body><div class="top"><div><h1>MedixPro Hospital</h1><div>Human Resources</div></div><div style="text-align:right"><h1>${esc(o.title)}</h1><div><b>${esc(o.no)}</b>${o.status ? ` · ${esc(o.status)}` : ''}</div></div></div>
<div class="meta">${o.meta.map(([k, v]) => `<div><span>${esc(k)}</span>${esc(v || '-')}</div>`).join('')}</div>
${o.columns && o.rows ? tbl(o.columns, o.rows) : ''}${(o.blocks || []).map((b) => `<h3>${esc(b.heading)}</h3>${tbl(b.columns, b.rows)}`).join('')}
${o.totals ? `<table class="tot">${o.totals.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</table>` : ''}
${o.notes ? `<div class="notes">${esc(o.notes)}</div>` : ''}<div class="signs">${(o.signs || ['Prepared by', 'Checked by', 'Authorised signatory']).map((s) => `<div>${esc(s)}</div>`).join('')}</div>
<p style="margin-top:20px;font-size:10px;color:#888">Printed ${esc(new Date().toLocaleString('en-GB'))}</p><button onclick="window.print()">Print</button></body></html>`;
  w.document.write(html); w.document.close(); w.focus(); setTimeout(() => w.print(), 300);
}

/** Small helpers shared by the pages. */
export const inr = (n: any) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
export const Sel = ({ value, onChange, rows, label = 'name', placeholder = 'Select', testid, disabled }: { value: string; onChange: (v: string) => void; rows: Rec[]; label?: string | ((r: Rec) => string); placeholder?: string; testid?: string; disabled?: boolean }) => (
  <select value={value} onChange={(e) => onChange(e.target.value)} data-testid={testid} disabled={disabled}><option value="">{placeholder}</option>{rows.map((r) => <option key={r.id} value={r.id}>{typeof label === 'function' ? label(r) : r[label]}</option>)}</select>
);
export const Mini = ({ children }: { children: React.ReactNode }) => <div className="evs-sub" style={{ marginTop: 2 }}>{children}</div>;
export const NoAccess = () => null;
