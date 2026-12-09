"use client";

import { Suspense } from "react";
import { TpaClaimsPage } from "@/features/finance/InsurancePages";

export default function Page() {
  return <Suspense><TpaClaimsPage /></Suspense>;
}

