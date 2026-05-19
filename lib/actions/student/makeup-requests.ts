'use server';

/**
 * Student make-up request submission (US-ST.6 entry point).
 *
 * Re-uses the shared insertion path from
 * `lib/actions/parent/makeup-requests.ts` since the validation is identical
 * once the student id is known. For student-role accounts the user id IS
 * the students.id (RLS convention — see migrations/20260519001000_10_rls.sql).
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

export async function submitStudentMakeupRequest(
  formData: FormData,
): Promise<ActionResult> {
  try {
    const { userId, session } = await requireRole('student');
    if (!session.chainId) {
      return { ok: false, error: 'Tenant assignment missing.' };
    }

    const absentAttId = parseString(formData.get('absent_attendance_id'));
    const requestedSlotId = parseString(formData.get('requested_slot_id'));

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
    const { data: student } = await supabase
      .from('students')
      .select('id, branch_id')
      .eq('id', userId)
      .maybeSingle();
    if (!student) {
      return {
        ok: false,
        error: 'Student profile not found.',
      };
    }

    return await insertMakeupRequest({
      branchId: student.branch_id,
      chainId: session.chainId,
      studentId: userId,
      absentAttId,
      requestedSlotId,
      requestedBy: 'student',
    });
  } catch (err) {
    if (isRedirect(err)) throw err;
    console.error('[student] submitStudentMakeupRequest threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return { ok: false, error: 'Unexpected error.' };
  }
}
