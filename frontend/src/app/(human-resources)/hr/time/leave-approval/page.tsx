"use client";

import React, { Suspense } from 'react';
import { LeaveApprovalPage as Page } from '@/features/hr/TimePages';

export default function Route() { return <Suspense fallback={<div className="evs"><p className="evs-hint">Loading...</p></div>}><Page /></Suspense>; }
