"use client";
/**
 * Quick forms opened from My IPD Patients, in the eClinic look (same Dialog, label-left fields and grid as the OPD
 * consultation's Prescription Medicine panel):
 *  - Daily Doctor Round: one visit for an admitted patient (same rules as the Daily Doctor Rounds tab).
 *  - IPD Prescription: fill one medicine, + adds it to the grid; Save & Send signs it and puts it in the Pharmacy queue (IPD, Pending).
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Eraser, Plus, Save, Search, Stethoscope, Trash2, X } from 'lucide-react';
import { DbError, type Db, type Row } from '@/data/db';
import { dateTimeOf, doctorsOf, fullName, patientOf, staffName } from '@/data/receptionActions';
import { admissionNoOf } from '@/data/ipd';
import { FREQUENCIES } from '@/data/clinical';
import { ROUND_CONDITIONS, IPD_ROUTES, addIpdPrescription, addRound, latestRound, type IpdRxLine } from '@/data/ipdRounds';
import { Dialog } from '@/features/ipd/parts';

const nowLocal = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const msg = (e: unknown, d: string) => (e instanceof DbError ? e.message : d);
const PER_DAY: Record<string, number> = { 'Once a day': 1, 'Twice a day': 2, 'Three times a day': 3, 'Four times a day': 4, 'At night': 1, 'Every 8 hours': 3 };
const UNITS = ['tablet', 'capsule', 'sachet', 'vial', 'ampoule', 'ml', 'puff', 'drop', 'unit', 'tube'];
const COUNTABLE = ['tablet', 'capsule', 'sachet', 'vial', 'ampoule', 'puff'];
const DUR = [['Day', 1], ['Week', 7], ['Month', 30]] as const;
const FOOD = ['', 'Before food', 'After food', 'With food', 'Empty stomach'];

/** eClinic label-left field (same as the consultation panels). */
const F = ({ label, children, className = '', req = false }: { label: string; children: React.ReactNode; className?: string; req?: boolean }) =>
  <label className={`evs-f2 ${className}`}><span>{label}{req && <b style={{ color: '#d32f2f' }}> *</b>}</span><div>{children}</div></label>;

/** Real value or '' (the seed uses '-' for an empty strength). */
const clean = (v: unknown) => { const s = String(v ?? '').trim(); return s === '-' ? '' : s; };
/** "Amlodipine 5 mg" stays as is; strength is added only when the name does not already carry it. */
const medTitle = (m: Row) => { const s = clean(m.strength); return s && !String(m.name).toLowerCase().includes(s.toLowerCase()) ? `${m.name} ${s}` : String(m.name); };
const medSub = (m: Row) => [clean(m.generic) && clean(m.generic).toLowerCase() !== String(m.name).toLowerCase() ? clean(m.generic) : '', clean(m.form)].filter(Boolean).join(' · ');

/** Usual route and dose unit from the medicine's form / name. */
const routeFor = (s: string) => {
  const t = s.toLowerCase();
  if (/\binj|injection|vial|ampoule|infusion|\biv\b/.test(t)) return 'IV';
  if (/drop/.test(t)) return 'Eye / ear drops';
  if (/cream|ointment|gel|lotion/.test(t)) return 'Topical';
  if (/inhaler|rotacap/.test(t)) return 'Inhalation';
  if (/respule|nebul/.test(t)) return 'Nebulisation';
  if (/tab|cap|syrup|suspension|sachet/.test(t)) return 'Oral';
  return '';
};
const unitFor = (s: string) => {
  const t = s.toLowerCase();
  if (/cap/.test(t)) return 'capsule'; if (/tab/.test(t)) return 'tablet'; if (/sachet/.test(t)) return 'sachet';
  if (/ampoule|amp\b/.test(t)) return 'ampoule'; if (/\binj|injection|vial/.test(t)) return 'vial';
  if (/syrup|suspension|solution|infusion/.test(t)) return 'ml'; if (/drop/.test(t)) return 'drop';
  if (/inhaler|puff/.test(t)) return 'puff'; if (/cream|ointment|gel/.test(t)) return 'tube';
  return '';
};

/**
 * Searchable select for the medicine (like a <select>, plus a search box):
 *  - the field shows the chosen medicine; click it (or Enter / Arrow down) to open the list right below it
 *  - type in the search box at the top of the list: filters by name, generic, strength and form
 *  - Arrow up / down + Enter, or click, picks; Esc or a click outside closes
 *  - a name that is not in the Medicine Master can still be used ("Use ... as typed")
 * The list is rendered into document.body, so the dialog (which has its own transform / overflow) cannot move or clip it.
 */
