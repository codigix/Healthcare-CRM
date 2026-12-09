"use client";

import { Suspense } from "react";
import { AccountingGstPage } from "@/features/finance/AccountsPages";

export default function Page() {
  return <Suspense><AccountingGstPage /></Suspense>;
}

