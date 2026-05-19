/**
 * /parent/attendance — full attendance log for the selected child.
 *
 * Covers US-P.1 (attendance + scores + teacher comments).
 *
 * Issue: #22
 */

import { requireRole } from '@/lib/auth/require-role';
import { resolveChild } from '@/lib/data/parent/resolve-child';
import {
  hasPendingRecentAttendance,
  listAttendance,
} from '@/lib/data/portal/attendance';
import {
  attendanceTone,
  summariseAttendance,
} from '@/lib/data/portal/types';
import { PortalPageHeader } from '@/components/portal/page-header';
import { PortalKpiCard } from '@/components/portal/kpi-card';
import { AttendanceTable } from '@/components/portal/attendance-table';
import { formatPercent } from '@/lib/format';

export const dynamic = 'force-dynamic';

export default async function ParentAttendancePage({
  searchParams,
}: {
  searchParams: Promise<{ childId?: string }>;
}) {
  const { userId } = await requireRole('parent');
  const { childId } = await searchParams;
  const child = await resolveChild(userId, childId);

  if (!child) {
    return (
      <div className="space-y-7">
        <PortalPageHeader
          eyebrow="Parent"
          title="Attendance"
          description="Pick a child from the sidebar to view their attendance."
        />
      </div>
    );
  }

  const [rows, pending] = await Promise.all([
    listAttendance({ studentId: child.id, limit: 200 }),
    hasPendingRecentAttendance(child.id),
  ]);
  const summary = summariseAttendance(rows);
  const tone = attendanceTone(summary.attendance_percentage);

  return (
    <div className="space-y-7">
      <PortalPageHeader
        eyebrow="Parent · attendance"
        title={`${child.first_name} ${child.last_name}`}
        description="All recorded sessions with score and teacher feedback. Color-coded by attendance rate."
      />

      {pending ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-200">
          Attendance for the latest session is still pending. Teachers have a
          24-hour edit window.
        </div>
      ) : null}

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <PortalKpiCard
          label="Attendance %"
          value={formatPercent(summary.attendance_percentage, 0)}
          hint="Excused sessions excluded from denominator"
          tone={tone}
        />
        <PortalKpiCard
          label="Present"
          value={summary.present + summary.makeup}
          hint="Includes make-up sessions"
          tone="positive"
        />
        <PortalKpiCard
          label="Absent"
          value={summary.absent}
          hint="Each absence adds 1 make-up credit"
          tone={summary.absent > 0 ? 'warning' : 'default'}
        />
        <PortalKpiCard
          label="Excused"
          value={summary.excused}
          hint="Not counted against the student"
        />
      </section>

      <AttendanceTable rows={rows} />
    </div>
  );
}
