/**
 * Make-up request data for branch manager approval queue (US-BM.2).
 *
 * Joins makeup_requests with the student, the absent attendance row, the
 * requested class_session slot + class, plus the student's latest
 * credit_balance and the requested slot's current roster size.
 *
 * Issue: #19
 */
import 'server-only';

import { createClient } from '@/lib/supabase/server';
import type {
  MakeupRequestRow,
  MakeupRequestStatus,
} from '@/lib/types/database';

export interface MakeupRequestView extends MakeupRequestRow {
  student_full_name: string;
  absent_session_date: string;
  requested_session_date: string;
  requested_session_time: string;
  requested_class_id: string;
  requested_class_name: string;
  requested_class_capacity: number;
  requested_class_enrolled: number;
  credit_balance: number;
}

export async function listBranchMakeupRequests(
  branchId: string,
  status?: MakeupRequestStatus,
): Promise<MakeupRequestView[]> {
  try {
    const supabase = await createClient();
    const query = supabase
      .from('makeup_requests')
      .select('*')
      .eq('branch_id', branchId)
      .order('created_at', { ascending: false });

    const { data, error } = status
      ? await query.eq('status', status)
      : await query;

    if (error) {
      console.error('[branch-manager] listBranchMakeupRequests failed', {
        code: error.code,
      });
      return [];
    }

    const rows = (data ?? []) as MakeupRequestRow[];
    if (rows.length === 0) return [];

    const enrolIds = rows.map((r) => r.enrollment_id);
    const sessionIds = rows.map((r) => r.requested_slot_id);
    const absentIds = rows.map((r) => r.absent_session_id);

    const [enrolRes, sessionRes, absentRes] = await Promise.all([
      supabase
        .from('enrollments')
        .select('id, student_id, class_id')
        .in('id', enrolIds),
      supabase
        .from('class_sessions')
        .select('id, class_id, session_date, session_time')
        .in('id', sessionIds),
      supabase
        .from('attendance')
        .select('id, session_date')
        .in('id', absentIds),
    ]);

    const enrolMap = new Map<
      string,
      { student_id: string; class_id: string }
    >();
    for (const e of enrolRes.data ?? []) {
      enrolMap.set(e.id, {
        student_id: e.student_id,
        class_id: e.class_id,
      });
    }
    const studentIds = Array.from(
      new Set(Array.from(enrolMap.values()).map((v) => v.student_id)),
    );

    const studentNameMap = new Map<string, string>();
    if (studentIds.length > 0) {
      const { data: students } = await supabase
        .from('students')
        .select('id, first_name, last_name')
        .in('id', studentIds);
      for (const s of students ?? []) {
        studentNameMap.set(s.id, `${s.last_name} ${s.first_name}`.trim());
      }
    }

    const sessionMap = new Map<
      string,
      { class_id: string; session_date: string; session_time: string }
    >();
    const slotClassIds = new Set<string>();
    for (const s of sessionRes.data ?? []) {
      sessionMap.set(s.id, {
        class_id: s.class_id,
        session_date: s.session_date,
        session_time: s.session_time,
      });
      slotClassIds.add(s.class_id);
    }

    const classMap = new Map<
      string,
      { name: string; capacity: number; enrolled: number }
    >();
    if (slotClassIds.size > 0) {
      const ids = Array.from(slotClassIds);
      const [{ data: classes }, { data: enrols }] = await Promise.all([
        supabase
          .from('classes')
          .select('id, name, capacity')
          .in('id', ids),
        supabase
          .from('enrollments')
          .select('class_id, status')
          .in('class_id', ids)
          .eq('status', 'active'),
      ]);
      const enrolCount = new Map<string, number>();
      for (const e of enrols ?? []) {
        enrolCount.set(e.class_id, (enrolCount.get(e.class_id) ?? 0) + 1);
      }
      for (const c of classes ?? []) {
        classMap.set(c.id, {
          name: c.name,
          capacity: c.capacity,
          enrolled: enrolCount.get(c.id) ?? 0,
        });
      }
    }

    const absentMap = new Map<string, string>();
    for (const a of absentRes.data ?? []) {
      absentMap.set(a.id, a.session_date);
    }

    // Latest credit_balance per enrollment.
    const creditMap = new Map<string, number>();
    if (enrolIds.length > 0) {
      const { data: credits } = await supabase
        .from('student_credits')
        .select('enrollment_id, credit_balance, created_at')
        .in('enrollment_id', enrolIds)
        .order('created_at', { ascending: false });
      for (const c of credits ?? []) {
        if (c.enrollment_id && !creditMap.has(c.enrollment_id)) {
          creditMap.set(c.enrollment_id, c.credit_balance);
        }
      }
    }

    return rows.map((r) => {
      const enrol = enrolMap.get(r.enrollment_id);
      const sess = sessionMap.get(r.requested_slot_id);
      const cls = sess ? classMap.get(sess.class_id) : null;
      return {
        ...r,
        student_full_name:
          enrol ? (studentNameMap.get(enrol.student_id) ?? '—') : '—',
        absent_session_date: absentMap.get(r.absent_session_id) ?? '—',
        requested_session_date: sess?.session_date ?? '—',
        requested_session_time: sess?.session_time ?? '—',
        requested_class_id: sess?.class_id ?? '',
        requested_class_name: cls?.name ?? '—',
        requested_class_capacity: cls?.capacity ?? 0,
        requested_class_enrolled: cls?.enrolled ?? 0,
        credit_balance: creditMap.get(r.enrollment_id) ?? 0,
      };
    });
  } catch (err) {
    console.error('[branch-manager] listBranchMakeupRequests threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return [];
  }
}
