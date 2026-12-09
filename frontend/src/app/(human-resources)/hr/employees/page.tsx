"use client";

import React, { Suspense } from 'react';
import { EmployeeMasterPage as Page } from '@/features/hr/EmployeePages';

export default function Route() { return <Suspense fallback={<div className="evs"><p className="evs-hint">Loading...</p></div>}><Page /></Suspense>; }
