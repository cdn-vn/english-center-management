/**
 * Per-session fetcher for the attendance form (US-T.2).
 *
 * Returns the session metadata + class roster + any existing attendance
 * rows for that session, so the form can either prefill (re-edit inside the
 * 24h window) or start fresh.
 *
 * Issue: #21
 */
import 'server-only';

import { createClient } from '@/lib/supabase/server';
import { VOID_WINDOW_MS } from '@/lib/constants/finance';
import type { AttendanceStatus } from '@/lib/types/database';

export interface RosterEntry {
  enrollment_id: string;
  student_id: string;
  full_name: string;
  existing?: {
    status: AttendanceStatus;
    feedback_score: number | null;
    feedback_comment: string | null;
    locked: boolean;
  };
}

export interface SessionWithRoster {
  session_id: string;
  class_id: string;
  class_name: string;
  branch_id: string;
  chain_id: string;
  session_date: string;
  session_time: string;
  /**
   * True when (now() - session_start) > 24h. Once true, attendance must
   * NOT be editable from the teacher UI — only a branch-manager audit
   * note can change it (US-T.2 AC).
   */
  is_locked: boolean;
  /** True when any attendance row already exists for this session. */
  any_submitted: boolean;
  roster: RosterEntry[];
}

/**
 * Returns the session bundle for an attendance form, or `null` if the
 * teacher does not own the parent class. The caller (server action / page)
 * is responsible for re-verifying ownership before performing mutations.
 */
export async function getSessionForAttendance(
  teacherId: string,
  sessionId: string,
): Promise<SessionWithRoster | null> {
  try {
    const supabase = await createClient();
    const { data: sess } = await supabase
      .from('class_sessions')
      .select('id, class_id, session_date, session_time')
      .eq('id', sessionId)
      .maybeSingle();
    if (!sess) return null;

    const { data: cls } = await supabase
      .from('classes')
      .select('id, name, teacher_id, branch_id, chain_id')
      .eq('id', sess.class_id)
      .maybeSingle();
    if (!cls || cls.teacher_id !== teacherId) return null;

    const { data: enrol } = await supabase
      .from('enrollments')
      .select('id, student_id, status')
      .eq('class_id', cls.id)
      .eq('status', 'active');

    const enrolments = enrol ?? [];
    const studentIds = enrolments.map((e) => e.student_id);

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

    const { data: existing } = await supabase
      .from('attendance')
      .select(
        'enrollment_id, status, feedback_score, feedback_comment, locked',
      )
      .eq('class_id', cls.id)
      .eq('session_date', sess.session_date);

    const existMap = new Map<
      string,
      {
        status: AttendanceStatus;
        feedback_score: number | null;
        feedback_comment: string | null;
        locked: boolean;
      }
    >();
    for (const e of existing ?? []) {
      existMap.set(e.enrollment_id, {
        status: e.status,
        feedback_score: e.feedback_score,
        feedback_comment: e.feedback_comment,
        locked: e.locked,
      });
    }

    const roster: RosterEntry[] = enrolments.map((e) => ({
      enrollment_id: e.id,
      student_id: e.student_id,
      full_name: nameMap.get(e.student_id) ?? 'Student',
      existing: existMap.get(e.id),
    }));
    roster.sort((a, b) => a.full_name.localeCompare(b.full_name));

    const sessionStart = new Date(
      `${sess.session_date}T${sess.session_time}Z`,
    ).getTime();
    const isLocked =
      Number.isFinite(sessionStart)
      && Date.now() - sessionStart > VOID_WINDOW_MS;

    return {
      session_id: sess.id,
      class_id: cls.id,
      class_name: cls.name,
      branch_id: cls.branch_id,
      chain_id: cls.chain_id,
      session_date: sess.session_date,
      session_time: sess.session_time,
      is_locked: isLocked,
      any_submitted: (existing ?? []).length > 0,
      roster,
    };
  } catch (err) {
    console.error('[teacher] getSessionForAttendance threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return null;
  }
}
