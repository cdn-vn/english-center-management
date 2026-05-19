/**
 * Date helpers shared by the parent + student portals.
 *
 * Re-exports the teacher helpers (#21) so the portal modules don't depend
 * on a peer module's internals.
 *
 * Issue: #22
 */

export {
  addDays,
  isoDateOnly,
  startOfWeekMonday,
} from '@/lib/data/teacher/types';

/** Returns the four Monday yyyy-mm-dd strings starting from `monday`. */
export function fourWeekMondays(monday: string): string[] {
  const out: string[] = [];
  let cur = monday;
  for (let i = 0; i < 4; i += 1) {
    out.push(cur);
    const d = new Date(`${cur}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 7);
    cur = d.toISOString().slice(0, 10);
  }
  return out;
}
