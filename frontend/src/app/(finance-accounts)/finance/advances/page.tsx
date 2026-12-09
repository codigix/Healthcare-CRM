"use client";

import { Suspense } from "react";
import { AdvancePaymentsPage } from "@/features/finance/PaymentPages";

export default function Page() {
  return <Suspense><AdvancePaymentsPage /></Suspense>;
}

