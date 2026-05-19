/**
 * Server-rendered weekly schedule grid (US-BM.1 AC: weekly schedule grid
 * shows all branch classes).
 *
 * 7 columns (Mon–Sun) × hourly rows (06:00..21:00). Each class slot is
 * placed in its (weekday, start_time) cell with row-span proportional to
 * duration. Click a card to jump to the class detail / edit teacher.
 *
 * Issue: #19
 */

import Link from 'next/link';

import type { ScheduleEntry } from '@/lib/data/branch-manager/schedule';
import {
  CURRICULUM_LABEL,
  parseTimeToMinutes,
  WEEKDAY_LABEL,
} from '@/lib/data/branch-manager/types';
import { cn } from '@/lib/utils';

const FIRST_HOUR = 6;
const LAST_HOUR = 21;
// Display order: Monday-first.
const COLS: number[] = [1, 2, 3, 4, 5, 6, 0];

const CURRICULUM_TONE: Record<string, string> = {
  group:
    'border-sky-200 bg-sky-50 text-sky-900 dark:border-sky-900/40 dark:bg-sky-950/30 dark:text-sky-200',
  private:
    'border-violet-200 bg-violet-50 text-violet-900 dark:border-violet-900/40 dark:bg-violet-950/30 dark:text-violet-200',
  ielts:
    'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-200',
  business:
    'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/40 dark:bg-emerald-950/30 dark:text-emerald-200',
};

interface PositionedSlot {
  entry: ScheduleEntry;
  start_minutes: number;
  end_minutes: number;
}

function bucketByDay(entries: ScheduleEntry[]): Map<number, PositionedSlot[]> {
  const map = new Map<number, PositionedSlot[]>();
  for (const entry of entries) {
    for (const slot of entry.schedule) {
      const start = parseTimeToMinutes(slot.start_time);
      if (start < 0) continue;
      const end = start + slot.duration_minutes;
      const arr = map.get(slot.day_of_week) ?? [];
      arr.push({ entry, start_minutes: start, end_minutes: end });
      map.set(slot.day_of_week, arr);
    }
  }
  for (const arr of map.values()) {
    arr.sort((a, b) => a.start_minutes - b.start_minutes);
  }
  return map;
}

export function WeeklyGrid({ entries }: { entries: ScheduleEntry[] }) {
  const buckets = bucketByDay(entries);
  const hours: number[] = [];
  for (let h = FIRST_HOUR; h <= LAST_HOUR; h++) hours.push(h);

  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-card">
      <div
        className="grid min-w-[820px]"
        style={{
          gridTemplateColumns: `4rem repeat(${COLS.length}, minmax(0, 1fr))`,
        }}
      >
        {/* Header row */}
        <div className="sticky left-0 border-b border-r border-border bg-muted/40 px-2 py-2 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
          Time
        </div>
        {COLS.map((d) => (
          <div
            key={`hdr-${d}`}
            className="border-b border-border bg-muted/40 px-2 py-2 text-center text-xs font-semibold uppercase tracking-wider text-muted-foreground"
          >
            {WEEKDAY_LABEL[d]}
          </div>
        ))}

        {/* Body rows — one per hour. */}
        {hours.map((h) => (
          <DayRow
            key={`row-${h}`}
            hour={h}
            buckets={buckets}
          />
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-border px-3 py-2 text-xs text-muted-foreground">
        {Object.entries(CURRICULUM_LABEL).map(([key, label]) => (
          <span
            key={key}
            className={cn(
              'inline-flex items-center gap-1 rounded-full border px-2 py-0.5',
              CURRICULUM_TONE[key],
            )}
          >
            <span
              aria-hidden
              className="size-1.5 rounded-full bg-current opacity-70"
            />
            {label}
          </span>
        ))}
      </div>
    </div>
  );
}

function DayRow({
  hour,
  buckets,
}: {
  hour: number;
  buckets: Map<number, PositionedSlot[]>;
}) {
  const hourLabel = `${String(hour).padStart(2, '0')}:00`;
  return (
    <>
      <div className="sticky left-0 border-b border-r border-border bg-card px-2 py-1 text-[11px] tabular-nums text-muted-foreground">
        {hourLabel}
      </div>
      {COLS.map((d) => {
        const slots = buckets.get(d) ?? [];
        const inHour = slots.filter(
          (s) => s.start_minutes >= hour * 60 && s.start_minutes < (hour + 1) * 60,
        );
        return (
          <div
            key={`cell-${d}-${hour}`}
            className="relative min-h-14 border-b border-border/60 px-1 py-1"
          >
            {inHour.map((slot, idx) => (
              <ClassChip key={`${slot.entry.class_id}-${idx}`} slot={slot} />
            ))}
          </div>
        );
      })}
    </>
  );
}

function ClassChip({ slot }: { slot: PositionedSlot }) {
  const minutes = slot.end_minutes - slot.start_minutes;
  const minHeight = Math.max(36, Math.round((minutes / 60) * 56));
  const tone =
    CURRICULUM_TONE[slot.entry.curriculum_type] ?? CURRICULUM_TONE.group;
  return (
    <Link
      href={`/branch-manager/classes#${slot.entry.class_id}`}
      className={cn(
        'block rounded-md border px-1.5 py-1 text-xs leading-tight transition-colors hover:brightness-95',
        tone,
      )}
      style={{ minHeight }}
    >
      <div className="line-clamp-1 font-semibold">{slot.entry.class_name}</div>
      <div className="text-[10px] opacity-80">
        {slot.entry.teacher_full_name ?? 'Unassigned'}
      </div>
      <div className="text-[10px] tabular-nums opacity-70">
        {`${String(Math.floor(slot.start_minutes / 60)).padStart(2, '0')}:${String(slot.start_minutes % 60).padStart(2, '0')}`}
        {' · '}
        {minutes}m
      </div>
    </Link>
  );
}
