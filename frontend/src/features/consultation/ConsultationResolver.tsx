"use client";

import React, { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/lib/store';
import { useDb } from '@/data/db';
import { fullName, patientOf, tokenLabel } from '@/data/receptionActions';
import { isActive } from '@/data/consultation';
import { useMounted } from '@/features/admin/ui';
import { Alert, btnGhost, btnPrimary } from '@/features/reception/parts';
import { myDoctorId } from '@/features/doctor/DoctorAppointments';

const TITLE: Record<string, string> = { exam: 'Patient Examination', diagnosis: 'Diagnosis', prescription: 'Create Prescription', complete: 'Follow-up and completion' };

/** Menu pages such as Patient Examination, Diagnosis and Create Prescription are steps of the active consultation: no patient has to be picked again. */
export default function ConsultationResolver({ step }: { step: 'exam' | 'diagnosis' | 'prescription' | 'complete' }) {
  const db = useDb();
  const mounted = useMounted();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const mine = myDoctorId(db, user);
  const active = db.encounters.filter((e) => isActive(e) && (!mine || e.doctorId === mine)).sort((a, b) => String(b.startedAt).localeCompare(String(a.startedAt)));
  useEffect(() => { if (mounted && active.length === 1) router.replace(`/doctor/consultation/workspace/${active[0].id}?step=${step}`); }, [mounted, active.length]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!mounted) return <div className="py-16 text-center text-sm text-gray-400">Loading...</div>;
  if (active.length === 1) return <div className="py-16 text-center text-sm text-gray-400">Opening the consultation...</div>;
  return (
    <div className="space-y-5 max-w-3xl">
      <div><h1 className="text-2xl font-semibold text-white">{TITLE[step]}</h1><p className="text-sm text-gray-400 mt-1">This step belongs to a consultation. Patient details, vitals and the diagnosis come along automatically.</p></div>
      {active.length === 0 ? (
        <div className="bg-dark-secondary border border-gray-800 rounded-2xl p-8 text-center space-y-3" data-testid="no-active">
          <p className="text-white font-medium">No consultation is in progress.</p>
          <p className="text-sm text-gray-500">Start one from Today's Appointments when reception has checked a patient in. Then every step opens for that patient automatically.</p>
          <Link href="/doctor/appointments/today" className={btnPrimary + ' inline-flex'}>Go to today's appointments</Link>
        </div>
      ) : (
        <div className="space-y-3" data-testid="choose-active"><Alert kind="info">You have {active.length} consultations in progress. Choose one.</Alert>
          {active.map((e) => { const a = db.appointments.find((x) => x.id === e.appointmentId); return (
            <div key={e.id} className="bg-dark-secondary border border-gray-800 rounded-2xl p-4 flex items-center justify-between gap-3"><div><p className="text-white font-medium">{fullName(patientOf(db, e.patientId))}</p><p className="text-xs text-gray-500">{e.encounterNo} · {a ? tokenLabel(a.tokenNo) : ''}</p></div>
              <Link href={`/doctor/consultation/workspace/${e.id}?step=${step}`} className={btnGhost}>Open</Link></div>); })}</div>)}
    </div>
  );
}
