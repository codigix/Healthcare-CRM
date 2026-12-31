"use client";

import React, { useState, useSyncExternalStore } from 'react';
import type { LucideIcon } from 'lucide-react';

export function PageHeader({ icon: Icon, title, description, step }: { icon: LucideIcon; title: string; description: string; step?: string }) {
  return (
    <div className="my-3">
      {step && <p className="text-xs font-semibold uppercase tracking-wider text-blue-400 mb-1">{step}</p>}
      <h1 className="text-2xl font-bold text-white flex items-center gap-2"><Icon className="text-blue-500" size={24} />{title}</h1>
      <p className="text-sm text-gray-400 mt-1">{description}</p>
    </div>
  );
}

export interface TabDef { id: string; label: string; node: React.ReactNode }
export function Tabs({ tabs }: { tabs: TabDef[] }) {
  const [active, setActive] = useState(tabs[0].id);
  const current = tabs.find((t) => t.id === active) || tabs[0];
  return (
    <div className="space-y-4">
      <div className="inline-flex max-w-full overflow-x-auto gap-1 p-1 rounded-2xl bg-gray-500/10" role="tablist">
        {tabs.map((t) => (
          <button key={t.id} role="tab" aria-selected={t.id === active} onClick={() => setActive(t.id)}
            className={`px-4 py-2 text-sm font-medium rounded-xl whitespace-nowrap transition-colors ${t.id === active ? 'wn-tab-on bg-[#1f3a5f] text-white shadow-sm' : 'text-gray-400 hover:text-gray-200'}`}>
            {t.label}
          </button>
        ))}
      </div>
      <div key={current.id}>{current.node}</div>
    </div>
  );
}

export function Panel({ title, actions, children }: { title: string; actions?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="bg-dark-secondary border border-gray-800 rounded-2xl">
      <div className="flex items-center justify-between gap-3 px-6 pt-5 pb-1">
        <h2 className="text-base font-semibold text-white">{title}</h2>{actions}
      </div>
      <div className="px-6 pb-6 pt-4">{children}</div>
    </section>
  );
}

export function Meter({ value, warn = 85 }: { value: number; warn?: number }) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className="flex items-center gap-2 min-w-[110px]" title={`${value}%`}>
      <div className="flex-1 h-2 rounded-full bg-gray-500/20 overflow-hidden"><div className={`h-full rounded-full ${value > 100 ? 'bg-red-500' : value >= warn ? 'bg-amber-500' : 'bg-emerald-500'}`} style={{ width: `${v}%` }} /></div>
      <span className="text-xs text-gray-400 w-9 text-right">{value}%</span>
    </div>
  );
}

const never = () => () => {};
/** False only while the browser takes over a page sent by the server. A page opened from the menu shows at once, without a "Loading" step. */
export const useMounted = () => useSyncExternalStore(never, () => true, () => false);

export const Tile = ({ label, value, color = 'text-blue-400', note }: { label: string; value: React.ReactNode; color?: string; note?: string }) => (
  <div className="bg-dark-secondary rounded-2xl px-5 py-4 border border-gray-800">
    <p className="text-sm text-gray-400 font-medium">{label}</p>
    <p className={`text-3xl font-semibold mt-2 ${color}`}>{value}</p>
    {note && <p className="text-xs text-gray-500 mt-1">{note}</p>}
  </div>
);
