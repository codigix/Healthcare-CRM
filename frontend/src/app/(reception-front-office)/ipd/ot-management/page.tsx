"use client";

import React, { Suspense } from 'react';
import Page from '@/features/otIcu/OtRequestsPage';

// In-Patient Management > OT Management: Reception schedules the doctors' OT requests (same page as OT Requests / Booking).
export default function Route() { return <Suspense fallback={<div className="evs"><p className="evs-hint">Loading...</p></div>}><Page /></Suspense>; }
