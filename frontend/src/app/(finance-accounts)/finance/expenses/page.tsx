"use client";

import { Suspense } from "react";
import { ExpenseManagementPage } from "@/features/finance/AccountsPages";

export default function Page() {
  return <Suspense><ExpenseManagementPage /></Suspense>;
}

