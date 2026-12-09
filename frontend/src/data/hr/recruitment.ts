/** Manpower requirement -> recruitment -> interview -> selection / offer. Registration of the selected candidate is in employees.ts. */
import { type Actor, type HrDb, type Rec, HrError, actorName, addDays, blank, byId, commit, docNo, empLabel, logTo, norm, nowIso, today, uid } from './store';

export const REQ_TYPES = ['Permanent', 'Contract', 'Consultant', 'Probation', 'Part-time'];
export const SOURCES = ['Job portal', 'Walk-in', 'Referral', 'Campus', 'Consultancy', 'Internal'];
export const ROUNDS = ['Round 1 · Technical', 'Round 2 · HR', 'Round 3 · Management'];

// ---------------------------------------------------------------- requisitions
export const openPositions = (r: Rec) => Math.max(0, r.positions - (r.filled || 0));
export function saveRequisition(f: Rec, user: Actor, id?: string) {
  return commit((d) => {
    const e: Record<string, string> = {};
    if (!byId(d.departments, f.departmentId)) e.departmentId = 'Choose the department';
    const dg = byId(d.designations, f.designationId); if (!dg) e.designationId = 'Choose the designation'; else if (!e.departmentId && dg.departmentId !== f.departmentId) e.designationId = 'This designation belongs to another department';
    if (!(Number.isInteger(Number(f.positions)) && Number(f.positions) >= 1 && Number(f.positions) <= 50)) e.positions = 'Positions must be a whole number from 1 to 50';
    if (!REQ_TYPES.includes(f.employmentType)) e.employmentType = 'Choose the employment type';
    if (!f.requiredBy) e.requiredBy = 'Required-by date is required'; else if (f.requiredBy < today()) e.requiredBy = 'Required-by date cannot be in the past';
    if (blank(f.justification) || String(f.justification).trim().length < 10) e.justification = 'Give the justification (at least 10 characters)';
    if (Number(f.budgetMin) < 0 || Number(f.budgetMax) < 0) e.budgetMax = 'Budget cannot be negative'; else if (!(Number(f.budgetMax) > 0)) e.budgetMax = 'Maximum monthly budget is required'; else if (Number(f.budgetMin) > Number(f.budgetMax)) e.budgetMin = 'Minimum cannot be more than maximum';
    const k = Object.keys(e); if (k.length) throw new HrError(k.length === 1 ? e[k[0]] : `Please correct the ${k.length} fields marked in red`);
    const row = { departmentId: f.departmentId, designationId: f.designationId, positions: Number(f.positions), employmentType: f.employmentType, requiredBy: f.requiredBy, justification: String(f.justification).trim(), budgetMin: Number(f.budgetMin || 0), budgetMax: Number(f.budgetMax) };
    if (!id) {
      const dup = d.requisitions.find((r) => r.departmentId === f.departmentId && r.designationId === f.designationId && ['Pending Approval', 'Approved'].includes(r.status) && openPositions(r) > 0);
      if (dup) throw new HrError(`Requisition ${dup.no} for the same post is already ${dup.status.toLowerCase()}`);
      const r = { id: uid('rq'), no: docNo(d, 'REQ'), ...row, filled: 0, status: 'Pending Approval', createdBy: actorName(user), createdAt: nowIso(), log: [] }; logTo(r, user, 'Raised', `${row.positions} position(s)`); d.requisitions.push(r); return r;
    }
    const r = byId(d.requisitions, id); if (!r) throw new HrError('Requisition no longer exists'); if (r.status !== 'Pending Approval') throw new HrError(`A ${r.status} requisition cannot be edited`);
    Object.assign(r, row); logTo(r, user, 'Edited'); return r;
  });
}
export function decideRequisition(id: string, decision: 'Approve' | 'Reject', user: Actor, remarks: string) {
  return commit((d) => {
    const r = byId(d.requisitions, id); if (!r) throw new HrError('Requisition no longer exists'); if (r.status !== 'Pending Approval') throw new HrError(`This requisition is ${r.status}`);
    if (r.createdBy === actorName(user) && user?.role !== 'HR Admin') throw new HrError('You cannot approve a requisition you raised yourself');
    if (decision === 'Reject' && blank(remarks)) throw new HrError('Give the reason for rejecting');
    r.status = decision === 'Approve' ? 'Approved' : 'Rejected'; r.approvedBy = actorName(user); r.approvedAt = nowIso(); r.remarks = String(remarks || '').trim(); logTo(r, user, r.status, remarks); return r;
  });
}
export function closeRequisition(id: string, user: Actor, reason: string) {
  return commit((d) => {
    const r = byId(d.requisitions, id); if (!r) throw new HrError('Requisition no longer exists'); if (r.status !== 'Approved') throw new HrError(`A ${r.status} requisition cannot be closed`); if (blank(reason)) throw new HrError('Give the reason');
    const live = d.candidates.filter((c) => c.requisitionId === id && ['Applied', 'Shortlisted', 'Interview', 'Selected', 'Offered'].includes(c.status)); if (live.length) throw new HrError(`${live.length} candidate(s) are still in the process. Reject or finish them first.`);
    r.status = 'Closed'; logTo(r, user, 'Closed', reason); return r;
  });
}

