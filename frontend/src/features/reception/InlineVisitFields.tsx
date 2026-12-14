"use client";

import React from 'react';
import { useDb } from '@/data/db';
import { leaveOn, todayStr } from '@/data/slots';
import { doctorOptions, SearchSelect } from '@/features/reception/parts';

export interface VisitDraft { type: string; desc: string; dept: string; doctor: string; date: string; time: string }
const nowHm = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
export const blankVisit = (): VisitDraft => ({ type: 'Walk-in', desc: '', dept: '', doctor: '', date: todayStr(), time: nowHm() });

/** The Out-Patient Visit fields shown inside the registration form. The visit is booked after the patient is saved. The time is typed, and starts as the current time. */
export default function InlineVisitFields({ value, onChange }: { value: VisitDraft; onChange: (v: VisitDraft) => void }) {
  const db = useDb(); const today = todayStr();
  const set = (p: Partial<VisitDraft>) => onChange({ ...value, ...p });
  const depts = db.departments.filter((d) => String(d.status || 'Active') === 'Active' && !['Administrative', 'Support'].includes(String(d.type))); // medical departments only (not Administration / Support), also a new one without a doctor yet
  const doctors = doctorOptions(db, value.dept || undefined);
  const leave = value.doctor && value.date ? leaveOn(db, value.doctor, value.date) : null;
  return (
    <div data-testid="inline-visit" style={{ margin: '14px 0 4px' }}>
      <h3 style={{ fontSize: 15, color: '#0d3b6e', margin: '0 0 8px' }}>Patient Visit</h3>
      <table className="ecl-ptable ecl-opv-form"><thead><tr><th>Visit Type</th><th>Description</th><th>Clinic/Department</th><th>Doctor/Nurse</th><th>Date</th><th>Time</th></tr></thead>
        <tbody><tr>
          <td><select value={value.type} onChange={(e) => set({ type: e.target.value })} data-testid="iv-type">{[['Walk-in', 'Walk-in'], ['New', 'Appointment'], ['Emergency', 'Emergency']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></td>
          <td><input value={value.desc} onChange={(e) => set({ desc: e.target.value })} data-testid="iv-desc" /></td>
          <td><SearchSelect className="w-full" value={value.dept} placeholder="Select" testId="iv-dept" options={depts.map((d) => ({ value: d.id, label: String(d.name).toUpperCase() }))}
            onChange={(v) => set({ dept: v, doctor: value.doctor && !doctorOptions(db, v || undefined).some((d) => d.id === value.doctor) ? '' : value.doctor })} /></td>
          <td><SearchSelect className="w-full" value={value.doctor} placeholder="Select" testId="iv-doctor" options={doctors.map((d) => ({ value: d.id, label: String(d.name) }))}
            onChange={(v) => { const d = db.staff.find((s) => s.id === v); set({ doctor: v, dept: d?.departmentId || value.dept }); }} /></td>
          <td><input type="date" min={today} value={value.date} onChange={(e) => set({ date: e.target.value })} data-testid="iv-date" /></td>
          <td><input type="time" value={value.time} onChange={(e) => set({ time: e.target.value })} data-testid="iv-time" />
            <div style={{ fontSize: 10.5, color: leave ? '#c62828' : '#0d59a0', marginTop: 2 }}>{leave ? `Doctor on leave${leave.reason ? ` (${leave.reason})` : ''}` : value.date === today ? 'Today: walk-in token at this time' : 'Appointment at this time'}</div></td>
        </tr></tbody></table>
    </div>
  );
}
