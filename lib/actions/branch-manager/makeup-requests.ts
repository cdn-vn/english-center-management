'use server';

/**
 * Branch-manager make-up request actions (US-BM.2).
 *
 * Approve flips makeup_requests.status -> 'used' which triggers the
 * deduct_credit_on_makeup_used trigger from 06_teacher_makeup.sql. The
 * trigger enforces the credit-balance ≥ 1 invariant; we re-validate
 * client-side too so the error message is friendly.
 *
 * Deny flips status -> 'denied' with manager_response stored.
 *
 * Issue: #19
 */

import { revalidatePath } from 'next/cache';

import { requireRole } from '@/lib/auth/require-role';
import { createClient } from '@/lib/supabase/server';
import {
  ActionResult,
  isRedirect,
  parseString,
} from '@/lib/actions/branch-manager/shared';

export async function decideMakeupRequest(
  formData: FormData,
): Promise<ActionResult> {
  try {
    const { session } = await requireRole('branch_manager');
    if (!session.branchId) {
      return { ok: false, error: 'Branch not assigned.' };
    }
    const makeupId = parseString(formData.get('makeup_id'));
    const action = parseString(formData.get('action'));
    const reason = parseString(formData.get('reason'));
    if (!makeupId) return { ok: false, error: 'Missing make-up id.' };
    if (action !== 'approve' && action !== 'deny') {
      return { ok: false, error: 'Invalid action.' };
    }
    if (action === 'deny' && !reason) {
      return {
        ok: false,
        error: 'Denial requires a reason.',
        field: 'reason',
      };
    }

    const supabase = await createClient();
    const { data: req, error: lookupErr } = await supabase
      .from('makeup_requests')
      .select(
        'id, enrollment_id, requested_slot_id, status',
      )
      .eq('id', makeupId)
      .eq('branch_id', session.branchId)
      .maybeSingle();
    if (lookupErr || !req) {
      console.error('[branch-manager] decideMakeupRequest lookup failed', {
        code: lookupErr?.code,
      });
      return { ok: false, error: 'Make-up request not found.' };
    }
    if (req.status !== 'pending') {
      return { ok: false, error: 'Make-up request already decided.' };
    }

    if (action === 'deny') {
      const { error: updErr } = await supabase
        .from('makeup_requests')
        .update({ status: 'denied', manager_response: reason })
        .eq('id', makeupId)
        .eq('branch_id', session.branchId);
      if (updErr) {
        console.error('[branch-manager] decideMakeupRequest deny failed', {
          code: updErr.code,
        });
        return { ok: false, error: 'Could not deny request.' };
      }
      revalidatePath('/branch-manager/makeup-requests');
      revalidatePath('/branch-manager/dashboard');
      return { ok: true, message: 'Make-up request denied.' };
    }

    // Approve path — re-check pre-conditions.
    const [creditsRes, sessionRes] = await Promise.all([
      supabase
        .from('student_credits')
        .select('credit_balance, created_at')
        .eq('enrollment_id', req.enrollment_id)
        .order('created_at', { ascending: false })
        .limit(1),
      supabase
        .from('class_sessions')
        .select('class_id')
        .eq('id', req.requested_slot_id)
        .maybeSingle(),
    ]);

    const balance =
      Array.isArray(creditsRes.data) && creditsRes.data[0]
        ? creditsRes.data[0].credit_balance
        : 0;
    if (balance < 1) {
      return {
        ok: false,
        error: 'Student has no make-up credits available.',
      };
    }
    const slot = (sessionRes.data ?? null) as {
      class_id: string;
    } | null;
    if (!slot) {
      return { ok: false, error: 'Requested slot no longer exists.' };
    }

    // Capacity check.
    const { data: cls } = await supabase
      .from('classes')
      .select('capacity, branch_id')
      .eq('id', slot.class_id)
      .maybeSingle();
    if (!cls || cls.branch_id !== session.branchId) {
      return { ok: false, error: 'Slot belongs to another branch.' };
    }
    const { count: enrolled } = await supabase
      .from('enrollments')
      .select('id', { count: 'exact', head: true })
      .eq('class_id', slot.class_id)
      .eq('status', 'active');
    if ((enrolled ?? 0) >= cls.capacity) {
      return {
        ok: false,
        error: 'Requested class is at capacity.',
      };
    }

    // Approve by setting status to 'used' — DB trigger deducts the credit
    // and writes the student_credits ledger row.
    const { error: updErr } = await supabase
      .from('makeup_requests')
      .update({
        status: 'used',
        manager_response: reason || null,
      })
      .eq('id', makeupId)
      .eq('branch_id', session.branchId);
    if (updErr) {
      console.error('[branch-manager] decideMakeupRequest approve failed', {
        code: updErr.code,
      });
      return {
        ok: false,
        error:
          updErr.message?.includes('makeup credit')
            ? 'Student lost credit eligibility — refresh and try again.'
            : 'Could not approve request.',
      };
    }
    revalidatePath('/branch-manager/makeup-requests');
    revalidatePath('/branch-manager/dashboard');
    return {
      ok: true,
      message:
        'Make-up approved. 1 credit deducted. Parent notification will be sent when Zalo OA is wired (#22).',
    };
  } catch (err) {
    if (isRedirect(err)) throw err;
    console.error('[branch-manager] decideMakeupRequest threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return { ok: false, error: 'Unexpected error.' };
  }
}
