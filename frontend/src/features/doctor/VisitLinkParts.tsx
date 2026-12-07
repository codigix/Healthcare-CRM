"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import { Download, Eye, FileText, FlaskConical } from 'lucide-react';
import { getDb, useDb, DbError, type Row } from '@/data/db';
import { STEP_NAMES, fileVisitReport, reportOfEncounter, type VisitProgress } from '@/data/visitLink';
import { buildVisitReportPdf } from '@/data/visitReportPdf';
import { downloadPdf, viewPdf } from '@/data/prescriptionPdf';

export const workspaceHref = (v: Pick<VisitProgress, 'enc' | 'next'>) => (v.enc ? `/doctor/consultation/workspace/${v.enc.id}?step=${v.next}` : '');
const msgOf = (e: unknown) => (e instanceof DbError ? e.message : e instanceof Error ? e.message : 'Something went wrong. Please try again.');

/** Five-step progress of a visit (examination, diagnosis, prescription, pharmacy, completed) and the test count. */
export function ProgressStrip({ v, compact }: { v: VisitProgress; compact?: boolean }) {
  const firstOpen = v.done.findIndex((d) => !d);
  return (
    <div data-testid={`progress-${v.appt.id}`}>
      <div className="flex items-center gap-1" title={STEP_NAMES.map((n, i) => `${n}: ${v.done[i] ? 'done' : 'pending'}`).join(' · ')}>
        {STEP_NAMES.map((n, i) => (
          <span key={n} data-step={n} data-state={v.done[i] ? 'done' : i === firstOpen && v.enc ? 'next' : 'todo'} className={`h-2 rounded-full ${compact ? 'w-5' : 'w-7'} ${v.done[i] ? 'bg-[#5fd6d0]' : i === firstOpen && v.enc ? 'bg-amber-400' : 'bg-gray-500/20'}`} />
        ))}
      </div>
      <p className="text-[11px] text-gray-500 mt-1">{!v.enc ? 'Consultation not started' : firstOpen === -1 ? 'All steps done' : v.done[4] ? `Visit completed${!v.done[3] && v.order ? ' · pharmacy pending' : ''}` : `Next: ${STEP_NAMES[firstOpen]}`}</p>
      {v.tests.total > 0 && <p className="text-[11px] mt-0.5 flex items-center gap-1" style={{ color: v.tests.pending ? '#b26a00' : '#0e7a57' }} data-testid={`tests-${v.appt.id}`}><FlaskConical size={11} />{v.tests.ready}/{v.tests.total} test report{v.tests.total === 1 ? '' : 's'} ready</p>}
    </div>
  );
}

/** Make, view and download the medical (visit) report of one consultation. */
export function ReportActions({ encId, by, onMsg, size = 'sm' }: { encId?: string; by: string; onMsg: (m: string, bad?: boolean) => void; size?: 'sm' | 'md' }) {
  const db = useDb(); const [busy, setBusy] = useState(false);
  if (!encId) return null;
  const enc = db.encounters.find((e) => e.id === encId); const doc: Row | undefined = reportOfEncounter(db, encId);
  const make = async () => {
    setBusy(true);
    try { const pdf = await buildVisitReportPdf(getDb(), encId, by); const r = fileVisitReport(encId, pdf, by); onMsg(`Medical report ${enc?.encounterNo || ''} ${doc ? 'updated' : 'made'} and filed in the patient's documents.`); viewPdf(String(r.fileData)); }
    catch (e) { onMsg(msgOf(e), true); } finally { setBusy(false); }
  };
  const pad = size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3 py-1.5 text-sm';
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap" data-testid={`report-${encId}`}>
      {doc && <><button type="button" onClick={() => viewPdf(String(doc.fileData))} className="p-1.5 text-gray-400 hover:text-blue-500" title="View medical report" data-testid={`report-view-${encId}`}><Eye size={15} /></button>
        <button type="button" onClick={() => downloadPdf(String(doc.fileData), String(doc.fileName))} className="p-1.5 text-gray-400 hover:text-emerald-500" title="Download medical report"><Download size={15} /></button></>}
      <button type="button" disabled={busy || !enc?.diagnosisSavedAt} onClick={make} title={enc?.diagnosisSavedAt ? 'Collect the whole visit into one PDF and file it in the patient record' : 'Save the diagnosis first'} className={`${pad} rounded-lg font-medium bg-[#a5f0ec] text-[#0e4f55] disabled:opacity-40 inline-flex items-center gap-1`} data-testid={`report-make-${encId}`}><FileText size={12} />{busy ? 'Making...' : doc ? 'Update report' : 'Medical report'}</button>
    </span>
  );
}

export const ResumeLink = ({ v, label = 'Resume' }: { v: VisitProgress; label?: string }) => (v.enc ? <Link href={workspaceHref(v)} className="inline-flex px-3 py-1.5 rounded-lg text-xs font-medium bg-[#1f3a5f] text-white wn-tab-on" data-testid={`resume-${v.appt.id}`}>{label}</Link> : null);
