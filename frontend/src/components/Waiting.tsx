"use client";

import React, { useLayoutEffect, useRef } from "react";

/** A value worked out from lists that are not here yet: 0, ₹0.00, 0%, 0 / 0. */
const ZERO = /^[^A-Za-z\d]*0[0.,:/%\s]*$/;
/** The same inside a longer text: "0 patients", "Showing 0 to 0". */
const ZERO_IN = /(^|[^\d.,:/-])(0(?:\.0+)?)(?![\d.,:/-]*\d)/g;
/** What stands in for a value a record does not have, or not yet. */
const BLANK = /^([-–—]|N\/A|Unknown|Unassigned|Invalid Date|Not (specified|recorded|available|set|assigned))$/i;
/** A text that says there is nothing. "No show" is a status, not a missing record. */
const EMPTY = /^(No(?![- ]show)|Nothing|Nobody|None) |not found\b|no longer exists/i;
/** Fixed texts of the form itself, such as the option "None of these". */
const FIXED = "label, th, option, svg, script, style, h1";
/** The browser's own way to colour a part of a text without touching the page. An older browser shows the 0 as it is. */
const highlights = () => (typeof CSS !== "undefined" && "highlights" in CSS ? (CSS as any).highlights as Map<string, unknown> : null);
/** The zeros inside longer texts, per loading part: a page's own part can lie inside the one around the whole page. */
const zeros = new Map<HTMLElement, Range[]>();
const showZeros = () => highlights()?.set("waiting", new (window as any).Highlight(...Array.from(zeros.values()).flat()));

/** Marks every place in `root` that would show "0" or "No records" only because its data is still loading (globals.css, data-wait). */
export function markWaiting(root: HTMLElement) {
  const found = new Map<Element, string>();
  const ranges: Range[] = [];
  const texts = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (texts.nextNode()) {
    const node = texts.currentNode as Text; const at = node.parentElement; const text = node.data.trim();
    if (!text || !at || at.closest(FIXED)) continue;
    if (EMPTY.test(text) && !at.closest("button, a")) {
      const cell = at.closest("td");
      found.set(cell ?? at, cell && cell.colSpan > 1 ? "rows" : "text");
    } else if (ZERO.test(at.textContent!.trim()) || BLANK.test(at.textContent!.trim())) found.set(at, "value");
    else node.data.replace(ZERO_IN, (all, before: string, zero: string, i: number) => {
      const r = document.createRange(); r.setStart(node, i + before.length); r.setEnd(node, i + before.length + zero.length); ranges.push(r);
      return all;
    });
  }
  root.querySelectorAll("[data-wait]").forEach((e) => { if (!found.has(e)) e.removeAttribute("data-wait"); });
  found.forEach((kind, e) => { if (e.getAttribute("data-wait") !== kind) e.setAttribute("data-wait", kind); });
  zeros.set(root, ranges); showZeros();
}

/**
 * A page, or a part of it, whose data is not here yet: headings, buttons, filters and table heads show as usual, and only the places
 * that need the data show that they are loading. Nothing in it can be used until then, so nobody saves a half-loaded form.
 * When the data is here, render the children without it: they start again with the data (forms and lists read it when they start).
 */
/** `Waiting` around a page that loads its own data, for as long as `when` is true. */
export const WaitWhile = ({ when, children }: { when: boolean; children: React.ReactNode }) => (when ? <Waiting>{children}</Waiting> : <>{children}</>);

export default function Waiting({ failed = false, children }: { failed?: boolean; children: React.ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const part = root.current!;
    markWaiting(part);
    const seen = new MutationObserver(() => markWaiting(part));
    seen.observe(part, { childList: true, subtree: true, characterData: true });
    return () => { seen.disconnect(); zeros.delete(part); showZeros(); };
  }, []);
  // React 18 does not know `inert` yet and passes it on as it is.
  return <div ref={root} data-waiting={failed ? "failed" : "loading"} aria-busy={!failed} {...({ inert: "" } as object)}>{children}</div>;
}
