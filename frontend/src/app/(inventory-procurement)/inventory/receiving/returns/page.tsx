"use client";

import React, { Suspense } from 'react';
import { PurchaseReturnsPage as Page } from '@/features/inventory/ReceivingPages';

export default function Route() { return <Suspense fallback={<div className="evs"><p className="evs-hint">Loading...</p></div>}><Page /></Suspense>; }
