/**
 * Shared types for teacher data fetchers + actions.
 *
 * Wraps the schedule + weekday helpers from branch-manager so teacher
 * components can render the same colour-coded grid without depending on
 * another module.
 *
 * Issue: #21
 */

export {
  type ClassSchedule,
  type ClassScheduleSlot,
  parseClassSchedule,
  CURRICULUM_LABEL,
  WEEKDAY_LABEL,
  parseTimeToMinutes,
  minutesToHHMM,
  rangesOverlap,
} from '@/lib/data/branch-manager/types';

/**
 * Per-session view used by the 4-week calendar.
 *
 * `kind` is rendered as a colour-coded chip — see US-T.1 AC.
 */
export type SessionKind = 'normal' | 'substitute' | 'cancelled';

export interface TeacherSessionView {
  session_id: string | null;
  class_id: string;
  class_name: string;
  curriculum_type: string;
  session_date: string; // ISO yyyy-mm-dd
  session_time: string; // HH:MM:SS
  duration_minutes: number;
  room: string | null;
  enrolled_count: number;
  kind: SessionKind;
}

/** Convert an ISO date string to the date-only key yyyy-mm-dd. */
export function isoDateOnly(iso: string): string {
  return iso.slice(0, 10);
}

/** Add `n` whole days to a yyyy-mm-dd string. UTC math — no DST drift. */
export function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Returns the Monday of the week containing `iso` (yyyy-mm-dd). */
export function startOfWeekMonday(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  const day = d.getUTCDay(); // 0 Sun..6 Sat
  // Monday = 1. Shift Sun(0) back by 6, otherwise day-1.
  const shift = day === 0 ? -6 : 1 - day;
  d.setUTCDate(d.getUTCDate() + shift);
  return d.toISOString().slice(0, 10);
}
