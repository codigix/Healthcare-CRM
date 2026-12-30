"use client";

/**
 * Simplified Diagnostics Workflow:
 *   1. Set collection / scan date  (doctor's request arrives → schedule)
 *      Laboratory only: the sample is then collected on the Sample Collection page; the report can be uploaded after that.
 *   2. Upload report file           (PDF or image)
 *   3. Send to doctor               (dispatch → visible in doctor's Test Results)
 */

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import { CalendarCheck, Send, Upload, X, Eye, Search, Eraser } from 'lucide-react';
import { useAuthStore } from '@/lib/store';
import { useDb, type Row } from '@/data/db';
import { ageOf, dateTimeOf, fullName, patientOf, staffName } from '@/data/receptionActions';
import { simpleStageOf, scheduleOrder, uploadReportSimple, dispatchSimpleReport, type ScheduleExtra, TEST_PARAMS } from '@/data/labFlow';
import { SPECIMEN, requestNoOf } from '@/data/diagnostics';
import type { Category } from '@/data/diagnostics';
import { useMounted } from '@/features/admin/ui';
import ReportViewer from './ReportViewer';
import { ErBadge } from '@/features/common/ErBadge';
import { NewLabOrderDialog, NewRadiologyOrderDialog } from './InvestigationDesk';

type SimpleStage = ReturnType<typeof simpleStageOf>;

const STAGE_COLOR: Record<SimpleStage, string> = {
  Pending: '#d98a3a',
  Scheduled: '#1e9bea',
  'Sample Collected': '#119c9c',
  'Report Ready': '#7b52c7',
  'Sent to Doctor': '#1d7a43',
  Cancelled: '#9aa3ad',
};
const TABS: [SimpleStage | 'All', string][] = [
  ['Pending', 'PENDING'],
  ['Scheduled', 'SCHEDULED'],
  ['Sample Collected', 'SAMPLE COLLECTED'],
  ['Report Ready', 'REPORT READY'],
  ['Sent to Doctor', 'SENT TO DOCTOR'],
  ['All', 'ALL'],
];

function InfoRow({ label, value }: { label: string; value?: string | boolean | null }) {
  if (!value && value !== false) return null;
  return (
    <div style={{ display: 'flex', gap: 6, marginBottom: 3 }}>
      <span style={{ color: '#7a8592', minWidth: 140, flexShrink: 0 }}>{label}:</span>
      <span style={{ fontWeight: 600 }}>{String(value)}</span>
    </div>
  );
}

