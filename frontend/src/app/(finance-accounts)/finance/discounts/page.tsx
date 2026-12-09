"use client";

import { Suspense } from "react";
import { DiscountApprovalsPage } from "@/features/finance/PaymentPages";

export default function Page() {
  return <Suspense><DiscountApprovalsPage /></Suspense>;
}

