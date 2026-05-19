/**
 * Branch student list (US-BM.5).
 *
 * Returns every student in the branch with denormalised parent name,
 * latest credit balance, and a coarse payment status (worst across active
 * enrolments: unpaid > partial > fully_paid).
 *
 * Issue: #19
 */
import 'server-only';

import { createClient } from '@/lib/supabase/server';
import type {
  EnrollmentPaymentStatus,
  StudentRow,
} from '@/lib/types/database';

export interface StudentRowView extends StudentRow {
  parent_name: string | null;
  credit_balance: number;
  active_enrollments: number;
  worst_payment_status: EnrollmentPaymentStatus | null;
}

const STATUS_RANK: Record<EnrollmentPaymentStatus, number> = {
  unpaid: 2,
  partial: 1,
  fully_paid: 0,
};

function escapePgIlikePattern(value: string): string {
  // Strip Postgrest filter operators that would otherwise break the OR
  // expression (commas separate filter args, parentheses delimit groups).
  // Escape LIKE wildcards so user-supplied % and _ are literal.
  return value
    .replace(/[(),]/g, ' ')
    .replace(/[\\%_]/g, (m) => `\\${m}`)
    .trim();
}

export async function listBranchStudents(
  branchId: string,
  query = '',
): Promise<StudentRowView[]> {
  try {
    const supabase = await createClient();
    let builder = supabase
      .from('students')
      .select('*')
      .eq('branch_id', branchId)
      .order('last_name', { ascending: true });

    const cleaned = escapePgIlikePattern(query);
    if (cleaned.length > 0) {
      const safe = cleaned.replace(/"/g, '');
      const pattern = `%${safe}%`;
      builder = builder.or(
        [
          `first_name.ilike.${pattern}`,
          `last_name.ilike.${pattern}`,
          `email.ilike.${pattern}`,
          `phone.ilike.${pattern}`,
        ].join(','),
      );
    }

    const { data, error } = await builder;

    if (error) {
      console.error('[branch-manager] listBranchStudents failed', {
        code: error.code,
      });
      return [];
    }
    const students = (data ?? []) as StudentRow[];
    if (students.length === 0) return [];

    const studentIds = students.map((s) => s.id);
    const parentIds = students
      .map((s) => s.parent_id)
      .filter((v): v is string => Boolean(v));

    const parentMap = new Map<string, string>();
    if (parentIds.length > 0) {
      const { data: parents } = await supabase
        .from('user_profiles')
        .select('id, full_name')
        .in('id', parentIds);
      for (const p of parents ?? []) parentMap.set(p.id, p.full_name);
    }

    const enrolCount = new Map<string, number>();
    const worstStatus = new Map<string, EnrollmentPaymentStatus>();
    const { data: enrolments } = await supabase
      .from('enrollments')
      .select('student_id, payment_status, status')
      .in('student_id', studentIds)
      .eq('status', 'active');
    for (const e of enrolments ?? []) {
      enrolCount.set(e.student_id, (enrolCount.get(e.student_id) ?? 0) + 1);
      const cur = worstStatus.get(e.student_id);
      const next = e.payment_status as EnrollmentPaymentStatus;
      if (!cur || STATUS_RANK[next] > STATUS_RANK[cur]) {
        worstStatus.set(e.student_id, next);
      }
    }

    const creditMap = new Map<string, number>();
    const { data: credits } = await supabase
      .from('student_credits')
      .select('student_id, credit_balance, created_at')
      .in('student_id', studentIds)
      .order('created_at', { ascending: false });
    for (const c of credits ?? []) {
      if (!creditMap.has(c.student_id)) {
        creditMap.set(c.student_id, c.credit_balance);
      }
    }

    return students.map((s) => ({
      ...s,
      parent_name: s.parent_id ? (parentMap.get(s.parent_id) ?? null) : null,
      credit_balance: creditMap.get(s.id) ?? 0,
      active_enrollments: enrolCount.get(s.id) ?? 0,
      worst_payment_status: worstStatus.get(s.id) ?? null,
    }));
  } catch (err) {
    console.error('[branch-manager] listBranchStudents threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return [];
  }
}

export function paymentStatusLabel(
  status: EnrollmentPaymentStatus | null,
): string {
  if (!status) return 'No active enrolment';
  switch (status) {
    case 'unpaid':
      return 'Unpaid';
    case 'partial':
      return 'Partial';
    case 'fully_paid':
      return 'Paid';
    default:
      return status;
  }
}
