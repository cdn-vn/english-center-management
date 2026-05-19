/**
 * Attendance log table shared by Parent (child) and Student (self) views.
 *
 * Shows: session date · class · status pill · score · feedback comment.
 *
 * Issue: #22
 */

import type { AttendanceRowView } from '@/lib/data/portal/types';
import type { AttendanceStatus } from '@/lib/types/database';
import { cn } from '@/lib/utils';

const STATUS_TONE: Record<AttendanceStatus, string> = {
  present:
    'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300',
  makeup:
    'bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300',
  excused:
    'bg-muted text-foreground/70',
  absent: 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300',
};

const STATUS_LABEL: Record<AttendanceStatus, string> = {
  present: 'Present',
  absent: 'Absent',
  excused: 'Excused',
  makeup: 'Make-up',
};

export function AttendanceTable({ rows }: { rows: AttendanceRowView[] }) {
  if (rows.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-card p-6 text-center text-sm text-muted-foreground">
        No attendance recorded yet.
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <table className="w-full text-left text-sm">
        <thead className="bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
          <tr>
            <th className="px-4 py-2.5 font-medium">Date</th>
            <th className="px-4 py-2.5 font-medium">Class</th>
            <th className="px-4 py-2.5 font-medium">Status</th>
            <th className="px-4 py-2.5 font-medium">Score</th>
            <th className="px-4 py-2.5 font-medium">Teacher comment</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((r) => (
            <tr key={r.id}>
              <td className="whitespace-nowrap px-4 py-2.5 tabular-nums">
                {r.session_date}
              </td>
              <td className="px-4 py-2.5">{r.class_name}</td>
              <td className="px-4 py-2.5">
                <span
                  className={cn(
                    'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium',
                    STATUS_TONE[r.status],
                  )}
                >
                  {STATUS_LABEL[r.status]}
                </span>
              </td>
              <td className="px-4 py-2.5 tabular-nums">
                {r.feedback_score ?? '—'}
              </td>
              <td className="px-4 py-2.5 text-muted-foreground">
                {r.feedback_comment ? (
                  <span className="line-clamp-2">{r.feedback_comment}</span>
                ) : (
                  <span className="italic text-muted-foreground/70">—</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
