/**
 * Accountant — expense list / detail + approval threshold lookup (US-A.4).
 *
 * Issue: #23
 */
import 'server-only';

import { createClient } from '@/lib/supabase/server';
import type { ExpenseCategory, ExpenseStatus } from '@/lib/types/database';

import {
  NEEDS_APPROVAL_FALLBACK_THRESHOLD,
  type ExpenseListRow,
} from './types';

interface ExpenseJoin {
  id: string;
  branch_id: string;
  amount: number;
  category: ExpenseCategory;
  description: string;
  status: ExpenseStatus;
  expense_date: string;
  invoice_file: string | null;
  recorded_by: string | null;
  created_at: string;
  branches: { name: string } | null;
}

export interface ExpenseFilters {
  branchId?: string;
  status?: ExpenseStatus;
  month?: string; // YYYY-MM
}

export async function listExpenses(
  chainId: string,
  filters: ExpenseFilters = {},
): Promise<ExpenseListRow[]> {
  try {
    const supabase = await createClient();
    let q = supabase
      .from('expenses')
      .select(
        `id, branch_id, amount, category, description, status,
         expense_date, invoice_file, recorded_by, created_at,
         branches:branch_id ( name )`,
      )
      .eq('chain_id', chainId)
      .order('expense_date', { ascending: false })
      .limit(300);

    if (filters.branchId) q = q.eq('branch_id', filters.branchId);
    if (filters.status) q = q.eq('status', filters.status);
    if (filters.month) {
      const start = `${filters.month}-01`;
      const next = new Date(`${filters.month}-01T00:00:00Z`);
      next.setUTCMonth(next.getUTCMonth() + 1);
      const end = next.toISOString().slice(0, 10);
      q = q.gte('expense_date', start).lt('expense_date', end);
    }

    const { data } = await q;
    return ((data ?? []) as unknown as ExpenseJoin[]).map((r) => ({
      id: r.id,
      branch_id: r.branch_id,
      branch_name: r.branches?.name ?? 'Branch',
      amount: r.amount,
      category: r.category,
      description: r.description,
      status: r.status,
      expense_date: r.expense_date,
      invoice_file: r.invoice_file,
      recorded_by: r.recorded_by,
      created_at: r.created_at,
    }));
  } catch (err) {
    console.error('[accountant] listExpenses threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return [];
  }
}

export async function getExpenseDetail(id: string) {
  const supabase = await createClient();
  const [{ data: expense }, { data: log }] = await Promise.all([
    supabase
      .from('expenses')
      .select(
        `id, chain_id, branch_id, amount, category, description, status,
         expense_date, invoice_file, recorded_by, approved_by, created_at,
         branches:branch_id ( name )`,
      )
      .eq('id', id)
      .maybeSingle(),
    supabase
      .from('expense_approval_log')
      .select(
        `id, action, reason, acted_by, created_at,
         user_profiles:acted_by ( full_name )`,
      )
      .eq('expense_id', id)
      .order('created_at', { ascending: true }),
  ]);
  return { expense, log: log ?? [] };
}

/**
 * Read the chain's expense-approval threshold from chain_settings; fall
 * back to a constant if not configured (defensive — column always exists
 * in 11_chain_owner but row may be missing on a fresh chain).
 *
 * TODO(#23 follow-up): make the constant configurable from /chain-owner.
 */
export async function getExpenseApprovalThreshold(
  chainId: string,
): Promise<number> {
  try {
    const supabase = await createClient();
    const { data } = await supabase
      .from('chain_settings')
      .select('expense_approval_threshold')
      .eq('chain_id', chainId)
      .maybeSingle();
    if (
      data
      && typeof data.expense_approval_threshold === 'number'
      && data.expense_approval_threshold > 0
    ) {
      return data.expense_approval_threshold;
    }
  } catch (err) {
    console.error('[accountant] getExpenseApprovalThreshold threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
  }
  return NEEDS_APPROVAL_FALLBACK_THRESHOLD;
}
