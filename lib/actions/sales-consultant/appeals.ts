'use server';

/**
 * Sales-consultant commission appeal actions (US-SC.5).
 *
 *   - submitAppeal     consultant disputes a clawed-back commission row
 *
 * The accountant's resolve flow (UPDATE on commission_appeals) lands with
 * the Finance module (#23). Until then, appeals submitted here are listed in
 * /sales-consultant/appeals and accountants can already SELECT them via RLS.
 *
 * Issue: #20
 */

import { revalidatePath } from 'next/cache';

import { requireRole } from '@/lib/auth/require-role';
import { createClient } from '@/lib/supabase/server';
import {
  ActionResult,
  isRedirect,
  parseString,
} from '@/lib/actions/shared';
import type { CommissionAppealInsert } from '@/lib/types/database';

const REASON_MIN = 10;
const REASON_MAX = 2000;

export async function submitAppeal(formData: FormData): Promise<ActionResult> {
  try {
    const { userId, session } = await requireRole('sales_consultant');
    const commissionId = parseString(formData.get('commission_id'));
    const reason = parseString(formData.get('reason'));

    if (!commissionId) {
      return {
        ok: false,
        error: 'Pick the commission row you are appealing.',
        field: 'commission_id',
      };
    }
    if (reason.length < REASON_MIN) {
      return {
        ok: false,
        error: `Reason must be at least ${REASON_MIN} characters.`,
        field: 'reason',
      };
    }
    if (reason.length > REASON_MAX) {
      return {
        ok: false,
        error: 'Reason too long.',
        field: 'reason',
      };
    }

    const supabase = await createClient();
    // Verify commission belongs to the caller AND is actually clawed back.
    const { data: row, error: lookupErr } = await supabase
      .from('commissions')
      .select('id, user_id, claw_back, status, chain_id')
      .eq('id', commissionId)
      .eq('user_id', userId)
      .maybeSingle();
    if (lookupErr || !row) {
      return {
        ok: false,
        error: 'Commission row not found.',
        field: 'commission_id',
      };
    }
    if (!row.claw_back && row.status !== 'clawed_back') {
      return {
        ok: false,
        error: 'You can only appeal clawed-back commissions.',
        field: 'commission_id',
      };
    }

    // Prevent duplicate open appeals on the same commission.
    const { data: existing } = await supabase
      .from('commission_appeals')
      .select('id, status')
      .eq('commission_id', commissionId)
      .eq('consultant_id', userId)
      .eq('status', 'open')
      .maybeSingle();
    if (existing) {
      return {
        ok: false,
        error: 'You already have an open appeal for this commission.',
      };
    }

    const insert: CommissionAppealInsert = {
      chain_id: session.chainId,
      commission_id: commissionId,
      consultant_id: userId,
      reason,
      status: 'open',
    };
    const { error: insErr } = await supabase
      .from('commission_appeals')
      .insert(insert);
    if (insErr) {
      console.error('[sales-consultant] submitAppeal insert failed', {
        code: insErr.code,
      });
      return { ok: false, error: 'Could not submit appeal.' };
    }

    revalidatePath('/sales-consultant/appeals');
    revalidatePath('/sales-consultant/commissions');
    return { ok: true, message: 'Appeal submitted to accountant.' };
  } catch (err) {
    if (isRedirect(err)) throw err;
    console.error('[sales-consultant] submitAppeal threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return { ok: false, error: 'Unexpected error submitting appeal.' };
  }
}
