"use client";

import React, { Suspense } from 'react';
import { PurchaseOrdersPage as Page } from '@/features/inventory/ProcurementPages';

export default function Route() { return <Suspense fallback={<div className="evs"><p className="evs-hint">Loading...</p></div>}><Page /></Suspense>; }
