"use client";

import React, { useMemo, useState } from 'react';
import { AlertTriangle, Pill, Plus, Save, Trash2 } from 'lucide-react';
import { useDb, type Row } from '@/data/db';
import { today } from '@/data/inventory/store';
import {
  RX_FOOD, RX_FREQUENCIES, RX_ROUTES, createManualPrescription, emptyManualLine, emptyManualRx, suggestRxQty, validateManualRx, type ManualRxForm, type ManualRxLine,
} from '@/data/pharmacy/engine';
import { doctorOptions, SearchSelect } from '@/features/reception/parts';
import PatientPicker from '@/features/reception/PatientPicker';
import { Btn, Dialog, Fld, Footer, IconBtn, PPBtn, Section, errText, usePhUser } from './ui';

/**
 * Add a prescription in the pharmacy (paper / verbal prescription from a hospital doctor). It is saved like a doctor's
 * prescription, so it appears in the Prescription Queue and goes through the same dispensing and billing steps.
 */
export function ManualPrescriptionDialog({ onClose, onDone }: { onClose: () => void; onDone: (r: { rx: Row; order: Row }, dispenseNow: boolean) => void }) {
  const db = useDb(); const user = usePhUser();
  const [f, setF] = useState<ManualRxForm>(emptyManualRx);
  const [qtyTouched, setQtyTouched] = useState<Record<number, boolean>>({});
  const [tried, setTried] = useState(false); const [err, setErr] = useState('');
  const patient = db.patients.find((p) => p.id === f.patientId) || null;
  const errors = useMemo(() => validateManualRx(db, f), [db, f]);
  const show = (k: string) => (tried ? errors[k] : undefined);
  const meds = useMemo(() => db.medicineStock.filter((m) => m.status !== 'Inactive').sort((a, b) => String(a.name).localeCompare(String(b.name))), [db.medicineStock]);
  const doctors = doctorOptions(db);
  const allergies = ((patient?.allergies || []) as Row[]).filter((a) => a?.name);
  const allergyHit = (l: ManualRxLine) => { const m = db.medicineStock.find((x) => x.id === l.medId); if (!m) return ''; const hay = `${m.name} ${m.generic}`.toLowerCase(); return allergies.find((a) => String(a.name).length > 2 && hay.includes(String(a.name).toLowerCase()))?.name || ''; };

  const set = (p: Partial<ManualRxForm>) => setF((s) => ({ ...s, ...p }));
  const setLine = (i: number, p: Partial<ManualRxLine>) => {
    if ('quantity' in p) setQtyTouched((t) => ({ ...t, [i]: true }));
    setF((s) => {
      const lines = s.lines.map((l, j) => (j === i ? { ...l, ...p } : l));
      if (!('quantity' in p) && !qtyTouched[i]) { const q = suggestRxQty(lines[i]); if (q) lines[i] = { ...lines[i], quantity: q }; } // same working-out as the doctor's form
      return { ...s, lines };
    });
  };
  const addLine = () => set({ lines: [...f.lines, emptyManualLine()] });
  const removeLine = (i: number) => { set({ lines: f.lines.filter((_, j) => j !== i) }); setQtyTouched({}); };

  const submit = (dispenseNow: boolean) => {
    setTried(true); setErr('');
    const n = Object.keys(errors).length;
    if (n) { setErr(n === 1 ? Object.values(errors)[0] : `Please correct the ${n} fields marked in red.`); return; }
    try { onDone(createManualPrescription(f, user), dispenseNow); } catch (e) { setErr(errText(e)); }
  };
  const red = (k: string): React.CSSProperties | undefined => (show(k) ? { borderColor: '#d32f2f', background: '#fff5f5' } : undefined);
  const cellErr = (k: string) => (show(k) ? <div style={{ color: '#c62828', fontSize: 10.5, marginTop: 1 }}>{show(k)}</div> : null);

  return (
    <Dialog title="Add Prescription · Pharmacy" onClose={onClose} testid="mrx" width={1180}>
      {err && <p className="evs-note bad" role="alert" data-testid="mrx-error">{err}</p>}
      <p className="evs-sub" style={{ marginBottom: 8 }}>Enter a prescription the doctor gave on paper or verbally. It is stored like a doctor&apos;s prescription: it joins the queue, is checked against stock, batches and expiry, dispensed and billed in the same way, and is marked &ldquo;entered in the pharmacy&rdquo;.</p>
      <Section title="Patient & Prescriber">
        <div className="evs-grid3">
          <Fld label="Patient" req error={show('patientId')} wide>
            <PatientPicker patients={db.patients} value={patient} onChange={(p) => set({ patientId: p?.id || '' })} autoFocus testid="mrx-pp" />
          </Fld>
          <Fld label="Prescribing Doctor" req error={show('doctorId')}>
            <select value={f.doctorId} onChange={(e) => set({ doctorId: e.target.value })} style={red('doctorId')} data-testid="mrx-doctor"><option value="">Select doctor</option>{doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
          </Fld>
          <Fld label="Prescription Date" req error={show('rxDate')}><input type="date" max={today()} value={f.rxDate} onChange={(e) => set({ rxDate: e.target.value })} style={red('rxDate')} data-testid="mrx-date" /></Fld>
          <Fld label="Diagnosis" req error={show('diagnosis')}><input value={f.diagnosis} onChange={(e) => set({ diagnosis: e.target.value })} placeholder="e.g. Viral fever" style={red('diagnosis')} data-testid="mrx-dx" /></Fld>
          <Fld label="Notes" wide><input value={f.notes} onChange={(e) => set({ notes: e.target.value })} placeholder="Optional: remarks from the prescription" data-testid="mrx-notes" /></Fld>
        </div>
        {allergies.length > 0 && <div className="ph-warn" style={{ borderColor: '#f3b8b4', background: '#fdeceb', color: '#b3261e' }}><AlertTriangle size={13} style={{ display: 'inline', marginRight: 4 }} /><b>Allergies:</b> {allergies.map((a) => `${a.name}${a.reaction ? ` (${a.reaction})` : ''}`).join(', ')}</div>}
      </Section>
      <Section title="Medicines" right={<Btn small onClick={addLine}><Plus size={13} /><span>Add medicine</span></Btn>}>
        {show('lines') && <p className="evs-note bad" role="alert">{show('lines')}</p>}
        <div style={{ overflowX: 'auto' }}>
          <table className="evs-table inv-grid" style={{ minWidth: 1050 }}><thead><tr>{['#', 'Medicine', 'Dosage', 'Frequency', 'Days', 'Route', 'Food', 'Qty', 'Instructions', ''].map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>{f.lines.map((l, i) => { const m = meds.find((x) => x.id === l.medId); const hit = allergyHit(l); return (
              <tr key={i}><td style={{ width: 28 }}>{i + 1}</td>
                <td style={{ minWidth: 230 }}><SearchSelect value={l.medId} onChange={(v) => setLine(i, { medId: v })} placeholder="Search medicine" testId={`mrx-med-${i}`} options={meds.map((x) => ({ value: x.id, label: `${x.name} · stock ${x.stock}` }))} />
                  {m && <div className="evs-sub">{m.generic ? `${m.generic} · ` : ''}In stock: <b>{m.stock}</b></div>}
                  {hit && <div style={{ color: '#b3261e', fontSize: 11, fontWeight: 600 }}><AlertTriangle size={11} style={{ display: 'inline' }} /> Allergy: {hit}</div>}{cellErr(`line${i}.medId`)}</td>
                <td style={{ width: 120 }}><input value={l.dosage} onChange={(e) => setLine(i, { dosage: e.target.value })} placeholder="1 tablet" style={red(`line${i}.dosage`)} data-testid={`mrx-dosage-${i}`} />{cellErr(`line${i}.dosage`)}</td>
                <td style={{ width: 160 }}><select value={l.frequency} onChange={(e) => setLine(i, { frequency: e.target.value })} style={red(`line${i}.frequency`)} data-testid={`mrx-freq-${i}`}><option value="">Select</option>{RX_FREQUENCIES.map((x) => <option key={x}>{x}</option>)}</select>{cellErr(`line${i}.frequency`)}</td>
                <td style={{ width: 76 }}><input type="number" min={1} max={365} value={l.duration} onChange={(e) => setLine(i, { duration: e.target.value })} style={red(`line${i}.duration`)} data-testid={`mrx-days-${i}`} />{cellErr(`line${i}.duration`)}</td>
                <td style={{ width: 130 }}><select value={l.route} onChange={(e) => setLine(i, { route: e.target.value })}>{RX_ROUTES.map((x) => <option key={x}>{x}</option>)}</select></td>
                <td style={{ width: 120 }}><select value={l.food} onChange={(e) => setLine(i, { food: e.target.value })}>{RX_FOOD.map((x) => <option key={x} value={x}>{x || '-'}</option>)}</select></td>
                <td style={{ width: 84 }}><input type="number" min={1} value={l.quantity} onChange={(e) => setLine(i, { quantity: e.target.value })} style={red(`line${i}.quantity`)} title="Worked out from dosage, frequency and days; you can change it" data-testid={`mrx-qty-${i}`} />{cellErr(`line${i}.quantity`)}</td>
                <td style={{ minWidth: 150 }}><input value={l.notes} onChange={(e) => setLine(i, { notes: e.target.value })} placeholder="Optional" /></td>
                <td style={{ width: 36 }}><IconBtn title="Remove" color="#c62828" disabled={f.lines.length === 1} onClick={() => removeLine(i)}><Trash2 size={13} /></IconBtn></td></tr>); })}</tbody></table>
        </div>
        <p className="evs-sub" style={{ marginTop: 4 }}>Quantity is worked out from the dosage (e.g. &ldquo;1 tablet&rdquo;), frequency and days; change it when needed. Only medicines in the Medicine Master can be added.</p>
      </Section>
      <Footer><Btn color="#6b7480" onClick={onClose}><span>Cancel</span></Btn>
        <PPBtn perm="queue.manage" onClick={() => submit(false)} testid="mrx-save"><Save size={13} /><span>Save to Queue</span></PPBtn>
        <PPBtn perm="dispense" color="#1d7a43" onClick={() => submit(true)} testid="mrx-save-dispense"><Pill size={13} /><span>Save &amp; Dispense</span></PPBtn></Footer>
    </Dialog>
  );
}
