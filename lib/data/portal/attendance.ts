/**
 * Attendance log for a single student. Used by both Parent (child view) and
 * Student (self view).
 *
 * RLS already restricts attendance rows to records the caller owns; the
 * explicit `student_id` filter narrows results when the parent has multiple
 * children.
 *
 * Issue: #22
 */
import 'server-only';

import { createClient } from '@/lib/supabase/server';
import type { AttendanceRowView } from '@/lib/data/portal/types';

interface AttendanceListParams {
  studentId: string;
  /** Optional yyyy-mm-dd inclusive lower bound. */
  fromDate?: string;
  /** Optional yyyy-mm-dd inclusive upper bound. */
  toDate?: string;
  /** Cap result count. */
  limit?: number;
}

interface AttendanceJoinRow {
  id: string;
  session_date: string;
  status: AttendanceRowView['status'];
  feedback_score: number | null;
  feedback_comment: string | null;
  class_id: string;
  enrollment_id: string;
  classes: { name: string } | { name: string }[] | null;
}

/** Return attendance rows for a student joined with class.name. */
export async function listAttendance(
  params: AttendanceListParams,
): Promise<AttendanceRowView[]> {
  try {
    const supabase = await createClient();
    let q = supabase
      .from('attendance')
      .select(
        'id, session_date, status, feedback_score, feedback_comment, class_id, enrollment_id, classes:class_id(name)',
      )
      .eq('student_id', params.studentId)
      .order('session_date', { ascending: false });

    if (params.fromDate) q = q.gte('session_date', params.fromDate);
    if (params.toDate) q = q.lte('session_date', params.toDate);
    if (params.limit) q = q.limit(params.limit);

    const { data, error } = await q;
    if (error) {
      console.error('[portal] listAttendance failed', { code: error.code });
      return [];
    }

    const out: AttendanceRowView[] = [];
    for (const row of (data ?? []) as AttendanceJoinRow[]) {
      const cls = Array.isArray(row.classes) ? row.classes[0] : row.classes;
      out.push({
        id: row.id,
        session_date: row.session_date,
        status: row.status,
        feedback_score: row.feedback_score,
        feedback_comment: row.feedback_comment,
        class_id: row.class_id,
        class_name: cls?.name ?? 'Class',
        enrollment_id: row.enrollment_id,
      });
    }
    return out;
  } catch (err) {
    console.error('[portal] listAttendance threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return [];
  }
}

/**
 * Is there a session today or yesterday on any of this student's classes
 * whose attendance has not yet been recorded?
 *
 * Used to surface the US-P.1 "Attendance pending (within 24h window)" hint
 * on the dashboard / attendance page.
 */
export async function hasPendingRecentAttendance(
  studentId: string,
): Promise<boolean> {
  try {
    const supabase = await createClient();
    const today = new Date();
    const fromDate = new Date(today);
    fromDate.setUTCDate(fromDate.getUTCDate() - 1);
    const fromIso = fromDate.toISOString().slice(0, 10);
    const toIso = today.toISOString().slice(0, 10);

    // Find the student's class_ids via enrollments (RLS-scoped).
    const { data: enrols } = await supabase
      .from('enrollments')
      .select('class_id')
      .eq('student_id', studentId)
      .eq('status', 'active');

    const classIds = (enrols ?? []).map((e) => e.class_id);
    if (classIds.length === 0) return false;

    const { data: sessions } = await supabase
      .from('class_sessions')
      .select('id, class_id, session_date')
      .in('class_id', classIds)
      .gte('session_date', fromIso)
      .lte('session_date', toIso);

    if (!sessions || sessions.length === 0) return false;

    const { data: recorded } = await supabase
      .from('attendance')
      .select('session_date, class_id')
      .eq('student_id', studentId)
      .gte('session_date', fromIso)
      .lte('session_date', toIso);

    const recordedSet = new Set(
      (recorded ?? []).map((r) => `${r.class_id}|${r.session_date}`),
    );
    for (const s of sessions) {
      if (!recordedSet.has(`${s.class_id}|${s.session_date}`)) return true;
    }
    return false;
  } catch (err) {
    console.error('[portal] hasPendingRecentAttendance threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return false;
  }
}
