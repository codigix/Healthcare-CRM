"use client";

import React, { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { FileText } from 'lucide-react';
import AdminCrud, { type AdminCrudProps } from '@/features/admin/AdminCrud';
import { update, DbError } from '@/data/db';
import { fullName } from '@/data/receptionActions';
import { DOC_TYPES } from '@/data/lists';
import { fmtDate } from '@/data/actions';
import FileImage from '@/components/FileImage';
import { Pill, SmallBtn, openDataUrl } from '@/features/reception/parts';

const patientOpt = { col: 'patients' as const, label: (r: any) => `${fullName(r)} (${r.uhid})` };
const patientCol = (r: any, db: any) => { const p = db.patients.find((x: any) => x.id === r.patientId); return p ? `${fullName(p)} (${p.uhid})` : ''; };

const def: Pick<AdminCrudProps, 'columns' | 'fields' | 'stats' | 'filters'> = {
  columns: [
    { header: 'Patient', value: patientCol }, { header: 'Type', key: 'docType' }, { header: 'Title', key: 'title' }, { header: 'File', key: 'fileName', render: (r) => (r.fileData ? (r.fileData.startsWith('data:image') ? <button type="button" onClick={() => openDataUrl(r.fileData)} className="flex items-center gap-2 text-blue-400 underline text-left"><FileImage src={r.fileData} className="w-9 h-9 rounded object-cover" />{r.fileName}</button> : <button type="button" onClick={() => openDataUrl(r.fileData)} className="text-blue-400 underline text-left">{r.fileName}</button>) : <span>{r.fileName}</span>) },
    { header: 'Size', value: (r) => (r.fileSize ? `${Math.max(1, Math.round(Number(r.fileSize) / 1024))} KB` : '') }, { header: 'Added', value: (r) => fmtDate(r.createdAt) },
    { header: 'Verified', key: 'verified', render: (r) => <Pill value={r.verified === 'Yes' ? 'Cleared' : 'Pending'} label={r.verified === 'Yes' ? 'Verified' : 'Not verified'} /> },
  ],
  fields: [
    { name: 'patientId', label: 'Patient', type: 'select', required: true, from: patientOpt, lockOnEdit: true },
    { name: 'docType', label: 'Document type', type: 'select', options: DOC_TYPES, required: true, half: true }, { name: 'title', label: 'Title', required: true, half: true, placeholder: 'e.g. Aadhaar card' },
    { name: 'fileName', label: 'File', type: 'file', required: true, help: 'PDF, JPG or PNG, up to 1 MB. The file is saved and shows on the patient profile.' },
    { name: 'verified', label: 'Verified by reception', type: 'select', options: ['No', 'Yes'], half: true }, { name: 'notes', label: 'Notes', type: 'textarea' },
  ],
  stats: [
    { label: 'Documents', value: (r) => r.length, color: 'text-blue-400' }, { label: 'Patients with documents', value: (r) => new Set(r.map((x) => x.patientId)).size, color: 'text-emerald-400' },
    { label: 'Verified', value: (r) => r.filter((x) => x.verified === 'Yes').length, color: 'text-indigo-400' }, { label: 'Not verified', value: (r) => r.filter((x) => x.verified !== 'Yes').length, color: 'text-amber-400' },
  ],
  filters: [
    { label: 'patients', options: (db) => db.patients.map((p) => ({ value: p.id, label: `${fullName(p)} (${p.uhid})` })), match: (r, v) => r.patientId === v },
    { label: 'types', options: DOC_TYPES, match: (r, v) => r.docType === v },
  ],
};

function Inner() {
  const patient = useSearchParams().get('patient') || '';
  return (
    <div className="evs evs-crud" data-testid="documents-page">
      <h1 className="evs-h1">Patient Documents</h1>
      <div className="evs-info"><span style={{ marginRight: 'auto', fontWeight: 700, fontSize: 13 }}>Patient Documents · ID proofs, insurance cards, referral letters and consent forms collected at the desk</span></div>
      {patient && <p className="evs-note">Showing the documents of one patient. Clear the patient filter to see everyone's.</p>}
      <div className="evs-crud-body"><AdminCrud embedded collection="patientDocuments" title="Documents" singular="Document" icon={FileText} {...def} addLabel="Add document" initialFilters={patient ? { 0: patient } : undefined}
        defaults={() => ({ patientId: patient, verified: 'No', docType: 'Identity Proof' })} description="Choose a file, say what it is, and mark it verified once the original has been seen."
        rowActions={(r, _db, notify) => (r.verified === 'Yes' ? null : <SmallBtn tone="green" onClick={() => { try { update('patientDocuments', r.id, { verified: 'Yes' }); notify('ok', 'Document marked as verified'); } catch (e) { notify('err', e instanceof DbError ? e.message : 'Could not update'); } }}>Verify</SmallBtn>)} /></div>
    </div>
  );
}
export default function PatientDocumentsPage() { return <Suspense fallback={<div className="evs"><p className="evs-hint">Loading...</p></div>}><Inner /></Suspense>; }

