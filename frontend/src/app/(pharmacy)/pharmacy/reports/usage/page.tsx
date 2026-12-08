import { redirect } from 'next/navigation';

// Older Pharmacy link: the screen now lives at /pharmacy/stock.
export default function Page() { redirect('/pharmacy/stock'); }