"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import { useMounted } from '@/features/admin/ui';
import { type Rec, byId, empLabel, nameOf, today, useHr, addDays } from '@/data/hr/store';
import { REQ_TYPES, ROUNDS, SOURCES, cancelInterview, closeRequisition, decideRequisition, makeOffer, moveCandidate, openPositions, panelNames, recordInterview, reqLabel, respondOffer, saveCandidate, saveRequisition, scheduleInterview, selectCandidate } from '@/data/hr/recruitment';
import { activeOf } from '@/data/hr/masters';
import { ActionDialog, Bar, Btn, FormDialog, HrPage, LogBtn, LogDialog, Note, PBtn, PrintBtn, Stat, StatusPill, Table, fmtDate, inr, match, opts, printDoc, useAct, useHrUser } from './ui';

const Loading = () => <div className="evs"><p className="evs-hint">Loading...</p></div>;
const sub = (t: any) => <div className="evs-sub">{t}</div>;

// ================================================================ 1. Manpower requisitions
export function RequisitionsPage() {
  const d = useHr(); const mounted = useMounted(); const user = useHrUser(); const { msg, setMsg, act } = useAct();
  const [q, setQ] = useState(''); const [st, setSt] = useState(''); const [form, setForm] = useState<{ id?: string } | null>(null); const [dlg, setDlg] = useState<{ kind: string; r: Rec } | null>(null); const [log, setLog] = useState<Rec | null>(null);
  if (!mounted) return <Loading />;
  const rows = [...d.requisitions].filter((r) => (!st || r.status === st) && match(q, r.no, nameOf(d.departments, r.departmentId), nameOf(d.designations, r.designationId), r.createdBy)).sort((a, b) => b.no.localeCompare(a.no));
  const existing = form?.id ? byId(d.requisitions, form.id) : null;
  return (
    <HrPage title="Manpower Requisition" section="1. Recruitment" step={1} testid="hr-req" info={<Stat label="Open positions" value={d.requisitions.filter((r) => r.status === 'Approved').reduce((a, r) => a + openPositions(r), 0)} color="#5b4fc7" />}>
      <Note msg={msg} testid="hr-req" />
      <Bar q={q} setQ={setQ} placeholder="Search requisition, department, designation" testid="hr-req"
        right={<PBtn perm="req.create" onClick={() => setForm({})} testid="hr-req-new"><span>+ Raise requisition</span></PBtn>}>
        <select value={st} onChange={(e) => setSt(e.target.value)} data-testid="hr-req-status"><option value="">All statuses</option>{['Pending Approval', 'Approved', 'Rejected', 'Closed'].map((s) => <option key={s}>{s}</option>)}</select>
      </Bar>
      <Table testid="hr-req-table" head={['Requisition', 'Department / Designation', 'Positions', 'Budget / month', 'Required by', 'Raised by', 'Status', 'Actions']} empty={!rows.length && 'No requisitions.'}>
        {rows.map((r) => (
          <tr key={r.id}>
            <td><b>{r.no}</b>{sub(r.employmentType)}</td>
            <td>{nameOf(d.designations, r.designationId)}{sub(nameOf(d.departments, r.departmentId))}</td>
            <td>{r.filled || 0} / {r.positions} filled</td>
            <td>{inr(r.budgetMin)} - {inr(r.budgetMax)}</td>
            <td>{fmtDate(r.requiredBy)}</td>
            <td>{r.createdBy}{sub(fmtDate(r.createdAt))}</td>
            <td><StatusPill status={r.status} />{r.remarks && sub(r.remarks)}</td>
            <td style={{ whiteSpace: 'nowrap' }}>
              {r.status === 'Pending Approval' && <><PBtn small perm="req.approve" color="#1d7a43" onClick={() => setDlg({ kind: 'approve', r })} testid={`hr-req-approve-${r.no}`}><span>Approve</span></PBtn> <PBtn small perm="req.approve" color="#c62828" onClick={() => setDlg({ kind: 'reject', r })}><span>Reject</span></PBtn> <PBtn small perm="req.create" color="#0d59a0" onClick={() => setForm({ id: r.id })}><span>Edit</span></PBtn></>}
              {r.status === 'Approved' && <><Link href="/hr/recruitment/candidates" style={{ fontSize: 12, marginRight: 6 }}>Candidates →</Link><PBtn small perm="req.create" color="#6b7480" onClick={() => setDlg({ kind: 'close', r })}><span>Close</span></PBtn></>}
              <LogBtn onClick={() => setLog(r)} />
            </td>
          </tr>
        ))}
      </Table>
      {form && <FormDialog title={form.id ? `Edit ${existing?.no}` : 'Raise manpower requisition'} testid="hr-req-form" perm="req.create" confirm={form.id ? 'Save' : 'Submit for approval'} onClose={() => setForm(null)}
        initial={existing ? { ...existing } : { employmentType: 'Permanent', positions: 1, budgetMin: '', budgetMax: '' }}
        fields={[
          { key: 'departmentId', label: 'Department', type: 'select', req: true, options: opts(activeOf(d.departments)) },
          { key: 'designationId', label: 'Designation', type: 'select', req: true, dependsOn: 'departmentId', optionsFor: (v) => opts(activeOf(d.designations).filter((x) => x.departmentId === v.departmentId)) },
          { key: 'positions', label: 'Number of positions', type: 'number', req: true }, { key: 'employmentType', label: 'Employment type', type: 'select', req: true, options: REQ_TYPES.map((x) => ({ v: x, l: x })) },
          { key: 'requiredBy', label: 'Required by', type: 'date', req: true }, { key: 'budgetMin', label: 'Budget min (monthly gross)', type: 'number' }, { key: 'budgetMax', label: 'Budget max (monthly gross)', type: 'number', req: true },
          { key: 'justification', label: 'Justification', type: 'textarea', req: true, wide: true, hint: 'Why is this post needed (new ward, replacement, workload)?' },
        ]}
        onSubmit={(v) => { act(() => saveRequisition(v, user, form.id), (r) => `Requisition ${r.no} ${form.id ? 'updated' : 'raised and sent for approval'}.`) && setForm(null); }} />}
      {dlg && <ActionDialog title={`${dlg.kind === 'approve' ? 'Approve' : dlg.kind === 'reject' ? 'Reject' : 'Close'} ${dlg.r.no}`} testid="hr-req-act" width={520} confirm={dlg.kind === 'approve' ? 'Approve' : dlg.kind === 'reject' ? 'Reject' : 'Close requisition'} color={dlg.kind === 'approve' ? '#1d7a43' : '#c62828'}
        perm={dlg.kind === 'close' ? 'req.create' : 'req.approve'} fields={[{ key: 'remarks', label: dlg.kind === 'approve' ? 'Remarks' : 'Reason', req: dlg.kind !== 'approve', type: 'textarea' }]} onClose={() => setDlg(null)}
        onSubmit={(v) => { act(() => dlg.kind === 'close' ? closeRequisition(dlg.r.id, user, v.remarks) : decideRequisition(dlg.r.id, dlg.kind === 'approve' ? 'Approve' : 'Reject', user, v.remarks), `Requisition ${dlg.kind === 'approve' ? 'approved' : dlg.kind === 'reject' ? 'rejected' : 'closed'}.`) && setDlg(null); }} />}
      {log && <LogDialog title={log.no} log={log.log} onClose={() => setLog(null)} />}
    </HrPage>
  );
}

