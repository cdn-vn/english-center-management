'use server';

/**
 * Teacher leave-request submission (US-T.3).
 *
 * Form fields:
 *   - from_date, to_date    (yyyy-mm-dd, to_date >= from_date)
 *   - leave_kind            : personal | sick | vacation | other
 *   - substitute_teacher_id : optional uuid (must be a teacher in same branch)
 *   - reason / notes        : combined into `leave_requests.reason`
 *
 * Branch-manager approval workflow already exists in #19; this action just
 * inserts the row with status='pending'. RLS policy
 * `leave_requests_teacher_insert` enforces teacher_id = auth.uid().
 *
 * Issue: #21
 */

import { revalidatePath } from 'next/cache';

import { requireRole } from '@/lib/auth/require-role';
import { createClient } from '@/lib/supabase/server';
import {
  type ActionResult,
  isRedirect,
  parseString,
} from '@/lib/actions/shared';

const LEAVE_KINDS = new Set(['personal', 'sick', 'vacation', 'other']);
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const REASON_MAX = 480;

export async function submitLeaveRequest(
  formData: FormData,
): Promise<ActionResult> {
  try {
    const { userId, session } = await requireRole('teacher');
    if (!session.branchId || !session.chainId) {
      return { ok: false, error: 'Tenant assignment missing.' };
    }

    const fromDate = parseString(formData.get('from_date'));
    const toDate = parseString(formData.get('to_date'));
    const kind = parseString(formData.get('leave_kind'));
    const substituteIdRaw = parseString(formData.get('substitute_teacher_id'));
    const notes = parseString(formData.get('notes'));

    if (!ISO_DATE.test(fromDate)) {
      return {
        ok: false,
        error: 'Start date must be a valid date.',
        field: 'from_date',
      };
    }
    if (!ISO_DATE.test(toDate)) {
      return {
        ok: false,
        error: 'End date must be a valid date.',
        field: 'to_date',
      };
    }
    if (toDate < fromDate) {
      return {
        ok: false,
        error: 'End date must be on or after start date.',
        field: 'to_date',
      };
    }
    if (!LEAVE_KINDS.has(kind)) {
      return {
        ok: false,
        error: 'Pick a leave category.',
        field: 'leave_kind',
      };
    }
    if (!notes || notes.length < 5) {
      return {
        ok: false,
        error: 'Add at least a short note explaining the leave.',
        field: 'notes',
      };
    }
    if (notes.length > REASON_MAX) {
      return {
        ok: false,
        error: `Notes must be ${REASON_MAX} characters or fewer.`,
        field: 'notes',
      };
    }

    const supabase = await createClient();

    let substituteId: string | null = null;
    if (substituteIdRaw) {
      const { data: sub } = await supabase
        .from('user_profiles')
        .select('id, role, branch_id')
        .eq('id', substituteIdRaw)
        .maybeSingle();
      if (
        !sub
        || sub.role !== 'teacher'
        || sub.branch_id !== session.branchId
        || sub.id === userId
      ) {
        return {
          ok: false,
          error: 'Preferred substitute must be a different teacher in your branch.',
          field: 'substitute_teacher_id',
        };
      }
      substituteId = sub.id;
    }

    const reasonText = `[${kind}] ${notes}`.slice(0, 510);

    const { error } = await supabase.from('leave_requests').insert({
      chain_id: session.chainId,
      branch_id: session.branchId,
      teacher_id: userId,
      from_date: fromDate,
      to_date: toDate,
      substitute_teacher_id: substituteId,
      reason: reasonText,
      status: 'pending',
    });
    if (error) {
      console.error('[teacher] submitLeaveRequest insert failed', {
        code: error.code,
      });
      return {
        ok: false,
        error: 'Could not submit leave request.',
      };
    }

    revalidatePath('/teacher/leave-requests');
    revalidatePath('/teacher/dashboard');
    revalidatePath('/branch-manager/leave-requests');
    return {
      ok: true,
      message:
        'Leave request submitted. Branch manager will review within 24h. Notification via Zalo OA pending (#22).',
    };
  } catch (err) {
    if (isRedirect(err)) throw err;
    console.error('[teacher] submitLeaveRequest threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return { ok: false, error: 'Unexpected error.' };
  }
}
