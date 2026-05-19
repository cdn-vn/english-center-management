/**
 * /parent/schedule — upcoming 4-week schedule for the selected child.
 *
 * Covers US-P.2.
 *
 * Issue: #22
 */

import { requireRole } from '@/lib/auth/require-role';
import { resolveChild } from '@/lib/data/parent/resolve-child';
import { listUpcomingSessions } from '@/lib/data/portal/schedule';
import {
  addDays,
  fourWeekMondays,
  startOfWeekMonday,
} from '@/lib/data/portal/dates';
import { PortalPageHeader } from '@/components/portal/page-header';
import { ScheduleList } from '@/components/portal/schedule-list';

export const dynamic = 'force-dynamic';

export default async function ParentSchedulePage({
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
          title="Schedule"
          description="Pick a child from the sidebar."
        />
      </div>
    );
  }

  const today = new Date().toISOString().slice(0, 10);
  const monday = startOfWeekMonday(today);
  const weeks = fourWeekMondays(monday);
  const fromDate = weeks[0];
  const toDate = addDays(weeks[3], 6);

  const sessions = await listUpcomingSessions({
    studentId: child.id,
    fromDate,
    toDate,
  });

  return (
    <div className="space-y-7">
      <PortalPageHeader
        eyebrow="Parent · schedule"
        title={`${child.first_name} ${child.last_name}`}
        description="Next 4 weeks of classes — time, location, and teacher. Changes are pushed to email/Zalo 48h in advance."
      />
      <ScheduleList monday={monday} sessions={sessions} />
    </div>
  );
}