// ---------------------------------------------------------------- candidates
export function saveCandidate(f: Rec, user: Actor, id?: string) {
  return commit((d) => {
    const rq = byId(d.requisitions, f.requisitionId); const e: Record<string, string> = {};
    if (!rq) e.requisitionId = 'Choose the requisition'; else if (rq.status !== 'Approved') e.requisitionId = `Requisition ${rq.no} is ${rq.status}; only approved requisitions can take candidates`; else if (!id && openPositions(rq) <= 0) e.requisitionId = 'All positions of this requisition are filled';
    if (blank(f.name) || !/^[A-Za-z .'-]{3,60}$/.test(String(f.name).trim())) e.name = 'Enter the candidate name (letters only)';
    if (!/^[6-9]\d{9}$/.test(String(f.phone || '').trim())) e.phone = 'Mobile number must be 10 digits starting with 6 to 9';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(f.email || '').trim())) e.email = 'Enter a valid email address';
    if (blank(f.qualification)) e.qualification = 'Qualification is required';
    if (!(Number(f.experienceYears) >= 0 && Number(f.experienceYears) <= 50) || blank(f.experienceYears)) e.experienceYears = 'Experience must be 0 to 50 years';
    if (!SOURCES.includes(f.source)) e.source = 'Choose the source';
    if (!blank(f.expectedCtc) && !(Number(f.expectedCtc) > 0)) e.expectedCtc = 'Expected salary must be above 0';
    const dup = d.candidates.find((c) => c.id !== id && c.requisitionId === f.requisitionId && (norm(c.email) === norm(f.email) || c.phone === String(f.phone).trim()) && c.status !== 'Rejected');
    if (dup) e.phone = `${dup.name} (${dup.no}) is already in this requisition with the same phone or email`;
    const k = Object.keys(e); if (k.length) throw new HrError(k.length === 1 ? e[k[0]] : `Please correct the ${k.length} fields marked in red`);
    const row = { requisitionId: f.requisitionId, name: String(f.name).trim(), phone: String(f.phone).trim(), email: String(f.email).trim(), qualification: String(f.qualification).trim(), experienceYears: Number(f.experienceYears), source: f.source, currentCtc: Number(f.currentCtc || 0), expectedCtc: Number(f.expectedCtc || 0) };
    if (!id) { const c = { id: uid('c'), no: docNo(d, 'CAN'), ...row, status: 'Applied', appliedAt: nowIso(), log: [] }; logTo(c, user, 'Applied', byId(d.requisitions, c.requisitionId)?.no); d.candidates.push(c); return c; }
    const c = byId(d.candidates, id); if (!c) throw new HrError('Candidate no longer exists'); if (!['Applied', 'Shortlisted'].includes(c.status)) throw new HrError(`A candidate in "${c.status}" cannot be edited`); Object.assign(c, row); logTo(c, user, 'Edited'); return c;
  });
}
export function moveCandidate(id: string, to: 'Shortlisted' | 'Rejected', user: Actor, remarks: string) {
  return commit((d) => {
    const c = byId(d.candidates, id); if (!c) throw new HrError('Candidate no longer exists');
    if (to === 'Shortlisted') { if (c.status !== 'Applied') throw new HrError(`Only an applied candidate can be shortlisted (this one is ${c.status})`); }
    else { if (['Joined', 'Rejected'].includes(c.status)) throw new HrError(`This candidate is already ${c.status}`); if (c.offerStatus === 'Accepted') throw new HrError('The offer is accepted. Withdraw the offer instead.'); if (blank(remarks)) throw new HrError('Give the reason for rejecting'); d.interviews.filter((i) => i.candidateId === id && i.status === 'Scheduled').forEach((i) => { i.status = 'Cancelled'; }); }
    c.status = to; logTo(c, user, to, remarks); return c;
  });
}

