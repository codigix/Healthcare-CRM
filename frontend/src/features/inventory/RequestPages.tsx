"use client";

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ClipboardCheck, Eye, PackageCheck, Pencil, Plus, Send, ShoppingCart, Trash2, XCircle } from 'lucide-react';
import { useMounted } from '@/features/admin/ui';
import { type InvDb, type Rec, byId, peekNo, today, useInv } from '@/data/inventory/store';
import { DEPARTMENTS, activeWarehouses, mainWarehouse } from '@/data/inventory/masters';
import { expiredQty, fefo, freeQty, heldQty, itemOf, onHand, reservedQty, unitOf } from '@/data/inventory/stock';
import { PRIORITIES, type ReqForm, cancelRequest, issueStock, issuesOfRequest, lineCheck, pendingQty, requestCheck, saveRequest, validateRequest } from '@/data/inventory/requests';
import {
  ActionDialog, Bar, Btn, Cell, Dialog, Fld, Footer, IconBtn, InfoBox, InvPage, ItemPicker, LogBtn, LogDialog, Note, PBtn, Pad, PrintBtn, Section, Stat, StatusPill, Table,
  errText, fmtDate, itemName, match, printDoc, qtyU, rs, useInvUser, whName, type Msg,
} from './ui';

const blankReq = (d: InvDb): ReqForm => ({ date: today(), department: '', requestedBy: '', requiredDate: today(), priority: 'Routine', remarks: '', warehouseId: mainWarehouse(d)?.id || '', lines: [{ itemId: '', reqQty: '' }] });
const VERDICT_COLOR: Record<string, string> = { 'Fully available': '#1d7a43', 'Partially available': '#d98a3a', 'Not available': '#c62828', 'Nothing pending': '#6b7480' };

export function printRequest(d: InvDb, q: Rec) {
  printDoc({ title: 'DEPARTMENT STOCK REQUIREMENT', no: q.no, status: q.status, meta: [['Request Date', fmtDate(q.date)], ['Department', q.department], ['Requested By', q.requestedBy], ['Required Date', fmtDate(q.requiredDate)], ['Priority', q.priority], ['Issue From', whName(d, q.warehouseId)], ['Remarks', q.remarks]],
    columns: ['#', 'Item', 'Unit', 'Available (at request)', 'Required Qty', 'Shortage', 'Issued'], rows: q.lines.map((l: Rec, i: number) => [i + 1, itemName(d, l.itemId), unitOf(d, l.itemId), l.availableAtRequest, l.reqQty, l.shortageAtRequest, l.issuedQty || 0]), signs: ['Requested by', 'Head of department', 'Store'] });
}
export function printIssueSlip(d: InvDb, iss: Rec) {
  const q = byId(d.requests, iss.requestId);
  printDoc({ title: 'STOCK ISSUE SLIP', no: iss.no, meta: [['Issue Date', fmtDate(iss.date)], ['Department', iss.department], ['Request Reference', q?.no], ['Warehouse', whName(d, iss.warehouseId)], ['Receiver Name', iss.receiverName], ['Issued By', iss.createdBy], ['Remarks', iss.remarks]],
    columns: ['#', 'Item', 'Batch No.', 'Expiry', 'Qty', 'Unit', 'Rate', 'Value'], rows: iss.lines.map((l: Rec, i: number) => [i + 1, itemName(d, l.itemId), l.batchNo || '-', fmtDate(l.expiryDate), l.qty, unitOf(d, l.itemId), rs(l.rate), rs(l.qty * l.rate)]),
    totals: [['Total value', rs(iss.lines.reduce((a: number, l: Rec) => a + l.qty * l.rate, 0))]], signs: ['Issued by (Store)', 'Received by', 'Department in-charge'] });
}

