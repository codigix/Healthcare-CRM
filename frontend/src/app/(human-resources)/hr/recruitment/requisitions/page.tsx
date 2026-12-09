"use client";

import React, { Suspense } from 'react';
import { RequisitionsPage as Page } from '@/features/hr/RecruitmentPages';

export default function Route() { return <Suspense fallback={<div className="evs"><p className="evs-hint">Loading...</p></div>}><Page /></Suspense>; }
