"use client";
/**
 * Searchable select (eClinic look): the field shows the chosen value; click it to open a list right below it
 * with a search box. Arrow keys + Enter or click pick; Esc / click outside closes. A value not in the list can
 * still be used ("Use ... as typed"). The list is rendered into document.body so a dialog cannot clip it.
 */
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Plus, Search, X } from 'lucide-react';

export interface Opt { value: string; title: string; sub?: string; right?: string; rightColor?: string; search?: string }

export function SearchSelect({ value, display, options, onChange, placeholder = 'Select', searchPlaceholder = 'Search...', emptyText = 'Nothing found.', typedNote = 'not in the list', testId, disabled, addLabel, onAddNew }: {
  value: string; display?: React.ReactNode; options: Opt[]; onChange: (v: string, o?: Opt) => void; placeholder?: string; searchPlaceholder?: string; emptyText?: string; typedNote?: string; testId?: string; disabled?: boolean;
  /** Optional "+ Add new ..." button at the bottom of the list; gets what was typed in the search box. */
  addLabel?: string; onAddNew?: (typed: string) => void;
}) {
  const box = useRef<HTMLButtonElement>(null); const panel = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null); const listRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false); const [q, setQ] = useState(''); const [hi, setHi] = useState(0);
  const [pos, setPos] = useState({ left: 0, top: 0, width: 0, up: false });
  const PANEL_H = 320;
  const needle = q.trim().toLowerCase();
  const list = (needle ? options.filter((o) => (o.search || `${o.title} ${o.sub || ''} ${o.value}`).toLowerCase().includes(needle)) : options).slice(0, 150);
  const typed = q.trim() && !options.some((o) => o.value.toLowerCase() === needle || o.title.toLowerCase() === needle) ? q.trim() : '';
  const total = list.length + (typed ? 1 : 0);
  const chosen = options.find((o) => o.value.toLowerCase() === value.trim().toLowerCase());

  const place = () => { const r = box.current?.getBoundingClientRect(); if (!r) return; const up = window.innerHeight - r.bottom < PANEL_H + 8 && r.top > PANEL_H + 8; setPos({ left: r.left, top: up ? r.top - 2 : r.bottom + 2, width: Math.max(r.width, 360), up }); };
  const openList = () => { if (disabled) return; place(); setQ(''); setHi(Math.max(0, chosen ? options.indexOf(chosen) : 0)); setOpen(true); };
  const close = (focus = true) => { setOpen(false); if (focus) box.current?.focus(); };
  const pick = (v: string, o?: Opt) => { onChange(v, o); close(); };

  useEffect(() => {
    if (!open) return;
    setTimeout(() => search.current?.focus(), 0);
    const re = () => place();
    const out = (e: MouseEvent) => { const t = e.target as Node; if (!panel.current?.contains(t) && !box.current?.contains(t)) setOpen(false); };
    window.addEventListener('scroll', re, true); window.addEventListener('resize', re); document.addEventListener('mousedown', out);
    return () => { window.removeEventListener('scroll', re, true); window.removeEventListener('resize', re); document.removeEventListener('mousedown', out); };
  }, [open]);
  useEffect(() => { if (open) (listRef.current?.children[hi] as HTMLElement | undefined)?.scrollIntoView({ block: 'nearest' }); }, [hi, open]);

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setHi((h) => Math.min(h + 1, total - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)); }
    else if (e.key === 'Enter') { e.preventDefault(); if (hi < list.length && list[hi]) pick(list[hi].value, list[hi]); else if (typed) pick(typed); }
    else if (e.key === 'Escape') { e.preventDefault(); close(); }
    else if (e.key === 'Tab') setOpen(false);
  };
  const row = (i: number): React.CSSProperties => ({ display: 'flex', alignItems: 'center', gap: 10, padding: '6px 10px', cursor: 'pointer', borderBottom: '1px solid #eef2f6', background: i === hi ? '#dcebf8' : undefined });

  const dropdown = open && typeof document !== 'undefined' ? createPortal(
    <div ref={panel} data-testid={testId ? `${testId}-list` : undefined}
      style={{ position: 'fixed', left: pos.left, top: pos.top, transform: pos.up ? 'translateY(-100%)' : undefined, width: pos.width, maxWidth: 'calc(100vw - 16px)', background: '#fff', border: '1px solid #8fa8c2', boxShadow: '0 8px 24px rgba(0,0,0,.22)', zIndex: 2147483000, fontSize: 12.5, display: 'flex', flexDirection: 'column', maxHeight: PANEL_H }}>
      <div style={{ padding: 6, borderBottom: '1px solid #dbe3ec', background: '#f3f7fb', display: 'flex', alignItems: 'center', gap: 6 }}>
        <Search size={14} color="#5b6b7c" />
        <input ref={search} value={q} onChange={(e) => { setQ(e.target.value); setHi(0); }} onKeyDown={onKey} placeholder={searchPlaceholder} autoComplete="off"
          style={{ flex: 1, border: '1px solid #b9c4d1', padding: '5px 8px', fontSize: 12.5, outline: 'none', background: '#fff' }} data-testid={testId ? `${testId}-search` : undefined} />
      </div>
      <div ref={listRef} role="listbox" style={{ overflowY: 'auto', flex: 1 }}>
        {list.map((o, i) => (
          <div key={`${o.value}-${i}`} role="option" aria-selected={o === chosen} onMouseDown={(e) => { e.preventDefault(); pick(o.value, o); }} onMouseEnter={() => setHi(i)} style={row(i)}>
            <span style={{ width: 14, flexShrink: 0, color: '#1b6fb8' }}>{o === chosen ? <Check size={14} /> : null}</span>
            <div style={{ flex: 1, minWidth: 0 }}><div style={{ fontWeight: 600, color: '#1f2d3d' }}>{o.title}</div>{o.sub && <div className="evs-sub">{o.sub}</div>}</div>
            {o.right && <span style={{ flexShrink: 0, fontSize: 11, fontWeight: 600, color: o.rightColor || '#5b6b7c' }}>{o.right}</span>}
          </div>))}
        {typed && <div role="option" aria-selected={false} onMouseDown={(e) => { e.preventDefault(); pick(typed); }} onMouseEnter={() => setHi(list.length)} style={{ ...row(list.length), color: '#c77700' }}>
          <span style={{ width: 14 }} /><div>Use &quot;<b>{typed}</b>&quot; as typed <span className="evs-sub">({typedNote})</span></div></div>}
        {!total && <div style={{ padding: 10, color: '#6b7785' }}>{emptyText}</div>}
      </div>
      {onAddNew && <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { const t = q.trim(); setOpen(false); onAddNew(t); }} data-testid={testId ? `${testId}-addnew` : undefined}
        style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 10px', borderTop: '1px solid #dbe3ec', background: '#eef6ff', color: '#1b6fb8', fontWeight: 600, fontSize: 12.5, textAlign: 'left', cursor: 'pointer' }}>
        <Plus size={14} />{addLabel || 'Add new'}{q.trim() ? <span style={{ fontWeight: 400 }}>: &quot;{q.trim()}&quot;</span> : null}</button>}
      <div style={{ padding: '4px 10px', borderTop: '1px solid #dbe3ec', background: '#f8fafc', color: '#6b7785', fontSize: 11 }}>{list.length} of {options.length} · ↑ ↓ to move · Enter to choose · Esc to close</div>
    </div>, document.body) : null;

  return (<>
    <button ref={box} type="button" disabled={disabled} onClick={() => (open ? close(false) : openList())} data-testid={testId} aria-haspopup="listbox" aria-expanded={open}
      onKeyDown={(e) => { if (!open && (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openList(); } }}
      style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 8, textAlign: 'left', border: `1px solid ${open ? '#1b6fb8' : '#b9c4d1'}`, background: '#fff', padding: '5px 8px', fontSize: 12.5, minHeight: 30, cursor: 'pointer', outline: 'none' }}>
      <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: value ? '#1f2d3d' : '#8a94a0' }}>
        {value ? (display ?? (chosen ? <><b>{chosen.title}</b>{chosen.sub && <span className="evs-sub"> · {chosen.sub}</span>}</> : value)) : placeholder}
      </span>
      {value && !disabled && <span role="button" aria-label="Clear" title="Clear" onMouseDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); onChange(''); }} style={{ color: '#8a94a0', display: 'inline-flex' }}><X size={14} /></span>}
      <ChevronDown size={15} color="#5b6b7c" style={{ transform: open ? 'rotate(180deg)' : undefined, transition: 'transform .15s' }} />
    </button>
    {dropdown}
  </>);
}
