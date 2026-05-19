'use server';

/**
 * Branch-manager leave request actions (US-BM.3).
 *
 * Approve flips status -> approved, records substitute_teacher_id, and
 * (best-effort) reassigns class_sessions in the leave date-range to the
 * substitute. Notification is logged via console.error today; Zalo OA
 * integration is a follow-up.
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

export async function decideLeaveRequest(
  formData: FormData,
): Promise<ActionResult> {
  try {
    const { userId, session } = await requireRole('branch_manager');
    if (!session.branchId) {
      return { ok: false, error: 'Branch not assigned.' };
    }

    const leaveId = parseString(formData.get('leave_id'));
    const action = parseString(formData.get('action'));
    const substituteId = parseString(formData.get('substitute_id'));
    const reason = parseString(formData.get('reason'));
    if (!leaveId) return { ok: false, error: 'Missing leave id.' };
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
    const { data: leave, error: lookupErr } = await supabase
      .from('leave_requests')
      .select('id, teacher_id, from_date, to_date, status')
      .eq('id', leaveId)
      .eq('branch_id', session.branchId)
      .maybeSingle();
    if (lookupErr || !leave) {
      console.error('[branch-manager] decideLeaveRequest lookup failed', {
        code: lookupErr?.code,
      });
      return { ok: false, error: 'Leave request not found.' };
    }
    if (leave.status !== 'pending') {
      return {
        ok: false,
        error: 'Leave request already decided.',
      };
    }

    if (action === 'deny') {
      const { error: updErr } = await supabase
        .from('leave_requests')
        .update({
          status: 'denied',
          denied_reason: reason,
          approved_by: userId,
        })
        .eq('id', leaveId)
        .eq('branch_id', session.branchId);
      if (updErr) {
        console.error('[branch-manager] decideLeaveRequest deny failed', {
          code: updErr.code,
        });
        return { ok: false, error: 'Could not deny request.' };
      }
      revalidatePath('/branch-manager/leave-requests');
      revalidatePath('/branch-manager/dashboard');
      return { ok: true, message: 'Leave request denied.' };
    }

    // Approve.
    if (!substituteId) {
      return {
        ok: false,
        error: 'Substitute teacher is required to approve.',
        field: 'substitute_id',
      };
    }

    // Conflict check: substitute must not already teach a different class
    // at the same session date/time inside the leave window.
    const { data: targetSessions } = await supabase
      .from('class_sessions')
      .select('id, class_id, session_date, session_time')
      .gte('session_date', leave.from_date)
      .lte('session_date', leave.to_date);

    const branchClassIds = new Set<string>();
    if (targetSessions && targetSessions.length > 0) {
      const { data: branchClasses } = await supabase
        .from('classes')
        .select('id')
        .eq('branch_id', session.branchId);
      for (const c of branchClasses ?? []) branchClassIds.add(c.id);
    }

    const sessionsInBranch = (targetSessions ?? []).filter((s) =>
      branchClassIds.has(s.class_id),
    );

    const teacherClassMap = new Map<string, string[]>();
    {
      const { data: teacherClasses } = await supabase
        .from('classes')
        .select('id, teacher_id')
        .eq('branch_id', session.branchId);
      for (const c of teacherClasses ?? []) {
        if (!c.teacher_id) continue;
        const arr = teacherClassMap.get(c.teacher_id) ?? [];
        arr.push(c.id);
        teacherClassMap.set(c.teacher_id, arr);
      }
    }

    const subClassIds = new Set(teacherClassMap.get(substituteId) ?? []);
    const teacherClassIds = new Set(teacherClassMap.get(leave.teacher_id) ?? []);

    // Detect substitute conflicts: substitute already booked at the same
    // (date, time) for a different class.
    const conflictAt: string[] = [];
    for (const s of sessionsInBranch) {
      if (!teacherClassIds.has(s.class_id)) continue;
      for (const other of sessionsInBranch) {
        if (other.id === s.id) continue;
        if (
          other.session_date === s.session_date
          && other.session_time === s.session_time
          && subClassIds.has(other.class_id)
        ) {
          conflictAt.push(`${s.session_date} ${s.session_time}`);
        }
      }
    }
    if (conflictAt.length > 0) {
      return {
        ok: false,
        error: `Substitute unavailable at: ${Array.from(new Set(conflictAt)).join(', ')}. Pick another.`,
        field: 'substitute_id',
      };
    }

    const { error: updErr } = await supabase
      .from('leave_requests')
      .update({
        status: 'approved',
        substitute_teacher_id: substituteId,
        approved_by: userId,
      })
      .eq('id', leaveId)
      .eq('branch_id', session.branchId);
    if (updErr) {
      console.error('[branch-manager] decideLeaveRequest approve failed', {
        code: updErr.code,
      });
      return { ok: false, error: 'Could not approve request.' };
    }

    // class_sessions has no teacher column in v1 schema. Substitute
    // assignment is captured by leave_requests.substitute_teacher_id only;
    // attendance.marked_by will read it at session start (follow-up).

    revalidatePath('/branch-manager/leave-requests');
    revalidatePath('/branch-manager/schedule');
    revalidatePath('/branch-manager/dashboard');
    return {
      ok: true,
      message:
        'Leave approved. Notification will be sent when Zalo OA is wired (#22).',
    };
  } catch (err) {
    if (isRedirect(err)) throw err;
    console.error('[branch-manager] decideLeaveRequest threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return { ok: false, error: 'Unexpected error.' };
  }
}
