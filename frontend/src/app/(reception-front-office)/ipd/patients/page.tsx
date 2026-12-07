"use client";

import React, { Suspense } from 'react';
import Page from '@/features/ipd/PatientListPage';

export default function Route() { return <Suspense fallback={<div className="evs"><p className="evs-hint">Loading...</p></div>}><Page /></Suspense>; }
