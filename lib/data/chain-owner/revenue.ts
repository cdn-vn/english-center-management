/**
 * Chain-owner revenue queries (US-CO.1).
 *
 * Aggregates `v_branch_revenue_monthly` into the shapes the dashboard needs:
 *   - per-branch totals (MTD / QTD / YTD)
 *   - per-branch breakdown by class type (group / private / ielts / business)
 *   - per-branch revenue series for the last 6 months (chart)
 *   - "incomplete data" callout: last_payment_date per branch
 *
 * Issue: #18
 */
import 'server-only';

import { createClient } from '@/lib/supabase/server';
import type { CurriculumType } from '@/lib/types/database';
import type {
  BranchRevenueSummary,
  MonthlyRevenuePoint,
} from './revenue-types';

export type {
  BranchRevenueSummary,
  MonthlyRevenuePoint,
} from './revenue-types';

type ViewRow = {
  chain_id: string;
  branch_id: string;
  branch_name: string;
  branch_status: 'active' | 'inactive';
  month: string;
  curriculum_type: CurriculumType;
  revenue: number;
  payment_count: number;
  last_payment_date: string;
};

export interface RevenueDataset {
  branchSummaries: BranchRevenueSummary[];
  monthly: MonthlyRevenuePoint[];
  branchNames: Record<string, string>;
}

const ZERO_BY_TYPE = { group: 0, private: 0, ielts: 0, business: 0 };

function isInCurrentMonth(iso: string, now: Date): boolean {
  const d = new Date(iso);
  return (
    d.getUTCFullYear() === now.getUTCFullYear()
    && d.getUTCMonth() === now.getUTCMonth()
  );
}

function isInCurrentQuarter(iso: string, now: Date): boolean {
  const d = new Date(iso);
  if (d.getUTCFullYear() !== now.getUTCFullYear()) return false;
  return Math.floor(d.getUTCMonth() / 3) === Math.floor(now.getUTCMonth() / 3);
}

function isInCurrentYear(iso: string, now: Date): boolean {
  const d = new Date(iso);
  return d.getUTCFullYear() === now.getUTCFullYear();
}

export async function getRevenueDataset(
  chainId: string,
  options?: { branchId?: string | null; fromMonth?: string | null },
): Promise<RevenueDataset | null> {
  try {
    const supabase = await createClient();
    let query = supabase
      .from('v_branch_revenue_monthly')
      .select('*')
      .eq('chain_id', chainId);

    if (options?.branchId) query = query.eq('branch_id', options.branchId);
    if (options?.fromMonth) query = query.gte('month', options.fromMonth);

    const { data, error } = await query.order('month', { ascending: true });

    if (error) {
      console.error('[chain-owner] getRevenueDataset failed', {
        chain_id: chainId,
        code: error.code,
      });
      return null;
    }

    const rows = (data ?? []) as ViewRow[];
    const now = new Date();
    const summaries = new Map<string, BranchRevenueSummary>();
    const monthly = new Map<string, MonthlyRevenuePoint>();
    const branchNames: Record<string, string> = {};

    for (const r of rows) {
      branchNames[r.branch_id] = r.branch_name;

      // Per-branch summary roll-up
      const summary = summaries.get(r.branch_id) ?? {
        branchId: r.branch_id,
        branchName: r.branch_name,
        branchStatus: r.branch_status,
        mtd: 0,
        qtd: 0,
        ytd: 0,
        ...ZERO_BY_TYPE,
        privateCls: 0,
        lastPaymentDate: null as string | null,
      };

      const amount = Number(r.revenue);
      if (isInCurrentYear(r.month, now)) summary.ytd += amount;
      if (isInCurrentQuarter(r.month, now)) summary.qtd += amount;
      if (isInCurrentMonth(r.month, now)) summary.mtd += amount;

      if (r.curriculum_type === 'group') summary.group += amount;
      else if (r.curriculum_type === 'private') summary.privateCls += amount;
      else if (r.curriculum_type === 'ielts') summary.ielts += amount;
      else if (r.curriculum_type === 'business') summary.business += amount;

      if (
        !summary.lastPaymentDate
        || r.last_payment_date > summary.lastPaymentDate
      ) {
        summary.lastPaymentDate = r.last_payment_date;
      }

      summaries.set(r.branch_id, summary);

      // Per-month chart roll-up
      const point = monthly.get(r.month) ?? {
        month: r.month,
        total: 0,
        byBranch: {} as Record<string, number>,
      };
      point.total += amount;
      point.byBranch[r.branch_id] = (point.byBranch[r.branch_id] ?? 0) + amount;
      monthly.set(r.month, point);
    }

    return {
      branchSummaries: Array.from(summaries.values()).sort(
        (a, b) => b.ytd - a.ytd,
      ),
      monthly: Array.from(monthly.values()).sort((a, b) =>
        a.month.localeCompare(b.month),
      ),
      branchNames,
    };
  } catch (err) {
    console.error('[chain-owner] getRevenueDataset threw', {
      chain_id: chainId,
      message: err instanceof Error ? err.message : 'unknown',
    });
    return null;
  }
}
