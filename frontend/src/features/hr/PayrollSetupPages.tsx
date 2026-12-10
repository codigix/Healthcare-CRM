"use client";

import React, { useState } from 'react';
import { useMounted } from '@/features/admin/ui';
import { type Rec, byId, empLabel, fullName, fyOf, nameOf, today, useHr } from '@/data/hr/store';
import { type AssignForm, type StructLine, CALC_TYPES, assignmentFor, decideDeclaration, deductions, emptyDecl, epfFor, incomeTax, saveAssignment, saveDeclaration, saveSettings, saveStructure, structureAmounts, validateAssign, validateDecl } from '@/data/hr/payroll';
import { activeOf } from '@/data/hr/masters';
import { ActionDialog, Bar, Btn, Cell, Dialog, FormDialog, Fld, Footer, HrPage, InfoBox, LogBtn, LogDialog, Note, PBtn, Section, Stat, StatusPill, Table, fmtDate, inr, match, opts, useAct, useHrUser } from './ui';

const Loading = () => <div className="evs"><p className="evs-hint">Loading...</p></div>;
const sub = (t: any) => <div className="evs-sub">{t}</div>;
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const numify = (x: any): any => (x === null ? null : Array.isArray(x) ? x.map(numify) : typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, numify(v)])) : typeof x === 'string' && /^-?\d+(\.\d+)?$/.test(x.trim()) ? Number(x) : x);