// ================================================================ 2. Candidates
export function CandidatesPage() {
  const d = useHr(); const mounted = useMounted(); const user = useHrUser(); const { msg, setMsg, act } = useAct();
  const [q, setQ] = useState(''); const [rq, setRq] = useState(''); const [st, setSt] = useState(''); const [form, setForm] = useState<{ id?: string } | null>(null); const [dlg, setDlg] = useState<Rec | null>(null); const [log, setLog] = useState<Rec | null>(null);
  if (!mounted) return <Loading />;
  const rows = [...d.candidates].filter((c) => (!rq || c.requisitionId === rq) && (!st || c.status === st) && match(q, c.no, c.name, c.phone, c.email)).sort((a, b) => b.no.localeCompare(a.no));
  const existing = form?.id ? byId(d.candidates, form.id) : null; const open = d.requisitions.filter((r) => r.status === 'Approved' && (openPositions(r) > 0 || r.id === existing?.requisitionId));
  return (
    <HrPage title="Candidates" section="1. Recruitment" step={2} testid="hr-cand" info={<Stat label="Candidates in process" value={d.candidates.filter((c) => ['Applied', 'Shortlisted', 'Interview', 'Selected', 'Offered'].includes(c.status)).length} color="#1e9bea" />}>
      <Note msg={msg} testid="hr-cand" />
      <Bar q={q} setQ={setQ} placeholder="Search name, phone, email, number" testid="hr-cand" right={<PBtn perm="candidate.manage" onClick={() => setForm({})} testid="hr-cand-new" disabled={!open.length} title={!open.length ? 'There is no approved requisition with an open position' : undefined}><span>+ Add candidate</span></PBtn>}>
        <select value={rq} onChange={(e) => setRq(e.target.value)} data-testid="hr-cand-req"><option value="">All requisitions</option>{d.requisitions.filter((r) => r.status !== 'Rejected').map((r) => <option key={r.id} value={r.id}>{reqLabel(d, r.id)}</option>)}</select>
        <select value={st} onChange={(e) => setSt(e.target.value)}><option value="">All statuses</option>{['Applied', 'Shortlisted', 'Interview', 'Selected', 'Offered', 'Joined', 'Rejected'].map((s) => <option key={s}>{s}</option>)}</select>
      </Bar>
      {!open.length && <p className="evs-note" style={{ margin: '8px 10px 0' }}>Candidates can be added only against an approved requisition. Approve one in <Link href="/hr/recruitment/requisitions">Manpower Requisition</Link>.</p>}
      <Table testid="hr-cand-table" head={['Candidate', 'Contact', 'Requisition', 'Experience', 'Salary (expected)', 'Source', 'Status', 'Actions']} empty={!rows.length && 'No candidates.'}>
        {rows.map((c) => (
          <tr key={c.id}>
            <td><b>{c.name}</b>{sub(c.no)}</td><td>{c.phone}{sub(c.email)}</td><td>{reqLabel(d, c.requisitionId)}</td><td>{c.experienceYears} yrs{sub(c.qualification)}</td><td>{c.expectedCtc ? inr(c.expectedCtc) : '-'}</td><td>{c.source}</td><td><StatusPill status={c.status} /></td>
            <td style={{ whiteSpace: 'nowrap' }}>
              {c.status === 'Applied' && <><PBtn small perm="candidate.manage" color="#1d7a43" onClick={() => act(() => moveCandidate(c.id, 'Shortlisted', user, ''), `${c.name} shortlisted. Schedule the interview next.`)} testid={`hr-cand-short-${c.id}`}><span>Shortlist</span></PBtn> <PBtn small perm="candidate.manage" color="#0d59a0" onClick={() => setForm({ id: c.id })}><span>Edit</span></PBtn> </>}
              {['Applied', 'Shortlisted', 'Interview', 'Selected', 'Offered'].includes(c.status) && <PBtn small perm="candidate.manage" color="#c62828" onClick={() => setDlg(c)}><span>Reject</span></PBtn>}
              {c.status === 'Shortlisted' && <Link href="/hr/recruitment/interviews" style={{ fontSize: 12, marginLeft: 6 }}>Interview →</Link>} <LogBtn onClick={() => setLog(c)} />
            </td>
          </tr>
        ))}
      </Table>
      {form && <FormDialog title={form.id ? `Edit ${existing?.name}` : 'Add candidate'} testid="hr-cand-form" perm="candidate.manage" onClose={() => setForm(null)} initial={existing ? { ...existing } : { requisitionId: open.length === 1 ? open[0].id : '', source: 'Job portal' }}
        fields={[
          { key: 'requisitionId', label: 'Requisition', type: 'select', req: true, wide: true, options: opts(open, (r) => reqLabel(d, r.id)), disabled: !!form.id },
          { key: 'name', label: 'Full name', req: true }, { key: 'phone', label: 'Mobile', req: true }, { key: 'email', label: 'Email', req: true }, { key: 'qualification', label: 'Qualification', req: true },
          { key: 'experienceYears', label: 'Experience (years)', type: 'number', req: true }, { key: 'source', label: 'Source', type: 'select', req: true, options: SOURCES.map((x) => ({ v: x, l: x })) },
          { key: 'currentCtc', label: 'Current salary / month', type: 'number' }, { key: 'expectedCtc', label: 'Expected salary / month', type: 'number' },
        ]}
        onSubmit={(v) => { if (act(() => saveCandidate(v, user, form.id), (c) => `Candidate ${c.name} (${c.no}) saved.`)) { setForm(null); setQ(''); setRq(''); setSt(''); } }} />}
      {dlg && <ActionDialog title={`Reject ${dlg.name}`} testid="hr-cand-rej" confirm="Reject candidate" color="#c62828" perm="candidate.manage" fields={[{ key: 'r', label: 'Reason', req: true, type: 'textarea' }]} onClose={() => setDlg(null)}
        onSubmit={(v) => { act(() => moveCandidate(dlg.id, 'Rejected', user, v.r), 'Candidate rejected.') && setDlg(null); }} />}
      {log && <LogDialog title={log.name} log={log.log} onClose={() => setLog(null)} />}
    </HrPage>
  );
}