function MedicinePicker({ value, meds, onChange, testId }: { value: string; meds: Row[]; onChange: (v: string) => void; testId?: string }) {
  const box = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [hi, setHi] = useState(0);
  const [pos, setPos] = useState<{ left: number; top: number; width: number; up: boolean }>({ left: 0, top: 0, width: 0, up: false });
  const PANEL_H = 330;
  const needle = q.trim().toLowerCase();
  const list = (needle ? meds.filter((m) => `${m.name} ${m.generic || ''} ${m.strength || ''} ${m.form || ''}`.toLowerCase().includes(needle)) : meds).slice(0, 100);
  const typed = q.trim() && !meds.some((m) => String(m.name).toLowerCase() === needle) ? q.trim() : '';
  const total = list.length + (typed ? 1 : 0);
  const chosen = meds.find((m) => String(m.name).toLowerCase() === value.trim().toLowerCase());

  const place = () => {
    const r = box.current?.getBoundingClientRect(); if (!r) return;
    const up = window.innerHeight - r.bottom < PANEL_H + 8 && r.top > PANEL_H + 8; // not enough room below: open upwards
    setPos({ left: r.left, top: up ? r.top - 2 : r.bottom + 2, width: Math.max(r.width, 380), up });
  };
  const openList = () => { place(); setQ(''); setHi(Math.max(0, meds.findIndex((m) => m === chosen))); setOpen(true); };
  const close = (focusBack = true) => { setOpen(false); if (focusBack) box.current?.focus(); };
  const pick = (name: string) => { onChange(name); close(); };

  useEffect(() => {
    if (!open) return;
    setTimeout(() => search.current?.focus(), 0);
    const reposition = () => place();
    const outside = (e: MouseEvent) => { const t = e.target as Node; if (!panel.current?.contains(t) && !box.current?.contains(t)) setOpen(false); };
    window.addEventListener('scroll', reposition, true); window.addEventListener('resize', reposition); document.addEventListener('mousedown', outside);
    return () => { window.removeEventListener('scroll', reposition, true); window.removeEventListener('resize', reposition); document.removeEventListener('mousedown', outside); };
  }, [open]);
  // keep the highlighted row in view while moving with the arrow keys
  useEffect(() => { if (open) (listRef.current?.children[hi] as HTMLElement | undefined)?.scrollIntoView({ block: 'nearest' }); }, [hi, open]);

  const onSearchKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setHi((h) => Math.min(h + 1, total - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)); }
    else if (e.key === 'Enter') { e.preventDefault(); if (hi < list.length && list[hi]) pick(String(list[hi].name)); else if (typed) pick(typed); }
    else if (e.key === 'Escape') { e.preventDefault(); close(); }
    else if (e.key === 'Tab') setOpen(false);
  };

  const row = (i: number): React.CSSProperties => ({ display: 'flex', alignItems: 'center', gap: 10, padding: '6px 10px', cursor: 'pointer', borderBottom: '1px solid #eef2f6', background: i === hi ? '#dcebf8' : undefined });
  const dropdown = open && typeof document !== 'undefined' ? createPortal(
    <div ref={panel} data-testid={testId ? `${testId}-list` : undefined}
      style={{ position: 'fixed', left: pos.left, top: pos.top, transform: pos.up ? 'translateY(-100%)' : undefined, width: pos.width, maxWidth: 'calc(100vw - 16px)', background: '#fff', border: '1px solid #8fa8c2', boxShadow: '0 8px 24px rgba(0,0,0,.22)', zIndex: 2147483000, fontSize: 12.5, display: 'flex', flexDirection: 'column', maxHeight: PANEL_H }}>
      <div style={{ padding: 6, borderBottom: '1px solid #dbe3ec', background: '#f3f7fb', display: 'flex', alignItems: 'center', gap: 6 }}>
        <Search size={14} color="#5b6b7c" />
        <input ref={search} value={q} onChange={(e) => { setQ(e.target.value); setHi(0); }} onKeyDown={onSearchKey} placeholder="Search medicine, generic or strength..." autoComplete="off"
          style={{ flex: 1, border: '1px solid #b9c4d1', padding: '5px 8px', fontSize: 12.5, outline: 'none', background: '#fff' }} data-testid={testId ? `${testId}-search` : undefined} />
      </div>
      <div ref={listRef} role="listbox" style={{ overflowY: 'auto', flex: 1 }}>
        {list.map((m, i) => { const sub = medSub(m); const stock = Number(m.stock) || 0; const isSel = m === chosen; return (
          <div key={m.id} role="option" aria-selected={isSel} onMouseDown={(e) => { e.preventDefault(); pick(String(m.name)); }} onMouseEnter={() => setHi(i)} style={row(i)}>
            <span style={{ width: 14, flexShrink: 0, color: '#1b6fb8' }}>{isSel ? <Check size={14} /> : null}</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 600, color: '#1f2d3d' }}>{medTitle(m)}</div>
              {sub && <div className="evs-sub">{sub}</div>}
            </div>
            <span style={{ flexShrink: 0, fontSize: 11, fontWeight: 600, color: stock > 0 ? '#1d7a43' : '#c62828' }}>{stock > 0 ? `Stock ${stock}` : 'Out of stock'}</span>
          </div>); })}
        {typed && (
          <div role="option" aria-selected={false} onMouseDown={(e) => { e.preventDefault(); pick(typed); }} onMouseEnter={() => setHi(list.length)} style={{ ...row(list.length), color: '#c77700' }}>
            <span style={{ width: 14 }} /><div>Use "<b>{typed}</b>" as typed <span className="evs-sub">(not in the Medicine Master)</span></div>
          </div>)}
        {!total && <div style={{ padding: 10, color: '#6b7785' }}>{meds.length ? 'Type a medicine name.' : 'No medicines in the Medicine Master yet. Add them in Pharmacy, or type the name.'}</div>}
      </div>
      <div style={{ padding: '4px 10px', borderTop: '1px solid #dbe3ec', background: '#f8fafc', color: '#6b7785', fontSize: 11 }}>{list.length} of {meds.length} · ↑ ↓ to move · Enter to choose · Esc to close</div>
    </div>, document.body) : null;

  return (
    <>
      <button ref={box} type="button" onClick={() => (open ? close(false) : openList())} data-testid={testId} aria-haspopup="listbox" aria-expanded={open}
        onKeyDown={(e) => { if (!open && (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openList(); } }}
        style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 8, textAlign: 'left', border: `1px solid ${open ? '#1b6fb8' : '#b9c4d1'}`, background: '#fff', padding: '5px 8px', fontSize: 12.5, minHeight: 30, cursor: 'pointer', outline: 'none' }}>
        <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: value ? '#1f2d3d' : '#8a94a0' }}>
          {value ? (chosen ? <><b>{medTitle(chosen)}</b>{medSub(chosen) && <span className="evs-sub"> · {medSub(chosen)}</span>}</> : value) : 'Select medicine'}
        </span>
        {value && <span role="button" aria-label="Clear medicine" title="Clear" onMouseDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); onChange(''); }} style={{ color: '#8a94a0', display: 'inline-flex' }}><X size={14} /></span>}
        <ChevronDown size={15} color="#5b6b7c" style={{ transform: open ? 'rotate(180deg)' : undefined, transition: 'transform .15s' }} />
      </button>
      {dropdown}
    </>
  );
}

