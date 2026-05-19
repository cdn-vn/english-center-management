/**
 * Read-only list of make-up requests touching the teacher's classes
 * (US-T.5). Approval lives with the branch manager.
 *
 * Issue: #21
 */
import 'server-only';

import { createClient } from '@/lib/supabase/server';
import type {
  MakeupRequestRow,
  MakeupRequestStatus,
} from '@/lib/types/database';

export interface TeacherMakeupView extends MakeupRequestRow {
  student_full_name: string;
  absent_session_date: string;
  requested_session_date: string;
  requested_class_name: string;
}

export async function listTeacherMakeupRequests(
  teacherId: string,
  status?: MakeupRequestStatus,
): Promise<TeacherMakeupView[]> {
  try {
    const supabase = await createClient();

    const { data: classes } = await supabase
      .from('classes')
      .select('id')
      .eq('teacher_id', teacherId);
    const classIds = (classes ?? []).map((c) => c.id);
    if (classIds.length === 0) return [];

    const { data: enrol } = await supabase
      .from('enrollments')
      .select('id, student_id, class_id')
      .in('class_id', classIds);
    const enrolMap = new Map<string, { student_id: string }>();
    for (const e of enrol ?? []) {
      enrolMap.set(e.id, { student_id: e.student_id });
    }
    const enrolIds = (enrol ?? []).map((e) => e.id);
    if (enrolIds.length === 0) return [];

    const query = supabase
      .from('makeup_requests')
      .select('*')
      .in('enrollment_id', enrolIds)
      .order('created_at', { ascending: false });
    const { data, error } = status
      ? await query.eq('status', status)
      : await query;
    if (error) {
      console.error('[teacher] listTeacherMakeupRequests failed', {
        code: error.code,
      });
      return [];
    }
    const rows = (data ?? []) as MakeupRequestRow[];
    if (rows.length === 0) return [];

    const studentIds = Array.from(
      new Set(
        rows
          .map((r) => enrolMap.get(r.enrollment_id)?.student_id)
          .filter((v): v is string => Boolean(v)),
      ),
    );
    const nameMap = new Map<string, string>();
    if (studentIds.length > 0) {
      const { data: students } = await supabase
        .from('students')
        .select('id, first_name, last_name')
        .in('id', studentIds);
      for (const s of students ?? []) {
        nameMap.set(s.id, `${s.first_name} ${s.last_name}`.trim());
      }
    }

    const absentIds = Array.from(new Set(rows.map((r) => r.absent_session_id)));
    const absentMap = new Map<string, string>();
    if (absentIds.length > 0) {
      const { data: absentRows } = await supabase
        .from('attendance')
        .select('id, session_date')
        .in('id', absentIds);
      for (const a of absentRows ?? []) absentMap.set(a.id, a.session_date);
    }

    const requestedIds = Array.from(
      new Set(rows.map((r) => r.requested_slot_id)),
    );
    const requestedSlot = new Map<
      string,
      { date: string; class_id: string }
    >();
    if (requestedIds.length > 0) {
      const { data: slotRows } = await supabase
        .from('class_sessions')
        .select('id, session_date, class_id')
        .in('id', requestedIds);
      for (const s of slotRows ?? []) {
        requestedSlot.set(s.id, { date: s.session_date, class_id: s.class_id });
      }
    }

    const allClassIds = Array.from(
      new Set(
        Array.from(requestedSlot.values()).map((s) => s.class_id),
      ),
    );
    const classNameMap = new Map<string, string>();
    if (allClassIds.length > 0) {
      const { data: cls } = await supabase
        .from('classes')
        .select('id, name')
        .in('id', allClassIds);
      for (const c of cls ?? []) classNameMap.set(c.id, c.name);
    }

    return rows.map((r) => {
      const studentId = enrolMap.get(r.enrollment_id)?.student_id ?? '';
      const requested = requestedSlot.get(r.requested_slot_id);
      return {
        ...r,
        student_full_name: nameMap.get(studentId) ?? 'Student',
        absent_session_date: absentMap.get(r.absent_session_id) ?? '',
        requested_session_date: requested?.date ?? '',
        requested_class_name: requested
          ? (classNameMap.get(requested.class_id) ?? 'Class')
          : 'Class',
      };
    });
  } catch (err) {
    console.error('[teacher] listTeacherMakeupRequests threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return [];
  }
}
