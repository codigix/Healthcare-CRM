"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { Menu, SearchX, X } from "lucide-react";
import { useAuthStore, useUIStore } from "@/lib/store";
import ModuleTour from "@/components/ModuleTour";
import {
  getMenuForDepartment,
  getSecondaryMenu,
  type NavItem,
} from "@/config/navigation";
import type { ModuleInfo } from "@/config/navigation/moduleInfo";
import SidebarNavItem, { itemKey } from "./SidebarNavItem";
import SidebarSearch from "./SidebarSearch";


/** Department used to pick the menu (same rules as before the refactor). */
function resolveDepartment(
  user: { department?: string; role?: string } | null
): string {
  let dept = user?.department;
  if (!dept && user) {
    if (user.role === "admin") dept = "Admin";
    else if (user.role === "doctor") dept = "Doctor";
    else dept = "Admin";
  }
  return (dept || "Admin").toLowerCase();
}

/** Reports the query string (e.g. "stage=entry"), so menu items that differ only by it are highlighted correctly. */
function SearchWatcher({ onChange }: { onChange: (s: string) => void }) {
  const s = useSearchParams().toString();
  useEffect(() => { onChange(s); }, [s, onChange]);
  return null;
}

/** Returns the item with only the matching sub-items, or null if nothing matches. */
function filterItem(item: NavItem, q: string): NavItem | null {
  if (!q) return item;
  if (item.label.toLowerCase().includes(q)) return item;
  const subs = item.subItems?.filter((s) => s.label.toLowerCase().includes(q) || s.subItems?.some((c) => c.label.toLowerCase().includes(q)));
  return subs && subs.length ? { ...item, subItems: subs } : null;
}

