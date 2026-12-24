"use client";

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertTriangle, Eye, FileText, PackageCheck, Pill, Plus, Printer, ShoppingCart, XCircle } from 'lucide-react';
import { useMounted } from '@/features/admin/ui';
import { useDb, type Db, type Row } from '@/data/db';
import { useInv, byId, daysBetween, today } from '@/data/inventory/store';
import { usePh, type PRec } from '@/data/pharmacy/store';
import {
  ID_PROOFS, dispenseOrder, doctorName, isControlled, lineAvailability, markLineUnavailable, needsWitness, orderAvailability, patientName, type CdCheck, type LineAvail, type PurchaseLine,
} from '@/data/pharmacy/engine';
import { fullName } from '@/data/receptionActions';
import { viewPdf } from '@/data/prescriptionPdf';
import { SearchSelect } from '@/features/reception/parts';
import {
  ActionDialog, Bar, Btn, Dialog, Fld, Footer, IconBtn, Loading, Note, PPBtn, PhPage, PhPill, Section, Stat, Steps, Table,
  dateTime, errText, fmtDate, match, rs, usePager, usePhCan, usePhUser, type Msg,
} from './ui';
import { PurchaseRequestDialog } from './PurchaseRequestDialog';
import { printBill, printDispense, printPrescription } from './print';
import { ManualPrescriptionDialog } from './ManualPrescriptionDialog';

