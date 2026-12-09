"use client";

import React, { Suspense } from 'react';
import { MastersPage as Page } from '@/features/hr/MastersPage';

export default function Route() { return <Suspense fallback={<div className="evs"><p className="evs-hint">Loading...</p></div>}><Page coll="salaryComponents" /></Suspense>; }
