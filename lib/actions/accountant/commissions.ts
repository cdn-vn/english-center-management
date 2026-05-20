'use server';

/**
 * Accountant — commission batch approval + manual mark-paid (US-A.2).
 *
 *   - approveBatch    flip all 'payable' commissions in (chain, branch, month)
 *                     to 'paid' as a single audit-trailed batch
 *   - markCommissionPaid  escape hatch for a single row (rare)
 *
 * NO TRIGGER does the `payable -> paid` flip. That action lives here, by
 * design, per the VN finance model: accountant signs off explicitly before
 * any payout is considered executed.
 *
 * Issue: #23
 */

import { revalidatePath } from 'next/cache';

import { requireRole } from '@/lib/auth/require-role';
import { createClient } from '@/lib/supabase/server';
import {
  type ActionResult,
  isRedirect,
  parseString,
} from '@/lib/actions/shared';
import type { CommissionBatchInsert } from '@/lib/types/database';

type BatchResult = ActionResult & { warnings?: string[] };

const MAX_NOTES = 1000;

function monthFirstDay(month: string): string | null {
  if (!/^\d{4}-\d{2}$/.test(month)) return null;
  return `${month}-01`;
}

function monthRange(month: string): { start: string; end: string } | null {
  if (!/^\d{4}-\d{2}$/.test(month)) return null;
  const start = `${month}-01T00:00:00Z`;
  const next = new Date(start);
  next.setUTCMonth(next.getUTCMonth() + 1);
  return { start, end: next.toISOString() };
}

