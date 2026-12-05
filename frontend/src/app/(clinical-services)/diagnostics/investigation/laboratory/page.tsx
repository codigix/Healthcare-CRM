"use client";

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import InvestigationDesk from '@/features/diagnostics/InvestigationDesk';

function Inner() { const stage = useSearchParams().get('stage') || ''; return <InvestigationDesk key={stage} category="Laboratory" stage={stage} />; }
export default function Page() { return <Suspense fallback={<div className="py-16 text-center text-sm text-gray-400">Loading...</div>}><Inner /></Suspense>; }