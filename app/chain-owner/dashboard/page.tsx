/**
 * /chain-owner/dashboard — chain-wide P&L summary.
 *
 * Satisfies issue #18 ACs + US-CO.1:
 *   - Total chain revenue, active student count, branch count (KPI cards)
 *   - Per-branch revenue table sortable by branch + by month columns
 *   - 6-month per-branch revenue comparison chart
 *   - Date-range + branch filter
 *   - "Incomplete data" callout when no recent updates
 *
 * Issue: #18
 */

import { Suspense } from 'react';
import { Building2, Users, Wallet, AlertTriangle } from 'lucide-react';

import { requireRole } from '@/lib/auth/require-role';
import { getChainKpis } from '@/lib/data/chain-owner/kpis';
import { getRevenueDataset } from '@/lib/data/chain-owner/revenue';
import { listBranches } from '@/lib/data/chain-owner/branches';
import { formatVnd, daysSince } from '@/lib/format';
import { PageHeader } from '@/components/chain-owner/page-header';
import { KpiCard } from '@/components/chain-owner/kpi-card';
import { RevenueChart } from '@/components/chain-owner/revenue-chart';
import { BranchRevenueTable } from '@/components/chain-owner/branch-revenue-table';
import { DashboardFilter } from '@/components/chain-owner/dashboard-filter';
import { Skeleton } from '@/components/ui/skeleton';

const STALE_THRESHOLD_DAYS = 7;

export const dynamic = 'force-dynamic';

interface DashboardSearchParams {
  branch?: string;
  from?: string;
}

export default async function ChainOwnerDashboardPage({
  searchParams,
}: {
  searchParams: Promise<DashboardSearchParams>;
}) {
  const { session } = await requireRole('chain_owner');
  const { branch: branchFilter, from: fromFilter } = await searchParams;

  const [kpis, dataset, branches] = await Promise.all([
    getChainKpis(session.chainId),
    getRevenueDataset(session.chainId, {
      branchId: branchFilter ?? null,
      fromMonth: fromFilter ?? null,
    }),
    listBranches(session.chainId),
  ]);

  const incompleteBranches =
    dataset?.branchSummaries.filter((b) => {
      const d = daysSince(b.lastPaymentDate);
      return d === null || d >= STALE_THRESHOLD_DAYS;
    }) ?? [];

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Overview"
        title="Chain dashboard"
        description="Consolidated revenue, students, and branch performance — chain-wide."
      />

      <Suspense fallback={<KpiRowSkeleton />}>
        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            label="Chain revenue (YTD)"
            value={formatVnd(kpis?.ytdRevenue ?? 0)}
            hint={`MTD ${formatVnd(kpis?.mtdRevenue ?? 0)}`}
            icon={<Wallet className="size-4" aria-hidden />}
          />
          <KpiCard
            label="Active students"
            value={kpis?.activeStudents?.toLocaleString('vi-VN') ?? '0'}
            hint="Across all branches"
            icon={<Users className="size-4" aria-hidden />}
          />
          <KpiCard
            label="Active branches"
            value={`${kpis?.activeBranches ?? 0} / ${kpis?.totalBranches ?? 0}`}
            hint="Active over total"
            icon={<Building2 className="size-4" aria-hidden />}
          />
          <KpiCard
            label="Incomplete data"
            value={incompleteBranches.length}
            tone={incompleteBranches.length > 0 ? 'warning' : 'default'}
            hint={
              incompleteBranches.length > 0
                ? 'Branches with no recent updates'
                : 'All branches reporting'
            }
            icon={<AlertTriangle className="size-4" aria-hidden />}
          />
        </section>
      </Suspense>

      <DashboardFilter
        branches={branches.map((b) => ({ id: b.id, name: b.name }))}
      />

      {incompleteBranches.length > 0 ? (
        <aside
          role="status"
          className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <div>
            <strong className="font-semibold">Incomplete data.</strong>{' '}
            {incompleteBranches.map((b) => b.branchName).join(', ')} have no
            payments recorded in the last {STALE_THRESHOLD_DAYS} days. Contact
            the branch accountant before basing decisions on this view.
          </div>
        </aside>
      ) : null}

      <section className="rounded-xl border border-border bg-card p-4">
        <div className="mb-3 flex items-end justify-between">
          <div>
            <h2 className="font-heading text-base font-semibold">
              6-month revenue per branch
            </h2>
            <p className="text-xs text-muted-foreground">
              Comparative bar chart — last 6 calendar months.
            </p>
          </div>
        </div>
        <RevenueChart
          months={dataset?.monthly ?? []}
          branchNames={dataset?.branchNames ?? {}}
        />
      </section>

      <section>
        <div className="mb-2 flex items-end justify-between">
          <div>
            <h2 className="font-heading text-base font-semibold">
              Per-branch revenue
            </h2>
            <p className="text-xs text-muted-foreground">
              Sort by branch or by month. MTD / QTD / YTD aggregated from
              completed payments. Class types follow the curriculum on the
              enrolment record.
            </p>
          </div>
        </div>
        <BranchRevenueTable rows={dataset?.branchSummaries ?? []} />
      </section>

      <p className="text-xs text-muted-foreground">
        Currency in VND. Tuition is prepaid 3–6 months and{' '}
        <strong>non-refundable</strong>. Misa / Bravo export available from the
        Finance module.
      </p>
    </div>
  );
}

function KpiRowSkeleton() {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {Array.from({ length: 4 }).map((_, i) => (
        <Skeleton key={i} className="h-24 rounded-xl" />
      ))}
    </div>
  );
}
