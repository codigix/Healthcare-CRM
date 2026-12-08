import { redirect } from 'next/navigation';

// Older Pharmacy link: the screen now lives at /pharmacy/dispensing.
export default function Page() { redirect('/pharmacy/dispensing'); }