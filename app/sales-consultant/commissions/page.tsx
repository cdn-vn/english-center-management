/**
 * /sales-consultant/commissions — per-enrollment table + monthly totals
 * (US-SC.3).
 *
 * Issue: #20
 */

import { requireRole } from '@/lib/auth/require-role';
import {
  listCommissionsForConsultant,
  sumCommissionTotals,
} from '@/lib/data/sales-consultant/commissions';
import { formatDate, formatVnd } from '@/lib/format';
import { cn } from '@/lib/utils';
import { PageHeader } from '@/components/sales-consultant/page-header';
import { KpiCard } from '@/components/sales-consultant/kpi-card';
import {
  COMMISSION_STATUS_LABEL,
} from '@/lib/data/sales-consultant/types';
import type { CommissionStatus } from '@/lib/types/database';

const STATUS_CLASS: Record<CommissionStatus, string> = {
  pending:
    'bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-950/30 dark:text-amber-200',
  payable:
    'bg-sky-50 text-sky-800 ring-sky-200 dark:bg-sky-950/30 dark:text-sky-200',
  paid:
    'bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-200',
  clawed_back:
    'bg-rose-50 text-rose-800 ring-rose-200 dark:bg-rose-950/30 dark:text-rose-200',
  disputed:
    'bg-slate-100 text-slate-700 ring-slate-200 dark:bg-slate-900 dark:text-slate-200',
};

export default async function CommissionsPage() {
  const { userId } = await requireRole('sales_consultant');
  const rows = await listCommissionsForConsultant(userId);
  const totals = sumCommissionTotals(rows);

  return (
    <div>
      <PageHeader
        eyebrow="Commissions"
        title="Earnings"
        description="Earned, pending, payable, paid, and clawed-back broken down by enrollment."
      />

      <section
        aria-label="Commission totals"
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5"
      >
        <KpiCard label="Earned (all-time)" value={formatVnd(totals.earned)} />
        <KpiCard
          label="Pending"
          value={formatVnd(totals.pending)}
          tone="warning"
          hint="Awaiting full payment"
        />
        <KpiCard
          label="Payable"
          value={formatVnd(totals.payable)}
          tone="positive"
          hint="Full tuition received"
        />
        <KpiCard
          label="Paid"
          value={formatVnd(totals.paid)}
          tone="positive"
        />
        <KpiCard
          label="Clawed back"
          value={formatVnd(totals.clawed_back)}
          tone="danger"
        />
      </section>

      <section
        aria-label="Per-enrollment commissions"
        className="mt-8 overflow-x-auto rounded-xl border border-border bg-card"
      >
        {rows.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-muted-foreground">
            No commissions yet. Sign your first enrollment contract to earn
            commission.
          </p>
        ) : (
          <table className="min-w-full text-sm">
            <thead className="bg-muted/40 text-left text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-3 py-2.5">Enrollment</th>
                <th className="px-3 py-2.5">Class</th>
                <th className="px-3 py-2.5 text-right">Earned</th>
                <th className="px-3 py-2.5 text-right">Rate</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5 text-right">Tuition collected</th>
                <th className="px-3 py-2.5">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((row) => {
                const collectedPct =
                  row.tuition_amount === 0
                    ? 0
                    : Math.min(
                        100,
                        Math.round(
                          (100 * row.amount_paid_collected) / row.tuition_amount,
                        ),
                      );
                const pendingHint =
                  row.status === 'pending' && !row.claw_back
                    ? `Awaiting full payment — ${collectedPct}% received, ${
                        100 - collectedPct
                      }% outstanding`
                    : undefined;
                return (
                  <tr
                    key={row.id}
                    className="hover:bg-muted/30"
                    title={pendingHint}
                  >
                    <td className="px-3 py-2.5 font-medium">
                      {row.student_name}
                    </td>
                    <td className="px-3 py-2.5 text-muted-foreground">
                      {row.class_name}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {formatVnd(row.earned_amount)}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {row.rate}%
                      {row.rule_version !== null ? (
                        <span className="ml-1 text-[10px] text-muted-foreground">
                          v{row.rule_version}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={cn(
                          'inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset',
                          STATUS_CLASS[row.status],
                        )}
                      >
                        {COMMISSION_STATUS_LABEL[row.status]}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {formatVnd(row.amount_paid_collected)} /{' '}
                      <span className="text-muted-foreground">
                        {formatVnd(row.tuition_amount)}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-muted-foreground">
                      {formatDate(row.created_at)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
