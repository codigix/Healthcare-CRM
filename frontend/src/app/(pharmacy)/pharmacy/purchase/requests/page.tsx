"use client";

import React, { Suspense } from 'react';
import { PurchaseManagementPage as Page } from '@/features/pharmacy/PurchasePages';

export default function Route() { return <Suspense fallback={<div className="evs"><p className="evs-hint">Loading...</p></div>}><Page tab="prs" /></Suspense>; }
