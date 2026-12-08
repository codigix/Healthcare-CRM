"use client";

import React, { Suspense } from 'react';
import { PrescriptionQueuePage as Page } from '@/features/pharmacy/DispensingPages';

export default function Route() { return <Suspense fallback={<div className="evs"><p className="evs-hint">Loading...</p></div>}><Page /></Suspense>; }