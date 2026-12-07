"use client";

import React, { useState } from 'react';
import { Download, Printer, Search } from 'lucide-react';
import { useDb, type Db, type Row } from '@/data/db';
import { dateTimeOf, deptName, fullName, patientOf, staffName } from '@/data/receptionActions';
import { addDays, todayStr } from '@/data/slots';
import { BED_STATES, admissionNoOf, allBeds, billEstimate, losDays, occupantOf } from '@/data/ipd';
import { useMounted } from '@/features/admin/ui';
import { IpdPage, ageOf, fmtD, money } from './parts';

type Report = { head: string[]; rows: (string | number)[][]; foot?: (string | number)[] };
const TABS: [string, string][] = [['admissions', 'ADMISSION REGISTER'], ['discharges', 'DISCHARGE REGISTER'], ['admitted', 'ADMITTED PATIENTS'], ['wards', 'WARD-WISE'], ['occupancy', 'BED OCCUPANCY'], ['transfers', 'BED TRANSFERS']];
const localDay = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('en-CA') : '');
const wardOfAdm = (db: Db, a: Row) => a.wardName || '-';

function build(db: Db, tab: string, from: string, to: string): Report {
  const inRange = (d: string) => d >= from && d <= to;
  if (tab === 'admissions') {
    const list = db.admissions.filter((a) => inRange(localDay(a.admittedAt))).sort((a, b) => String(a.admittedAt).localeCompare(String(b.admittedAt)));
    return { head: ['Admission No.', 'Admitted', 'Patient', 'UHID', 'Age / Gender', 'Type', 'Ward', 'Bed', 'Doctor', 'Department', 'Payer', 'Status'],
      rows: list.map((a) => { const p = patientOf(db, a.patientId); return [admissionNoOf(a), dateTimeOf(a.admittedAt), fullName(p), p?.uhid || '', `${ageOf(p?.dob)} / ${p?.gender || ''}`, a.admissionType || '', wardOfAdm(db, a), a.bedNumber, staffName(db, a.doctorId), deptName(db, a.departmentId), a.payer || p?.payer || '', a.status]; }),
      foot: [`${list.length} admission(s)`] };
  }
  if (tab === 'discharges') {
    const list = db.dischargeRegs.filter((r) => inRange(String(r.dischargeDate))).sort((a, b) => `${a.dischargeDate}${a.dischargeTime}`.localeCompare(`${b.dischargeDate}${b.dischargeTime}`));
    const total = list.reduce((n, r) => n + (Number(r.finalBill) || 0), 0);
    return { head: ['Discharged', 'Admission No.', 'Patient', 'UHID', 'Admitted', 'Stay (days)', 'Type', 'Condition', 'Diagnosis', 'Final bill', 'Bill status', 'Follow-up'],
      rows: list.map((r) => { const a = db.admissions.find((x) => x.id === r.admissionId); const p = patientOf(db, r.patientId); return [`${fmtD(r.dischargeDate)} ${r.dischargeTime || ''}`, admissionNoOf(a), fullName(p), p?.uhid || '', a ? dateTimeOf(a.admittedAt) : '', a ? losDays(a) : '', r.dischargeType, r.condition, r.diagnosis || r.summaryNote || '', r.finalBill === '' || r.finalBill === undefined ? '-' : money(r.finalBill), r.billStatus, r.followUpDate ? fmtD(r.followUpDate) : '-']; }),
      foot: [`${list.length} discharge(s)`, '', '', '', '', '', '', '', '', money(total)] };
  }
  if (tab === 'admitted') {
    const list = db.admissions.filter((a) => a.status === 'Admitted').sort((a, b) => String(a.wardName).localeCompare(String(b.wardName)) || String(a.bedNumber).localeCompare(String(b.bedNumber), undefined, { numeric: true }));
    return { head: ['Ward', 'Bed', 'Admission No.', 'Patient', 'UHID', 'Admitted', 'Stay (days)', 'Doctor', 'Diagnosis', 'Payer / Billing', 'Room charges so far'],
      rows: list.map((a) => { const p = patientOf(db, a.patientId); return [wardOfAdm(db, a), a.bedNumber, admissionNoOf(a), fullName(p), p?.uhid || '', dateTimeOf(a.admittedAt), losDays(a), staffName(db, a.doctorId), a.diagnosis || '', `${a.payer || p?.payer || '-'} / ${a.billingCategory || '-'}`, money(billEstimate(db, a))]; }),
      foot: [`${list.length} patient(s) admitted now`] };
  }
  if (tab === 'wards') {
    const beds = allBeds(db); const wards = [...new Map(beds.filter((i) => i.ward).map((i) => [i.ward!.id, i])).values()];
    const rows = wards.map((w) => {
      const wb = beds.filter((i) => i.ward?.id === w.ward!.id); const st = (s: string) => wb.filter((i) => (occupantOf(db, i.bed.id) ? 'Occupied' : String(i.bed.status)) === s).length;
      const adm = db.admissions.filter((a) => wb.some((i) => i.bed.id === (a.initialBedId || a.bedId)) && inRange(localDay(a.admittedAt))).length;
      const dis = db.dischargeRegs.filter((r) => inRange(String(r.dischargeDate)) && r.wardName === w.ward!.name).length;
      return [w.ward!.name, w.floor?.name || '', w.ward!.wardType || '', wb.length, ...BED_STATES.map(st), `${wb.length ? Math.round((st('Occupied') / wb.length) * 100) : 0}%`, adm, dis] as (string | number)[];
    }).sort((a, b) => String(a[0]).localeCompare(String(b[0])));
    const sum = (i: number) => rows.reduce((n, r) => n + Number(r[i] || 0), 0);
    return { head: ['Ward', 'Floor', 'Type', 'Beds', ...BED_STATES, 'Occupancy', 'Admissions*', 'Discharges*'], rows,
      foot: ['Total', '', '', sum(3), ...BED_STATES.map((_, i) => sum(4 + i)), `${sum(3) ? Math.round((sum(5) / sum(3)) * 100) : 0}%`, sum(10), sum(11)] };
  }
  if (tab === 'occupancy') {
    const total = db.beds.length; const rows: (string | number)[][] = []; let d = from; let n = 0; let bedDays = 0;
    while (d <= to && n < 92) {
      const end = new Date(`${d}T23:59:59`).getTime();
      const occ = db.admissions.filter((a) => new Date(String(a.admittedAt)).getTime() <= end && (!a.dischargedAt || new Date(String(a.dischargedAt)).getTime() > end)).length;
      const ins = db.admissions.filter((a) => localDay(a.admittedAt) === d).length; const outs = db.dischargeRegs.filter((r) => r.dischargeDate === d).length;
      rows.push([fmtD(d), total, ins, outs, occ, total - occ, `${total ? Math.round((occ / total) * 100) : 0}%`]); bedDays += occ; d = addDays(d, 1); n++;
    }
    const closed = db.admissions.filter((a) => a.status !== 'Admitted' && a.dischargedAt && inRange(localDay(a.dischargedAt)));
    const alos = closed.length ? (closed.reduce((s, a) => s + losDays(a), 0) / closed.length).toFixed(1) : '-';
    return { head: ['Date', 'Beds', 'Admitted', 'Discharged', 'Occupied (end of day)', 'Free', 'Occupancy'], rows,
      foot: [`${rows.length} day(s)`, '', '', '', `${bedDays} bed-days`, `ALOS ${alos} day(s)`, `${rows.length && total ? Math.round((bedDays / (rows.length * total)) * 100) : 0}% avg`] };
  }
  const list = db.transfers.filter((t) => t.transferType === 'Bed transfer' && inRange(String(t.transferDate))).sort((a, b) => String(a.at || a.createdAt).localeCompare(String(b.at || b.createdAt)));
  return { head: ['Date', 'Admission No.', 'Patient', 'From', 'To', 'Category change', 'Billing', 'Reason', 'By'],
    rows: list.map((t) => [`${t.transferDate} ${t.transferTime || ''}`, admissionNoOf(db.admissions.find((x) => x.id === t.admissionId)), fullName(patientOf(db, t.patientId)), t.fromText, t.toText, t.fromCategory && t.toCategory && t.fromCategory !== t.toCategory ? `${t.fromCategory} -> ${t.toCategory}` : t.toCategory || '-', t.billingTo || '-', t.reason, t.by || '-']),
    foot: [`${list.length} transfer(s)`] };
}

