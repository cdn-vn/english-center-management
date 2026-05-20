/**
 * Accountant dashboard KPIs (US-A.1..A.6 surface).
 *
 * All counts are scoped to the caller's chain. RLS does the scoping.
 *
 * Issue: #23
 */
import 'server-only';

import { createClient } from '@/lib/supabase/server';

import type { AccountantDashboardKpis } from './types';

function firstOfMonthIso(): string {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
    .toISOString()
    .slice(0, 10);
}

export async function getAccountantDashboard(
  chainId: string,
): Promise<AccountantDashboardKpis> {
  try {
    const supabase = await createClient();
    const month = firstOfMonthIso();

    const [
      paymentsRes,
      enrollmentsRes,
      expensesRes,
      appealsRes,
      commissionsRes,
    ] = await Promise.all([
      supabase
        .from('payments')
        .select('amount, status, payment_date')
        .eq('chain_id', chainId)
        .eq('status', 'completed')
        .gte('payment_date', month),
      supabase
        .from('enrollments')
        .select('id, payment_status, status')
        .eq('chain_id', chainId)
        .in('payment_status', ['unpaid', 'partial'])
        .neq('status', 'dropped'),
      supabase
        .from('expenses')
        .select('id, status, amount')
        .eq('chain_id', chainId)
        .eq('status', 'pending'),
      supabase
        .from('commission_appeals')
        .select('id, status')
        .eq('chain_id', chainId)
        .eq('status', 'open'),
      supabase
        .from('commissions')
        .select('earned_amount, status, claw_back')
        .eq('chain_id', chainId)
        .eq('status', 'payable')
        .eq('claw_back', false),
    ]);

    const revenueMtd = (paymentsRes.data ?? []).reduce(
      (sum, p) => sum + (p.amount ?? 0),
      0,
    );

    const outstandingCount = enrollmentsRes.data?.length ?? 0;

    // Overdue ~= same as outstanding for now (granular due-date overlay is
    // handled in /payments tracking page).
    const overdueCount = outstandingCount;

    const pendingExpenseApprovals = expensesRes.data?.length ?? 0;
    const openAppeals = appealsRes.data?.length ?? 0;

    const commissionPayableTotal = (commissionsRes.data ?? []).reduce(
      (sum, c) => sum + (c.earned_amount ?? 0),
      0,
    );

    return {
      revenueMtd,
      outstandingCount,
      pendingExpenseApprovals,
      openAppeals,
      commissionPayableTotal,
      overdueCount,
    };
  } catch (err) {
    console.error('[accountant] getAccountantDashboard threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return {
      revenueMtd: 0,
      outstandingCount: 0,
      pendingExpenseApprovals: 0,
      openAppeals: 0,
      commissionPayableTotal: 0,
      overdueCount: 0,
    };
  }
}
