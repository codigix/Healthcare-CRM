/** Diagnosis names for the prescription form: built-in ICD-10 list + names added by doctors / nurses (collection `diagnosisMaster`). */
import { create, getDb, DbError, type Db, type Row } from '@/data/db';
import { ICD10 } from '@/data/consultation';

const norm = (s: unknown) => String(s ?? '').trim().toLowerCase();

export interface DxName { name: string; icd10: string; source: 'ICD-10' | 'Added' | 'Used before'; by?: string }

/** Every diagnosis name to pick from, A-Z, no duplicates (ICD-10 first, then added, then used on earlier visits). */
export function diagnosisNames(db: Db): DxName[] {
  const out: DxName[] = []; const seen = new Set<string>();
  const push = (d: DxName) => { const k = norm(d.name); if (k && !seen.has(k)) { seen.add(k); out.push(d); } };
  for (const [c, n] of ICD10) push({ name: n, icd10: c, source: 'ICD-10' });
  for (const r of (db.diagnosisMaster || []) as Row[]) if (r.status !== 'Inactive') push({ name: String(r.name).trim(), icd10: String(r.icd10 || '').trim(), source: 'Added', by: r.addedBy });
  for (const e of db.encounters || []) for (const d of (e.diagnoses || []) as Row[]) push({ name: String(d?.name || '').trim(), icd10: String(d?.icd10 || '').trim(), source: 'Used before' });
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

/** Adds a diagnosis name to the list (doctor or nurse). Name required (3+ characters), no duplicate name or code. */
export function addDiagnosisName(name: string, icd10: string, by: { name: string; role: string }): Row {
  const n = name.trim().replace(/\s+/g, ' '); const c = icd10.trim().toUpperCase();
  if (n.length < 3) throw new DbError('Enter the diagnosis name (at least 3 characters).');
  if (c && !/^[A-Z][0-9]{2}(\.[0-9A-Z]{1,4})?$/.test(c)) throw new DbError('ICD-10 code looks wrong. Example: J06.9 or I10. Leave it empty if not known.');
  const db = getDb(); const list = diagnosisNames(db);
  const same = list.find((d) => norm(d.name) === norm(n));
  if (same) throw new DbError(`"${same.name}" is already in the list.`);
  const code = c ? list.find((d) => norm(d.icd10) === norm(c)) : undefined;
  if (code) throw new DbError(`ICD-10 ${c} is already used for "${code.name}".`);
  return create('diagnosisMaster', { name: n, icd10: c, status: 'Active', addedBy: by.name, addedByRole: by.role, addedAt: new Date().toISOString() }) as Row;
}
