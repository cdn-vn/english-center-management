/**
 * /accountant/commissions — monthly commission ledger + Approve Batch cards.
 *
 * Issue: #23
 */

import Link from 'next/link';

import { requireRole } from '@/lib/auth/require-role';
import {
  getCommissionLedger,
  getMonthlyBatchPreviews,
  listBatches,
} from '@/lib/data/accountant/commissions';
import { formatVnd, formatDate, formatMonthLabel } from '@/lib/format';
import { PageHeader } from '@/components/accountant/page-header';
import { ApproveBatchButton } from '@/components/accountant/approve-batch-button';
import { CommissionStatusBadge } from '@/components/accountant/status-badges';

function defaultMonth(): string {
  const d = new Date();
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

interface PageProps {
  searchParams: Promise<{ month?: string; branch?: string }>;
}

export default async function CommissionsPage(props: PageProps) {
  const sp = await props.searchParams;
  const month = sp.month ?? defaultMonth();
  const branchFilter = sp.branch ?? undefined;
  const { session } = await requireRole('accountant');

  const [ledger, previews, batches] = await Promise.all([
    getCommissionLedger(session.chainId, { month, branchId: branchFilter }),
    getMonthlyBatchPreviews(session.chainId, month),
    listBatches(session.chainId, { month }),
  ]);

  const grouped = {
    pending: ledger.filter((r) => r.status === 'pending'),
    payable: ledger.filter((r) => r.status === 'payable' && !r.claw_back),
    paid: ledger.filter((r) => r.status === 'paid'),
    clawed_back: ledger.filter((r) => r.claw_back || r.status === 'clawed_back'),
  };

  return (
    <div>
      <PageHeader
        eyebrow="Accountant"
        title="Commissions"
        description={`Monthly view · ${formatMonthLabel(`${month}-01`)}. Approve a batch to flip all 'payable' rows to 'paid'.`}
        action={
          <form className="flex items-center gap-2">
            <label htmlFor="month" className="text-xs text-muted-foreground">
              Month
            </label>
            <input
              type="month"
              id="month"
              name="month"
              defaultValue={month}
              className="h-8 rounded-md border border-input bg-transparent px-2 text-sm"
            />
            <button
              type="submit"
              className="h-8 rounded-md border border-input bg-transparent px-3 text-sm hover:bg-accent"
            >
              Go
            </button>
          </form>
        }
      />

      <section
        aria-labelledby="batches"
        className="mb-6 rounded-xl border border-border bg-card"
      >
        <header className="flex items-center justify-between border-b border-border px-4 py-3">
          <h2 id="batches" className="text-sm font-semibold tracking-tight">
            Payout batches · {formatMonthLabel(`${month}-01`)}
          </h2>
        </header>
        <ul className="divide-y divide-border">
          {previews.length === 0 ? (
            <li className="px-4 py-6 text-center text-sm text-muted-foreground">
              No commission activity this month.
            </li>
          ) : (
            previews.map((p) => (
              <li
                key={p.branch_id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
              >
                <div>
                  <div className="text-sm font-medium">{p.branch_name}</div>
                  <div className="text-xs text-muted-foreground">
                    {p.payable_count} payable · {formatVnd(p.payable_total)}
                  </div>
                </div>
                <ApproveBatchButton
                  branchId={p.branch_id}
                  branchName={p.branch_name}
                  month={month}
                  payableTotal={p.payable_total}
                  payableCount={p.payable_count}
                  alreadyApproved={p.already_approved}
                />
              </li>
            ))
          )}
        </ul>
        {batches.length > 0 ? (
          <div className="border-t border-border px-4 py-2.5 text-xs text-muted-foreground">
            Approved this month:{' '}
            {batches.map((b) => (
              <Link
                key={b.id}
                href={`/accountant/commissions/batches/${b.id}`}
                className="mr-3 underline"
              >
                {b.branch_name} · {formatVnd(b.total_amount)}
              </Link>
            ))}
          </div>
        ) : null}
      </section>

      <section className="space-y-6">
        <LedgerGroup
          title="Payable"
          rows={grouped.payable}
          tone="warning"
        />
        <LedgerGroup
          title="Clawed back"
          rows={grouped.clawed_back}
          tone="danger"
        />
        <LedgerGroup title="Pending" rows={grouped.pending} tone="neutral" />
        <LedgerGroup title="Paid" rows={grouped.paid} tone="positive" />
      </section>
    </div>
  );
}

function LedgerGroup({
  title,
  rows,
  tone,
}: {
  title: string;
  rows: Awaited<ReturnType<typeof getCommissionLedger>>;
  tone: 'neutral' | 'warning' | 'positive' | 'danger';
}) {
  const total = rows.reduce(
    (s, r) => s + (r.status === 'paid' ? r.paid_amount : r.earned_amount),
    0,
  );
  return (
    <div className="rounded-xl border border-border bg-card">
      <header className="flex items-center justify-between border-b border-border px-4 py-3">
        <h3 className="text-sm font-semibold tracking-tight">
          {title}{' '}
          <span className="ml-1 text-xs font-normal text-muted-foreground">
            {rows.length} · {formatVnd(total)}
          </span>
        </h3>
      </header>
      {rows.length === 0 ? (
        <p className="px-4 py-6 text-center text-sm text-muted-foreground">
          None.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 text-left font-medium">Consultant</th>
                <th className="px-4 py-2.5 text-left font-medium">Student</th>
                <th className="px-4 py-2.5 text-left font-medium">Branch</th>
                <th className="px-4 py-2.5 text-right font-medium">Earned</th>
                <th className="px-4 py-2.5 text-right font-medium">Rate</th>
                <th className="px-4 py-2.5 text-left font-medium">Status</th>
                <th className="px-4 py-2.5 text-left font-medium">Note</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-border align-top">
                  <td className="px-4 py-2.5">{r.consultant_name}</td>
                  <td className="px-4 py-2.5 text-muted-foreground">
                    {r.student_name}
                  </td>
                  <td className="px-4 py-2.5 text-muted-foreground">
                    {r.branch_name}
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums">
                    {formatVnd(r.earned_amount)}
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-muted-foreground">
                    {r.rate}%
                  </td>
                  <td className="px-4 py-2.5">
                    <CommissionStatusBadge status={r.status} />
                  </td>
                  <td className="px-4 py-2.5 max-w-[28ch] text-xs text-muted-foreground">
                    {r.claw_back_reason
                      ?? (r.status === 'paid'
                        ? `Batched ${formatDate(r.created_at)}`
                        : '')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div aria-hidden className={`h-0.5 ${toneClass(tone)}`} />
    </div>
  );
}

function toneClass(t: 'neutral' | 'warning' | 'positive' | 'danger'): string {
  switch (t) {
    case 'warning':
      return 'bg-amber-300/60';
    case 'positive':
      return 'bg-emerald-300/60';
    case 'danger':
      return 'bg-rose-300/60';
    default:
      return 'bg-slate-200/40';
  }
}
