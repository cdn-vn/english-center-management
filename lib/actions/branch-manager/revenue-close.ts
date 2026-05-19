'use server';

/**
 * Branch-manager daily revenue close (US-BM.4 / AC: daily revenue close).
 *
 * Single-button "Close" inserts a daily_revenue_close row for today
 * (RLS enforces branch scoping) and snapshots:
 *   - per-method totals from v_branch_daily_revenue
 *   - manager-reported total_recorded
 *   - discrepancy = expected_total - total_recorded
 *
 * Once inserted, is_locked=true (DB default). Only chain_owner can flip
 * back to false (see migration 12 policy split).
 *
 * Issue: #19
 */

import { revalidatePath } from 'next/cache';

import { requireRole } from '@/lib/auth/require-role';
import { createClient } from '@/lib/supabase/server';
import { getBranchDailyAggregate } from '@/lib/data/branch-manager/revenue-close';
import { formatVnd } from '@/lib/format';
import {
  ActionResult,
  isRedirect,
  parseInteger,
  parseString,
} from '@/lib/actions/branch-manager/shared';

const VND_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export async function closeDailyRevenue(
  formData: FormData,
): Promise<ActionResult> {
  try {
    const { userId, session } = await requireRole('branch_manager');
    if (!session.branchId) {
      return { ok: false, error: 'Branch not assigned.' };
    }
    const closeDate = parseString(formData.get('close_date'));
    const recorded = parseInteger(formData.get('total_recorded'));
    const notes = parseString(formData.get('notes'));

    if (!closeDate || !VND_DATE_PATTERN.test(closeDate)) {
      return {
        ok: false,
        error: 'Invalid close date.',
        field: 'close_date',
      };
    }
    if (recorded === null || recorded < 0) {
      return {
        ok: false,
        error: 'Total recorded must be ≥ 0.',
        field: 'total_recorded',
      };
    }

    const supabase = await createClient();

    // Re-check that no LOCKED row already exists for the day.
    const { data: existing, error: existsErr } = await supabase
      .from('daily_revenue_close')
      .select('id, is_locked')
      .eq('branch_id', session.branchId)
      .eq('close_date', closeDate)
      .maybeSingle();
    if (existsErr) {
      console.error('[branch-manager] closeDailyRevenue lookup failed', {
        code: existsErr.code,
      });
      return { ok: false, error: 'Could not check existing close.' };
    }
    if (existing && existing.is_locked) {
      return {
        ok: false,
        error: 'Today is already closed. Re-opening requires the chain owner.',
      };
    }

    const aggregate = await getBranchDailyAggregate(
      session.branchId,
      closeDate,
    );

    if (existing && !existing.is_locked) {
      // Re-close after chain-owner re-open: overwrite totals.
      // RLS allows this UPDATE only when the pre-row is_locked=false AND
      // the post-row is_locked=true (see policy in migration 12). We still
      // re-select afterwards to defend against silent RLS rejects that
      // return no rows-affected without an error.
      const { error: updErr } = await supabase
        .from('daily_revenue_close')
        .update({
          total_cash: aggregate.cash_total,
          total_bank: aggregate.bank_total,
          total_ewallet: aggregate.ewallet_total,
          total_credit: aggregate.credit_total,
          total_recorded: recorded,
          expected_total: aggregate.total,
          discrepancy: aggregate.total - recorded,
          notes: notes || null,
          closed_by: userId,
          is_locked: true,
        })
        .eq('id', existing.id)
        .eq('branch_id', session.branchId);
      if (updErr) {
        console.error('[branch-manager] closeDailyRevenue re-close failed', {
          code: updErr.code,
        });
        return { ok: false, error: 'Could not re-close day.' };
      }

      // Verify the row really did flip back to locked under our identity.
      const { data: verify, error: verifyErr } = await supabase
        .from('daily_revenue_close')
        .select('is_locked, closed_by')
        .eq('id', existing.id)
        .eq('branch_id', session.branchId)
        .maybeSingle();
      if (verifyErr || !verify) {
        console.error('[branch-manager] closeDailyRevenue verify failed', {
          code: verifyErr?.code,
        });
        return { ok: false, error: 'Could not confirm re-close.' };
      }
      if (verify.is_locked !== true || verify.closed_by !== userId) {
        console.error('[branch-manager] closeDailyRevenue silent reject', {
          is_locked: verify.is_locked,
        });
        return {
          ok: false,
          error: 'Re-close was rejected by the database. Refresh and retry.',
        };
      }
    } else {
      const { error: insErr } = await supabase
        .from('daily_revenue_close')
        .insert({
          chain_id: session.chainId,
          branch_id: session.branchId,
          close_date: closeDate,
          total_cash: aggregate.cash_total,
          total_bank: aggregate.bank_total,
          total_ewallet: aggregate.ewallet_total,
          total_credit: aggregate.credit_total,
          total_recorded: recorded,
          expected_total: aggregate.total,
          discrepancy: aggregate.total - recorded,
          notes: notes || null,
          closed_by: userId,
          is_locked: true,
        });
      if (insErr) {
        console.error('[branch-manager] closeDailyRevenue insert failed', {
          code: insErr.code,
        });
        return { ok: false, error: 'Could not close day.' };
      }
    }

    revalidatePath('/branch-manager/revenue-close');
    revalidatePath('/branch-manager/dashboard');
    const variance = aggregate.total - recorded;
    return {
      ok: true,
      message:
        variance === 0
          ? 'Day closed. No discrepancy.'
          : `Day closed with ${variance > 0 ? '-' : '+'}${formatVnd(Math.abs(variance))} variance flagged.`,
    };
  } catch (err) {
    if (isRedirect(err)) throw err;
    console.error('[branch-manager] closeDailyRevenue threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return { ok: false, error: 'Unexpected error closing day.' };
  }
}
