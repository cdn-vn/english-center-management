/**
 * Teacher leave request data for branch manager approval queue (US-BM.3).
 *
 * Returns leave_requests joined with the requesting teacher's name and
 * the preferred substitute name (if any), plus a list of substitute
 * candidates (other branch teachers) for the approval form.
 *
 * Issue: #19
 */
import 'server-only';

import { createClient } from '@/lib/supabase/server';
import type {
  LeaveRequestRow,
  LeaveRequestStatus,
} from '@/lib/types/database';

export interface LeaveRequestView extends LeaveRequestRow {
  teacher_full_name: string;
  substitute_full_name: string | null;
}

export async function listBranchLeaveRequests(
  branchId: string,
  status?: LeaveRequestStatus,
): Promise<LeaveRequestView[]> {
  try {
    const supabase = await createClient();
    const query = supabase
      .from('leave_requests')
      .select('*')
      .eq('branch_id', branchId)
      .order('created_at', { ascending: false });

    const { data, error } = status
      ? await query.eq('status', status)
      : await query;

    if (error) {
      console.error('[branch-manager] listBranchLeaveRequests failed', {
        code: error.code,
      });
      return [];
    }

    const rows = (data ?? []) as LeaveRequestRow[];
    if (rows.length === 0) return [];

    const userIds = Array.from(
      new Set(
        rows.flatMap((r) =>
          r.substitute_teacher_id
            ? [r.teacher_id, r.substitute_teacher_id]
            : [r.teacher_id],
        ),
      ),
    );

    const nameMap = new Map<string, string>();
    if (userIds.length > 0) {
      const { data: profiles } = await supabase
        .from('user_profiles')
        .select('id, full_name')
        .in('id', userIds);
      for (const p of profiles ?? []) nameMap.set(p.id, p.full_name);
    }

    return rows.map((r) => ({
      ...r,
      teacher_full_name: nameMap.get(r.teacher_id) ?? '—',
      substitute_full_name: r.substitute_teacher_id
        ? (nameMap.get(r.substitute_teacher_id) ?? null)
        : null,
    }));
  } catch (err) {
    console.error('[branch-manager] listBranchLeaveRequests threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return [];
  }
}
