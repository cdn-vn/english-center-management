/**
 * /teacher/dashboard — today's classes + pending attendance + alerts.
 *
 * Covers US-T.1 (today's slice of the 4-week schedule) and surfaces
 * shortcuts to leave-requests + make-up queue (US-T.3 / US-T.5).
 *
 * Issue: #21
 */

import Link from 'next/link';
import {
  CalendarDays,
  ClipboardList,
  CalendarOff,
  Repeat,
  GraduationCap,
} from 'lucide-react';

import { requireRole } from '@/lib/auth/require-role';
import { getTeacherDashboardKpis } from '@/lib/data/teacher/dashboard';
import { PageHeader } from '@/components/teacher/page-header';
import { KpiCard } from '@/components/teacher/kpi-card';
import { Badge } from '@/components/ui/badge';

export const dynamic = 'force-dynamic';

export default async function TeacherDashboardPage() {
  const { userId } = await requireRole('teacher');

  const today = new Date().toISOString().slice(0, 10);
  const kpis = await getTeacherDashboardKpis(userId, today);

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Teacher"
        title="Today at a glance"
        description="Your sessions for today, pending attendance, and shortcuts to leave + make-up activity touching your classes."
      />

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Today's sessions"
          value={kpis.todaysSessions.length}
          hint="Class blocks scheduled today"
          icon={<CalendarDays className="size-4" aria-hidden />}
        />
        <KpiCard
          label="Pending attendance"
          value={kpis.pendingAttendanceCount}
          tone={kpis.pendingAttendanceCount > 0 ? 'warning' : 'default'}
          hint="Sessions not yet recorded"
          icon={<ClipboardList className="size-4" aria-hidden />}
        />
        <KpiCard
          label="Active classes"
          value={kpis.ownActiveClasses}
          hint="Where you are the primary teacher"
          icon={<GraduationCap className="size-4" aria-hidden />}
        />
        <KpiCard
          label="Open leave + make-up"
          value={kpis.pendingLeaveRequests + kpis.pendingMakeupRequests}
          tone={
            kpis.pendingLeaveRequests + kpis.pendingMakeupRequests > 0
              ? 'warning'
              : 'default'
          }
          hint={`${kpis.pendingLeaveRequests} leave · ${kpis.pendingMakeupRequests} make-up`}
          icon={<CalendarOff className="size-4" aria-hidden />}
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
                {today} · click a session to mark attendance
              </p>
            </div>
            <Link
              href="/teacher/schedule"
              className="text-xs font-medium text-foreground/70 hover:text-foreground"
            >
              4-week view →
            </Link>
          </header>
          {kpis.todaysSessions.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-muted-foreground">
              No sessions today.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {kpis.todaysSessions.map((s) => (
                <li
                  key={s.session_id}
                  className="flex items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/teacher/sessions/${s.session_id}/attendance`}
                      className="text-sm font-medium hover:underline"
                    >
                      {s.class_name}
                    </Link>
                    <div className="text-xs text-muted-foreground">
                      {s.enrolled_count} students enrolled
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm tabular-nums text-muted-foreground">
                      {s.session_time.slice(0, 5)}
                    </span>
                    {s.attendance_filled ? (
                      <Badge className="bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                        Marked
                      </Badge>
                    ) : (
                      <Badge variant="outline">Pending</Badge>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <aside className="space-y-3">
          <Link
            href="/teacher/leave-requests"
            className="block rounded-xl border border-border bg-card p-4 hover:bg-muted/40"
          >
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              <CalendarOff className="size-3.5" aria-hidden /> Leave
            </div>
            <div className="mt-1 font-heading text-2xl font-semibold tabular-nums">
              {kpis.pendingLeaveRequests}
            </div>
            <div className="text-xs text-muted-foreground">
              Pending your branch manager&apos;s decision
            </div>
          </Link>
          <Link
            href="/teacher/makeup-requests"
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
        </aside>
      </section>

      <p className="text-xs text-muted-foreground">
        Attendance has a 24-hour edit window per session. Absent entries
        automatically add a make-up credit to the student. 48-hour schedule
        notifications via Zalo/email are wired in #22.
      </p>
    </div>
  );
}
