/**
 * Make-up request list for the parent + student portals.
 *
 * RLS:
 *   - parent: `makeup_requests_parent_select` — joined-on enrollment->student.parent_id
 *   - student: `makeup_requests_student_select` — enrollment.student_id = auth.uid()
 *
 * Form pre-load helpers live in `./makeup-options.ts`.
 *
 * Issue: #22
 */
import 'server-only';

import { createClient } from '@/lib/supabase/server';
import type { MakeupRequestView } from '@/lib/data/portal/types';
import type { MakeupRequestStatus } from '@/lib/types/database';

interface RequestJoinRow {
  id: string;
  status: MakeupRequestStatus;
  manager_response: string | null;
  created_at: string;
  enrollment_id: string;
  absent_session_id: string;
  requested_slot_id: string;
  enrollments:
    | { class_id: string; classes: { name: string } | { name: string }[] | null }
    | {
        class_id: string;
        classes: { name: string } | { name: string }[] | null;
      }[]
    | null;
  absent_attendance:
    | { session_date: string }
    | { session_date: string }[]
    | null;
  requested_slot:
    | { session_date: string; session_time: string }
    | { session_date: string; session_time: string }[]
    | null;
}

/** List make-up requests for a single student. */
export async function listMakeupRequestsForStudent(
  studentId: string,
): Promise<MakeupRequestView[]> {
  try {
    const supabase = await createClient();
    const { data: enrols } = await supabase
      .from('enrollments')
      .select('id')
      .eq('student_id', studentId);

    const enrolIds = (enrols ?? []).map((e) => e.id as string);
    if (enrolIds.length === 0) return [];

    const { data, error } = await supabase
      .from('makeup_requests')
      .select(
        [
          'id',
          'status',
          'manager_response',
          'created_at',
          'enrollment_id',
          'absent_session_id',
          'requested_slot_id',
          'enrollments:enrollment_id(class_id, classes:class_id(name))',
          'absent_attendance:absent_session_id(session_date)',
          'requested_slot:requested_slot_id(session_date, session_time)',
        ].join(', '),
      )
      .in('enrollment_id', enrolIds)
      .order('created_at', { ascending: false })
      .limit(40);

    if (error) {
      console.error('[portal] listMakeupRequestsForStudent failed', {
        code: error.code,
      });
      return [];
    }

    return ((data ?? []) as unknown as RequestJoinRow[]).map((r) => {
      const enrol = Array.isArray(r.enrollments) ? r.enrollments[0] : r.enrollments;
      const cls = enrol
        ? Array.isArray(enrol.classes)
          ? enrol.classes[0]
          : enrol.classes
        : null;
      const absent = Array.isArray(r.absent_attendance)
        ? r.absent_attendance[0]
        : r.absent_attendance;
      const slot = Array.isArray(r.requested_slot)
        ? r.requested_slot[0]
        : r.requested_slot;
      return {
        id: r.id,
        status: r.status,
        manager_response: r.manager_response,
        created_at: r.created_at,
        enrollment_id: r.enrollment_id,
        class_name: cls?.name ?? 'Class',
        absent_session_date: absent?.session_date ?? '',
        requested_session_date: slot?.session_date ?? '',
        requested_session_time: slot?.session_time ?? '',
      };
    });
  } catch (err) {
    console.error('[portal] listMakeupRequestsForStudent threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return [];
  }
}
