"use client";

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { SampleRejectionPage } from '@/features/diagnostics/SamplePages';

function Inner() { const sample = useSearchParams().get('sample') || ''; return <SampleRejectionPage key={sample} sample={sample} />; }
export default function Page() { return <Suspense fallback={<div className="py-16 text-center text-sm text-gray-400">Loading...</div>}><Inner /></Suspense>; }