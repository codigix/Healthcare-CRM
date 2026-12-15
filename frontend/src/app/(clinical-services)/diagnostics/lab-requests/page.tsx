"use client";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import SimpleDiagnosticsPage from "@/features/diagnostics/SimpleDiagnosticsPage";

function Inner() {
  const q = useSearchParams().get("q") || "";
  return <SimpleDiagnosticsPage key={q} category="Laboratory" initialQ={q} />;
}

export default function LabRequestsPage() {
  return <Suspense fallback={null}><Inner /></Suspense>;
}
