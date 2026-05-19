/**
 * Daily revenue close data (US-BM.4 / AC: daily revenue close).
 *
 * Returns:
 *   - Per-method aggregate of today's completed payments (for the form's
 *     expected totals).
 *   - The existing close row for today, if any.
 *   - The last 14 days of close history for the audit panel.
 *
 * Issue: #19
 */
import 'server-only';

import { createClient } from '@/lib/supabase/server';
import type { DailyRevenueCloseRow } from '@/lib/types/database';

export interface DailyRevenueAggregate {
  cash_total: number;
  bank_total: number;
  ewallet_total: number;
  credit_total: number;
  total: number;
  payment_count: number;
}

export async function getBranchDailyAggregate(
  branchId: string,
  isoDate: string,
): Promise<DailyRevenueAggregate> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('v_branch_daily_revenue')
      .select('cash_total, bank_total, ewallet_total, credit_total, total, payment_count')
      .eq('branch_id', branchId)
      .eq('day', isoDate)
      .maybeSingle();

    if (error) {
      console.error('[branch-manager] getBranchDailyAggregate failed', {
        code: error.code,
      });
    }
    const row = (data ?? null) as DailyRevenueAggregate | null;
    return {
      cash_total: row?.cash_total ?? 0,
      bank_total: row?.bank_total ?? 0,
      ewallet_total: row?.ewallet_total ?? 0,
      credit_total: row?.credit_total ?? 0,
      total: row?.total ?? 0,
      payment_count: row?.payment_count ?? 0,
    };
  } catch (err) {
    console.error('[branch-manager] getBranchDailyAggregate threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return {
      cash_total: 0,
      bank_total: 0,
      ewallet_total: 0,
      credit_total: 0,
      total: 0,
      payment_count: 0,
    };
  }
}

export async function getDailyCloseRow(
  branchId: string,
  isoDate: string,
): Promise<DailyRevenueCloseRow | null> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('daily_revenue_close')
      .select('*')
      .eq('branch_id', branchId)
      .eq('close_date', isoDate)
      .maybeSingle();
    if (error) {
      console.error('[branch-manager] getDailyCloseRow failed', {
        code: error.code,
      });
      return null;
    }
    return (data ?? null) as DailyRevenueCloseRow | null;
  } catch (err) {
    console.error('[branch-manager] getDailyCloseRow threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return null;
  }
}

export async function listRecentCloses(
  branchId: string,
  limit = 14,
): Promise<DailyRevenueCloseRow[]> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('daily_revenue_close')
      .select('*')
      .eq('branch_id', branchId)
      .order('close_date', { ascending: false })
      .limit(limit);
    if (error) {
      console.error('[branch-manager] listRecentCloses failed', {
        code: error.code,
      });
      return [];
    }
    return (data ?? []) as DailyRevenueCloseRow[];
  } catch (err) {
    console.error('[branch-manager] listRecentCloses threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return [];
  }
}