// ================================================================ 1. Payroll settings (India)
const SCtx = React.createContext<{ s: Rec; upd: (fn: (c: Rec) => void) => void } | null>(null);
const dig = (s: Rec, p: string) => p.split('.').reduce((o: any, k) => o?.[k], s);
const setp = (c: Rec, p: string, v: any) => { const keys = p.split('.'); let o = c; keys.slice(0, -1).forEach((k) => (o = o[k])); o[keys[keys.length - 1]] = v; };
function N({ p, label, hint, step = 'any' }: { p: string; label: string; hint?: string; step?: string }) { const { s, upd } = React.useContext(SCtx)!; return <Fld label={label} hint={hint}><input type="number" step={step} value={dig(s, p) ?? ''} onChange={(e) => upd((c) => setp(c, p, e.target.value))} data-testid={`hr-ps-${p}`} /></Fld>; }
function T({ p, label, hint, upper }: { p: string; label: string; hint?: string; upper?: boolean }) { const { s, upd } = React.useContext(SCtx)!; return <Fld label={label} hint={hint}><input value={dig(s, p) ?? ''} onChange={(e) => upd((c) => setp(c, p, upper ? e.target.value.toUpperCase() : e.target.value))} data-testid={`hr-ps-${p}`} /></Fld>; }
function On({ p }: { p: string }) { const { s, upd } = React.useContext(SCtx)!; return <Fld label="Enabled"><input type="checkbox" checked={!!dig(s, p)} onChange={(e) => upd((c) => setp(c, p, e.target.checked))} data-testid={`hr-ps-${p}`} /></Fld>; }
export function PayrollSettingsPage() {
  const d = useHr(); const mounted = useMounted(); const user = useHrUser(); const { msg, act } = useAct();
  const [tab, setTab] = useState('est'); const [s0, setS] = useState<Rec | null>(null); const [ptState, setPtState] = useState('Maharashtra'); const [newState, setNewState] = useState('');
  if (!mounted) return <Loading />;
  const s: Rec = s0 ?? d.settings; // the saved settings until something is edited
  const upd = (fn: (c: Rec) => void) => setS((p) => { const c = clone(p ?? d.settings); fn(c); return c; });
  const dirty = JSON.stringify(numify({ ...s, establishment: undefined })) !== JSON.stringify({ ...d.settings, establishment: undefined }) || JSON.stringify(s.establishment) !== JSON.stringify(d.settings.establishment);
  const save = () => act(() => saveSettings({ ...numify({ ...s, establishment: undefined }), establishment: s.establishment }, user, `Edited ${tab.toUpperCase()} settings`), 'Payroll settings saved. They apply to the next payroll calculation.') && setS(null);
  const cell = (v: any, on: (x: string) => void, w = 90, type = 'number') => <input type={type} value={v ?? ''} onChange={(e) => on(e.target.value)} style={{ width: w, border: '1px solid #b9c4d1', padding: '2px 4px', fontSize: 12 }} />;
  const slabEditor = (key: 'new' | 'old') => (
    <Section title={`${key === 'new' ? 'New' : 'Old'} tax regime slabs`} right={<Btn small color="#3d4a5c" onClick={() => upd((c) => c.tds[key].slabs.push([0, null, 0]))}><span>+ Add slab</span></Btn>}>
      <table className="evs-table"><thead><tr><th>Income from</th><th>Up to (blank = no limit)</th><th>Rate %</th><th /></tr></thead><tbody>{s.tds[key].slabs.map((r: any[], i: number) => <tr key={i}><td>{cell(r[0], (v) => upd((c) => (c.tds[key].slabs[i][0] = v)))}</td><td>{cell(r[1], (v) => upd((c) => (c.tds[key].slabs[i][1] = v === '' ? null : v)), 110)}</td><td>{cell(r[2], (v) => upd((c) => (c.tds[key].slabs[i][2] = v)), 60)}</td><td><Btn small color="#c62828" onClick={() => upd((c) => c.tds[key].slabs.splice(i, 1))}><span>Remove</span></Btn></td></tr>)}</tbody></table>
      <div className="evs-grid2" style={{ marginTop: 6 }}><N p={`tds.${key}.std`} label="Standard deduction (salaried)" /><N p={`tds.${key}.rebateLimit`} label="Section 87A: rebate up to income" /><N p={`tds.${key}.rebateMax`} label="Section 87A: maximum rebate" /></div>
      <p className="evs-sub" style={{ margin: '4px 0' }}>Surcharge (income above → % of tax). Marginal relief is applied automatically.</p>
      <table className="evs-table"><thead><tr><th>Income above</th><th>Surcharge %</th><th /></tr></thead><tbody>{s.tds[key].surcharge.map((r: any[], i: number) => <tr key={i}><td>{cell(r[0], (v) => upd((c) => (c.tds[key].surcharge[i][0] = v)), 130)}</td><td>{cell(r[1], (v) => upd((c) => (c.tds[key].surcharge[i][1] = v)), 60)}</td><td><Btn small color="#c62828" onClick={() => upd((c) => c.tds[key].surcharge.splice(i, 1))}><span>Remove</span></Btn></td></tr>)}</tbody></table>
      <Btn small color="#3d4a5c" onClick={() => upd((c) => c.tds[key].surcharge.push([0, 0]))}><span>+ Add surcharge band</span></Btn>
    </Section>);
  return (
    <HrPage title="Payroll Settings (India)" section="4. Payroll" testid="hr-ps" tabs={[['est', 'Establishment'], ['epf', 'EPF / VPF'], ['esi', 'ESI'], ['pt', 'Professional Tax'], ['lwf', 'LWF'], ['tds', 'Income Tax (TDS)']]} tab={tab} onTab={setTab}
      info={<Stat label="Step" value="1 of 11" color="#0d3b6e" />}>
      <SCtx.Provider value={{ s, upd }}>
      <Note msg={msg} testid="hr-ps" />
      <p className="evs-note" style={{ margin: '8px 10px 0' }}>These are the statutory schemes the salary calculation follows. Rates, ceilings and slabs are the values known when this module was built — <b>check them against the latest government notifications and edit them here before running a real payroll</b>. Nothing is fixed in the calculation.</p>
      <div style={{ padding: '8px 16px 16px' }}>
        {tab === 'est' && <div className="evs-grid2"><T p="establishment.name" label="Establishment name" /><T p="establishment.address" label="Address" /><T p="establishment.pan" label="PAN" upper hint="ABCDE1234F" /><T p="establishment.tan" label="TAN (for TDS)" upper hint="ABCD12345E" /><T p="establishment.pfCode" label="EPF establishment code" /><T p="establishment.esiCode" label="ESI employer code" /></div>}
        {tab === 'epf' && <><div className="evs-grid2"><On p="epf.enabled" /><N p="epf.wageCeiling" label="EPF wage ceiling (₹ per month)" hint="Base ceiling before the dated changes below; contribution is on wages up to the ceiling unless the employee opts for actual wage" /><N p="epf.epsCeiling" label="EPS pensionable wage ceiling" hint="Pension (EPS) stays capped here even when the EPF ceiling is higher" /><N p="epf.edliCeiling" label="EDLI wage ceiling" /><N p="epf.employeePct" label="Employee EPF %" /><N p="epf.epsPct" label="Employer EPS % (of EPS wage)" hint="Employer's remaining share goes to EPF" /><N p="epf.edliPct" label="EDLI % (employer)" /><N p="epf.adminPct" label="EPF admin charges % (employer)" /></div>
          <Section title="Effective-dated ceilings" right={<Btn small color="#3d4a5c" onClick={() => upd((c: any) => { (c.epf.ceilings ||= []).push({ from: '', epf: Number(c.epf.wageCeiling), eps: Number(c.epf.epsCeiling || c.epf.wageCeiling), edli: Number(c.epf.edliCeiling) }); })}><span>+ Add change</span></Btn>}>
            <p className="evs-sub" style={{ margin: '4px 0' }}>A change applies to payroll months on or after its date; months before the earliest change use the base ceilings above. S.O. 5109(E) raised EPF &amp; EDLI to ₹25,000 from 17 Sep 2026, while the EPS pensionable wage stayed at ₹15,000.</p>
            <table className="evs-table"><thead><tr><th>Effective from</th><th>EPF ceiling</th><th>EPS ceiling</th><th>EDLI ceiling</th><th /></tr></thead><tbody>
              {(s.epf.ceilings || []).map((r: any, i: number) => <tr key={i}><td><input type="date" value={r.from || ''} onChange={(e) => upd((c: any) => (c.epf.ceilings[i].from = e.target.value))} /></td><td>{cell(r.epf, (v) => upd((c: any) => (c.epf.ceilings[i].epf = v)))}</td><td>{cell(r.eps, (v) => upd((c: any) => (c.epf.ceilings[i].eps = v)))}</td><td>{cell(r.edli, (v) => upd((c: any) => (c.epf.ceilings[i].edli = v)))}</td><td><Btn small color="#c62828" onClick={() => upd((c: any) => c.epf.ceilings.splice(i, 1))}><span>Remove</span></Btn></td></tr>)}
            </tbody></table>
          </Section>
          <p className="evs-sub" style={{ marginTop: 6 }}>Voluntary PF (VPF) % is set per employee in Salary Assignment and is on the actual PF wage. EPS is credited only for a verified pension-scheme member (set in Salary Assignment); otherwise the whole employer share goes to EPF.</p></>}
        {tab === 'esi' && <div className="evs-grid2"><On p="esi.enabled" /><N p="esi.wageCeiling" label="ESI wage ceiling (gross ₹ per month)" hint="An employee whose monthly gross is above this is not covered" /><N p="esi.disabledCeiling" label="Ceiling for persons with disability" /><N p="esi.employeePct" label="Employee %" /><N p="esi.employerPct" label="Employer %" /></div>}
        {tab === 'pt' && <><div className="evs-grid2"><On p="pt.enabled" /></div>
          <div className="flex flex-wrap items-center gap-2" style={{ margin: '8px 0' }}><select value={ptState} onChange={(e) => setPtState(e.target.value)} data-testid="hr-ps-ptstate">{Object.keys(s.pt.states).map((x) => <option key={x}>{x}</option>)}</select>
            <input placeholder="New state name" value={newState} onChange={(e) => setNewState(e.target.value)} style={{ width: 160 }} /><Btn small color="#3d4a5c" onClick={() => { const n = newState.trim(); if (n && !s.pt.states[n]) { upd((c) => (c.pt.states[n] = { slabs: [] })); setPtState(n); setNewState(''); } }}><span>+ Add state</span></Btn></div>
          {s.pt.states[ptState] && <><table className="evs-table"><thead><tr><th>Applies to</th><th>Monthly gross from</th><th>Up to (blank = no limit)</th><th>Monthly PT ₹</th><th>February PT ₹ (blank = same)</th><th /></tr></thead><tbody>
            {s.pt.states[ptState].slabs.map((r: Rec, i: number) => <tr key={i}><td><select value={r.gender} onChange={(e) => upd((c) => (c.pt.states[ptState].slabs[i].gender = e.target.value))}><option value="Any">Any</option><option value="M">Men</option><option value="F">Women</option></select></td><td>{cell(r.from, (v) => upd((c) => (c.pt.states[ptState].slabs[i].from = v)))}</td><td>{cell(r.to, (v) => upd((c) => (c.pt.states[ptState].slabs[i].to = v === '' ? null : v)))}</td><td>{cell(r.amount, (v) => upd((c) => (c.pt.states[ptState].slabs[i].amount = v)), 70)}</td><td>{cell(r.feb ?? '', (v) => upd((c) => { if (v === '') delete c.pt.states[ptState].slabs[i].feb; else c.pt.states[ptState].slabs[i].feb = v; }), 70)}</td><td><Btn small color="#c62828" onClick={() => upd((c) => c.pt.states[ptState].slabs.splice(i, 1))}><span>Remove</span></Btn></td></tr>)}</tbody></table>
            <Btn small color="#3d4a5c" onClick={() => upd((c) => c.pt.states[ptState].slabs.push({ gender: 'Any', from: 0, to: null, amount: 0 }))}><span>+ Add slab</span></Btn></>}</>}
        {tab === 'lwf' && <><div className="evs-grid2"><On p="lwf.enabled" /></div>
          <table className="evs-table" style={{ marginTop: 6 }}><thead><tr><th>State</th><th>Deducted in months (e.g. 6,12)</th><th>Employee ₹</th><th>Employer ₹</th></tr></thead><tbody>
            {Object.entries(s.lwf.states).map(([st, r]: [string, any]) => <tr key={st}><td><b>{st}</b></td><td>{cell(r.months.join(','), (v) => upd((c) => (c.lwf.states[st].months = v.split(',').map((x: string) => Number(x.trim())).filter((x: number) => x >= 1 && x <= 12))), 110, 'text')}</td><td>{cell(r.employee, (v) => upd((c) => (c.lwf.states[st].employee = v)), 70)}</td><td>{cell(r.employer, (v) => upd((c) => (c.lwf.states[st].employer = v)), 70)}</td></tr>)}</tbody></table></>}
        {tab === 'tds' && <><div className="evs-grid2"><N p="tds.cess" label="Health and education cess %" /></div>{slabEditor('new')}{slabEditor('old')}
          <Section title="Limits for deductions (old regime and employer NPS)"><div className="evs-grid3"><N p="tds.limits.c80" label="Section 80C limit" /><N p="tds.limits.nps1b" label="80CCD(1B) NPS" /><N p="tds.limits.dSelf" label="80D self and family" /><N p="tds.limits.dSelfSenior" label="80D self (senior)" /><N p="tds.limits.dParents" label="80D parents" /><N p="tds.limits.dParentsSenior" label="80D parents (senior)" /><N p="tds.limits.homeLoan" label="Home loan interest 24(b)" /><N p="tds.limits.hraMetro" label="HRA % of basic (metro)" /><N p="tds.limits.hraNonMetro" label="HRA % of basic (non-metro)" /><N p="tds.limits.npsEmployerNew" label="Employer NPS % of basic (new)" /><N p="tds.limits.npsEmployerOld" label="Employer NPS % of basic (old)" /></div></Section></>}
        <Footer left={dirty ? 'You have unsaved changes.' : 'Saved.'}><Btn color="#6b7480" onClick={() => setS(null)}><span>Discard changes</span></Btn><PBtn perm="payroll.settings" onClick={save} disabled={!dirty} testid="hr-ps-save"><span>Save settings</span></PBtn></Footer>
      </div>
      </SCtx.Provider>
    </HrPage>
  );
}

