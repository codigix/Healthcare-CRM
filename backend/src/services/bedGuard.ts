import { badRequest } from '../utils/http';

type Data = Record<string, any>;
const admitted = (data: Data): Data[] => (Array.isArray(data.admissions) ? data.admissions : []).filter((a) => a?.status === 'Admitted' && a.bedId);

/**
 * One bed, one patient. The browser checks this too, but on data that can be some seconds old: two people could give out the same bed.
 * Only what this save changes is checked, so a bed that is already shared never blocks other work and is put right by moving a patient out.
 */
export function oneBedOnePatient(now: Data, after: Data): Data {
  if (now.admissions === after.admissions) return after;
  const [before, current] = [admitted(now), admitted(after)];
  const bedBefore = new Map(before.map((a) => [String(a.id), a.bedId]));
  for (const a of current) {
    if (bedBefore.get(String(a.id)) !== a.bedId && current.some((other) => other !== a && other.bedId === a.bedId)) {
      throw badRequest(`${a.bedNumber ? `Bed ${a.bedNumber}` : 'This bed'} was just given to another patient. Please choose another bed`);
    }
  }
  // A patient leaves a shared bed: it is not free for cleaning while the other patient is still in it.
  const bedNow = new Map(current.map((a) => [String(a.id), a.bedId]));
  const left = new Set(before.filter((a) => bedNow.get(String(a.id)) !== a.bedId).map((a) => a.bedId));
  const stillUsed = (bed: Data) => left.has(bed?.id) && bed.status !== 'Occupied' && current.some((a) => a.bedId === bed.id);
  if (!Array.isArray(after.beds) || !after.beds.some(stillUsed)) return after;
  return { ...after, beds: after.beds.map((bed) => (stillUsed(bed) ? { ...bed, status: 'Occupied' } : bed)) };
}
