"use client";

import React, { Suspense } from 'react';
import { StockAdjustmentPage as Page } from '@/features/pharmacy/StockPages';

export default function Route() { return <Suspense fallback={<div className="evs"><p className="evs-hint">Loading...</p></div>}><Page /></Suspense>; }