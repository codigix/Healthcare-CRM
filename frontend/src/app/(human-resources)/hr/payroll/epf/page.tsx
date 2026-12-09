"use client";

import React, { Suspense } from 'react';
import { StatutoryCalcPage as Page } from '@/features/hr/PayrollRunPages';

export default function Route() { return <Suspense fallback={<div className="evs"><p className="evs-hint">Loading...</p></div>}><Page kind="epf" /></Suspense>; }
