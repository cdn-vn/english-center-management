/**
 * /student/schedule — next 4 weeks of own classes.
 *
 * Covers US-ST.2.
 *
 * Issue: #22
 */

import { requireRole } from '@/lib/auth/require-role';
import { listUpcomingSessions } from '@/lib/data/portal/schedule';
import {
  addDays,
  fourWeekMondays,
  startOfWeekMonday,
} from '@/lib/data/portal/dates';
import { PortalPageHeader } from '@/components/portal/page-header';
import { ScheduleList } from '@/components/portal/schedule-list';

export const dynamic = 'force-dynamic';

export default async function StudentSchedulePage() {
  const { userId } = await requireRole('student');

  const today = new Date().toISOString().slice(0, 10);
  const monday = startOfWeekMonday(today);
  const weeks = fourWeekMondays(monday);
  const fromDate = weeks[0];
  const toDate = addDays(weeks[3], 6);

  const sessions = await listUpcomingSessions({
    studentId: userId,
    fromDate,
    toDate,
  });

  return (
    <div className="space-y-7">
      <PortalPageHeader
        eyebrow="Student · schedule"
        title="Your next 4 weeks"
        description="Class times, locations, and teachers. Plan ahead so you don't miss a session."
      />
      <ScheduleList monday={monday} sessions={sessions} />
    </div>
  );
}
