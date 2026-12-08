"use client";

import React, { Suspense } from 'react';
import { WarehouseMasterPage as Page } from '@/features/inventory/MastersPages';

export default function Route() { return <Suspense fallback={<div className="evs"><p className="evs-hint">Loading...</p></div>}><Page /></Suspense>; }
