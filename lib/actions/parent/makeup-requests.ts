'use server';

/**
 * Parent make-up request submission (US-P.4).
 *
 * Flow:
 *   1. Re-verify role = 'parent'.
 *   2. Validate `child_id` belongs to caller.
 *   3. Delegate to {@link insertMakeupRequest} for the cross-role validation
 *      chain (absent session belongs to student, slot in same class, credits
 *      available, insert row with status='pending').
 *
 * RLS `makeup_requests_parent_insert` enforces the parent→student→enrollment
 * chain. The explicit validation here gives users a friendlier error than
 * a permission denial.
 *
 * Issue: #22
 */

import { requireRole } from '@/lib/auth/require-role';
import { createClient } from '@/lib/supabase/server';
import {
  type ActionResult,
  isRedirect,
  parseString,
} from '@/lib/actions/shared';
import { insertMakeupRequest } from '@/lib/actions/portal/insert-makeup';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function submitParentMakeupRequest(
  formData: FormData,
): Promise<ActionResult> {
  try {
    const { userId, session } = await requireRole('parent');
    if (!session.chainId) {
      return { ok: false, error: 'Tenant assignment missing.' };
    }

    const childId = parseString(formData.get('child_id'));
    const absentAttId = parseString(formData.get('absent_attendance_id'));
    const requestedSlotId = parseString(formData.get('requested_slot_id'));

    if (!UUID.test(childId)) {
      return { ok: false, error: 'Pick a child.', field: 'child_id' };
    }
    if (!UUID.test(absentAttId)) {
      return {
        ok: false,
        error: 'Pick the missed session.',
        field: 'absent_attendance_id',
      };
    }
    if (!UUID.test(requestedSlotId)) {
      return {
        ok: false,
        error: 'Pick a make-up slot.',
        field: 'requested_slot_id',
      };
    }

    const supabase = await createClient();
    const { data: child } = await supabase
      .from('students')
      .select('id, branch_id')
      .eq('id', childId)
      .eq('parent_id', userId)
      .maybeSingle();
    if (!child) {
      return {
        ok: false,
        error: 'That child is not linked to your account.',
        field: 'child_id',
      };
    }

    return await insertMakeupRequest({
      branchId: child.branch_id,
      chainId: session.chainId,
      studentId: childId,
      absentAttId,
      requestedSlotId,
      requestedBy: 'parent',
    });
  } catch (err) {
    if (isRedirect(err)) throw err;
    console.error('[parent] submitParentMakeupRequest threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return { ok: false, error: 'Unexpected error.' };
  }
}
