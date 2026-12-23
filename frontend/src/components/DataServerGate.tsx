"use client";

/**
 * Loads the shared data (hospital admin, HR, inventory, finance, pharmacy) from the server before any page is shown,
 * and tells the user when changes could not be sent to the server yet. See src/data/serverStore.ts.
 */
import React, { useEffect } from "react";
// Importing the stores registers them with the sync engine, so hydrateAll() loads all of them.
import "@/data/db";
import "@/data/hr/store";
import "@/data/inventory/store";
import "@/data/finance/store";
import "@/data/pharmacy/store";
import { hydrateAll, useSyncStatus } from "@/data/serverStore";

const box: React.CSSProperties = { position: "fixed", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", background: "#f5f7fa", zIndex: 1000, fontFamily: "inherit" };

export default function DataServerGate({ children }: { children: React.ReactNode }) {
  const s = useSyncStatus();
  useEffect(() => { void hydrateAll(); }, []);

  if (s.phase === "failed") {
    return (
      <div style={box} data-testid="data-server-error">
        <div style={{ maxWidth: 460, padding: 24, background: "#fff", borderRadius: 10, boxShadow: "0 2px 12px rgba(0,0,0,.08)", color: "#1f2937" }}>
          <h2 style={{ fontSize: 18, fontWeight: 600, marginBottom: 8 }}>The hospital data could not be loaded</h2>
          <p style={{ fontSize: 14, marginBottom: 6 }}>{s.error}</p>
          <p style={{ fontSize: 13, color: "#6b7280", marginBottom: 16 }}>The data is kept on the computer that runs the MedixPro server. Make sure it is switched on and the server is started (npm run dev), then try again.</p>
          <button onClick={() => void hydrateAll()} style={{ padding: "8px 16px", background: "#0f766e", color: "#fff", borderRadius: 6, fontSize: 14 }}>Try again</button>
        </div>
      </div>
    );
  }
  if (s.phase !== "ready") {
    return <div style={box} data-testid="data-server-loading"><span style={{ fontSize: 14, color: "#6b7280" }}>Loading hospital data from the server…</span></div>;
  }
  return (
    <>
      {children}
      {s.offline && (
        <div data-testid="data-server-unsaved" style={{ position: "fixed", bottom: 16, left: "50%", transform: "translateX(-50%)", zIndex: 1000, padding: "8px 14px", borderRadius: 8, background: "#b45309", color: "#fff", fontSize: 13, boxShadow: "0 2px 10px rgba(0,0,0,.2)" }}>
          The server cannot be reached: your latest changes are not saved yet. Retrying… Keep this page open.
        </div>
      )}
    </>
  );
}
