/**
 * Teacher dashboard KPI fetcher.
 *
 * Today's sessions + pending attendance count + pending leave + make-up
 * touching own classes. Used by `/teacher/dashboard`.
 *
 * Issue: #21
 */
import 'server-only';

import { createClient } from '@/lib/supabase/server';

export interface TeacherDashboardKpis {
  todaysSessions: Array<{
    session_id: string;
    class_id: string;
    class_name: string;
    session_time: string;
    enrolled_count: number;
    attendance_filled: boolean;
  }>;
  pendingAttendanceCount: number;
  ownActiveClasses: number;
  pendingLeaveRequests: number;
  pendingMakeupRequests: number;
}

export async function getTeacherDashboardKpis(
  teacherId: string,
  isoDate: string,
): Promise<TeacherDashboardKpis> {
  try {
    const supabase = await createClient();

    const { data: classes } = await supabase
      .from('classes')
      .select('id, name, status')
      .eq('teacher_id', teacherId);

    const classRows = classes ?? [];
    const classIds = classRows.map((c) => c.id);
    const classMap = new Map<string, { name: string }>();
    for (const c of classRows) classMap.set(c.id, { name: c.name });

    if (classIds.length === 0) {
      return {
        todaysSessions: [],
        pendingAttendanceCount: 0,
        ownActiveClasses: 0,
        pendingLeaveRequests: 0,
        pendingMakeupRequests: 0,
      };
    }

    const [sessionsRes, leaveRes, makeupRes, enrolRes] = await Promise.all([
      supabase
        .from('class_sessions')
        .select('id, class_id, session_time')
        .in('class_id', classIds)
        .eq('session_date', isoDate)
        .order('session_time', { ascending: true }),
      supabase
        .from('leave_requests')
        .select('id', { count: 'exact', head: true })
        .eq('teacher_id', teacherId)
        .eq('status', 'pending'),
      supabase
        .from('makeup_requests')
        .select('id', { count: 'exact', head: true })
        .in(
          'enrollment_id',
          await fetchEnrollmentIdsForClasses(supabase, classIds),
        )
        .eq('status', 'pending'),
      supabase
        .from('enrollments')
        .select('class_id, status')
        .in('class_id', classIds)
        .eq('status', 'active'),
    ]);

    const todaysSessionsRaw = sessionsRes.data ?? [];
    const sessionIds = todaysSessionsRaw.map((s) => s.id);

    const filled = new Set<string>();
    if (sessionIds.length > 0) {
      const { data: marked } = await supabase
        .from('attendance')
        .select('class_id, session_date')
        .in('class_id', classIds)
        .eq('session_date', isoDate);
      for (const m of marked ?? []) {
        // Any attendance row on the same class/date means the teacher has
        // started filling for that session today. Per-session uniqueness is
        // ensured by the attendance form: we re-check on submit.
        filled.add(`${m.class_id}|${m.session_date}`);
      }
    }

    const enrolMap = new Map<string, number>();
    for (const e of enrolRes.data ?? []) {
      enrolMap.set(e.class_id, (enrolMap.get(e.class_id) ?? 0) + 1);
    }

    const todaysSessions = todaysSessionsRaw.map((s) => ({
      session_id: s.id,
      class_id: s.class_id,
      class_name: classMap.get(s.class_id)?.name ?? 'Class',
      session_time: s.session_time,
      enrolled_count: enrolMap.get(s.class_id) ?? 0,
      attendance_filled: filled.has(`${s.class_id}|${isoDate}`),
    }));

    const pendingAttendanceCount = todaysSessions.filter(
      (s) => !s.attendance_filled,
    ).length;

    return {
      todaysSessions,
      pendingAttendanceCount,
      ownActiveClasses: classRows.filter((c) => c.status === 'active').length,
      pendingLeaveRequests: leaveRes.count ?? 0,
      pendingMakeupRequests: makeupRes.count ?? 0,
    };
  } catch (err) {
    console.error('[teacher] getTeacherDashboardKpis threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return {
      todaysSessions: [],
      pendingAttendanceCount: 0,
      ownActiveClasses: 0,
      pendingLeaveRequests: 0,
      pendingMakeupRequests: 0,
    };
  }
}

async function fetchEnrollmentIdsForClasses(
  supabase: Awaited<ReturnType<typeof createClient>>,
  classIds: string[],
): Promise<string[]> {
  if (classIds.length === 0) return [];
  const { data } = await supabase
    .from('enrollments')
    .select('id')
    .in('class_id', classIds);
  return (data ?? []).map((e) => e.id);
}
