"use client";

import React, { Suspense } from 'react';
import { useParams } from 'next/navigation';
import NurseVisitScreen from '@/features/consultation/NurseVisitScreen';
import { useMounted } from '@/features/admin/ui';

function Inner() {
  const { id } = useParams<{ id: string }>();
  const mounted = useMounted();
  if (!mounted) return <div className="py-16 text-center text-sm text-gray-400">Loading...</div>;
  return <NurseVisitScreen id={id} />;
}
export default function NurseVisitPage() { return <Suspense fallback={<div className="py-16 text-center text-sm text-gray-400">Loading...</div>}><Inner /></Suspense>; }