// ---------------------------------------------------------------- interviews
export function scheduleInterview(f: Rec, user: Actor) {
  return commit((d) => {
    const c = byId(d.candidates, f.candidateId); if (!c) throw new HrError('Choose the candidate');
    if (!['Shortlisted', 'Interview'].includes(c.status)) throw new HrError(`Only shortlisted candidates can be interviewed (this one is ${c.status})`);
    if (!ROUNDS.includes(f.round)) throw new HrError('Choose the round'); if (!f.date) throw new HrError('Interview date is required'); if (f.date < today()) throw new HrError('Interview date cannot be in the past'); if (!f.time) throw new HrError('Interview time is required');
    const panel: string[] = f.panelIds || []; if (!panel.length) throw new HrError('Choose at least one panel member'); if (panel.some((p) => !byId(d.employees, p))) throw new HrError('A panel member no longer exists');
    if (d.interviews.some((i) => i.candidateId === c.id && i.round === f.round && i.status !== 'Cancelled')) throw new HrError(`${f.round} is already scheduled or done for ${c.name}`);
    const done = d.interviews.filter((i) => i.candidateId === c.id && i.status === 'Completed'); const idx = ROUNDS.indexOf(f.round);
    if (idx > 0 && !done.some((i) => i.round === ROUNDS[idx - 1] && i.result === 'Passed')) throw new HrError(`${ROUNDS[idx - 1]} must be passed before ${f.round}`);
    const busy = d.interviews.find((i) => i.status === 'Scheduled' && i.date === f.date && i.time === f.time && i.panelIds.some((p: string) => panel.includes(p)));
    if (busy) throw new HrError(`A panel member already has an interview at ${f.time} on ${f.date}`);
    const iv = { id: uid('iv'), candidateId: c.id, requisitionId: c.requisitionId, round: f.round, date: f.date, time: f.time, mode: f.mode || 'In person', panelIds: panel, status: 'Scheduled', score: '', feedback: '', result: '', createdBy: actorName(user), createdAt: nowIso() };
    d.interviews.push(iv); c.status = 'Interview'; logTo(c, user, 'Interview scheduled', `${f.round} on ${f.date} ${f.time}`); return iv;
  });
}
export function recordInterview(id: string, f: { score: string | number; feedback: string; result: string }, user: Actor) {
  return commit((d) => {
    const iv = byId(d.interviews, id); if (!iv) throw new HrError('Interview no longer exists'); if (iv.status !== 'Scheduled') throw new HrError(`This interview is ${iv.status}`);
    if (iv.date > today()) throw new HrError('The interview date has not come yet');
    if (!(Number(f.score) >= 1 && Number(f.score) <= 10)) throw new HrError('Score must be from 1 to 10'); if (blank(f.feedback) || String(f.feedback).trim().length < 5) throw new HrError('Write the panel feedback');
    if (!['Passed', 'Failed', 'On Hold'].includes(f.result)) throw new HrError('Choose the result');
    Object.assign(iv, { score: Number(f.score), feedback: String(f.feedback).trim(), result: f.result, status: 'Completed', recordedBy: actorName(user), recordedAt: nowIso() });
    const c = byId(d.candidates, iv.candidateId); if (c) logTo(c, user, `${iv.round}: ${f.result}`, `Score ${f.score}/10`); return iv;
  });
}
export function cancelInterview(id: string, user: Actor, reason: string) {
  return commit((d) => { const iv = byId(d.interviews, id); if (!iv) throw new HrError('Interview no longer exists'); if (iv.status !== 'Scheduled') throw new HrError(`This interview is ${iv.status}`); if (blank(reason)) throw new HrError('Give the reason'); iv.status = 'Cancelled'; iv.cancelReason = reason.trim(); const c = byId(d.candidates, iv.candidateId); if (c && c.status === 'Interview' && !d.interviews.some((x) => x.candidateId === c.id && x.status !== 'Cancelled')) c.status = 'Shortlisted'; return iv; });
}

