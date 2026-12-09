"use client";

import React, { Suspense } from 'react';
import { SalaryAssignmentPage as Page } from '@/features/hr/PayrollSetupPages';

export default function Route() { return <Suspense fallback={<div className="evs"><p className="evs-hint">Loading...</p></div>}><Page /></Suspense>; }
