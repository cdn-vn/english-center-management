/**
 * /student/tuition — own tuition balance + credits + payment history.
 *
 * Covers US-ST.3.
 *
 * Issue: #22
 */

import { requireRole } from '@/lib/auth/require-role';
import {
  getTuitionView,
  listPaymentHistory,
} from '@/lib/data/portal/tuition';
import { PortalPageHeader } from '@/components/portal/page-header';
import { NonRefundableBanner } from '@/components/portal/non-refundable-banner';
import { TuitionCard } from '@/components/portal/tuition-card';
import { formatVnd } from '@/lib/format';

export const dynamic = 'force-dynamic';

export default async function StudentTuitionPage() {
  const { userId } = await requireRole('student');

  const [tuition, payments] = await Promise.all([
    getTuitionView(userId),
    listPaymentHistory(userId),
  ]);

  return (
    <div className="space-y-7">
      <PortalPageHeader
        eyebrow="Student · tuition"
        title="Tuition + credits"
        description="Tuition is prepaid 3–6 months and non-refundable. Make-ups deduct credits."
      />

      <NonRefundableBanner />

      {tuition.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
          You have no active enrollment yet.
        </div>
      ) : (
        <section className="grid gap-3 lg:grid-cols-2">
          {tuition.map((e) => (
            <TuitionCard key={e.enrollment_id} enrollment={e} />
          ))}
        </section>
      )}

      <section className="rounded-xl border border-border bg-card">
        <header className="border-b border-border px-4 py-3">
          <h2 className="font-heading text-sm font-semibold">
            Payment history
          </h2>
        </header>
        {payments.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">
            No payments recorded yet.
          </p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-medium">Date</th>
                <th className="px-4 py-2.5 font-medium">Class</th>
                <th className="px-4 py-2.5 font-medium">Method</th>
                <th className="px-4 py-2.5 font-medium text-right">Amount</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {payments.map((p) => (
                <tr key={p.id}>
                  <td className="whitespace-nowrap px-4 py-2.5 tabular-nums">
                    {p.payment_date}
                  </td>
                  <td className="px-4 py-2.5">{p.class_name}</td>
                  <td className="px-4 py-2.5 capitalize">
                    {p.payment_method.replace('_', ' ')}
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums">
                    {formatVnd(p.amount)}
                  </td>
                  <td className="px-4 py-2.5 capitalize">{p.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
