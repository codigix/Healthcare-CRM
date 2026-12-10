"use client";

import React, { useState } from 'react';
import { Pencil, Power } from 'lucide-react';
import { useMounted } from '@/features/admin/ui';
import { SearchSelect } from '@/features/reception/parts';
import { useHr, byId, fullName, nameOf, type Rec } from '@/data/hr/store';
import { can } from '@/data/hr/roles';
import { MASTERS, type MDef, masterDef, saveMaster, setMasterStatus, validateMaster } from '@/data/hr/masters';
import { Bar, Btn, Dialog, Fld, Footer, HrPage, IconBtn, Note, PBtn, Stat, StatusPill, Table, errText, fmtDate, match, useAct, useHrUser } from './ui';

const show = (d: any, def: MDef, key: string, r: Rec) => {
  const v = r[key]; const f = def.fields.find((x) => x.key === key);
  if (key === 'head') return v ? fullName(byId(d.employees, v)) : '-';
  if (f?.ref) return byId(d[f.ref], v)?.name || '-';
  if (f?.type === 'check') return v ? 'Yes' : 'No';
  if (f?.type === 'date') return fmtDate(v);
  return v === '' || v === undefined ? '-' : String(v);
};
const COL_LABEL: Record<string, string> = { head: 'Head of department', departmentId: 'Department', graceMinutes: 'Grace (min)', annual: 'Days / year', pfWage: 'PF wage', clinical: 'Clinical' };

export function MastersPage({ coll }: { coll: MDef['coll'] }) {
  const d = useHr(); const mounted = useMounted(); const user = useHrUser(); const def = masterDef(coll); const { msg, setMsg, act } = useAct();
  const [q, setQ] = useState(''); const [edit, setEdit] = useState<{ id?: string } | null>(null); const [show_, setShowInactive] = useState(false);
  if (!mounted) return <div className="evs"><p className="evs-hint">Loading...</p></div>;
  const rows = d[coll].filter((r) => (show_ || r.status !== 'Inactive') && match(q, ...Object.values(r).map(String), def.fields.filter((f) => f.ref).map((f) => byId(d[f.ref!], r[f.key])?.name)));
  const sorted = [...rows].sort((a, b) => String(a.date || a.name || a.code).localeCompare(String(b.date || b.name || b.code)));
  return (
    <HrPage title={def.title} section="Setup" testid={`hr-m-${coll}`} info={<Stat label="Active" value={d[coll].filter((r) => r.status !== 'Inactive').length} color="#1d7a43" />}>
      <Note msg={msg} testid={`hr-m-${coll}`} />
      <Bar q={q} setQ={setQ} placeholder={`Search ${def.title.toLowerCase()}`} testid={`hr-m-${coll}`}
        right={<><label className="evs-sub"><input type="checkbox" checked={show_} onChange={(e) => setShowInactive(e.target.checked)} /> Show inactive</label><PBtn perm="master.edit" onClick={() => setEdit({})} testid={`hr-m-${coll}-new`}><span>+ New {def.single.toLowerCase()}</span></PBtn></>}>
      </Bar>
      <Table testid={`hr-m-${coll}-table`} head={[...def.columns.map((c) => COL_LABEL[c] || def.fields.find((f) => f.key === c)?.label || c), 'Status', '']} empty={!sorted.length && 'Nothing found.'}>
        {sorted.map((r) => (
          <tr key={r.id}>
            {def.columns.map((c) => <td key={c}>{show(d, def, c, r)}</td>)}
            <td><StatusPill status={r.status || 'Active'} /></td>
            <td style={{ whiteSpace: 'nowrap' }}>
              <IconBtn title="Edit" color="#0d59a0" onClick={() => setEdit({ id: r.id })} disabled={!can(user.role, 'master.edit')} testid={`hr-m-${coll}-edit-${r.id}`}><Pencil size={14} /></IconBtn>
              <IconBtn title={r.status === 'Inactive' ? 'Activate' : 'Deactivate'} color={r.status === 'Inactive' ? '#1d7a43' : '#c62828'} disabled={!can(user.role, 'master.edit')}
                onClick={() => act(() => setMasterStatus(coll, r.id, r.status === 'Inactive' ? 'Active' : 'Inactive', user), r.status === 'Inactive' ? 'Activated.' : 'Deactivated.')} testid={`hr-m-${coll}-toggle-${r.id}`}><Power size={14} /></IconBtn>
            </td>
          </tr>
        ))}
      </Table>
      {edit && <MasterForm def={def} id={edit.id} onClose={() => setEdit(null)} onSaved={(t) => { setEdit(null); setMsg({ t }); }} />}
    </HrPage>
  );
}

