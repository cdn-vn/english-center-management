'use server';

/**
 * Teacher attendance actions (US-T.2).
 *
 * Submits the attendance batch for a single session. The form posts:
 *   - session_id: required
 *   - For each enrollment_id e:
 *       status[e]   : 'present' | 'absent' | 'excused'
 *       score[e]    : 1..10 (optional)
 *       comment[e]  : <=255 chars (optional)
 *       reason[e]   : illness | personal | other (required for excused)
 *
 * Enforcement:
 *   - Re-verifies the session belongs to a class the teacher owns
 *     (defence in depth on top of RLS).
 *   - Refuses to mutate once (now - session_start) > 24h.
 *   - Inserts one attendance row per enrollment_id, skipping rows already
 *     present (so the form can be re-submitted to fill stragglers).
 *
 * The `add_credit_on_absence` trigger in migration 04 deducts a make-up
 * credit on every `absent` insert — we rely on it instead of writing the
 * ledger row manually.
 *
 * Issue: #21
 */

import { revalidatePath } from 'next/cache';

import { requireRole } from '@/lib/auth/require-role';
import { createClient } from '@/lib/supabase/server';
import {
  type ActionResult,
  isRedirect,
  parseInteger,
  parseString,
} from '@/lib/actions/shared';
import { VOID_WINDOW_MS } from '@/lib/constants/finance';

const EXCUSED_REASONS = new Set(['illness', 'personal', 'other']);
const STATUS_VALUES = new Set(['present', 'absent', 'excused']);
const TWENTY_FOUR_HOURS_MS = VOID_WINDOW_MS;
const COMMENT_MAX = 255;

export async function submitAttendance(
  formData: FormData,
): Promise<ActionResult> {
  try {
    const { userId, session } = await requireRole('teacher');
    if (!session.branchId || !session.chainId) {
      return { ok: false, error: 'Tenant assignment missing.' };
    }

    const sessionId = parseString(formData.get('session_id'));
    if (!sessionId) {
      return { ok: false, error: 'Missing session id.' };
    }

    const supabase = await createClient();

    const { data: sess } = await supabase
      .from('class_sessions')
      .select('id, class_id, session_date, session_time')
      .eq('id', sessionId)
      .maybeSingle();
    if (!sess) {
      return { ok: false, error: 'Session not found.' };
    }

    const { data: cls } = await supabase
      .from('classes')
      .select('id, teacher_id, branch_id, chain_id')
      .eq('id', sess.class_id)
      .maybeSingle();
    if (!cls || cls.teacher_id !== userId) {
      return { ok: false, error: 'You do not teach this class.' };
    }

    // 24-hour edit window enforcement (US-T.2 AC).
    const sessionStart = new Date(
      `${sess.session_date}T${sess.session_time}Z`,
    ).getTime();
    if (
      Number.isFinite(sessionStart)
      && Date.now() - sessionStart > TWENTY_FOUR_HOURS_MS
    ) {
      return {
        ok: false,
        error:
          'Attendance window has closed (>24h since session). Ask your branch manager to file an audit correction.',
      };
    }

    const { data: enrol } = await supabase
      .from('enrollments')
      .select('id, student_id, status')
      .eq('class_id', cls.id)
      .eq('status', 'active');
    const enrolments = enrol ?? [];
    if (enrolments.length === 0) {
      return { ok: false, error: 'Class has no active enrolments.' };
    }
    const enrolIds = new Set(enrolments.map((e) => e.id));

    // Existing rows for this (class, date) — skip dupes.
    const { data: existing } = await supabase
      .from('attendance')
      .select('enrollment_id')
      .eq('class_id', cls.id)
      .eq('session_date', sess.session_date);
    const alreadyMarked = new Set<string>(
      (existing ?? []).map((r) => r.enrollment_id),
    );

    const inserts: Array<{
      chain_id: string;
      branch_id: string;
      enrollment_id: string;
      class_id: string;
      student_id: string;
      session_date: string;
      status: 'present' | 'absent' | 'excused';
      feedback_score: number | null;
      feedback_comment: string | null;
      marked_by: string;
    }> = [];

    for (const e of enrolments) {
      if (alreadyMarked.has(e.id)) continue;
      const status = parseString(formData.get(`status[${e.id}]`));
      if (!status) continue; // teacher left this row blank — skip
      if (!STATUS_VALUES.has(status)) {
        return {
          ok: false,
          error: `Invalid status for student.`,
          field: `status[${e.id}]`,
        };
      }
      const reason = parseString(formData.get(`reason[${e.id}]`));
      if (status === 'excused') {
        if (!reason || !EXCUSED_REASONS.has(reason)) {
          return {
            ok: false,
            error: 'Excused entries require a reason.',
            field: `reason[${e.id}]`,
          };
        }
      }

      const scoreVal = parseInteger(formData.get(`score[${e.id}]`));
      if (scoreVal !== null && (scoreVal < 1 || scoreVal > 10)) {
        return {
          ok: false,
          error: 'Score must be between 1 and 10.',
          field: `score[${e.id}]`,
        };
      }
      const commentRaw = parseString(formData.get(`comment[${e.id}]`));
      if (commentRaw.length > COMMENT_MAX) {
        return {
          ok: false,
          error: `Comment must be ${COMMENT_MAX} characters or fewer.`,
          field: `comment[${e.id}]`,
        };
      }

      // Per spec: excused stores the reason in feedback_comment so the
      // parent-visible comment carries context. If the teacher also typed a
      // comment, we concatenate.
      const comment =
        status === 'excused'
          ? [`Excused: ${reason}`, commentRaw].filter(Boolean).join(' — ')
          : commentRaw || null;

      inserts.push({
        chain_id: cls.chain_id,
        branch_id: cls.branch_id,
        enrollment_id: e.id,
        class_id: cls.id,
        student_id: e.student_id,
        session_date: sess.session_date,
        status: status as 'present' | 'absent' | 'excused',
        feedback_score: scoreVal,
        feedback_comment: comment,
        marked_by: userId,
      });

      // Guard against the form posting an unknown enrollment.
      if (!enrolIds.has(e.id)) {
        return { ok: false, error: 'Roster mismatch — refresh and retry.' };
      }
    }

    if (inserts.length === 0) {
      return {
        ok: false,
        error:
          'No new entries to submit. Mark at least one student as present, absent, or excused.',
      };
    }

    const { error: insErr } = await supabase
      .from('attendance')
      .insert(inserts);
    if (insErr) {
      console.error('[teacher] submitAttendance insert failed', {
        code: insErr.code,
      });
      return {
        ok: false,
        error: 'Could not save attendance. Try again.',
      };
    }

    revalidatePath('/teacher/dashboard');
    revalidatePath(`/teacher/sessions/${sess.id}/attendance`);
    revalidatePath(`/teacher/classes/${cls.id}`);

    const absentCount = inserts.filter((r) => r.status === 'absent').length;
    return {
      ok: true,
      message:
        absentCount > 0
          ? `Saved ${inserts.length} entries. ${absentCount} absent → 1 make-up credit added per student (US-T.2). Parent notification when Zalo OA is wired (#22).`
          : `Saved ${inserts.length} entries.`,
    };
  } catch (err) {
    if (isRedirect(err)) throw err;
    console.error('[teacher] submitAttendance threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return { ok: false, error: 'Unexpected error.' };
  }
}
