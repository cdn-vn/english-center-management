/**
 * Non-refundable tuition notice — required on every Tuition page (US-P.3).
 *
 * VN policy: tuition is non-refundable. Missed sessions deduct CREDITS, not
 * money. Surface this prominently with an amber banner so the user reads it
 * before viewing the balance.
 *
 * Issue: #22
 */

import { Info } from 'lucide-react';

export function NonRefundableBanner() {
  return (
    <div
      role="note"
      className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-900 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-200"
    >
      <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="text-sm leading-relaxed">
        <p className="font-medium">Tuition is non-refundable.</p>
        <p className="text-amber-900/80 dark:text-amber-200/80">
          Missed sessions deduct from your make-up credits, not your money.
          Credits expire at the end of the enrollment term.
        </p>
      </div>
    </div>
  );
}
