"use client";

import Link from "next/link";
import { memo, useState, type CSSProperties, type SyntheticEvent } from "react";
import { ChevronDown, Loader2 } from "lucide-react";
import type { NavItem } from "@/config/navigation";

interface Props {
  item: NavItem;
  /** The real URL path. Active highlighting follows this only. */
  currentPath: string;
  /** Link of this item (or one of its sub-items) that is still loading, if any. */
  pendingHref?: string | null;
  expanded: boolean;
  /** Sub-items to show (already filtered by search). */
  subItems?: NavItem["subItems"];
  onToggle: (key: string) => void;
  onNavigate: (href: string) => void;
  /** Icon-only rail: names and sub-menus appear in a flyout when the pointer is over the icon. */
  rail?: boolean;
}

export const itemKey = (item: Pick<NavItem, "label" | "href">) =>
  `${item.label}|${item.href}`;

function SidebarNavItem({
  item,
  currentPath,
  pendingHref,
  expanded,
  subItems,
  onToggle,
  onNavigate,
  rail = false,
}: Props) {
  const Icon = item.icon;
  const hasSubItems = !!item.subItems && item.subItems.length > 0;
  const key = itemKey(item);
  const [openGroups, setOpenGroups] = useState<string[]>([]);
  const toggleGroup = (k: string) => setOpenGroups((p) => (p.includes(k) ? p.filter((x) => x !== k) : [...p, k]));

  // The rail scrolls, so anything that sticks out of it is cut off: the flyout is placed on the screen itself, beside its icon.
  const [flyout, setFlyout] = useState<CSSProperties | null>(null);
  const openFlyout = (e: SyntheticEvent<HTMLElement>) => {
    const { top, bottom, right } = e.currentTarget.getBoundingClientRect();
    setFlyout({ position: "fixed", left: right, overflowY: "auto",
      ...(top < window.innerHeight / 2 ? { top, maxHeight: window.innerHeight - top - 8 } : { top: "auto", bottom: window.innerHeight - bottom, maxHeight: bottom - 8 }) });
  };

  const isActive = hasSubItems
    ? currentPath.startsWith(item.href) || item.subItems!.some((s) => s.href === currentPath) // a page may live under another path than its group
    : currentPath.split("?")[0] === item.href;

  const rowBase =
    "group relative flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-[13px] transition-colors";
  const rowState = isActive
    ? "bg-accent/10 text-accent"
    : "text-gray-300 hover:bg-dark-tertiary hover:text-white";

  const tile = (
    <span
      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors ${
        isActive
          ? "bg-accent text-[#fff]"
          : "bg-dark-tertiary/60 text-gray-400 group-hover:text-white"
      }`}
    >
      <Icon size={17} />
    </span>
  );

  const activeBar = isActive && (
    <span className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-accent" />
  );

  if (rail) {
    const leaves = (list: NavItem["subItems"]) => (list ?? []).flatMap((s) => (s.subItems?.length ? s.subItems : [s]));
    // The href of a group is often only a path prefix without a page: its icon opens the first page of the group.
    const pages = leaves(item.subItems);
    const target = pages.length && !pages.some((p) => p.href === item.href) ? pages[0].href : item.href || "/";
    return (
      <div data-rail-item={item.label} onMouseEnter={openFlyout} onMouseLeave={() => setFlyout(null)} onFocus={openFlyout}
        onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setFlyout(null); }}>
        <Link
          href={target}
          aria-current={isActive ? "page" : undefined}
          aria-label={item.label}
          className={`ecl-rail-link ${isActive ? "ecl-rail-active" : ""}`}
          data-tour={item.tourId}
          onClick={() => onNavigate(target)}
        >
          <Icon size={22} />
        </Link>
        {flyout && <div className="ecl-flyout" style={flyout}>
          <p className="ecl-flyout-title">{item.label}</p>
          {hasSubItems && leaves(subItems ?? item.subItems).map((sub) => (
            <Link key={`${sub.href}-${sub.label}`} href={sub.href} aria-current={currentPath === sub.href ? "page" : undefined} className={`ecl-flyout-link ${currentPath === sub.href ? "ecl-flyout-active" : ""}`} onClick={() => { setFlyout(null); onNavigate(sub.href); }}>{sub.label}</Link>
          ))}
        </div>}
      </div>
    );
  }
  if (!hasSubItems) {
    return (
      <Link
        href={item.href}
        aria-current={isActive ? "page" : undefined}
        className={`${rowBase} ${rowState}`}
        data-tour={item.tourId}
        onClick={() => onNavigate(item.href)}
      >
        {activeBar}
        {tile}
        <span className="truncate">{item.label}</span>
        {pendingHref === item.href && (
          <Loader2 size={14} className="ml-auto shrink-0 animate-spin text-accent" aria-label="Loading" />
        )}
      </Link>
    );
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => onToggle(key)}
        aria-expanded={expanded}
        suppressHydrationWarning
        className={`${rowBase} ${rowState}`}
        data-tour={item.tourId ?? item.label.toLowerCase().replace(" ", "-") + "-nav"}
      >
        {activeBar}
        {tile}
        <span className="flex-1 truncate text-left">{item.label}</span>
        {pendingHref ? (
          <Loader2 size={15} className="shrink-0 animate-spin text-accent" aria-label="Loading" />
        ) : (
          <ChevronDown
            size={15}
            className={`shrink-0 text-gray-500 transition-transform duration-200 ${
              expanded ? "rotate-180" : ""
            }`}
          />
        )}
      </button>

      {expanded && (
        <div className="ml-6 mt-1 space-y-0.5 border-l border-dark-tertiary pl-3">
          {(subItems ?? item.subItems)!.map((sub) => {
            const subActive = currentPath === sub.href;
            if (sub.subItems?.length) {
              const gKey = `${sub.label}|${sub.href}`;
              const inside = sub.subItems.some((c) => currentPath.split("?")[0] === c.href);
              const open = openGroups.includes(gKey) || inside;
              const GIcon = sub.icon;
              return (
                <div key={gKey}>
                  <button
                    type="button"
                    onClick={() => toggleGroup(gKey)}
                    aria-expanded={open}
                    className={`flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-xs transition-colors ${inside ? "text-white" : "text-gray-300 hover:bg-dark-tertiary hover:text-white"}`}
                  >
                    {GIcon && <GIcon size={14} className="shrink-0" />}
                    <span className="flex-1 truncate text-left">{sub.label}</span>
                    <ChevronDown size={13} className={`shrink-0 text-gray-500 transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
                  </button>
                  {open && (
                    <div className="ml-3 mt-0.5 space-y-0.5 border-l border-dark-tertiary pl-2">
                      {sub.subItems.map((c) => {
                        const cActive = currentPath === c.href;
                        return (
                          <Link
                            key={`${c.href}-${c.label}`}
                            href={c.href}
                            aria-current={cActive ? "page" : undefined}
                            className={`flex items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-xs transition-colors ${cActive ? "bg-accent font-medium text-[#fff]" : "text-gray-400 hover:bg-dark-tertiary hover:text-gray-200"}`}
                            onClick={() => onNavigate(c.href)}
                          >
                            <span className="truncate">{c.label}</span>
                            {pendingHref === c.href && <Loader2 size={12} className="shrink-0 animate-spin text-accent" aria-label="Loading" />}
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            }
            return (
              <Link
                key={`${sub.href}-${sub.label}`}
                href={sub.href}
                aria-current={subActive ? "page" : undefined}
                className={`flex items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-xs transition-colors ${
                  subActive
                    ? "bg-accent font-medium text-[#fff]"
                    : "text-gray-400 hover:bg-dark-tertiary hover:text-gray-200"
                }`}
                onClick={() => onNavigate(sub.href)}
              >
                <span className="truncate">{sub.label}</span>
                {pendingHref === sub.href && (
                  <Loader2 size={12} className="shrink-0 animate-spin text-accent" aria-label="Loading" />
                )}
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default memo(SidebarNavItem);
