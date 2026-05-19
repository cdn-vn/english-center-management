'use server';

/**
 * Student private-lesson booking (US-ST.4).
 *
 * Pragma: we model the booking as a credit deduction against an existing
 * private-curriculum `class_sessions` slot. The student must already be
 * enrolled in that private class (RLS enforces this). On submit:
 *
 *   1. Validate role + slot belongs to a private class the student is
 *      enrolled in.
 *   2. Read latest credit balance; refuse if < 1.
 *   3. INSERT into `student_credits` with credit_type='used_for_makeup',
 *      amount_change=-1, balance=current-1, reason='Private booking on …'.
 *      This is the same ledger pattern make-ups use.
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

export async function bookPrivateSlot(
  formData: FormData,
): Promise<ActionResult> {
  try {
    const { userId, session } = await requireRole('student');
    if (!session.chainId) {
      return { ok: false, error: 'Tenant assignment missing.' };
    }

    const sessionId = parseString(formData.get('session_id'));
    if (!UUID.test(sessionId)) {
      return {
        ok: false,
        error: 'Pick a slot to book.',
        field: 'session_id',
      };
    }

    const supabase = await createClient();

    // 1. Slot validation — class must be private + student enrolled.
    const { data: slot } = await supabase
      .from('class_sessions')
      .select('id, class_id, session_date, session_time')
      .eq('id', sessionId)
      .maybeSingle();
    if (!slot) {
      return {
        ok: false,
        error: 'That slot is no longer available.',
        field: 'session_id',
      };
    }

    const { data: cls } = await supabase
      .from('classes')
      .select('id, branch_id, curriculum_type')
      .eq('id', slot.class_id)
      .maybeSingle();
    if (!cls || cls.curriculum_type !== 'private') {
      return {
        ok: false,
        error: 'Only private classes can be booked here.',
        field: 'session_id',
      };
    }

    const { data: enrol } = await supabase
      .from('enrollments')
      .select('id, branch_id')
      .eq('student_id', userId)
      .eq('class_id', slot.class_id)
      .eq('status', 'active')
      .maybeSingle();
    if (!enrol) {
      return {
        ok: false,
        error: 'You are not enrolled in this private class.',
        field: 'session_id',
      };
    }

    const today = new Date().toISOString().slice(0, 10);
    if (slot.session_date < today) {
      return {
        ok: false,
        error: 'Pick a future slot.',
        field: 'session_id',
      };
    }

    // 2. Credit balance check.
    const { data: credRow } = await supabase
      .from('student_credits')
      .select('credit_balance')
      .eq('student_id', userId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    const balance = credRow?.credit_balance ?? 0;
    if (balance < 1) {
      return {
        ok: false,
        error:
          'Insufficient credits. Buy a credit pack first — private lessons cost 1 credit each.',
      };
    }

    // 3. Deduct credit via ledger row. This is the same pattern make-up
    // requests use when status moves to 'used'.
    const { error: ledgerErr } = await supabase.from('student_credits').insert({
      student_id: userId,
      branch_id: enrol.branch_id,
      enrollment_id: enrol.id,
      credit_type: 'used_for_makeup',
      amount_change: -1,
      credit_balance: balance - 1,
      reason: `Private booking on ${slot.session_date} ${slot.session_time.slice(0, 5)}`,
    });
    if (ledgerErr) {
      console.error('[student] bookPrivateSlot ledger insert failed', {
        code: ledgerErr.code,
      });
      return { ok: false, error: 'Could not book this slot.' };
    }

    revalidatePath('/student/book-private');
    revalidatePath('/student/tuition');
    revalidatePath('/student/dashboard');
    return {
      ok: true,
      message: `Booked. 1 credit used (${balance - 1} remaining). The teacher will be notified.`,
    };
  } catch (err) {
    if (isRedirect(err)) throw err;
    console.error('[student] bookPrivateSlot threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return { ok: false, error: 'Unexpected error.' };
  }
}
