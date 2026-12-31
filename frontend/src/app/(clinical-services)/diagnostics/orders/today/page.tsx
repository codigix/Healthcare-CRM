"use client";

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import OrdersBoard from '@/features/diagnostics/OrdersBoard';

function Inner() {
  const sp = useSearchParams(); const q = sp.get('q') || ''; const dept = sp.get('dept') || ''; const barcode = sp.get('tab') === 'barcode';
  return <OrdersBoard key={`${dept}|${q}|${barcode}`} view="today" initialQ={q} initialDept={dept} barcode={barcode} />;
}
export default function Page() { return <Suspense fallback={null}><Inner /></Suspense>; }
