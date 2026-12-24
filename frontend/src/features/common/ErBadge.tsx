"use client";
/**
 * Emergency marker shared by the list pages an emergency patient passes through (OT, ICU, lab / radiology, IPD, discharge).
 * Display only. A patient counts as emergency while:
 *  - an Emergency visit (appointment visitType 'Emergency') is today or still checked-in / in consultation, or
 *  - an IPD admission with admission type 'Emergency' is still Admitted.
 * Once the visit is over and the patient is discharged, the badge goes away.
 */
import React from 'react';

export const isEmergencyPatient = (db: any, patientId: unknown): boolean => {
  const pid = String(patientId || '');
  if (!pid || !db) return false;
  const today = new Date().toLocaleDateString('en-CA');
  if ((db.admissions || []).some((a: any) => a.patientId === pid && a.status === 'Admitted' && a.admissionType === 'Emergency')) return true;
  return (db.appointments || []).some((a: any) => a.patientId === pid && a.visitType === 'Emergency'
    && (a.date === today || ['Checked-in', 'In consultation'].includes(String(a.status)))
    && !['Cancelled', 'No-show'].includes(String(a.status)));
};

/** Red row look used for emergency rows in tables. */
export const erRowStyle: React.CSSProperties = { background: '#fff5f5', boxShadow: 'inset 4px 0 0 #d32f2f' };

/** Small red EMERGENCY badge; renders nothing when the patient is not an emergency. */
export function ErBadge({ db, patientId, block = true }: { db: any; patientId: unknown; block?: boolean }) {
  if (!isEmergencyPatient(db, patientId)) return null;
  return <span data-testid="er-badge" style={{ display: block ? 'inline-block' : 'inline', marginTop: block ? 3 : 0, marginLeft: block ? 0 : 6, background: '#d32f2f', color: '#fff', fontSize: 10, fontWeight: 800, padding: '1px 6px', letterSpacing: 0.3, verticalAlign: 'middle' }}>EMERGENCY</span>;
}
