"use client";

import Link from 'next/link';
import { useEffect } from 'react';

/** Shown in the page area when a page crashes; the menu keeps working. */
export default function PageError({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <div className="evs" role="alert" data-testid="page-error">
      <h1 className="evs-h1">This page has a problem</h1>
      <p className="evs-note bad">This page could not be shown. Try again; if it happens again, tell the administrator which page it was.</p>
      <div className="flex gap-2"><button type="button" className="ecl-ibtn evs-save" onClick={reset}><span>Try again</span></button><Link href="/dashboard" className="ecl-ibtn"><span>Go to the dashboard</span></Link></div>
    </div>
  );
}
