"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useAuthStore, useUIStore } from "@/lib/store";
import { getMenuForDepartment, pagesOf } from "@/config/navigation";

/** The last word of the address, without the id of a record. */
const humanize = (p: string) => (p.split("?")[0].split("/").filter((s) => s && !/\d/.test(s)).pop() || "Dashboard").replace(/[-_]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

/**
 * The light-blue title bar under the header. Its text is the page's own first heading (that heading is hidden so the title is not shown twice);
 * a page without a heading gets the menu label or the last part of the address.
 */
export default function PageTitleBar() {
  const pathname = usePathname();
  const user = useAuthStore((s) => s.user);
  const [title, setTitle] = useState("");
  const pending = useUIStore((s) => s.pendingPath);
  const labelOf = (path: string) => getMenuForDepartment((user?.department || user?.role || "Admin").toLowerCase()).flatMap(pagesOf).find((p) => p.href === path)?.label || humanize(path);

  useEffect(() => {
    const label = labelOf(pathname);
    const read = () => {
      const main = document.querySelector("main");
      const h = main && ([...main.querySelectorAll("h1")].find((e) => !e.closest('[role="dialog"]') && !e.closest(".ecl")) as HTMLElement | undefined);
      if (h) { h.setAttribute("data-ecl-hidden", "1"); const text = (h.textContent || "").replace(/\s+/g, " ").trim(); if (text) { setTitle((t) => (t === text ? t : text)); return; } }
      setTitle(label);
    };
    read();
    const main = document.querySelector("main"); if (!main) return;
    const mo = new MutationObserver(() => read()); mo.observe(main, { childList: true, subtree: true, characterData: true });
    return () => mo.disconnect();
  }, [pathname, user]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!pending && pathname === "/front-office/registration") return null; // the form carries its own title band, as in eClinic
  return <div className="ecl-titlebar" data-testid="page-titlebar"><h2>{pending ? labelOf(pending) : title || humanize(pathname)}</h2></div>;
}