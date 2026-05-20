/**
 * Upsell candidate fetcher (US-SC.4).
 *
 * Defines an active student as one with an `active` enrollment in a class
 * inside the consultant's branch. Attendance % computed over last 28 days
 * (4-week rolling window). Remaining credits = latest credit_balance row
 * per student. "Has private lesson" = at least one active enrollment in a
 * class with curriculum_type='private'.
 *
 * Heavy joins are kept SELECT-only and scoped by branch_id so RLS is
 * satisfied without recursive enrollments lookups.
 *
 * Issue: #20
 */
import 'server-only';

import { createClient } from '@/lib/supabase/server';

import type { UpsellCandidate } from './types';

const WINDOW_DAYS = 28;

function isoNDaysAgo(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
}

interface EnrolWithStudent {
  id: string;
  class_id: string;
  student_id: string;
  branch_id: string;
  status: string;
  students: { first_name: string; last_name: string } | null;
  classes: { name: string; curriculum_type: string } | null;
}

export async function listUpsellCandidates(
  branchId: string,
): Promise<UpsellCandidate[]> {
  try {
    const supabase = await createClient();
    const since = isoNDaysAgo(WINDOW_DAYS);

    const { data: enrolData, error: enrolErr } = await supabase
      .from('enrollments')
      .select(
        `id, class_id, student_id, branch_id, status,
         students:student_id ( first_name, last_name ),
         classes:class_id ( name, curriculum_type )`,
      )
      .eq('branch_id', branchId)
      .eq('status', 'active');
    if (enrolErr || !enrolData) {
      if (enrolErr) {
        console.error('[sales-consultant] upsell enrol query failed', {
          code: enrolErr.code,
        });
      }
      return [];
    }
    const enrolments = enrolData as unknown as EnrolWithStudent[];
    const enrolIds = enrolments.map((e) => e.id);
    const studentIds = Array.from(new Set(enrolments.map((e) => e.student_id)));
    if (enrolIds.length === 0) return [];

    const [attRes, credRes] = await Promise.all([
      supabase
        .from('attendance')
        .select('enrollment_id, status, session_date')
        .in('enrollment_id', enrolIds)
        .gte('session_date', since),
      supabase
        .from('student_credits')
        .select('student_id, credit_balance, transaction_date')
        .in('student_id', studentIds)
        .order('transaction_date', { ascending: false }),
    ]);

    const presentByEnrol = new Map<string, number>();
    const totalByEnrol = new Map<string, number>();
    for (const a of attRes.data ?? []) {
      const cur = totalByEnrol.get(a.enrollment_id) ?? 0;
      totalByEnrol.set(a.enrollment_id, cur + 1);
      if (a.status === 'present') {
        presentByEnrol.set(
          a.enrollment_id,
          (presentByEnrol.get(a.enrollment_id) ?? 0) + 1,
        );
      }
    }

    // Latest credit_balance per student.
    const latestCredit = new Map<string, number>();
    for (const c of credRes.data ?? []) {
      if (!latestCredit.has(c.student_id)) {
        latestCredit.set(c.student_id, c.credit_balance);
      }
    }

    // Group enrolments per student so we can detect existing private lesson.
    const studentEnrolments = new Map<string, EnrolWithStudent[]>();
    for (const e of enrolments) {
      const list = studentEnrolments.get(e.student_id) ?? [];
      list.push(e);
      studentEnrolments.set(e.student_id, list);
    }

    const out: UpsellCandidate[] = [];
    for (const studentId of studentIds) {
      const enrols = studentEnrolments.get(studentId) ?? [];
      const groupEnrol = enrols.find(
        (e) => e.classes?.curriculum_type !== 'private',
      );
      if (!groupEnrol) continue;
      const hasPrivate = enrols.some(
        (e) => e.classes?.curriculum_type === 'private',
      );
      const total = totalByEnrol.get(groupEnrol.id) ?? 0;
      const present = presentByEnrol.get(groupEnrol.id) ?? 0;
      const pct = total === 0 ? 0 : Math.round((100 * present) / total);
      out.push({
        student_id: studentId,
        full_name: groupEnrol.students
          ? `${groupEnrol.students.first_name} ${groupEnrol.students.last_name}`.trim()
          : 'Unknown',
        enrollment_id: groupEnrol.id,
        class_id: groupEnrol.class_id,
        class_name: groupEnrol.classes?.name ?? 'Unknown class',
        attendance_pct: pct,
        remaining_credits: latestCredit.get(studentId) ?? 0,
        has_private_lesson: hasPrivate,
        last_contact_at: null,
      });
    }
    // Sort by attendance desc so high-engagement students surface first.
    out.sort((a, b) => b.attendance_pct - a.attendance_pct);
    return out;
  } catch (err) {
    console.error('[sales-consultant] listUpsellCandidates threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return [];
  }
}
