'use server';

/**
 * Accountant — resolve a commission appeal (US-SC.5 receiving side).
 *
 * `upheld`   -> reverses the claw-back on the linked commission, leaving the
 *               row in 'payable' (NOT 'paid' — the accountant will batch-approve
 *               it next).
 * `rejected` -> records the decision; commission stays clawed back.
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

const REASON_MIN = 10;
const REASON_MAX = 2000;

export async function resolveAppeal(
  formData: FormData,
): Promise<ActionResult> {
  try {
    const { userId, session } = await requireRole('accountant');
    const appealId = parseString(formData.get('appeal_id'));
    const decision = parseString(formData.get('decision'));
    const reason = parseString(formData.get('reason'));

    if (!appealId) {
      return { ok: false, error: 'Missing appeal id.', field: 'appeal_id' };
    }
    if (decision !== 'upheld' && decision !== 'rejected') {
      return { ok: false, error: 'Decision must be upheld or rejected.', field: 'decision' };
    }
    if (reason.length < REASON_MIN) {
      return {
        ok: false,
        error: `Reason must be at least ${REASON_MIN} characters.`,
        field: 'reason',
      };
    }
    if (reason.length > REASON_MAX) {
      return { ok: false, error: 'Reason too long.', field: 'reason' };
    }

    const supabase = await createClient();
    const { data: appeal } = await supabase
      .from('commission_appeals')
      .select('id, chain_id, commission_id, status')
      .eq('id', appealId)
      .maybeSingle();
    if (!appeal) {
      return { ok: false, error: 'Appeal not found.', field: 'appeal_id' };
    }
    if (appeal.chain_id !== session.chainId) {
      return { ok: false, error: 'Appeal is outside your chain.' };
    }
    if (appeal.status !== 'open') {
      return { ok: false, error: 'Appeal has already been resolved.' };
    }

    const { error: updAppealErr } = await supabase
      .from('commission_appeals')
      .update({
        status: decision,
        accountant_user_id: userId,
        decision_at: new Date().toISOString(),
        decision_reason: reason,
      })
      .eq('id', appealId)
      .eq('status', 'open');
    if (updAppealErr) {
      console.error('[accountant] resolveAppeal update appeal failed', {
        code: updAppealErr.code,
      });
      return { ok: false, error: 'Could not resolve appeal.' };
    }

    if (decision === 'upheld') {
      // Reverse the claw-back. The commission goes back to 'payable' so the
      // accountant can include it in the next monthly batch.
      //
      // Defense-in-depth: filter on claw_back=true so two accountants who
      // double-click `upheld` cannot double-reverse. If 0 rows match, we treat
      // it as already-reversed and log a warning — the appeal status update
      // above still stands.
      const { data: reversed, error: revErr } = await supabase
        .from('commissions')
        .update({
          claw_back: false,
          claw_back_reason: null,
          claw_back_date: null,
          status: 'payable',
          paid_amount: 0,
        })
        .eq('id', appeal.commission_id)
        .eq('chain_id', session.chainId)
        .eq('claw_back', true)
        .select('id');
      if (revErr) {
        console.error('[accountant] resolveAppeal reverse claw failed', {
          code: revErr.code,
        });
        return {
          ok: false,
          error: 'Appeal resolved but commission reversal failed. Contact support.',
        };
      }
      if (!reversed || reversed.length === 0) {
        console.warn('[accountant] resolveAppeal claw-back already reversed', {
          appeal_id: appealId,
          commission_id: appeal.commission_id,
        });
      }
    }

    await supabase.from('audit_logs').insert({
      chain_id: session.chainId,
      table_name: 'commission_appeals',
      action: 'UPDATE',
      new_data: {
        appeal_id: appealId,
        commission_id: appeal.commission_id,
        decision,
      },
      user_id: userId,
    });

    revalidatePath('/accountant/appeals');
    revalidatePath('/accountant/commissions');
    revalidatePath('/sales-consultant/appeals');
    return { ok: true, message: `Appeal ${decision}.` };
  } catch (err) {
    if (isRedirect(err)) throw err;
    console.error('[accountant] resolveAppeal threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return { ok: false, error: 'Unexpected error resolving appeal.' };
  }
}
