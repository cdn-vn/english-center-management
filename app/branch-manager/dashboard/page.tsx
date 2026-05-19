/**
 * /branch-manager/dashboard — branch-scoped operational overview.
 *
 * Satisfies issue #19 ACs + US-BM.* dashboard summary:
 *   - Today's classes count + upcoming list
 *   - Active students count
 *   - Pending approvals counts (leave + make-up)
 *   - Today's revenue + close status
 *
 * Issue: #19
 */

import Link from 'next/link';
import {
  CalendarDays,
  Users,
  CalendarOff,
  Repeat,
  Wallet,
  CheckCircle2,
  Lock,
} from 'lucide-react';

import { requireRole } from '@/lib/auth/require-role';
import { getBranchManagerKpis } from '@/lib/data/branch-manager/dashboard';
import { formatVnd } from '@/lib/format';
import { PageHeader } from '@/components/branch-manager/page-header';
import { KpiCard } from '@/components/branch-manager/kpi-card';
import { Badge } from '@/components/ui/badge';

export const dynamic = 'force-dynamic';

export default async function BranchManagerDashboardPage() {
  const { session } = await requireRole('branch_manager');
  if (!session.branchId) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
        Your account is not assigned to a branch. Ask your chain owner to
        assign one before continuing.
      </div>
    );
  }

  const today = new Date().toISOString().slice(0, 10);
  const kpis = await getBranchManagerKpis(session.branchId, today);

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Branch operations"
        title="Today at a glance"
        description="Classes running today, approvals waiting on you, and the day's revenue close status."
      />

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Today's sessions"
          value={kpis.todaysClasses}
          hint="Across all classes"
          icon={<CalendarDays className="size-4" aria-hidden />}
        />
        <KpiCard
          label="Active students"
          value={kpis.activeStudents.toLocaleString('vi-VN')}
          hint="Enrolled in this branch"
          icon={<Users className="size-4" aria-hidden />}
        />
        <KpiCard
          label="Pending approvals"
          value={kpis.pendingLeaveRequests + kpis.pendingMakeupRequests}
          tone={
            kpis.pendingLeaveRequests + kpis.pendingMakeupRequests > 0
              ? 'warning'
              : 'default'
          }
          hint={`${kpis.pendingLeaveRequests} leave · ${kpis.pendingMakeupRequests} make-up`}
          icon={<CalendarOff className="size-4" aria-hidden />}
        />
        <KpiCard
          label="Today's revenue"
          value={formatVnd(kpis.todaysRevenue)}
          tone={kpis.hasClosedToday ? 'positive' : 'default'}
          hint={kpis.hasClosedToday ? 'Day closed' : 'Open — close at EOD'}
          icon={
            kpis.hasClosedToday ? (
              <Lock className="size-4" aria-hidden />
            ) : (
              <Wallet className="size-4" aria-hidden />
            )
          }
        />
      </section>

      <section className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-border bg-card lg:col-span-2">
          <header className="flex items-center justify-between border-b border-border px-4 py-3">
            <div>
              <h2 className="font-heading text-sm font-semibold">
                Today&apos;s schedule
              </h2>
              <p className="text-xs text-muted-foreground">
                Sessions for {today}
              </p>
            </div>
            <Link
              href="/branch-manager/schedule"
              className="text-xs font-medium text-foreground/70 hover:text-foreground"
            >
              View week →
            </Link>
          </header>
          {kpis.todaysSessionList.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-muted-foreground">
              No sessions scheduled today.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {kpis.todaysSessionList.map((s) => (
                <li
                  key={`${s.class_id}-${s.session_time}`}
                  className="flex items-center justify-between gap-3 px-4 py-3"
                >
                  <div>
                    <div className="text-sm font-medium">{s.class_name}</div>
                    <div className="text-xs text-muted-foreground">
                      {s.teacher_full_name ?? 'Unassigned teacher'}
                    </div>
                  </div>
                  <div className="text-sm tabular-nums text-muted-foreground">
                    {s.session_time.slice(0, 5)}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <aside className="space-y-3">
          <Link
            href="/branch-manager/leave-requests"
            className="block rounded-xl border border-border bg-card p-4 hover:bg-muted/40"
          >
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              <CalendarOff className="size-3.5" aria-hidden /> Leave requests
            </div>
            <div className="mt-1 font-heading text-2xl font-semibold tabular-nums">
              {kpis.pendingLeaveRequests}
            </div>
            <div className="text-xs text-muted-foreground">
              Pending — approve or assign a substitute.
            </div>
          </Link>
          <Link
            href="/branch-manager/makeup-requests"
            className="block rounded-xl border border-border bg-card p-4 hover:bg-muted/40"
          >
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              <Repeat className="size-3.5" aria-hidden /> Make-up requests
            </div>
            <div className="mt-1 font-heading text-2xl font-semibold tabular-nums">
              {kpis.pendingMakeupRequests}
            </div>
            <div className="text-xs text-muted-foreground">
              Make-up sessions deduct credits, not money.
            </div>
          </Link>
          <Link
            href="/branch-manager/revenue-close"
            className="block rounded-xl border border-border bg-card p-4 hover:bg-muted/40"
          >
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              {kpis.hasClosedToday ? (
                <CheckCircle2 className="size-3.5 text-emerald-600" aria-hidden />
              ) : (
                <Wallet className="size-3.5" aria-hidden />
              )}{' '}
              Daily close
            </div>
            <div className="mt-1 font-heading text-base font-semibold">
              {kpis.hasClosedToday ? (
                <Badge className="bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                  Closed
                </Badge>
              ) : (
                <Badge variant="outline">Open</Badge>
              )}
            </div>
            <div className="text-xs text-muted-foreground">
              Today&apos;s revenue: {formatVnd(kpis.todaysRevenue)}
            </div>
          </Link>
        </aside>
      </section>

      <p className="text-xs text-muted-foreground">
        Currency in VND. Tuition is prepaid 3–6 months and{' '}
        <strong>non-refundable</strong>. Make-up sessions use credits, not
        cash refunds.
      </p>
    </div>
  );
}
