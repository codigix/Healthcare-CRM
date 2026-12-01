"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useAuthStore } from "@/lib/store";
import { getMenuForDepartment } from "@/config/navigation";

const humanize = (p: string) => (p.split("/").filter(Boolean).pop() || "Dashboard").replace(/[-_]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

/**
 * The light-blue title bar under the header. Its text is the page's own first heading (that heading is hidden so the title is not shown twice);
 * a page without a heading gets the menu label or the last part of the address.
 */
export default function PageTitleBar() {
  const pathname = usePathname();
  const user = useAuthStore((s) => s.user);
  const [title, setTitle] = useState("");

  useEffect(() => {
    const dept = (user?.department || user?.role || "Admin").toLowerCase();
    const menu = getMenuForDepartment(dept);
    const fromMenu = () => { for (const m of menu) { if (m.href === pathname) return m.label; const s = m.subItems?.find((x) => x.href === pathname); if (s) return s.label; } return ""; };
    const read = () => {
      const main = document.querySelector("main");
      const h = main && ([...main.querySelectorAll("h1")].find((e) => !e.closest('[role="dialog"]') && !e.closest(".ecl")) as HTMLElement | undefined);
      if (h) { h.setAttribute("data-ecl-hidden", "1"); const text = (h.textContent || "").replace(/\s+/g, " ").trim(); if (text) { setTitle((t) => (t === text ? t : text)); return; } }
      setTitle((t) => { const x = fromMenu() || humanize(pathname); return t === x ? t : x; });
    };
    read();
    const main = document.querySelector("main"); if (!main) return;
    const mo = new MutationObserver(() => read()); mo.observe(main, { childList: true, subtree: true, characterData: true });
    return () => mo.disconnect();
  }, [pathname, user]);

  if (pathname === "/front-office/registration") return null; // the form carries its own title band, as in eClinic`n  return <div className="ecl-titlebar" data-testid="page-titlebar"><h2>{title || humanize(pathname)}</h2></div>;
}