function MasterForm({ def, id, onClose, onSaved }: { def: MDef; id?: string; onClose: () => void; onSaved: (t: string) => void }) {
  const d = useHr(); const user = useHrUser();
  const [f, setF] = useState<Rec>(() => { const r = id ? byId(d[def.coll], id) : null; return Object.fromEntries(def.fields.map((x) => [x.key, r ? r[x.key] : x.type === 'check' ? (x.key === 'paid') : x.type === 'select' && x.options ? (x.options[0] === 'Any' ? 'Any' : '') : ''])); });
  const [touched, setTouched] = useState(false); const [err, setErr] = useState('');
  const errs = touched ? validateMaster(d, def, f, id) : {};
  const save = () => { setTouched(true); setErr(''); const e = validateMaster(d, def, f, id); if (Object.keys(e).length) { setErr(Object.keys(e).length === 1 ? Object.values(e)[0] : `Please correct the ${Object.keys(e).length} fields marked in red`); return; } try { saveMaster(def.coll, f, user, id); onSaved(`${def.single} saved.`); } catch (x) { setErr(errText(x)); } };
  return (
    <Dialog title={`${id ? 'Edit' : 'New'} ${def.single.toLowerCase()}`} onClose={onClose} testid={`hr-m-${def.coll}-form`} width={640}>
      {err && <p className="evs-note bad" role="alert">{err}</p>}
      <div className="evs-grid2">
        {def.fields.map((x) => (
          <Fld key={x.key} label={x.label} req={x.required} error={errs[x.key]} hint={x.hint}>
            {x.ref === 'employees' ? <SearchSelect value={f[x.key] ?? ''} onChange={(v) => setF({ ...f, [x.key]: v })} placeholder="Search employee by name or code" testId="hr-mf-head" options={d.employees.filter((r) => !['Relieved', 'Terminated'].includes(r.status) || r.id === f[x.key]).sort((a, b) => a.code.localeCompare(b.code)).map((r) => ({ value: r.id, label: `${r.code} · ${fullName(r)} · ${nameOf(d.designations, r.designationId)}` }))} />
              : x.type === 'check' ? <input type="checkbox" checked={!!f[x.key]} onChange={(e) => setF({ ...f, [x.key]: e.target.checked })} data-testid={`hr-mf-${x.key}`} />
              : x.type === 'select' ? <select value={f[x.key] ?? ''} onChange={(e) => setF({ ...f, [x.key]: e.target.value })} data-testid={`hr-mf-${x.key}`}><option value="">Select</option>{x.ref ? d.departments.filter((r) => r.status !== 'Inactive').map((r) => <option key={r.id} value={r.id}>{r.name}</option>) : x.options!.map((o) => <option key={o}>{o}</option>)}</select>
                : <input type={x.type === 'number' ? 'number' : x.type} value={f[x.key] ?? ''} onChange={(e) => setF({ ...f, [x.key]: e.target.value })} data-testid={`hr-mf-${x.key}`} />}
          </Fld>
        ))}
      </div>
      <Footer><Btn color="#6b7480" onClick={onClose}><span>Cancel</span></Btn><PBtn perm="master.edit" onClick={save} testid="hr-mf-save"><span>Save</span></PBtn></Footer>
    </Dialog>
  );
}
export const MASTER_LIST = MASTERS;
