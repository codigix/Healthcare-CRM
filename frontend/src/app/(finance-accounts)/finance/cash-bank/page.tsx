"use client";

import { Suspense } from "react";
import { CashBankPage } from "@/features/finance/AccountsPages";

export default function Page() {
  return <Suspense><CashBankPage /></Suspense>;
}

