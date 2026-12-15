"use client";

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { SampleRejectionPage } from '@/features/diagnostics/SamplePages';

function Inner() { const s = useSearchParams().get('sample') || ''; return <SampleRejectionPage sample={s} />; }

export default function Page() { return <Suspense fallback={null}><Inner /></Suspense>; }