// ================================================================ salary structures
export function StructuresPage() {
  const d = useHr(); const mounted = useMounted(); const user = useHrUser(); const { msg, act } = useAct(); const [form, setForm] = useState<{ id?: string } | null>(null);
  if (!mounted) return <Loading />;
  return (
    <HrPage title="Salary Structures" section="4. Payroll" testid="hr-str" info={<Stat label="Step" value="2 of 11" color="#0d3b6e" />}>
      <Note msg={msg} testid="hr-str" />
      <div className="evs-bar"><span className="evs-sub">A structure says how a monthly gross is split into Basic, HRA and other allowances. The employee is linked to it in Salary Assignment.</span><PBtn perm="payroll.assign" onClick={() => setForm({})} testid="hr-str-new"><span>+ New structure</span></PBtn></div>
      <Table testid="hr-str-table" head={['Structure', 'Components', 'Example: gross ₹50,000', 'Used by', 'Status', '']} empty={!d.salaryStructures.length && 'None.'}>
        {d.salaryStructures.map((s) => { const ex = structureAmounts(s.lines, 50000); return (
          <tr key={s.id}><td><b>{s.name}</b>{sub(s.description)}</td><td>{s.lines.map((l: StructLine) => `${l.code} (${l.calc === 'PercentOfGross' ? `${l.value}% of gross` : l.calc === 'PercentOfBasic' ? `${l.value}% of basic` : l.calc === 'Fixed' ? `₹${l.value}` : 'balance'})`).join(', ')}</td>
            <td>{ex.map((x) => `${x.code} ${x.amount}`).join(' · ')}</td><td>{d.payAssign.filter((a) => a.structureId === s.id && a.status === 'Active').length} employees</td><td><StatusPill status={s.status} /></td><td><PBtn small perm="payroll.assign" color="#0d59a0" onClick={() => setForm({ id: s.id })}><span>Edit</span></PBtn></td></tr>); })}
      </Table>
      {form && <StructForm id={form.id} onClose={() => setForm(null)} onSaved={(t) => { setForm(null); act(() => 0, t); }} />}
    </HrPage>
  );
}
function StructForm({ id, onClose, onSaved }: { id?: string; onClose: () => void; onSaved: (t: string) => void }) {
  const d = useHr(); const user = useHrUser(); const ex = id ? byId(d.salaryStructures, id) : null;
  const [name, setName] = useState(ex?.name || ''); const [desc, setDesc] = useState(ex?.description || ''); const [status, setStatus] = useState(ex?.status || 'Active'); const [err, setErr] = useState('');
  const [lines, setLines] = useState<StructLine[]>(ex ? clone(ex.lines) : [{ code: 'BASIC', name: 'Basic Salary', calc: 'PercentOfGross', value: 50, pfWage: true }, { code: 'HRA', name: 'House Rent Allowance', calc: 'PercentOfBasic', value: 50 }, { code: 'SPL', name: 'Special Allowance', calc: 'Balance', value: 0 }]);
  const set = (i: number, p: Partial<StructLine>) => setLines((l) => l.map((x, k) => (k === i ? { ...x, ...p } : x)));
  const probe = (() => { try { return structureAmounts(lines.map((l) => ({ ...l, value: Number(l.value) || 0 })), 100000); } catch { return []; } })();
  const save = () => { try { saveStructure({ name, description: desc, lines, status }, user, id); onSaved('Salary structure saved.'); } catch (e: any) { setErr(e.message); } };
  return (
    <Dialog title={id ? `Edit ${ex?.name}` : 'New salary structure'} onClose={onClose} testid="hr-str-form" width={900}>
      {err && <p className="evs-note bad" role="alert">{err}</p>}
      <div className="evs-grid2"><Fld label="Structure name" req><input value={name} onChange={(e) => setName(e.target.value)} data-testid="hr-str-name" /></Fld><Fld label="Description"><input value={desc} onChange={(e) => setDesc(e.target.value)} /></Fld>{id && <Fld label="Status"><select value={status} onChange={(e) => setStatus(e.target.value)}><option>Active</option><option>Inactive</option></select></Fld>}</div>
      <table className="evs-table" style={{ marginTop: 8 }}><thead><tr><th>Code</th><th>Name</th><th>Calculated as</th><th>Value</th><th>PF wage</th><th>At ₹1,00,000</th><th /></tr></thead><tbody>
        {lines.map((l, i) => <tr key={i}><td><input value={l.code} onChange={(e) => set(i, { code: e.target.value.toUpperCase() })} style={{ width: 80 }} data-testid={`hr-str-code-${i}`} /></td><td><input value={l.name} onChange={(e) => set(i, { name: e.target.value })} /></td>
          <td><select value={l.calc} onChange={(e) => set(i, { calc: e.target.value })}>{CALC_TYPES.map((c) => <option key={c} value={c}>{{ PercentOfGross: '% of gross', PercentOfBasic: '% of basic', Fixed: 'Fixed ₹ per month', Balance: 'Balance of gross' }[c]}</option>)}</select></td>
          <td>{l.calc === 'Balance' ? '-' : <input type="number" value={l.value} onChange={(e) => set(i, { value: e.target.value })} style={{ width: 90 }} data-testid={`hr-str-val-${i}`} />}</td><td><input type="checkbox" checked={!!l.pfWage} onChange={(e) => set(i, { pfWage: e.target.checked })} /></td><td>{probe.find((x) => x.code === l.code)?.amount ?? '-'}</td><td><Btn small color="#c62828" onClick={() => setLines((x) => x.filter((_, k) => k !== i))}><span>Remove</span></Btn></td></tr>)}</tbody></table>
      <div className="flex justify-between" style={{ marginTop: 6 }}><Btn small color="#3d4a5c" onClick={() => setLines((l) => [...l, { code: '', name: '', calc: 'Fixed', value: 0 }])}><span>+ Add component</span></Btn><span className="evs-sub">Total at ₹1,00,000: {probe.reduce((a, x) => a + x.amount, 0)}</span></div>
      <Footer left="BASIC is required. One component can be the Balance (special allowance) so the parts always add up to the gross."><Btn color="#6b7480" onClick={onClose}><span>Cancel</span></Btn><PBtn perm="payroll.assign" onClick={save} testid="hr-str-save"><span>Save structure</span></PBtn></Footer>
    </Dialog>
  );
}

