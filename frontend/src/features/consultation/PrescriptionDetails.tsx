"use client";

import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Download, Eye, Printer } from 'lucide-react';
import { useAuthStore } from '@/lib/store';
import { goBack } from '@/lib/goBack';
import { useDataLoading } from '@/data/serverStore';
import { useDb, type Row } from '@/data/db';
import { ageOf, dateTimeOf, fullName, patientOf } from '@/data/receptionActions';
import { downloadPdf, printPdf, viewPdf } from '@/data/prescriptionPdf';
import { useMounted } from '@/features/admin/ui';
import { myDoctorId } from '@/features/doctor/DoctorAppointments';

/** One prescription, read-only, found by its own id: a visit can have several, and a prescription of a ward stay has no visit. */
export default function PrescriptionDetails({ id }: { id: string }) {
  const db = useDb();
  const mounted = useMounted();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  if (!mounted) return <div className="evs"><p className="evs-hint">Loading...</p></div>;
  const mine = myDoctorId(db, user);
  const loading = useDataLoading();
  const rx = db.prescriptions.find((r) => r.id === id && (!mine || r.doctorId === mine)) ?? (loading ? ({ rxNo: ' ', status: '-' } as unknown as Row) : undefined);
  const back = <button type="button" className="ecl-ibtn" onClick={() => goBack(router, '/prescriptions/all')} data-testid="rx-back"><ArrowLeft size={15} /><span>Back</span></button>;
  if (!rx) return <div className="evs" data-testid="rx-missing"><h1 className="evs-h1">Prescription</h1><p className="evs-note bad" role="alert">This prescription was not found, or your login may not see it.</p>{back}</div>;

  const p = patientOf(db, rx.patientId);
  const visit = db.encounters.find((e) => e.id === rx.encounterId);
  const order = db.pharmacyOrders.find((o) => o.prescriptionId === rx.id);
  const items: Row[] = (rx.items || []).filter((m: Row) => m.medicine);
  const lines: Row[] = order?.lines || [];
  const facts: [string, React.ReactNode][] = [
    ['Patient', p ? fullName(p) : 'The patient record no longer exists'], ['Reg No.', p?.uhid], ['Age/Gender', p && `${ageOf(p.dob)}/${p.gender || '-'}`],
    ['Doctor', db.staff.find((s) => s.id === rx.doctorId)?.name || rx.signedBy], ['Date', dateTimeOf(rx.approvedAt || rx.issuedAt || rx.createdAt)],
    ['Written in', visit ? `Visit ${visit.encounterNo}` : rx.source], ['Diagnosis', rx.diagnosis], ['Status', rx.status === 'Generated' ? 'Signed & sent' : rx.status],
    ['Pharmacy', order?.status || 'Not sent'], ['Advice', rx.advice], ['Follow-up', rx.followUpDate], ['Reason for cancelling', rx.cancelReason],
  ];
  return (
    <div className="evs" data-testid="rx-details" data-rx={rx.id}>
      <h1 className="evs-h1">Prescription {rx.rxNo || '(draft)'}</h1>
      <div className="evs-bar">{back}
        <span className="flex items-center gap-2">
          {rx.pdfData && <><button type="button" className="ecl-ibtn" onClick={() => viewPdf(rx.pdfData)}><Eye size={15} /><span>View PDF</span></button><button type="button" className="ecl-ibtn" onClick={() => downloadPdf(rx.pdfData, rx.pdfFileName)}><Download size={15} /><span>Download</span></button><button type="button" className="ecl-ibtn" onClick={() => printPdf(rx.pdfData)}><Printer size={15} /><span>Print</span></button></>}
          {visit && <Link href={`/doctor/consultation/workspace/${visit.id}?step=prescription`} className="ecl-ibtn evs-save" data-testid="rx-open-visit"><span>Open visit</span></Link>}
        </span></div>
      <div style={{ padding: '10px 12px' }}>
        <table className="evs-table" data-testid="rx-facts"><tbody>{facts.filter(([, v]) => v).map(([k, v]) => <tr key={k}><th style={{ width: 170 }}>{k}</th><td>{v}</td></tr>)}</tbody></table>
        <h3 style={{ margin: '14px 0 6px' }}>Medicines</h3>
        <div style={{ overflowX: 'auto' }}><table className="evs-table" data-testid="rx-items"><thead><tr>{['SN', 'Medicine', 'Dosage', 'How often', 'Days', 'Route', 'Food', 'Quantity', 'Dispensed', 'Notes'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{items.map((m, i) => { const l = lines[i]?.medicine === m.medicine ? lines[i] : lines.find((x) => x.medicine === m.medicine); return <tr key={i}><td>{i + 1}</td><td><b>{m.medicine}</b>{m.strength && <div className="evs-sub">{m.strength}</div>}</td><td>{m.dosage || '-'}</td><td>{m.frequency || '-'}</td><td>{m.duration || '-'}</td><td>{m.route || '-'}</td><td>{m.food || '-'}</td><td>{m.quantity || '-'}</td><td>{l ? Number(l.dispensedQty) || 0 : '-'}</td><td>{m.notes || '-'}</td></tr>; })}
            {!items.length && <tr><td colSpan={10} className="evs-none">No medicine in this prescription.</td></tr>}</tbody></table></div>
      </div>
    </div>
  );
}
