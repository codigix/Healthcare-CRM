import { redirect } from 'next/navigation';

// Older Pharmacy link: the screen now lives at /dashboard/pharmacy.
export default function Page() { redirect('/dashboard/pharmacy'); }