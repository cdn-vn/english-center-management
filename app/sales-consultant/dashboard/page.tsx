/**
 * /sales-consultant/dashboard — pipeline + commission overview (US-SC.1 +
 * US-SC.3 + US-SC.5 surfaces).
 *
 * Issue: #20
 */

import Link from 'next/link';
import { Kanban, Wallet, Hourglass, AlertOctagon } from 'lucide-react';

import { requireRole } from '@/lib/auth/require-role';
import { getConsultantKpis } from '@/lib/data/sales-consultant/dashboard';
import { formatVnd, formatDate } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { KpiCard } from '@/components/sales-consultant/kpi-card';
import { PageHeader } from '@/components/sales-consultant/page-header';
import {
  LEAD_STAGE_LABEL,
  LEAD_STAGE_ORDER,
} from '@/lib/data/sales-consultant/types';

export default async function SalesConsultantDashboardPage() {
  const { userId } = await requireRole('sales_consultant');
  const kpis = await getConsultantKpis(userId);

  const totalLeads = Object.values(kpis.leadsByStage).reduce(
    (sum, v) => sum + v,
    0,
  );

  return (
    <div>
      <PageHeader
        eyebrow="Sales workspace"
        title="Pipeline overview"
        description="Leads, commissions, and claw-back alerts at a glance."
        action={
          <Link href="/sales-consultant/leads">
            <Button size="sm">Open pipeline</Button>
          </Link>
        }
      />

      <section
        aria-label="Key indicators"
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
      >
        <KpiCard
          label="Active leads"
          value={totalLeads}
          hint={`${kpis.leadsByStage.contract_signed} ready to sign`}
          icon={<Kanban className="size-4" aria-hidden />}
        />
        <KpiCard
          label="Pending commission"
          value={formatVnd(kpis.pendingCommissionTotal)}
          hint="Awaiting full payment"
          icon={<Hourglass className="size-4" aria-hidden />}
          tone="warning"
        />
        <KpiCard
          label="Paid this month"
          value={formatVnd(kpis.paidMtdTotal)}
          hint={`Payable now: ${formatVnd(kpis.payableCommissionTotal)}`}
          icon={<Wallet className="size-4" aria-hidden />}
          tone="positive"
        />
        <KpiCard
          label="Clawed back (all-time)"
          value={formatVnd(kpis.clawedBackTotal)}
          hint="Submit appeal if you disagree"
          icon={<AlertOctagon className="size-4" aria-hidden />}
          tone="danger"
        />
      </section>

      <section
        aria-labelledby="stage-breakdown"
        className="mt-8 rounded-xl border border-border bg-card p-4"
      >
        <h2
          id="stage-breakdown"
          className="text-sm font-semibold tracking-tight"
        >
          Leads by stage
        </h2>
        <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {LEAD_STAGE_ORDER.map((stage) => (
            <li
              key={stage}
              className="rounded-lg border border-border bg-background p-3"
            >
              <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
                {LEAD_STAGE_LABEL[stage]}
              </div>
              <div className="mt-1 font-heading text-xl font-semibold">
                {kpis.leadsByStage[stage]}
              </div>
            </li>
          ))}
        </ul>
      </section>

      {kpis.recentClawBacks.length > 0 ? (
        <section
          aria-labelledby="recent-claws"
          className="mt-6 rounded-xl border border-rose-200 bg-rose-50/40 p-4 dark:border-rose-900/40 dark:bg-rose-950/20"
        >
          <h2
            id="recent-claws"
            className="text-sm font-semibold tracking-tight text-rose-900 dark:text-rose-200"
          >
            Recent claw-backs
          </h2>
          <ul className="mt-3 space-y-2 text-sm">
            {kpis.recentClawBacks.map((row) => (
              <li
                key={row.commission_id}
                className="flex flex-wrap items-baseline justify-between gap-3"
              >
                <span className="font-medium">
                  {row.student_name}{' '}
                  <span className="text-muted-foreground">
                    · {row.class_name}
                  </span>
                </span>
                <span className="text-xs text-muted-foreground">
                  {row.sessions_attended}/{row.claw_back_threshold} sessions ·{' '}
                  {formatDate(row.claw_back_date)} ·{' '}
                  <span className="font-medium text-foreground">
                    −{formatVnd(row.amount)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
          <Link
            href="/sales-consultant/appeals"
            className="mt-3 inline-block text-xs font-medium underline"
          >
            File an appeal →
          </Link>
        </section>
      ) : null}
    </div>
  );
}
