/**
 * /parent/makeup-requests — submit + view make-up requests across children.
 *
 * Covers US-P.4 (request) and US-P.5 (status list).
 *
 * Issue: #22
 */

import { requireRole } from '@/lib/auth/require-role';
import { listChildren } from '@/lib/data/parent/children';
import {
  listAbsentSessions,
  listAvailableSlots,
  type AvailableSlot,
} from '@/lib/data/portal/makeup-options';
import { listMakeupRequestsForStudent } from '@/lib/data/portal/makeup-requests';
import { submitParentMakeupRequest } from '@/lib/actions/parent/makeup-requests';
import { PortalPageHeader } from '@/components/portal/page-header';
import { MakeupRequestForm } from '@/components/portal/makeup-request-form';
import { MakeupRequestList } from '@/components/portal/makeup-request-list';

export const dynamic = 'force-dynamic';

export default async function ParentMakeupRequestsPage() {
  const { userId } = await requireRole('parent');
  const children = await listChildren(userId);

  if (children.length === 0) {
    return (
      <div className="space-y-7">
        <PortalPageHeader
          eyebrow="Parent"
          title="Make-up requests"
          description="No child linked to your account yet."
        />
      </div>
    );
  }

  // Pull absents + slots + history for ALL children, merged. This keeps the
  // page useful when a parent has more than one child enrolled.
  const perChild = await Promise.all(
    children.map(async (c) => {
      const [absents, requests] = await Promise.all([
        listAbsentSessions(c.id),
        listMakeupRequestsForStudent(c.id),
      ]);
      return { childId: c.id, absents, requests };
    }),
  );

  const allAbsents = perChild.flatMap((p) => p.absents);
  const allRequests = perChild.flatMap((p) => p.requests);

  // Pre-fetch slot lists per class (no exclusion — the form passes the absent
  // session id at submit time and the action validates the slot is in the
  // right class).
  const classIds = Array.from(new Set(allAbsents.map((a) => a.class_id)));
  const slotsByClass: Record<string, AvailableSlot[]> = {};
  await Promise.all(
    classIds.map(async (cid) => {
      slotsByClass[cid] = await listAvailableSlots(cid, '');
    }),
  );

  return (
    <div className="space-y-7">
      <PortalPageHeader
        eyebrow="Parent"
        title="Make-up requests"
        description="Submit a make-up for a missed session and track approval status. Make-ups deduct credits, not money."
      />

      <section>
        <h2 className="mb-3 font-heading text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          New request
        </h2>
        <MakeupRequestForm
          childSummaries={children}
          absents={allAbsents}
          slotsByClass={slotsByClass}
          action={submitParentMakeupRequest}
          defaultChildId={children[0]?.id}
        />
      </section>

      <section>
        <h2 className="mb-3 font-heading text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          History
        </h2>
        <MakeupRequestList rows={allRequests} />
      </section>
    </div>
  );
}
