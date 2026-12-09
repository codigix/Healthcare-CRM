"use client";

import { Suspense } from "react";
import { IpdBillingPage } from "@/features/finance/BillingPages";

export default function Page() {
  return <Suspense><IpdBillingPage /></Suspense>;
}

