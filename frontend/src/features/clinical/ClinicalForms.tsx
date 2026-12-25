"use client";

import React, { useState } from 'react';
import Modal from '@/components/UI/Modal';
import { DbError, type Row } from '@/data/db';
import { LAB_TESTS, RADIOLOGY_TESTS, orderTest, recordResult } from '@/data/clinical';
import { Field, SearchSelect, btnGhost, btnPrimary, inputCls } from '@/features/reception/parts';

const msg = (e: unknown) => (e instanceof DbError ? e.message : 'Something went wrong. Please try again.');

interface Ctx { patientId: string; doctorId: string; doctors: { id: string; name: string }[]; appointmentId?: string }


export function OrderTestModal({ open, onClose, ctx, onDone }: { open: boolean; onClose: () => void; ctx: Ctx; onDone: (m: string) => void }) {
  const [category, setCategory] = useState('Laboratory'); const [test, setTest] = useState(''); const [priority, setPriority] = useState('Routine'); const [notes, setNotes] = useState(''); const [doctor, setDoctor] = useState(ctx.doctorId); const [err, setErr] = useState('');
  if (!open) return null;
  const tests = category === 'Laboratory' ? LAB_TESTS : RADIOLOGY_TESTS;
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!test.trim()) return setErr('Choose or type the test');
    try { orderTest({ patientId: ctx.patientId, doctorId: doctor || ctx.doctorId, appointmentId: ctx.appointmentId, category, testName: test.trim(), priority, notes }); onDone(`${category} test ordered: ${test.trim()}`); onClose(); }
    catch (x) { setErr(msg(x)); }
  };
  return (
    <Modal isOpen onClose={onClose} title="Order lab or radiology test" size="lg">
      <form onSubmit={submit} noValidate className="space-y-4" data-testid="order-form">
        <div className="grid grid-cols-2 gap-4">
          {!ctx.doctorId && <Field label="Ordering doctor" required half={false}><SearchSelect value={doctor} onChange={setDoctor} placeholder="Select doctor" options={ctx.doctors.map((d) => ({ value: d.id, label: d.name }))} /></Field>}
          <Field label="Category" required><select value={category} onChange={(e) => { setCategory(e.target.value); setTest(''); }} className={inputCls} data-testid="order-category"><option>Laboratory</option><option>Radiology</option></select></Field>
          <Field label="Priority"><select value={priority} onChange={(e) => setPriority(e.target.value)} className={inputCls}><option>Routine</option><option>Urgent</option><option>Emergency</option></select></Field>
          <Field label="Test" required half={false}><SearchSelect value={test} onChange={setTest} placeholder="Choose a test" testId="order-test-pick" options={tests.map((t) => ({ value: t, label: t }))} /></Field>
          <Field label="Clinical notes" half={false}><input value={notes} onChange={(e) => setNotes(e.target.value)} className={inputCls} placeholder="Why the test is needed" /></Field>
        </div>
        {err && <p className="text-sm text-red-500 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2" role="alert">{err}</p>}
        <div className="flex justify-end gap-3"><button type="button" onClick={onClose} className={btnGhost}>Cancel</button><button type="submit" className={btnPrimary} data-testid="order-save">Order test</button></div>
      </form>
    </Modal>
  );
}

export function ResultModal({ order, onClose, onDone }: { order: Row | null; onClose: () => void; onDone: (m: string) => void }) {
  const [result, setResult] = useState(''); const [file, setFile] = useState<{ name: string; size: number; data: string } | null>(null); const [err, setErr] = useState('');
  if (!order) return null;
  const pick = (f?: File) => {
    if (!f) return;
    if (!['application/pdf', 'image/jpeg', 'image/png'].includes(f.type)) return setErr('Only PDF, JPG or PNG reports are allowed');
    if (f.size > 1024 * 1024) return setErr('The report is larger than 1 MB. Browser storage is limited.');
    const r = new FileReader(); r.onload = () => { setErr(''); setFile({ name: f.name, size: f.size, data: String(r.result) }); }; r.readAsDataURL(f);
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    try { recordResult(order.id, { result, fileName: file?.name, fileSize: file?.size, fileData: file?.data }); onDone(`Result saved for ${order.testName}`); onClose(); } catch (x) { setErr(msg(x)); }
  };
  return (
    <Modal isOpen onClose={onClose} title={`Result: ${order.testName}`} size="lg">
      <form onSubmit={submit} noValidate className="space-y-4" data-testid="result-form">
        <Field label="Result / findings" half={false}><textarea rows={4} value={result} onChange={(e) => setResult(e.target.value)} className={inputCls} data-testid="result-text" placeholder="Values, impression or report summary" /></Field>
        <Field label="Report file" help="PDF, JPG or PNG, up to 1 MB (optional)" half={false}><input type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => pick(e.target.files?.[0])} className={inputCls} data-testid="result-file" /></Field>
        {file && <p className="text-xs text-gray-500">Attached: {file.name}</p>}
        {err && <p className="text-sm text-red-500 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2" role="alert">{err}</p>}
        <div className="flex justify-end gap-3"><button type="button" onClick={onClose} className={btnGhost}>Cancel</button><button type="submit" className={btnPrimary} data-testid="result-save">Save result</button></div>
      </form>
    </Modal>
  );
}
