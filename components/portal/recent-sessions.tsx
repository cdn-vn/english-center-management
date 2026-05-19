/**
 * "Recent sessions" card used by both Parent and Student dashboards.
 *
 * Renders the last N attendance rows with score + comment preview.
 *
 * Issue: #22
 */

import Link from 'next/link';

import type { AttendanceRowView } from '@/lib/data/portal/types';

export function RecentSessionsCard({
  rows,
  fullLogHref,
}: {
  rows: AttendanceRowView[];
  fullLogHref: string;
}) {
  return (
    <div className="rounded-xl border border-border bg-card lg:col-span-2">
      <header className="flex items-center justify-between border-b border-border px-4 py-3">
        <div>
          <h2 className="font-heading text-sm font-semibold">
            Recent sessions
          </h2>
          <p className="text-xs text-muted-foreground">
            Last 5 attendance entries with scores + comments.
          </p>
        </div>
        <Link
          href={fullLogHref}
          className="text-xs font-medium text-foreground/70 hover:text-foreground"
        >
          Full log →
        </Link>
      </header>
      {rows.length === 0 ? (
        <p className="px-4 py-8 text-center text-sm text-muted-foreground">
          No attendance recorded yet.
        </p>
      ) : (
        <ul className="divide-y divide-border">
          {rows.map((r) => (
            <li key={r.id} className="px-4 py-3">
              <div className="flex items-baseline justify-between">
                <span className="text-sm font-medium">{r.class_name}</span>
                <span className="text-xs tabular-nums text-muted-foreground">
                  {r.session_date}
                </span>
              </div>
              <div className="mt-1 flex items-center gap-3 text-xs text-muted-foreground">
                <span className="capitalize">{r.status}</span>
                {r.feedback_score !== null ? (
                  <span className="tabular-nums">
                    Score {r.feedback_score}/10
                  </span>
                ) : null}
              </div>
              {r.feedback_comment ? (
                <p className="mt-1 text-xs text-muted-foreground line-clamp-2">
                  &ldquo;{r.feedback_comment}&rdquo;
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
