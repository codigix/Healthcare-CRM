"use client";

import { Suspense } from "react";
import { InsuranceBillingPage } from "@/features/finance/InsurancePages";

export default function Page() {
  return <Suspense><InsuranceBillingPage /></Suspense>;
}

