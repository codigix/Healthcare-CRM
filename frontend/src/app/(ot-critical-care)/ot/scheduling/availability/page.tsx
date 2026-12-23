"use client";

import React, { Suspense } from 'react';
import { OtAvailabilityPage as Page } from '@/features/otIcu/OtBoards';

// OT Availability = each OT room's day on a timeline with free slots (OT Management data; replaces the sample table of the generic page).
export default function Route() { return <Suspense fallback={<div className="evs"><p className="evs-hint">Loading...</p></div>}><Page /></Suspense>; }
