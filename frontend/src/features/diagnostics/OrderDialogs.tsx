"use client";

/** The forms opened from Orders Management: set the date and upload the report. */

import React, { useRef, useState } from 'react';
import { CalendarCheck, Upload, X } from 'lucide-react';
import { useDb, type Row } from '@/data/db';
import { ageOf, dateTimeOf, fullName, patientOf, staffName } from '@/data/receptionActions';
import { TEST_PARAMS, scheduleOrder, uploadReportSimple, type ScheduleExtra } from '@/data/labFlow';
import { SPECIMEN } from '@/data/diagnostics';

/** Every saved priority, most urgent first, with its badge colour. */
export const PRIORITY_COLOR: Record<string, string> = { Emergency: '#7f1d1d', STAT: '#d32f2f', Urgent: '#c2570c', Routine: '#5c6b7a' };

function InfoRow({ label, value }: { label: string; value?: string | boolean | null }) {
  if (!value && value !== false) return null;
  return (
    <div style={{ display: 'flex', gap: 6, marginBottom: 3 }}>
      <span style={{ color: '#7a8592', minWidth: 140, flexShrink: 0 }}>{label}:</span>
      <span style={{ fontWeight: 600 }}>{String(value)}</span>
    </div>
  );
}

export function ScheduleDialog({ order, by: initBy, rad, onClose, onDone }: { order: Row; by: string; rad: boolean; onClose: () => void; onDone: (m: string) => void }) {
  const db = useDb();
  const p = patientOf(db, order.patientId);
  const specimen = !rad ? (SPECIMEN[order.testName]?.specimen || order.specimen || 'As per lab') : null;
  const fastingReq = !rad && (order.fasting === 'Yes' || SPECIMEN[order.testName]?.fasting);
  const existingMode = String(order.collectionMode || 'Hospital') as 'Hospital' | 'Home';

  // Saved in UTC, shown and edited in local time
  const saved = order.scheduledAt ? new Date(Date.parse(String(order.scheduledAt)) - new Date().getTimezoneOffset() * 60000).toISOString() : '';
  const [date, setDate] = useState(saved.slice(0, 10));
  const [time, setTime] = useState(saved.slice(11, 16));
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
      scheduleOrder(order.id, `${date}T${time || '00:00'}`, by, extra);
      onDone(`${order.requestNo}: ${rad ? 'Scan' : 'Collection'} date set for ${date} (${mode}). Status: Scheduled.`);
    } catch (e) { setErr(e instanceof Error ? e.message : 'Error'); }
  };

  const reqColor = PRIORITY_COLOR[String(order.priority)] || PRIORITY_COLOR.Routine;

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

export function UploadDialog({ order, by: initBy, rad, onClose, onDone }: { order: Row; by: string; rad: boolean; onClose: () => void; onDone: (m: string) => void }) {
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
            {(rad || !order.collectedAt) && order.scheduledAt && <><br /><b>{rad ? 'Scan' : 'Collection'} date:</b> {dateTimeOf(order.scheduledAt)}</>}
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
