/**
 * Per-enrollment tuition card. Shows tuition total, paid, outstanding, and
 * credit balance. Surfaces colour-coded payment status (US-P.3).
 *
 * Issue: #22
 */

import type { EnrollmentTuitionView } from '@/lib/data/portal/types';
import type { EnrollmentPaymentStatus } from '@/lib/types/database';
import { formatVnd } from '@/lib/format';
import { CURRICULUM_LABEL } from '@/lib/data/portal/types';
import { cn } from '@/lib/utils';

const PAYMENT_TONE: Record<EnrollmentPaymentStatus, string> = {
  unpaid: 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300',
  partial:
    'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300',
  fully_paid:
    'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300',
};

const PAYMENT_LABEL: Record<EnrollmentPaymentStatus, string> = {
  unpaid: 'Unpaid',
  partial: 'Partial',
  fully_paid: 'Fully paid',
};

export function TuitionCard({ enrollment }: { enrollment: EnrollmentTuitionView }) {
  const e = enrollment;
  return (
    <article className="rounded-xl border border-border bg-card p-4 ring-1 ring-foreground/5">
      <header className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            {CURRICULUM_LABEL[e.curriculum_type] ?? e.curriculum_type}
          </div>
          <h3 className="font-heading text-lg font-semibold tracking-tight">
            {e.class_name}
          </h3>
        </div>
        <span
          className={cn(
            'inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs font-medium',
            PAYMENT_TONE[e.payment_status],
          )}
        >
          {PAYMENT_LABEL[e.payment_status]}
        </span>
      </header>

      <dl className="grid grid-cols-2 gap-3 text-sm">
        <div>
          <dt className="text-xs text-muted-foreground">Total tuition</dt>
          <dd className="font-heading text-base font-semibold tabular-nums">
            {formatVnd(e.tuition_amount)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Paid</dt>
          <dd className="font-heading text-base font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
            {formatVnd(e.amount_paid)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Outstanding</dt>
          <dd
            className={cn(
              'font-heading text-base font-semibold tabular-nums',
              e.outstanding > 0
                ? 'text-rose-700 dark:text-rose-300'
                : 'text-muted-foreground',
            )}
          >
            {formatVnd(e.outstanding)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Make-up credits</dt>
          <dd className="font-heading text-base font-semibold tabular-nums">
            {e.credit_balance}
          </dd>
        </div>
      </dl>
    </article>
  );
}
