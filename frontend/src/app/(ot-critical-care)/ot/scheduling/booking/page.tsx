"use client";

import React, { Suspense } from 'react';
import Page from '@/features/otIcu/OtRequestsPage';

// OT Booking = OT Requests raised by doctors from IPD Patient Details (replaces the sample table of the generic page).
export default function Route() { return <Suspense fallback={<div className="evs"><p className="evs-hint">Loading...</p></div>}><Page /></Suspense>; }
