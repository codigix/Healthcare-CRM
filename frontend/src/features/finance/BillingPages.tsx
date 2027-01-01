"use client";

/**
 * OPD Billing, IPD Billing and Package Management.
 *
 * A bill is built from charges the hospital has already earned (consultation, tests, bed days, pharmacy posted to the
 * in-patient account) and from anything added by hand out of the charge master. It is saved as a draft, then closed as
 * a final invoice, after which money can be received against it.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { BadgePercent, Ban, CheckCircle2, Download, Eye, FileText, IndianRupee, Package, Plus, Printer, RefreshCw, Trash2, Wallet } from 'lucide-react';
import { useMounted } from '@/features/admin/ui';
import { useDb, type Db, type Row } from '@/data/db';
import { useFin, type FRec } from '@/data/finance/store';
import {
  DISCOUNT_LIMIT, DISCOUNT_REASONS, GST_DEFAULT, GST_RATES, PAYER_TYPES, PAY_MODES, SERVICE_CATEGORIES,
  advanceBalance, advancesOf, applyAdvance, applyDiscount, billEstimate, billSteps, billTotals, billableServices, cancelBill, chargeSuggestions, stayBill, visitsToBill, claimOf, collectPayment,
  dueOf, emptyBill, emptyCharge, emptyPackage, finaliseBill, losDays, num, packageCharge, packageToForm, patientName, savePackage, saveBill, staffName, validateBill,
  type BillForm, type ChargeLine, type PackageForm,
} from '@/data/finance/engine';
import PatientPicker from '@/features/reception/PatientPicker';
import { SearchSelect } from '@/features/reception/parts';
import {
  ActionDialog, Bar, Btn, Cell, Dialog, Fld, Footer, IconBtn, InfoBox, Loading, LogBtn, LogDialog, Note, FPBtn, FinPage, FinPill, Pad, Section, Stat, Steps, Table,
  dateTime, downloadCsv, errText, fmtDate, match, rs, usePager, useFinCan, useFinUser, type Msg,
} from './ui';
import { printFin, printInvoice } from './print';

const sortedBills = (fin: ReturnType<typeof useFin>, type: string) => fin.bills.filter((b) => b.type === type).slice().reverse();

// ================================================================ the bill form
function BillFormPanel({ type, onDone, editId, preset }: { type: 'OPD' | 'IPD'; onDone: (t: string, bill: FRec) => void; editId?: string; preset?: Partial<BillForm> }) {
  const db = useDb(); const fin = useFin(); const user = useFinUser();
  const edit = editId ? fin.bills.find((b) => b.id === editId) : undefined;
  const [f, setF] = useState<BillForm>(() => (edit ? billToForm(edit) : { ...emptyBill(type), ...preset }));
  const [patient, setPatient] = useState<Row | null>(() => db.patients.find((p) => p.id === (edit?.patientId || preset?.patientId)) || null);
  const [lines, setLines] = useState<ChargeLine[]>(() => (edit ? edit.lines.map((l: FRec, i: number) => ({ key: `e${i}`, serviceId: l.serviceId, name: l.name, category: l.category, qty: l.qty, rate: l.rate, gstPct: l.gstPct, source: l.source, notes: l.notes, ref: l.ref })) : []));
  const [err, setErr] = useState<Record<string, string>>({}); const [msg, setMsg] = useState<Msg>(null); const [loaded, setLoaded] = useState(!!edit);

  const set = (k: keyof BillForm, v: any) => setF((x) => ({ ...x, [k]: v }));
  const visits = useMemo(() => { const open = new Set(visitsToBill(db, f.patientId).map((a) => a.id)); return db.appointments.filter((a) => a.patientId === f.patientId && (a.id === f.appointmentId || open.has(a.id))).sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`)); }, [db, fin.bills, f.patientId, f.appointmentId]);
  // A stay that is over, fully billed and paid needs no further bill.
  const admissions = useMemo(() => db.admissions.filter((a) => a.patientId === f.patientId && (a.id === f.admissionId || a.status === 'Admitted' || !stayBill(db, a)?.settled)).sort((a, b) => String(b.admittedAt).localeCompare(String(a.admittedAt))), [db, fin.bills, f.patientId, f.admissionId]);
  const services = useMemo(() => billableServices(db, f.payerType), [db, f.payerType]);
  const t = billTotals(lines, f.discountPct);
  const svcCol = type === 'OPD'; // the IPD bill shows no charge master column: its charges are loaded from the stay or typed

  const pickPatient = (p: Row | null) => {
    setPatient(p); setLines([]); setLoaded(false);
    setF((x) => ({ ...x, patientId: p?.id || '', appointmentId: '', admissionId: '' }));
  };
  const loadCharges = (admissionId = f.admissionId, appointmentId = f.appointmentId) => {
    const sug = chargeSuggestions(db, { patientId: f.patientId, type, appointmentId, admissionId, payerType: f.payerType, billId: editId });
    setLines((old) => [...old.filter((l) => l.source === 'Manual' && String(l.name).trim()), ...sug]);
    setLoaded(true);
    setMsg(sug.length ? { t: `${sug.length} charge(s) picked up for this ${type === 'OPD' ? 'visit' : 'admission'}.` } : { t: 'No unbilled charge found. Add the charges by hand.', bad: true });
  };
  const addLine = () => setLines((l) => [...l, emptyCharge()]);
  const setLine = (key: string, patch: Partial<ChargeLine>) => setLines((l) => l.map((x) => (x.key === key ? { ...x, ...patch } : x)));
  const pickService = (key: string, id: string) => {
    const s = services.find((x) => x.id === id);
    if (!s) { setLine(key, { serviceId: '', rate: 0 }); return; }
    setLine(key, { serviceId: s.id, name: String(s.name), category: String(s.category || 'Other'), rate: num(s.price), gstPct: GST_DEFAULT[String(s.category)] ?? 0, source: `Charge master · ${s.code}` });
  };
  const save = (final: boolean) => {
    const form: BillForm = { ...f, lines: lines.filter((l) => String(l.name).trim()) };
    const e = validateBill(db, form);
    setErr(e);
    if (Object.keys(e).length) { setMsg({ t: Object.keys(e).length === 1 ? e[Object.keys(e)[0]] : `Please correct the ${Object.keys(e).length} fields marked in red.`, bad: true }); return; }
    try {
      const b = saveBill(form, user, { final, id: editId });
      onDone(final ? `Final invoice ${b.invoiceNo} generated for ${rs(b.net)}. Receive the payment to close it.` : `Bill ${b.no} saved as a draft for ${rs(b.net)}.`, b);
    } catch (ex) { setMsg({ t: errText(ex), bad: true }); }
  };

  const advBal = f.patientId ? advanceBalance(fin, f.patientId) : 0;
  const due = f.patientId ? dueOf(fin, f.patientId) : 0;
  const adm = admissions.find((a) => a.id === f.admissionId);
  return (
    <Pad>
      <Note msg={msg} testid="bf" />
      <Section title={`${type === 'OPD' ? 'Visit' : 'Admission'} & Payer`}>
        <div className="evs-grid3">
          <Fld label="Patient" req error={err.patientId} wide>
            <PatientPicker patients={db.patients} value={patient} onChange={pickPatient} testid="bf-patient" />
          </Fld>
          {type === 'OPD'
            ? <Fld label="Visit / Appointment" hint="The consultation fee of the visit is picked up from it." error={err.appointmentId}>
              <select value={f.appointmentId} onChange={(e) => { set('appointmentId', e.target.value); if (e.target.value) loadCharges('', e.target.value); }} disabled={!f.patientId} data-testid="bf-visit">
                <option value="">Walk-in / no appointment</option>
                {visits.map((a) => <option key={a.id} value={a.id}>{fmtDate(a.date)} {a.time} · {staffName(db, String(a.doctorId))} · {a.status}</option>)}
              </select>
            </Fld>
            : <Fld label="Admission" req hint="Bed charges are built from the bed-by-bed stay." error={err.admissionId}>
              <select value={f.admissionId} onChange={(e) => { set('admissionId', e.target.value); if (e.target.value) loadCharges(e.target.value, ''); }} disabled={!f.patientId} data-testid="bf-admission">
                <option value="">Select the admission</option>
                {admissions.map((a) => <option key={a.id} value={a.id}>{a.admissionNo || a.id} · {fmtDate(String(a.admittedAt).slice(0, 10))} · {a.status}</option>)}
              </select>
            </Fld>}
          <Fld label="Bill Date" req error={err.date}><input type="date" max={new Date().toISOString().slice(0, 10)} value={f.date} onChange={(e) => set('date', e.target.value)} data-testid="bf-date" /></Fld>
          <Fld label="Payer" req error={err.payerType} hint="The tariff of this payer is used for the rates.">
            <select value={f.payerType} onChange={(e) => set('payerType', e.target.value)} data-testid="bf-payer">{PAYER_TYPES.map((p) => <option key={p}>{p}</option>)}</select>
          </Fld>
          {f.payerType === 'Insurance / TPA' && <>
            <Fld label="Insurer" req error={err.insurer}><input value={f.insurer} onChange={(e) => set('insurer', e.target.value)} placeholder="e.g. Star Health" data-testid="bf-insurer" /></Fld>
            <Fld label="Policy No." req error={err.policyNo}><input value={f.policyNo} onChange={(e) => set('policyNo', e.target.value)} data-testid="bf-policy" /></Fld>
            <Fld label="TPA"><input value={f.tpa} onChange={(e) => set('tpa', e.target.value)} placeholder="e.g. MediAssist" /></Fld>
          </>}
          {f.payerType === 'Corporate' && <Fld label="Company" req error={err.corporate}><input value={f.corporate} onChange={(e) => set('corporate', e.target.value)} data-testid="bf-corporate" /></Fld>}
          {f.payerType === 'Government Scheme' && <Fld label="Scheme"><input value={f.corporate} onChange={(e) => set('corporate', e.target.value)} placeholder="e.g. Ayushman Bharat" /></Fld>}
          {(type === 'IPD' || edit?.packageId) && <Fld label="Package" hint="Adds the package price as one charge line.">
            <select value={f.packageId} onChange={(e) => {
              const id = e.target.value; set('packageId', id);
              const p = fin.packages.find((x) => x.id === id);
              setLines((l) => [...l.filter((x) => x.category !== 'Package'), ...(p ? [packageCharge(p)] : [])]);
            }} data-testid="bf-package"><option value="">No package</option>{fin.packages.filter((p) => p.status === 'Active').map((p) => <option key={p.id} value={p.id}>{p.code} · {p.name} · {rs(p.price)}</option>)}</select>
          </Fld>}
          <Fld label="Remarks" wide><input value={f.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Anything to print on the invoice" /></Fld>
        </div>
        {!!f.patientId && <div className="fin-banner">
          <div><span>Patient</span><b>{patientName(db, f.patientId)}</b></div>
          <div><span>Advance available</span><b style={{ color: advBal > 0 ? '#1d7a43' : undefined }}>{rs(advBal)}</b></div>
          <div><span>Earlier dues</span><b style={{ color: due > 0 ? '#c62828' : undefined }}>{rs(due)}</b></div>
          {adm && <><div><span>Length of stay</span><b>{losDays(adm)} day(s)</b></div><div><span>Admission status</span><b>{adm.status}</b></div></>}
        </div>}
      </Section>

      <Section title="Charges">
        <div className="evs-bar" style={{ flexWrap: 'wrap', gap: 8 }}>
          <span className="evs-sub">{loaded ? 'Charges already earned are listed. Change the quantity or rate if needed, and add anything missing.' : `Pick the patient and the ${type === 'OPD' ? 'visit' : 'admission'}, then load the charges.`}</span>
          <span className="flex gap-2">
            <Btn small color="#0d59a0" onClick={() => loadCharges()} disabled={!f.patientId || (type === 'IPD' && !f.admissionId)} testid="bf-load"><RefreshCw size={12} /><span>Load Charges</span></Btn>
            <Btn small onClick={addLine} testid="bf-add"><Plus size={12} /><span>Add Charge</span></Btn>
          </span>
        </div>
        {err.lines && <p className="evs-note bad" role="alert" data-testid="bf-lines-error">{err.lines}</p>}
        <div style={{ overflowX: 'auto' }}>
          <table className="evs-table inv-grid" data-testid="bf-lines">
            <thead><tr>{['#', ...(svcCol ? ['Service (charge master)'] : []), 'Particulars', 'Category', 'Qty', 'Rate', 'Gross', 'GST %', 'GST', 'Amount', ''].map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>
              {t.rows.map((r: any, i: number) => {
                const l = lines.find((x) => x.key === (r as ChargeLine).key)!;
                return (
                  <tr key={l.key} className={err[`line${i}.name`] || err[`line${i}.qty`] ? 'bad' : undefined}>
                    <td>{i + 1}</td>
                    {svcCol && <td style={{ minWidth: 230 }}><SearchSelect value={l.serviceId} onChange={(v) => pickService(l.key, v)} placeholder="Search a service" testId={`bf-svc-${i}`} options={services.map((s) => ({ value: s.id, label: `${s.code} · ${s.name} · ${rs(s.price)}` }))} /></td>}
                    <td style={{ minWidth: 180 }}><input value={l.name} onChange={(e) => setLine(l.key, { name: e.target.value })} data-testid={`bf-name-${i}`} />{l.source && <div className="evs-sub">{l.source}</div>}</td>
                    <td style={{ width: 130 }}><select value={l.category} onChange={(e) => setLine(l.key, { category: e.target.value, gstPct: GST_DEFAULT[e.target.value] ?? 0 })}>{SERVICE_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></td>
                    <td style={{ width: 70 }}><input type="number" min={1} value={l.qty} onChange={(e) => setLine(l.key, { qty: num(e.target.value) })} data-testid={`bf-qty-${i}`} /></td>
                    <td style={{ width: 95 }}><input type="number" min={0} value={l.rate} onChange={(e) => setLine(l.key, { rate: num(e.target.value) })} data-testid={`bf-rate-${i}`} /></td>
                    <td className="num">{rs(r.gross)}</td>
                    <td style={{ width: 70 }}><select value={l.gstPct} onChange={(e) => setLine(l.key, { gstPct: num(e.target.value) })}>{GST_RATES.map((g) => <option key={g} value={g}>{g}</option>)}</select></td>
                    <td className="num">{rs(r.gst)}</td>
                    <td className="num"><b>{rs(r.amount)}</b></td>
                    <td><IconBtn title="Remove this charge" color="#c62828" onClick={() => setLines((x) => x.filter((y) => y.key !== l.key))} testid={`bf-del-${i}`}><Trash2 size={14} /></IconBtn></td>
                  </tr>
                );
              })}
              {!lines.length && <tr><td colSpan={svcCol ? 11 : 10} className="evs-none">No charge yet. Load the charges of the visit or add them by hand.</td></tr>}
            </tbody>
            {!!lines.length && <tfoot>
              <tr><td colSpan={svcCol ? 6 : 5}>Gross</td><td className="num">{rs(t.gross)}</td><td colSpan={2}></td><td className="num">{rs(t.gross)}</td><td></td></tr>
              {t.discount > 0 && <tr><td colSpan={svcCol ? 6 : 5}>Discount ({t.discountPct}%)</td><td className="num">- {rs(t.discount)}</td><td colSpan={2}></td><td className="num">- {rs(t.discount)}</td><td></td></tr>}
              <tr><td colSpan={svcCol ? 6 : 5}>Taxable value</td><td className="num">{rs(t.taxable)}</td><td>GST</td><td className="num">{rs(t.tax)}</td><td className="num"><b>{rs(t.net)}</b></td><td></td></tr>
            </tfoot>}
          </table>
        </div>
      </Section>

      <Section title="Discount">
        <div className="evs-grid3">
          <Fld label={`Discount % (up to ${DISCOUNT_LIMIT}%)`} error={err.discountPct} hint={`More than ${DISCOUNT_LIMIT}% needs an approval: save the bill, then raise a discount request.`}>
            <input type="number" min={0} max={DISCOUNT_LIMIT} value={f.discountPct} onChange={(e) => set('discountPct', e.target.value)} data-testid="bf-disc" />
          </Fld>
          <Fld label="Reason" req={num(f.discountPct) > 0} error={err.discountReason}>
            <select value={f.discountReason} onChange={(e) => set('discountReason', e.target.value)} data-testid="bf-disc-reason"><option value="">Select</option>{DISCOUNT_REASONS.map((r) => <option key={r}>{r}</option>)}</select>
          </Fld>
          <Fld label="Net Payable"><input className="evs-ro" readOnly value={rs(t.net)} style={{ fontWeight: 700 }} /></Fld>
        </div>
      </Section>

      <Footer left={<>A draft can still be changed. A final invoice is numbered, posted to the accounts and cannot be changed.</>}>
        <FPBtn perm="bill.create" color="#6b7480" onClick={() => save(false)} testid="bf-draft"><FileText size={13} /><span>{edit ? 'Update Draft' : 'Save as Draft'}</span></FPBtn>
        <FPBtn perm="bill.create" onClick={() => save(true)} testid="bf-final"><CheckCircle2 size={13} /><span>Save &amp; Generate Final Invoice</span></FPBtn>
      </Footer>
    </Pad>
  );
}

const billToForm = (b: FRec): BillForm => ({
  type: b.type, patientId: b.patientId, appointmentId: b.appointmentId || '', admissionId: b.admissionId || '', date: b.date, payerType: b.payerType,
  insurer: b.insurer || '', policyNo: b.policyNo || '', tpa: b.tpa || '', corporate: b.corporate || '', packageId: b.packageId || '',
  discountPct: String(b.discountPct || ''), discountReason: b.discountReason || '', notes: b.notes || '', lines: b.lines,
});

// ================================================================ collect payment (bill view and bill list)
function PayDialog({ b, onClose, onMsg }: { b: FRec; onClose: () => void; onMsg: (m: Msg) => void }) {
  const db = useDb(); const fin = useFin(); const user = useFinUser();
  return <ActionDialog title={`Collect payment · ${b.no}`} confirm="Receive Payment" color="#1d7a43" onClose={onClose} testid="bv-payd"
    intro={<p>Balance due <b>{rs(b.balance)}</b> for {patientName(db, b.patientId)}.</p>}
    fields={[{ key: 'mode', label: 'Payment Mode', req: true, type: 'select', options: PAY_MODES, initial: 'Cash' }, { key: 'amount', label: 'Amount (Rs.)', req: true, type: 'number', initial: String(b.balance) },
      { key: 'accountId', label: 'Received into', type: 'select', options: fin.accounts.filter((a) => a.status === 'Active').map((a) => a.name) }, { key: 'ref', label: 'Reference (card / UPI / cheque)' }]}
    onSubmit={(v) => {
      try {
        collectPayment(b.id, { mode: v.mode, amount: v.amount, ref: v.ref, accountId: fin.accounts.find((x) => x.name === v.accountId)?.id }, user);
        onClose(); onMsg({ t: `${rs(v.amount)} received on ${b.no}. Receipt printed from the Payment Collection page.` });
      } catch (e) { onMsg({ t: errText(e), bad: true }); }
    }} />;
}

// ================================================================ the bill view
export function BillView({ b, onClose, onMsg, onEdit }: { b: FRec; onClose: () => void; onMsg: (m: Msg) => void; onEdit?: (id: string) => void }) {
  const db = useDb(); const fin = useFin(); const user = useFinUser(); const can = useFinCan(); const router = useRouter();
  const [act, setAct] = useState(''); const [log, setLog] = useState(false);
  const run = (fn: () => void, t: string) => { try { fn(); setAct(''); onMsg({ t }); } catch (e) { onMsg({ t: errText(e), bad: true }); } };
  const advances = advancesOf(fin, b.patientId);
  const claim = claimOf(fin, b.id);
  const disc = fin.discounts.filter((d) => d.billId === b.id).slice(-1)[0];
  const payer = b.payerType === 'Insurance / TPA' ? `${b.insurer}${b.tpa ? ` / ${b.tpa}` : ''}` : b.payerType === 'Corporate' ? b.corporate : b.payerType;
  return (
    <Dialog title={`${b.type} Bill · ${b.no}${b.invoiceNo ? ` · Invoice ${b.invoiceNo}` : ''}`} onClose={onClose} testid="bv" width={1040}>
      <Steps steps={billSteps(fin, b)} />
      <div className="fin-banner">
        <div><span>Patient</span><b>{patientName(db, b.patientId)}</b></div>
        <div><span>Payer</span><b>{payer}</b></div>
        <div><span>Bill Date</span><b>{fmtDate(b.date)}</b></div>
        <div><span>Status</span><b><FinPill status={b.status} /></b></div>
        <div><span>Net Payable</span><b>{rs(b.net)}</b></div>
        <div><span>Balance</span><b style={{ color: b.balance > 0 ? '#c62828' : '#1d7a43' }}>{rs(b.balance)}</b></div>
        {!!claim && <div><span>Claim</span><b>{claim.no} · {claim.status}</b></div>}
        {!!disc && <div><span>Discount request</span><b>{disc.no} · {disc.status}</b></div>}
      </div>
      <table className="evs-table"><thead><tr>{['#', 'Particulars', 'Category', 'Qty', 'Rate', 'Gross', 'Discount', 'Taxable', 'GST', 'Amount'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{b.lines.map((l: FRec, i: number) => <tr key={i}><td>{i + 1}</td><td><b>{l.name}</b>{(l.notes || l.source) && <div className="evs-sub">{[l.source, l.notes].filter(Boolean).join(' · ')}</div>}</td><td><FinPill status={l.category} /></td><td>{l.qty}</td>
          <td className="num">{rs(l.rate)}</td><td className="num">{rs(l.gross)}</td><td className="num">{rs(l.discount)}</td><td className="num">{rs(l.taxable)}</td><td className="num">{rs(l.gst)} <span className="evs-sub">({l.gstPct}%)</span></td><td className="num"><b>{rs(l.amount)}</b></td></tr>)}</tbody>
        <tfoot>
          <tr><td colSpan={9}>Gross amount</td><td className="num">{rs(b.gross)}</td></tr>
          {b.discount > 0 && <tr><td colSpan={9}>Discount ({b.discountPct}%){b.discountReason ? ` · ${b.discountReason}` : ''}</td><td className="num">- {rs(b.discount)}</td></tr>}
          <tr><td colSpan={9}>Taxable value</td><td className="num">{rs(b.taxable)}</td></tr>
          <tr><td colSpan={9}>GST</td><td className="num">{rs(b.tax)}</td></tr>
          <tr><td colSpan={9}>Net payable</td><td className="num">{rs(b.net)}</td></tr>
          <tr><td colSpan={9}>Received</td><td className="num">{rs(b.paid)}</td></tr>
          {b.refunded > 0 && <tr><td colSpan={9}>Refunded</td><td className="num">{rs(b.refunded)}</td></tr>}
          <tr><td colSpan={9}>Balance due</td><td className="num" style={{ color: b.balance > 0 ? '#c62828' : undefined }}>{rs(b.balance)}</td></tr>
        </tfoot></table>
      <Section title="Receipts">
        <table className="evs-table"><thead><tr>{['Receipt No.', 'When', 'Mode', 'Amount', 'Reference', 'Account', 'By'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{(b.payments || []).map((p: FRec, i: number) => <tr key={i}><td><b>{p.receiptNo}</b></td><td>{dateTime(p.at)}</td><td>{p.mode}</td><td className="num" style={{ color: '#1d7a43' }}>{rs(p.amount)}</td><td>{p.ref || '-'}</td><td>{p.accountName || '-'}</td><td>{p.by}</td></tr>)}
            {!b.payments?.length && <tr><td colSpan={7} className="evs-none">No money received yet.</td></tr>}</tbody></table>
      </Section>
      <Footer left={<LogBtn onClick={() => setLog(true)} testid="bv-log" />}>
        <Btn color="#6b7480" onClick={onClose}><span>Close</span></Btn>
        <Btn color="#3d4a5c" onClick={() => printInvoice(db, b)} testid="bv-print"><Printer size={13} /><span>Print</span></Btn>
        {b.status === 'Draft' && onEdit && <FPBtn perm="bill.create" color="#0d59a0" onClick={() => { onClose(); onEdit(b.id); }} testid="bv-edit"><FileText size={13} /><span>Edit Draft</span></FPBtn>}
        {b.status === 'Draft' && <FPBtn perm="bill.create" onClick={() => run(() => finaliseBill(b.id, user), `Final invoice generated for ${b.no}.`)} testid="bv-final"><CheckCircle2 size={13} /><span>Generate Final Invoice</span></FPBtn>}
        {b.status !== 'Cancelled' && b.paid === 0 && <FPBtn perm="bill.cancel" color="#c62828" onClick={() => setAct('cancel')} testid="bv-cancel"><Ban size={13} /><span>Cancel Bill</span></FPBtn>}
        {b.status !== 'Draft' && b.status !== 'Cancelled' && b.paid === 0 && <FPBtn perm="discount.request" color="#5b4fc7" onClick={() => setAct('disc')} testid="bv-disc"><BadgePercent size={13} /><span>Discount</span></FPBtn>}
        {b.balance > 0 && b.status !== 'Draft' && !!advances.length && <FPBtn perm="payment.collect" color="#0d59a0" onClick={() => setAct('adv')} testid="bv-adv"><Wallet size={13} /><span>Use Advance</span></FPBtn>}
        {b.balance > 0 && b.status !== 'Draft' && b.payerType === 'Insurance / TPA' && !claim && <FPBtn perm="claim.manage" color="#5b4fc7" onClick={() => router.push(`/finance/claims?bill=${b.id}`)} testid="bv-claim"><FileText size={13} /><span>Raise Claim</span></FPBtn>}
        {b.balance > 0 && b.status !== 'Draft' && <FPBtn perm="payment.collect" color="#1d7a43" onClick={() => setAct('pay')} testid="bv-pay"><IndianRupee size={13} /><span>Collect Payment</span></FPBtn>}
      </Footer>
      {act === 'pay' && <PayDialog b={b} onClose={() => setAct('')} onMsg={onMsg} />}
      {act === 'adv' && <ActionDialog title={`Use advance · ${b.no}`} confirm="Adjust Advance" color="#0d59a0" onClose={() => setAct('')} testid="bv-advd"
        intro={<p>{rs(advanceBalance(fin, b.patientId))} is available on advance for this patient. Balance due {rs(b.balance)}.</p>}
        fields={[{ key: 'advanceId', label: 'Advance', req: true, type: 'select', options: advances.map((a) => `${a.no} · ${rs(a.balance)}`) }, { key: 'amount', label: 'Amount to adjust (Rs.)', req: true, type: 'number', initial: String(Math.min(b.balance, advanceBalance(fin, b.patientId))) }]}
        onSubmit={(v) => run(() => { const a = advances.find((x) => v.advanceId.startsWith(x.no)); applyAdvance(a?.id || '', b.id, v.amount, user); }, `Advance adjusted against ${b.no}.`)} />}
      {act === 'disc' && <ActionDialog title={`Discount · ${b.no}`} confirm="Apply / Request" color="#5b4fc7" onClose={() => setAct('')} testid="bv-discd"
        intro={<p>Up to {DISCOUNT_LIMIT}% can be given here. More than that is sent to the Finance Manager as a discount request.</p>}
        fields={[{ key: 'pct', label: 'Discount %', req: true, type: 'number' }, { key: 'reason', label: 'Reason', req: true, type: 'select', options: DISCOUNT_REASONS }, { key: 'note', label: 'Justification', type: 'textarea' }]}
        onSubmit={(v) => {
          if (num(v.pct) <= DISCOUNT_LIMIT) { if (!can('discount.request')) throw new Error('Your role cannot give a discount.'); run(() => applyDiscount(b.id, v.pct, v.reason, user), `${v.pct}% discount applied to ${b.no}.`); return; }
          setAct(''); router.push(`/finance/discounts?bill=${b.id}&pct=${num(v.pct)}&reason=${encodeURIComponent(v.reason)}`);
        }} />}
      {act === 'cancel' && <ActionDialog title={`Cancel bill ${b.no}`} confirm="Cancel Bill" color="#c62828" onClose={() => setAct('')} testid="bv-cand"
        intro={<p>The charges are reversed in the accounts. A cancelled bill cannot be reopened.</p>} fields={[{ key: 'r', label: 'Reason', req: true, type: 'textarea' }]}
        onSubmit={(v) => run(() => cancelBill(b.id, v.r, user), `Bill ${b.no} cancelled.`)} />}
      {log && <LogDialog title={b.no} log={b.log || []} onClose={() => setLog(false)} />}
    </Dialog>
  );
}

// ================================================================ shared list
function BillList({ type, testid, openId }: { type: 'OPD' | 'IPD'; testid: string; openId?: string }) {
  const db = useDb(); const fin = useFin();
  const [q, setQ] = useState(''); const [st, setSt] = useState(''); const [payer, setPayer] = useState(''); const [from, setFrom] = useState(''); const [to, setTo] = useState('');
  const [view, setView] = useState(openId || ''); const [pay, setPay] = useState(''); const [msg, setMsg] = useState<Msg>(null); const [edit, setEdit] = useState('');
  useEffect(() => { if (openId) setView(openId); }, [openId]);
  const list = useMemo(() => sortedBills(fin, type).filter((b) => (!st || b.status === st) && (!payer || b.payerType === payer) && (!from || b.date >= from) && (!to || b.date <= to)
    && match(q, b.no, b.invoiceNo, patientName(db, b.patientId), b.insurer, b.corporate, b.lines.map((l: FRec) => l.name).join(' '))), [fin, type, st, payer, from, to, q, db]);
  const pg = usePager(list);
  const b = fin.bills.find((x) => x.id === view); const due = fin.bills.find((x) => x.id === pay);
  if (edit) return <BillFormPanel type={type} editId={edit} onDone={(t) => { setEdit(''); setMsg({ t }); }} />;
  return (
    <>
      <Note msg={msg} testid={testid} />
      <Bar q={q} setQ={setQ} placeholder="Bill no., invoice no., patient, insurer, charge" testid={testid}
        right={<Btn small onClick={() => downloadCsv(`${type.toLowerCase()}-bills`, ['Bill', 'Invoice', 'Date', 'Patient', 'Payer', 'Gross', 'Discount', 'GST', 'Net', 'Paid', 'Balance', 'Status'], list.map((x) => [x.no, x.invoiceNo, x.date, patientName(db, x.patientId), x.payerType, x.gross, x.discount, x.tax, x.net, x.paid, x.balance, x.status]))}><Download size={13} /><span>CSV</span></Btn>}>
        <select value={st} onChange={(e) => setSt(e.target.value)} data-testid={`${testid}-status`}><option value="">All statuses</option>{['Draft', 'Unpaid', 'Partially Paid', 'Paid', 'Cancelled'].map((x) => <option key={x}>{x}</option>)}</select>
        <select value={payer} onChange={(e) => setPayer(e.target.value)}><option value="">All payers</option>{PAYER_TYPES.map((x) => <option key={x}>{x}</option>)}</select>
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} title="From" /><input type="date" value={to} onChange={(e) => setTo(e.target.value)} title="To" />
      </Bar>
      <Table testid={`${testid}-table`} head={['SN', 'Bill No.', 'Invoice No.', 'Date', 'Patient', 'Payer', 'Charges', 'Net', 'Paid', 'Balance', 'Status', 'Action']}
        empty={!list.length && (fin.bills.some((x) => x.type === type) ? 'No bill matches these filters.' : `No ${type} bill yet. Use "New Bill" to raise the first one.`)}>
        {pg.rows.map((x, i) => <tr key={x.id}>
          <td>{pg.offset + i + 1}</td><td><b>{x.no}</b><div className="evs-sub">{x.createdBy}</div></td><td>{x.invoiceNo || '-'}</td><td>{fmtDate(x.date)}</td>
          <td>{patientName(db, x.patientId)}</td><td><FinPill status={x.payerType} /></td><td>{x.lines.length}</td>
          <td className="num">{rs(x.net)}</td><td className="num">{rs(x.paid)}</td><td className="num" style={{ color: x.balance > 0 ? '#c62828' : undefined, fontWeight: 700 }}>{rs(x.balance)}</td>
          <td><FinPill status={x.status} /></td>
          <td><span className="inline-flex gap-1.5"><IconBtn title="Open bill" color="#1b7fc7" onClick={() => setView(x.id)} testid={`${testid}-view-${i}`}><Eye size={15} /></IconBtn>
            <IconBtn title="Print" color="#3d4a5c" onClick={() => printInvoice(db, x)}><Printer size={14} /></IconBtn>
            {x.balance > 0 && x.status !== 'Draft' && <FPBtn perm="payment.collect" small color="#1d7a43" onClick={() => setPay(x.id)} title="Collect payment" testid={`${testid}-pay-${i}`}><IndianRupee size={12} /><span>Collect</span></FPBtn>}</span></td></tr>)}
      </Table>
      {pg.pager}
      {b && <BillView b={b} onClose={() => setView('')} onMsg={setMsg} onEdit={(id) => setEdit(id)} />}
      {due && <PayDialog b={due} onClose={() => setPay('')} onMsg={setMsg} />}
    </>
  );
}

// ================================================================ OPD Billing
export function OpdBillingPage() {
  const fin = useFin(); const mounted = useMounted();
  const urlBill = useSearchParams().get('bill') || '';
  const [tab, setTab] = useState('list'); const [msg, setMsg] = useState<Msg>(null);
  useEffect(() => { if (urlBill) setTab('list'); }, [urlBill]);
  if (!mounted) return <Loading />;
  const bills = fin.bills.filter((b) => b.type === 'OPD');
  const t = new Date().toISOString().slice(0, 10);
  return (
    <FinPage title="OPD Billing" section="Patient Billing" testid="ob" tab={tab} onTab={setTab}
      tabs={[['list', `OPD BILLS (${bills.length})`], ['new', 'NEW OPD BILL']]}
      info={<><Stat label="Billed today" value={rs(bills.filter((x) => x.date === t && x.status !== 'Cancelled').reduce((a, x) => a + x.net, 0))} color="#1e9bea" />
        <Stat label="Collected today" value={rs(fin.payments.filter((p) => p.date === t && p.amount > 0).reduce((a, p) => a + p.amount, 0))} color="#1d7a43" />
        <Stat label="Drafts" value={bills.filter((x) => x.status === 'Draft').length} color="#9a5a17" />
        <Stat label="Outstanding" value={rs(bills.reduce((a, x) => a + num(x.balance), 0))} color="#c62828" /></>}
      actions={<FPBtn perm="bill.create" onClick={() => setTab('new')} testid="ob-new"><Plus size={14} /><span>New OPD Bill</span></FPBtn>}>
      <Note msg={msg} testid="ob" />
      {tab === 'list' ? <BillList type="OPD" testid="ob" openId={urlBill} /> : <BillFormPanel type="OPD" onDone={(t2) => { setTab('list'); setMsg({ t: t2 }); }} />}
    </FinPage>
  );
}

// ================================================================ IPD Billing
export function IpdBillingPage() {
  const db = useDb(); const fin = useFin(); const mounted = useMounted();
  const [tab, setTab] = useState('running'); const [msg, setMsg] = useState<Msg>(null); const [preset, setPreset] = useState<Partial<BillForm> | undefined>();
  const [q, setQ] = useState(''); const [open, setOpen] = useState('');
  const admitted = useMemo(() => db.admissions.filter((a) => a.status === 'Admitted' && match(q, patientName(db, String(a.patientId)), a.admissionNo)), [db, q]);
  if (!mounted) return <Loading />;
  const bills = fin.bills.filter((b) => b.type === 'IPD');
  const billOf = (admissionId: string) => bills.filter((b) => b.admissionId === admissionId && b.status !== 'Cancelled').slice(-1)[0];
  const start = (a: Row) => { setPreset({ patientId: String(a.patientId), admissionId: a.id, payerType: payerOf(String(a.billingCategory)) }); setTab('new'); };
  return (
    <FinPage title="IPD Billing" section="Patient Billing" testid="ib" tab={tab} onTab={setTab}
      tabs={[['running', `ADMITTED PATIENTS (${db.admissions.filter((a) => a.status === 'Admitted').length})`], ['list', `IPD BILLS (${bills.length})`], ['new', 'NEW IPD BILL']]}
      info={<><Stat label="Admitted" value={db.admissions.filter((a) => a.status === 'Admitted').length} color="#5b4fc7" />
        <Stat label="Billed" value={rs(bills.filter((x) => x.status !== 'Cancelled').reduce((a, x) => a + x.net, 0))} color="#1e9bea" />
        <Stat label="Outstanding" value={rs(bills.reduce((a, x) => a + num(x.balance), 0))} color="#c62828" /></>}
      actions={<FPBtn perm="bill.create" onClick={() => { setPreset(undefined); setTab('new'); }} testid="ib-new"><Plus size={14} /><span>New IPD Bill</span></FPBtn>}>
      <Note msg={msg} testid="ib" />
      {tab === 'running' && <>
        <Bar q={q} setQ={setQ} placeholder="Patient, admission no." testid="ib-run" />
        <Table testid="ib-run-table" head={['SN', 'Admission No.', 'Patient', 'Bed', 'Admitted', 'Stay', 'Payer', 'Bed charges so far', 'Advance', 'Bill', 'Action']}
          empty={!admitted.length && 'No patient is admitted at the moment.'}>
          {admitted.map((a, i) => { const bill = billOf(a.id); return (
            <tr key={a.id}><td>{i + 1}</td><td><b>{a.admissionNo || '-'}</b></td><td>{patientName(db, String(a.patientId))}</td><td>{bedLabelOf(db, String(a.bedId))}</td>
              <td>{fmtDate(String(a.admittedAt).slice(0, 10))}</td><td>{losDays(a)} day(s)</td><td><FinPill status={payerOf(String(a.billingCategory))} /></td>
              <td className="num">{rs(billEstimate(db, a))}</td><td className="num">{rs(advanceBalance(fin, String(a.patientId)))}</td>
              <td>{bill ? <><b>{bill.no}</b> <FinPill status={bill.status} /></> : <span className="evs-sub">Not raised</span>}</td>
              <td>{bill ? <Btn small color="#1b7fc7" onClick={() => { setOpen(bill.id); setTab('list'); }} testid={`ib-open-${i}`}><Eye size={12} /><span>Open Bill</span></Btn>
                : <FPBtn perm="bill.create" small onClick={() => start(a)} testid={`ib-bill-${i}`}><IndianRupee size={12} /><span>Raise Bill</span></FPBtn>}</td></tr>); })}
        </Table>
      </>}
      {tab === 'list' && <BillList type="IPD" testid="ib" openId={open} />}
      {tab === 'new' && <BillFormPanel type="IPD" preset={preset} onDone={(t2) => { setTab('list'); setPreset(undefined); setMsg({ t: t2 }); }} />}
    </FinPage>
  );
}
const payerOf = (billingCategory: string) => (PAYER_TYPES.includes(billingCategory) ? billingCategory : billingCategory === 'Insurance' ? 'Insurance / TPA' : billingCategory === 'Government scheme' ? 'Government Scheme' : billingCategory === 'Corporate' ? 'Corporate' : 'General');
const bedLabelOf = (db: Db, bedId: string) => { const b = db.beds.find((x) => x.id === bedId); return b ? String(b.bedNumber) : '-'; };

// ================================================================ Package Management
export function PackageManagementPage() {
  const fin = useFin(); const mounted = useMounted(); const user = useFinUser();
  const [q, setQ] = useState(''); const [cat, setCat] = useState(''); const [st, setSt] = useState('');
  const [form, setForm] = useState<{ f: PackageForm; id?: string } | null>(null); const [view, setView] = useState<FRec | null>(null); const [msg, setMsg] = useState<Msg>(null);
  const list = useMemo(() => fin.packages.filter((p) => (!cat || p.category === cat) && (!st || p.status === st) && match(q, p.code, p.name, p.category, (p.inclusions || []).join(' '))), [fin.packages, cat, st, q]);
  const pg = usePager(list);
  if (!mounted) return <Loading />;
  return (
    <FinPage title="Package Management" section="Patient Billing" testid="pk"
      info={<><Stat label="Packages" value={fin.packages.length} color="#5b4fc7" /><Stat label="Active" value={fin.packages.filter((p) => p.status === 'Active').length} color="#1d7a43" />
        <Stat label="Billed on packages" value={rs(fin.bills.filter((b) => b.packageId && b.status !== 'Cancelled').reduce((a, b) => a + b.net, 0))} color="#1e9bea" /></>}
      actions={<FPBtn perm="package.edit" onClick={() => setForm({ f: emptyPackage() })} testid="pk-add"><Plus size={14} /><span>Add Package</span></FPBtn>}>
      <Note msg={msg} testid="pk" />
      <Bar q={q} setQ={setQ} placeholder="Code, name, category, inclusion" testid="pk"
        right={<Btn small onClick={() => downloadCsv('packages', ['Code', 'Name', 'Category', 'Days', 'Payer', 'Price', 'Inclusions', 'Status'], list.map((p) => [p.code, p.name, p.category, p.days, p.payerType, p.price, (p.inclusions || []).join('; '), p.status]))}><Download size={13} /><span>CSV</span></Btn>}>
        <select value={cat} onChange={(e) => setCat(e.target.value)}><option value="">All categories</option>{Array.from(new Set(fin.packages.map((p) => p.category))).map((c) => <option key={c}>{c}</option>)}</select>
        <select value={st} onChange={(e) => setSt(e.target.value)}><option value="">All</option><option>Active</option><option>Inactive</option></select>
      </Bar>
      <Table testid="pk-table" head={['SN', 'Code', 'Package', 'Category', 'Covers', 'Days', 'Payer', 'Price', 'Times Billed', 'Status', 'Action']} empty={!list.length && 'No package matches.'}>
        {pg.rows.map((p, i) => <tr key={p.id}><td>{pg.offset + i + 1}</td><td><b>{p.code}</b></td><td>{p.name}</td><td>{p.category}</td><td>{(p.inclusions || []).length} item(s)</td><td>{p.days}</td><td><FinPill status={p.payerType} /></td>
          <td className="num"><b>{rs(p.price)}</b></td><td>{fin.bills.filter((b) => b.packageId === p.id && b.status !== 'Cancelled').length}</td><td><FinPill status={p.status} /></td>
          <td><span className="inline-flex gap-1.5"><IconBtn title="View" color="#1b7fc7" onClick={() => setView(p)} testid={`pk-view-${i}`}><Eye size={15} /></IconBtn>
            <FPBtn perm="package.edit" small color="#0d59a0" onClick={() => setForm({ f: packageToForm(p), id: p.id })} testid={`pk-edit-${i}`}><span>Edit</span></FPBtn>
            <IconBtn title="Print" color="#3d4a5c" onClick={() => printFin({ title: 'PACKAGE DETAILS', no: p.code, status: p.status, meta: [['Package', p.name], ['Category', p.category], ['Days covered', p.days], ['Payer', p.payerType], ['Price', rs(p.price)], ['Status', p.status]], columns: ['#', 'Included in the package'], rows: (p.inclusions || []).map((x: string, j: number) => [j + 1, x]), totals: [['Package price', rs(p.price)]], notes: (p.exclusions || []).length ? `Not included: ${(p.exclusions || []).join('; ')}` : '', signs: ['Prepared by', 'Approved by', 'Patient / Attendant'] })}><Printer size={14} /></IconBtn></span></td></tr>)}
      </Table>
      {pg.pager}
      {view && <Dialog title={`Package · ${view.code}`} onClose={() => setView(null)} testid="pk-v" width={760}>
        <InfoBox><Cell k="Name" v={view.name} /><Cell k="Category" v={view.category} /><Cell k="Price" v={rs(view.price)} /><Cell k="Days covered" v={view.days} /><Cell k="Payer" v={view.payerType} /><Cell k="Status" v={<FinPill status={view.status} />} /></InfoBox>
        <Section title="What the package covers"><ul className="evs-note" style={{ margin: 0 }}>{(view.inclusions || []).map((x: string) => <li key={x}>{x}</li>)}</ul></Section>
        {!!(view.exclusions || []).length && <Section title="Not covered"><ul className="evs-note" style={{ margin: 0 }}>{(view.exclusions || []).map((x: string) => <li key={x}>{x}</li>)}</ul></Section>}
        <LogDialogInline log={view.log || []} />
        <Footer left={<>Everything the package covers is printed on the bill.</>}><Btn color="#6b7480" onClick={() => setView(null)}><span>Close</span></Btn></Footer>
      </Dialog>}
      {form && <PackageDialog init={form} onClose={() => setForm(null)} onDone={(t) => { setForm(null); setMsg({ t }); }} user={user} />}
    </FinPage>
  );
}
const LogDialogInline = ({ log }: { log: FRec[] }) => (
  <Section title="History">
    <table className="evs-table"><thead><tr>{['When', 'Action', 'Details', 'By'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{[...log].reverse().map((h, i) => <tr key={i}><td>{dateTime(h.at)}</td><td><b>{h.action}</b></td><td>{h.note || '-'}</td><td>{h.by}</td></tr>)}
        {!log.length && <tr><td colSpan={4} className="evs-none">No history.</td></tr>}</tbody></table>
  </Section>
);

function PackageDialog({ init, onClose, onDone, user }: { init: { f: PackageForm; id?: string }; onClose: () => void; onDone: (t: string) => void; user: ReturnType<typeof useFinUser> }) {
  const [f, setF] = useState<PackageForm>(init.f); const [err, setErr] = useState('');
  const set = (k: keyof PackageForm, v: any) => setF((x) => ({ ...x, [k]: v }));
  const go = () => { setErr(''); try { const p = savePackage(f, user, init.id); onDone(`Package ${p.code} ${init.id ? 'updated' : 'created'}.`); } catch (e) { setErr(errText(e)); } };
  return (
    <Dialog title={init.id ? `Edit Package · ${init.f.code}` : 'Add Package'} onClose={onClose} testid="pk-f" width={820}>
      {err && <p className="evs-note bad" role="alert" data-testid="pk-f-error">{err}</p>}
      <div className="evs-grid2">
        <Fld label="Package Code" req><input value={f.code} onChange={(e) => set('code', e.target.value)} placeholder="PKG-005" data-testid="pk-f-code" /></Fld>
        <Fld label="Package Name" req><input value={f.name} onChange={(e) => set('name', e.target.value)} data-testid="pk-f-name" /></Fld>
        <Fld label="Category" req><select value={f.category} onChange={(e) => set('category', e.target.value)}>{['Maternity', 'Surgery', 'Health Check', 'Cardiology', 'Critical Care', 'Orthopedics', 'Dialysis', 'Other'].map((c) => <option key={c}>{c}</option>)}</select></Fld>
        <Fld label="Payer" req><select value={f.payerType} onChange={(e) => set('payerType', e.target.value)}>{PAYER_TYPES.map((p) => <option key={p}>{p}</option>)}</select></Fld>
        <Fld label="Package Price (Rs.)" req><input type="number" min={1} value={f.price} onChange={(e) => set('price', e.target.value)} data-testid="pk-f-price" /></Fld>
        <Fld label="Days Covered" req><input type="number" min={1} value={f.days} onChange={(e) => set('days', e.target.value)} data-testid="pk-f-days" /></Fld>
        <Fld label="What it covers" req wide hint="One line for each item."><textarea rows={5} value={f.inclusions} onChange={(e) => set('inclusions', e.target.value)} data-testid="pk-f-inc" /></Fld>
        <Fld label="Not covered" wide hint="One line for each item."><textarea rows={3} value={f.exclusions} onChange={(e) => set('exclusions', e.target.value)} /></Fld>
        <Fld label="Status"><select value={f.status} onChange={(e) => set('status', e.target.value)}><option>Active</option><option>Inactive</option></select></Fld>
      </div>
      <Footer><Btn color="#6b7480" onClick={onClose}><span>Cancel</span></Btn><FPBtn perm="package.edit" onClick={go} testid="pk-f-save"><Package size={13} /><span>{init.id ? 'Update Package' : 'Create Package'}</span></FPBtn></Footer>
    </Dialog>
  );
}
