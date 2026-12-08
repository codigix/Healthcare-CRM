"use client";

import React, { Suspense } from 'react';
import { InventoryDashboardPage as Page } from '@/features/inventory/DashboardPage';

export default function Route() { return <Suspense fallback={<div className="evs"><p className="evs-hint">Loading...</p></div>}><Page /></Suspense>; }
