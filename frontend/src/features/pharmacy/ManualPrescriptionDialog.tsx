"use client";

import React, { useMemo, useState } from 'react';
import { AlertTriangle, Pill, Plus, Save, Trash2 } from 'lucide-react';
import { useDb, update, type Row } from '@/data/db';
import { today } from '@/data/inventory/store';
import { RX_FREQUENCIES, createManualPrescription, emptyManualLine, emptyManualRx, validateManualRx, type ManualRxForm } from '@/data/pharmacy/engine';
import { doctorOptions } from '@/features/reception/parts';
import PatientPicker from '@/features/reception/PatientPicker';
import { Btn, Dialog, Fld, Footer, IconBtn, PPBtn, Section, errText, usePhUser } from './ui';

interface Line { name: string; qty: string; price: string }
const blankLine = (): Line => ({ name: '', qty: '1', price: '' });

/**
 * Add a prescription in the pharmacy (paper / verbal prescription). Simple form: Patient, then a Medicines table
 * (Medicine and price come from the Medicine Master, plus Quantity). It is still saved like a doctor's prescription.
 */
export function ManualPrescriptionDialog({ onClose, onDone }: { onClose: () => void; onDone: (r: { rx: Row; order: Row }, dispenseNow: boolean) => void }) {
  const db = useDb(); const user = usePhUser();
  const [patientId, setPatientId] = useState(''); const [lines, setLines] = useState<Line[]>([blankLine()]);
  const [tried, setTried] = useState(false); const [err, setErr] = useState('');
  const patient = db.patients.find((p) => p.id === patientId) || null;
  const meds = useMemo(() => db.medicineStock.filter((m) => m.status !== 'Inactive').sort((a, b) => String(a.name).localeCompare(String(b.name))), [db.medicineStock]);
  const allergies = ((patient?.allergies || []) as Row[]).filter((a) => a?.name);
  // A typed name that matches the Medicine Master is that medicine; any other name is kept as typed (not stocked in the master).
  const masterOf = (l: Line) => meds.find((x) => String(x.name).toLowerCase() === l.name.trim().toLowerCase());
  const allergyHit = (l: Line) => { const m = masterOf(l); if (!m) return ''; const hay = `${m.name} ${m.generic}`.toLowerCase(); return allergies.find((a) => String(a.name).length > 2 && hay.includes(String(a.name).toLowerCase()))?.name || ''; };
  const setLine = (i: number, p: Partial<Line>) => setLines((s) => s.map((l, j) => (j === i ? { ...l, ...p } : l)));

  const errors: Record<string, string> = {};
  if (!patientId) errors.patient = 'Select the patient';
  const used = lines.filter((l) => l.name.trim());
  if (!used.length) errors.lines = 'Add at least one medicine';
  lines.forEach((l, i) => {
    if (!l.name.trim()) { if (used.length) return; errors[`med${i}`] = 'Enter the medicine'; return; }
    if (lines.findIndex((x) => x.name.trim().toLowerCase() === l.name.trim().toLowerCase()) !== i) errors[`med${i}`] = 'Listed twice';
    if (!(Number(l.price) > 0)) errors[`price${i}`] = 'Price must be above 0';
    if (!/^\d+$/.test(l.qty.trim()) || Number(l.qty) < 1) errors[`qty${i}`] = 'Whole number above 0';
  });
  const show = (k: string) => (tried ? errors[k] : undefined);
  const red = (k: string): React.CSSProperties | undefined => (show(k) ? { borderColor: '#d32f2f', background: '#fff5f5' } : undefined);
  const cellErr = (k: string) => (show(k) ? <div style={{ color: '#c62828', fontSize: 10.5, marginTop: 1 }}>{show(k)}</div> : null);
  const total = used.reduce((s, l) => s + (Number(l.price) || 0) * (Number(l.qty) || 0), 0);

  // The fields that are no longer asked are filled in with fixed values so the saved prescription stays complete.
  const build = (): ManualRxForm => ({
    ...emptyManualRx(), patientId, doctorId: doctorOptions(db)[0]?.id || '', diagnosis: 'Entered in the pharmacy', rxDate: today(),
    lines: used.map((l) => ({ ...emptyManualLine(), medId: masterOf(l)?.id || '', customName: masterOf(l) ? '' : l.name.trim(), dosage: 'As directed', frequency: RX_FREQUENCIES[0], duration: '1', quantity: l.qty.trim() })),
  });
  const submit = (dispenseNow: boolean) => {
    setTried(true); setErr('');
    if (Object.keys(errors).length) return;
    const f = build();
    const bad = validateManualRx(db, f);
    if (bad.doctorId) { setErr('No doctor is available in the Doctor & Staff Master.'); return; }
    if (Object.keys(bad).length) { setErr(Object.values(bad)[0]); return; }
    try {
      const res = createManualPrescription(f, user);
      // a price changed here is kept on the order line and used when the medicine is dispensed and billed
      if (used.some((l) => l.price.trim() !== '' && Number(l.price) !== (Number(masterOf(l)?.unitPrice) || 0))) {
        const lines = ((res.order.lines || []) as Row[]).map((ol, i) => { const l = used[i]; return l && Number(l.price) > 0 ? { ...ol, priceOverride: Number(l.price), unitPrice: Number(l.price) } : ol; });
        update('pharmacyOrders', res.order.id, { lines });
      }
      onDone(res, dispenseNow);
    } catch (e) { setErr(errText(e)); }
  };

  return (
    <Dialog title="Add Prescription · Pharmacy" onClose={onClose} testid="mrx" width={860}>
      {err && <p className="evs-note bad" role="alert" data-testid="mrx-error">{err}</p>}
      <Fld label="Patient" req error={show('patient')}>
        <PatientPicker patients={db.patients} value={patient} onChange={(p) => setPatientId(p?.id || '')} autoFocus testid="mrx-pp" />
      </Fld>
      {allergies.length > 0 && <div className="ph-warn" style={{ borderColor: '#f3b8b4', background: '#fdeceb', color: '#b3261e' }}><AlertTriangle size={13} style={{ display: 'inline', marginRight: 4 }} /><b>Allergies:</b> {allergies.map((a) => `${a.name}${a.reaction ? ` (${a.reaction})` : ''}`).join(', ')}</div>}
      <Section title="Medicines" right={<Btn small onClick={() => setLines((s) => [...s, blankLine()])}><Plus size={13} /><span>Add medicine</span></Btn>}>
        {show('lines') && <p className="evs-note bad" role="alert">{show('lines')}</p>}
        <div style={{ overflow: 'visible' }}>
          <table className="evs-table inv-grid" style={{ width: '100%' }}><thead><tr>{['#', 'Medicine', 'Price (₹)', 'In stock', 'Qty', 'Amount (₹)', ''].map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>{lines.map((l, i) => { const m = masterOf(l); const hit = allergyHit(l); const price = Number(l.price) || 0; return (
              <tr key={i}><td style={{ width: 28 }}>{i + 1}</td>
                <td style={{ minWidth: 260 }}><input list="mrx-meds" value={l.name} placeholder="Search or type medicine name" autoComplete="off" data-testid={`mrx-med-${i}`} style={red(`med${i}`)}
                  onChange={(e) => { const v = e.target.value; const mm = meds.find((x) => String(x.name).toLowerCase() === v.trim().toLowerCase()); setLine(i, mm ? { name: v, price: String(Number(mm.unitPrice) || '') } : { name: v }); }} />
                  {m?.generic ? <div className="evs-sub">{m.generic}</div> : l.name.trim() ? <div className="evs-sub">Not in the Medicine Master</div> : null}
                  {hit && <div style={{ color: '#b3261e', fontSize: 11, fontWeight: 600 }}><AlertTriangle size={11} style={{ display: 'inline' }} /> Allergy: {hit}</div>}{cellErr(`med${i}`)}</td>
                <td style={{ width: 110 }}><input type="number" min={0} step="0.01" value={l.price} onChange={(e) => setLine(i, { price: e.target.value })} style={red(`price${i}`)} data-testid={`mrx-price-${i}`} />{cellErr(`price${i}`)}</td>
                <td style={{ width: 80 }}>{m ? m.stock : '-'}</td>
                <td style={{ width: 90 }}><input type="number" min={1} value={l.qty} onChange={(e) => setLine(i, { qty: e.target.value })} style={red(`qty${i}`)} data-testid={`mrx-qty-${i}`} />{cellErr(`qty${i}`)}</td>
                <td style={{ width: 110 }}>{price > 0 && Number(l.qty) > 0 ? (price * Number(l.qty)).toFixed(2) : '-'}</td>
                <td style={{ width: 36 }}><IconBtn title="Remove" color="#c62828" disabled={lines.length === 1} onClick={() => setLines((s) => s.filter((_, j) => j !== i))}><Trash2 size={13} /></IconBtn></td></tr>); })}</tbody>
            {used.length > 0 && <tfoot><tr><td colSpan={5} style={{ textAlign: 'right', fontWeight: 600 }}>Total</td><td colSpan={2} style={{ fontWeight: 600 }}>{total.toFixed(2)}</td></tr></tfoot>}
          </table>
        </div>
        <datalist id="mrx-meds">{meds.map((x) => <option key={x.id} value={String(x.name)} />)}</datalist>
        <p className="evs-sub" style={{ marginTop: 4 }}>Pick a medicine from the Medicine Master to fill its price, or type any medicine name. The price can be changed.</p>
      </Section>
      <Footer><Btn color="#6b7480" onClick={onClose}><span>Cancel</span></Btn>
        <PPBtn perm="queue.manage" onClick={() => submit(false)} testid="mrx-save"><Save size={13} /><span>Save to Queue</span></PPBtn>
        <PPBtn perm="dispense" color="#1d7a43" onClick={() => submit(true)} testid="mrx-save-dispense"><Pill size={13} /><span>Save &amp; Dispense</span></PPBtn></Footer>
    </Dialog>
  );
}