// ================================================================ 2. Salary structure assignment
const PT_STATES = (d: any) => Object.keys(d.settings.pt.states); const LWF_STATES = (d: any) => Object.keys(d.settings.lwf.states);
export function SalaryAssignmentPage() {
  const d = useHr(); const mounted = useMounted(); const user = useHrUser(); const { msg, act } = useAct();
  const [q, setQ] = useState(''); const [form, setForm] = useState<{ empId: string } | null>(null); const [log, setLog] = useState<Rec | null>(null);
  if (!mounted) return <Loading />;
  const emps = d.employees.filter((e) => !['Relieved', 'Terminated'].includes(e.status) && match(q, e.code, fullName(e))).sort((a, b) => a.code.localeCompare(b.code));
  const cur = (id: string) => assignmentFor(d, id, '9999-12'); const e = form ? byId(d.employees, form.empId) : null; const a = form ? cur(form.empId) : null;
  return (
    <HrPage title="Salary Structure Assignment" section="4. Payroll" testid="hr-pa" info={<><Stat label="Assigned" value={emps.filter((x) => cur(x.id)).length} color="#1d7a43" /><Stat label="Not assigned" value={emps.filter((x) => !cur(x.id)).length} color="#c62828" /></>}>
      <Note msg={msg} testid="hr-pa" />
      <Bar q={q} setQ={setQ} placeholder="Search employee" testid="hr-pa" right={<span className="evs-sub">Step 2 of 11 · India payroll details of each employee</span>} />
      <Table testid="hr-pa-table" head={['Employee', 'Structure', 'Monthly gross', 'PF / VPF', 'ESI', 'PT / LWF state', 'PAN / UAN', 'Bank', 'From', '']} empty={!emps.length && 'No employees.'}>
        {emps.map((x) => { const p = cur(x.id); return (
          <tr key={x.id}><td><b>{x.code}</b> {fullName(x)}{sub(x.status)}</td>
            {p ? <><td>{nameOf(d.salaryStructures, p.structureId)}</td><td><b>{inr(p.monthlyGross)}</b></td><td>{p.pfApplicable ? `Yes${p.pfOnActualWage ? ' (actual wage)' : ''}${p.vpfPct ? ` + VPF ${p.vpfPct}%` : ''}` : 'No'}{p.pfApplicable && p.epsStatus ? sub(`EPS: ${p.epsStatus}`) : null}</td><td>{p.esiApplicable ? `Yes${p.disabled ? ' (disabled)' : ''}` : 'No'}</td><td>{p.ptState}{sub(p.lwfState)}</td><td>{p.pan}{sub(p.uan || '-')}</td><td>{p.bankName}{sub(`${p.accountNo} · ${p.ifsc}`)}</td><td>{fmtDate(p.effectiveFrom)}</td></>
              : <td colSpan={8}><span style={{ color: '#c62828' }}>No salary assigned. This employee will be left out of payroll.</span></td>}
            <td style={{ whiteSpace: 'nowrap' }}><PBtn small perm="payroll.assign" color="#0d59a0" onClick={() => setForm({ empId: x.id })} testid={`hr-pa-edit-${x.code}`}><span>{p ? 'Revise' : 'Assign'}</span></PBtn>{p && <> <LogBtn onClick={() => setLog(p)} /></>}</td></tr>); })}
      </Table>
      {form && e && <AssignDialog e={e} a={a} onClose={() => setForm(null)} onSaved={() => { setForm(null); act(() => 0, `Salary assignment saved for ${fullName(e)}.`); }} user={user} />}
      {log && <LogDialog title="Salary assignment" log={log.log} onClose={() => setLog(null)} />}
    </HrPage>
  );
}
function AssignDialog({ e, a, onClose, onSaved, user }: { e: Rec; a?: Rec | null; onClose: () => void; onSaved: () => void; user: any }) {
  const d = useHr();
  const initial: AssignForm = a ? { employeeId: e.id, structureId: a.structureId, monthlyGross: a.monthlyGross, effectiveFrom: today() > e.doj ? today() : e.doj, pfApplicable: a.pfApplicable, pfOnActualWage: a.pfOnActualWage, vpfPct: a.vpfPct || 0, esiApplicable: a.esiApplicable, disabled: a.disabled, ptState: a.ptState, lwfState: a.lwfState, uan: a.uan, esiNo: a.esiNo, pan: a.pan, bankName: a.bankName, accountNo: a.accountNo, ifsc: a.ifsc, holder: a.holder, epsStatus: a.epsStatus || 'Pending Verification', prevPfMember: !!a.prevPfMember, pfMembershipDate: a.pfMembershipDate || '', epsEligibleFrom: a.epsEligibleFrom || '' }
    : { employeeId: e.id, structureId: '', monthlyGross: '', effectiveFrom: e.doj > today() ? e.doj : e.doj < '2026-04-01' ? '2026-04-01' : e.doj, pfApplicable: true, pfOnActualWage: false, vpfPct: 0, esiApplicable: false, disabled: false, ptState: 'Maharashtra', lwfState: 'Maharashtra', uan: '', esiNo: '', pan: '', bankName: '', accountNo: '', ifsc: '', holder: fullName(e), epsStatus: 'Pending Verification', prevPfMember: false, pfMembershipDate: '', epsEligibleFrom: '' };
  return (
    <FormDialog title={`${a ? 'Revise' : 'Assign'} salary · ${e.code} ${fullName(e)}`} testid="hr-pa-form" perm="payroll.assign" confirm="Save assignment" width={940} onClose={onClose} initial={initial as any} validate={(v) => validateAssign(d, v as any)}
      fields={[
        { key: 'structureId', label: 'Salary structure', type: 'select', req: true, options: opts(activeOf(d.salaryStructures)) }, { key: 'monthlyGross', label: 'Monthly gross salary ₹', type: 'number', req: true }, { key: 'effectiveFrom', label: 'Effective from', type: 'date', req: true },
        { key: 'pan', label: 'PAN', req: true, upper: true, hint: 'Needed for income tax (TDS)' }, { key: 'pfApplicable', label: 'EPF applicable', type: 'check' }, { key: 'pfOnActualWage', label: 'EPF on actual wage (no ceiling)', type: 'check', show: (v) => v.pfApplicable },
        { key: 'uan', label: 'UAN (12 digits)', show: (v) => v.pfApplicable }, { key: 'vpfPct', label: 'VPF % of PF wage', type: 'number', show: (v) => v.pfApplicable },
        { key: 'epsStatus', label: 'EPS pension membership', type: 'select', options: ['Pending Verification', 'Member', 'Not eligible'].map((x) => ({ v: x, l: x })), show: (v) => v.pfApplicable, hint: 'UAN alone is not proof. EPS is credited only for a verified Member; otherwise the whole employer share goes to EPF' },
        { key: 'prevPfMember', label: 'Had an EPF/EPS account before joining', type: 'check', show: (v) => v.pfApplicable }, { key: 'pfMembershipDate', label: 'First EPF membership date (if known)', type: 'date', show: (v) => v.pfApplicable }, { key: 'epsEligibleFrom', label: 'EPS eligible from (if verified)', type: 'date', show: (v) => v.pfApplicable && v.epsStatus === 'Member' },
        { key: 'esiApplicable', label: 'ESI applicable', type: 'check', hint: 'Applies only while monthly gross is within the ESI ceiling' },
        { key: 'esiNo', label: 'ESI IP number', show: (v) => v.esiApplicable }, { key: 'disabled', label: 'Person with disability (higher ESI ceiling)', type: 'check', show: (v) => v.esiApplicable },
        { key: 'ptState', label: 'Professional Tax state', type: 'select', req: true, options: PT_STATES(d).map((x: string) => ({ v: x, l: x })) }, { key: 'lwfState', label: 'LWF state', type: 'select', req: true, options: LWF_STATES(d).map((x: string) => ({ v: x, l: x })) },
        { key: 'bankName', label: 'Bank name', req: true }, { key: 'holder', label: 'Account holder', req: true }, { key: 'accountNo', label: 'Account number', req: true }, { key: 'ifsc', label: 'IFSC', req: true, upper: true },
      ]}
      extra={(v) => { const st = byId(d.salaryStructures, v.structureId); if (!st || !(Number(v.monthlyGross) > 0)) return null; const parts = structureAmounts(st.lines, Number(v.monthlyGross)); const pf = parts.filter((x) => x.pfWage).reduce((x, y) => x + y.amount, 0); const epf = epfFor(d.settings, pf, v as any);
        return <div className="evs-note" style={{ marginTop: 8 }}>Monthly split: {parts.map((x) => `${x.code} ${x.amount}`).join(' · ')}. PF wage {pf}{v.pfApplicable ? ` → EPF ${epf.employee}${epf.vpf ? ` + VPF ${epf.vpf}` : ''}` : ''}.</div>; }}
      onSubmit={(v) => { saveAssignment(v as any, user); onSaved(); }} />
  );
}

