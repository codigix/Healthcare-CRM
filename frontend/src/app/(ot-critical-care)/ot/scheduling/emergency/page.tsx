"use client";

import React, { Suspense } from 'react';
import { EmergencyOtPage as Page } from '@/features/otIcu/OtBoards';

// Emergency OT = emergency OT requests, wait times and OT rooms free now (OT Management data; replaces the sample table of the generic page).
export default function Route() { return <Suspense fallback={<div className="evs"><p className="evs-hint">Loading...</p></div>}><Page /></Suspense>; }
