"use client";

import { Suspense } from "react";
import { FinancialReportsPage } from "@/features/finance/ReportsPages";

export default function Page() {
  return <Suspense><FinancialReportsPage /></Suspense>;
}

