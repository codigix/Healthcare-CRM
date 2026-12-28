"use client";

import React, { useEffect, useState } from 'react';
import { isActiveInHr, syncStaffFromHr } from '@/data/hrToStaff';
import { KeyRound, Users } from 'lucide-react';
import Modal from '@/components/UI/Modal';
import AdminCrud from '@/features/admin/AdminCrud';
import { staffDef } from '@/features/admin/defs';
import { DbError, type Row } from '@/data/db';
import { LOGIN_TYPES, saveStaffLogin } from '@/data/localAuth';
import { Field, btnGhost, btnPrimary, inputCls } from '@/features/reception/parts';

/** Gives a doctor or nurse a login (email + password) so they can sign in to their own dashboard. */
function LoginAccessModal({ staff, onClose, onSaved }: { staff: Row | null; onClose: () => void; onSaved: (msg: string) => void }) {
  const [email, setEmail] = useState(''); const [pw, setPw] = useState(''); const [pw2, setPw2] = useState(''); const [enabled, setEnabled] = useState(true);
  const [err, setErr] = useState(''); const [show, setShow] = useState(false);
  const [forId, setForId] = useState('');
  if (staff && forId !== staff.id) { setForId(staff.id); setEmail(staff.loginEmail || staff.email || ''); setPw(''); setPw2(''); setEnabled(staff.loginEnabled ? staff.loginEnabled === 'Yes' : true); setErr(''); setShow(false); }
  if (!staff) return null;
  const hasLogin = !!staff.passwordHash;
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (pw !== pw2) return setErr('The two passwords do not match');
    try { saveStaffLogin({ staffId: staff.id, email, password: pw, enabled }); onSaved(`Login ${hasLogin ? 'updated' : 'created'} for ${staff.name}. They can now sign in with ${email.trim().toLowerCase()}.`); onClose(); }
    catch (x) { setErr(x instanceof DbError ? x.message : 'Could not save the login'); }
  };
  return (
    <Modal isOpen onClose={onClose} title={`Login access: ${staff.name}`} size="lg" className="ecl-crud">
      <form onSubmit={submit} noValidate className="space-y-4" data-testid="login-form">
        <p className="text-sm text-gray-400">{staff.staffType} · {staff.designation}. With this login they open their own {staff.staffType === 'Nurse' ? 'nursing' : 'doctor'} dashboard. {hasLogin ? 'Leave the password empty to keep the current one.' : 'Set a password for the first time.'}</p>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Login email" required half={false}><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} data-testid="login-email" autoComplete="off" /></Field>
          <Field label={hasLogin ? 'New password' : 'Password'} required={!hasLogin}><input type={show ? 'text' : 'password'} value={pw} onChange={(e) => setPw(e.target.value)} className={inputCls} data-testid="login-pw" autoComplete="new-password" /></Field>
          <Field label="Confirm password" required={!hasLogin}><input type={show ? 'text' : 'password'} value={pw2} onChange={(e) => setPw2(e.target.value)} className={inputCls} data-testid="login-pw2" autoComplete="new-password" /></Field>
        </div>
        <div className="flex flex-wrap gap-6 text-sm text-gray-300">
          <label className="flex items-center gap-2"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Show password</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} data-testid="login-enabled" /> Login is switched on</label>
        </div>
        {err && <p className="text-sm text-red-500 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2" role="alert">{err}</p>}
        <p className="text-xs text-gray-500">The password is saved as a one-way hash in the browser data, so it cannot be read back. Tell the doctor the password in person; if they forget it, set a new one here.</p>
        <div className="flex justify-end gap-3"><button type="button" onClick={onClose} className={btnGhost}>Cancel</button><button type="submit" className={btnPrimary} data-testid="login-save">{hasLogin ? 'Save login' : 'Create login'}</button></div>
      </form>
    </Modal>
  );
}

export default function DoctorStaffMasterPage() {
  const [target, setTarget] = useState<Row | null>(null);
  const [toast, setToast] = useState('');
  // People registered in HR (doctors, nurses, others) are listed here too, so both masters show the same people.
  useEffect(() => { try { syncStaffFromHr(); } catch { /* HR data not available: keep the list as it is */ } }, []);
  return (
    <>
      {toast && <div className="fixed top-20 right-6 z-[100] max-w-md px-4 py-3 rounded-lg text-sm border shadow-xl bg-emerald-50 border-emerald-300 text-emerald-700" role="status" data-testid="login-toast">{toast} <button onClick={() => setToast('')} className="ml-2 underline text-xs">Dismiss</button></div>}
      <AdminCrud collection="staff" title="Doctor & Staff Master" singular="Staff member" icon={Users} {...staffDef}
        description="Doctors, nurses and staff, the department each one belongs to, and the role they hold in the hospital. Use the key button to give a doctor or nurse a login."
        whyNotDelete={(r) => (isActiveInHr(r) ? `${r.name} is still an active employee in HR, so the person would be added here again. Relieve them in HR first, or set the status here to Inactive.` : undefined)}
        rowActions={(r) => (LOGIN_TYPES.includes(r.staffType)
          ? <button type="button" title="Login access" onClick={() => setTarget(r)} data-testid={`login-btn-${r.employeeId}`} className="flex items-center gap-1 px-2 py-1 rounded text-xs font-medium text-blue-500 hover:bg-blue-500/10"><KeyRound size={13} />{r.passwordHash ? 'Login' : 'Create login'}</button>
          : null)} />
      <LoginAccessModal staff={target} onClose={() => setTarget(null)} onSaved={(m) => { setToast(m); setTimeout(() => setToast(''), 8000); }} />
    </>
  );
}
