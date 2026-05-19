/**
 * Teacher 4-week calendar (US-T.1).
 *
 * Renders 4 horizontal week strips (Mon–Sun) starting at the chosen
 * Monday. Each cell shows the day-number and any session chips placed
 * by (session_date). Chips are colour-coded by `kind`:
 *   - normal     → sky
 *   - substitute → amber
 *   - cancelled  → muted/strike-through
 *
 * Each chip links to the attendance form for that session.
 *
 * Issue: #21
 */

import Link from 'next/link';

import {
  type TeacherSessionView,
  WEEKDAY_LABEL,
  addDays,
} from '@/lib/data/teacher/types';
import { cn } from '@/lib/utils';

const COLS = [1, 2, 3, 4, 5, 6, 0]; // Mon..Sun

const KIND_TONE: Record<TeacherSessionView['kind'], string> = {
  normal:
    'border-sky-200 bg-sky-50 text-sky-900 dark:border-sky-900/40 dark:bg-sky-950/30 dark:text-sky-200',
  substitute:
    'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-200',
  cancelled:
    'border-border bg-muted/50 text-muted-foreground line-through',
};

const KIND_LABEL: Record<TeacherSessionView['kind'], string> = {
  normal: 'Normal class',
  substitute: 'Substitute coverage',
  cancelled: 'Cancelled',
};

export function FourWeekGrid({
  weekStarts,
  sessions,
}: {
  /** Array of yyyy-mm-dd strings, each a Monday. Expected length = 4. */
  weekStarts: string[];
  sessions: TeacherSessionView[];
}) {
  const sessionsByDate = new Map<string, TeacherSessionView[]>();
  for (const s of sessions) {
    const arr = sessionsByDate.get(s.session_date) ?? [];
    arr.push(s);
    sessionsByDate.set(s.session_date, arr);
  }
  for (const arr of sessionsByDate.values()) {
    arr.sort((a, b) => a.session_time.localeCompare(b.session_time));
  }

  return (
    <div className="space-y-4">
      {weekStarts.map((monday) => (
        <WeekStrip
          key={monday}
          monday={monday}
          sessionsByDate={sessionsByDate}
        />
      ))}
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        {(Object.keys(KIND_LABEL) as TeacherSessionView['kind'][]).map((k) => (
          <span
            key={k}
            className={cn(
              'inline-flex items-center gap-1 rounded-full border px-2 py-0.5',
              KIND_TONE[k],
            )}
          >
            <span
              aria-hidden
              className="size-1.5 rounded-full bg-current opacity-70"
            />
            {KIND_LABEL[k]}
          </span>
        ))}
      </div>
    </div>
  );
}

function WeekStrip({
  monday,
  sessionsByDate,
}: {
  monday: string;
  sessionsByDate: Map<string, TeacherSessionView[]>;
}) {
  const days = COLS.map((_, idx) => addDays(monday, idx));
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="grid grid-cols-7">
        {COLS.map((dow, idx) => {
          const isoDate = days[idx];
          const inDay = sessionsByDate.get(isoDate) ?? [];
          return (
            <div
              key={`${monday}-${isoDate}`}
              className="min-h-[112px] border-b border-r border-border last:border-r-0 p-2"
            >
              <div className="flex items-baseline justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {WEEKDAY_LABEL[dow]}
                </span>
                <span className="text-xs tabular-nums text-muted-foreground">
                  {isoDate.slice(5)}
                </span>
              </div>
              <div className="mt-2 space-y-1">
                {inDay.length === 0 ? (
                  <div className="rounded-md border border-dashed border-border/60 px-1 py-1 text-[10px] italic text-muted-foreground">
                    No sessions
                  </div>
                ) : (
                  inDay.map((s) => <SessionChip key={`${s.session_id ?? s.class_id}-${s.session_time}`} session={s} />)
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function SessionChip({ session }: { session: TeacherSessionView }) {
  const tone = KIND_TONE[session.kind];
  const href = session.session_id
    ? `/teacher/sessions/${session.session_id}/attendance`
    : `/teacher/classes/${session.class_id}`;
  return (
    <Link
      href={href}
      className={cn(
        'block rounded-md border px-1.5 py-1 text-[11px] leading-tight transition-colors hover:brightness-95',
        tone,
      )}
    >
      <div className="line-clamp-1 font-semibold">{session.class_name}</div>
      <div className="tabular-nums opacity-80">
        {session.session_time.slice(0, 5)}
        {' · '}
        {session.duration_minutes}m
      </div>
      <div className="flex items-center justify-between opacity-80">
        <span>{session.room ?? 'No room'}</span>
        <span>{session.enrolled_count} stu.</span>
      </div>
    </Link>
  );
}
