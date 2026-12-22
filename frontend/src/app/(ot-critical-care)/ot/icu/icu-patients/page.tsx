"use client";

import React, { Suspense } from 'react';
import Page from '@/features/otIcu/IcuPatientsPage';

// ICU Patient List linked to IPD admissions (replaces the sample table of the generic page).
export default function Route() { return <Suspense fallback={<div className="evs"><p className="evs-hint">Loading...</p></div>}><Page /></Suspense>; }
