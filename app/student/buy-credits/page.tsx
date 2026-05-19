/**
 * /student/buy-credits — purchase add-on credit packages.
 *
 * Covers US-ST.5.
 *
 * Issue: #22
 */

import { requireRole } from '@/lib/auth/require-role';
import {
  getCreditBalance,
  listCreditPackages,
} from '@/lib/data/student/private-slots';
import { buyCredits } from '@/lib/actions/student/buy-credits';
import { PortalPageHeader } from '@/components/portal/page-header';
import { NonRefundableBanner } from '@/components/portal/non-refundable-banner';
import { BuyCreditsForm } from '@/components/student/buy-credits-form';

export const dynamic = 'force-dynamic';

export default async function StudentBuyCreditsPage() {
  const { userId } = await requireRole('student');

  const [packages, balance] = await Promise.all([
    listCreditPackages(),
    getCreditBalance(userId),
  ]);

  return (
    <div className="space-y-7">
      <PortalPageHeader
        eyebrow="Student"
        title="Buy extra credits"
        description="Top up credits for make-ups and private lessons. Larger packs are discounted."
      />

      <NonRefundableBanner />

      <BuyCreditsForm
        packages={packages}
        creditBalance={balance}
        action={buyCredits}
      />
    </div>
  );
}
