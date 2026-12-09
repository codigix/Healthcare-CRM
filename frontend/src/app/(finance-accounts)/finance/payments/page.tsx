"use client";

import { Suspense } from "react";
import { PaymentCollectionPage } from "@/features/finance/PaymentPages";

export default function Page() {
  return <Suspense><PaymentCollectionPage /></Suspense>;
}

