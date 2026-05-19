/**
 * /student/makeup-requests — submit + view own make-up requests.
 *
 * Covers US-ST.6.
 *
 * Issue: #22
 */

import { requireRole } from '@/lib/auth/require-role';
import {
  listAbsentSessions,
  listAvailableSlots,
  type AvailableSlot,
} from '@/lib/data/portal/makeup-options';
import { listMakeupRequestsForStudent } from '@/lib/data/portal/makeup-requests';
import { submitStudentMakeupRequest } from '@/lib/actions/student/makeup-requests';
import { PortalPageHeader } from '@/components/portal/page-header';
import { MakeupRequestForm } from '@/components/portal/makeup-request-form';
import { MakeupRequestList } from '@/components/portal/makeup-request-list';

export const dynamic = 'force-dynamic';

export default async function StudentMakeupRequestsPage() {
  const { userId } = await requireRole('student');

  const [absents, requests] = await Promise.all([
    listAbsentSessions(userId),
    listMakeupRequestsForStudent(userId),
  ]);

  const classIds = Array.from(new Set(absents.map((a) => a.class_id)));
  const slotsByClass: Record<string, AvailableSlot[]> = {};
  await Promise.all(
    classIds.map(async (cid) => {
      slotsByClass[cid] = await listAvailableSlots(cid, '');
    }),
  );

  return (
    <div className="space-y-7">
      <PortalPageHeader
        eyebrow="Student"
        title="Make-up requests"
        description="Request a make-up for a missed session. Make-ups deduct credits, not money."
      />

      <section>
        <h2 className="mb-3 font-heading text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          New request
        </h2>
        <MakeupRequestForm
          absents={absents}
          slotsByClass={slotsByClass}
          action={submitStudentMakeupRequest}
        />
      </section>

      <section>
        <h2 className="mb-3 font-heading text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          History
        </h2>
        <MakeupRequestList rows={requests} />
      </section>
    </div>
  );
}
