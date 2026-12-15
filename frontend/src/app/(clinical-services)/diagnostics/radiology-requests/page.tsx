"use client";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import SimpleDiagnosticsPage from "@/features/diagnostics/SimpleDiagnosticsPage";

function Inner() {
  const q = useSearchParams().get("q") || "";
  return <SimpleDiagnosticsPage key={q} category="Radiology" initialQ={q} />;
}

export default function RadiologyRequestsPage() {
  return <Suspense fallback={null}><Inner /></Suspense>;
}
