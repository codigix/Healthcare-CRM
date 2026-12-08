"use client";

import React, { Suspense } from 'react';
import { AvailabilityPage as Page } from '@/features/inventory/RequestPages';

export default function Route() { return <Suspense fallback={<div className="evs"><p className="evs-hint">Loading...</p></div>}><Page /></Suspense>; }
