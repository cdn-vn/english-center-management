/**
 * Lookup helpers for the student private-booking and buy-credits pages.
 *
 * Issue: #22
 */
import 'server-only';

import { createClient } from '@/lib/supabase/server';

export interface PrivateSlotView {
  session_id: string;
  class_id: string;
  class_name: string;
  enrollment_id: string;
  teacher_name: string | null;
  session_date: string;
  session_time: string;
  duration_minutes: number;
  room: string | null;
}

interface ClassRow {
  id: string;
  name: string;
  teacher_id: string | null;
  schedule: unknown;
}

interface EnrollmentRow {
  id: string;
  class_id: string;
}

interface SessionRow {
  id: string;
  class_id: string;
  session_date: string;
  session_time: string;
  room: string | null;
}

/**
 * List upcoming sessions of private-curriculum classes the student is
 * enrolled in. RLS already restricts `class_sessions` to classes the student
 * is enrolled in (see `class_sessions_student_select`).
 */
export async function listPrivateSlots(
  studentId: string,
): Promise<PrivateSlotView[]> {
  try {
    const supabase = await createClient();

    // Find enrollments in private classes.
    const { data: enrols } = await supabase
      .from('enrollments')
      .select('id, class_id')
      .eq('student_id', studentId)
      .eq('status', 'active');

    const enrollments = (enrols ?? []) as EnrollmentRow[];
    if (enrollments.length === 0) return [];

    const classIds = enrollments.map((e) => e.class_id);
    const { data: classData } = await supabase
      .from('classes')
      .select('id, name, teacher_id, schedule, curriculum_type')
      .in('id', classIds)
      .eq('curriculum_type', 'private');

    const classes = (classData ?? []) as (ClassRow & { curriculum_type: string })[];
    if (classes.length === 0) return [];

    const privateClassIds = classes.map((c) => c.id);
    const enrolByClass = new Map<string, string>();
    for (const e of enrollments) enrolByClass.set(e.class_id, e.id);

    const teacherIds = Array.from(
      new Set(classes.map((c) => c.teacher_id).filter(Boolean) as string[]),
    );
    let teacherById = new Map<string, string>();
    if (teacherIds.length > 0) {
      const { data: ts } = await supabase
        .from('user_profiles')
        .select('id, full_name')
        .in('id', teacherIds);
      teacherById = new Map((ts ?? []).map((t) => [t.id, t.full_name]));
    }

    const today = new Date().toISOString().slice(0, 10);
    const { data: sessionData } = await supabase
      .from('class_sessions')
      .select('id, class_id, session_date, session_time, room')
      .in('class_id', privateClassIds)
      .gte('session_date', today)
      .order('session_date', { ascending: true })
      .order('session_time', { ascending: true })
      .limit(50);

    const classById = new Map(classes.map((c) => [c.id, c]));
    const out: PrivateSlotView[] = [];
    for (const s of (sessionData ?? []) as SessionRow[]) {
      const cls = classById.get(s.class_id);
      if (!cls) continue;
      const slot = Array.isArray(cls.schedule)
        ? (cls.schedule[0] as { duration_minutes?: number })
        : null;
      out.push({
        session_id: s.id,
        class_id: s.class_id,
        class_name: cls.name,
        enrollment_id: enrolByClass.get(s.class_id) ?? '',
        teacher_name: cls.teacher_id
          ? (teacherById.get(cls.teacher_id) ?? null)
          : null,
        session_date: s.session_date,
        session_time: s.session_time,
        duration_minutes:
          typeof slot?.duration_minutes === 'number'
            ? slot.duration_minutes
            : 60,
        room: s.room ?? null,
      });
    }
    return out;
  } catch (err) {
    console.error('[student] listPrivateSlots threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return [];
  }
}

export interface CreditPackageView {
  id: string;
  name: string;
  credits_count: number;
  price_vnd: number;
  /** Per-credit price (used to compute discount badges). */
  unit_price_vnd: number;
}

/** List active credit packages for the student's chain. */
export async function listCreditPackages(): Promise<CreditPackageView[]> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('credit_packages')
      .select('id, name, credits_count, price_vnd, sort_order')
      .eq('is_active', true)
      .order('sort_order', { ascending: true });
    if (error) {
      console.error('[student] listCreditPackages failed', { code: error.code });
      return [];
    }
    return (data ?? []).map((p) => ({
      id: p.id,
      name: p.name,
      credits_count: p.credits_count,
      price_vnd: p.price_vnd,
      unit_price_vnd: Math.round(p.price_vnd / p.credits_count),
    }));
  } catch (err) {
    console.error('[student] listCreditPackages threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return [];
  }
}

/** Latest credit balance for a student (0 if no ledger rows). */
export async function getCreditBalance(studentId: string): Promise<number> {
  try {
    const supabase = await createClient();
    const { data } = await supabase
      .from('student_credits')
      .select('credit_balance, created_at')
      .eq('student_id', studentId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    return data?.credit_balance ?? 0;
  } catch (err) {
    console.error('[student] getCreditBalance threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return 0;
  }
}
