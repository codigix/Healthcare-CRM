"use client";

/**
 * Shows the page at once and loads the shared data (hospital admin, HR, inventory, finance, pharmacy) behind it; the places that
 * need the data show that they are loading (Waiting.tsx). Also tells the user when data could not be loaded, with a Retry button,
 * and when changes could not be sent to the server yet. See src/data/serverStore.ts.
 */
import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Loader2 } from "lucide-react";
import { TableSkeleton } from "@/components/UI/Skeleton";
import Waiting from "@/components/Waiting";
import { useAuthStore, useUIStore } from "@/lib/store";
// Importing the stores registers them with the sync engine, so hydrateAll() loads all of them.
import "@/data/db";
import "@/data/hr/store";
import "@/data/inventory/store";
import "@/data/finance/store";
import "@/data/pharmacy/store";
import { hydrateAll, useSyncStatus } from "@/data/serverStore";

/** Dashboards, forms and single records (an id has a digit) do not open with a table. */
const NO_TABLE = /dashboard|\/(add|new|create|edit)|\d/;

/** The outline of the table until the page's code is here. */
export function PageLoading() {
  const openPath = usePathname();
  const path = useUIStore((s) => s.pendingPath) ?? openPath;
  const user = useAuthStore((s) => s.user);
  // Nobody is signed in: after logout, or before the sign-in is checked. No outline of a page that will not come.
  if (!user) return <div className="late-outline flex h-[80vh] items-center justify-center" role="status" aria-label="Loading"><Loader2 size={28} className="animate-spin text-accent" /></div>;
  return <div className="late-outline" role="status" aria-label="Loading" data-testid="data-server-loading">{!NO_TABLE.test(path.split("?")[0]) && <TableSkeleton />}</div>;
}

function LoadError({ text, onRetry }: { text: string; onRetry: () => void }) {
  return (
    <div role="alert" data-testid="data-server-error" className="mb-3 flex flex-wrap items-center gap-3 rounded px-4 py-2 text-sm" style={{ background: "#fdeceb", border: "1px solid #d32f2f", color: "#7f1d1d" }}>
      <span className="flex-1">{text}</span>
      <button type="button" onClick={onRetry} className="rounded px-3 py-1 text-sm" style={{ background: "#0f766e", color: "#fff" }}>Retry</button>
    </div>
  );
}

/** `needsData` is false for a page without hospital data, such as the module icons. */
export default function DataServerGate({ children, needsData = true }: { children?: React.ReactNode; needsData?: boolean }) {
  const s = useSyncStatus();
  const path = usePathname();
  const loadError = useUIStore((u) => u.loadError);
  const [tries, setTries] = useState(0);
  // Not only once: under `npm run dev` a code change replaces the data module while the page is open, and the new one starts empty.
  useEffect(() => { if (s.phase === "server" || s.phase === "idle") void hydrateAll(); }, [s.phase]);
  useEffect(() => { useUIStore.setState({ loadError: null }); }, [path]);

  // The server does not know the data, so it sends the outline; the browser shows the page as soon as it runs.
  if (needsData && s.phase === "server") return <PageLoading />;
  const failed = needsData && s.phase === "failed";
  return (
    <>
      {failed && <LoadError text={`The hospital data could not be loaded. ${s.error}`} onRetry={() => void hydrateAll()} />}
      {!failed && loadError?.path === path && <LoadError text={`Some data of this page could not be loaded. ${loadError.message}`} onRetry={() => { useUIStore.setState({ loadError: null }); setTries(tries + 1); }} />}
      {needsData && s.phase !== "ready" ? <Waiting failed={failed}>{children}</Waiting> : <React.Fragment key={tries}>{children}</React.Fragment>}
      {s.offline && (
        <div data-testid="data-server-unsaved" style={{ position: "fixed", bottom: 16, left: "50%", transform: "translateX(-50%)", zIndex: 1000, padding: "8px 14px", borderRadius: 8, background: "#b45309", color: "#fff", fontSize: 13, boxShadow: "0 2px 10px rgba(0,0,0,.2)" }}>
          {s.error} Your latest changes are not saved yet. Retrying… Keep this page open.
        </div>
      )}
    </>
  );
}
