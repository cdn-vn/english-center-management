/**
 * Accountant — commission ledger + batch fetchers (US-A.2).
 *
 * Read-only. The UPDATE flow (`payable -> paid`, batch INSERT) lives in
 * `lib/actions/accountant/commissions.ts`.
 *
 * Issue: #23
 */
import 'server-only';

import { createClient } from '@/lib/supabase/server';
import type { CommissionStatus } from '@/lib/types/database';

import type {
  BatchSummary,
  CommissionLedgerRow,
  MonthlyBatchPreview,
} from './types';

interface LedgerJoin {
  id: string;
  status: CommissionStatus;
  claw_back: boolean;
  earned_amount: number;
  paid_amount: number;
  rate: number;
  claw_back_reason: string | null;
  claw_back_date: string | null;
  enrollment_id: string;
  user_id: string;
  branch_id: string;
  batch_id: string | null;
  created_at: string;
  enrollments: {
    tuition_amount: number;
    students: { first_name: string; last_name: string } | null;
  } | null;
  user_profiles: { full_name: string } | null;
  branches: { name: string } | null;
}

export interface LedgerFilters {
  month: string; // YYYY-MM
  branchId?: string;
  status?: CommissionStatus;
}

function monthRange(month: string): { start: string; end: string } {
  const start = `${month}-01`;
  const next = new Date(`${month}-01T00:00:00Z`);
  next.setUTCMonth(next.getUTCMonth() + 1);
  return { start, end: next.toISOString() };
}

export async function getCommissionLedger(
  chainId: string,
  filters: LedgerFilters,
): Promise<CommissionLedgerRow[]> {
  try {
    const supabase = await createClient();
    const { start, end } = monthRange(filters.month);

    let q = supabase
      .from('commissions')
      .select(
        `id, status, claw_back, earned_amount, paid_amount, rate,
         claw_back_reason, claw_back_date, enrollment_id, user_id,
         branch_id, batch_id, created_at,
         enrollments:enrollment_id (
           tuition_amount,
           students:student_id ( first_name, last_name )
         ),
         user_profiles:user_id ( full_name ),
         branches:branch_id ( name )`,
      )
      .eq('chain_id', chainId)
      .gte('created_at', start)
      .lt('created_at', end)
      .order('status', { ascending: true })
      .order('created_at', { ascending: false });

    if (filters.branchId) q = q.eq('branch_id', filters.branchId);
    if (filters.status) q = q.eq('status', filters.status);

    const { data } = await q;
    return ((data ?? []) as unknown as LedgerJoin[]).map((r) => {
      const student = r.enrollments?.students;
      return {
        id: r.id,
        status: r.status,
        claw_back: r.claw_back,
        earned_amount: r.earned_amount,
        paid_amount: r.paid_amount,
        rate: r.rate,
        claw_back_reason: r.claw_back_reason,
        claw_back_date: r.claw_back_date,
        enrollment_id: r.enrollment_id,
        tuition_amount: r.enrollments?.tuition_amount ?? 0,
        student_name: student
          ? `${student.first_name} ${student.last_name}`.trim()
          : 'Unknown',
        consultant_name: r.user_profiles?.full_name ?? 'Consultant',
        consultant_id: r.user_id,
        branch_name: r.branches?.name ?? 'Branch',
        branch_id: r.branch_id,
        batch_id: r.batch_id,
        created_at: r.created_at,
      };
    });
  } catch (err) {
    console.error('[accountant] getCommissionLedger threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return [];
  }
}

/**
 * Per-branch preview of payable commissions for a month — drives the
 * Approve Batch card.
 */
export async function getMonthlyBatchPreviews(
  chainId: string,
  month: string,
): Promise<MonthlyBatchPreview[]> {
  try {
    const supabase = await createClient();
    const { start, end } = monthRange(month);

    const [{ data: rows }, { data: existing }, { data: branches }] =
      await Promise.all([
        supabase
          .from('commissions')
          .select('branch_id, earned_amount')
          .eq('chain_id', chainId)
          .eq('status', 'payable')
          .eq('claw_back', false)
          .gte('created_at', start)
          .lt('created_at', end),
        supabase
          .from('commission_batches')
          .select('branch_id')
          .eq('chain_id', chainId)
          .eq('month', `${month}-01`),
        supabase.from('branches').select('id, name').eq('chain_id', chainId),
      ]);

    const branchMap = new Map<string, string>();
    for (const b of branches ?? []) branchMap.set(b.id, b.name);

    const approvedSet = new Set(
      (existing ?? []).map((b) => b.branch_id),
    );

    const sums = new Map<string, { total: number; count: number }>();
    for (const r of rows ?? []) {
      const prev = sums.get(r.branch_id) ?? { total: 0, count: 0 };
      sums.set(r.branch_id, {
        total: prev.total + (r.earned_amount ?? 0),
        count: prev.count + 1,
      });
    }

    const previews: MonthlyBatchPreview[] = [];
    for (const [branchId, { total, count }] of sums.entries()) {
      previews.push({
        branch_id: branchId,
        branch_name: branchMap.get(branchId) ?? 'Branch',
        payable_total: total,
        payable_count: count,
        already_approved: approvedSet.has(branchId),
      });
    }
    previews.sort((a, b) => b.payable_total - a.payable_total);
    return previews;
  } catch (err) {
    console.error('[accountant] getMonthlyBatchPreviews threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return [];
  }
}

export async function listBatches(
  chainId: string,
  filters: { branchId?: string; month?: string } = {},
): Promise<BatchSummary[]> {
  try {
    const supabase = await createClient();
    let q = supabase
      .from('commission_batches')
      .select(
        `id, branch_id, month, approved_by, approved_at, total_amount,
         commission_count, notes,
         branches:branch_id ( name )`,
      )
      .eq('chain_id', chainId)
      .order('month', { ascending: false })
      .limit(100);
    if (filters.branchId) q = q.eq('branch_id', filters.branchId);
    if (filters.month) q = q.eq('month', `${filters.month}-01`);
    const { data } = await q;
    interface BatchJoin {
      id: string;
      branch_id: string;
      month: string;
      approved_by: string;
      approved_at: string;
      total_amount: number;
      commission_count: number;
      notes: string | null;
      branches: { name: string } | null;
    }
    return ((data ?? []) as unknown as BatchJoin[]).map((b) => ({
      id: b.id,
      branch_id: b.branch_id,
      branch_name: b.branches?.name ?? 'Branch',
      month: b.month,
      approved_by: b.approved_by,
      approved_at: b.approved_at,
      total_amount: b.total_amount,
      commission_count: b.commission_count,
      notes: b.notes,
    }));
  } catch (err) {
    console.error('[accountant] listBatches threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return [];
  }
}

export async function getBatchById(id: string) {
  const supabase = await createClient();
  const [{ data: batch }, { data: commissions }] = await Promise.all([
    supabase
      .from('commission_batches')
      .select(
        `id, chain_id, branch_id, month, approved_by, approved_at,
         total_amount, commission_count, notes,
         branches:branch_id ( name ),
         user_profiles:approved_by ( full_name )`,
      )
      .eq('id', id)
      .maybeSingle(),
    supabase
      .from('commissions')
      .select(
        `id, status, earned_amount, paid_amount, user_id, enrollment_id,
         user_profiles:user_id ( full_name ),
         enrollments:enrollment_id (
           students:student_id ( first_name, last_name )
         )`,
      )
      .eq('batch_id', id),
  ]);
  return { batch, commissions: commissions ?? [] };
}
