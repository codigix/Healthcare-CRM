"use client";

import React, { Suspense } from 'react';
import { IssuePage as Page } from '@/features/inventory/RequestPages';

export default function Route() { return <Suspense fallback={<div className="evs"><p className="evs-hint">Loading...</p></div>}><Page /></Suspense>; }
