import { redirect } from 'next/navigation';

// Older Pharmacy link: the screen now lives at /pharmacy/prescription-queue.
export default function Page() { redirect('/pharmacy/prescription-queue'); }