/**
 * Teacher's own leave-request history (US-T.3).
 *
 * Issue: #21
 */
import 'server-only';

import { createClient } from '@/lib/supabase/server';
import type { LeaveRequestRow } from '@/lib/types/database';

export interface OwnLeaveRequestView extends LeaveRequestRow {
  substitute_full_name: string | null;
}

export async function listOwnLeaveRequests(
  teacherId: string,
): Promise<OwnLeaveRequestView[]> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('leave_requests')
      .select('*')
      .eq('teacher_id', teacherId)
      .order('created_at', { ascending: false });
    if (error) {
      console.error('[teacher] listOwnLeaveRequests failed', {
        code: error.code,
      });
      return [];
    }
    const rows = (data ?? []) as LeaveRequestRow[];
    if (rows.length === 0) return [];

    const subIds = Array.from(
      new Set(
        rows
          .map((r) => r.substitute_teacher_id)
          .filter((v): v is string => Boolean(v)),
      ),
    );
    const nameMap = new Map<string, string>();
    if (subIds.length > 0) {
      const { data: profiles } = await supabase
        .from('user_profiles')
        .select('id, full_name')
        .in('id', subIds);
      for (const p of profiles ?? []) nameMap.set(p.id, p.full_name);
    }
    return rows.map((r) => ({
      ...r,
      substitute_full_name: r.substitute_teacher_id
        ? (nameMap.get(r.substitute_teacher_id) ?? null)
        : null,
    }));
  } catch (err) {
    console.error('[teacher] listOwnLeaveRequests threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return [];
  }
}

/**
 * Other teachers in the same branch — substitute candidates for the
 * leave-request form.
 */
export async function listBranchPeerTeachers(
  branchId: string,
  selfId: string,
): Promise<Array<{ id: string; full_name: string }>> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('user_profiles')
      .select('id, full_name')
      .eq('branch_id', branchId)
      .eq('role', 'teacher')
      .neq('id', selfId)
      .order('full_name', { ascending: true });
    if (error) {
      console.error('[teacher] listBranchPeerTeachers failed', {
        code: error.code,
      });
      return [];
    }
    return data ?? [];
  } catch (err) {
    console.error('[teacher] listBranchPeerTeachers threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return [];
  }
}
