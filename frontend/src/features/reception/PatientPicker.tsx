"use client";

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Search, UserPlus, X } from 'lucide-react';
import type { Row } from '@/data/db';

const ageOf = (dob?: string) => {
  if (!dob) return '';
  const d = new Date(dob); if (isNaN(+d)) return '';
  const n = new Date(); let y = n.getFullYear() - d.getFullYear();
  if (n.getMonth() < d.getMonth() || (n.getMonth() === d.getMonth() && n.getDate() < d.getDate())) y -= 1;
  return y >= 0 ? `${y} y` : '';
};
const nameOf = (p: Row) => [p.title, p.firstName, p.middleName, p.lastName].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
const digits = (s: any) => String(s || '').replace(/\D/g, '');

const PP_CSS = `.ecl-pp{position:relative}
.ecl-pp-in{display:flex;align-items:center;gap:6px;border:1px solid #8fb5dc;background:#fff;padding:0 8px;color:#6b7480}
.ecl-pp-in:focus-within{border-color:#1e9bea;box-shadow:0 0 0 2px rgba(30,155,234,.15)}
.ecl-pp-in input{flex:1;border:0!important;outline:0;padding:7px 2px!important;font-size:13px;background:transparent;width:auto!important;box-shadow:none!important}
.ecl-pp-list{position:absolute;z-index:30;left:0;right:0;top:100%;margin:2px 0 0;padding:0;list-style:none;background:#fff;border:1px solid #b9d3ec;box-shadow:0 8px 24px rgba(0,0,0,.18);max-height:300px;overflow:auto}
.ecl-pp-list li{display:grid;grid-template-columns:minmax(160px,2fr) 1fr 1fr 1fr;gap:10px;padding:7px 10px;font-size:12.5px;cursor:pointer;border-bottom:1px solid #eef1f5;color:#3d4a5c}
.ecl-pp-list li b{color:#0d3b6e;font-weight:600}.ecl-pp-list li.on{background:#e3f1fc}
.ecl-pp-list li.ecl-pp-none{display:block;cursor:default;color:#8a94a0}
.ecl-pp-reg{display:inline-flex;align-items:center;gap:4px;margin-left:8px;color:#1b7fc7;font-weight:600}
.ecl-pp-sel{display:flex;align-items:center;gap:10px;border:1px solid #b6e0c4;background:#f2faf5;padding:6px 10px}
.ecl-pp-av{width:30px;height:30px;border-radius:50%;background:#0d59a0;color:#fff;display:inline-flex;align-items:center;justify-content:center;font-weight:700}
.ecl-pp-main{flex:1;display:flex;flex-direction:column;font-size:12px;color:#6b7480}.ecl-pp-main b{font-size:13.5px;color:#0d3b6e}
.ecl-pp-change{display:inline-flex;align-items:center;gap:4px;font-size:12px;color:#c62828;font-weight:600}
@media (max-width:640px){.ecl-pp-list li{grid-template-columns:1fr 1fr}}`;

/** * Searchable patient select: type a name, UHID or mobile number and pick from the matching registered patients.
 * Arrow keys move, Enter picks, Esc closes the list.
 */
export default function PatientPicker({ patients, value, onChange, autoFocus, testid = 'pp' }: { patients: Row[]; value: Row | null; onChange: (p: Row | null) => void; autoFocus?: boolean; testid?: string }) {
  const [q, setQ] = useState(''); const [open, setOpen] = useState(false); const [hi, setHi] = useState(0);
  const box = useRef<HTMLDivElement>(null); const input = useRef<HTMLInputElement>(null);
  useEffect(() => { const h = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); }; document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h); }, []);
  useEffect(() => { if (autoFocus && !value) input.current?.focus(); }, [autoFocus, value]);

  const list = useMemo(() => {
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    const num = digits(q);
    const active = patients.filter((p) => !['Inactive', 'Merged', 'Deleted'].includes(String(p.status || '')));
    const hits = active.filter((p) => { const hay = `${nameOf(p)} ${p.uhid || ''} ${p.phone || ''} ${p.altPhone || ''}`.toLowerCase(); return words.every((w) => hay.includes(w)) || (num.length >= 4 && digits(p.phone).includes(num)); });
    const score = (p: Row) => {
      const u = String(p.uhid || '').toLowerCase(); const t = q.trim().toLowerCase();
      if (u === t || (num.length >= 10 && digits(p.phone) === num)) return 0;
      if (u.endsWith(t) || u.startsWith(t) || (num.length >= 4 && digits(p.phone).startsWith(num))) return 1;
      if (nameOf(p).toLowerCase().startsWith(t)) return 2;
      return 3;
    };
    return hits.sort((a, b) => score(a) - score(b) || nameOf(a).localeCompare(nameOf(b))).slice(0, 10);
  }, [q, patients]);

  const pick = (p: Row) => { onChange(p); setQ(''); setOpen(false); setHi(0); };
  const key = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setHi((h) => Math.min(h + 1, list.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)); }
    else if (e.key === 'Enter') { if (open && list[hi]) { e.preventDefault(); pick(list[hi]); } }
    else if (e.key === 'Escape') { if (open) { e.preventDefault(); e.stopPropagation(); setOpen(false); } }
  };

  if (value) {
    return (
      <div className="ecl-pp-sel" data-testid={`${testid}-selected`}><style>{PP_CSS}</style>
        <span className="ecl-pp-av">{String(value.firstName || '?').charAt(0).toUpperCase()}</span>
        <span className="ecl-pp-main"><b>{nameOf(value)}</b><span>{value.uhid}{value.gender ? ` · ${value.gender}` : ''}{ageOf(value.dob) ? ` · ${ageOf(value.dob)}` : ''}{value.phone ? ` · ${value.phone}` : ''}</span></span>
        <button type="button" className="ecl-pp-change" onClick={() => { onChange(null); setTimeout(() => input.current?.focus(), 0); }} title="Choose another patient" data-testid={`${testid}-change`}><X size={13} strokeWidth={3} /> Change</button>
      </div>
    );
  }
  return (
    <div className="ecl-pp" ref={box}><style>{PP_CSS}</style>
      <div className="ecl-pp-in"><Search size={15} />
        <input ref={input} value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); setHi(0); }} onFocus={() => q && setOpen(true)} onKeyDown={key}
          placeholder="Search patient by name, UHID or mobile number" role="combobox" aria-expanded={open} aria-autocomplete="list" aria-label="Patient" data-testid={`${testid}-q`} />
        {q && <button type="button" onClick={() => { setQ(''); input.current?.focus(); }} title="Clear" aria-label="Clear"><X size={13} /></button>}
      </div>
      {open && q.trim() && (
        <ul className="ecl-pp-list" role="listbox" data-testid={`${testid}-list`}>
          {list.map((p, i) => (
            <li key={p.id} role="option" aria-selected={i === hi} className={i === hi ? 'on' : ''} onMouseEnter={() => setHi(i)} onMouseDown={(e) => { e.preventDefault(); pick(p); }} data-testid={`${testid}-opt-${i}`}>
              <b>{nameOf(p)}</b><span>{p.uhid}</span><span>{[p.gender, ageOf(p.dob)].filter(Boolean).join(' · ')}</span><span>{p.phone || '-'}</span>
            </li>
          ))}
          {!list.length && <li className="ecl-pp-none">No registered patient matches “{q.trim()}”. <Link href="/front-office/registration" className="ecl-pp-reg"><UserPlus size={13} /> Register new patient</Link></li>}
        </ul>
      )}
    </div>
  );
}
