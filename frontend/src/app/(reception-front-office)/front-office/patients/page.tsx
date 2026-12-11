"use client";

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { UserPlus } from 'lucide-react';
import { useMounted } from '@/features/admin/ui';
import { Dialog } from '@/features/ipd/parts';
import RegisteredPatientSearch from '@/features/reception/RegisteredPatientSearch';
import PatientRegistrationPage from '../registration/page';

/** Patient List: the same Registered Patient Search screen and table, with Add New Patient at the top right. */
export default function PatientListPage() {
  const router = useRouter(); const mounted = useMounted();
  const [adding, setAdding] = useState(false);
  if (!mounted) return <div className="py-16 text-center text-sm text-gray-400">Loading...</div>;
  return (
    <div style={{ position: 'relative' }} data-testid="patient-list-page">
      <RegisteredPatientSearch inline onSelect={(p) => router.push(`/front-office/profile/${p.id}`)} onBook={(p) => router.push(`/front-office/appointments?patient=${p.id}`)} />
      <button type="button" onClick={() => setAdding(true)} data-testid="add-new-patient"
        style={{ position: 'absolute', top: 7, right: 14, zIndex: 5, display: 'inline-flex', alignItems: 'center', gap: 6, background: '#0d59a0', color: '#fff', border: '1px solid #fff', borderRadius: 3, padding: '4px 14px', fontSize: 12.5, fontWeight: 600 }}>
        <UserPlus size={14} style={{ color: '#fff' }} /> Add New Patient
      </button>
      {adding && <Dialog title="Add New Patient" onClose={() => setAdding(false)} testid="add-patient-dialog" width={1000}><PatientRegistrationPage /></Dialog>}
    </div>
  );
}