export default function Sidebar() {
  const pathname = usePathname();
  const { logout, user } = useAuthStore();
  const { sidebarOpen, setIsNavigating, isNavigating, sidebarRail } = useUIStore();
  // The icon rail needs a mouse for its flyouts, so it only applies on wide screens.
  const [isWide, setIsWide] = useState(true);
  useEffect(() => { const m = window.matchMedia("(min-width: 1024px)"); const f = () => setIsWide(m.matches); f(); m.addEventListener("change", f); return () => m.removeEventListener("change", f); }, []);
  const rail = sidebarRail && isWide;

  const dept = resolveDepartment(user);
  const menu = useMemo(() => getMenuForDepartment(dept), [dept]);
  const secondary = useMemo(() => getSecondaryMenu(dept), [dept]);

  const [isOpen, setIsOpen] = useState(sidebarOpen);
  const [pendingPath, setPendingPath] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<string[]>([]);
  const [showModuleTour, setShowModuleTour] = useState(false);
  const [selectedModule] = useState<ModuleInfo | null>(null);
  const navRef = useRef<HTMLElement>(null);
  const scrollTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Highlight follows the real URL only, so the active item and the address
  // bar can never disagree. A clicked link that is still loading is marked
  // with a spinner (pendingPath) instead of being highlighted early.
  const [search, setSearch] = useState("");
  // The pharmacy purchase steps (quotations, PO, receipts) are done on Inventory pages; for a pharmacy menu they light up the matching pharmacy item.
  const phAlias = menu.some((m) => m.subItems?.some((s) => s.href === "/pharmacy/purchase/requests"))
    ? ([["/inventory/procurement/quotations", "/pharmacy/purchase/requests"], ["/inventory/procurement/rfq", "/pharmacy/purchase/requests"], ["/inventory/procurement/comparison", "/pharmacy/purchase/requests"], ["/inventory/procurement/orders", "/pharmacy/purchase/orders"], ["/inventory/receiving", "/pharmacy/purchase/receipts"]] as const).find(([p]) => pathname.startsWith(p))?.[1]
    : undefined;
  const currentPath = phAlias ? phAlias : search ? `${pathname}?${search}` : pathname;
  const q = query.trim().toLowerCase();
  const pendingFor = (item: NavItem): string | null =>
    pendingPath && (item.href === pendingPath || item.subItems?.some((s) => s.href === pendingPath || s.subItems?.some((c) => c.href === pendingPath)))
      ? pendingPath
      : null;

  // Keep the section that contains the current page open.
  useEffect(() => {
    const active = menu.find(
      (item) =>
        item.subItems?.length &&
        (pathname.startsWith(item.href) ||
          item.subItems.some((s) => s.href === pathname || s.subItems?.some((c) => c.href === pathname)))
    );
    if (active) {
      const key = itemKey(active);
      setExpanded((prev) => (prev.includes(key) ? prev : [...prev, key]));
    }
  }, [pathname, menu]);

  // Restore scroll position of the menu.
  useEffect(() => {
    if (navRef.current) {
      const saved = sessionStorage.getItem("sidebarScrollPos");
      if (saved) navRef.current.scrollTop = parseInt(saved, 10);
    }
    return () => {
      if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
    };
  }, [pathname]);

  useEffect(() => {
    if (!isNavigating) setPendingPath(null);
  }, [isNavigating, pathname]);

  const handleScroll = (e: React.UIEvent<HTMLElement>) => {
    const target = e.currentTarget;
    if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
    scrollTimeoutRef.current = setTimeout(() => {
      sessionStorage.setItem("sidebarScrollPos", target.scrollTop.toString());
    }, 150);
  };

  const handleLogout = () => {
    localStorage.removeItem("token");
    logout();
    window.location.href = "/login";
  };

  const toggle = useCallback((key: string) => {
    setExpanded((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  }, []);

  const navigate = useCallback(
    (href: string) => {
      setIsOpen(false);
      // Already on this page: the route will not change, so nothing would
      // ever clear the loading state. Do not start a navigation.
      if (href === currentPath) return;
      setPendingPath(href);
      setIsNavigating(true);
    },
    [setIsNavigating, currentPath]
  );

  const visibleMenu = useMemo(
    () =>
      menu
        .map((item) => ({ original: item, shown: filterItem(item, q) }))
        .filter((x) => x.shown),
    [menu, q]
  );
  const visibleSecondary = useMemo(
    () => secondary.filter((i) => !q || i.label.toLowerCase().includes(q)),
    [secondary, q]
  );
  const nothingFound = !!q && !visibleMenu.length && !visibleSecondary.length;

  return (
    <>
      <Suspense fallback={null}><SearchWatcher onChange={setSearch} /></Suspense>
      <button
        onClick={() => setIsOpen(!isOpen)}
        suppressHydrationWarning
        aria-label={isOpen ? "Close menu" : "Open menu"}
        className="fixed left-4 top-4 z-50 rounded bg-dark-secondary p-2 lg:hidden"
      >
        {isOpen ? <X size={24} /> : <Menu size={24} />}
      </button>

      <aside
        className={`sidebar ecl-sidebar ${rail ? "ecl-rail lg:w-[60px]" : "lg:w-64"} fixed left-0 top-14 z-40 flex h-[calc(100vh-3.5rem)] w-64 flex-col transition-transform duration-300 lg:static lg:h-full lg:transform-none ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        }`}
        data-tour="sidebar"
      >
        {!rail && <SidebarSearch value={query} onChange={setQuery} />}

        <nav
          ref={navRef}
          onScroll={handleScroll}
          aria-label="Main navigation"
          className={`flex-1 overflow-y-auto pb-2 ${rail ? "px-1 pt-2 space-y-0.5 lg:overflow-visible" : "px-2 pt-2 space-y-1"}`}
        >
          {visibleMenu.map(({ original, shown }) => (
            <SidebarNavItem
              key={original.href + original.label}
              item={original}
              subItems={shown!.subItems}
              currentPath={currentPath}
              pendingHref={pendingFor(original)}
              expanded={!rail && (!!q || expanded.includes(itemKey(original)))}
              rail={rail}
              onToggle={toggle}
              onNavigate={navigate}
            />
          ))}

          {visibleSecondary.length > 0 && (
            <>
              <div className="my-3 border-t border-dark-tertiary" />
              <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-gray-500">
                Others
              </p>
              {visibleSecondary.map((item) => (
                <SidebarNavItem
                  key={item.href}
                  item={item}
                  currentPath={currentPath}
                  pendingHref={pendingFor(item)}
                  expanded={false}
                  rail={rail}
                  onToggle={toggle}
                  onNavigate={navigate}
                />
              ))}
            </>
          )}

          {nothingFound && (
            <div className="flex flex-col items-center gap-2 px-4 py-10 text-center text-gray-500">
              <SearchX size={28} />
              <p className="text-xs">No menu items match “{query}”</p>
            </div>
          )}
        </nav>


      </aside>

      {isOpen && (
        <div
          className="fixed inset-0 z-30 bg-black bg-opacity-50 lg:hidden"
          onClick={() => setIsOpen(false)}
        />
      )}

      <ModuleTour
        isOpen={showModuleTour}
        onClose={() => setShowModuleTour(false)}
        module={selectedModule}
        onExplore={() => {
          setShowModuleTour(false);
          setIsOpen(false);
        }}
      />
    </>
  );
}
