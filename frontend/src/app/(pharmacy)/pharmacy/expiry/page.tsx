"use client";

import React, { Suspense } from 'react';
import { ExpiryManagementPage as Page } from '@/features/pharmacy/StockPages';

export default function Route() { return <Suspense fallback={<div className="evs"><p className="evs-hint">Loading...</p></div>}><Page /></Suspense>; }