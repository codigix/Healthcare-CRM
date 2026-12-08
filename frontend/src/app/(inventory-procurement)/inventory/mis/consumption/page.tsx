"use client";

import React, { Suspense } from 'react';
import { ConsumptionReportPage as Page } from '@/features/inventory/ReportsPages';

export default function Route() { return <Suspense fallback={<div className="evs"><p className="evs-hint">Loading...</p></div>}><Page /></Suspense>; }
