"use client";
/** "Daily Doctor Rounds" tab of Patient Details: New Visit button + the simple daily visit form + the saved visits (oldest first). */
import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { useDb, DbError, type Row } from '@/data/db';
import { dateTimeOf } from '@/data/receptionActions';
import { fmtDate } from '@/data/actions';
import { ROUND_CONDITIONS, addRound, roundsOf } from '@/data/ipdRounds';

const TONE: Record<string, string> = { Stable: '#1b7fc7', Improving: '#2e9d57', Critical: '#d32f2f', Deteriorating: '#f39a38' };
const nowLocal = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const empty = () => ({ at: nowLocal(), condition: 'Stable', notes: '', medicines: '', plan: '', nextReview: '' });

export default function DailyRounds({ admission, doctorId, doctorName, canAdd, autoOpen = false, enteredBy = '' }: { admission: Row; doctorId: string; doctorName: string; canAdd: boolean; autoOpen?: boolean; enteredBy?: string }) {
  const db = useDb();
  const rounds = roundsOf(db, admission.id);
  const open = admission.status === 'Admitted';
  const [form, setForm] = useState<ReturnType<typeof empty> | null>(autoOpen && canAdd && open ? empty() : null);
  const [err, setErr] = useState(''); const [ok, setOk] = useState('');
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setForm((f) => (f ? { ...f, [k]: e.target.value } : f));
  const save = () => {
    if (!form) return; setErr(''); setOk('');
    try { addRound({ admissionId: admission.id, ...form }, doctorId, doctorName, enteredBy); setForm(null); setOk('Visit saved.'); setTimeout(() => setOk(''), 5000); }
    catch (e) { setErr(e instanceof DbError ? e.message : 'Could not save the visit'); }
  };
  return (
    <div data-testid="daily-rounds">
      <div className="evp-sec"><span>Daily Doctor Rounds · {String(admission.admissionNo || '')} ({rounds.length} visit{rounds.length === 1 ? '' : 's'})</span>
        {canAdd && open && !form && <button type="button" className="evp-act" onClick={() => { setOk(''); setForm(empty()); }} data-testid="rounds-new"><Plus size={13} /> New Visit</button>}</div>
      {ok && <p className="evs-note ok" role="status" data-testid="rounds-ok">✓ {ok}</p>}
      {!canAdd && <p className="evp-sub" style={{ margin: '4px 0 8px' }}>Only the doctor Reception assigned to this admission can add a visit. You can read the saved visits.</p>}
      {canAdd && !open && <p className="evp-sub" style={{ margin: '4px 0 8px' }}>This admission is {String(admission.status).toLowerCase()}. Visits are read only.</p>}
      {form && (
        <div className="evp-card" style={{ marginBottom: 12 }} data-testid="rounds-form">
          <div className="evp-card-h"><span><b>New visit</b> <span className="evp-sub">· {doctorName}</span></span></div>
          {err && <p className="evs-note bad" role="alert" data-testid="rounds-error">{err}</p>}
          <div className="evs-grid2">
            <label className="evs-f"><span>Visit date and time *</span><div><input type="datetime-local" value={form.at} max={nowLocal()} onChange={set('at')} data-testid="rounds-at" /></div></label>
            <label className="evs-f"><span>Condition today *</span><div><select value={form.condition} onChange={set('condition')} data-testid="rounds-condition">{ROUND_CONDITIONS.map((c) => <option key={c}>{c}</option>)}</select></div></label>
          </div>
          <label className="evs-f"><span>Progress / examination notes</span><div><textarea rows={3} value={form.notes} onChange={set('notes')} placeholder="Complaints, examination, vitals, response to treatment" style={{ width: '100%', border: '1px solid #b9c4d1', padding: '4px 8px' }} data-testid="rounds-notes" /></div></label>
          <label className="evs-f"><span>Prescription / medicines</span><div><textarea rows={3} value={form.medicines} onChange={set('medicines')} placeholder="One per line, e.g. Inj. Ceftriaxone 1 g IV twice a day" style={{ width: '100%', border: '1px solid #b9c4d1', padding: '4px 8px' }} data-testid="rounds-medicines" /></div></label>
          <div className="evs-grid2">
            <label className="evs-f"><span>Plan / advice</span><div><input value={form.plan} onChange={set('plan')} placeholder="Tests, diet, nursing instructions" data-testid="rounds-plan" /></div></label>
            <label className="evs-f"><span>Next review</span><div><input type="date" value={form.nextReview} onChange={set('nextReview')} data-testid="rounds-next" /></div></label>
          </div>
          <div className="flex justify-end gap-2" style={{ marginTop: 8 }}>
            <button type="button" className="ecl-ibtn" style={{ padding: '0 14px', height: 28 }} onClick={() => { setForm(null); setErr(''); }}>Cancel</button>
            <button type="button" className="ecl-ibtn evs-save" onClick={save} data-testid="rounds-save"><span>Save Visit</span></button>
          </div>
        </div>
      )}
      <ol className="evp-tl" data-testid="rounds-list">
        {rounds.map((r, i) => (
          <li key={r.id}><span className="evp-dot" style={{ background: TONE[String(r.condition)] || '#9aa4b0' }} />
            <div style={{ flex: 1 }}>
              <p className="evp-tl-t">Visit {i + 1} · <span style={{ color: TONE[String(r.condition)] }}>{r.condition}</span> <span className="evp-sub">· {r.doctorName}{r.enteredBy ? ` (entered by ${r.enteredBy})` : ''} · {dateTimeOf(r.at)}</span></p>
              {r.notes && <p style={{ fontSize: 12.5, whiteSpace: 'pre-wrap' }}>{r.notes}</p>}
              {r.medicines && <p style={{ fontSize: 12.5, whiteSpace: 'pre-wrap' }}><b>Medicines:</b> {r.medicines}</p>}
              {r.plan && <p style={{ fontSize: 12.5 }}><b>Plan:</b> {r.plan}</p>}
              {r.nextReview && <p className="evp-sub">Next review: {fmtDate(r.nextReview)}</p>}
            </div></li>))}
        {!rounds.length && <li className="evp-sub">No doctor visit saved yet for this admission.</li>}
      </ol>
    </div>
  );
}
