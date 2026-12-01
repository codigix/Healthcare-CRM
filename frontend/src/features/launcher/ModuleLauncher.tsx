"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { useAuthStore } from "@/lib/store";
import { getMenuForDepartment, getSecondaryMenu, type NavItem } from "@/config/navigation";
import { useMounted } from "@/features/admin/ui";

const PALETTE = [
  { bg: "#e8f1fb", fg: "#1d6fb8" }, { bg: "#fdecec", fg: "#d64545" }, { bg: "#e6f6ee", fg: "#1f9d63" },
  { bg: "#fff3e0", fg: "#df8a16" }, { bg: "#efe9fb", fg: "#6b4fd1" }, { bg: "#e2f5f8", fg: "#1796a8" },
];

const department = (user: { department?: string; role?: string } | null) => (user?.department || (user?.role === "doctor" ? "Doctor" : "Admin")).toLowerCase();
const targetOf = (i: NavItem) => i.href || i.subItems?.[0]?.href || "/";

/** The home screen: one round icon tile for every module the signed-in user can open. */
export default function ModuleLauncher() {
  const mounted = useMounted();
  const user = useAuthStore((s) => s.user);
  const [q, setQ] = useState("");
  const dept = department(user);
  const menu = useMemo(() => getMenuForDepartment(dept), [dept]);
  const secondary = useMemo(() => getSecondaryMenu(dept), [dept]);
  if (!mounted) return <div className="py-16 text-center text-sm text-gray-400">Loading...</div>;

  const needle = q.trim().toLowerCase();
  const match = (i: NavItem) => !needle || i.label.toLowerCase().includes(needle) || i.subItems?.some((s) => s.label.toLowerCase().includes(needle));
  const Tile = ({ item, i }: { item: NavItem; i: number }) => { const Icon = item.icon; const c = PALETTE[i % PALETTE.length]; return (
    <Link href={targetOf(item)} className="ecl-tile" data-tile={item.label} title={item.subItems?.map((s) => s.label).join(", ") || item.label}>
      <span className="ecl-tile-icon" style={{ background: "#fff", color: c.fg, boxShadow: `0 1px 4px rgba(20,48,80,.18), inset 0 0 0 5px ${c.bg}` }}><Icon size={28} /></span>
      <span className="ecl-tile-label">{item.label}</span>
    </Link>); };

  return (
    <div className="space-y-4" data-testid="launcher">
      <h1 className="sr-only">Dashboard</h1>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-gray-500">Choose a module. {user?.name ? `Signed in as ${user.name}.` : ""}</p>
        <div className="relative"><Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a module" className="pl-9 pr-3 py-1.5 w-60 text-sm" data-testid="launcher-find" /></div>
      </div>
      <div className="ecl-launcher">
        <div className="ecl-tiles" data-testid="tiles">{menu.filter(match).map((m, i) => <Tile key={m.label + m.href} item={m} i={i} />)}</div>
        {secondary.filter(match).length > 0 && (<><p className="ecl-launcher-sub">Others</p><div className="ecl-tiles">{secondary.filter(match).map((m, i) => <Tile key={m.href + m.label} item={m} i={i + 2} />)}</div></>)}
        {!menu.filter(match).length && !secondary.filter(match).length && <p className="text-center text-sm text-gray-500 py-10">No module matches "{q}".</p>}
      </div>
    </div>
  );
}