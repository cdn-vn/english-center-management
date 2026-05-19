/**
 * /branch-manager/revenue-close — daily revenue close form + history
 * (US-BM.4 + AC: daily revenue close).
 *
 * Default close_date is today. If today is already closed we render a
 * read-only summary with the discrepancy.
 *
 * Issue: #19
 */

import { CheckCircle2, Wallet } from 'lucide-react';

import { requireRole } from '@/lib/auth/require-role';
import {
  getBranchDailyAggregate,
  getDailyCloseRow,
  listRecentCloses,
} from '@/lib/data/branch-manager/revenue-close';
import { formatDate, formatVnd } from '@/lib/format';
import { PageHeader } from '@/components/branch-manager/page-header';
import { DailyCloseForm } from '@/components/branch-manager/daily-close-form';
import { DailyCloseCsvExport } from '@/components/branch-manager/daily-close-csv-export';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

export const dynamic = 'force-dynamic';

export default async function BranchManagerRevenueClosePage() {
  const { session } = await requireRole('branch_manager');
  if (!session.branchId) {
    return (
      <p className="text-sm text-muted-foreground">
        Branch assignment missing — ask your chain owner.
      </p>
    );
  }
  const today = new Date().toISOString().slice(0, 10);

  const [aggregate, todayRow, history] = await Promise.all([
    getBranchDailyAggregate(session.branchId, today),
    getDailyCloseRow(session.branchId, today),
    listRecentCloses(session.branchId, 14),
  ]);

  const closedToday = todayRow?.is_locked === true;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Finance"
        title="Daily revenue close"
        description="End-of-day close locks today's tuition + add-on collections so the accountant can reconcile."
        action={<DailyCloseCsvExport isoDate={today} />}
      />

      <section className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-border bg-card lg:col-span-2">
          <header className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
            <div>
              <h2 className="font-heading text-sm font-semibold">
                {formatDate(today)} — collections
              </h2>
              <p className="text-xs text-muted-foreground">
                Completed payments recorded in the branch today.
              </p>
            </div>
            {closedToday ? (
              <Badge className="bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                <CheckCircle2 className="size-3.5" aria-hidden /> Closed
              </Badge>
            ) : (
              <Badge variant="outline">
                <Wallet className="size-3.5" aria-hidden /> Open
              </Badge>
            )}
          </header>
          <dl className="grid gap-3 p-4 sm:grid-cols-2">
            <SumRow label="Cash" value={aggregate.cash_total} />
            <SumRow label="Bank transfer" value={aggregate.bank_total} />
            <SumRow label="E-wallet" value={aggregate.ewallet_total} />
            <SumRow label="Credit" value={aggregate.credit_total} />
          </dl>
          <div className="border-t border-border bg-muted/20 px-4 py-3 text-sm">
            <span className="text-muted-foreground">Expected total: </span>
            <strong className="ml-1 font-heading text-base tabular-nums">
              {formatVnd(aggregate.total)}
            </strong>
            <span className="ml-2 text-xs text-muted-foreground">
              ({aggregate.payment_count} transactions)
            </span>
          </div>
        </div>

        <aside className="rounded-xl border border-border bg-card p-4">
          {closedToday && todayRow ? (
            <ClosedSummary row={todayRow} />
          ) : (
            <DailyCloseForm
              closeDate={today}
              expectedTotal={aggregate.total}
            />
          )}
        </aside>
      </section>

      <section className="rounded-xl border border-border bg-card">
        <header className="border-b border-border px-4 py-3">
          <h2 className="font-heading text-sm font-semibold">
            Recent closes (last 14 days)
          </h2>
          <p className="text-xs text-muted-foreground">
            Read-only audit trail. Re-opening a locked close requires the
            chain owner.
          </p>
        </header>
        {history.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">
            No closes recorded yet.
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Day</TableHead>
                <TableHead className="text-right">Expected</TableHead>
                <TableHead className="text-right">Recorded</TableHead>
                <TableHead className="text-right">Discrepancy</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {history.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="font-medium tabular-nums">
                    {formatDate(c.close_date)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatVnd(c.expected_total)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatVnd(c.total_recorded)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {c.discrepancy === 0 ? (
                      <span className="text-muted-foreground">—</span>
                    ) : (
                      <span className="text-amber-700 dark:text-amber-300">
                        {c.discrepancy > 0 ? '-' : '+'}
                        {formatVnd(Math.abs(c.discrepancy))}
                      </span>
                    )}
                  </TableCell>
                  <TableCell>
                    {c.is_locked ? (
                      <Badge className="bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                        Locked
                      </Badge>
                    ) : (
                      <Badge variant="outline">Re-opened</Badge>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>

      <p className="text-xs text-muted-foreground">
        Variances are reported to the accountant via the close ledger. Make-up
        sessions don&apos;t appear here — they deduct credits, not money.
      </p>
    </div>
  );
}

function SumRow({ label, value }: { label: string; value: number | null }) {
  return (
    <div className="flex items-baseline justify-between rounded-md border border-border bg-muted/20 px-3 py-2">
      <span className="text-xs uppercase tracking-wider text-muted-foreground">
        {label}
      </span>
      <span className="font-heading text-base font-semibold tabular-nums">
        {formatVnd(value ?? 0)}
      </span>
    </div>
  );
}

function ClosedSummary({
  row,
}: {
  row: NonNullable<Awaited<ReturnType<typeof getDailyCloseRow>>>;
}) {
  return (
    <div className="space-y-3 text-sm">
      <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300">
        <CheckCircle2 className="size-4" aria-hidden />
        <strong>Day already closed.</strong>
      </div>
      <dl className="space-y-1 text-xs">
        <Row label="Expected" value={formatVnd(row.expected_total)} />
        <Row label="Recorded" value={formatVnd(row.total_recorded)} />
        <Row
          label="Discrepancy"
          value={
            row.discrepancy === 0
              ? 'None'
              : `${row.discrepancy > 0 ? '-' : '+'}${formatVnd(
                  Math.abs(row.discrepancy),
                )}`
          }
        />
      </dl>
      {row.notes ? (
        <p className="rounded-md bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
          “{row.notes}”
        </p>
      ) : null}
      <p className="text-xs text-muted-foreground">
        Re-opening this close requires chain-owner approval.
      </p>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}
