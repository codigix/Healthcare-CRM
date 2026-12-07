"use client";

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import InvestigationDesk from '@/features/diagnostics/InvestigationDesk';

function Inner() { const sp = useSearchParams(); const stage = sp.get('stage') || ''; const q = sp.get('q') || ''; return <InvestigationDesk key={`${stage}|${q}`} category="Laboratory" stage={stage} q={q} />; }
export default function Page() { return <Suspense fallback={<div className="py-16 text-center text-sm text-gray-400">Loading...</div>}><Inner /></Suspense>; }