/**
 * Branch-manager dashboard KPI data fetcher.
 *
 * Issue: #19
 */
import 'server-only';

import { createClient } from '@/lib/supabase/server';

export interface BranchManagerKpis {
  todaysClasses: number;
  todaysSessionList: Array<{
    class_id: string;
    class_name: string;
    session_time: string;
    teacher_full_name: string | null;
  }>;
  activeStudents: number;
  pendingLeaveRequests: number;
  pendingMakeupRequests: number;
  todaysRevenue: number;
  hasClosedToday: boolean;
}

export async function getBranchManagerKpis(
  branchId: string,
  isoDate: string,
): Promise<BranchManagerKpis> {
  try {
    const supabase = await createClient();

    const [classesRes, enrolRes, leaveRes, makeupRes, revRes, closeRes] =
      await Promise.all([
        supabase.from('classes').select('id, name, teacher_id').eq('branch_id', branchId),
        supabase
          .from('enrollments')
          .select('id', { count: 'exact', head: true })
          .eq('branch_id', branchId)
          .eq('status', 'active'),
        supabase
          .from('leave_requests')
          .select('id', { count: 'exact', head: true })
          .eq('branch_id', branchId)
          .eq('status', 'pending'),
        supabase
          .from('makeup_requests')
          .select('id', { count: 'exact', head: true })
          .eq('branch_id', branchId)
          .eq('status', 'pending'),
        supabase
          .from('v_branch_daily_revenue')
          .select('total')
          .eq('branch_id', branchId)
          .eq('day', isoDate)
          .maybeSingle(),
        supabase
          .from('daily_revenue_close')
          .select('id')
          .eq('branch_id', branchId)
          .eq('close_date', isoDate)
          .eq('is_locked', true)
          .maybeSingle(),
      ]);

    const branchClasses = classesRes.data ?? [];
    const classIds = branchClasses.map((c) => c.id);

    let todaysSessions: Array<{
      class_id: string;
      class_name: string;
      session_time: string;
      teacher_full_name: string | null;
    }> = [];
    if (classIds.length > 0) {
      const { data: sessions } = await supabase
        .from('class_sessions')
        .select('class_id, session_time')
        .in('class_id', classIds)
        .eq('session_date', isoDate)
        .order('session_time', { ascending: true });

      const teacherIds = branchClasses
        .map((c) => c.teacher_id)
        .filter((v): v is string => Boolean(v));
      const teacherMap = new Map<string, string>();
      if (teacherIds.length > 0) {
        const { data: teachers } = await supabase
          .from('user_profiles')
          .select('id, full_name')
          .in('id', teacherIds);
        for (const t of teachers ?? []) teacherMap.set(t.id, t.full_name);
      }
      const classMap = new Map<
        string,
        { name: string; teacher_id: string | null }
      >();
      for (const c of branchClasses) {
        classMap.set(c.id, { name: c.name, teacher_id: c.teacher_id });
      }
      todaysSessions = (sessions ?? []).map((s) => {
        const cls = classMap.get(s.class_id);
        return {
          class_id: s.class_id,
          class_name: cls?.name ?? 'Class',
          session_time: s.session_time,
          teacher_full_name: cls?.teacher_id
            ? (teacherMap.get(cls.teacher_id) ?? null)
            : null,
        };
      });
    }

    return {
      todaysClasses: todaysSessions.length,
      todaysSessionList: todaysSessions,
      activeStudents: enrolRes.count ?? 0,
      pendingLeaveRequests: leaveRes.count ?? 0,
      pendingMakeupRequests: makeupRes.count ?? 0,
      todaysRevenue:
        (revRes.data as { total: number } | null)?.total ?? 0,
      hasClosedToday: Boolean(closeRes.data),
    };
  } catch (err) {
    console.error('[branch-manager] getBranchManagerKpis threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return {
      todaysClasses: 0,
      todaysSessionList: [],
      activeStudents: 0,
      pendingLeaveRequests: 0,
      pendingMakeupRequests: 0,
      todaysRevenue: 0,
      hasClosedToday: false,
    };
  }
}
