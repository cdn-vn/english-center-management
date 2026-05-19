/**
 * Make-up request status list (US-P.5 / US-ST.6).
 *
 * Issue: #22
 */

import type { MakeupRequestView } from '@/lib/data/portal/types';
import type { MakeupRequestStatus } from '@/lib/types/database';
import { cn } from '@/lib/utils';

const TONE: Record<MakeupRequestStatus, string> = {
  pending:
    'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300',
  approved:
    'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300',
  denied: 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300',
  used: 'bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300',
};

const LABEL: Record<MakeupRequestStatus, string> = {
  pending: 'Pending',
  approved: 'Approved',
  denied: 'Denied',
  used: 'Used',
};

export function MakeupRequestList({
  rows,
}: {
  rows: MakeupRequestView[];
}) {
  if (rows.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-card p-6 text-center text-sm text-muted-foreground">
        No make-up requests yet.
      </div>
    );
  }

  return (
    <ul className="divide-y divide-border rounded-xl border border-border bg-card">
      {rows.map((r) => (
        <li key={r.id} className="px-4 py-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-sm font-medium">{r.class_name}</div>
              <div className="text-xs text-muted-foreground">
                Missed {r.absent_session_date || '—'} · requested make-up on{' '}
                {r.requested_session_date || '—'}
                {r.requested_session_time
                  ? ` at ${r.requested_session_time.slice(0, 5)}`
                  : ''}
              </div>
            </div>
            <span
              className={cn(
                'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium',
                TONE[r.status],
              )}
            >
              {LABEL[r.status]}
            </span>
          </div>
          {r.manager_response ? (
            <p className="mt-2 text-xs text-muted-foreground">
              <span className="font-medium text-foreground/80">
                Branch manager:
              </span>{' '}
              {r.manager_response}
            </p>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
