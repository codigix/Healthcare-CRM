"use client";

import { Suspense } from "react";
import { ReceivablesPayablesPage } from "@/features/finance/AccountsPages";

export default function Page() {
  return <Suspense><ReceivablesPayablesPage /></Suspense>;
}

