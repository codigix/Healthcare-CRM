"use client";

import { useParams } from 'next/navigation';
import PrescriptionDetails from '@/features/consultation/PrescriptionDetails';

export default function Page() { return <PrescriptionDetails id={decodeURIComponent(String(useParams<{ id: string }>().id))} />; }
