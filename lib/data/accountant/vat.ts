/**
 * VAT report (US-A.6). Joins payments -> enrollments -> classes, groups by
 * curriculum_type, applies 10% VAT on taxable revenue (group/private/ielts/
 * business). Make-up credit purchases (payment_method='credit') and refunds
 * are excluded.
 *
 * VND uses integer math: vat = floor(taxable * 10 / 100).
 *
 * Issue: #23
 */
import 'server-only';

import { createClient } from '@/lib/supabase/server';
import type { CurriculumType } from '@/lib/types/database';

import type { VatBucket, VatReport } from './types';

const VAT_RATE_NUM = 10;
const VAT_RATE_DEN = 100;

const ALL_CURRICULA: CurriculumType[] = [
  'group',
  'private',
  'ielts',
  'business',
];

interface VatJoin {
  id: string;
  amount: number;
  payment_method: string;
  status: string;
  enrollments: {
    classes: { curriculum_type: CurriculumType } | null;
  } | null;
}

function monthRange(month: string): { start: string; end: string } {
  const start = `${month}-01`;
  const next = new Date(`${month}-01T00:00:00Z`);
  next.setUTCMonth(next.getUTCMonth() + 1);
  return { start, end: next.toISOString().slice(0, 10) };
}

export async function getMonthlyVatReport(
  chainId: string,
  month: string,
  branchId: string | null = null,
): Promise<VatReport> {
  try {
    const supabase = await createClient();
    const { start, end } = monthRange(month);

    let q = supabase
      .from('payments')
      .select(
        `id, amount, payment_method, status,
         enrollments:enrollment_id (
           classes:class_id ( curriculum_type )
         )`,
      )
      .eq('chain_id', chainId)
      .eq('status', 'completed')
      .gte('payment_date', start)
      .lt('payment_date', end);
    if (branchId) q = q.eq('branch_id', branchId);

    const { data } = await q;
    const rows = (data ?? []) as unknown as VatJoin[];

    const bucketMap = new Map<CurriculumType, VatBucket>();
    for (const c of ALL_CURRICULA) {
      bucketMap.set(c, {
        curriculum: c,
        taxable_revenue: 0,
        vat_amount: 0,
        payment_count: 0,
      });
    }

    let nonTaxable = 0;
    let needsReview = 0;
    let needsReviewTotal = 0;

    for (const r of rows) {
      // make-up credit purchases are non-taxable; flag as such.
      if (r.payment_method === 'credit') {
        nonTaxable += r.amount;
        continue;
      }
      const curr = r.enrollments?.classes?.curriculum_type;
      if (!curr) {
        // missing curriculum -> review queue. Keep the amount in a third
        // bucket so the report still reconciles to gross revenue.
        needsReview += 1;
        needsReviewTotal += r.amount;
        continue;
      }
      const bucket = bucketMap.get(curr);
      if (!bucket) {
        needsReview += 1;
        needsReviewTotal += r.amount;
        continue;
      }
      bucket.taxable_revenue += r.amount;
      bucket.payment_count += 1;
    }

    let taxableTotal = 0;
    let vatTotal = 0;
    for (const bucket of bucketMap.values()) {
      bucket.vat_amount = Math.floor(
        (bucket.taxable_revenue * VAT_RATE_NUM) / VAT_RATE_DEN,
      );
      taxableTotal += bucket.taxable_revenue;
      vatTotal += bucket.vat_amount;
    }

    return {
      month,
      branch_id: branchId,
      buckets: Array.from(bucketMap.values()),
      taxable_total: taxableTotal,
      vat_total: vatTotal,
      non_taxable_total: nonTaxable,
      needs_review_count: needsReview,
      needs_review_total: needsReviewTotal,
    };
  } catch (err) {
    console.error('[accountant] getMonthlyVatReport threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return {
      month,
      branch_id: branchId,
      buckets: ALL_CURRICULA.map((c) => ({
        curriculum: c,
        taxable_revenue: 0,
        vat_amount: 0,
        payment_count: 0,
      })),
      taxable_total: 0,
      vat_total: 0,
      non_taxable_total: 0,
      needs_review_count: 0,
      needs_review_total: 0,
    };
  }
}
