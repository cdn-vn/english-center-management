/**
 * Vertical list of upcoming sessions grouped by week. Shared between Parent
 * and Student schedule pages (US-P.2 / US-ST.2).
 *
 * Issue: #22
 */

import { CalendarDays } from 'lucide-react';

import type { UpcomingSessionView } from '@/lib/data/portal/types';
import { fourWeekMondays, addDays } from '@/lib/data/portal/dates';
import { CURRICULUM_LABEL, WEEKDAY_LABEL } from '@/lib/data/portal/types';

const DOW_OF = (iso: string): number =>
  new Date(`${iso}T00:00:00Z`).getUTCDay();

export function ScheduleList({
  monday,
  sessions,
}: {
  monday: string; // Monday of week 1
  sessions: UpcomingSessionView[];
}) {
  const weeks = fourWeekMondays(monday);
  const byDate = new Map<string, UpcomingSessionView[]>();
  for (const s of sessions) {
    const arr = byDate.get(s.session_date) ?? [];
    arr.push(s);
    byDate.set(s.session_date, arr);
  }

  return (
    <div className="space-y-6">
      {weeks.map((wk) => {
        const days = Array.from({ length: 7 }, (_, i) => addDays(wk, i));
        const weekSessions = days.flatMap((d) => byDate.get(d) ?? []);
        const range = `${wk} – ${addDays(wk, 6)}`;
        return (
          <section key={wk} className="rounded-xl border border-border bg-card">
            <header className="flex items-center justify-between border-b border-border px-4 py-3">
              <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                <CalendarDays className="size-3.5" aria-hidden />
                Week of {wk}
              </div>
              <span className="text-xs tabular-nums text-muted-foreground">
                {range}
              </span>
            </header>

            {weekSessions.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-muted-foreground">
                No classes scheduled.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {days.map((d) => {
                  const items = byDate.get(d) ?? [];
                  if (items.length === 0) return null;
                  return (
                    <li key={`${wk}-${d}`} className="px-4 py-3">
                      <div className="flex items-baseline justify-between">
                        <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          {WEEKDAY_LABEL[DOW_OF(d)]} · {d.slice(5)}
                        </div>
                      </div>
                      <ul className="mt-2 space-y-1.5">
                        {items.map((s) => (
                          <li
                            key={s.session_id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-background px-3 py-2"
                          >
                            <div className="min-w-0">
                              <div className="truncate text-sm font-medium">
                                {s.class_name}
                              </div>
                              <div className="text-xs text-muted-foreground">
                                {CURRICULUM_LABEL[s.curriculum_type]
                                  ?? s.curriculum_type}
                                {s.teacher_name ? ` · ${s.teacher_name}` : ''}
                                {s.room ? ` · Room ${s.room}` : ''}
                              </div>
                            </div>
                            <div className="text-xs tabular-nums text-muted-foreground">
                              {s.session_time.slice(0, 5)} ·{' '}
                              {s.duration_minutes}m
                            </div>
                          </li>
                        ))}
                      </ul>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
