/**
 * Chain-owner expense approval queue (US-CO.4).
 *
 * Surfaces every expense above the configured threshold that is still in
 * `pending` status, plus the audit trail of recent approval actions.
 *
 * Issue: #18
 */
import 'server-only';

import { createClient } from '@/lib/supabase/server';
import type {
  ExpenseRow,
  ExpenseApprovalLogRow,
} from '@/lib/types/database';

export interface ExpensePending extends ExpenseRow {
  branch_name: string;
  recorded_by_name: string | null;
}

export async function listPendingApprovalExpenses(
  chainId: string,
  threshold: number,
): Promise<ExpensePending[]> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('expenses')
      .select('*')
      .eq('chain_id', chainId)
      .eq('status', 'pending')
      .gt('amount', threshold)
      .order('expense_date', { ascending: false });

    if (error) {
      console.error('[chain-owner] listPendingApprovalExpenses failed', {
        code: error.code,
      });
      return [];
    }

    const expenses = (data ?? []) as ExpenseRow[];
    if (expenses.length === 0) return [];

    const branchIds = Array.from(new Set(expenses.map((e) => e.branch_id)));
    const recorderIds = expenses
      .map((e) => e.recorded_by)
      .filter((v): v is string => Boolean(v));

    const { data: branches } = await supabase
      .from('branches')
      .select('id, name')
      .in('id', branchIds);
    const branchMap = new Map<string, string>(
      (branches ?? []).map((b) => [b.id, b.name]),
    );

    const recorderMap = new Map<string, string>();
    if (recorderIds.length > 0) {
      const { data: profiles } = await supabase
        .from('user_profiles')
        .select('id, full_name')
        .in('id', recorderIds);
      for (const p of profiles ?? []) {
        recorderMap.set(p.id, p.full_name);
      }
    }

    return expenses.map((e) => ({
      ...e,
      branch_name: branchMap.get(e.branch_id) ?? '—',
      recorded_by_name: e.recorded_by
        ? (recorderMap.get(e.recorded_by) ?? null)
        : null,
    }));
  } catch (err) {
    console.error('[chain-owner] listPendingApprovalExpenses threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return [];
  }
}

export async function listRecentApprovalLog(
  chainId: string,
  limit = 20,
): Promise<ExpenseApprovalLogRow[]> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('expense_approval_log')
      .select('*')
      .eq('chain_id', chainId)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) {
      console.error('[chain-owner] listRecentApprovalLog failed', {
        code: error.code,
      });
      return [];
    }
    return (data ?? []) as ExpenseApprovalLogRow[];
  } catch (err) {
    console.error('[chain-owner] listRecentApprovalLog threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return [];
  }
}
