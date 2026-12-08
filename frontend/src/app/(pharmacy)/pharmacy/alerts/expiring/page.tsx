import { redirect } from 'next/navigation';

// Older Pharmacy link: the screen now lives at /pharmacy/expiry.
export default function Page() { redirect('/pharmacy/expiry'); }