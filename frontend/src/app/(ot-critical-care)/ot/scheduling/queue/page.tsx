"use client";

import React, { Suspense } from 'react';
import { SurgeryQueuePage as Page } from '@/features/otIcu/OtBoards';

// Surgery Queue = the day's surgeries as a queue board (OT Management data; replaces the sample table of the generic page).
export default function Route() { return <Suspense fallback={<div className="evs"><p className="evs-hint">Loading...</p></div>}><Page /></Suspense>; }