// ================================================================ 3. Interviews
export function InterviewsPage() {
  const d = useHr(); const mounted = useMounted(); const user = useHrUser(); const { msg, act } = useAct();
  const [form, setForm] = useState<{ candidateId?: string } | null>(null); const [rec, setRec] = useState<Rec | null>(null); const [can_, setCan] = useState<Rec | null>(null);
  if (!mounted) return <Loading />;
  const ready = d.candidates.filter((c) => ['Shortlisted', 'Interview'].includes(c.status));
  const ivs = [...d.interviews].sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
  const panelPool = d.employees.filter((e) => e.status === 'Active');
  return (
    <HrPage title="Interviews" section="1. Recruitment" step={3} testid="hr-iv" info={<Stat label="Scheduled" value={d.interviews.filter((i) => i.status === 'Scheduled').length} color="#1e9bea" />}>
      <Note msg={msg} testid="hr-iv" />
      <div style={{ padding: '10px 14px 0' }}>
        <h4 style={{ fontSize: 13, fontWeight: 700, color: '#0d3b6e', margin: '0 0 6px' }}>Shortlisted candidates (ready for interview)</h4>
        <Table testid="hr-iv-ready" head={['Candidate', 'Requisition', 'Rounds done', 'Status', '']} empty={!ready.length && 'No shortlisted candidates. Shortlist candidates in the Candidates step.'}>
          {ready.map((c) => { const done = d.interviews.filter((i) => i.candidateId === c.id && i.status === 'Completed'); return (
            <tr key={c.id}><td><b>{c.name}</b>{sub(c.no)}</td><td>{reqLabel(d, c.requisitionId)}</td><td>{done.map((i) => `${i.round.split(' · ')[0]}: ${i.result}`).join(', ') || '-'}</td><td><StatusPill status={c.status} /></td>
              <td><PBtn small perm="interview.manage" onClick={() => setForm({ candidateId: c.id })} testid={`hr-iv-sched-${c.id}`}><span>Schedule interview</span></PBtn></td></tr>); })}
        </Table>
        <h4 style={{ fontSize: 13, fontWeight: 700, color: '#0d3b6e', margin: '10px 0 6px' }}>All interviews</h4>
      </div>
      <Table testid="hr-iv-table" head={['Candidate', 'Round', 'Date and time', 'Panel', 'Score / result', 'Status', 'Actions']} empty={!ivs.length && 'No interviews yet.'}>
        {ivs.map((i) => (
          <tr key={i.id}>
            <td><b>{byId(d.candidates, i.candidateId)?.name}</b>{sub(reqLabel(d, i.requisitionId))}</td><td>{i.round}</td><td>{fmtDate(i.date)} {i.time}{sub(i.mode)}</td><td>{panelNames(d, i.panelIds)}</td>
            <td>{i.status === 'Completed' ? <><b>{i.score}/10</b> <StatusPill status={i.result} />{sub(i.feedback)}</> : '-'}</td><td><StatusPill status={i.status} /></td>
            <td style={{ whiteSpace: 'nowrap' }}>{i.status === 'Scheduled' && <><PBtn small perm="interview.manage" color="#1d7a43" onClick={() => setRec(i)} testid={`hr-iv-rec-${i.id}`}><span>Record result</span></PBtn> <PBtn small perm="interview.manage" color="#6b7480" onClick={() => setCan(i)}><span>Cancel</span></PBtn></>}</td>
          </tr>
        ))}
      </Table>
      {form && <FormDialog title="Schedule interview" testid="hr-iv-form" perm="interview.manage" confirm="Schedule" onClose={() => setForm(null)} initial={{ candidateId: form.candidateId || '', round: '', date: today(), time: '10:00', mode: 'In person', panelIds: [] }}
        fields={[{ key: 'candidateId', label: 'Candidate', type: 'select', req: true, wide: true, options: opts(ready, (c) => `${c.name} · ${reqLabel(d, c.requisitionId)}`) }, { key: 'round', label: 'Round', type: 'select', req: true, options: ROUNDS.map((x) => ({ v: x, l: x })) },
          { key: 'mode', label: 'Mode', type: 'select', req: true, options: ['In person', 'Video call', 'Phone'].map((x) => ({ v: x, l: x })) }, { key: 'date', label: 'Date', type: 'date', req: true }, { key: 'time', label: 'Time', type: 'time', req: true },
          { key: 'panelIds', label: 'Interview panel', type: 'multi', req: true, wide: true, options: opts(panelPool, (e) => empLabel(d, e.id)) }]}
        onSubmit={(v) => { act(() => scheduleInterview(v, user), 'Interview scheduled.') && setForm(null); }} />}
      {rec && <FormDialog title={`Record result · ${byId(d.candidates, rec.candidateId)?.name} · ${rec.round}`} testid="hr-iv-rec" perm="interview.manage" confirm="Save result" width={560} cols={1} onClose={() => setRec(null)} initial={{ score: '', result: '', feedback: '' }}
        fields={[{ key: 'score', label: 'Score (1 to 10)', type: 'number', req: true }, { key: 'result', label: 'Result', type: 'select', req: true, options: ['Passed', 'Failed', 'On Hold'].map((x) => ({ v: x, l: x })) }, { key: 'feedback', label: 'Panel feedback', type: 'textarea', req: true }]}
        onSubmit={(v) => { act(() => recordInterview(rec.id, v as any, user), 'Interview result saved.') && setRec(null); }} />}
      {can_ && <ActionDialog title="Cancel interview" testid="hr-iv-can" confirm="Cancel interview" perm="interview.manage" fields={[{ key: 'r', label: 'Reason', req: true, type: 'textarea' }]} onClose={() => setCan(null)} onSubmit={(v) => { act(() => cancelInterview(can_.id, user, v.r), 'Interview cancelled.') && setCan(null); }} />}
    </HrPage>
  );
}