// ---------------------------------------------------------------- selection and offer
export function selectCandidate(id: string, user: Actor, remarks: string) {
  return commit((d) => {
    const c = byId(d.candidates, id); if (!c) throw new HrError('Candidate no longer exists'); if (c.status !== 'Interview') throw new HrError(`Only a candidate who has been interviewed can be selected (this one is ${c.status})`);
    const rq = byId(d.requisitions, c.requisitionId); if (!rq || rq.status !== 'Approved') throw new HrError('The requisition is no longer open');
    const ivs = d.interviews.filter((i) => i.candidateId === id); if (ivs.some((i) => i.status === 'Scheduled')) throw new HrError('An interview is still pending'); const passed = ivs.filter((i) => i.result === 'Passed'); if (!passed.length) throw new HrError('The candidate has not passed any interview round');
    if (ivs.some((i) => i.status === 'Completed' && i.result !== 'Passed' && i.round === ivs.filter((x) => x.status === 'Completed').sort((a, b) => b.round.localeCompare(a.round))[0].round)) throw new HrError('The last interview round was not passed');
    const sel = d.candidates.filter((x) => x.requisitionId === rq.id && ['Selected', 'Offered'].includes(x.status) || (x.requisitionId === rq.id && x.offerStatus === 'Accepted' && !x.employeeId)).length;
    if ((rq.filled || 0) + sel >= rq.positions) throw new HrError('All positions are already covered by selected candidates');
    c.status = 'Selected'; c.selectedBy = actorName(user); c.selectedAt = nowIso(); logTo(c, user, 'Selected', remarks); return c;
  });
}
export function makeOffer(id: string, f: { offeredCtc: string | number; joiningDate: string }, user: Actor) {
  return commit((d) => {
    const c = byId(d.candidates, id); if (!c) throw new HrError('Candidate no longer exists'); if (c.status !== 'Selected') throw new HrError(`An offer can be made only to a selected candidate (this one is ${c.status})`);
    const rq = byId(d.requisitions, c.requisitionId)!; if (!(Number(f.offeredCtc) > 0)) throw new HrError('Offered monthly gross must be above 0');
    if (rq.budgetMax && Number(f.offeredCtc) > rq.budgetMax) throw new HrError(`Offer is above the approved budget of Rs. ${rq.budgetMax} per month. Get the requisition revised first.`);
    if (!f.joiningDate) throw new HrError('Joining date is required'); if (f.joiningDate <= today()) throw new HrError('Joining date must be after today');
    Object.assign(c, { status: 'Offered', offerNo: docNo(d, 'OFR'), offeredCtc: Number(f.offeredCtc), joiningDate: f.joiningDate, offerStatus: 'Sent', offerValidTill: addDays(today(), 7), offeredBy: actorName(user) }); logTo(c, user, 'Offer sent', `${c.offerNo} Rs. ${c.offeredCtc}`); return c;
  });
}
export function respondOffer(id: string, accepted: boolean, user: Actor, remarks: string) {
  return commit((d) => {
    const c = byId(d.candidates, id); if (!c) throw new HrError('Candidate no longer exists'); if (c.offerStatus !== 'Sent') throw new HrError('There is no open offer for this candidate');
    if (accepted && c.offerValidTill < today()) throw new HrError(`The offer expired on ${c.offerValidTill}. Make a new offer.`);
    if (!accepted && blank(remarks)) throw new HrError('Give the reason the offer was declined');
    c.offerStatus = accepted ? 'Accepted' : 'Declined'; if (!accepted) c.status = 'Rejected'; logTo(c, user, accepted ? 'Offer accepted' : 'Offer declined', remarks); return c;
  });
}
export const reqLabel = (d: HrDb, id: string) => { const r = byId(d.requisitions, id); return r ? `${r.no} · ${byId(d.designations, r.designationId)?.name} (${byId(d.departments, r.departmentId)?.name})` : '-'; };
export const panelNames = (d: HrDb, ids: string[]) => ids.map((i) => empLabel(d, i)).join(', ');
