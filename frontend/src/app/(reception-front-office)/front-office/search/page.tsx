"use client";

import React from 'react';
import { useRouter } from 'next/navigation';
import { useMounted } from '@/features/admin/ui';
import RegisteredPatientSearch from '@/features/reception/RegisteredPatientSearch';

/** Patient Search page: the same eClinic "Registered Patient Search" screen, shown full page. */
export default function PatientSearchPage() {
  const router = useRouter(); const mounted = useMounted();
  if (!mounted) return <div className="py-16 text-center text-sm text-gray-400">Loading...</div>;
  return <RegisteredPatientSearch inline onSelect={(p) => router.push(`/front-office/profile/${p.id}`)} onBook={(p) => router.push(`/front-office/appointments?patient=${p.id}`)} />;
}