// ================================================================ 4. Selection and offer
export function SelectionPage() {
  const d = useHr(); const mounted = useMounted(); const user = useHrUser(); const { msg, act } = useAct();
  const [offer, setOffer] = useState<Rec | null>(null); const [dlg, setDlg] = useState<{ kind: string; c: Rec } | null>(null); const [log, setLog] = useState<Rec | null>(null);
  if (!mounted) return <Loading />;
  const rows = d.candidates.filter((c) => ['Interview', 'Selected', 'Offered', 'Joined'].includes(c.status) || c.offerNo).sort((a, b) => b.no.localeCompare(a.no));
  const letter = (c: Rec) => { const rq = byId(d.requisitions, c.requisitionId)!; printDoc({ title: 'Offer of Employment', no: c.offerNo, status: c.offerStatus, meta: [['Candidate', c.name], ['Position', nameOf(d.designations, rq.designationId)], ['Department', nameOf(d.departments, rq.departmentId)], ['Employment type', rq.employmentType], ['Date of joining', fmtDate(c.joiningDate)], ['Offer valid till', fmtDate(c.offerValidTill)]],
    columns: ['Term', 'Detail'], rows: [['Monthly gross salary', inr(c.offeredCtc)], ['Statutory deductions', 'EPF, ESI (if eligible), Professional Tax, Labour Welfare Fund and Income Tax (TDS) as applicable'], ['Documents to bring', 'Aadhaar, PAN, educational and experience certificates, council registration (clinical roles), bank proof, photograph']], notes: 'This offer is subject to verification of the documents and the candidate\'s medical fitness.', signs: ['HR Manager', 'Candidate acceptance'] }); };
  return (
    <HrPage title="Selection and Offer" section="1. Recruitment" step={4} testid="hr-sel" info={<Stat label="Offers accepted, not yet registered" value={d.candidates.filter((c) => c.offerStatus === 'Accepted' && !c.employeeId).length} color="#1d7a43" />}>
      <Note msg={msg} testid="hr-sel" />
      <Table testid="hr-sel-table" head={['Candidate', 'Requisition', 'Interview results', 'Offer', 'Status', 'Actions']} empty={!rows.length && 'No interviewed candidates yet. Complete the interviews first.'}>
        {rows.map((c) => { const ivs = d.interviews.filter((i) => i.candidateId === c.id && i.status === 'Completed'); return (
          <tr key={c.id}>
            <td><b>{c.name}</b>{sub(c.no)}</td><td>{reqLabel(d, c.requisitionId)}</td>
            <td>{ivs.map((i) => <div key={i.id} style={{ fontSize: 12 }}>{i.round.split(' · ')[0]}: {i.score}/10 <StatusPill status={i.result} /></div>)}{!ivs.length && '-'}</td>
            <td>{c.offerNo ? <>{c.offerNo}{sub(`${inr(c.offeredCtc)} · joins ${fmtDate(c.joiningDate)}`)}<StatusPill status={c.offerStatus} /></> : '-'}</td><td><StatusPill status={c.status} /></td>
            <td style={{ whiteSpace: 'nowrap' }}>
              {c.status === 'Interview' && <PBtn small perm="selection.decide" color="#1d7a43" onClick={() => setDlg({ kind: 'select', c })} testid={`hr-sel-select-${c.id}`}><span>Select</span></PBtn>}
              {c.status === 'Selected' && <PBtn small perm="selection.decide" onClick={() => setOffer(c)} testid={`hr-sel-offer-${c.id}`}><span>Make offer</span></PBtn>}
              {c.offerStatus === 'Sent' && <><PBtn small perm="selection.decide" color="#1d7a43" onClick={() => act(() => respondOffer(c.id, true, user, ''), 'Offer accepted. Register the employee next.')} testid={`hr-sel-accept-${c.id}`}><span>Offer accepted</span></PBtn> <PBtn small perm="selection.decide" color="#c62828" onClick={() => setDlg({ kind: 'decline', c })}><span>Declined</span></PBtn></>}
              {c.offerStatus === 'Accepted' && !c.employeeId && <Link href={`/hr/employees?candidate=${c.id}`} style={{ fontSize: 12, fontWeight: 700 }}>Register employee →</Link>}
              {c.offerNo && <PrintBtn onClick={() => letter(c)} />} <LogBtn onClick={() => setLog(c)} />
            </td>
          </tr>); })}
      </Table>
      {offer && <FormDialog title={`Offer to ${offer.name}`} testid="hr-sel-offerform" perm="selection.decide" confirm="Send offer" width={560} cols={1} onClose={() => setOffer(null)} initial={{ offeredCtc: offer.expectedCtc || '', joiningDate: addDays(today(), 15) }}
        intro={<span className="evs-sub">Approved budget for this post: {inr(byId(d.requisitions, offer.requisitionId)?.budgetMin)} - {inr(byId(d.requisitions, offer.requisitionId)?.budgetMax)} per month.</span>}
        fields={[{ key: 'offeredCtc', label: 'Offered monthly gross', type: 'number', req: true }, { key: 'joiningDate', label: 'Date of joining', type: 'date', req: true }]}
        onSubmit={(v) => { act(() => makeOffer(offer.id, v as any, user), (c) => `Offer ${c.offerNo} sent. It is valid till ${fmtDate(c.offerValidTill)}.`) && setOffer(null); }} />}
      {dlg && <ActionDialog title={dlg.kind === 'select' ? `Select ${dlg.c.name}` : `Offer declined by ${dlg.c.name}`} testid="hr-sel-act" confirm={dlg.kind === 'select' ? 'Select candidate' : 'Record decline'} color={dlg.kind === 'select' ? '#1d7a43' : '#c62828'} perm="selection.decide"
        fields={[{ key: 'r', label: dlg.kind === 'select' ? 'Remarks' : 'Reason', req: dlg.kind !== 'select', type: 'textarea' }]} onClose={() => setDlg(null)}
        onSubmit={(v) => { act(() => dlg.kind === 'select' ? selectCandidate(dlg.c.id, user, v.r) : respondOffer(dlg.c.id, false, user, v.r), dlg.kind === 'select' ? 'Candidate selected. Make the offer next.' : 'Decline recorded.') && setDlg(null); }} />}
      {log && <LogDialog title={log.name} log={log.log} onClose={() => setLog(null)} />}
    </HrPage>
  );
}