const csvCell = (v: any) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

export default function ReportsPage() {
  const db = useDb(); const mounted = useMounted();
  const [tab, setTab] = useState('admissions'); const [from, setFrom] = useState(() => `${todayStr().slice(0, 8)}01`); const [to, setTo] = useState(todayStr); const [q, setQ] = useState('');
  if (!mounted) return <div className="evs"><p className="evs-hint">Loading...</p></div>;
  const bad = from > to;
  const r = bad ? { head: [], rows: [] } as Report : build(db, tab, from, to);
  const rows = r.rows.filter((row) => !q.trim() || row.join(' ').toLowerCase().includes(q.trim().toLowerCase()));
  const title = TABS.find((t) => t[0] === tab)![1];
  const csv = () => {
    const text = [[`${title} ${tab === 'admitted' ? `as on ${todayStr()}` : `${from} to ${to}`}`], r.head, ...rows, ...(r.foot ? [r.foot] : [])].map((l) => l.map(csvCell).join(',')).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' })); a.download = `${tab}-${from}-${to}.csv`; document.body.appendChild(a); a.click(); a.remove();
  };
  return (
    <IpdPage title="Reports" testid="ipd-reports" tabs={TABS} tab={tab} onTab={(k) => { setTab(k); setQ(''); }}
      info={<><span style={{ borderLeft: '4px solid #1e9bea', paddingLeft: 8 }}>{tab === 'admitted' || tab === 'wards' ? 'Current position' : 'Period'}: <b>{tab === 'admitted' ? fmtD(todayStr()) : `${fmtD(from)} - ${fmtD(to)}`}</b></span></>}>
      <div className="evs-bar" style={{ flexWrap: 'wrap', gap: 8 }}>
        <span className="flex flex-wrap items-center gap-2">
          {tab !== 'admitted' && <><span className="evs-sub">From</span><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} data-testid="rep-from" /><span className="evs-sub">To</span><input type="date" value={to} onChange={(e) => setTo(e.target.value)} data-testid="rep-to" /></>}
          <span className="relative"><Search size={13} style={{ position: 'absolute', left: 7, top: 8, color: '#7a8592' }} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search in this report" style={{ paddingLeft: 24, width: 220 }} data-testid="rep-q" /></span>
        </span>
        <span className="flex gap-2"><button type="button" className="ecl-ibtn evs-save" style={{ background: '#2e7d32' }} onClick={csv} disabled={bad} data-testid="rep-csv"><Download size={14} /><span>Export CSV</span></button><button type="button" className="ecl-ibtn evs-save" onClick={() => window.print()}><Printer size={14} /><span>Print</span></button></span>
      </div>
      {bad && <p className="evs-note bad" role="alert" data-testid="rep-bad">The From date must be on or before the To date.</p>}
      <div style={{ overflowX: 'auto', padding: '8px 10px 12px' }}>
        <p style={{ fontWeight: 700, color: '#0d3b6e', margin: '2px 0 6px' }}>{title}{tab === 'wards' && <span className="evs-sub" style={{ fontWeight: 400 }}> · bed counts are as of now; * admissions and discharges in the period</span>}</p>
        <table className="evs-table" data-testid="rep-table" data-report={tab}>
          <thead><tr><th>SN</th>{r.head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{rows.map((row, i) => <tr key={i} data-row>{[i + 1, ...row].map((c, j) => <td key={j}>{c}</td>)}</tr>)}
            {!rows.length && <tr><td colSpan={r.head.length + 1} className="evs-none">Nothing to show for this period.</td></tr>}
            {r.foot && rows.length > 0 && !q && <tr data-foot style={{ background: '#eef5fc', fontWeight: 700 }}><td />{r.head.map((_, j) => <td key={j}>{r.foot![j] ?? ''}</td>)}</tr>}</tbody>
        </table>
      </div>
    </IpdPage>
  );
}
