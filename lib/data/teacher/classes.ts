/**
 * Teacher classes + per-student progress (US-T.4).
 *
 * `listTeacherClasses` — own classes with enrolment counts.
 * `getTeacherClassDetail` — roster + per-student attendance % + avg score
 *   + last comment, computed from `student_attendance_summary` + a tail
 *   query against `attendance`.
 *
 * Issue: #21
 */
import 'server-only';

import { createClient } from '@/lib/supabase/server';
import type { ClassRow } from '@/lib/types/database';
import {
  parseClassSchedule,
  type ClassSchedule,
} from '@/lib/data/teacher/types';

export interface TeacherClassRow extends ClassRow {
  enrolled_count: number;
  parsed_schedule: ClassSchedule;
}

export async function listTeacherClasses(
  teacherId: string,
): Promise<TeacherClassRow[]> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('classes')
      .select('*')
      .eq('teacher_id', teacherId)
      .order('start_date', { ascending: false });

    if (error) {
      console.error('[teacher] listTeacherClasses failed', { code: error.code });
      return [];
    }
    const classes = (data ?? []) as ClassRow[];
    const classIds = classes.map((c) => c.id);

    const enrolMap = new Map<string, number>();
    if (classIds.length > 0) {
      const { data: enrol } = await supabase
        .from('enrollments')
        .select('class_id, status')
        .in('class_id', classIds)
        .eq('status', 'active');
      for (const e of enrol ?? []) {
        enrolMap.set(e.class_id, (enrolMap.get(e.class_id) ?? 0) + 1);
      }
    }

    return classes.map((c) => ({
      ...c,
      enrolled_count: enrolMap.get(c.id) ?? 0,
      parsed_schedule: parseClassSchedule(c.schedule),
    }));
  } catch (err) {
    console.error('[teacher] listTeacherClasses threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return [];
  }
}

export interface TeacherClassStudent {
  student_id: string;
  enrollment_id: string;
  full_name: string;
  attendance_percentage: number;
  sessions_present: number;
  sessions_absent: number;
  total_sessions: number;
  average_score: number | null;
  last_comment: string | null;
  last_session_date: string | null;
}

export interface TeacherClassDetail {
  class_id: string;
  class_name: string;
  students: TeacherClassStudent[];
}

export async function getTeacherClassDetail(
  teacherId: string,
  classId: string,
): Promise<TeacherClassDetail | null> {
  try {
    const supabase = await createClient();
    const { data: cls } = await supabase
      .from('classes')
      .select('id, name, teacher_id')
      .eq('id', classId)
      .eq('teacher_id', teacherId)
      .maybeSingle();
    if (!cls) return null;

    const { data: enrol } = await supabase
      .from('enrollments')
      .select('id, student_id, status')
      .eq('class_id', classId)
      .eq('status', 'active');

    const enrolments = enrol ?? [];
    const studentIds = enrolments.map((e) => e.student_id);
    if (studentIds.length === 0) {
      return { class_id: cls.id, class_name: cls.name, students: [] };
    }

    const [studentsRes, summaryRes, attRes] = await Promise.all([
      supabase
        .from('students')
        .select('id, first_name, last_name')
        .in('id', studentIds),
      supabase
        .from('student_attendance_summary')
        .select(
          'student_id, enrollment_id, sessions_present, sessions_absent, total_sessions, attendance_percentage',
        )
        .in('student_id', studentIds),
      supabase
        .from('attendance')
        .select('student_id, feedback_score, feedback_comment, session_date')
        .in('student_id', studentIds)
        .eq('class_id', classId)
        .order('session_date', { ascending: false }),
    ]);

    const nameMap = new Map<string, string>();
    for (const s of studentsRes.data ?? []) {
      nameMap.set(s.id, `${s.first_name} ${s.last_name}`.trim());
    }

    const summaryMap = new Map<
      string,
      {
        sessions_present: number;
        sessions_absent: number;
        total_sessions: number;
        attendance_percentage: number;
      }
    >();
    for (const r of summaryRes.data ?? []) {
      summaryMap.set(r.student_id, {
        sessions_present: r.sessions_present,
        sessions_absent: r.sessions_absent,
        total_sessions: r.total_sessions,
        attendance_percentage: r.attendance_percentage,
      });
    }

    const scoreAgg = new Map<string, { sum: number; count: number }>();
    const lastComment = new Map<
      string,
      { comment: string; date: string }
    >();
    for (const a of attRes.data ?? []) {
      if (typeof a.feedback_score === 'number') {
        const agg = scoreAgg.get(a.student_id) ?? { sum: 0, count: 0 };
        agg.sum += a.feedback_score;
        agg.count += 1;
        scoreAgg.set(a.student_id, agg);
      }
      if (
        a.feedback_comment
        && a.feedback_comment.trim().length > 0
        && !lastComment.has(a.student_id)
      ) {
        lastComment.set(a.student_id, {
          comment: a.feedback_comment,
          date: a.session_date,
        });
      }
    }

    const students: TeacherClassStudent[] = enrolments.map((e) => {
      const sum = summaryMap.get(e.student_id);
      const agg = scoreAgg.get(e.student_id);
      const last = lastComment.get(e.student_id);
      return {
        student_id: e.student_id,
        enrollment_id: e.id,
        full_name: nameMap.get(e.student_id) ?? 'Student',
        attendance_percentage: sum?.attendance_percentage ?? 0,
        sessions_present: sum?.sessions_present ?? 0,
        sessions_absent: sum?.sessions_absent ?? 0,
        total_sessions: sum?.total_sessions ?? 0,
        average_score:
          agg && agg.count > 0
            ? Math.round((agg.sum / agg.count) * 10) / 10
            : null,
        last_comment: last?.comment ?? null,
        last_session_date: last?.date ?? null,
      };
    });
    students.sort((a, b) => a.full_name.localeCompare(b.full_name));

    return { class_id: cls.id, class_name: cls.name, students };
  } catch (err) {
    console.error('[teacher] getTeacherClassDetail threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return null;
  }
}
