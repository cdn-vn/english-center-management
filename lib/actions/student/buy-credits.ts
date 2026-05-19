'use server';

/**
 * Student buy-credits (US-ST.5).
 *
 * Flow:
 *   1. Validate role + the chosen credit_packages row is active and in the
 *      student's chain.
 *   2. Pick the student's primary active enrollment (where the credits are
 *      booked against). If none, refuse — there is no enrollment to attach
 *      credits to.
 *   3. INSERT into `payments` with method='ewallet', status='completed' (v1
 *      placeholder — the gateway is not wired; accountant verifies offline).
 *   4. INSERT into `student_credits` (credit_type='purchased', amount_change
 *      = +N, balance=current+N, reason="Purchased {package_name}").
 *
 * Note: the v1 model treats credits as enrollment-scoped (consistent with
 * make-up absences which always reference an enrollment). For a student with
 * multiple enrollments we pick the most recent active one.
 *
 * Issue: #22
 */

import { revalidatePath } from 'next/cache';

import { requireRole } from '@/lib/auth/require-role';
import { createClient } from '@/lib/supabase/server';
import {
  type ActionResult,
  isRedirect,
  parseString,
} from '@/lib/actions/shared';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function buyCredits(formData: FormData): Promise<ActionResult> {
  try {
    const { userId, session } = await requireRole('student');
    if (!session.chainId) {
      return { ok: false, error: 'Tenant assignment missing.' };
    }

    const packageId = parseString(formData.get('package_id'));
    if (!UUID.test(packageId)) {
      return {
        ok: false,
        error: 'Pick a credit package.',
        field: 'package_id',
      };
    }

    const supabase = await createClient();

    // 1. Load package, verify same chain + active.
    const { data: pkg } = await supabase
      .from('credit_packages')
      .select('id, chain_id, name, credits_count, price_vnd, is_active')
      .eq('id', packageId)
      .maybeSingle();
    if (!pkg || !pkg.is_active || pkg.chain_id !== session.chainId) {
      return {
        ok: false,
        error: 'Package is no longer available.',
        field: 'package_id',
      };
    }

    // 2. Pick primary active enrollment.
    const { data: enrol } = await supabase
      .from('enrollments')
      .select('id, branch_id')
      .eq('student_id', userId)
      .eq('status', 'active')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!enrol) {
      return {
        ok: false,
        error:
          'No active enrollment found. Credits can only be purchased against an active enrollment.',
      };
    }

    // 3. Record the payment. We intentionally use payment_method='ewallet' as
    //    the v1 placeholder — once the gateway is wired the status will be
    //    'pending' instead of 'completed'.
    const { error: payErr } = await supabase.from('payments').insert({
      chain_id: session.chainId,
      branch_id: enrol.branch_id,
      enrollment_id: enrol.id,
      amount: pkg.price_vnd,
      payment_method: 'ewallet',
      status: 'completed',
    });
    if (payErr) {
      console.error('[student] buyCredits payment insert failed', {
        code: payErr.code,
      });
      return { ok: false, error: 'Could not record payment.' };
    }

    // 4. Read latest balance, then bump.
    const { data: credRow } = await supabase
      .from('student_credits')
      .select('credit_balance')
      .eq('student_id', userId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    const balance = credRow?.credit_balance ?? 0;

    const { error: ledErr } = await supabase.from('student_credits').insert({
      student_id: userId,
      branch_id: enrol.branch_id,
      enrollment_id: enrol.id,
      credit_type: 'purchased',
      amount_change: pkg.credits_count,
      credit_balance: balance + pkg.credits_count,
      reason: `Purchased ${pkg.name}`,
    });
    if (ledErr) {
      console.error('[student] buyCredits ledger insert failed', {
        code: ledErr.code,
      });
      return {
        ok: false,
        error:
          'Payment recorded but credit balance failed to update — contact your branch manager.',
      };
    }

    revalidatePath('/student/buy-credits');
    revalidatePath('/student/tuition');
    revalidatePath('/student/dashboard');
    revalidatePath('/student/book-private');
    return {
      ok: true,
      message: `Added ${pkg.credits_count} credit${pkg.credits_count === 1 ? '' : 's'} (new balance: ${balance + pkg.credits_count}).`,
    };
  } catch (err) {
    if (isRedirect(err)) throw err;
    console.error('[student] buyCredits threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return { ok: false, error: 'Unexpected error.' };
  }
}
