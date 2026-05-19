/**
 * /parent/dashboard — overview of one child's progress.
 *
 * Covers US-P.1 (attendance %, recent scores, comments) and US-P.6 (multi-
 * child support via the sidebar switcher).
 *
 * Issue: #22
 */

import Link from 'next/link';
import {
  ClipboardList,
  CalendarRange,
  Wallet,
  Repeat,
  CheckCircle2,
  CircleDot,
  TrendingUp,
} from 'lucide-react';

import { requireRole } from '@/lib/auth/require-role';
import { listChildren } from '@/lib/data/parent/children';
import { resolveChild } from '@/lib/data/parent/resolve-child';
import {
  hasPendingRecentAttendance,
  listAttendance,
} from '@/lib/data/portal/attendance';
import { getTuitionView } from '@/lib/data/portal/tuition';
import {
  attendanceTone,
  summariseAttendance,
} from '@/lib/data/portal/types';
import { PortalPageHeader } from '@/components/portal/page-header';
import { PortalKpiCard } from '@/components/portal/kpi-card';
import { RecentSessionsCard } from '@/components/portal/recent-sessions';
import { formatVnd, formatPercent } from '@/lib/format';

export const dynamic = 'force-dynamic';

export default async function ParentDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ childId?: string }>;
}) {
  const { userId } = await requireRole('parent');
  const { childId } = await searchParams;

  const [child, allChildren] = await Promise.all([
    resolveChild(userId, childId),
    listChildren(userId),
  ]);

  if (!child) {
    return (
      <div className="space-y-7">
        <PortalPageHeader
          eyebrow="Parent"
          title="Welcome"
          description="Once your child is enrolled, their attendance, schedule, and tuition will show up here."
        />
        <div className="rounded-xl border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
          No child linked to your account yet. Contact your branch manager to
          activate enrollment.
        </div>
      </div>
    );
  }

  const childParam = `?childId=${child.id}`;
  const [attendance, tuition, pending] = await Promise.all([
    listAttendance({ studentId: child.id, limit: 5 }),
    getTuitionView(child.id),
    hasPendingRecentAttendance(child.id),
  ]);

  const summary = summariseAttendance(
    await listAttendance({ studentId: child.id }),
  );

  const totalOutstanding = tuition.reduce((acc, e) => acc + e.outstanding, 0);
  const totalCredits = tuition.reduce((acc, e) => acc + e.credit_balance, 0);
  const tone = attendanceTone(summary.attendance_percentage);

  const scores = attendance
    .map((r) => r.feedback_score)
    .filter((s): s is number => typeof s === 'number');
  const lastAvg =
    scores.length > 0
      ? scores.reduce((a, b) => a + b, 0) / scores.length
      : null;

  return (
    <div className="space-y-7">
      <PortalPageHeader
        eyebrow={`Parent · ${allChildren.length} child${allChildren.length === 1 ? '' : 'ren'}`}
        title={`${child.first_name} ${child.last_name}`}
        description="Your child's attendance, recent scores, schedule, and tuition balance."
      />

      {pending ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-200">
          Attendance for the most recent session is still pending — within the
          24-hour edit window.
        </div>
      ) : null}

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <PortalKpiCard
          label="Attendance"
          value={formatPercent(summary.attendance_percentage, 0)}
          hint={`${summary.present + summary.makeup}/${summary.total - summary.excused} sessions attended`}
          tone={tone}
          icon={<CheckCircle2 className="size-4" aria-hidden />}
        />
        <PortalKpiCard
          label="Recent score avg"
          value={lastAvg !== null ? lastAvg.toFixed(1) : '—'}
          hint={`Last ${scores.length} session${scores.length === 1 ? '' : 's'}`}
          icon={<TrendingUp className="size-4" aria-hidden />}
          tone={lastAvg !== null && lastAvg >= 8 ? 'positive' : 'default'}
        />
        <PortalKpiCard
          label="Outstanding tuition"
          value={formatVnd(totalOutstanding)}
          hint={`${tuition.length} enrollment${tuition.length === 1 ? '' : 's'}`}
          tone={totalOutstanding > 0 ? 'warning' : 'positive'}
          icon={<Wallet className="size-4" aria-hidden />}
        />
        <PortalKpiCard
          label="Make-up credits"
          value={totalCredits}
          hint="Credits deduct on used make-ups"
          icon={<CircleDot className="size-4" aria-hidden />}
        />
      </section>

      <section className="grid gap-4 lg:grid-cols-3">
        <RecentSessionsCard
          rows={attendance}
          fullLogHref={`/parent/attendance${childParam}`}
        />

        <aside className="space-y-3">
          <Link
            href={`/parent/schedule${childParam}`}
            className="block rounded-xl border border-border bg-card p-4 hover:bg-muted/40"
          >
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              <CalendarRange className="size-3.5" aria-hidden /> Schedule
            </div>
            <div className="mt-1 text-sm">View next 4 weeks of classes.</div>
          </Link>
          <Link
            href={`/parent/tuition${childParam}`}
            className="block rounded-xl border border-border bg-card p-4 hover:bg-muted/40"
          >
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              <Wallet className="size-3.5" aria-hidden /> Tuition
            </div>
            <div className="mt-1 text-sm">
              Balance, credits, non-refundable terms.
            </div>
          </Link>
          <Link
            href="/parent/makeup-requests"
            className="block rounded-xl border border-border bg-card p-4 hover:bg-muted/40"
          >
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              <Repeat className="size-3.5" aria-hidden /> Make-up requests
            </div>
            <div className="mt-1 text-sm">
              Request a make-up for a missed session.
            </div>
          </Link>
          <Link
            href={`/parent/attendance${childParam}`}
            className="block rounded-xl border border-border bg-card p-4 hover:bg-muted/40"
          >
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              <ClipboardList className="size-3.5" aria-hidden /> Attendance log
            </div>
            <div className="mt-1 text-sm">All sessions + feedback.</div>
          </Link>
        </aside>
      </section>
    </div>
  );
}
