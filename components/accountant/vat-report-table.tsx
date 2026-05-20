/**
 * VAT report table (US-A.6) — pure presentational; grouped by curriculum.
 *
 * Issue: #23
 */

import { formatVnd } from '@/lib/format';
import { CURRICULUM_LABEL } from '@/lib/data/accountant/types';
import type { VatReport } from '@/lib/data/accountant/types';

export function VatReportTable({ report }: { report: VatReport }) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <table className="w-full text-sm">
        <thead className="bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
          <tr>
            <th className="px-4 py-2.5 text-left font-medium">Curriculum</th>
            <th className="px-4 py-2.5 text-right font-medium">Payments</th>
            <th className="px-4 py-2.5 text-right font-medium">
              Taxable revenue
            </th>
            <th className="px-4 py-2.5 text-right font-medium">VAT (10%)</th>
          </tr>
        </thead>
        <tbody>
          {report.buckets.map((b) => (
            <tr
              key={b.curriculum}
              className="border-t border-border align-top"
            >
              <td className="px-4 py-2.5 font-medium">
                {CURRICULUM_LABEL[b.curriculum]}
              </td>
              <td className="px-4 py-2.5 text-right tabular-nums text-muted-foreground">
                {b.payment_count}
              </td>
              <td className="px-4 py-2.5 text-right tabular-nums">
                {formatVnd(b.taxable_revenue)}
              </td>
              <td className="px-4 py-2.5 text-right tabular-nums">
                {formatVnd(b.vat_amount)}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-foreground/20 bg-muted/30 font-semibold">
            <td className="px-4 py-2.5">Total</td>
            <td className="px-4 py-2.5 text-right tabular-nums">
              {report.buckets.reduce((s, b) => s + b.payment_count, 0)}
            </td>
            <td className="px-4 py-2.5 text-right tabular-nums">
              {formatVnd(report.taxable_total)}
            </td>
            <td className="px-4 py-2.5 text-right tabular-nums">
              {formatVnd(report.vat_total)}
            </td>
          </tr>
        </tfoot>
      </table>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-muted/20 px-4 py-2.5 text-xs text-muted-foreground">
        <span>
          Non-taxable items (make-up credit purchases):{' '}
          <span className="font-medium text-foreground">
            {formatVnd(report.non_taxable_total)}
          </span>
        </span>
        {report.needs_review_count > 0 ? (
          <span className="rounded-md bg-amber-100 px-2 py-0.5 text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
            {report.needs_review_count} payment(s) need VAT classification
          </span>
        ) : null}
      </div>
    </div>
  );
}
