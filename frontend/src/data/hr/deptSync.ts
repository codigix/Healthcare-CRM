/**
 * Brings every department of the Hospital Administration Department Master into the HR Departments master, so both lists match.
 * It only ADDS: HR's own departments (and the employees / designations that use them) are never changed or removed.
 */
import { getDb } from '@/data/db';
import { commit, getHr, norm, type Rec } from './store';

export function syncDepartmentsFromAdmin() {
  if (typeof window === 'undefined') return;
  let adm: Rec[] = [];
  try { adm = (getDb().departments || []) as Rec[]; } catch { return; }
  const hr = getHr();
  const have = new Set(hr.departments.map((r) => norm(r.name)));
  const codes = new Set(hr.departments.map((r) => norm(r.code)));
  const missing = adm.filter((a) => a.name && !have.has(norm(a.name)));
  if (!missing.length) return;
  commit((d) => {
    for (const a of missing) {
      let code = String(a.code || a.name).replace(/[^A-Za-z0-9]/g, '').slice(0, 5).toUpperCase() || 'DEP'; const base = code; let n = 1;
      while (codes.has(norm(code))) code = `${base}${++n}`;
      codes.add(norm(code));
      d.departments.push({ id: `d_adm_${a.id}`, name: String(a.name), code, head: '', status: String(a.status || 'Active') === 'Inactive' ? 'Inactive' : 'Active' });
    }
  });
}
