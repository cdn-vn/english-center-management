/**
 * /student/dashboard — own progress overview.
 *
 * Covers US-ST.1 (attendance + scores + comments + trend) at a glance.
 *
 * Issue: #22
 */

import Link from 'next/link';
import {
  CheckCircle2,
  CircleDot,
  TrendingUp,
  Wallet,
  CalendarRange,
  CalendarPlus,
  CreditCard,
} from 'lucide-react';

import { requireRole } from '@/lib/auth/require-role';
import { listAttendance } from '@/lib/data/portal/attendance';
import { getTuitionView } from '@/lib/data/portal/tuition';
import {
  attendanceTone,
  summariseAttendance,
} from '@/lib/data/portal/types';
import { PortalPageHeader } from '@/components/portal/page-header';
import { PortalKpiCard } from '@/components/portal/kpi-card';
import { RecentSessionsCard } from '@/components/portal/recent-sessions';
import { formatPercent, formatVnd } from '@/lib/format';

export const dynamic = 'force-dynamic';

export default async function StudentDashboardPage() {
  const { userId } = await requireRole('student');

  const [recent, tuition] = await Promise.all([
    listAttendance({ studentId: userId, limit: 5 }),
    getTuitionView(userId),
  ]);
  const summary = summariseAttendance(
    await listAttendance({ studentId: userId }),
  );

  const tone = attendanceTone(summary.attendance_percentage);
  const scores = recent
    .map((r) => r.feedback_score)
    .filter((s): s is number => typeof s === 'number');
  const lastAvg =
    scores.length > 0
      ? scores.reduce((a, b) => a + b, 0) / scores.length
      : null;

  // Score trend = compare last 5 vs prior 5.
  const all = await listAttendance({ studentId: userId, limit: 20 });
  const allScores = all
    .map((r) => r.feedback_score)
    .filter((s): s is number => typeof s === 'number');
  const trend =
    allScores.length >= 6
      ? trendOf(allScores.slice(0, 5), allScores.slice(5, 10))
      : 'stable';

  const totalCredits = tuition.reduce((acc, e) => acc + e.credit_balance, 0);
  const outstanding = tuition.reduce((acc, e) => acc + e.outstanding, 0);

  return (
    <div className="space-y-7">
      <PortalPageHeader
        eyebrow="Student"
        title="Your progress"
        description="Attendance, recent scores, schedule, and tuition at a glance."
      />

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <PortalKpiCard
          label="Attendance"
          value={formatPercent(summary.attendance_percentage, 0)}
          hint={`${summary.present + summary.makeup}/${summary.total - summary.excused} attended`}
          tone={tone}
          icon={<CheckCircle2 className="size-4" aria-hidden />}
        />
        <PortalKpiCard
          label="Recent score avg"
          value={lastAvg !== null ? lastAvg.toFixed(1) : '—'}
          hint={`Trend: ${trend}`}
          tone={
            trend === 'improving'
              ? 'positive'
              : trend === 'declining'
                ? 'warning'
                : 'default'
          }
          icon={<TrendingUp className="size-4" aria-hidden />}
        />
        <PortalKpiCard
          label="Make-up credits"
          value={totalCredits}
          hint="Use for missed-session make-ups"
          icon={<CircleDot className="size-4" aria-hidden />}
        />
        <PortalKpiCard
          label="Outstanding tuition"
          value={formatVnd(outstanding)}
          hint="Prepaid · non-refundable"
          tone={outstanding > 0 ? 'warning' : 'positive'}
          icon={<Wallet className="size-4" aria-hidden />}
        />
      </section>

      <section className="grid gap-4 lg:grid-cols-3">
        <RecentSessionsCard rows={recent} fullLogHref="/student/attendance" />

        <aside className="space-y-3">
          <Link
            href="/student/book-private"
            className="block rounded-xl border border-border bg-card p-4 hover:bg-muted/40"
          >
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              <CalendarPlus className="size-3.5" aria-hidden /> Book a private lesson
            </div>
            <div className="mt-1 text-sm">
              1-on-1 sessions. Uses 1 credit per booking.
            </div>
          </Link>
          <Link
            href="/student/buy-credits"
            className="block rounded-xl border border-border bg-card p-4 hover:bg-muted/40"
          >
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              <CreditCard className="size-3.5" aria-hidden /> Buy extra credits
            </div>
            <div className="mt-1 text-sm">
              Discounted bundles · used for make-ups + private lessons.
            </div>
          </Link>
          <Link
            href="/student/schedule"
            className="block rounded-xl border border-border bg-card p-4 hover:bg-muted/40"
          >
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              <CalendarRange className="size-3.5" aria-hidden /> Schedule
            </div>
            <div className="mt-1 text-sm">Next 4 weeks of classes.</div>
          </Link>
        </aside>
      </section>
    </div>
  );
}

function trendOf(recent: number[], prior: number[]): 'improving' | 'declining' | 'stable' {
  const a = avg(recent);
  const b = avg(prior);
  if (a > b + 0.3) return 'improving';
  if (a < b - 0.3) return 'declining';
  return 'stable';
}

function avg(arr: number[]): number {
  if (arr.length === 0) return 0;
  return arr.reduce((s, v) => s + v, 0) / arr.length;
}
