/**
 * Upcoming 4-week schedule for a single student.
 *
 * Returns materialised `class_sessions` joined with the parent class +
 * teacher profile.
 *
 * Issue: #22
 */
import 'server-only';

import { createClient } from '@/lib/supabase/server';
import type { UpcomingSessionView } from '@/lib/data/portal/types';

interface ScheduleParams {
  studentId: string;
  fromDate: string;
  toDate: string;
}

interface SessionRow {
  id: string;
  class_id: string;
  session_date: string;
  session_time: string;
  room: string | null;
}

interface ClassRow {
  id: string;
  name: string;
  curriculum_type: string;
  teacher_id: string | null;
  schedule: unknown;
}

interface TeacherRow {
  id: string;
  full_name: string;
}

export async function listUpcomingSessions(
  params: ScheduleParams,
): Promise<UpcomingSessionView[]> {
  try {
    const supabase = await createClient();
    const { data: enrols } = await supabase
      .from('enrollments')
      .select('class_id')
      .eq('student_id', params.studentId)
      .neq('status', 'dropped');

    const classIds = Array.from(
      new Set((enrols ?? []).map((e) => e.class_id as string)),
    );
    if (classIds.length === 0) return [];

    const [classRes, sessionRes] = await Promise.all([
      supabase
        .from('classes')
        .select('id, name, curriculum_type, teacher_id, schedule')
        .in('id', classIds),
      supabase
        .from('class_sessions')
        .select('id, class_id, session_date, session_time, room')
        .in('class_id', classIds)
        .gte('session_date', params.fromDate)
        .lte('session_date', params.toDate)
        .order('session_date', { ascending: true })
        .order('session_time', { ascending: true }),
    ]);

    const classes = (classRes.data ?? []) as ClassRow[];
    const sessions = (sessionRes.data ?? []) as SessionRow[];

    const teacherIds = Array.from(
      new Set(classes.map((c) => c.teacher_id).filter(Boolean) as string[]),
    );
    let teachers: TeacherRow[] = [];
    if (teacherIds.length > 0) {
      const { data: ts } = await supabase
        .from('user_profiles')
        .select('id, full_name')
        .in('id', teacherIds);
      teachers = (ts ?? []) as TeacherRow[];
    }
    const teacherById = new Map(teachers.map((t) => [t.id, t.full_name]));
    const classById = new Map(classes.map((c) => [c.id, c]));

    const out: UpcomingSessionView[] = [];
    for (const s of sessions) {
      const cls = classById.get(s.class_id);
      if (!cls) continue;
      // Derive duration from the recurring schedule rule (first slot).
      const slot = Array.isArray(cls.schedule)
        ? (cls.schedule[0] as { duration_minutes?: number })
        : null;
      out.push({
        session_id: s.id,
        class_id: s.class_id,
        class_name: cls.name,
        curriculum_type: cls.curriculum_type,
        session_date: s.session_date,
        session_time: s.session_time,
        duration_minutes:
          typeof slot?.duration_minutes === 'number'
            ? slot.duration_minutes
            : 60,
        room: s.room ?? null,
        teacher_name: cls.teacher_id
          ? (teacherById.get(cls.teacher_id) ?? null)
          : null,
      });
    }
    return out;
  } catch (err) {
    console.error('[portal] listUpcomingSessions threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return [];
  }
}