/** Full view of a request: header, live stock check per line, issues done, history. */
export function RequestView({ q, onClose }: { q: Rec; onClose: () => void }) {
  const d = useInv(); const live = byId(d.requests, q.id) || q; const chk = requestCheck(d, live); const iss = issuesOfRequest(d, live.id); const prs = d.prs.filter((p) => p.requestId === live.id);
  return (
    <Dialog title={`Request ${live.no} · ${live.department}`} onClose={onClose} testid="req-view" width={1040}>
      <InfoBox><Cell k="Status" v={<StatusPill status={live.status} />} /><Cell k="Requested By" v={live.requestedBy} /><Cell k="Priority" v={live.priority} />
        <Cell k="Request Date" v={fmtDate(live.date)} /><Cell k="Required Date" v={fmtDate(live.requiredDate)} /><Cell k="Issue From" v={whName(d, live.warehouseId)} />
        <Cell k="Stock check" v={<b style={{ color: VERDICT_COLOR[chk.verdict] }}>{chk.verdict}</b>} /><Cell k="Remarks" v={live.remarks} /></InfoBox>
      <table className="evs-table"><thead><tr>{['Item', 'Required', 'Issued', 'Pending', 'On hand', 'Reserved (others)', 'Free', 'Can issue', 'Shortage', 'On PR'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{live.lines.map((l: Rec, i: number) => { const c = chk.lines[i]; return <tr key={i}><td>{itemName(d, l.itemId)}</td><td>{qtyU(l.reqQty, unitOf(d, l.itemId))}</td><td>{l.issuedQty || 0}</td><td>{c.pending}</td><td>{c.avail}</td><td>{c.reserved}</td><td>{c.free}</td><td style={{ color: '#1d7a43', fontWeight: 700 }}>{c.canIssue}</td><td style={{ color: c.shortage ? '#c62828' : undefined, fontWeight: 700 }}>{c.shortage}</td><td>{c.onPr}</td></tr>; })}</tbody></table>
      <Section title={`Issues (${iss.length}) · Purchase requisitions (${prs.length})`}>
        <p className="evs-sub">{iss.map((x) => `${x.no} on ${fmtDate(x.date)} to ${x.receiverName}`).join(' · ') || 'Nothing issued yet.'}</p>
        <p className="evs-sub">{prs.map((p) => `${p.no} (${p.status})`).join(' · ') || 'No PR raised.'}</p>
      </Section>
    </Dialog>
  );
}

// ================================================================ Department Stock Requirement
export function RequirementPage() {
  const d = useInv(); const mounted = useMounted(); const user = useInvUser();
  const [tab, setTab] = useState('list'); const [editId, setEditId] = useState(''); const [f, setF] = useState<ReqForm | null>(null); const [errors, setErrors] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<Msg>(null); const [q, setQ] = useState(''); const [fs, setFs] = useState('Open'); const [fd, setFd] = useState('');
  const [view, setView] = useState<Rec | null>(null); const [hist, setHist] = useState<Rec | null>(null); const [cancel, setCancel] = useState<Rec | null>(null);
  const rows = useMemo(() => d.requests.filter((r) => match(q, r.no, r.department, r.requestedBy, ...r.lines.map((l: Rec) => itemName(d, l.itemId)))
    && (!fd || r.department === fd) && (fs === 'All' || (fs === 'Open' ? ['Draft', 'Submitted', 'Partially Issued'].includes(r.status) : r.status === fs))).sort((a, b) => String(b.no).localeCompare(String(a.no))), [d, q, fs, fd]);
  if (!mounted) return <div className="evs"><p className="evs-hint">Loading...</p></div>;
  const form = f || blankReq(d);
  const open = (r?: Rec) => { setEditId(r?.id || ''); setF(r ? { date: r.date, department: r.department, requestedBy: r.requestedBy, requiredDate: r.requiredDate, priority: r.priority, remarks: r.remarks, warehouseId: r.warehouseId, lines: r.lines.map((l: Rec) => ({ itemId: l.itemId, reqQty: String(l.reqQty), remarks: l.remarks })) } : { ...blankReq(d), requestedBy: user.name }); setErrors({}); setMsg(null); setTab('form'); };
  const set = (k: keyof ReqForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => { setF({ ...form, [k]: e.target.value }); setErrors((x) => { const n = { ...x }; delete n[k]; return n; }); };
  const setLine = (i: number, k: string, v: string) => { setF({ ...form, lines: form.lines.map((l, j) => (j === i ? { ...l, [k]: v } : l)) }); setErrors((x) => { const n = { ...x }; delete n[`l${i}`]; delete n.lines; return n; }); };
  const save = (submit: boolean) => {
    const e = validateRequest(d, form, editId || undefined); setErrors(e);
    if (Object.keys(e).length) { setMsg({ t: Object.keys(e).length === 1 ? Object.values(e)[0] : `Please correct the ${Object.keys(e).length} fields marked in red.`, bad: true }); return; }
    try { const r = saveRequest(form, user, submit, editId || undefined); setMsg({ t: `Request ${r.no} ${submit ? 'submitted to the store' : 'saved as draft'}.` }); setTab('list'); setF(null); setEditId(''); }
    catch (x) { setMsg({ t: errText(x), bad: true }); }
  };
  const submitDraft = (r: Rec) => { try { saveRequest({ ...(r as any), lines: r.lines.map((l: Rec) => ({ itemId: l.itemId, reqQty: String(l.reqQty), remarks: l.remarks })) }, user, true, r.id); setMsg({ t: `Request ${r.no} submitted.` }); } catch (x) { setMsg({ t: errText(x), bad: true }); } };
  const shortLines = form.lines.filter((l) => l.itemId && Number(l.reqQty) > freeQty(d, l.itemId, form.warehouseId, editId || undefined)).length;
  const editing = editId ? byId(d.requests, editId) : null;
  return (
    <InvPage title="Department Stock Requirement" section="Material Requests" testid="req" tabs={[['list', `REQUESTS (${d.requests.length})`], ['form', editing ? `EDIT · ${editing.no}` : 'NEW STOCK REQUIREMENT']]} tab={tab} onTab={(k) => (k === 'list' ? setTab('list') : open())}
      info={<><Stat label="Waiting at store" value={d.requests.filter((r) => ['Submitted', 'Partially Issued'].includes(r.status)).length} color="#d98a3a" /><Stat label="Drafts" value={d.requests.filter((r) => r.status === 'Draft').length} color="#6b7480" /><Stat label="Issued this month" value={d.requests.filter((r) => r.status === 'Issued' && String(r.date).slice(0, 7) === today().slice(0, 7)).length} color="#1d7a43" /></>}>
      <Note msg={msg} testid="req" />
      {tab === 'list' && <>
        <Bar q={q} setQ={setQ} placeholder="Request no., department, requester, item" testid="req" right={<PBtn perm="request.create" onClick={() => open()} testid="req-new"><Plus size={14} /><span>New Requirement</span></PBtn>}>
          <select value={fd} onChange={(e) => setFd(e.target.value)} style={{ width: 140 }}><option value="">All departments</option>{DEPARTMENTS.map((x) => <option key={x}>{x}</option>)}</select>
          <select value={fs} onChange={(e) => setFs(e.target.value)} style={{ width: 150 }} data-testid="req-fs">{['Open', 'Draft', 'Submitted', 'Partially Issued', 'Issued', 'Cancelled', 'Closed', 'All'].map((x) => <option key={x}>{x}</option>)}</select>
        </Bar>
        <Table testid="req-table" head={['SN', 'Request No.', 'Date', 'Department', 'Requested By', 'Required', 'Priority', 'Items', 'Stock Check', 'Status', 'Action']} empty={!rows.length && 'No request matches.'}>
          {rows.map((r, i) => { const chk = ['Submitted', 'Partially Issued'].includes(r.status) ? requestCheck(d, r) : null; return (
            <tr key={r.id} data-no={r.no}>
              <td>{i + 1}</td><td><b>{r.no}</b></td><td>{fmtDate(r.date)}</td><td>{r.department}</td><td>{r.requestedBy}</td><td>{fmtDate(r.requiredDate)}</td>
              <td style={{ color: r.priority === 'Emergency' ? '#c62828' : r.priority === 'Urgent' ? '#d98a3a' : undefined, fontWeight: r.priority !== 'Routine' ? 700 : 400 }}>{r.priority}</td>
              <td>{r.lines.length}<div className="evs-sub">{r.lines.slice(0, 2).map((l: Rec) => itemName(d, l.itemId)).join(', ')}{r.lines.length > 2 ? '…' : ''}</div></td>
              <td>{chk ? <b style={{ color: VERDICT_COLOR[chk.verdict] }}>{chk.verdict}</b> : '-'}</td><td><StatusPill status={r.status} /></td>
              <td style={{ whiteSpace: 'nowrap' }}><span className="inline-flex items-center gap-1.5">
                <IconBtn title="View" color="#1b7fc7" onClick={() => setView(r)} testid={`req-view-${i}`}><Eye size={15} /></IconBtn>
                {r.status === 'Draft' && <IconBtn title="Edit" color="#5b4fc7" onClick={() => open(r)}><Pencil size={14} /></IconBtn>}
                {r.status === 'Draft' && <PBtn perm="request.create" small onClick={() => submitDraft(r)} testid={`req-submit-${i}`}><Send size={12} /><span>Submit</span></PBtn>}
                {['Submitted', 'Partially Issued'].includes(r.status) && <Link href={`/inventory/requests/issue?req=${r.id}`} className="ecl-ibtn evs-save" style={{ height: 26, fontSize: 11.5, background: '#1d7a43' }} data-testid={`req-issue-${i}`}><PackageCheck size={13} /><span>Issue</span></Link>}
                {chk && chk.lines.some((c: any) => c.uncovered > 0) && <Link href={`/inventory/procurement/requisition?fromReq=${r.id}`} className="ecl-ibtn evs-save" style={{ height: 26, fontSize: 11.5, background: '#d98a3a' }} data-testid={`req-pr-${i}`}><ShoppingCart size={13} /><span>Raise PR</span></Link>}
                {!['Issued', 'Cancelled', 'Closed'].includes(r.status) && <IconBtn title="Cancel request" color="#c62828" onClick={() => setCancel(r)}><XCircle size={14} /></IconBtn>}
                <PrintBtn onClick={() => printRequest(d, r)} /><LogBtn onClick={() => setHist(r)} />
              </span></td>
            </tr>); })}
        </Table>
      </>}
      {tab === 'form' && (
        <Pad>
          {errors.form && <p className="evs-note bad" style={{ margin: '0 0 8px' }}>{errors.form}</p>}
          <Section title="Header Information">
            <div className="evs-grid3">
              <Fld label="Request Number" hint={editing ? undefined : 'Given when saved'}><input className="evs-ro" readOnly value={editing ? editing.no : peekNo(d, 'SR', form.date)} /></Fld>
              <Fld label="Request Date" req error={errors.date}><input type="date" value={form.date} max={today()} onChange={set('date')} /></Fld>
              <Fld label="Department" req error={errors.department}><select value={form.department} onChange={set('department')} data-testid="req-dept"><option value="">Select</option>{DEPARTMENTS.map((x) => <option key={x}>{x}</option>)}</select></Fld>
              <Fld label="Requested By" req error={errors.requestedBy}><input value={form.requestedBy} onChange={set('requestedBy')} data-testid="req-by" /></Fld>
              <Fld label="Required Date" req error={errors.requiredDate}><input type="date" value={form.requiredDate} min={form.date} onChange={set('requiredDate')} data-testid="req-reqdate" /></Fld>
              <Fld label="Priority" req error={errors.priority}><select value={form.priority} onChange={set('priority')} data-testid="req-priority">{PRIORITIES.map((x) => <option key={x}>{x}</option>)}</select></Fld>
              <Fld label="Issue From" req error={errors.warehouseId} hint="Store that will issue the items"><select value={form.warehouseId} onChange={set('warehouseId')} data-testid="req-wh"><option value="">Select</option>{activeWarehouses(d).map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select></Fld>
              <Fld label="Request Remarks" error={errors.remarks} wide><textarea rows={2} value={form.remarks} onChange={set('remarks')} placeholder={form.priority === 'Emergency' ? 'Reason for the emergency (required)' : 'Optional'} data-testid="req-remarks" /></Fld>
            </div>
          </Section>
          <Section title="Item Entry" right={<Btn small onClick={() => setF({ ...form, lines: [...form.lines, { itemId: '', reqQty: '' }] })} testid="req-add-line"><Plus size={13} /><span>Add Item</span></Btn>}>
            {errors.lines && <p style={{ color: '#c62828', fontSize: 11.5, marginBottom: 4 }}>{errors.lines}</p>}
            <table className="evs-table inv-grid" data-testid="req-grid"><thead><tr>{['#', 'Item', 'Unit', 'Available Stock', 'Required Qty', 'Shortage', 'Remarks', ''].map((h) => <th key={h}>{h}</th>)}</tr></thead>
              <tbody>{form.lines.map((l, i) => { const free = l.itemId && form.warehouseId ? freeQty(d, l.itemId, form.warehouseId, editId || undefined) : null; const short = free !== null && Number(l.reqQty) > 0 ? Math.max(0, Number(l.reqQty) - free) : null; return (
                <tr key={i} className={errors[`l${i}`] ? 'bad' : ''}>
                  <td>{i + 1}</td>
                  <td><ItemPicker d={d} value={l.itemId} onChange={(v) => setLine(i, 'itemId', v)} testid={`req-item-${i}`} />{errors[`l${i}`] && <div style={{ color: '#c62828', fontSize: 11 }}>{errors[`l${i}`]}</div>}</td>
                  <td>{l.itemId ? unitOf(d, l.itemId) : '-'}</td>
                  <td className="num">{free === null ? '-' : <b style={{ color: free > 0 ? '#1d7a43' : '#c62828' }}>{free}</b>}</td>
                  <td style={{ width: 110 }}><input type="number" min={1} value={l.reqQty} onChange={(e) => setLine(i, 'reqQty', e.target.value)} data-testid={`req-qty-${i}`} /></td>
                  <td className="num">{short === null ? '-' : <b style={{ color: short ? '#c62828' : '#1d7a43' }}>{short}</b>}</td>
                  <td><input value={l.remarks || ''} onChange={(e) => setLine(i, 'remarks', e.target.value)} /></td>
                  <td><IconBtn title="Remove" color="#c62828" onClick={() => setF({ ...form, lines: form.lines.filter((_, j) => j !== i) })} disabled={form.lines.length === 1}><Trash2 size={13} /></IconBtn></td>
                </tr>); })}</tbody>
              <tfoot><tr><td colSpan={8}>{form.lines.filter((l) => l.itemId).length} item(s) · {shortLines ? <span style={{ color: '#c62828' }}>{shortLines} item(s) short: the store will issue what is available and raise a Purchase Requisition for the rest.</span> : 'All items available.'}</td></tr></tfoot>
            </table>
          </Section>
          <Footer>
            <Btn color="#6b7480" onClick={() => { setTab('list'); setF(null); }} testid="req-cancel"><span>Cancel</span></Btn>
            {editing && <Btn color="#3d4a5c" onClick={() => printRequest(d, editing)}><span>Print</span></Btn>}
            <PBtn perm="request.create" color="#3d4a5c" onClick={() => save(false)} testid="req-draft"><span>Save Draft</span></PBtn>
            <PBtn perm="request.create" onClick={() => save(true)} testid="req-submit"><Send size={13} /><span>Submit</span></PBtn>
          </Footer>
        </Pad>
      )}
      {view && <RequestView q={view} onClose={() => setView(null)} />}
      {hist && <LogDialog title={hist.no} log={byId(d.requests, hist.id)?.log || []} onClose={() => setHist(null)} />}
      {cancel && <ActionDialog title={`Cancel request ${cancel.no}`} perm="request.create" confirm="Cancel Request" color="#c62828" testid="req-cancel-dlg" onClose={() => setCancel(null)}
        intro={cancel.lines.some((l: Rec) => l.issuedQty > 0) ? <p>Part of this request is already issued: it will be <b>short-closed</b> and the remaining reservation released.</p> : <p>The reservation of stock for this request is released.</p>}
        fields={[{ key: 'reason', label: 'Reason', req: true, type: 'textarea' }]} onSubmit={(v) => { const r = cancelRequest(cancel.id, user, v.reason); setCancel(null); setMsg({ t: `Request ${r.no} ${r.status === 'Closed' ? 'short-closed' : 'cancelled'}.` }); }} />}
    </InvPage>
  );
}

// ================================================================ Stock Availability
export function AvailabilityPage() {
  const d = useInv(); const mounted = useMounted();
  const [tab, setTab] = useState('requests'); const [sel, setSel] = useState(''); const [item, setItem] = useState('');
  if (!mounted) return <div className="evs"><p className="evs-hint">Loading...</p></div>;
  const open = d.requests.filter((r) => ['Submitted', 'Partially Issued'].includes(r.status)).sort((a, b) => (a.priority === 'Emergency' ? -1 : 0) - (b.priority === 'Emergency' ? -1 : 0) || String(a.requiredDate).localeCompare(String(b.requiredDate)));
  const cur = byId(d.requests, sel) || open[0]; const chk = cur ? requestCheck(d, cur) : null;
  return (
    <InvPage title="Stock Availability" section="Material Requests" testid="avl" tabs={[['requests', `REQUEST-WISE CHECK (${open.length})`], ['items', 'ITEM-WISE STOCK']]} tab={tab} onTab={setTab}
      info={<><Stat label="Requests waiting" value={open.length} color="#d98a3a" /><Stat label="Fully available" value={open.filter((r) => requestCheck(d, r).verdict === 'Fully available').length} color="#1d7a43" /><Stat label="With shortage" value={open.filter((r) => requestCheck(d, r).lines.some((c: any) => c.shortage > 0)).length} color="#c62828" /></>}>
      {tab === 'requests' && <div className="grid" style={{ gridTemplateColumns: 'minmax(280px, 380px) 1fr' }}>
        <div style={{ borderRight: '1px solid #dfe6ee' }}>
          <Table testid="avl-reqs" head={['Request', 'Department', 'Required', 'Check']} empty={!open.length && 'No request is waiting at the store.'}>
            {open.map((r) => { const v = requestCheck(d, r).verdict; return (
              <tr key={r.id} onClick={() => setSel(r.id)} style={{ cursor: 'pointer', background: cur?.id === r.id ? '#e8f2fd' : undefined }} data-testid={`avl-req-${r.no}`}>
                <td><b>{r.no}</b><div className="evs-sub">{r.priority}</div></td><td>{r.department}</td><td>{fmtDate(r.requiredDate)}</td><td><b style={{ color: VERDICT_COLOR[v], fontSize: 11 }}>{v}</b></td></tr>); })}
          </Table>
        </div>
        <div>
          {cur && chk ? <Pad>
            <Section title={`Check Stock · ${cur.no} · ${cur.department} · from ${whName(d, cur.warehouseId)}`} right={<b style={{ color: VERDICT_COLOR[chk.verdict] }}>{chk.verdict}</b>}>
              <table className="evs-table" data-testid="avl-check"><thead><tr>{['Item', 'Required', 'Issued', 'Pending', 'On hand', 'Reserved', 'Free', 'Can issue', 'Shortage', 'On PR', 'Still uncovered'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
                <tbody>{cur.lines.map((l: Rec, i: number) => { const c = chk.lines[i]; return (
                  <tr key={i}><td>{itemName(d, l.itemId)}<div className="evs-sub">{unitOf(d, l.itemId)}</div></td><td>{l.reqQty}</td><td>{l.issuedQty || 0}</td><td>{c.pending}</td><td>{c.avail}</td><td>{c.reserved}</td><td>{c.free}</td>
                    <td style={{ color: '#1d7a43', fontWeight: 700 }}>{c.canIssue}</td><td style={{ color: c.shortage ? '#c62828' : undefined, fontWeight: 700 }}>{c.shortage}</td><td>{c.onPr}</td><td style={{ color: c.uncovered ? '#c62828' : undefined }}>{c.uncovered}</td></tr>); })}</tbody></table>
              <p className="evs-sub" style={{ marginTop: 6 }}>Reserved = stock promised to other submitted requests from the same store. Free = on hand − reserved. Expired and quarantined stock is never counted.</p>
            </Section>
            <div className="flex flex-wrap gap-2 justify-end">
              {chk.lines.some((c: any) => c.canIssue > 0) && <Link href={`/inventory/requests/issue?req=${cur.id}`} className="ecl-ibtn evs-save" style={{ background: '#1d7a43' }} data-testid="avl-issue"><PackageCheck size={14} /><span>Issue available stock</span></Link>}
              {chk.lines.some((c: any) => c.uncovered > 0) && <Link href={`/inventory/procurement/requisition?fromReq=${cur.id}`} className="ecl-ibtn evs-save" style={{ background: '#d98a3a' }} data-testid="avl-pr"><ShoppingCart size={14} /><span>Raise Purchase Requisition for shortage</span></Link>}
            </div>
          </Pad> : <p className="evs-hint">Choose a request.</p>}
        </div>
      </div>}
      {tab === 'items' && <Pad>
        <Section title="Item"><div className="flex items-center gap-3"><ItemPicker d={d} value={item} onChange={setItem} testid="avl-item" width={420} />{item && <span className="evs-sub">Min {itemOf(d, item)?.minStock} · Reorder {itemOf(d, item)?.reorderLevel} · Max {itemOf(d, item)?.maxStock} {unitOf(d, item)}</span>}</div></Section>
        {item && <>
          <table className="evs-table" data-testid="avl-wh"><thead><tr>{['Warehouse', 'On hand (usable)', 'Reserved', 'Free', 'Quarantine', 'Expired'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>{activeWarehouses(d).map((w) => { const oh = onHand(d, item, w.id); const rs2 = reservedQty(d, item, w.id); return <tr key={w.id}><td>{w.name}</td><td><b>{oh}</b></td><td>{rs2}</td><td style={{ color: '#1d7a43', fontWeight: 700 }}>{Math.max(0, oh - rs2)}</td><td>{heldQty(d, item, w.id, 'Quarantine')}</td><td style={{ color: expiredQty(d, item, w.id) ? '#c62828' : undefined }}>{expiredQty(d, item, w.id)}</td></tr>; })}</tbody></table>
          <Section title="Batches (first expiry first out)">
            <table className="evs-table"><thead><tr>{['Warehouse', 'Batch No.', 'Expiry', 'Qty', 'Rate', 'Location'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
              <tbody>{activeWarehouses(d).flatMap((w) => fefo(d, item, w.id)).map((b) => <tr key={b.id}><td>{whName(d, b.warehouseId)}</td><td>{b.batchNo || '-'}</td><td>{fmtDate(b.expiryDate)}</td><td>{b.qty}</td><td>{rs(b.rate)}</td><td>{b.location || '-'}</td></tr>)}</tbody></table>
          </Section>
        </>}
      </Pad>}
    </InvPage>
  );
}

// ================================================================ Stock Issue
type IssueLine = { lineIdx: number; qty: string; batchId: string };
export function IssuePage() {
  const d = useInv(); const mounted = useMounted(); const user = useInvUser(); const sp = useSearchParams();
  const [tab, setTab] = useState('issue'); const [reqId, setReqId] = useState(''); const [date, setDate] = useState(today()); const [receiver, setReceiver] = useState(''); const [remarks, setRemarks] = useState('');
  const [lines, setLines] = useState<IssueLine[]>([]); const [msg, setMsg] = useState<Msg>(null); const [last, setLast] = useState<Rec | null>(null); const [q, setQ] = useState(''); const [view, setView] = useState<Rec | null>(null);
  const pickReq = (id: string) => {
    setReqId(id); setMsg(null); setLast(null);
    const r = byId(d.requests, id);
    setLines(r ? r.lines.map((_: Rec, i: number) => ({ lineIdx: i, qty: '', batchId: '' })) : []);
  };
  useEffect(() => { const r = sp.get('req'); if (mounted && r && !reqId) pickReq(r); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [mounted]);
  if (!mounted) return <div className="evs"><p className="evs-hint">Loading...</p></div>;
  const open = d.requests.filter((r) => ['Submitted', 'Partially Issued'].includes(r.status));
  const r = byId(d.requests, reqId);
  const checkStock = () => { if (!r) return; setLines(r.lines.map((l: Rec, i: number) => { const c = lineCheck(d, r, l); return { lineIdx: i, qty: c.canIssue ? String(c.canIssue) : '', batchId: '' }; })); setMsg({ t: 'Stock checked: the issue quantity is filled with what can be issued now.' }); };
  const doIssue = () => {
    try {
      const iss = issueStock({ requestId: reqId, date, receiverName: receiver, remarks, lines }, user);
      setLast(iss); const after = byId(d.requests, reqId);
      setMsg({ t: `Issued ${iss.no} to ${iss.department}.` }); setReqId(''); setLines([]); setReceiver(''); setRemarks('');
      void after;
    } catch (x) { setMsg({ t: errText(x), bad: true }); }
  };
  const issues = d.issues.filter((x) => match(q, x.no, x.department, x.receiverName, byId(d.requests, x.requestId)?.no)).sort((a, b) => String(b.no).localeCompare(String(a.no)));
  const lastReq = last ? byId(d.requests, last.requestId) : null; const lastShort = lastReq && ['Partially Issued'].includes(lastReq.status) ? requestCheck(d, lastReq).lines.some((c: any) => c.uncovered > 0) : false;
  return (
    <InvPage title="Stock Issue" section="Material Requests" testid="iss" tabs={[['issue', 'ISSUE STOCK'], ['list', `ISSUE REGISTER (${d.issues.length})`]]} tab={tab} onTab={setTab}
      info={<><Stat label="Requests to issue" value={open.length} color="#d98a3a" /><Stat label="Issues today" value={d.issues.filter((x) => x.date === today()).length} color="#1d7a43" /></>}>
      <Note msg={msg} testid="iss" />
      {last && <div className="evs-bar" style={{ background: '#f4fbf6' }}><span>Issue <b>{last.no}</b> saved · {last.lines.length} batch line(s).</span><span className="flex gap-2">
        <Btn small color="#3d4a5c" onClick={() => printIssueSlip(d, last)} testid="iss-print-last"><span>Print Issue Slip</span></Btn>
        {lastShort && <Link href={`/inventory/procurement/requisition?fromReq=${last.requestId}`} className="ecl-ibtn evs-save" style={{ height: 26, fontSize: 11.5, background: '#d98a3a' }}><ShoppingCart size={13} /><span>Raise PR for the remaining shortage</span></Link>}</span></div>}
      {tab === 'issue' && <Pad>
        <Section title="Issue Details">
          <div className="evs-grid3">
            <Fld label="Issue Number" hint="Given when issued"><input className="evs-ro" readOnly value={peekNo(d, 'IS', date)} /></Fld>
            <Fld label="Request Reference" req><select value={reqId} onChange={(e) => pickReq(e.target.value)} data-testid="iss-req"><option value="">{open.length ? 'Select a submitted request' : 'No request is waiting'}</option>{open.map((x) => <option key={x.id} value={x.id}>{x.no} · {x.department} · {x.priority}</option>)}</select></Fld>
            <Fld label="Department"><input className="evs-ro" readOnly value={r?.department || ''} /></Fld>
            <Fld label="Warehouse"><input className="evs-ro" readOnly value={r ? whName(d, r.warehouseId) : ''} /></Fld>
            <Fld label="Issue Date" req><input type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} /></Fld>
            <Fld label="Receiver Name" req><input value={receiver} onChange={(e) => { setReceiver(e.target.value); if (msg?.bad) setMsg(null); }} placeholder="Person collecting the items" data-testid="iss-receiver" /></Fld>
            <Fld label="Remarks" wide><input value={remarks} onChange={(e) => setRemarks(e.target.value)} /></Fld>
          </div>
        </Section>
        {r && <Section title="Items" right={<Btn small color="#0d59a0" onClick={checkStock} testid="iss-check"><ClipboardCheck size={13} /><span>Check Stock</span></Btn>}>
          <table className="evs-table inv-grid" data-testid="iss-grid"><thead><tr>{['Item', 'Required', 'Issued', 'Pending', 'Available Qty', 'Batch Number', 'Issue Qty'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>{r.lines.map((l: Rec, i: number) => { const c = lineCheck(d, r, l); const ln = lines[i] || { lineIdx: i, qty: '', batchId: '' }; const bats = fefo(d, l.itemId, r.warehouseId); const done = pendingQty(l) === 0; return (
              <tr key={i} style={done ? { opacity: 0.55 } : undefined}>
                <td>{itemName(d, l.itemId)}<div className="evs-sub">{unitOf(d, l.itemId)}</div></td><td>{l.reqQty}</td><td>{l.issuedQty || 0}</td><td><b>{c.pending}</b></td>
                <td className="num"><b style={{ color: c.free ? '#1d7a43' : '#c62828' }}>{c.free}</b>{c.reserved > 0 && <div className="evs-sub">{c.reserved} reserved for others</div>}</td>
                <td style={{ minWidth: 220 }}><select value={ln.batchId} disabled={done} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, batchId: e.target.value } : x)))} data-testid={`iss-batch-${i}`}>
                  <option value="">Auto – first expiry first out</option>{bats.map((b) => <option key={b.id} value={b.id}>{b.batchNo || 'No batch'} · exp {fmtDate(b.expiryDate)} · {b.qty} left</option>)}</select></td>
                <td style={{ width: 100 }}><input type="number" min={0} max={Math.min(c.pending, c.free)} disabled={done} value={ln.qty} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, qty: e.target.value } : x)))} data-testid={`iss-qty-${i}`} /></td>
              </tr>); })}</tbody></table>
        </Section>}
        <Footer><PBtn perm="stock.issue" onClick={doIssue} disabled={!r} testid="iss-save"><PackageCheck size={14} /><span>Issue Stock</span></PBtn></Footer>
      </Pad>}
      {tab === 'list' && <>
        <Bar q={q} setQ={setQ} placeholder="Issue no., request no., department, receiver" testid="iss" />
        <Table testid="iss-table" head={['SN', 'Issue No.', 'Date', 'Request', 'Department', 'Warehouse', 'Items', 'Value', 'Receiver', 'Issued By', 'Action']} empty={!issues.length && 'No issue yet.'}>
          {issues.map((x, i) => <tr key={x.id}><td>{i + 1}</td><td><b>{x.no}</b></td><td>{fmtDate(x.date)}</td><td>{byId(d.requests, x.requestId)?.no}</td><td>{x.department}</td><td>{whName(d, x.warehouseId)}</td>
            <td>{x.lines.map((l: Rec) => `${itemName(d, l.itemId)} × ${l.qty}`).join(', ')}</td><td className="num">{rs(x.lines.reduce((a: number, l: Rec) => a + l.qty * l.rate, 0))}</td><td>{x.receiverName}</td><td>{x.createdBy}</td>
            <td><span className="inline-flex gap-1.5"><IconBtn title="View request" color="#1b7fc7" onClick={() => setView(byId(d.requests, x.requestId) || null)}><Eye size={15} /></IconBtn><PrintBtn onClick={() => printIssueSlip(d, x)} testid={`iss-print-${i}`} /></span></td></tr>)}
        </Table>
      </>}
      {view && <RequestView q={view} onClose={() => setView(null)} />}
    </InvPage>
  );
}
