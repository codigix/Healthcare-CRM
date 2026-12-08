"use client";

import React, { Suspense } from 'react';
import { PaymentsPage as Page } from '@/features/inventory/AccountsPages';

export default function Route() { return <Suspense fallback={<div className="evs"><p className="evs-hint">Loading...</p></div>}><Page /></Suspense>; }