export interface Acting { id: string; name: string }

/** Patient band at the top of both forms (eClinic blue info strip). */
function PatientStrip({ db, a, doc }: { db: Db; a: Row; doc: Acting }) {
  const p = patientOf(db, a.patientId);
  return (
    <div className="evs-info" style={{ justifyContent: 'flex-start', gap: 22, margin: '-12px -16px 12px' }}>
      <span><b>{fullName(p) || '-'}</b> · {p?.uhid} · {p?.gender}</span>
      <span>IPD No.: <b>{admissionNoOf(a)}</b></span>
      <span>Ward / Bed: <b>{a.wardName || '-'} · {a.bedNumber}</b></span>
      <span>Assigned Doctor: <b>{staffName(db, a.doctorId) || doc.name || '-'}</b></span>
    </div>
  );
}

/** Doctor dropdown (active doctors in Staff Master); the doctor Reception assigned is marked and comes first. */
function DoctorSelect({ db, value, assignedId, onChange, testId }: { db: Db; value: string; assignedId: string; onChange: (id: string) => void; testId: string }) {
  const docs = doctorsOf(db).slice().sort((x, y) => (x.id === assignedId ? -1 : y.id === assignedId ? 1 : String(x.name).localeCompare(String(y.name))));
  const inList = docs.some((d) => d.id === value);
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} data-testid={testId}>
      <option value="">Select doctor</option>
      {!inList && value && <option value={value}>{staffName(db, value) || value}</option>}
      {docs.map((d) => <option key={d.id} value={d.id}>{d.name}{d.id === assignedId ? ' (assigned)' : ''}{d.specialization ? ` · ${d.specialization}` : ''}</option>)}
    </select>
  );
}

