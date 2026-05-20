/**
 * Shared status badges for payments / commissions / expenses.
 *
 * All three use the same tone vocabulary as the sales-consultant badges so
 * the chain has consistent colour cues across roles.
 *
 * Issue: #23
 */

import type {
  CommissionStatus,
  ExpenseStatus,
  PaymentStatus,
} from '@/lib/types/database';

import { cn } from '@/lib/utils';
import {
  COMMISSION_STATUS_LABEL,
  EXPENSE_STATUS_LABEL,
  PAYMENT_STATUS_LABEL,
} from '@/lib/data/accountant/types';

type Tone = 'neutral' | 'info' | 'positive' | 'warning' | 'danger';

const TONE_CLASS: Record<Tone, string> = {
  neutral:
    'bg-slate-100 text-slate-700 ring-slate-200 dark:bg-slate-900 dark:text-slate-200 dark:ring-slate-700',
  info: 'bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-950/30 dark:text-sky-200 dark:ring-sky-800',
  positive:
    'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-200 dark:ring-emerald-800',
  warning:
    'bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-950/30 dark:text-amber-200 dark:ring-amber-800',
  danger:
    'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-950/30 dark:text-rose-200 dark:ring-rose-800',
};

function Badge({ tone, label }: { tone: Tone; label: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset',
        TONE_CLASS[tone],
      )}
    >
      {label}
    </span>
  );
}

const PAYMENT_TONE: Record<PaymentStatus, Tone> = {
  pending: 'warning',
  completed: 'positive',
  refunded: 'danger',
};

const COMMISSION_TONE: Record<CommissionStatus, Tone> = {
  pending: 'neutral',
  payable: 'warning',
  paid: 'positive',
  disputed: 'info',
  clawed_back: 'danger',
};

const EXPENSE_TONE: Record<ExpenseStatus, Tone> = {
  pending: 'warning',
  approved: 'info',
  paid: 'positive',
};

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  return <Badge tone={PAYMENT_TONE[status]} label={PAYMENT_STATUS_LABEL[status]} />;
}

export function CommissionStatusBadge({
  status,
}: {
  status: CommissionStatus;
}) {
  return (
    <Badge
      tone={COMMISSION_TONE[status]}
      label={COMMISSION_STATUS_LABEL[status]}
    />
  );
}

export function ExpenseStatusBadge({ status }: { status: ExpenseStatus }) {
  return <Badge tone={EXPENSE_TONE[status]} label={EXPENSE_STATUS_LABEL[status]} />;
}

export function OutstandingBadge({
  status,
  daysOverdue,
}: {
  status: 'unpaid' | 'partial' | 'fully_paid';
  daysOverdue: number | null;
}) {
  if (status === 'fully_paid') return <Badge tone="positive" label="Fully paid" />;
  if (daysOverdue !== null && daysOverdue > 0) {
    return <Badge tone="danger" label={`Overdue ${daysOverdue}d`} />;
  }
  if (status === 'partial') return <Badge tone="warning" label="Partial" />;
  return <Badge tone="neutral" label="Unpaid" />;
}