function ScheduleDialog({ order, by: initBy, rad, onClose, onDone }: { order: Row; by: string; rad: boolean; onClose: () => void; onDone: (m: string) => void }) {
  const db = useDb();
  const p = patientOf(db, order.patientId);
  const specimen = !rad ? (SPECIMEN[order.testName]?.specimen || order.specimen || 'As per lab') : null;
  const fastingReq = !rad && (order.fasting === 'Yes' || SPECIMEN[order.testName]?.fasting);
  const existingMode = String(order.collectionMode || 'Hospital') as 'Hospital' | 'Home';

  const [date, setDate] = useState(order.scheduledAt ? String(order.scheduledAt).slice(0, 10) : '');
  const existingTime = order.scheduledAt ? String(order.scheduledAt).slice(11, 16) : '';
  const [time, setTime] = useState(existingTime);
  const [by, setBy] = useState(initBy);
  const [mode, setMode] = useState<'Hospital' | 'Home'>(existingMode);
  const [homeAddress, setHomeAddress] = useState(String(order.homeAddress || ''));
  const [homePhone, setHomePhone] = useState(String(order.homePhone || p?.phone || ''));
  const [schedulerNotes, setSchedulerNotes] = useState(String(order.schedulerNotes || ''));
  const [err, setErr] = useState('');

  const save = () => {
    setErr('');
    if (!date) return setErr(`Enter the ${rad ? 'scan' : 'collection'} date`);
    if (!by.trim()) return setErr('Enter your name');
    if (mode === 'Home' && !homeAddress.trim()) return setErr('Enter the home address for collection');
    try {
      const extra: ScheduleExtra = { collectionMode: mode, homeAddress: homeAddress.trim(), homePhone: homePhone.trim(), schedulerNotes: schedulerNotes.trim() };
      const dateTime = time ? `${date}T${time}` : date;
      scheduleOrder(order.id, dateTime, by, extra);
      onDone(`${order.requestNo}: ${rad ? 'Scan' : 'Collection'} date set for ${date} (${mode}). Status: Scheduled.`);
    } catch (e) { setErr(e instanceof Error ? e.message : 'Error'); }
  };

  const reqColor = order.priority === 'STAT' ? '#c62828' : order.priority === 'Urgent' ? '#d98a3a' : '#1d7a43';

  return (
    <div className="fixed inset-0 z-[95] flex items-start justify-center bg-black/40 p-4 pt-10 overflow-auto" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-label="Set Date" className="ecl ecl-opv" style={{ width: 640 }} data-testid="diag-schedule-dlg">
        <div className="ecl-rps-head" style={{ background: '#0d3b6e' }}>
          <h2 style={{ fontSize: 14, color: '#fff' }}>
            {rad ? 'Set Scan Date' : 'Set Collection Date'} — <b>{order.requestNo}</b>
            <span style={{ marginLeft: 10, background: reqColor, color: '#fff', borderRadius: 4, padding: '1px 7px', fontSize: 11 }}>{order.priority || 'Routine'}</span>
          </h2>
          <button type="button" onClick={onClose} className="ecl-rps-close" aria-label="Close" style={{ color: '#fff', opacity: 0.8 }}><X size={14} strokeWidth={3} /></button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 0, fontSize: 12.5 }}>
          {/* LEFT: doctor's request details (read-only) */}
          <div style={{ padding: '12px 14px', borderRight: '1px solid #e3eaf2', background: '#f8fafc' }}>
            <div style={{ fontWeight: 700, fontSize: 11, textTransform: 'uppercase', color: '#7a8592', letterSpacing: 0.5, marginBottom: 8 }}>Doctor&apos;s Request</div>

            {/* Patient */}
            <div style={{ background: '#fff', border: '1px solid #cfd8e3', borderRadius: 6, padding: '8px 10px', marginBottom: 8 }}>
              <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 2 }}>{fullName(p)}</div>
              <div style={{ color: '#5a6473', fontSize: 11.5 }}>{p?.uhid} · {p ? ageOf(p.dob) : ''} / {p?.gender}</div>
              {(p as any)?.phone && <div style={{ color: '#5a6473', fontSize: 11.5 }}>Phone: {(p as any).phone}</div>}
            </div>

            {/* Test details */}
            <div style={{ background: '#fff', border: '1px solid #cfd8e3', borderRadius: 6, padding: '8px 10px', marginBottom: 8 }}>
              <div style={{ fontWeight: 700, marginBottom: 4 }}>{order.testName}</div>
              {!rad && specimen && <InfoRow label="Specimen required" value={specimen} />}
              {!rad && fastingReq && (
                <div style={{ background: '#fff3cd', border: '1px solid #f0c040', borderRadius: 4, padding: '3px 8px', fontSize: 11.5, marginBottom: 4, fontWeight: 600, color: '#7a4f00' }}>
                  ⚠ Fasting required — patient must fast before collection
                </div>
              )}
              {rad && order.bodyPart && <InfoRow label="Body part / region" value={order.bodyPart} />}
              {rad && order.laterality && order.laterality !== 'Not applicable' && <InfoRow label="Laterality" value={order.laterality} />}
              {rad && order.contrast && <InfoRow label="Contrast" value={order.contrast} />}
              {rad && order.numImages && <InfoRow label="Images expected" value={String(order.numImages)} />}
              {rad && order.machineRoom && <InfoRow label="Machine / room" value={String(order.machineRoom)} />}
              {/* Lab: show sub-parameters for this test */}
              {!rad && TEST_PARAMS[order.testName] && (
                <div style={{ marginTop: 6 }}>
                  <div style={{ fontSize: 11, fontWeight: 600, color: '#7a8592', textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 3 }}>Parameters measured</div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '2px 6px' }}>
                    {TEST_PARAMS[order.testName].map((p) => (
                      <span key={p.name} style={{ fontSize: 11, background: '#e8f2fd', border: '1px solid #b3d1f0', borderRadius: 3, padding: '1px 6px', color: '#1b4f7a' }}>
                        {p.name}{p.unit ? ` (${p.unit})` : ''}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Clinical info */}
            <div style={{ background: '#fff', border: '1px solid #cfd8e3', borderRadius: 6, padding: '8px 10px', marginBottom: 8 }}>
              <div style={{ fontWeight: 700, fontSize: 11, textTransform: 'uppercase', color: '#7a8592', letterSpacing: 0.5, marginBottom: 4 }}>Clinical Details</div>
              <InfoRow label="Requesting doctor" value={staffName(db, order.doctorId)} />
              {order.collectionPoint && order.collectionPoint !== 'OPD lab' && <InfoRow label="Collection point" value={String(order.collectionPoint)} />}
              {String(order.wardBed || '').trim() && <InfoRow label="Ward / Bed" value={String(order.wardBed)} />}
              {String(order.patientContact || '').trim() && <InfoRow label="Patient contact" value={String(order.patientContact)} />}
              {String(order.requiredByTime || '').trim() && <InfoRow label="Required by time" value={String(order.requiredByTime)} />}
              <InfoRow label="Clinical history" value={String(order.clinicalHistory || order.clinicalInfo || '')} />
              <InfoRow label="Provisional diagnosis" value={String(order.provisionalDiagnosis || '')} />
              {String(order.relevantMedication || '').trim() && <InfoRow label="Current medication" value={String(order.relevantMedication)} />}
              {String(order.notes || '').trim() && <InfoRow label="Doctor's notes" value={String(order.notes)} />}
              {rad && order.pregnant && order.pregnant !== 'Not applicable' && <InfoRow label="Pregnancy status" value={String(order.pregnant)} />}
              {rad && order.allergy && <InfoRow label="Allergy / reaction" value={String(order.allergy)} />}
              {rad && order.implants && <InfoRow label="Implants / devices" value={String(order.implants)} />}
              {rad && String(order.positioningNotes || '').trim() && <InfoRow label="Positioning / protocol" value={String(order.positioningNotes)} />}
            </div>
          </div>

          {/* RIGHT: scheduling form */}
          <div style={{ padding: '12px 14px' }}>
            <div style={{ fontWeight: 700, fontSize: 11, textTransform: 'uppercase', color: '#7a8592', letterSpacing: 0.5, marginBottom: 8 }}>Schedule Details</div>

            {err && <p className="evs-note bad" role="alert" style={{ marginBottom: 8 }}>{err}</p>}

            {/* Collection mode */}
            {!rad && (
              <div style={{ marginBottom: 10 }}>
                <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 5 }}>Collection location <span style={{ color: '#c62828' }}>*</span></div>
                <div style={{ display: 'flex', gap: 8 }}>
                  {(['Hospital', 'Home'] as const).map((m) => (
                    <button key={m} type="button"
                      onClick={() => setMode(m)}
                      style={{ flex: 1, padding: '8px', borderRadius: 6, border: `2px solid ${mode === m ? '#0d3b6e' : '#cfd8e3'}`, background: mode === m ? '#e8f0fb' : '#f8fafc', fontWeight: mode === m ? 700 : 400, fontSize: 12, cursor: 'pointer' }}>
                      {m === 'Hospital' ? '🏥 Hospital / OPD Lab' : '🏠 Home Collection'}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Home address fields */}
            {!rad && mode === 'Home' && (
              <div style={{ background: '#fff8e1', border: '1px solid #f0c040', borderRadius: 6, padding: '8px 10px', marginBottom: 10 }}>
                <label className="evs-f" style={{ display: 'block', marginBottom: 6 }}>
                  <span>Patient address <span style={{ color: '#c62828' }}>*</span></span>
                  <div><textarea value={homeAddress} onChange={(e) => setHomeAddress(e.target.value)} rows={2} style={{ width: '100%', fontSize: 12 }} placeholder="Full home address for collector" data-testid="diag-home-address" /></div>
                </label>
                <label className="evs-f" style={{ display: 'block' }}>
                  <span>Contact phone</span>
                  <div><input value={homePhone} onChange={(e) => setHomePhone(e.target.value)} style={{ width: '100%' }} placeholder="Mobile number" data-testid="diag-home-phone" /></div>
                </label>
              </div>
            )}

            {/* Date + Time */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 8 }}>
              <label className="evs-f" style={{ display: 'block' }}>
                <span>{rad ? 'Scan date' : mode === 'Home' ? 'Home collection date' : 'Collection date'} <span style={{ color: '#c62828' }}>*</span></span>
                <div><input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={{ width: '100%' }} data-testid="diag-schedule-date" /></div>
              </label>
              <label className="evs-f" style={{ display: 'block' }}>
                <span>{rad ? 'Scan time' : 'Collection time'}</span>
                <div><input type="time" value={time} onChange={(e) => setTime(e.target.value)} style={{ width: '100%' }} data-testid="diag-schedule-time" /></div>
              </label>
            </div>

            {/* Collector name */}
            <label className="evs-f" style={{ display: 'block', marginBottom: 8 }}>
              <span>{rad ? 'Radiographer / technician' : 'Collector name'} <span style={{ color: '#c62828' }}>*</span></span>
              <div><input value={by} onChange={(e) => setBy(e.target.value)} style={{ width: '100%' }} data-testid="diag-schedule-by" /></div>
            </label>

            {/* Internal notes */}
            <label className="evs-f" style={{ display: 'block', marginBottom: 12 }}>
              <span>Instructions / notes</span>
              <div><textarea value={schedulerNotes} onChange={(e) => setSchedulerNotes(e.target.value)} rows={2} style={{ width: '100%', fontSize: 12 }} placeholder="Any instructions for the patient or collector…" data-testid="diag-schedule-notes" /></div>
            </label>

            <div className="flex justify-end gap-2">
              <button type="button" className="inv-act" onClick={onClose}>Cancel</button>
              <button type="button" className="inv-top" onClick={save} data-testid="diag-schedule-save">
                <CalendarCheck size={13} style={{ display: 'inline', marginRight: 4 }} />
                {rad ? 'Set scan date' : mode === 'Home' ? 'Schedule home collection' : 'Set collection date'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function UploadDialog({ order, by: initBy, rad, onClose, onDone }: { order: Row; by: string; rad: boolean; onClose: () => void; onDone: (m: string) => void }) {
  const db = useDb();
  const p = patientOf(db, order.patientId);
  const [by, setBy] = useState(initBy);
  const [file, setFile] = useState<{ name: string; data: string } | null>(null);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.size > 10 * 1024 * 1024) { setErr('File too large (max 10 MB)'); return; }
    setLoading(true);
    const reader = new FileReader();
    reader.onload = () => { setFile({ name: f.name, data: String(reader.result) }); setLoading(false); setErr(''); };
    reader.onerror = () => { setErr('Could not read file'); setLoading(false); };
    reader.readAsDataURL(f);
  };

  const save = () => {
    setErr('');
    if (!file) return setErr('Choose a report file first');
    if (!by.trim()) return setErr('Enter your name');
    try {
      uploadReportSimple(order.id, file.data, file.name, by);
      onDone(`${order.requestNo}: Report uploaded (${file.name}). Click "Send to Doctor" to dispatch it.`);
    } catch (e) { setErr(e instanceof Error ? e.message : 'Error'); }
  };

  return (
    <div className="fixed inset-0 z-[95] flex items-start justify-center bg-black/40 p-4 pt-16 overflow-auto" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-label="Upload Report" className="ecl ecl-opv" style={{ width: 500 }} data-testid="diag-upload-dlg">
        <div className="ecl-rps-head">
          <h2 style={{ fontSize: 14 }}>Upload Report — {order.requestNo}</h2>
          <button type="button" onClick={onClose} className="ecl-rps-close" aria-label="Close"><X size={14} strokeWidth={3} /></button>
        </div>
        <div style={{ padding: '12px 16px 16px', fontSize: 12.5 }}>
          <div className="evs-note" style={{ marginBottom: 10 }}>
            <b>{fullName(p)}</b> · {p?.uhid}<br />
            <b>Test:</b> {order.testName}
            {!rad && <><br /><b>LAB No.:</b> {order.requestNo}{order.sampleId && <> · <b>Sample ID:</b> {order.sampleId}</>}</>}
            {!rad && order.collectedAt && <><br /><b>Collected:</b> {dateTimeOf(order.collectedAt)}{order.collectedBy ? ` by ${order.collectedBy}` : ''}</>}
            {(rad || !order.collectedAt) && order.scheduledAt && <><br /><b>{rad ? 'Scan' : 'Collection'} date:</b> {String(order.scheduledAt).slice(0, 10)}</>}
          </div>
          {err && <p className="evs-note bad" role="alert">{err}</p>}

          <div style={{ border: '2px dashed #b9c4d1', borderRadius: 6, padding: '16px 12px', textAlign: 'center', marginBottom: 10, background: file ? '#f0faf3' : '#fafbfc' }}>
            {file ? (
              <div>
                <b style={{ color: '#1d7a43' }}>✓ {file.name}</b>
                <button type="button" className="inv-act" style={{ marginLeft: 10 }} onClick={() => setFile(null)}>Remove</button>
              </div>
            ) : (
              <div>
                <p className="evs-sub" style={{ marginBottom: 6 }}>PDF, JPG or PNG report file</p>
                <button type="button" className="inv-top" onClick={() => fileRef.current?.click()} disabled={loading}>
                  <Upload size={13} style={{ display: 'inline', marginRight: 4 }} />
                  {loading ? 'Reading file…' : 'Choose file'}
                </button>
              </div>
            )}
          </div>
          <input ref={fileRef} type="file" accept=".pdf,.jpg,.jpeg,.png,.gif,.tif,.tiff" style={{ display: 'none' }} onChange={pick} data-testid="diag-file-input" />

          <label className="evs-f" style={{ display: 'block', marginBottom: 10 }}>
            <span>Your name <span style={{ color: '#c62828' }}>*</span></span>
            <div><input value={by} onChange={(e) => setBy(e.target.value)} style={{ width: '100%' }} data-testid="diag-upload-by" /></div>
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" className="inv-act" onClick={onClose}>Cancel</button>
            <button type="button" className="inv-top" onClick={save} disabled={!file || loading} data-testid="diag-upload-save">
              <Upload size={13} style={{ display: 'inline', marginRight: 4 }} />
              Upload report
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function SimpleDiagnosticsPage({ category, initialQ = '' }: { category: Category; initialQ?: string }) {
  const db = useDb();
  const mounted = useMounted();
  const user = useAuthStore((s) => s.user);
  const by = user?.name || (category === 'Radiology' ? 'Radiographer' : 'Lab Technician');

  const [tab, setTab] = useState<SimpleStage | 'All'>(initialQ ? 'All' : 'Pending');
  const [q, setQ] = useState(initialQ);
  const [flash, setFlash] = useState<{ k: 'ok' | 'bad'; t: string } | null>(null);
  React.useEffect(() => { if (flash?.k !== 'ok') return; const t = setTimeout(() => setFlash(null), 6000); return () => clearTimeout(t); }, [flash]);
  const [schedule, setSchedule] = useState<Row | null>(null);
  const [upload, setUpload] = useState<Row | null>(null);
  const [viewing, setViewing] = useState<Row | null>(null);
  const [newOrder, setNewOrder] = useState(false);

  const rad = category === 'Radiology';

  if (!mounted) return <div className="py-16 text-center text-sm text-gray-400">Loading…</div>;

  const orders = db.diagnosticOrders.filter((o) => o.category === category && o.status !== 'Cancelled').map((o) => (o.requestNo ? o : { ...o, requestNo: requestNoOf(o) }));
  const needle = q.trim().toLowerCase();
  const matchQ = (o: Row) => { if (!needle) return true; const p = patientOf(db, o.patientId); return [String(o.requestNo), fullName(p), String(p?.uhid || ''), String(o.testName || '')].some((v) => v.toLowerCase().includes(needle)); };
  const base = orders.filter(matchQ);
  const inTab = (o: Row) => tab === 'All' || simpleStageOf(o) === tab;
  const list = base.filter(inTab).sort((a, b) => String(b.orderedAt || b.createdAt).localeCompare(String(a.orderedAt || a.createdAt)));

  const count = (t: SimpleStage | 'All') => base.filter((o) => t === 'All' || simpleStageOf(o) === t).length;

  const dispatchOne = (o: Row) => {
    setFlash(null);
    try {
      dispatchSimpleReport(o.id, by);
      setFlash({ k: 'ok', t: `${o.requestNo}: Report sent to doctor. It is now visible in Test Results.` });
    } catch (e) { setFlash({ k: 'bad', t: e instanceof Error ? e.message : 'Error' }); }
  };

  const pdfOf = (o: Row) => String(o.finalFileData || o.fileData || '');
  const pdfName = (o: Row) => String(o.finalFileName || o.fileName || `${o.requestNo}-report.pdf`);

  return (
    <div className="evd" data-testid={`diag-simple-${category.toLowerCase()}`}>
      <h1 className="evs-h1">{category} Requests</h1>
      <div className="evd-info" style={{ background: '#0d3b6e', color: '#fff', padding: '8px 14px', fontSize: 12.5, fontWeight: 700, marginBottom: 0, display: 'flex', alignItems: 'center', gap: 24 }}>
        <span style={{ marginRight: 'auto' }}>{category} · Simplified Workflow</span>
        <span style={{ borderLeft: '4px solid #d98a3a', paddingLeft: 8 }}>Pending: <b>{count('Pending')}</b></span>
        <span style={{ borderLeft: '4px solid #1e9bea', paddingLeft: 8 }}>Scheduled: <b>{count('Scheduled')}</b></span>
        {!rad && <span style={{ borderLeft: '4px solid #119c9c', paddingLeft: 8 }}>Sample Collected: <b>{count('Sample Collected')}</b></span>}
        <span style={{ borderLeft: '4px solid #7b52c7', paddingLeft: 8 }}>Report Ready: <b>{count('Report Ready')}</b></span>
        <span style={{ borderLeft: '4px solid #1d7a43', paddingLeft: 8 }}>Sent to Doctor: <b>{count('Sent to Doctor')}</b></span>
      </div>

      {/* workflow steps banner */}
      <div style={{ display: 'flex', gap: 0, background: '#f0f4f8', borderBottom: '1px solid #cfd8e3', padding: '8px 14px', fontSize: 11.5, alignItems: 'center' }}>
        {[
          { label: 'Doctor sends request', sub: 'appears as Pending' },
          { label: `Set ${rad ? 'scan' : 'collection'} date`, sub: 'becomes Scheduled' },
          ...(rad ? [] : [{ label: 'Collect sample', sub: 'on the Sample Collection page' }]),
          { label: 'Upload report', sub: 'becomes Report Ready' },
          { label: 'Send to doctor', sub: 'appears in Test Results' },
        ].map((s, i, all) => (
          <React.Fragment key={s.label}>
            <div style={{ textAlign: 'center', padding: '0 10px' }}>
              <div style={{ width: 24, height: 24, borderRadius: 12, background: '#0d3b6e', color: '#fff', fontWeight: 700, fontSize: 12, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: 2 }}>{i + 1}</div>
              <div style={{ fontWeight: 600 }}>{s.label}</div>
              <div style={{ color: '#7a8592' }}>{s.sub}</div>
            </div>
            {i < all.length - 1 && <div style={{ flex: 1, height: 2, background: '#cfd8e3', minWidth: 20 }} />}
          </React.Fragment>
        ))}
      </div>

      {/* tabs */}
      <div style={{ display: 'flex', borderBottom: '2px solid #cfd8e3', background: '#f8fafc' }}>
        {TABS.filter(([k]) => !rad || k !== 'Sample Collected').map(([k, l]) => (
          <button key={k} type="button" onClick={() => setTab(k)}
            style={{ padding: '8px 16px', fontSize: 12, fontWeight: tab === k ? 700 : 400, color: tab === k ? '#0d3b6e' : '#7a8592', borderBottom: tab === k ? '3px solid #0d3b6e' : '3px solid transparent', background: 'none', marginBottom: -2 }}>
            {l} ({count(k)})
          </button>
        ))}
        <div style={{ flex: 1 }} />
        <div style={{ display: 'flex', alignItems: 'center', padding: '0 6px' }}>
          <button type="button" className="inv-top" style={{ height: 28, fontSize: 12 }} onClick={() => { setFlash(null); setNewOrder(true); }} data-testid={rad ? 'new-rad-order' : 'new-lab-order'}>+ New {rad ? 'Radiology' : 'Lab'} Order</button>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '0 10px' }}>
          <Search size={13} style={{ color: '#7a8592' }} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search request no., patient, test…" style={{ width: 240, fontSize: 12 }} data-testid="diag-simple-q" />
          {q && <button type="button" onClick={() => setQ('')}><Eraser size={13} style={{ color: '#7a8592' }} /></button>}
        </div>
      </div>

      {flash && flash.k === 'bad' && <p className="evs-note bad" role="alert" style={{ margin: '8px 12px 0' }}>{flash.t}</p>}
      {flash && flash.k === 'ok' && <div className="fixed top-20 right-6 z-[1000] max-w-md px-4 py-3 rounded-lg text-sm border shadow-xl bg-emerald-50 border-emerald-300 text-emerald-800" role="status" data-testid="diag-toast">✓ {flash.t} <button onClick={() => setFlash(null)} className="ml-2 underline text-xs">Dismiss</button></div>}

      <div style={{ overflowX: 'auto', padding: '8px 12px 14px' }}>
        <table className="evs-table" data-testid="diag-simple-table">
          <thead>
            <tr>
              {['Request No.', 'Patient', rad ? 'Scan / Study' : 'Test', 'Requesting Doctor', 'Priority', 'Requested On', rad ? 'Scan Date' : 'Collection Date', 'Status', 'Action'].map((h) => <th key={h}>{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {list.map((o) => {
              const p = patientOf(db, o.patientId);
              const stage = simpleStageOf(o);
              return (
                <tr key={o.id} data-stage={stage}>
                  <td><b>{o.requestNo}</b></td>
                  <td>
                    <Link href={`/front-office/profile/${o.patientId}`} className="evd-link" style={{ fontWeight: 600 }}>{fullName(p)}</Link><ErBadge db={db} patientId={o.patientId} block={false} />
                    <div className="evs-sub">{p?.uhid} · {p ? ageOf(p.dob) : ''} / {p?.gender}</div>
                  </td>
                  <td>
                    <b>{o.testName}</b>
                    {o.bodyPart && <div className="evs-sub">{o.bodyPart}{o.laterality && o.laterality !== 'Not applicable' ? ` · ${o.laterality}` : ''}</div>}
                    {o.clinicalInfo && <div className="evs-sub" style={{ maxWidth: 200 }}>{String(o.clinicalInfo).slice(0, 60)}</div>}
                  </td>
                  <td>{staffName(db, o.doctorId) || '-'}</td>
                  <td>{o.priority === 'STAT' ? <b style={{ color: '#c62828' }}>STAT</b> : o.priority || 'Routine'}</td>
                  <td style={{ whiteSpace: 'nowrap', fontSize: 11 }}>{dateTimeOf(o.orderedAt || o.createdAt)}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    {o.scheduledAt ? <b>{String(o.scheduledAt).slice(0, 10)}{String(o.scheduledAt).length > 10 && String(o.scheduledAt).slice(11, 16) ? <span style={{ color: '#5a6473', fontWeight: 400 }}> {String(o.scheduledAt).slice(11, 16)}</span> : ''}</b> : <span className="evs-sub">Not set</span>}
                    {!rad && o.sampleId && <div className="evs-sub" data-testid={`diag-sample-${o.id}`}>{o.sampleId}<br />collected {dateTimeOf(o.collectedAt)}</div>}
                  </td>
                  <td><b style={{ color: STAGE_COLOR[stage] }}>{stage}</b></td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <span className="inline-flex flex-wrap items-center gap-1.5">
                      {stage === 'Pending' && (
                        <button type="button" className="inv-top" style={{ height: 26, fontSize: 11.5 }} onClick={() => { setFlash(null); setSchedule(o); }} data-testid={`diag-schedule-${o.id}`}>
                          <CalendarCheck size={12} style={{ display: 'inline', marginRight: 3 }} />Set date
                        </button>
                      )}
                      {stage === 'Scheduled' && (
                          <button type="button" className="inv-act" style={{ height: 26, fontSize: 11.5 }} onClick={() => { setFlash(null); setSchedule(o); }}>
                            <CalendarCheck size={12} style={{ display: 'inline', marginRight: 3 }} />Edit date
                          </button>
                      )}
                      {stage === (rad ? 'Scheduled' : 'Sample Collected') && (
                          <button type="button" className="inv-top" style={{ height: 26, fontSize: 11.5, background: '#7b52c7', borderColor: '#7b52c7' }} onClick={() => { setFlash(null); setUpload(o); }} data-testid={`diag-upload-${o.id}`}>
                            <Upload size={12} style={{ display: 'inline', marginRight: 3 }} />Upload report
                          </button>
                      )}
                      {stage === 'Report Ready' && (
                        <>
                          <button type="button" className="inv-act" style={{ height: 26, fontSize: 11.5 }} onClick={() => setViewing(o)} data-testid={`diag-view-${o.id}`}>
                            <Eye size={12} style={{ display: 'inline', marginRight: 3 }} />View
                          </button>
                          <button type="button" className="inv-top" style={{ height: 26, fontSize: 11.5, background: '#1d7a43', borderColor: '#1d7a43' }} onClick={() => dispatchOne(o)} data-testid={`diag-dispatch-${o.id}`}>
                            <Send size={12} style={{ display: 'inline', marginRight: 3 }} />Send to doctor
                          </button>
                        </>
                      )}
                      {stage === 'Sent to Doctor' && pdfOf(o).startsWith('data:') && (
                        <button type="button" className="inv-act" style={{ height: 26, fontSize: 11.5 }} onClick={() => setViewing(o)}>
                          <Eye size={12} style={{ display: 'inline', marginRight: 3 }} />View report
                        </button>
                      )}
                      {stage === 'Sent to Doctor' && (
                        <span className="evs-sub" style={{ fontSize: 11 }}>Sent {String(o.reportDispatchedAt || '').slice(0, 10)}</span>
                      )}
                    </span>
                  </td>
                </tr>
              );
            })}
            {!list.length && (
              <tr><td colSpan={9} className="evs-none">
                {orders.length ? `No ${category.toLowerCase()} request${tab !== 'All' ? ` in "${tab}" stage` : ''}${q ? ` matching "${q}"` : ''}.` : `No ${category.toLowerCase()} request received yet. The doctor's Lab / Radiology orders appear here.`}
              </td></tr>
            )}
          </tbody>
        </table>
      </div>

      {newOrder && (rad
        ? <NewRadiologyOrderDialog by={by} onClose={() => setNewOrder(false)} onDone={(no) => { setNewOrder(false); setTab('Pending'); setQ(''); setFlash({ k: 'ok', t: `Order ${no} created. It is in Pending: set the scan date next.` }); }} />
        : <NewLabOrderDialog by={by} onClose={() => setNewOrder(false)} onDone={(no) => { setNewOrder(false); setTab('Pending'); setQ(''); setFlash({ k: 'ok', t: `Order ${no} created. It is in Pending: set the collection date next.` }); }} />)}
      {schedule && <ScheduleDialog order={schedule} by={by} rad={rad} onClose={() => setSchedule(null)} onDone={(m) => { setSchedule(null); setFlash({ k: 'ok', t: m }); }} />}
      {upload && <UploadDialog order={upload} by={by} rad={rad} onClose={() => setUpload(null)} onDone={(m) => { setUpload(null); setFlash({ k: 'ok', t: m }); }} />}
      {viewing && pdfOf(viewing).startsWith('data:') && (
        <ReportViewer dataUrl={pdfOf(viewing)} fileName={pdfName(viewing)} title={`${viewing.requestNo} · ${viewing.testName} · ${fullName(patientOf(db, viewing.patientId))}`} onClose={() => setViewing(null)} onPrinted={() => {}} />
      )}
    </div>
  );
}
