"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Download, RotateCcw } from 'lucide-react';
import { useMounted } from '@/features/admin/ui';
import { exportHrJson, resetHr, today, useHr, fyOf, fullName } from '@/data/hr/store';
import { type Perm, can } from '@/data/hr/roles';
import { credState } from '@/data/hr/employees';
import { compState } from '@/data/hr/people';
import { Btn, Dialog, HrPage, Kpi, Note, Section, Stat, fmtDate, inr, useAct, useHrUser } from './ui';

export function HrDashboardPage() {
  const d = useHr(); const mounted = useMounted(); const user = useHrUser(); const router = useRouter(); const { msg, setMsg } = useAct(); const [reset, setReset] = useState(false);
  if (!mounted) return <div className="evs"><p className="evs-hint">Loading...</p></div>;
  const live = d.employees.filter((e) => ['Active', 'On Notice', 'Onboarding'].includes(e.status));
  const lastRun = [...d.runs].filter((r) => r.status !== 'Cancelled').sort((a, b) => b.month.localeCompare(a.month))[0];
  const pendingDocs = d.documents.filter((x) => x.status === 'Submitted').length;
  const tasks: { label: string; n: number; href: string; perm: Perm; color: string }[] = [
    { label: 'Requisitions to approve', n: d.requisitions.filter((r) => r.status === 'Pending Approval').length, href: '/hr/recruitment/requisitions', perm: 'req.approve', color: '#d98a3a' },
    { label: 'Interviews to hold / record', n: d.interviews.filter((i) => i.status === 'Scheduled').length, href: '/hr/recruitment/interviews', perm: 'interview.manage', color: '#1e9bea' },
    { label: 'Candidates to select / offer', n: d.candidates.filter((c) => c.status === 'Interview' || c.status === 'Selected' || c.offerStatus === 'Sent').length, href: '/hr/recruitment/selection', perm: 'selection.decide', color: '#5b4fc7' },
    { label: 'Accepted offers to register as employees', n: d.candidates.filter((c) => c.offerStatus === 'Accepted' && !c.employeeId).length, href: '/hr/employees', perm: 'employee.register', color: '#1d7a43' },
    { label: 'Documents to verify', n: pendingDocs, href: '/hr/employees/documents', perm: 'doc.verify', color: '#d98a3a' },
    { label: 'Onboarding in progress', n: d.onboarding.filter((o) => o.status === 'In Progress').length, href: '/hr/employees/onboarding', perm: 'onboard.manage', color: '#1e9bea' },
    { label: 'Leave applications to decide', n: d.leaves.filter((l) => l.status === 'Pending Approval').length, href: '/hr/time/leave-approval', perm: 'leave.approve', color: '#d98a3a' },
    { label: 'Tax declarations to verify', n: d.declarations.filter((x) => x.status === 'Submitted').length, href: '/hr/payroll/declaration', perm: 'tax.verify', color: '#d98a3a' },
    { label: 'Payroll to calculate / verify', n: d.runs.filter((r) => ['Draft', 'Calculated'].includes(r.status)).length, href: '/hr/payroll/run', perm: 'payroll.run', color: '#1e9bea' },
    { label: 'Payroll to approve', n: d.runs.filter((r) => r.status === 'Verified').length, href: '/hr/payroll/run', perm: 'payroll.approve', color: '#5b4fc7' },
    { label: 'Payroll to pay', n: d.runs.filter((r) => r.status === 'Approved').length, href: '/hr/payroll/run', perm: 'payroll.pay', color: '#1d7a43' },
    { label: 'Performance reviews pending', n: d.reviews.filter((r) => r.status !== 'Completed').length, href: '/hr/people/performance', perm: 'perf.review', color: '#d98a3a' },
    { label: 'Exit cases to approve / clear', n: d.exits.filter((x) => ['Pending Approval', 'Notice Period'].includes(x.status)).length, href: '/hr/people/exit', perm: 'exit.clear', color: '#c62828' },
  ];
  const mine = tasks.filter((t) => t.n > 0 && can(user.role, t.perm));
  const credAlert = d.credentials.filter((c) => ['Expired', 'Expiring soon'].includes(credState(c)));
  const compAlert = d.compliance.filter((c) => ['Overdue', 'Due soon'].includes(compState(c)));
  const byDept = d.departments.filter((x) => x.status !== 'Inactive').map((x) => ({ x, n: live.filter((e) => e.departmentId === x.id).length })).filter((r) => r.n).sort((a, b) => b.n - a.n);
  const max = Math.max(1, ...byDept.map((r) => r.n));
  const pipeline: [string, number, string][] = [
    ['Requisitions', d.requisitions.length, '/hr/recruitment/requisitions'], ['Candidates', d.candidates.length, '/hr/recruitment/candidates'], ['Interviews', d.interviews.length, '/hr/recruitment/interviews'], ['Offers', d.candidates.filter((c) => c.offerNo).length, '/hr/recruitment/selection'],
    ['Employees', d.employees.length, '/hr/employees'], ['Onboarding', d.onboarding.filter((o) => o.status === 'In Progress').length, '/hr/employees/onboarding'], ['Leave applications', d.leaves.length, '/hr/time/leave-approval'], ['Payroll runs', d.runs.length, '/hr/payroll/run'], ['Exit cases', d.exits.length, '/hr/people/exit'],
  ];
  return (
    <HrPage title="HR Dashboard" section="Dashboard" testid="hr-dash" info={<Stat label="Today" value={fmtDate(today())} color="#0d3b6e" />}>
      <Note msg={msg} testid="hr-dash" />
      <div className="flex flex-wrap gap-2" style={{ padding: '12px 14px 0' }}>
        <Kpi label="Employees on the rolls" value={live.length} color="#1d7a43" onClick={() => router.push('/hr/employees')} />
        <Kpi label="Onboarding" value={d.employees.filter((e) => e.status === 'Onboarding').length} color="#1e9bea" onClick={() => router.push('/hr/employees/onboarding')} />
        <Kpi label="On notice period" value={d.employees.filter((e) => e.status === 'On Notice').length} color="#d98a3a" onClick={() => router.push('/hr/people/exit')} />
        <Kpi label="Open positions" value={d.requisitions.filter((r) => r.status === 'Approved').reduce((a, r) => a + Math.max(0, r.positions - (r.filled || 0)), 0)} color="#5b4fc7" onClick={() => router.push('/hr/recruitment/requisitions')} />
        <Kpi label="Leave waiting for decision" value={d.leaves.filter((l) => l.status === 'Pending Approval').length} color="#d98a3a" onClick={() => router.push('/hr/time/leave-approval')} />
        <Kpi label="Credentials expired / expiring" value={credAlert.length} color={credAlert.length ? '#c62828' : '#1d7a43'} onClick={() => router.push('/hr/employees/credentials')} />
        <Kpi label={lastRun ? `Payroll ${lastRun.month} (${lastRun.status})` : 'Payroll'} value={lastRun ? inr(lastRun.totals.net) : '-'} color="#1e9bea" onClick={() => router.push('/hr/payroll/run')} />
      </div>
      <div style={{ padding: '0 14px 14px' }}>
        <Section title={`My pending work (working as ${user.role})`}>
          {mine.length ? <div className="flex flex-wrap gap-2">{mine.map((t) => <Link key={t.label} href={t.href} className="inv-kpi" style={{ borderLeft: `4px solid ${t.color}`, textDecoration: 'none' }}><b>{t.n}</b><span>{t.label}</span></Link>)}</div>
            : <p className="evs-sub">Nothing is waiting for the {user.role} role right now.</p>}
        </Section>
        <Section title="HR workflow">
          <div className="flex flex-wrap items-center gap-1">{pipeline.map(([l, n, h], i) => <React.Fragment key={l}>{i > 0 && <span style={{ color: '#9aa7b6' }}>→</span>}<Link href={h} className="inv-kpi" style={{ minWidth: 110, textDecoration: 'none' }}><b>{n}</b><span>{l}</span></Link></React.Fragment>)}</div>
        </Section>
        <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))' }}>
          <Section title="Headcount by department">
            {byDept.map(({ x, n }) => <div key={x.id} className="flex items-center gap-2" style={{ marginBottom: 4, fontSize: 12 }}><span style={{ width: 150 }}>{x.name}</span><span style={{ height: 12, width: `${(n / max) * 220}px`, background: '#1e9bea', borderRadius: 2 }} /><b>{n}</b></div>)}
          </Section>
          <Section title="Alerts">
            {credAlert.map((c) => <p key={c.id} style={{ fontSize: 12, margin: '2px 0' }}>⚠ {fullName(d.employees.find((e) => e.id === c.employeeId))}: {c.kind} {credState(c).toLowerCase()} ({fmtDate(c.expiry)})</p>)}
            {compAlert.map((c) => <p key={c.id} style={{ fontSize: 12, margin: '2px 0' }}>⚠ {c.title}: {compState(c).toLowerCase()} ({fmtDate(c.dueDate)})</p>)}
            {!credAlert.length && !compAlert.length && <p className="evs-sub">No expiring credentials or overdue compliance items.</p>}
          </Section>
        </div>
        <div className="flex items-center justify-between" style={{ marginTop: 14 }}>
          <span className="evs-sub">Financial year {fyOf()} · data is stored in this browser only</span>
          <span className="flex gap-2"><Btn color="#3d4a5c" onClick={() => exportHrJson()} testid="hr-export"><Download size={13} /> <span>Export JSON</span></Btn>{can(user.role, 'master.edit') && <Btn color="#c62828" onClick={() => setReset(true)} testid="hr-reset"><RotateCcw size={13} /> <span>Reset demo data</span></Btn>}</span>
        </div>
      </div>
      {reset && <Dialog title="Reset HR demo data" onClose={() => setReset(false)} testid="hr-reset-d" width={480}>
        <p style={{ fontSize: 13 }}>This removes everything entered in the HR module in this browser and loads the starter data again. Other modules are not affected.</p>
        <div className="flex justify-end gap-2" style={{ marginTop: 10 }}><Btn color="#6b7480" onClick={() => setReset(false)}><span>Cancel</span></Btn><Btn color="#c62828" onClick={() => { resetHr(); setReset(false); setMsg({ t: 'HR data was reset to the starter data.' }); }} testid="hr-reset-ok"><span>Reset</span></Btn></div>
      </Dialog>}
    </HrPage>
  );
}