const patientOf = (db: Db, id: string) => db.patients.find((p) => p.id === id);
const ageOf = (dob?: string) => { if (!dob) return ''; const y = Math.floor(daysBetween(String(dob).slice(0, 10), today()) / 365.25); return Number.isFinite(y) ? `${y} y` : ''; };
const isIpd = (db: Db, patientId: string) => db.admissions.some((a) => a.patientId === patientId && a.status === 'Admitted');
const waited = (iso?: string) => { if (!iso) return '-'; const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000)); return m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)} h ${m % 60} m` : `${Math.floor(m / 1440)} d`; };
const shortLines = (db: Db, inv: any, ph: any, o: Row): PurchaseLine[] => (o.lines || []).map((l: Row, index: number) => ({ l, index, av: lineAvailability(db, inv, ph, l) }))
  .filter((x: any) => x.av.item && ['Partial Stock', 'Out of Stock'].includes(x.av.state) && !ph.awaiting.some((w: PRec) => w.orderId === o.id && w.index === x.index))
  .map((x: any) => ({ itemId: x.av.item.id, qty: String(Math.max(x.av.remaining - x.av.usableQty, x.av.item.reorderLevel || 0)), estRate: '', orderId: o.id, index: x.index, remarks: `For ${o.rxNo}: ${x.av.remaining - x.av.usableQty} short` }));

/** Patient / prescription banner shown on the queue view and on the dispensing screen. */
function RxBanner({ o }: { o: Row }) {
  const db = useDb(); const p = patientOf(db, o.patientId); const rx = db.prescriptions.find((r) => r.id === o.prescriptionId);
  const allergies = (p?.allergies || []) as Row[];
  return (
    <>
      <div className="ph-banner" data-testid="rx-banner">
        <div><span>Patient</span><b>{p ? fullName(p) : '-'}</b></div><div><span>UHID</span><b>{p?.uhid || '-'}</b></div><div><span>Age / Gender</span><b>{[ageOf(p?.dob), p?.gender].filter(Boolean).join(' / ') || '-'}</b></div>
        <div><span>Patient Type</span><b>{isIpd(db, o.patientId) ? 'IPD (admitted)' : 'OPD'}</b></div><div><span>Prescription</span><b>{o.rxNo}</b></div><div><span>Doctor</span><b>{doctorName(db, o.doctorId)}{rx?.registrationNo ? ` · Reg. ${rx.registrationNo}` : ''}</b></div>
        <div><span>Received</span><b>{dateTime(o.sentAt || o.createdAt)}</b></div><div><span>Status</span><b><PhPill status={o.status} /></b></div>
      </div>
      {allergies.length > 0 && <div className="ph-warn" style={{ borderColor: '#f3b8b4', background: '#fdeceb', color: '#b3261e' }}><AlertTriangle size={13} style={{ display: 'inline', marginRight: 4 }} /><b>Allergies:</b> {allergies.map((a) => `${a.name}${a.reaction ? ` (${a.reaction})` : ''}`).join(', ')}</div>}
    </>
  );
}

// ================================================================ Prescription Queue
/** Emergency patient: admitted now as an Emergency admission, or the prescription comes from an Emergency visit. Display only. */
const isErOrder = (db: any, o: Row): boolean => {
  if ((db.admissions || []).some((a: Row) => a.patientId === o.patientId && a.status === 'Admitted' && a.admissionType === 'Emergency')) return true;
  const rx = (db.prescriptions || []).find((r: Row) => r.id === o.prescriptionId);
  const enc = rx?.encounterId ? (db.encounters || []).find((e: Row) => e.id === rx.encounterId) : undefined;
  const apptId = o.appointmentId || rx?.appointmentId || enc?.appointmentId;
  return !!apptId && (db.appointments || []).some((a: Row) => a.id === apptId && a.visitType === 'Emergency');
};

export function PrescriptionQueuePage() {
  const db = useDb(); const inv = useInv(); const ph = usePh(); const mounted = useMounted(); const router = useRouter();
  const [tab, setTab] = useState('open'); const [q, setQ] = useState(''); const [avail, setAvail] = useState(''); const [doc, setDoc] = useState(''); const [type, setType] = useState(''); const [from, setFrom] = useState(''); const [to, setTo] = useState('');
  const [msg, setMsg] = useState<Msg>(null); const [view, setView] = useState<Row | null>(null); const [pr, setPr] = useState<{ lines: PurchaseLine[]; reason: string } | null>(null); const [adding, setAdding] = useState(false);
  const rows = useMemo(() => db.pharmacyOrders.map((o) => ({ o, av: orderAvailability(db, inv, ph, o), ipd: isIpd(db, o.patientId), waitingStock: ph.awaiting.filter((w) => w.orderId === o.id).length, er: isErOrder(db, o) }))
    // emergency prescriptions still to dispense first, then newest first
    .sort((a, b) => Number(b.er && !b.o.closed && b.o.status !== 'Cancelled') - Number(a.er && !a.o.closed && a.o.status !== 'Cancelled') || String(b.o.sentAt || b.o.createdAt).localeCompare(String(a.o.sentAt || a.o.createdAt))), [db, inv, ph]);
  const open = rows.filter((r) => !r.o.closed && r.o.status !== 'Cancelled');
  const list = rows.filter((r) => (tab === 'open' ? !r.o.closed && r.o.status !== 'Cancelled' : tab === 'done' ? r.o.closed && r.o.status !== 'Cancelled' : tab === 'cancel' ? r.o.status === 'Cancelled' : true)
    && (!avail || r.av === avail || (avail === 'Awaiting Stock' && r.waitingStock > 0)) && (!doc || r.o.doctorId === doc) && (!type || (type === 'IPD') === r.ipd)
    && (!from || String(r.o.sentAt || r.o.createdAt).slice(0, 10) >= from) && (!to || String(r.o.sentAt || r.o.createdAt).slice(0, 10) <= to)
    && match(q, r.o.rxNo, patientName(db, r.o.patientId), doctorName(db, r.o.doctorId), (r.o.lines || []).map((l: Row) => l.medicine).join(' ')));
  const pg = usePager(list);
  if (!mounted) return <Loading />;
  const doctors = Array.from(new Set(db.pharmacyOrders.map((o) => o.doctorId))).map((id) => ({ id, name: doctorName(db, id) }));
  const openPdf = (o: Row) => { const rx = db.prescriptions.find((r) => r.id === o.prescriptionId); if (rx?.pdfData) viewPdf(rx.pdfData); else if (rx?.manual) printPrescription(db, rx); else setMsg({ t: 'The prescription PDF is not available.', bad: true }); };
  return (
    <PhPage title="Prescription Queue" section="Prescriptions" testid="pq" actions={<PPBtn perm="queue.manage" onClick={() => setAdding(true)} testid="pq-add"><Plus size={14} /><span>Add Prescription</span></PPBtn>} tabs={[['open', `PENDING (${open.length})`], ['done', 'COMPLETED'], ['cancel', 'CANCELLED'], ['all', `ALL (${rows.length})`]]} tab={tab} onTab={setTab}
      info={<><Stat label="Waiting" value={open.length} color="#1e9bea" /><Stat label="Ready to dispense" value={open.filter((r) => r.av === 'All Available').length} color="#1d7a43" /><Stat label="Short of stock" value={open.filter((r) => ['Partly Available', 'Not Available'].includes(r.av)).length} color="#c62828" /><Stat label="Awaiting purchase" value={open.filter((r) => r.waitingStock).length} color="#d98a3a" /></>}>
      <Note msg={msg} testid="pq" />
      <Bar q={q} setQ={setQ} placeholder="Rx no., patient, UHID, doctor, medicine" testid="pq">
        <select value={avail} onChange={(e) => setAvail(e.target.value)} data-testid="pq-avail"><option value="">All availability</option>{['All Available', 'Partly Available', 'Not Available', 'Awaiting Stock', 'Completed'].map((x) => <option key={x}>{x}</option>)}</select>
        <select value={doc} onChange={(e) => setDoc(e.target.value)}><option value="">All doctors</option>{doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
        <select value={type} onChange={(e) => setType(e.target.value)}><option value="">OPD + IPD</option><option>OPD</option><option>IPD</option></select>
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} title="From" /><input type="date" value={to} onChange={(e) => setTo(e.target.value)} title="To" />
      </Bar>
      <Table testid="pq-table" head={['SN', 'Rx No.', 'Patient', 'Doctor', 'Medicines', 'Availability', 'Status', 'Waiting', 'Action']} empty={!list.length && (db.pharmacyOrders.length ? 'No prescription matches the filter.' : 'No prescription has been sent to the pharmacy yet. Prescriptions appear here when a doctor approves and generates them.')}>
        {pg.rows.map((r, i) => { const p = patientOf(db, r.o.patientId); return (
          <tr key={r.o.id} style={r.er ? { background: '#fff5f5', boxShadow: 'inset 4px 0 0 #d32f2f' } : undefined}><td>{pg.offset + i + 1}</td><td><b>{r.o.rxNo}</b><div className="evs-sub">{dateTime(r.o.sentAt || r.o.createdAt)}</div>{r.o.manual && <div className="evs-sub" style={{ color: '#5b4fc7', fontWeight: 600 }} title={`Entered in the pharmacy by ${r.o.enteredBy || ''}`}>Entered in pharmacy</div>}</td>
            <td><b>{p ? fullName(p) : '-'}</b><div className="evs-sub">{p?.uhid} · <PhPill status={r.ipd ? 'IPD' : 'OPD'} />{r.er && <span style={{ marginLeft: 4, background: '#d32f2f', color: '#fff', fontSize: 10, fontWeight: 800, padding: '1px 6px' }}>EMERGENCY</span>}</div></td><td>{doctorName(db, r.o.doctorId)}</td>
            <td>{(r.o.lines || []).length} item(s)<div className="evs-sub">{(r.o.lines || []).slice(0, 3).map((l: Row) => l.medicine).join(', ')}{(r.o.lines || []).length > 3 ? ' …' : ''}</div></td>
            <td><PhPill status={r.av} />{r.waitingStock > 0 && <div style={{ marginTop: 2 }}><PhPill status="Awaiting Stock" /></div>}</td><td><PhPill status={r.o.status} /></td><td>{r.o.closed ? '-' : waited(r.o.sentAt || r.o.createdAt)}</td>
            <td><span className="inline-flex flex-wrap gap-1.5"><IconBtn title="View & check stock" color="#1b7fc7" onClick={() => setView(r.o)} testid={`pq-view-${i}`}><Eye size={15} /></IconBtn>
              <IconBtn title="Prescription PDF" color="#3d4a5c" onClick={() => openPdf(r.o)}><FileText size={14} /></IconBtn>
              {!r.o.closed && r.o.status !== 'Cancelled' && <PPBtn perm="dispense" small color="#1d7a43" onClick={() => router.push(`/pharmacy/dispensing?order=${r.o.id}`)} testid={`pq-dispense-${i}`}><Pill size={12} /><span>Dispense</span></PPBtn>}</span></td></tr>); })}
      </Table>
      {pg.pager}
      {adding && <ManualPrescriptionDialog onClose={() => setAdding(false)} onDone={({ rx, order }, dispenseNow) => {
        setAdding(false); setTab('open'); setMsg({ t: `Prescription ${rx.rxNo} added to the queue for ${patientName(db, order.patientId)}.` });
        if (dispenseNow) router.push(`/pharmacy/dispensing?order=${order.id}`);
      }} />}
      {view && <QueueView o={db.pharmacyOrders.find((x) => x.id === view.id) || view} onClose={() => setView(null)} onMsg={setMsg} onPr={(lines) => setPr({ lines, reason: `Stock short for prescription ${view.rxNo}` })} />}
      {pr && <PurchaseRequestDialog lines={pr.lines} reason={pr.reason} onClose={() => setPr(null)} onDone={(p) => { setPr(null); setMsg({ t: `Purchase request ${p.no} submitted for procurement review. The prescription is marked "Awaiting Stock" until the goods arrive.` }); }} />}
    </PhPage>
  );
}

function AvailCell({ av }: { av: LineAvail }) {
  return <><PhPill status={av.state} />
    <div className="evs-sub">Usable {av.usableQty}{av.central > 0 ? ` · central ${av.central}` : ''}</div>
    {av.shortExpiry.length > 0 && <div className="evs-sub" style={{ color: '#9a5a17' }}>{av.shortExpiry.reduce((a, b) => a + b.qty, 0)} short-expiry (excluded)</div>}
    {av.expired.length > 0 && <div className="evs-sub" style={{ color: '#b3261e' }}>{av.expired.reduce((a, b) => a + b.qty, 0)} expired (blocked)</div>}</>;
}

function QueueView({ o, onClose, onMsg, onPr }: { o: Row; onClose: () => void; onMsg: (m: Msg) => void; onPr: (l: PurchaseLine[]) => void }) {
  const db = useDb(); const inv = useInv(); const ph = usePh(); const user = usePhUser(); const router = useRouter(); const can = usePhCan();
  const [un, setUn] = useState<number | null>(null);
  const short = shortLines(db, inv, ph, o);
  const live = !o.closed && o.status !== 'Cancelled';
  const steps = [
    { k: 'Prescription Received', done: true, note: o.rxNo },
    { k: 'Availability Checked', done: true, note: orderAvailability(db, inv, ph, o) },
    { k: 'Batch & Expiry Verified', done: (o.lines || []).some((l: Row) => l.dispensedQty > 0) },
    { k: 'Dispensed', done: o.status === 'Dispensed' || o.closed, note: o.status },
    { k: 'Billed & Stock Deducted', done: ph.bills.some((b) => b.orderId === o.id), note: ph.bills.filter((b) => b.orderId === o.id).map((b) => b.no).join(', ') },
  ];
  return (
    <Dialog title={`Prescription ${o.rxNo}`} onClose={onClose} testid="pqv" width={1080}>
      <RxBanner o={o} />
      <Steps steps={steps} />
      <table className="evs-table"><thead><tr>{['#', 'Medicine', 'Dosage', 'Prescribed', 'Dispensed', 'Pending', 'Stock Check', 'Purchase', 'Action'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{(o.lines || []).map((l: Row, i: number) => { const av = lineAvailability(db, inv, ph, l); const w = ph.awaiting.find((x) => x.orderId === o.id && x.index === i); const prRec = w ? byId(inv.prs, w.prId) : null; return (
          <tr key={i}><td>{i + 1}</td><td><b>{l.medicine}</b><div className="evs-sub">{[l.generic, l.strength].filter(Boolean).join(' · ')}</div>{av.meta.schedule && <PhPill status={av.meta.schedule} />}</td>
            <td>{l.dosage} · {l.frequency}<div className="evs-sub">{l.duration} day(s) · {l.route}{l.food ? ` · ${l.food}` : ''}</div></td><td>{l.prescribedQty}</td><td>{l.dispensedQty}</td><td><b>{av.remaining}</b></td>
            <td><AvailCell av={av} />{l.status === 'Unavailable' && <div className="evs-sub">{l.note}</div>}</td>
            <td>{w ? <><b>{w.prNo}</b><div className="evs-sub">{prRec?.status || ''}</div></> : '-'}</td>
            <td>{live && ['Pending', 'Partial'].includes(l.status) && <span className="inline-flex flex-wrap gap-1">
              {av.item && ['Partial Stock', 'Out of Stock'].includes(av.state) && !w && <PPBtn perm="purchase.create" small color="#d98a3a" onClick={() => onPr([{ itemId: av.item!.id, qty: String(Math.max(av.remaining - av.usableQty, av.item!.reorderLevel || 0)), estRate: '', orderId: o.id, index: i, remarks: `For ${o.rxNo}: ${av.remaining - av.usableQty} short` }])}><ShoppingCart size={12} /><span>Raise PR</span></PPBtn>}
              {l.dispensedQty === 0 && <IconBtn title="Mark unavailable" color="#c62828" disabled={!can('queue.manage')} onClick={() => setUn(i)}><XCircle size={14} /></IconBtn>}</span>}</td></tr>); })}</tbody></table>
      {!(o.lines || []).every((l: Row) => lineAvailability(db, inv, ph, l).med) && <p className="ph-warn">A medicine is not in the Medicine Master, so it has no stock. Add it in Medicine Master, or mark it unavailable.</p>}
      <Footer left={<span className="evs-sub">Only batches that are not expired and do not expire before the course ends are counted as usable.</span>}>
        <Btn color="#6b7480" onClick={onClose}><span>Close</span></Btn>
        {live && short.length > 0 && <PPBtn perm="purchase.create" color="#d98a3a" onClick={() => onPr(short)} testid="pqv-pr-all"><ShoppingCart size={13} /><span>Raise PR for all shortages</span></PPBtn>}
        {live && <PPBtn perm="dispense" color="#1d7a43" onClick={() => router.push(`/pharmacy/dispensing?order=${o.id}`)} testid="pqv-dispense"><Pill size={13} /><span>Go to Dispensing</span></PPBtn>}
      </Footer>
      {un !== null && <ActionDialog title={`Mark ${o.lines[un].medicine} unavailable`} confirm="Mark Unavailable" color="#c62828" onClose={() => setUn(null)} testid="pq-un"
        intro={<p>The doctor and the patient record will show this medicine as not supplied by the pharmacy.</p>} fields={[{ key: 'n', label: 'Reason', req: true, type: 'textarea', placeholder: 'e.g. Discontinued by manufacturer; patient advised to buy outside' }]}
        onSubmit={(v) => { markLineUnavailable(o.id, un, v.n, user); setUn(null); onMsg({ t: `${o.lines[un].medicine} marked unavailable on ${o.rxNo}.` }); }} />}
    </Dialog>
  );
}

// ================================================================ Medicine Dispensing
type Entry = { qty: string; batchId: string };
export function DispensingPage() {
  const db = useDb(); const inv = useInv(); const ph = usePh(); const mounted = useMounted(); const user = usePhUser();
  const [tab, setTab] = useState('dispense');
  // The prescription comes from the address (?order=...), e.g. the Dispense button in the Prescription Queue. It is read with
  // Next's own hook, not window.location: on a click inside the app the address is not updated yet when this page first renders.
  const urlOrder = useSearchParams().get('order') || '';
  const [orderId, setOrderId] = useState(urlOrder);
  const [entries, setEntries] = useState<Record<number, Entry>>({}); const [cd, setCd] = useState<Record<number, CdCheck>>({}); const [counsel, setCounsel] = useState(''); const [allergyOk, setAllergyOk] = useState(false);
  const [msg, setMsg] = useState<Msg>(null); const [done, setDone] = useState<{ bill: PRec; disp: PRec } | null>(null); const [pr, setPr] = useState<PurchaseLine[] | null>(null); const [view, setView] = useState<PRec | null>(null);
  const [hq, setHq] = useState('');
  const o = db.pharmacyOrders.find((x) => x.id === orderId);
  const openOrders = db.pharmacyOrders.filter((x) => !x.closed && x.status !== 'Cancelled');
  const avs = useMemo(() => (o ? (o.lines || []).map((l: Row) => lineAvailability(db, inv, ph, l)) : []), [o, db, inv, ph]);
  const hist = useMemo(() => [...ph.dispenses].reverse().filter((d) => match(hq, d.no, d.rxNo, d.billNo, patientName(db, d.patientId), d.by, d.lines.map((l: PRec) => l.medicine).join(' '))), [ph.dispenses, hq, db]);
  const hpg = usePager(hist);
  // Opening the page with another ?order= (or arriving from the queue) loads that prescription fresh.
  useEffect(() => {
    if (!urlOrder || urlOrder === orderId) return;
    setOrderId(urlOrder); setEntries({}); setCd({}); setCounsel(''); setAllergyOk(false); setDone(null); setMsg(null); setTab('dispense');
  }, [urlOrder]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!mounted) return <Loading />;
  const choose = (id: string) => { setOrderId(id); setEntries({}); setCd({}); setCounsel(''); setAllergyOk(false); setDone(null); setMsg(null); if (typeof window !== 'undefined') window.history.replaceState(null, '', id ? `/pharmacy/dispensing?order=${id}` : '/pharmacy/dispensing'); };
  const entry = (i: number, av: LineAvail): Entry => entries[i] ?? { qty: av.state === 'Dispensed' || av.state === 'Unavailable' || !av.item ? '' : String(Math.min(av.remaining, av.usableQty) || ''), batchId: '' };
  const setEntry = (i: number, av: LineAvail, p: Partial<Entry>) => setEntries({ ...entries, [i]: { ...entry(i, av), ...p } });
  const p = o ? patientOf(db, o.patientId) : undefined;
  const allergyHits = o ? ((p?.allergies || []) as Row[]).filter((a) => (o.lines || []).some((l: Row) => { const n = String(a.name || '').toLowerCase(); return n.length > 2 && `${l.medicine} ${l.generic}`.toLowerCase().includes(n); })) : [];
  /** Qty the Amount is worked out on: what is dispensed now, or (line already dispensed / order closed) what was dispensed. */
  const amtQty = (l: Row, av: LineAvail | undefined, e: Entry) => ((av && ['Dispensed', 'Unavailable'].includes(av.state)) || !o || o.closed || o.status === 'Cancelled' ? Number(l.dispensedQty) || 0 : Number(e.qty || 0));
  const total = o ? (o.lines || []).reduce((a: number, l: Row, i: number) => { const av = avs[i]; const e = entry(i, av); return a + amtQty(l, av, e) * (Number(av?.med?.unitPrice) || 0); }, 0) : 0;
  const go = () => {
    setMsg(null);
    if (!o) return;
    if (allergyHits.length && !allergyOk) { setMsg({ t: 'The patient is allergic to a prescribed medicine. Confirm that you checked it with the prescriber.', bad: true }); return; }
    try {
      const lines = (o.lines || []).map((_: Row, i: number) => { const e = entry(i, avs[i]); return { index: i, qty: Number(e.qty || 0), batchId: e.batchId || undefined }; });
      const r = dispenseOrder(o.id, lines, user, cd, counsel);
      setDone(r); setEntries({}); setCd({}); setCounsel('');
      setMsg({ t: `Dispensed (${r.disp.no}). Bill ${r.bill.no} for ${rs(r.bill.net)} raised; stock deducted from the Pharmacy Store.` });
    } catch (e) { setMsg({ t: errText(e), bad: true }); }
  };
  const live = o && !o.closed && o.status !== 'Cancelled';
  const cdLines = o ? (o.lines || []).map((l: Row, i: number) => ({ l, i, av: avs[i] })).filter((x: any) => x.av && isControlled(x.av.meta) && Number(entry(x.i, x.av).qty) > 0) : [];
  return (
    <PhPage title="Medicine Dispensing" section="Prescriptions" testid="dsp" tabs={[['dispense', 'DISPENSE PRESCRIPTION'], ['history', `DISPENSING HISTORY (${ph.dispenses.length})`]]} tab={tab} onTab={setTab}
      info={<><Stat label="Waiting prescriptions" value={openOrders.length} color="#1e9bea" /><Stat label="Dispensed today" value={ph.dispenses.filter((d) => d.date === today()).length} color="#1d7a43" /></>}>
      <Note msg={msg} testid="dsp" />
      {tab === 'dispense' && <div style={{ padding: '8px 14px 14px' }}>
        <div className="flex flex-wrap items-end gap-3" style={{ marginBottom: 10 }}>
          <Fld label="Prescription" req><div style={{ width: 460, maxWidth: '100%' }}><SearchSelect value={orderId} onChange={choose} placeholder="Search Rx no., patient or UHID" testId="dsp-order"
            options={openOrders.concat(o && !openOrders.includes(o) ? [o] : []).map((x) => ({ value: x.id, label: `${x.rxNo} · ${patientName(db, x.patientId)} · ${x.status}` }))} /></div></Fld>
          <Link href="/pharmacy/prescription-queue" className="evs-link" style={{ fontSize: 12, paddingBottom: 6 }}>Open Prescription Queue</Link>
        </div>
        {!o && <p className="evs-none" style={{ padding: 24, textAlign: 'center' }}>{openOrders.length ? 'Choose a prescription from the queue to dispense.' : 'No prescription is waiting. Prescriptions appear when a doctor approves and generates them.'}</p>}
        {o && <>
          <RxBanner o={o} />
          <Steps steps={[{ k: 'Prescription', done: true, note: o.rxNo }, { k: 'Availability', done: true, note: orderAvailability(db, inv, ph, o) }, { k: 'Batch & Expiry', done: !!done || (o.lines || []).some((l: Row) => l.dispensedQty > 0) }, { k: 'Dispensed', done: o.status === 'Dispensed', note: o.status }, { k: 'Billed', done: ph.bills.some((b) => b.orderId === o.id) }, { k: 'Stock Deducted', done: ph.dispenses.some((d) => d.orderId === o.id) }]} />
          {allergyHits.length > 0 && <label className="ph-warn flex items-center gap-2" style={{ borderColor: '#f3b8b4', background: '#fdeceb', color: '#b3261e' }}><input type="checkbox" checked={allergyOk} onChange={(e) => setAllergyOk(e.target.checked)} data-testid="dsp-allergy" /><b>Allergy alert:</b> {allergyHits.map((a) => a.name).join(', ')} matches a prescribed medicine. Tick to confirm you checked with the prescriber.</label>}
          <Section title="Medicines">
            <div style={{ overflowX: 'auto' }}><table className="evs-table inv-grid" data-testid="dsp-lines"><thead><tr>{['#', 'Medicine', 'Prescribed', 'Done', 'Pending', 'Stock Check', 'Batch (FEFO)', 'Dispense Now', 'Price', 'Amount', ''].map((h) => <th key={h}>{h}</th>)}</tr></thead>
              <tbody>{(o.lines || []).map((l: Row, i: number) => { const av = avs[i]; const e = entry(i, av); const closed = ['Dispensed', 'Unavailable'].includes(av.state) || !live; const b = byId(inv.batches, e.batchId); return (
                <tr key={i} className={av.state === 'Out of Stock' || av.state === 'Not in Master' ? 'bad' : ''}><td>{i + 1}</td>
                  <td><b>{l.medicine}</b> {av.meta.schedule && <PhPill status={av.meta.schedule} />}<div className="evs-sub">{l.dosage} · {l.frequency} · {l.duration} d · {l.route}</div></td>
                  <td>{l.prescribedQty}</td><td>{l.dispensedQty}</td><td><b>{av.remaining}</b></td><td><AvailCell av={av} /></td>
                  <td style={{ minWidth: 220 }}>{closed || !av.item ? '-' : <select value={e.batchId} onChange={(x) => setEntry(i, av, { batchId: x.target.value })} data-testid={`dsp-batch-${i}`}>
                    <option value="">Auto (FEFO) · {av.eligible.map((x) => x.batchNo).slice(0, 2).join(', ') || 'no usable batch'}</option>
                    {av.eligible.map((x) => <option key={x.id} value={x.id}>{x.batchNo} · exp {fmtDate(x.expiryDate)} · {x.qty}</option>)}
                    {av.shortExpiry.map((x) => <option key={x.id} value={x.id} disabled>{x.batchNo} · exp {fmtDate(x.expiryDate)} · expires before course ends</option>)}
                    {av.expired.map((x) => <option key={x.id} value={x.id} disabled>{x.batchNo} · EXPIRED {fmtDate(x.expiryDate)}</option>)}
                  </select>}{b && <div className="evs-sub">Rack {b.location || '-'} · MRP {rs(b.mrp)}</div>}</td>
                  <td style={{ width: 90 }}>{closed || !av.item ? <PhPill status={av.state} /> : <input type="number" min={0} max={av.remaining} value={e.qty} onChange={(x) => setEntry(i, av, { qty: x.target.value })} data-testid={`dsp-qty-${i}`} />}</td>
                  <td className="num">{rs(av.med?.unitPrice)}</td><td className="num">{rs(amtQty(l, av, e) * (Number(av.med?.unitPrice) || 0))}</td>
                  <td>{!closed && av.item && av.remaining > av.usableQty && !ph.awaiting.some((w) => w.orderId === o.id && w.index === i) && <PPBtn perm="purchase.create" small color="#d98a3a" onClick={() => setPr([{ itemId: av.item!.id, qty: String(Math.max(av.remaining - av.usableQty, av.item!.reorderLevel || 0)), estRate: '', orderId: o.id, index: i, remarks: `For ${o.rxNo}` }])} testid={`dsp-pr-${i}`}><ShoppingCart size={12} /><span>PR</span></PPBtn>}
                    {ph.awaiting.some((w) => w.orderId === o.id && w.index === i) && <PhPill status="Awaiting Stock" />}</td></tr>); })}</tbody>
              <tfoot><tr><td colSpan={9}>Total (GST included)</td><td className="num">{rs(total)}</td><td /></tr></tfoot></table></div>
          </Section>
          {cdLines.length > 0 && <Section title="Controlled Drug Verification">
            {cdLines.map(({ l, i, av }: any) => { const c = cd[i] || { idProof: '', idNumber: '', witness: '' }; const setC = (p: Partial<CdCheck>) => setCd({ ...cd, [i]: { ...c, ...p } }); return (
              <div key={i} className="evs-grid3" style={{ borderBottom: '1px dashed #dfe6ee', paddingBottom: 6, marginBottom: 6 }}>
                <Fld label="Medicine"><b style={{ paddingTop: 5, display: 'block' }}>{l.medicine} <PhPill status={av.meta.schedule} /></b></Fld>
                <Fld label="ID Proof" req><select value={c.idProof} onChange={(e) => setC({ idProof: e.target.value })} data-testid={`dsp-cd-proof-${i}`}><option value="">Select</option>{ID_PROOFS.map((x) => <option key={x}>{x}</option>)}</select></Fld>
                <Fld label="ID Number" req><input value={c.idNumber} onChange={(e) => setC({ idNumber: e.target.value })} data-testid={`dsp-cd-id-${i}`} /></Fld>
                {needsWitness(av.meta) && <Fld label="Witness" req><input value={c.witness} onChange={(e) => setC({ witness: e.target.value })} placeholder="Second pharmacist / nurse" data-testid={`dsp-cd-witness-${i}`} /></Fld>}
              </div>); })}
          </Section>}
          {live && <Section title="Counselling"><textarea rows={2} value={counsel} onChange={(e) => setCounsel(e.target.value)} placeholder="Advice given to the patient (how and when to take, storage, side effects)" style={{ width: '100%' }} data-testid="dsp-counsel" /></Section>}
          <Footer left={<span className="evs-sub">Expired batches are blocked; batches expiring before the course ends are not offered. Stock is deducted batch by batch and the bill is raised in Pharmacy Billing.</span>}>
            <Btn color="#6b7480" onClick={() => choose('')}><span>Close</span></Btn>
            {live && <PPBtn perm="dispense" color="#1d7a43" onClick={go} testid="dsp-save"><PackageCheck size={14} /><span>Dispense &amp; Generate Bill</span></PPBtn>}
          </Footer>
        </>}
        {done && <Dialog title={`Dispensed · ${done.disp.no}`} onClose={() => setDone(null)} testid="dsp-done" width={620}>
          <p>Bill <b>{done.bill.no}</b> for <b>{rs(done.bill.net)}</b> was raised for {patientName(db, done.bill.patientId)} ({done.bill.patientType}).</p>
          <Footer left=""><Btn color="#6b7480" onClick={() => setDone(null)}><span>Close</span></Btn><Btn color="#3d4a5c" onClick={() => printDispense(db, done.disp)}><Printer size={13} /><span>Dispensing Slip</span></Btn><Btn color="#3d4a5c" onClick={() => printBill(db, done.bill)}><Printer size={13} /><span>Print Bill</span></Btn><Link href={`/pharmacy/billing?bill=${done.bill.id}`} className="ecl-ibtn evs-save" data-testid="dsp-to-bill"><span>Collect Payment</span></Link></Footer>
        </Dialog>}
      </div>}
      {tab === 'history' && <>
        <Bar q={hq} setQ={setHq} placeholder="Dispensing no., Rx no., bill, patient, medicine" testid="dsph" />
        <Table testid="dsph-table" head={['SN', 'Dispensing No.', 'Date', 'Rx No.', 'Patient', 'Medicines', 'Bill', 'Dispensed By', 'Action']} empty={!hist.length && 'Nothing dispensed yet.'}>
          {hpg.rows.map((d, i) => <tr key={d.id}><td>{hpg.offset + i + 1}</td><td><b>{d.no}</b></td><td>{dateTime(d.at)}</td><td>{d.rxNo}</td><td>{patientName(db, d.patientId)}</td>
            <td>{d.lines.map((l: PRec) => `${l.medicine} × ${l.qty}`).join(', ')}</td><td>{d.billNo}</td><td>{d.by}</td>
            <td><span className="inline-flex gap-1.5"><IconBtn title="View" color="#1b7fc7" onClick={() => setView(d)}><Eye size={15} /></IconBtn><IconBtn title="Print slip" color="#3d4a5c" onClick={() => printDispense(db, d)}><Printer size={14} /></IconBtn></span></td></tr>)}
        </Table>
        {hpg.pager}
      </>}
      {view && <Dialog title={`Dispensing ${view.no}`} onClose={() => setView(null)} testid="dsp-view" width={900}>
        <div className="ph-banner"><div><span>Patient</span><b>{patientName(db, view.patientId)}</b></div><div><span>Prescription</span><b>{view.rxNo}</b></div><div><span>Prescriber</span><b>{view.prescriber}</b></div><div><span>Bill</span><b>{view.billNo}</b></div><div><span>When</span><b>{dateTime(view.at)}</b></div><div><span>By</span><b>{view.by}</b></div></div>
        <table className="evs-table"><thead><tr>{['Medicine', 'Batch', 'Expiry', 'Qty', 'Amount', 'Controlled Check'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{view.lines.map((l: PRec, i: number) => l.batches.map((b: PRec, j: number) => <tr key={`${i}-${j}`}><td>{j === 0 ? <b>{l.medicine}</b> : ''}</td><td>{b.batchNo}</td><td>{fmtDate(b.expiryDate)}</td><td>{b.qty}</td><td className="num">{j === 0 ? rs(l.amount) : ''}</td><td>{j === 0 && l.cd ? `${l.cd.idProof} ${l.cd.idNumber}${l.cd.witness ? ` · ${l.cd.witness}` : ''}` : ''}</td></tr>))}</tbody></table>
        {view.counselling && <p className="evs-sub" style={{ marginTop: 6 }}>Counselling: {view.counselling}</p>}
      </Dialog>}
      {pr && <PurchaseRequestDialog lines={pr} reason={`Stock short for prescription ${o?.rxNo || ''}`} onClose={() => setPr(null)} onDone={(x) => { setPr(null); setMsg({ t: `Purchase request ${x.no} submitted. The line is marked "Awaiting Stock"; dispense it when the GRN brings the stock in.` }); }} />}
    </PhPage>
  );
}
