/**
 * /teacher/schedule — 4-week calendar (US-T.1).
 *
 * The current week + the next three weeks. Each cell links to attendance
 * for the underlying session. Substitute coverage is rendered in amber;
 * cancelled classes are struck through.
 *
 * Issue: #21
 */

import { CalendarRange } from 'lucide-react';

import { requireRole } from '@/lib/auth/require-role';
import { getTeacherSessions } from '@/lib/data/teacher/schedule';
import { addDays, startOfWeekMonday } from '@/lib/data/teacher/types';
import { PageHeader } from '@/components/teacher/page-header';
import { FourWeekGrid } from '@/components/teacher/four-week-grid';

export const dynamic = 'force-dynamic';

export default async function TeacherSchedulePage() {
  const { userId } = await requireRole('teacher');

  const today = new Date().toISOString().slice(0, 10);
  const monday = startOfWeekMonday(today);
  const weekStarts = [0, 7, 14, 21].map((d) => addDays(monday, d));
  const lastDay = addDays(monday, 27);

  const sessions = await getTeacherSessions({
    teacherId: userId,
    fromDate: monday,
    toDate: lastDay,
  });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Schedule"
        title="Next 4 weeks"
        description="Your assigned classes plus any substitute coverage. Click a chip to open the attendance form for that session."
      />

      {sessions.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-muted/30 p-10 text-center">
          <CalendarRange
            className="mx-auto mb-3 size-8 text-muted-foreground"
            aria-hidden
          />
          <h2 className="font-heading text-base font-semibold">
            Nothing scheduled
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            You have no class sessions in the next four weeks. Ask your
            branch manager to assign you to a class.
          </p>
        </div>
      ) : (
        <FourWeekGrid weekStarts={weekStarts} sessions={sessions} />
      )}

      <p className="text-xs text-muted-foreground">
        Schedule changes (room, substitute, cancellation) are notified by
        email 48h ahead — wired in #22.
      </p>
    </div>
  );
}