export function RoundModal({ db, admission: a, doc, enteredBy, onClose, onDone }: { db: Db; admission: Row; doc: Acting; enteredBy: string; onClose: () => void; onDone: (m: string) => void }) {
  const [f, setF] = useState({ at: nowLocal(), condition: 'Stable', notes: '', medicines: '', plan: '', nextReview: '' });
  const [docId, setDocId] = useState(doc.id); // filled in with the assigned doctor; can be changed
  const docName = staffName(db, docId);
  const [err, setErr] = useState('');
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  const last = latestRound(db, a.id);
  const save = () => {
    setErr('');
    try { addRound({ admissionId: a.id, ...f }, docId, docName, enteredBy); onDone(`Visit saved for ${admissionNoOf(a)} (${f.condition}) under ${docName}.`); onClose(); }
    catch (e) { setErr(msg(e, 'Could not save the visit')); }
  };
  return (
    <Dialog title="Daily Doctor Round" onClose={onClose} testid="qround-form" width={860}>
      <PatientStrip db={db} a={a} doc={doc} />
      <h3>New Visit {last && <span className="evs-sub" style={{ fontWeight: 400 }}>Last visit: <b>{last.condition}</b> · {dateTimeOf(last.at)}</span>}</h3>
      {err && <p className="evs-note bad" role="alert" style={{ margin: '0 0 10px' }} data-testid="qround-error">{err}</p>}
      <div className="evs-rxform">
        <F label="Doctor" req><DoctorSelect db={db} value={docId} assignedId={String(a.doctorId || '')} onChange={setDocId} testId="qround-doctor" /></F>
        <F label="Visit Date / Time" req><input type="datetime-local" value={f.at} max={nowLocal()} onChange={set('at')} data-testid="qround-at" /></F>
        <F label="Condition Today" req><select value={f.condition} onChange={set('condition')} data-testid="qround-condition">{ROUND_CONDITIONS.map((c) => <option key={c}>{c}</option>)}</select></F><span />
        <F label="Progress Notes" className="span2"><textarea rows={4} value={f.notes} onChange={set('notes')} placeholder="Complaints, examination, vitals, response to treatment" data-testid="qround-notes" /></F>
        <F label="Medicines Given" className="span2"><textarea rows={2} value={f.medicines} onChange={set('medicines')} placeholder="Short note. Use Prescription to send medicines to the pharmacy." data-testid="qround-medicines" /></F>
        <F label="Plan / Advice"><input value={f.plan} onChange={set('plan')} placeholder="Tests, diet, nursing instructions" data-testid="qround-plan" /></F>
        <F label="Next Review"><input type="date" value={f.nextReview} onChange={set('nextReview')} data-testid="qround-next" /></F>
      </div>
      {docName && <p className="evs-sub">Recorded under <b>{docName}</b>{enteredBy && enteredBy !== docName ? `, entered by ${enteredBy}` : ''}.</p>}
      <div className="evs-approve" style={{ justifyContent: 'flex-end' }}>
        <button type="button" className="ecl-ibtn evs-save" style={{ background: '#6b7480' }} onClick={onClose}><span>Cancel</span></button>
        <button type="button" className="ecl-ibtn evs-save" onClick={save} data-testid="qround-save"><Stethoscope size={15} /><span>Save Visit</span></button>
      </div>
    </Dialog>
  );
}

const blankForm = { medicine: '', dose: '1', unit: 'tablet', frequency: '', days: '', durUnit: 'Day', food: '', route: 'Oral', notes: '' };

