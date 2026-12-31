"use client";
import React, { Suspense, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

function Go({ to }: { to: string }) {
  const router = useRouter();
  const sp = useSearchParams();
  const q = sp.get('q');
  useEffect(() => { router.replace(q ? `${to}${to.includes('?') ? '&' : '?'}q=${encodeURIComponent(q)}` : to); }, [router, to, q]);
  return <div className="py-16 text-center text-sm text-gray-400">Opening…</div>;
}

export default function RedirectTo({ to }: { to: string }) {
  return <Suspense fallback={<div className="py-16 text-center text-sm text-gray-400">Opening…</div>}><Go to={to} /></Suspense>;
}
