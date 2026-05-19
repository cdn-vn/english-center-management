/**
 * Teacher 4-week schedule data (US-T.1).
 *
 * Returns the materialised `class_sessions` rows for the teacher's classes
 * inside [fromDate, toDate], joined with the parent class metadata and
 * marked with a `kind` indicating normal/substitute/cancelled. Substitute
 * sessions are derived from the teacher being listed as
 * `leave_requests.substitute_teacher_id` on a row whose date-range covers
 * the session.
 *
 * RLS already restricts both `classes` and `class_sessions` to rows the
 * teacher is associated with; the explicit `teacher_id = userId` filter
 * keeps the query intent obvious in the codebase.
 *
 * Issue: #21
 */
import 'server-only';

import { createClient } from '@/lib/supabase/server';
import {
  parseClassSchedule,
  type TeacherSessionView,
} from '@/lib/data/teacher/types';

interface OwnClassRow {
  id: string;
  name: string;
  curriculum_type: string;
  status: string;
  schedule: unknown;
  capacity: number;
}

interface ScheduleParams {
  teacherId: string;
  fromDate: string;
  toDate: string;
}

export async function getTeacherSessions(
  params: ScheduleParams,
): Promise<TeacherSessionView[]> {
  try {
    const supabase = await createClient();
    const { teacherId, fromDate, toDate } = params;

    const [ownRes, subRes] = await Promise.all([
      supabase
        .from('classes')
        .select('id, name, curriculum_type, status, schedule, capacity')
        .eq('teacher_id', teacherId),
      supabase
        .from('leave_requests')
        .select('teacher_id, from_date, to_date')
        .eq('substitute_teacher_id', teacherId)
        .eq('status', 'approved'),
    ]);

    const ownClasses = (ownRes.data ?? []) as OwnClassRow[];
    const ownClassIds = ownClasses.map((c) => c.id);
    const subWindows = subRes.data ?? [];

    // Pull substitute classes (those owned by the on-leave teacher) for the
    // covered windows.
    const subClassesByWindow = new Map<string, OwnClassRow[]>();
    for (const w of subWindows) {
      const { data: sc } = await supabase
        .from('classes')
        .select('id, name, curriculum_type, status, schedule, capacity')
        .eq('teacher_id', w.teacher_id);
      subClassesByWindow.set(
        `${w.from_date}|${w.to_date}`,
        (sc ?? []) as OwnClassRow[],
      );
    }

    const allClassIds = new Set<string>(ownClassIds);
    for (const arr of subClassesByWindow.values()) {
      for (const c of arr) allClassIds.add(c.id);
    }

    if (allClassIds.size === 0) return [];

    const { data: sessions } = await supabase
      .from('class_sessions')
      .select('id, class_id, session_date, session_time, room')
      .in('class_id', Array.from(allClassIds))
      .gte('session_date', fromDate)
      .lte('session_date', toDate)
      .order('session_date', { ascending: true })
      .order('session_time', { ascending: true });

    const classMap = new Map<string, OwnClassRow>();
    for (const c of ownClasses) classMap.set(c.id, c);
    for (const arr of subClassesByWindow.values()) {
      for (const c of arr) {
        if (!classMap.has(c.id)) classMap.set(c.id, c);
      }
    }

    // Materialised sessions become the primary source. We compute a
    // `kind` for each: substitute when the parent class belongs to a
    // teacher this user is covering for inside the window; cancelled when
    // the class status is cancelled; normal otherwise.
    const enrolMap = new Map<string, number>();
    if (allClassIds.size > 0) {
      const { data: enrol } = await supabase
        .from('enrollments')
        .select('class_id, status')
        .in('class_id', Array.from(allClassIds))
        .eq('status', 'active');
      for (const e of enrol ?? []) {
        enrolMap.set(e.class_id, (enrolMap.get(e.class_id) ?? 0) + 1);
      }
    }

    const out: TeacherSessionView[] = [];
    for (const s of sessions ?? []) {
      const cls = classMap.get(s.class_id);
      if (!cls) continue;
      const isOwn = ownClassIds.includes(s.class_id);
      let kind: TeacherSessionView['kind'] = isOwn ? 'normal' : 'substitute';
      if (cls.status === 'cancelled') kind = 'cancelled';

      const parsedSchedule = parseClassSchedule(cls.schedule);
      const slot = parsedSchedule[0];
      out.push({
        session_id: s.id,
        class_id: s.class_id,
        class_name: cls.name,
        curriculum_type: cls.curriculum_type,
        session_date: s.session_date,
        session_time: s.session_time,
        duration_minutes: slot?.duration_minutes ?? 60,
        room: s.room ?? slot?.room ?? null,
        enrolled_count: enrolMap.get(s.class_id) ?? 0,
        kind,
      });
    }

    return out;
  } catch (err) {
    console.error('[teacher] getTeacherSessions threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return [];
  }
}
