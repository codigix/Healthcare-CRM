"use client";

import React, { Suspense } from 'react';
import { useParams } from 'next/navigation';
import ConsultationWorkspace from '@/features/consultation/ConsultationWorkspace';
import { useMounted } from '@/features/admin/ui';

function Inner() {
  const { id } = useParams<{ id: string }>();
  const mounted = useMounted();
  if (!mounted) return <div className="py-16 text-center text-sm text-gray-400">Loading...</div>;
  return <ConsultationWorkspace id={id} />;
}
export default function ConsultationWorkspacePage() { return <Suspense fallback={<div className="py-16 text-center text-sm text-gray-400">Loading...</div>}><Inner /></Suspense>; }