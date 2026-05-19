'use server';

/**
 * Shared make-up request inserter — used by Parent and Student variants.
 *
 * The variants differ only in how they authenticate the caller and resolve
 * the target student id. Once those are known the validation chain (absent
 * session belongs to student, requested slot is in same class, credits ≥ 1)
 * is identical.
 *
 * Issue: #22
 */

import { revalidatePath } from 'next/cache';

import { createClient } from '@/lib/supabase/server';
import type { ActionResult } from '@/lib/actions/shared';

export interface MakeupInsertInput {
  branchId: string;
  chainId: string;
  studentId: string;
  absentAttId: string;
  requestedSlotId: string;
  requestedBy: 'parent' | 'student';
}

export async function insertMakeupRequest(
  input: MakeupInsertInput,
): Promise<ActionResult> {
  const supabase = await createClient();

  // Load the absent attendance row + enrollment.
  const { data: absent } = await supabase
    .from('attendance')
    .select('id, student_id, enrollment_id, class_id, status')
    .eq('id', input.absentAttId)
    .maybeSingle();
  if (!absent || absent.student_id !== input.studentId) {
    return {
      ok: false,
      error: 'Missed session not found for that student.',
      field: 'absent_attendance_id',
    };
  }
  if (absent.status !== 'absent') {
    return {
      ok: false,
      error: 'Only absent sessions can be made up.',
      field: 'absent_attendance_id',
    };
  }

  // Confirm the requested slot is in the same class.
  const { data: slot } = await supabase
    .from('class_sessions')
    .select('id, class_id, session_date')
    .eq('id', input.requestedSlotId)
    .maybeSingle();
  if (!slot) {
    return {
      ok: false,
      error: 'Requested slot does not exist.',
      field: 'requested_slot_id',
    };
  }
  if (slot.class_id !== absent.class_id) {
    return {
      ok: false,
      error: 'Make-up must be for the same class.',
      field: 'requested_slot_id',
    };
  }
  const today = new Date().toISOString().slice(0, 10);
  if (slot.session_date < today) {
    return {
      ok: false,
      error: 'Pick a future session.',
      field: 'requested_slot_id',
    };
  }

  // Pre-check make-up credit balance — uses-credit rule (VN policy).
  const { data: credRow } = await supabase
    .from('student_credits')
    .select('credit_balance')
    .eq('student_id', input.studentId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  const balance = credRow?.credit_balance ?? 0;
  if (balance < 1) {
    return {
      ok: false,
      error:
        'Insufficient credits. Make-up sessions deduct credits, not money — buy or wait for an absence credit.',
    };
  }

  const { error: insertErr } = await supabase.from('makeup_requests').insert({
    chain_id: input.chainId,
    branch_id: input.branchId,
    enrollment_id: absent.enrollment_id,
    absent_session_id: input.absentAttId,
    requested_slot_id: input.requestedSlotId,
    requested_by: input.requestedBy,
    status: 'pending',
  });
  if (insertErr) {
    console.error('[portal] insertMakeupRequest failed', {
      code: insertErr.code,
    });
    return { ok: false, error: 'Could not submit make-up request.' };
  }

  revalidatePath('/parent/makeup-requests');
  revalidatePath('/student/makeup-requests');
  revalidatePath('/branch-manager/makeup-requests');
  return {
    ok: true,
    message:
      'Request submitted. Branch manager will review within 24h; 1 credit is reserved.',
  };
}
