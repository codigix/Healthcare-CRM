"use client";

import MedicineMaster from '@/features/pharmacy/MedicineMaster';

// Edit Medicine opens the standard Edit Medicine form on the Medicine Master.
export default function Page({ params }: { params: { id: string } }) { return <MedicineMaster editId={decodeURIComponent(params.id)} />; }