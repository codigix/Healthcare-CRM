import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="evs" data-testid="page-not-found">
      <h1 className="evs-h1">Page not found</h1>
      <p className="evs-note bad">There is no page at this address.</p>
      <Link href="/dashboard" className="ecl-ibtn evs-save" style={{ width: 'fit-content' }}><span>Go to the dashboard</span></Link>
    </div>
  );
}
