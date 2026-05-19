/**
 * /student/attendance — own attendance log + summary.
 *
 * Covers US-ST.1 (own attendance + scores + comments).
 *
 * Issue: #22
 */

import { requireRole } from '@/lib/auth/require-role';
import { listAttendance } from '@/lib/data/portal/attendance';
import {
  attendanceTone,
  summariseAttendance,
} from '@/lib/data/portal/types';
import { PortalPageHeader } from '@/components/portal/page-header';
import { PortalKpiCard } from '@/components/portal/kpi-card';
import { AttendanceTable } from '@/components/portal/attendance-table';
import { formatPercent } from '@/lib/format';

export const dynamic = 'force-dynamic';

export default async function StudentAttendancePage() {
  const { userId } = await requireRole('student');
  const rows = await listAttendance({ studentId: userId, limit: 200 });
  const summary = summariseAttendance(rows);
  const tone = attendanceTone(summary.attendance_percentage);

  return (
    <div className="space-y-7">
      <PortalPageHeader
        eyebrow="Student · attendance"
        title="Your attendance log"
        description="Every recorded session with score and teacher feedback."
      />

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <PortalKpiCard
          label="Attendance %"
          value={formatPercent(summary.attendance_percentage, 0)}
          hint="Excused sessions excluded"
          tone={tone}
        />
        <PortalKpiCard
          label="Present"
          value={summary.present + summary.makeup}
          tone="positive"
        />
        <PortalKpiCard
          label="Absent"
          value={summary.absent}
          tone={summary.absent > 0 ? 'warning' : 'default'}
          hint="Each absence adds 1 make-up credit"
        />
        <PortalKpiCard
          label="Excused"
          value={summary.excused}
          hint="Not counted against you"
        />
      </section>

      <AttendanceTable rows={rows} />
    </div>
  );
}
