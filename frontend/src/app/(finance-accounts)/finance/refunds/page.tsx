"use client";

import { Suspense } from "react";
import { RefundManagementPage } from "@/features/finance/PaymentPages";

export default function Page() {
  return <Suspense><RefundManagementPage /></Suspense>;
}