export async function approveBatch(formData: FormData): Promise<BatchResult> {
  try {
    const { userId, session } = await requireRole('accountant');
    const branchId = parseString(formData.get('branch_id'));
    const month = parseString(formData.get('month'));
    const notes = parseString(formData.get('notes')).slice(0, MAX_NOTES) || null;

    if (!branchId) {
      return { ok: false, error: 'Missing branch id.', field: 'branch_id' };
    }
    const monthIso = monthFirstDay(month);
    const range = monthRange(month);
    if (!monthIso || !range) {
      return { ok: false, error: 'Month must be YYYY-MM.', field: 'month' };
    }

    const supabase = await createClient();

    // Verify branch belongs to caller's chain.
    const { data: branch } = await supabase
      .from('branches')
      .select('id, chain_id')
      .eq('id', branchId)
      .maybeSingle();
    if (!branch || branch.chain_id !== session.chainId) {
      return {
        ok: false,
        error: 'Branch is outside your chain.',
        field: 'branch_id',
      };
    }

    // Idempotency — block re-approval for the same (chain, branch, month).
    const { data: prior } = await supabase
      .from('commission_batches')
      .select('id')
      .eq('chain_id', session.chainId)
      .eq('branch_id', branchId)
      .eq('month', monthIso)
      .maybeSingle();
    if (prior) {
      return {
        ok: false,
        error: 'A batch for this branch/month is already approved.',
      };
    }

    // Compute payable preview.
    const { data: payable } = await supabase
      .from('commissions')
      .select('id, earned_amount')
      .eq('chain_id', session.chainId)
      .eq('branch_id', branchId)
      .eq('status', 'payable')
      .eq('claw_back', false)
      .gte('created_at', range.start)
      .lt('created_at', range.end);

    if (!payable || payable.length === 0) {
      return { ok: false, error: 'No payable commissions in this period.' };
    }

    const totalAmount = payable.reduce(
      (sum, c) => sum + (c.earned_amount ?? 0),
      0,
    );
    const ids = payable.map((c) => c.id);

    // Step 1 — create the batch row.
    const batchInsert: CommissionBatchInsert = {
      chain_id: session.chainId,
      branch_id: branchId,
      month: monthIso,
      approved_by: userId,
      total_amount: totalAmount,
      commission_count: payable.length,
      notes,
    };
    const { data: batch, error: bErr } = await supabase
      .from('commission_batches')
      .insert(batchInsert)
      .select('id')
      .single();
    if (bErr || !batch) {
      console.error('[accountant] approveBatch insert batch failed', {
        code: bErr?.code,
      });
      return { ok: false, error: 'Could not create batch.' };
    }

    // Step 2 — flip each commission to 'paid' with paid_amount = earned.
    // We do this row-by-row because Supabase's REST update doesn't expose
    // FROM-style updates and we need paid_amount to match each row's earned.
    let failed = 0;
    let succeeded = 0;
    let actualSum = 0;
    for (const row of payable) {
      const { error } = await supabase
        .from('commissions')
        .update({
          status: 'paid',
          paid_amount: row.earned_amount,
          batch_id: batch.id,
        })
        .eq('id', row.id)
        .eq('status', 'payable');
      if (error) {
        failed += 1;
      } else {
        succeeded += 1;
        actualSum += row.earned_amount ?? 0;
      }
    }
    if (failed > 0) {
      console.error('[accountant] approveBatch partial flip', {
        failed,
        total: ids.length,
      });
    }

    // Step 3 — reconcile the batch row so its totals reflect ONLY commissions
    // that successfully attached to it. If everything failed, drop the batch.
    const warnings: string[] = [];
    if (succeeded === 0) {
      await supabase.from('commission_batches').delete().eq('id', batch.id);
      console.error('[accountant] approveBatch zero rows succeeded', {
        batch_id: batch.id,
        failed,
      });
      return {
        ok: false,
        error: `All ${failed} commission updates failed; batch was rolled back.`,
      };
    }
    if (failed > 0) {
      const { error: recErr } = await supabase
        .from('commission_batches')
        .update({ commission_count: succeeded, total_amount: actualSum })
        .eq('id', batch.id);
      if (recErr) {
        console.error('[accountant] approveBatch reconcile batch failed', {
          code: recErr.code,
          batch_id: batch.id,
        });
      }
      warnings.push(
        `${failed} commission(s) failed to update; batch totals adjusted to reflect ${succeeded} successful row(s).`,
      );
    }

    await supabase.from('audit_logs').insert({
      chain_id: session.chainId,
      table_name: 'commission_batches',
      action: 'INSERT',
      new_data: {
        batch_id: batch.id,
        branch_id: branchId,
        month: monthIso,
        commission_count: succeeded,
        total_amount: actualSum,
        partial_failures: failed,
      },
      user_id: userId,
    });

    revalidatePath('/accountant/commissions');
    revalidatePath('/accountant/dashboard');
    return {
      ok: true,
      message: `Batch approved — ${succeeded} commission(s) marked paid.`,
      ...(warnings.length > 0 ? { warnings } : {}),
    };
  } catch (err) {
    if (isRedirect(err)) throw err;
    console.error('[accountant] approveBatch threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return { ok: false, error: 'Unexpected error approving batch.' };
  }
}

export async function markCommissionPaid(
  formData: FormData,
): Promise<ActionResult> {
  try {
    const { userId, session } = await requireRole('accountant');
    const commissionId = parseString(formData.get('commission_id'));
    if (!commissionId) return { ok: false, error: 'Missing commission id.' };

    const supabase = await createClient();
    const { data: row } = await supabase
      .from('commissions')
      .select('id, chain_id, status, earned_amount, claw_back')
      .eq('id', commissionId)
      .maybeSingle();
    if (!row) return { ok: false, error: 'Commission not found.' };
    if (row.chain_id !== session.chainId) {
      return { ok: false, error: 'Commission is outside your chain.' };
    }
    if (row.status !== 'payable' || row.claw_back) {
      return {
        ok: false,
        error: 'Only non-clawed-back, payable rows can be marked paid.',
      };
    }

    const { error: updErr } = await supabase
      .from('commissions')
      .update({
        status: 'paid',
        paid_amount: row.earned_amount,
      })
      .eq('id', commissionId)
      .eq('status', 'payable');
    if (updErr) {
      console.error('[accountant] markCommissionPaid update failed', {
        code: updErr.code,
      });
      return { ok: false, error: 'Could not mark commission paid.' };
    }

    await supabase.from('audit_logs').insert({
      chain_id: session.chainId,
      table_name: 'commissions',
      action: 'UPDATE',
      new_data: { commission_id: commissionId, status: 'paid' },
      user_id: userId,
    });

    revalidatePath('/accountant/commissions');
    return { ok: true, message: 'Commission marked paid.' };
  } catch (err) {
    if (isRedirect(err)) throw err;
    console.error('[accountant] markCommissionPaid threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return { ok: false, error: 'Unexpected error.' };
  }
}
