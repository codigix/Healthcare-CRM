import { redirect } from 'next/navigation';

// Older Pharmacy link: the screen now lives at /pharmacy/purchase.
export default function Page() { redirect('/pharmacy/purchase'); }