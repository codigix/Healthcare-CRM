"use client";

import React, { Suspense } from 'react';
import Page from '@/features/otIcu/SurgeryCalendar';

// Surgery Calendar = the booked OT surgeries (OT Management data) on a week / month calendar (replaces the sample table of the generic page).
export default function Route() { return <Suspense fallback={<div className="evs"><p className="evs-hint">Loading...</p></div>}><Page /></Suspense>; }
