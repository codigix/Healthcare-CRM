"use client";

import React, { useMemo, useState } from 'react';
import { CheckCircle2, Download, Eye, Pencil, Plus, Power, Trash2, XCircle } from 'lucide-react';
import { useMounted } from '@/features/admin/ui';
import { type Rec, byId, nameOf, useInv } from '@/data/inventory/store';
import {
  DEPARTMENTS, INDIAN_STATES, PAYMENT_TERMS, SIMPLE, type SimpleKind, VENDOR_DOC_TYPES, VENDOR_TYPES, WAREHOUSE_TYPES, decideVendor, emptyVendor, emptyWarehouse, historyOf,
  itemsUsing, saveSimple, saveVendor, saveWarehouse, setVendorStatus, simpleNextCode, validateSimple, validateVendor, validateWarehouse, vendorToForm, warehouseToForm,
} from '@/data/inventory/masters';
import { onHand } from '@/data/inventory/stock';
import {
  ActionDialog, Bar, Btn, Cell, Dialog, Fld, Footer, IconBtn, InfoBox, InvPage, LogBtn, LogDialog, Note, PBtn, Pad, Section, Stat, StatusPill, Table, dateTime, downloadCsv, errText, match, rs, useInvUser, type Msg,
} from './ui';

const err1 = (e: Record<string, string>) => { const n = Object.keys(e).length; return n === 1 ? Object.values(e)[0] : `Please correct the ${n} fields marked in red.`; };

