"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import { Download, Eye, Pill as PillIcon, Printer, Search } from 'lucide-react';
import { useAuthStore } from '@/lib/store';
import { useDb } from '@/data/db';
import { dateTimeOf, fullName, patientOf } from '@/data/receptionActions';
import { downloadPdf, printPdf, viewPdf } from '@/data/prescriptionPdf';
import { useMounted } from '@/features/admin/ui';
import { Pill } from '@/features/reception/parts';
import { myDoctorId } from '@/features/doctor/DoctorAppointments';

const card = 'bg-dark-secondary border border-gray-800 rounded-2xl';
const tone = (s: string) => (['Dispensed', 'Generated'].includes(s) ? 'Completed' : s === 'Approved' ? 'In consultation' : s === 'Cancelled' ? 'Cancelled' : s === 'None' ? 'Registered' : 'Checked-in');

/** Prescriptions written by the signed-in doctor, with the PDF and the pharmacy status. */
export default function PrescriptionHistory() {
  const db = useDb();
  const mounted = useMounted();
  const user = useAuthStore((s) => s.user);
  const [q, setQ] = useState(''); const [status, setStatus] = useState('');
  if (!mounted) return <div className="py-16 text-center text-sm text-gray-400">Loading...</div>;
  const mine = myDoctorId(db, user);
  const list = db.prescriptions.filter((r) => (!mine || r.doctorId === mine) && (!status || r.status === status) && (!q.trim() || `${fullName(patientOf(db, r.patientId))} ${patientOf(db, r.patientId)?.uhid} ${r.rxNo} ${r.diagnosis}`.toLowerCase().includes(q.trim().toLowerCase())))
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  return (
    <div className="space-y-5">
      <div><h1 className="text-2xl font-semibold text-white flex items-center gap-2"><PillIcon size={24} className="text-blue-500" />Prescription History</h1>
        <p className="text-sm text-gray-400 mt-1">{mine ? 'Prescriptions you have written.' : 'All prescriptions.'} Drafts are resumed from the consultation.</p></div>
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search patient, UHID, Rx no. or diagnosis" className="pl-9 pr-3 py-2 w-80 text-sm" data-testid="rx-search" /></div>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="px-3 py-2 text-sm"><option value="">All statuses</option>{['Draft', 'Approved', 'Generated', 'Cancelled'].map((s) => <option key={s}>{s}</option>)}</select>
        <span className="ml-auto text-xs text-gray-500">{list.length} prescription{list.length === 1 ? '' : 's'}</span>
      </div>
      <div className={`${card} overflow-hidden`}><div className="overflow-x-auto"><table className="w-full text-sm" data-testid="rx-history">
        <thead><tr className="text-left">{['Rx no.', 'Date', 'Patient', 'Diagnosis', 'Medicines', 'Prescription', 'Pharmacy', ''].map((h, i) => <th key={i} className="px-4 py-3">{h}</th>)}</tr></thead>
        <tbody>{list.map((r) => { const o = db.pharmacyOrders.find((x) => x.prescriptionId === r.id); const e = db.encounters.find((x) => x.id === r.encounterId); const st = r.status === 'Issued' ? 'Approved' : r.status; return (
          <tr key={r.id} className="border-b border-gray-800" data-rx={r.id}>
            <td className="px-4 py-3 font-medium text-white whitespace-nowrap">{r.rxNo || 'Draft'}</td><td className="px-4 py-3 whitespace-nowrap">{dateTimeOf(r.approvedAt || r.issuedAt || r.createdAt)}</td>
            <td className="px-4 py-3"><Link href={`/front-office/profile/${r.patientId}`} className="text-white hover:underline">{fullName(patientOf(db, r.patientId))}</Link><span className="block text-xs text-gray-500">{patientOf(db, r.patientId)?.uhid}</span></td>
            <td className="px-4 py-3 min-w-[160px]">{r.diagnosis || '-'}</td><td className="px-4 py-3">{(r.items || []).length}</td>
            <td className="px-4 py-3"><Pill value={tone(st)} label={st} /></td><td className="px-4 py-3"><Pill value={tone(o?.status || 'None')} label={o?.status || 'Not sent'} /></td>
            <td className="px-4 py-3 text-right whitespace-nowrap">{r.pdfData && <><button type="button" onClick={() => viewPdf(r.pdfData)} className="p-1.5 text-gray-400 hover:text-blue-500" title="View PDF"><Eye size={15} /></button><button type="button" onClick={() => downloadPdf(r.pdfData, r.pdfFileName)} className="p-1.5 text-gray-400 hover:text-emerald-500" title="Download PDF"><Download size={15} /></button><button type="button" onClick={() => printPdf(r.pdfData)} className="p-1.5 text-gray-400 hover:text-gray-700" title="Print"><Printer size={15} /></button></>}
              {r.status === 'Draft' && e && <Link href={`/doctor/consultation/workspace/${e.id}?step=prescription`} className="text-xs text-blue-400 underline ml-2">Resume</Link>}</td>
          </tr>); })}
          {!list.length && <tr><td colSpan={8} className="px-4 py-12 text-center text-gray-500">No prescription yet. Write one during a consultation.</td></tr>}</tbody></table></div></div>
    </div>
  );
}
