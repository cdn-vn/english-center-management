/**
 * Shared types for branch-manager data fetchers + actions.
 *
 * Issue: #19
 */

/**
 * Schedule JSON stored on `classes.schedule`. Represented as an array of
 * weekday slots so a class can run multiple times per week (Mon+Wed, etc.).
 *
 * Day-of-week is 0..6 (Sunday=0) matching JS `Date.getDay()`. Times are
 * 24h "HH:MM" strings. Duration in minutes.
 */
export interface ClassScheduleSlot {
  day_of_week: number;
  start_time: string;
  duration_minutes: number;
  room?: string | null;
}

export type ClassSchedule = ClassScheduleSlot[];

export function parseClassSchedule(value: unknown): ClassSchedule {
  if (!Array.isArray(value)) return [];
  const out: ClassSchedule = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') continue;
    const slot = item as Record<string, unknown>;
    const day = Number(slot.day_of_week);
    const startTime = typeof slot.start_time === 'string' ? slot.start_time : '';
    const duration = Number(slot.duration_minutes);
    if (
      !Number.isInteger(day)
      || day < 0
      || day > 6
      || !startTime
      || !Number.isFinite(duration)
      || duration <= 0
    ) {
      continue;
    }
    out.push({
      day_of_week: day,
      start_time: startTime,
      duration_minutes: duration,
      room: typeof slot.room === 'string' ? slot.room : null,
    });
  }
  return out;
}

export const WEEKDAY_LABEL: Record<number, string> = {
  0: 'Sun',
  1: 'Mon',
  2: 'Tue',
  3: 'Wed',
  4: 'Thu',
  5: 'Fri',
  6: 'Sat',
};

export const CURRICULUM_LABEL: Record<string, string> = {
  group: 'Group',
  private: 'Private',
  ielts: 'IELTS',
  business: 'Business',
};

/** Convert HH:MM to minutes since midnight. */
export function parseTimeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((v) => Number(v));
  if (
    !Number.isFinite(h)
    || !Number.isFinite(m)
    || h < 0
    || h > 23
    || m < 0
    || m > 59
  ) {
    return -1;
  }
  return h * 60 + m;
}

export function minutesToHHMM(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** Returns true when two [start, end) ranges overlap. */
export function rangesOverlap(
  aStart: number,
  aEnd: number,
  bStart: number,
  bEnd: number,
): boolean {
  return aStart < bEnd && bStart < aEnd;
}