// ================================================================ Item Categories (+ units, manufacturers, brands)
function SimpleMaster({ kind }: { kind: SimpleKind }) {
  const d = useInv(); const user = useInvUser(); const def = SIMPLE[kind];
  const blankForm = () => Object.fromEntries([...def.fields.map(([k]) => [k, '']), ['status', 'Active']]) as Record<string, string>;
  const [f, setF] = useState<Record<string, string>>(blankForm); const [editId, setEditId] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({}); const [msg, setMsg] = useState<Msg>(null); const [q, setQ] = useState(''); const [hist, setHist] = useState<Rec | null>(null);
  const rows = d[kind].filter((r) => match(q, r.code, r.name, r.description, r.country, nameOf(d.manufacturers, r.manufacturerId))).sort((a, b) => String(a.name).localeCompare(String(b.name)));
  const reset = () => { setF(blankForm()); setEditId(''); setErrors({}); };
  const save = () => {
    const e = validateSimple(d, kind, f, editId || undefined); setErrors(e);
    if (Object.keys(e).length) { setMsg({ t: err1(e), bad: true }); return; }
    try { const r = saveSimple(kind, f, user, editId || undefined); setMsg({ t: `${def.singular} "${r.name}" ${editId ? 'updated' : 'saved'}.` }); reset(); } catch (x) { setMsg({ t: errText(x), bad: true }); }
  };
  const edit = (r: Rec) => { setEditId(r.id); setF({ ...Object.fromEntries(def.fields.map(([k]) => [k, String(r[k] ?? '')])), status: r.status || 'Active' }); setErrors({}); setMsg(null); };
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => { setF({ ...f, [k]: e.target.value }); setErrors((x) => { const n = { ...x }; delete n[k]; return n; }); };
  return (
    <>
      <Note msg={msg} testid={`sm-${kind}`} />
      <Pad>
        <Section title={editId ? `Edit ${def.singular}` : `New ${def.singular}`}>
          <div className="evs-grid3">
            {def.fields.map(([k, label, req]) => (
              <Fld key={k} label={label} req={req || (k === 'code' && !def.prefix)} error={errors[k]} hint={k === 'code' && def.prefix ? (editId ? 'Cannot be changed' : 'Auto-generated') : undefined}>
                {k === 'code' && def.prefix ? <input className="evs-ro" readOnly value={editId ? f.code : simpleNextCode(d, kind)} />
                  : k === 'manufacturerId' ? <select value={f[k]} onChange={set(k)} data-testid={`sm-${kind}-${k}`}><option value="">Select</option>{d.manufacturers.filter((m) => m.status === 'Active' || m.id === f[k]).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
                    : <input value={f[k]} onChange={set(k)} data-testid={`sm-${kind}-${k}`} maxLength={k === 'code' ? 6 : 120} />}
              </Fld>
            ))}
            <Fld label="Status"><select value={f.status} onChange={set('status')} data-testid={`sm-${kind}-status`}><option>Active</option><option>Inactive</option></select></Fld>
          </div>
          <div className="flex justify-end gap-2">
            {editId && <Btn color="#6b7480" onClick={reset}><span>Cancel</span></Btn>}
            <PBtn perm="master.edit" onClick={save} testid={`sm-${kind}-save`}><span>{editId ? 'Update' : 'Save'}</span></PBtn>
          </div>
        </Section>
      </Pad>
      <Bar q={q} setQ={setQ} placeholder={`Search ${def.title.toLowerCase()}`} testid={`sm-${kind}`} />
      <Table testid={`sm-${kind}-table`} head={['SN', ...def.fields.map(([, l]) => l), 'Items using', 'Status', 'Action']} empty={!rows.length && 'Nothing found.'}>
        {rows.map((r, i) => (
          <tr key={r.id}><td>{i + 1}</td>{def.fields.map(([k]) => <td key={k}>{k === 'manufacturerId' ? nameOf(d.manufacturers, r[k]) : r[k] || '-'}</td>)}<td>{itemsUsing(d, kind, r.id)}</td><td><StatusPill status={r.status || 'Active'} /></td>
            <td><span className="inline-flex gap-1.5"><IconBtn title="Edit" color="#5b4fc7" onClick={() => edit(r)} testid={`sm-${kind}-edit-${i}`}><Pencil size={14} /></IconBtn><LogBtn onClick={() => setHist(r)} /></span></td></tr>
        ))}
      </Table>
      {hist && <LogDialog title={hist.name} log={historyOf(d, kind, hist.id).reverse().map((h) => ({ ...h, note: h.changes?.length ? h.changes.map((c: any) => `${c.label}: ${c.from} → ${c.to}`).join('; ') : h.note }))} onClose={() => setHist(null)} />}
    </>
  );
}
export function CategoriesPage() {
  const d = useInv(); const mounted = useMounted(); const [tab, setTab] = useState<SimpleKind>('categories');
  if (!mounted) return <div className="evs"><p className="evs-hint">Loading...</p></div>;
  const tabs = (Object.keys(SIMPLE) as SimpleKind[]).map((k) => [k, `${SIMPLE[k].title.toUpperCase()} (${d[k].length})`]) as [string, string][];
  return (
    <InvPage title="Item Categories" section="Masters" testid="cat" tabs={tabs} tab={tab} onTab={(k) => setTab(k as SimpleKind)}
      info={<><Stat label="Categories" value={d.categories.length} color="#1e9bea" /><Stat label="Units" value={d.units.length} color="#1d7a43" /><Stat label="Manufacturers" value={d.manufacturers.length} color="#d98a3a" /></>}>
      <SimpleMaster key={tab} kind={tab} />
    </InvPage>
  );
}

// ================================================================ Vendor Master
function VendorView({ v, onClose }: { v: Rec; onClose: () => void }) {
  const d = useInv(); const live = byId(d.vendors, v.id) || v;
  const pos = d.pos.filter((p) => p.vendorId === v.id && p.status !== 'Cancelled');
  return (
    <Dialog title={`Vendor ${live.code} · ${live.name}`} onClose={onClose} testid="ven-view" width={960}>
      <InfoBox>
        <Cell k="Vendor Type" v={live.vendorType} /><Cell k="Approval" v={<StatusPill status={live.approval} />} /><Cell k="Status" v={<StatusPill status={live.status} />} />
        <Cell k="Contact Person" v={live.contactPerson} /><Cell k="Mobile" v={live.mobile} /><Cell k="Email" v={live.email} />
        <Cell k="GSTIN" v={live.gstin} /><Cell k="PAN" v={live.pan} /><Cell k="Address" v={`${live.address}, ${live.city}, ${live.state} ${live.pincode}`} />
        <Cell k="Bank" v={live.bankName} /><Cell k="Account" v={`${live.accountNo} (${live.accountHolder})`} /><Cell k="IFSC" v={live.ifsc} />
        <Cell k="Payment Terms" v={live.paymentTerms} /><Cell k="Credit Period" v={`${live.creditDays} days`} /><Cell k="Approved" v={live.approvedBy ? `${live.approvedBy} · ${dateTime(live.approvedAt)}` : '-'} />
      </InfoBox>
      <Section title={`Vendor Documents (${(live.documents || []).length})`}>
        <table className="evs-table"><thead><tr>{['Document', 'Number', 'Valid Till', 'File'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{(live.documents || []).map((x: any, i: number) => <tr key={i}><td>{x.type}</td><td>{x.number || '-'}</td><td>{x.validTill || '-'}</td><td>{x.fileName || '-'}</td></tr>)}
            {!(live.documents || []).length && <tr><td colSpan={4} className="evs-none">No document.</td></tr>}</tbody></table>
      </Section>
      <Section title={`Purchase Orders (${pos.length})`}>
        <p className="evs-sub">Total ordered: <b>{rs(pos.reduce((a, p) => a + p.total, 0))}</b>{pos.length ? ` · last PO ${pos[pos.length - 1].no}` : ''}</p>
      </Section>
    </Dialog>
  );
}
export function VendorMasterPage() {
  const d = useInv(); const mounted = useMounted(); const user = useInvUser();
  const [tab, setTab] = useState('list'); const [editId, setEditId] = useState(''); const [f, setF] = useState<any>(emptyVendor); const [errors, setErrors] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<Msg>(null); const [q, setQ] = useState(''); const [fa, setFa] = useState(''); const [fs, setFs] = useState('Active');
  const [view, setView] = useState<Rec | null>(null); const [act, setAct] = useState<{ kind: string; v: Rec } | null>(null); const [hist, setHist] = useState<Rec | null>(null);
  const rows = useMemo(() => d.vendors.filter((v) => match(q, v.code, v.name, v.gstin, v.city, v.contactPerson, v.mobile) && (!fa || v.approval === fa) && (fs === 'All' || v.status === fs)).sort((a, b) => String(a.code).localeCompare(String(b.code))), [d, q, fa, fs]);
  if (!mounted) return <div className="evs"><p className="evs-hint">Loading...</p></div>;
  const editing = editId ? byId(d.vendors, editId) : null;
  const open = (v?: Rec) => { setEditId(v?.id || ''); setF(v ? vendorToForm(v) : emptyVendor()); setErrors({}); setMsg(null); setTab('form'); };
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    let v: string = e.target.value; if (['gstin', 'pan', 'ifsc'].includes(k)) v = v.toUpperCase();
    setF((x: any) => { const n = { ...x, [k]: v }; if (k === 'gstin' && v.length >= 12 && !x.pan) n.pan = v.slice(2, 12); if (k === 'paymentTerms') { const t = PAYMENT_TERMS.find(([p]) => p === v); if (t) n.creditDays = String(t[1]); } if (k === 'name' && (!x.accountHolder || x.accountHolder === x.name)) n.accountHolder = v; return n; });
    setErrors((x) => { const n = { ...x }; delete n[k]; return n; });
  };
  const setDoc = (i: number, k: string, v: string) => setF((x: any) => ({ ...x, documents: x.documents.map((doc: any, j: number) => (j === i ? { ...doc, [k]: v } : doc)) }));
  const save = () => {
    const e = validateVendor(d, f, editId || undefined); setErrors(e);
    if (Object.keys(e).length) { setMsg({ t: err1(e), bad: true }); return; }
    try { const v = saveVendor(f, user, editId || undefined); setMsg({ t: `Vendor ${v.code} · ${v.name} ${editId ? 'updated' : 'saved'}${v.approval === 'Pending Approval' ? ' and waiting for approval' : ''}.` }); setTab('list'); setEditId(''); }
    catch (x) { setMsg({ t: errText(x), bad: true }); }
  };
  const pending = d.vendors.filter((v) => v.approval === 'Pending Approval').length;
  const TABS: [string, string][] = [['list', `VENDOR LIST (${d.vendors.length})`], ['form', editing ? `EDIT VENDOR · ${editing.code}` : 'NEW VENDOR REGISTRATION']];
  const E = errors;
  return (
    <InvPage title="Vendor Master" section="Masters" testid="ven" tabs={TABS} tab={tab} onTab={(k) => (k === 'list' ? setTab('list') : open())}
      info={<><Stat label="Vendors" value={d.vendors.length} color="#1e9bea" /><Stat label="Approved" value={d.vendors.filter((v) => v.approval === 'Approved').length} color="#1d7a43" /><Stat label="Pending approval" value={pending} color="#d98a3a" /></>}>
      <Note msg={msg} testid="ven" />
      {tab === 'list' && <>
        <Bar q={q} setQ={setQ} placeholder="Code, name, GSTIN, city, contact" testid="ven"
          right={<><Btn color="#3d4a5c" onClick={() => downloadCsv('vendors', ['Code', 'Name', 'Type', 'Contact', 'Mobile', 'Email', 'GSTIN', 'PAN', 'City', 'State', 'Payment Terms', 'Credit Days', 'Approval', 'Status'], rows.map((v) => [v.code, v.name, v.vendorType, v.contactPerson, v.mobile, v.email, v.gstin, v.pan, v.city, v.state, v.paymentTerms, v.creditDays, v.approval, v.status]))}><Download size={14} /><span>Export</span></Btn>
            <PBtn perm="vendor.edit" onClick={() => open()} testid="ven-new"><Plus size={14} /><span>New Vendor</span></PBtn></>}>
          <select value={fa} onChange={(e) => setFa(e.target.value)} style={{ width: 160 }}><option value="">All approvals</option>{['Approved', 'Pending Approval', 'Rejected'].map((s) => <option key={s}>{s}</option>)}</select>
          <select value={fs} onChange={(e) => setFs(e.target.value)} style={{ width: 110 }}>{['Active', 'Inactive', 'All'].map((s) => <option key={s}>{s}</option>)}</select>
        </Bar>
        <Table testid="ven-table" head={['SN', 'Vendor Code', 'Vendor Name', 'Type', 'Contact', 'GSTIN / PAN', 'City', 'Terms', 'Approval', 'Status', 'Action']} empty={!rows.length && 'No vendor matches.'}>
          {rows.map((v, i) => (
            <tr key={v.id} data-code={v.code}>
              <td>{i + 1}</td><td><b>{v.code}</b></td><td><button type="button" className="evs-link" style={{ fontSize: 12, fontWeight: 600, textDecoration: 'none', textAlign: 'left' }} onClick={() => setView(v)}>{v.name}</button><div className="evs-sub">{v.email || '-'}</div></td>
              <td>{v.vendorType}</td><td>{v.contactPerson}<div className="evs-sub">{v.mobile}</div></td><td style={{ fontFamily: 'monospace', fontSize: 11 }}>{v.gstin}<div>{v.pan}</div></td><td>{v.city}<div className="evs-sub">{v.state}</div></td>
              <td>{v.paymentTerms}<div className="evs-sub">{v.creditDays} days credit</div></td><td><StatusPill status={v.approval} /></td><td><StatusPill status={v.status} /></td>
              <td style={{ whiteSpace: 'nowrap' }}><span className="inline-flex items-center gap-1.5">
                <IconBtn title="View" color="#1b7fc7" onClick={() => setView(v)}><Eye size={15} /></IconBtn>
                <IconBtn title="Edit" color="#5b4fc7" onClick={() => open(v)} testid={`ven-edit-${v.code}`}><Pencil size={14} /></IconBtn>
                {v.approval === 'Pending Approval' && <PBtn perm="vendor.approve" small color="#1d7a43" onClick={() => setAct({ kind: 'approve', v })} testid={`ven-approve-${v.code}`}><CheckCircle2 size={13} /><span>Approve</span></PBtn>}
                <IconBtn title={v.status === 'Active' ? 'Deactivate' : 'Activate'} color={v.status === 'Active' ? '#c62828' : '#1d7a43'} onClick={() => setAct({ kind: 'status', v })} testid={`ven-toggle-${v.code}`}><Power size={14} /></IconBtn>
                <LogBtn onClick={() => setHist(v)} />
              </span></td>
            </tr>
          ))}
        </Table>
      </>}
      {tab === 'form' && (
        <Pad>
          <Section title="Vendor Details">
            <div className="evs-grid3">
              <Fld label="Vendor Code" hint={editing ? 'Cannot be changed' : 'Auto-generated on save'}><input className="evs-ro" readOnly value={editing ? editing.code : 'VEN-xxxx'} /></Fld>
              <Fld label="Vendor Name" req error={E.name}><input value={f.name} onChange={set('name')} data-testid="ven-name" /></Fld>
              <Fld label="Vendor Type" req error={E.vendorType}><select value={f.vendorType} onChange={set('vendorType')} data-testid="ven-type"><option value="">Select</option>{VENDOR_TYPES.map((t) => <option key={t}>{t}</option>)}</select></Fld>
              <Fld label="Contact Person" req error={E.contactPerson}><input value={f.contactPerson} onChange={set('contactPerson')} data-testid="ven-contact" /></Fld>
              <Fld label="Mobile Number" req error={E.mobile}><input value={f.mobile} onChange={set('mobile')} maxLength={10} inputMode="numeric" data-testid="ven-mobile" /></Fld>
              <Fld label="Email" error={E.email}><input type="email" value={f.email} onChange={set('email')} data-testid="ven-email" /></Fld>
            </div>
          </Section>
          <Section title="Tax Registration">
            <div className="evs-grid3">
              <Fld label="GSTIN" req error={E.gstin} hint="15 characters, e.g. 27AABCS1234F1Z5"><input value={f.gstin} onChange={set('gstin')} maxLength={15} style={{ fontFamily: 'monospace' }} data-testid="ven-gstin" /></Fld>
              <Fld label="PAN" req error={E.pan} hint="Filled from the GSTIN"><input value={f.pan} onChange={set('pan')} maxLength={10} style={{ fontFamily: 'monospace' }} data-testid="ven-pan" /></Fld>
            </div>
          </Section>
          <Section title="Address">
            <div className="evs-grid3">
              <Fld label="Address" req error={E.address}><input value={f.address} onChange={set('address')} data-testid="ven-address" /></Fld>
              <Fld label="City" req error={E.city}><input value={f.city} onChange={set('city')} data-testid="ven-city" /></Fld>
              <Fld label="State" req error={E.state}><select value={f.state} onChange={set('state')}>{INDIAN_STATES.map((s) => <option key={s}>{s}</option>)}</select></Fld>
              <Fld label="PIN Code" req error={E.pincode}><input value={f.pincode} onChange={set('pincode')} maxLength={6} inputMode="numeric" data-testid="ven-pin" /></Fld>
            </div>
          </Section>
          <Section title="Bank Details" right={<span className="evs-sub" style={{ fontWeight: 400 }}>Changing bank or tax details of an approved vendor sends it back for approval.</span>}>
            <div className="evs-grid3">
              <Fld label="Bank Name" req error={E.bankName}><input value={f.bankName} onChange={set('bankName')} data-testid="ven-bank" /></Fld>
              <Fld label="Account Holder" req error={E.accountHolder}><input value={f.accountHolder} onChange={set('accountHolder')} /></Fld>
              <Fld label="Account Number" req error={E.accountNo}><input value={f.accountNo} onChange={set('accountNo')} inputMode="numeric" data-testid="ven-acno" /></Fld>
              <Fld label="IFSC" req error={E.ifsc}><input value={f.ifsc} onChange={set('ifsc')} maxLength={11} style={{ fontFamily: 'monospace' }} data-testid="ven-ifsc" /></Fld>
            </div>
          </Section>
          <Section title="Commercial Terms">
            <div className="evs-grid3">
              <Fld label="Payment Terms" req error={E.paymentTerms}><select value={f.paymentTerms} onChange={set('paymentTerms')} data-testid="ven-terms">{PAYMENT_TERMS.map(([t]) => <option key={t}>{t}</option>)}</select></Fld>
              <Fld label="Credit Period (days)" req error={E.creditDays}><input type="number" min={0} value={f.creditDays} onChange={set('creditDays')} data-testid="ven-credit" /></Fld>
            </div>
          </Section>
          <Section title="Vendor Documents" right={<Btn small onClick={() => setF((x: any) => ({ ...x, documents: [...x.documents, { type: '', number: '', validTill: '', fileName: '' }] }))} testid="ven-doc-add"><Plus size={13} /><span>Add Document</span></Btn>}>
            <table className="evs-table inv-grid"><thead><tr>{['Document Type', 'Number', 'Valid Till', 'File', ''].map((h) => <th key={h}>{h}</th>)}</tr></thead>
              <tbody>{f.documents.map((doc: any, i: number) => (
                <tr key={i} className={E[`doc${i}`] ? 'bad' : ''}>
                  <td><select value={doc.type} onChange={(e) => setDoc(i, 'type', e.target.value)}><option value="">Select</option>{VENDOR_DOC_TYPES.map((t) => <option key={t}>{t}</option>)}</select>{E[`doc${i}`] && <div style={{ color: '#c62828', fontSize: 11 }}>{E[`doc${i}`]}</div>}</td>
                  <td><input value={doc.number} onChange={(e) => setDoc(i, 'number', e.target.value)} /></td>
                  <td><input type="date" value={doc.validTill} onChange={(e) => setDoc(i, 'validTill', e.target.value)} /></td>
                  <td><input type="file" onChange={(e) => setDoc(i, 'fileName', e.target.files?.[0]?.name || '')} style={{ border: 0 }} />{doc.fileName && <div className="evs-sub">{doc.fileName}</div>}</td>
                  <td><IconBtn title="Remove" color="#c62828" onClick={() => setF((x: any) => ({ ...x, documents: x.documents.filter((_: any, j: number) => j !== i) }))}><Trash2 size={13} /></IconBtn></td>
                </tr>))}
                {!f.documents.length && <tr><td colSpan={5} className="evs-none">No document yet. At least one is needed for approval. (Only the file name is stored in this browser version.)</td></tr>}</tbody></table>
          </Section>
          <Footer left={editing ? <>Approval: <b>{editing.approval}</b> · created {dateTime(editing.createdAt)} by {editing.createdBy}</> : undefined}>
            <Btn color="#6b7480" onClick={() => setTab('list')}><span>Cancel</span></Btn>
            <PBtn perm="vendor.edit" onClick={save} testid="ven-save"><span>{editing ? 'Update Vendor' : 'Save Vendor'}</span></PBtn>
          </Footer>
        </Pad>
      )}
      {view && <VendorView v={view} onClose={() => setView(null)} />}
      {hist && <LogDialog title={`${hist.code} · ${hist.name}`} log={byId(d.vendors, hist.id)?.log || []} onClose={() => setHist(null)} />}
      {act?.kind === 'approve' && <ActionDialog title={`Approve vendor ${act.v.code}`} testid="ven-dec" perm="vendor.approve" confirm="Approve" color="#1d7a43" intro={<p><b>{act.v.name}</b> · GSTIN {act.v.gstin} · {(act.v.documents || []).length} document(s). Approved vendors can receive RFQs and POs.</p>}
        fields={[{ key: 'remarks', label: 'Remarks', type: 'textarea' }]} onClose={() => setAct(null)}
        onSubmit={(v) => { decideVendor(act.v.id, true, user, v.remarks); setAct(null); setMsg({ t: `Vendor ${act.v.code} approved.` }); }} />}
      {act?.kind === 'approve' ? null : act?.kind === 'status' && <ActionDialog title={`${act.v.status === 'Active' ? 'Deactivate' : 'Activate'} vendor ${act.v.code}`} testid="ven-status" perm="vendor.edit" confirm={act.v.status === 'Active' ? 'Deactivate' : 'Activate'} color={act.v.status === 'Active' ? '#c62828' : '#1d7a43'}
        fields={[{ key: 'reason', label: 'Reason', req: act.v.status === 'Active', type: 'textarea' }]} onClose={() => setAct(null)}
        intro={act.v.approval === 'Pending Approval' ? <p className="evs-sub">To reject a pending vendor instead, use <button type="button" className="evs-link" onClick={() => setAct({ kind: 'reject', v: act.v })}>Reject registration</button>.</p> : undefined}
        onSubmit={(v) => { setVendorStatus(act.v.id, act.v.status === 'Active' ? 'Inactive' : 'Active', user, v.reason); setAct(null); setMsg({ t: `Vendor ${act.v.code} ${act.v.status === 'Active' ? 'deactivated' : 'activated'}.` }); }} />}
      {act?.kind === 'reject' && <ActionDialog title={`Reject vendor ${act.v.code}`} testid="ven-rej" perm="vendor.approve" confirm="Reject" color="#c62828" fields={[{ key: 'remarks', label: 'Reason', req: true, type: 'textarea' }]} onClose={() => setAct(null)}
        onSubmit={(v) => { decideVendor(act.v.id, false, user, v.remarks); setAct(null); setMsg({ t: `Vendor ${act.v.code} rejected.` }); }} />}
    </InvPage>
  );
}

// ================================================================ Warehouse Master
export function WarehouseMasterPage() {
  const d = useInv(); const mounted = useMounted(); const user = useInvUser();
  const [tab, setTab] = useState('list'); const [editId, setEditId] = useState(''); const [f, setF] = useState<any>(emptyWarehouse); const [errors, setErrors] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<Msg>(null); const [q, setQ] = useState(''); const [hist, setHist] = useState<Rec | null>(null);
  if (!mounted) return <div className="evs"><p className="evs-hint">Loading...</p></div>;
  const rows = d.warehouses.filter((w) => match(q, w.code, w.name, w.type, w.department, w.incharge));
  const editing = editId ? byId(d.warehouses, editId) : null;
  const open = (w?: Rec) => { setEditId(w?.id || ''); setF(w ? warehouseToForm(w) : emptyWarehouse()); setErrors({}); setMsg(null); setTab('form'); };
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => { setF({ ...f, [k]: k === 'code' ? e.target.value.toUpperCase() : e.target.value }); setErrors((x) => { const n = { ...x }; delete n[k]; return n; }); };
  const setLoc = (i: number, k: string, v: string) => setF((x: any) => ({ ...x, locations: x.locations.map((l: any, j: number) => (j === i ? { ...l, [k]: k === 'code' ? v.toUpperCase() : v } : l)) }));
  const value = (whId: string) => d.batches.filter((b) => b.warehouseId === whId && b.qty > 0).reduce((a, b) => a + b.qty * b.rate, 0);
  const save = () => {
    const e = validateWarehouse(d, f, editId || undefined); setErrors(e);
    if (Object.keys(e).length) { setMsg({ t: err1(e), bad: true }); return; }
    try { const w = saveWarehouse(f, user, editId || undefined); setMsg({ t: `Warehouse ${w.code} · ${w.name} ${editId ? 'updated' : 'saved'}.` }); setTab('list'); } catch (x) { setMsg({ t: errText(x), bad: true }); }
  };
  const E = errors;
  return (
    <InvPage title="Warehouse Master" section="Masters" testid="wh" tabs={[['list', `WAREHOUSES (${d.warehouses.length})`], ['form', editing ? `EDIT · ${editing.code}` : 'NEW WAREHOUSE']]} tab={tab} onTab={(k) => (k === 'list' ? setTab('list') : open())}
      info={<><Stat label="Warehouses" value={d.warehouses.length} color="#1e9bea" /><Stat label="Stock value" value={rs(d.batches.filter((b) => b.qty > 0).reduce((a, b) => a + b.qty * b.rate, 0))} color="#1d7a43" /></>}>
      <Note msg={msg} testid="wh" />
      {tab === 'list' && <>
        <Bar q={q} setQ={setQ} placeholder="Code, name, type, department, in-charge" testid="wh" right={<PBtn perm="warehouse.edit" onClick={() => open()} testid="wh-new"><Plus size={14} /><span>New Warehouse</span></PBtn>} />
        <Table testid="wh-table" head={['SN', 'Code', 'Warehouse Name', 'Type', 'Department', 'In-charge', 'Racks / Shelves', 'Items in stock', 'Stock Value', 'Status', 'Action']} empty={!rows.length && 'No warehouse.'}>
          {rows.map((w, i) => (
            <tr key={w.id}><td>{i + 1}</td><td><b>{w.code}</b>{w.isMain === 'Yes' && <div className="evs-sub" style={{ color: '#1d7a43' }}>Main receiving store</div>}</td><td>{w.name}<div className="evs-sub">{w.address}</div></td><td>{w.type}</td><td>{w.department || '-'}</td>
              <td>{w.incharge}<div className="evs-sub">{w.phone}</div></td><td>{(w.locations || []).map((l: any) => l.code).join(', ') || '-'}</td>
              <td>{new Set(d.batches.filter((b) => b.warehouseId === w.id && b.qty > 0).map((b) => b.itemId)).size}</td><td className="num">{rs(value(w.id))}</td><td><StatusPill status={w.status} /></td>
              <td><span className="inline-flex gap-1.5"><IconBtn title="Edit" color="#5b4fc7" onClick={() => open(w)} testid={`wh-edit-${w.code}`}><Pencil size={14} /></IconBtn><LogBtn onClick={() => setHist(w)} /></span></td></tr>
          ))}
        </Table>
      </>}
      {tab === 'form' && (
        <Pad>
          <Section title="Warehouse Details">
            <div className="evs-grid3">
              <Fld label="Warehouse Code" req error={E.code}><input value={f.code} onChange={set('code')} maxLength={12} placeholder="e.g. WH-RAD" data-testid="wh-code" /></Fld>
              <Fld label="Warehouse Name" req error={E.name}><input value={f.name} onChange={set('name')} data-testid="wh-name" /></Fld>
              <Fld label="Warehouse Type" req error={E.type}><select value={f.type} onChange={set('type')} data-testid="wh-type"><option value="">Select</option>{WAREHOUSE_TYPES.map((t) => <option key={t}>{t}</option>)}</select></Fld>
              <Fld label="Department" req={f.type && f.type !== 'Central Warehouse'} error={E.department}><select value={f.department} onChange={set('department')} data-testid="wh-dept"><option value="">None (hospital-wide)</option>{DEPARTMENTS.map((t) => <option key={t}>{t}</option>)}</select></Fld>
              <Fld label="Location / Address"><input value={f.address} onChange={set('address')} placeholder="Floor, block" /></Fld>
              <Fld label="Store In-charge" req error={E.incharge}><input value={f.incharge} onChange={set('incharge')} data-testid="wh-incharge" /></Fld>
              <Fld label="Phone" error={E.phone}><input value={f.phone} onChange={set('phone')} maxLength={10} /></Fld>
              <Fld label="Main receiving store" hint="Goods from vendors are delivered here by default"><select value={f.isMain} onChange={set('isMain')}><option>No</option><option>Yes</option></select></Fld>
              <Fld label="Status" error={E.status}><select value={f.status} onChange={set('status')}><option>Active</option><option>Inactive</option></select></Fld>
            </div>
          </Section>
          <Section title="Racks / Shelves" right={<Btn small onClick={() => setF((x: any) => ({ ...x, locations: [...x.locations, { code: '', description: '' }] }))} testid="wh-loc-add"><Plus size={13} /><span>Add Rack / Shelf</span></Btn>}>
            <table className="evs-table inv-grid"><thead><tr>{['Rack / Shelf Code', 'Description', ''].map((h) => <th key={h}>{h}</th>)}</tr></thead>
              <tbody>{f.locations.map((l: any, i: number) => <tr key={i} className={E[`loc${i}`] ? 'bad' : ''}><td style={{ width: 220 }}><input value={l.code} onChange={(e) => setLoc(i, 'code', e.target.value)} />{E[`loc${i}`] && <div style={{ color: '#c62828', fontSize: 11 }}>{E[`loc${i}`]}</div>}</td><td><input value={l.description} onChange={(e) => setLoc(i, 'description', e.target.value)} /></td>
                <td style={{ width: 40 }}><IconBtn title="Remove" color="#c62828" onClick={() => setF((x: any) => ({ ...x, locations: x.locations.filter((_: any, j: number) => j !== i) }))}><Trash2 size={13} /></IconBtn></td></tr>)}
                {!f.locations.length && <tr><td colSpan={3} className="evs-none">No rack / shelf yet.</td></tr>}</tbody></table>
          </Section>
          <Footer><Btn color="#6b7480" onClick={() => setTab('list')}><span>Cancel</span></Btn><PBtn perm="warehouse.edit" onClick={save} testid="wh-save"><span>{editing ? 'Update' : 'Save'}</span></PBtn></Footer>
        </Pad>
      )}
      {hist && <LogDialog title={`${hist.code} · ${hist.name}`} log={historyOf(d, 'warehouse', hist.id).reverse().map((h) => ({ ...h, note: h.changes?.length ? h.changes.map((c: any) => `${c.label}: ${c.from} → ${c.to}`).join('; ') : h.note }))} onClose={() => setHist(null)} />}
    </InvPage>
  );
}
export { onHand, XCircle };