export function IpdRxModal({ db, admission: a, doc, enteredBy, onClose, onDone }: { db: Db; admission: Row; doc: Acting; enteredBy: string; onClose: () => void; onDone: (m: string) => void }) {
  const [diagnosis, setDiagnosis] = useState(String(a.diagnosis || ''));
  const [docId, setDocId] = useState(doc.id); // prescribing doctor: filled in with the assigned doctor; can be changed
  const docName = staffName(db, docId);
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<IpdRxLine[]>([]);
  const [f, setF] = useState({ ...blankForm });
  const [err, setErr] = useState(''); const [ok, setOk] = useState('');
  const meds = useMemo(() => (db.medicineStock || []).filter((m) => m.status !== 'Inactive').sort((x, y) => String(x.name).localeCompare(String(y.name))), [db.medicineStock]);
  const masterOf = (name: string) => meds.find((m) => String(m.name).toLowerCase() === name.trim().toLowerCase());
  const set = (k: keyof typeof blankForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  const pickMed = (v: string) => setF((x) => {
    const m = masterOf(v); if (!m) return { ...x, medicine: v };
    const hay = `${m.form || ''} ${m.name}`;
    return { ...x, medicine: v, route: routeFor(hay) || x.route, unit: unitFor(hay) || x.unit };
  });
  const fail = (t: string) => { setOk(''); setErr(t); };
  const add = () => {
    setErr('');
    const name = f.medicine.trim();
    if (!name) return fail('Choose the medicine.');
    if (!(Number(f.dose) > 0)) return fail('Enter the dosage.');
    if (!f.frequency) return fail('Choose how often.');
    if (!(Number(f.days) > 0)) return fail('Enter the number of days.');
    if (items.some((l) => l.medicine.toLowerCase() === name.toLowerCase())) return fail(`${name} is already added.`);
    const days = Math.round(Number(f.days) * (DUR.find((d) => d[0] === f.durUnit)?.[1] || 1));
    const perDay = PER_DAY[f.frequency];
    const qty = COUNTABLE.includes(f.unit) && perDay ? Math.ceil(Number(f.dose) * perDay * days) : 1;
    const m = masterOf(name);
    setItems((xs) => [...xs, { medicine: m ? String(m.name) : name, dosage: `${f.dose} ${f.unit}`, route: f.route, frequency: f.frequency, duration: String(days), quantity: String(qty), notes: [f.food, f.notes.trim()].filter(Boolean).join('. ') }]);
    setOk(`${m ? medTitle(m) : name} added.`); setF({ ...blankForm });
  };
  const setQty = (i: number, v: string) => setItems((xs) => xs.map((l, j) => (j === i ? { ...l, quantity: v } : l)));
  const save = () => {
    setErr('');
    try { const { rx } = addIpdPrescription({ admissionId: a.id, diagnosis, notes, lines: items }, docId, enteredBy); onDone(`Prescription ${rx.rxNo} saved under ${docName} and sent to the Pharmacy queue (Pending).`); onClose(); }
    catch (e) { fail(msg(e, 'Could not save the prescription')); }
  };
  const sel = masterOf(f.medicine); const selStock = Number(sel?.stock) || 0;
  return (
    <Dialog title="IPD Prescription" onClose={onClose} testid="qrx-form" width={980}>
      <PatientStrip db={db} a={a} doc={doc} />
      {err && <p className="evs-note bad" role="alert" style={{ margin: '0 0 10px' }} data-testid="qrx-error">{err}</p>}
      {ok && !err && <p className="evs-note ok" role="status" style={{ margin: '0 0 10px' }}>✓ {ok}</p>}

      <div className="evs-rxform">
        <F label="Doctor" req><DoctorSelect db={db} value={docId} assignedId={String(a.doctorId || '')} onChange={setDocId} testId="qrx-doctor" /></F>
        <F label="Diagnosis" req><input value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} placeholder="e.g. Community acquired pneumonia" data-testid="qrx-diagnosis" /></F>
      </div>

      <h3>Prescription Medicine <span className="evs-sub" style={{ fontWeight: 400 }}>{meds.length} medicines in the Medicine Master</span></h3>
      <div className="evs-rxform">
        <F label="Medicine" req className="span2"><MedicinePicker value={f.medicine} meds={meds} onChange={pickMed} testId="qrx-medicine" /></F>
        {f.medicine.trim() && <p className="evs-stock span2">{sel ? <>{medSub(sel) && <>{medSub(sel)} · </>}Pharmacy stock: <b style={{ color: selStock > 0 ? '#1d7a43' : '#b3261e' }}>{selStock > 0 ? selStock : 'Out of stock'}</b>{Number(sel.unitPrice) > 0 && <> · Rs. {sel.unitPrice} each</>}</> : 'Not in the Medicine Master. The pharmacy may mark it unavailable.'}</p>}
        <F label="Dosage" req><span className="flex gap-1.5"><input type="number" min={0} step="0.5" value={f.dose} onChange={set('dose')} style={{ width: 80 }} data-testid="qrx-dose" /><select value={f.unit} onChange={set('unit')} data-testid="qrx-unit">{UNITS.map((u) => <option key={u}>{u}</option>)}</select></span></F>
        <F label="Frequency" req><select value={f.frequency} onChange={set('frequency')} data-testid="qrx-frequency"><option value="">Select</option>{FREQUENCIES.map((x) => <option key={x}>{x}</option>)}</select></F>
        <F label="No. of Days" req><span className="flex gap-1.5"><input type="number" min={1} value={f.days} onChange={set('days')} style={{ width: 80 }} data-testid="qrx-days" /><select value={f.durUnit} onChange={set('durUnit')}>{DUR.map((d) => <option key={d[0]}>{d[0]}</option>)}</select></span></F>
        <F label="Route" req><select value={f.route} onChange={set('route')} data-testid="qrx-route">{IPD_ROUTES.map((r) => <option key={r}>{r}</option>)}</select></F>
        <F label="Food Relation"><select value={f.food} onChange={set('food')} data-testid="qrx-food">{FOOD.map((x) => <option key={x} value={x}>{x || 'Select'}</option>)}</select></F>
        <F label="Instruction"><input value={f.notes} onChange={set('notes')} placeholder="Slow IV over 30 min" data-testid="qrx-note" /></F>
        <div className="span2 flex justify-end">
          <span className="flex gap-1.5">
            <button type="button" className="ecl-ibtn" style={{ width: 36, height: 28 }} onClick={add} title="Add medicine" data-testid="qrx-add"><Plus size={16} /></button>
            <button type="button" className="ecl-ibtn" style={{ width: 36, height: 28 }} onClick={() => { setF({ ...blankForm }); setErr(''); }} title="Clear" data-testid="qrx-clear"><Eraser size={16} /></button>
          </span>
        </div>
      </div>

      <table className="evs-table" data-testid="qrx-lines">
        <thead><tr>{['SN', 'Medicine', 'Dosage', 'Frequency', 'Duration', 'Route', 'Total Qty', ''].map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
        <tbody>
          {items.map((l, i) => { const m = masterOf(l.medicine); return (
            <tr key={i} data-testid="qrx-line">
              <td>{i + 1}</td>
              <td><b>{m ? medTitle(m) : l.medicine}</b>{l.notes && <div className="evs-sub">{l.notes}</div>}</td>
              <td>{l.dosage}</td><td>{l.frequency}</td><td>{l.duration} day(s)</td><td>{l.route}</td>
              <td style={{ width: 90 }}><input type="number" min={1} value={l.quantity} onChange={(e) => setQty(i, e.target.value)} style={{ width: 70 }} data-testid={`qrx-qty-${i}`} /></td>
              <td style={{ width: 34 }}><button type="button" onClick={() => setItems((xs) => xs.filter((_, j) => j !== i))} title="Remove" data-testid={`qrx-del-${i}`}><Trash2 size={14} color="#d32f2f" /></button></td>
            </tr>); })}
          {!items.length && <tr><td colSpan={8} className="evs-none">No medicine added. Fill the form above and press +.</td></tr>}
        </tbody>
      </table>

      <div className="evs-rxform" style={{ marginTop: 12 }}>
        <F label="Nursing / Pharmacy Instructions" className="span2"><textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Start today, monitor BP, stop if rash" data-testid="qrx-notes" /></F>
      </div>

      <div className="evs-approve">
        <span>Signed as <b>{docName || 'the selected doctor'}</b>{enteredBy && enteredBy !== docName ? <> · entered by {enteredBy}</> : null}. Saving sends it to the Pharmacy queue to dispense to the ward.</span>
        <span className="flex gap-2">
          <button type="button" className="ecl-ibtn evs-save" style={{ background: '#6b7480' }} onClick={onClose}><span>Cancel</span></button>
          <button type="button" className="ecl-ibtn evs-save" onClick={save} disabled={!items.length} style={!items.length ? { opacity: 0.6 } : undefined} data-testid="qrx-save"><Save size={15} /><span>Save &amp; Send to Pharmacy ({items.length})</span></button>
        </span>
      </div>
    </Dialog>
  );
}
