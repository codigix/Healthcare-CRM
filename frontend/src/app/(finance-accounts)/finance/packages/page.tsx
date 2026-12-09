"use client";

import { Suspense } from "react";
import { PackageManagementPage } from "@/features/finance/BillingPages";

export default function Page() {
  return <Suspense><PackageManagementPage /></Suspense>;
}

