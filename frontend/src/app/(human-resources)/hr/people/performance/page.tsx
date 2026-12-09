"use client";

import React, { Suspense } from 'react';
import { PerformancePage as Page } from '@/features/hr/PeoplePages';

export default function Route() { return <Suspense fallback={<div className="evs"><p className="evs-hint">Loading...</p></div>}><Page /></Suspense>; }
