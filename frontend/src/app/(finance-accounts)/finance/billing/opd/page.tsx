"use client";

import { Suspense } from "react";
import { OpdBillingPage } from "@/features/finance/BillingPages";

export default function Page() {
  return <Suspense><OpdBillingPage /></Suspense>;
}