// ================================================================ 3. Employee tax declaration
export function TaxDeclarationPage() {
  const d = useHr(); const mounted = useMounted(); const user = useHrUser(); const { msg, act } = useAct();
  const fy = fyOf(); const [emp, setEmp] = useState(''); const [form, setForm] = useState(false); const [dlg, setDlg] = useState<{ kind: string; x: Rec } | null>(null); const [log, setLog] = useState<Rec | null>(null);
  if (!mounted) return <Loading />;
  const rows = d.declarations.filter((x) => x.fy === fy && (!emp || x.employeeId === emp));
  const e = byId(d.employees, emp);
  return (
    <HrPage title="Employee Tax Declaration" section="4. Payroll" testid="hr-td" info={<><Stat label={`FY ${fy}`} value={`${d.declarations.filter((x) => x.fy === fy).length} declared`} color="#1e9bea" /><Stat label="To verify" value={d.declarations.filter((x) => x.status === 'Submitted').length} color="#d98a3a" /></>}>
      <Note msg={msg} testid="hr-td" />
      <div className="evs-bar" style={{ gap: 8, flexWrap: 'wrap' }}><span className="flex items-center gap-2"><select value={emp} onChange={(x) => setEmp(x.target.value)} style={{ minWidth: 300 }} data-testid="hr-td-emp"><option value="">All employees</option>{d.employees.filter((x) => assignmentFor(d, x.id, '9999-12')).map((x) => <option key={x.id} value={x.id}>{empLabel(d, x.id)}</option>)}</select></span>
        <PBtn perm="tax.declare" onClick={() => setForm(true)} disabled={!e} title={!e ? 'Choose an employee first' : undefined} testid="hr-td-new"><span>{rows.length && emp ? 'Edit declaration' : 'Declare'}</span></PBtn></div>
      <p className="evs-note" style={{ margin: '8px 10px 0' }}>Step 3 of 11. Choose the tax regime and declare rent, investments and other income for FY 20{fy.slice(0, 2)}-{fy.slice(3)}. TDS is worked out from the <b>submitted</b> declaration; without one the new regime with no exemptions is used.</p>
      <Table testid="hr-td-table" head={['Employee', 'Regime', 'Rent / year', '80C', '80D', 'NPS (1B / employer)', 'Home loan interest', 'Other income', 'Status', 'Actions']} empty={!rows.length && 'No declarations for this financial year.'}>
        {rows.map((x) => { const c80 = Object.values(x.sec80C || {}).reduce((a: number, v: any) => a + Number(v || 0), 0); return (
          <tr key={x.id}><td>{empLabel(d, x.employeeId)}</td><td><b>{x.regime}</b></td><td>{inr(x.rentPaid)}</td><td>{inr(c80)}</td><td>{inr(Number(x.sec80D?.self || 0) + Number(x.sec80D?.parents || 0))}</td><td>{inr(x.sec80CCD1B)} / {inr(x.employerNps)}</td><td>{inr(x.homeLoanInterest)}</td><td>{inr(Number(x.otherIncome || 0) + Number(x.prevIncome || 0))}</td><td><StatusPill status={x.status} /></td>
            <td style={{ whiteSpace: 'nowrap' }}>{x.status === 'Submitted' && <><PBtn small perm="tax.verify" color="#1d7a43" onClick={() => act(() => decideDeclaration(x.id, 'Verify', user, ''), 'Declaration verified (proofs checked).')} testid={`hr-td-ok-${x.id}`}><span>Verify</span></PBtn> <PBtn small perm="tax.verify" color="#c62828" onClick={() => setDlg({ kind: 'Reject', x })}><span>Reject</span></PBtn></>}
              {x.status === 'Verified' && <PBtn small perm="tax.verify" color="#6b7480" onClick={() => setDlg({ kind: 'Reopen', x })}><span>Reopen</span></PBtn>} <LogBtn onClick={() => setLog(x)} /></td></tr>); })}
      </Table>
      {form && e && <DeclForm e={e} onClose={() => setForm(false)} onDone={(t) => { setForm(false); act(() => 0, t); }} />}
      {dlg && <ActionDialog title={`${dlg.kind} declaration`} testid="hr-td-act" confirm={dlg.kind} color="#c62828" perm="tax.verify" fields={[{ key: 'r', label: 'Reason', req: true, type: 'textarea' }]} onClose={() => setDlg(null)} onSubmit={(v) => { act(() => decideDeclaration(dlg.x.id, dlg.kind as any, user, v.r), `Declaration ${dlg.kind === 'Reopen' ? 'reopened' : 'rejected'}.`) && setDlg(null); }} />}
      {log && <LogDialog title="Tax declaration" log={log.log} onClose={() => setLog(null)} />}
    </HrPage>
  );
}
function DeclForm({ e, onClose, onDone }: { e: Rec; onClose: () => void; onDone: (t: string) => void }) {
  const d = useHr(); const user = useHrUser(); const fy = fyOf(); const ex = d.declarations.find((x) => x.employeeId === e.id && x.fy === fy);
  const [x, setX] = useState<Rec>(() => clone(ex || emptyDecl(e.id, fy))); const [err, setErr] = useState('');
  const set = (p: Rec) => setX((o) => ({ ...o, ...p })); const num = (k: string, label: string, o?: { in?: 'sec80C' | 'sec80D' }) => <Fld label={label}><input type="number" min={0} value={(o?.in ? x[o.in]?.[k] : x[k]) ?? 0} onChange={(ev) => o?.in ? set({ [o.in]: { ...x[o.in], [k]: ev.target.value } }) : set({ [k]: ev.target.value })} data-testid={`hr-td-${k}`} /></Fld>;
  const a = assignmentFor(d, e.id, '9999-12'); const st = a ? byId(d.salaryStructures, a.structureId) : null;
  const est = (regime: 'New' | 'Old') => { if (!a || !st) return null; const parts = structureAmounts(st.lines, a.monthlyGross); const basic = (parts.find((p) => p.code === 'BASIC')?.amount || 0) * 12; const hra = (parts.find((p) => p.code === 'HRA')?.amount || 0) * 12; const pf = parts.filter((p) => p.pfWage).reduce((s, p) => s + p.amount, 0); const epf = epfFor(d.settings, pf, a as any);
    const dd = deductions(d.settings.tds, x, regime, { annualBasic: basic, annualHra: hra, epfAnnual: (epf.employee + epf.vpf) * 12, ptAnnual: 2400 }); const ded = Object.values(dd).reduce((s, v) => s + v, 0); const cfg = regime === 'New' ? d.settings.tds.new : d.settings.tds.old;
    const taxable = Math.max(0, a.monthlyGross * 12 + Number(x.otherIncome || 0) - cfg.std - ded); return { taxable, ...incomeTax(d.settings.tds, regime, taxable) }; };
  const nw = est('New'), od = est('Old');
  const save = (submit: boolean) => { try { saveDeclaration(x, user, submit); onDone(submit ? 'Declaration submitted for verification.' : 'Declaration saved as a draft.'); } catch (er: any) { setErr(er.message); } };
  const errs = validateDecl(x);
  return (
    <Dialog title={`Tax declaration FY ${fy} · ${e.code} ${fullName(e)}`} onClose={onClose} testid="hr-td-form" width={940}>
      {err && <p className="evs-note bad" role="alert">{err}</p>}
      <div className="evs-grid2"><Fld label="Tax regime" req><select value={x.regime} onChange={(ev) => set({ regime: ev.target.value })} data-testid="hr-td-regime"><option>New</option><option>Old</option></select></Fld>
        <Fld label="Previous employer (this year)">{<div className="flex gap-2"><input type="number" placeholder="Income" value={x.prevIncome} onChange={(ev) => set({ prevIncome: ev.target.value })} /><input type="number" placeholder="TDS" value={x.prevTds} onChange={(ev) => set({ prevTds: ev.target.value })} /></div>}</Fld>
        {num('otherIncome', 'Other income (annual)')}</div>
      {x.regime === 'Old' ? <>
        <Section title="House rent allowance (HRA)"><div className="evs-grid3">{num('rentPaid', 'Rent paid per year ₹')}<Fld label="Metro city (Delhi, Mumbai, Kolkata, Chennai)"><input type="checkbox" checked={!!x.metroCity} onChange={(ev) => set({ metroCity: ev.target.checked })} /></Fld><Fld label="Landlord PAN" error={errs.landlordPan}><input value={x.landlordPan} onChange={(ev) => set({ landlordPan: ev.target.value.toUpperCase() })} /></Fld></div></Section>
        <Section title="Section 80C (limit applies together with your EPF)"><div className="evs-grid3">{num('ppf', 'PPF', { in: 'sec80C' })}{num('elss', 'ELSS mutual funds', { in: 'sec80C' })}{num('lic', 'Life insurance premium', { in: 'sec80C' })}{num('nsc', 'NSC / tax-saver FD', { in: 'sec80C' })}{num('tuition', 'Children tuition fee', { in: 'sec80C' })}{num('homeLoanPrincipal', 'Home loan principal', { in: 'sec80C' })}{num('other', 'Other 80C', { in: 'sec80C' })}</div></Section>
        <Section title="Other deductions"><div className="evs-grid3">{num('self', '80D medical insurance: self and family', { in: 'sec80D' })}{num('parents', '80D medical insurance: parents', { in: 'sec80D' })}{num('sec80CCD1B', 'NPS 80CCD(1B)')}{num('homeLoanInterest', 'Home loan interest (24b)')}{num('eduLoanInterest', 'Education loan interest (80E)')}
          <Fld label="Self / spouse is a senior citizen"><input type="checkbox" checked={!!x.sec80D?.selfSenior} onChange={(ev) => set({ sec80D: { ...x.sec80D, selfSenior: ev.target.checked } })} /></Fld><Fld label="Parents are senior citizens"><input type="checkbox" checked={!!x.sec80D?.parentsSenior} onChange={(ev) => set({ sec80D: { ...x.sec80D, parentsSenior: ev.target.checked } })} /></Fld></div></Section></>
        : <p className="evs-sub" style={{ margin: '8px 0' }}>The new regime allows only the standard deduction and employer NPS contribution. Choose Old regime to declare rent, 80C, 80D, NPS and loan interest.</p>}
      <Section title="Employer NPS (allowed in both regimes)"><div className="evs-grid3">{num('employerNps', 'Employer NPS contribution (annual)')}</div></Section>
      {nw && od && <Section title="Estimated annual tax at the current salary (before the TDS already deducted)"><div className="evs-grid2"><div className="evs-note">New regime: taxable {inr(nw.taxable)} → tax <b>{inr(nw.total)}</b></div><div className="evs-note">Old regime: taxable {inr(od.taxable)} → tax <b>{inr(od.total)}</b></div></div><p className="evs-sub">{nw.total <= od.total ? 'The new regime gives the lower tax with these figures.' : 'The old regime gives the lower tax with these figures.'}</p></Section>}
      <Footer><Btn color="#6b7480" onClick={onClose}><span>Cancel</span></Btn><PBtn perm="tax.declare" color="#3d4a5c" onClick={() => save(false)} testid="hr-td-draft"><span>Save draft</span></PBtn><PBtn perm="tax.declare" onClick={() => save(true)} testid="hr-td-submit"><span>Submit</span></PBtn></Footer>
    </Dialog>
  );
}
