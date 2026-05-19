/**
 * /student/book-private — book a 1-on-1 private session.
 *
 * Covers US-ST.4.
 *
 * Issue: #22
 */

import { requireRole } from '@/lib/auth/require-role';
import {
  getCreditBalance,
  listPrivateSlots,
} from '@/lib/data/student/private-slots';
import { bookPrivateSlot } from '@/lib/actions/student/book-private';
import { PortalPageHeader } from '@/components/portal/page-header';
import { BookPrivateForm } from '@/components/student/book-private-form';

export const dynamic = 'force-dynamic';

export default async function StudentBookPrivatePage() {
  const { userId } = await requireRole('student');

  const [slots, balance] = await Promise.all([
    listPrivateSlots(userId),
    getCreditBalance(userId),
  ]);

  return (
    <div className="space-y-7">
      <PortalPageHeader
        eyebrow="Student"
        title="Book a private lesson"
        description="Pick from upcoming 1-on-1 sessions in your enrolled private classes. Each booking uses one credit."
      />
      <BookPrivateForm
        slots={slots}
        creditBalance={balance}
        action={bookPrivateSlot}
      />
    </div>
  );
}
