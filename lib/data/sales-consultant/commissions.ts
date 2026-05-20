/**
 * Sales-consultant commission data fetchers (US-SC.3).
 *
 * Filters everything by `user_id = consultantId` — both RLS (10_rls.sql §3.11
 * commissions_sales_consultant_select) and an explicit eq() so a bug in RLS
 * is not the only line of defence.
 *
 * Issue: #20
 */
import 'server-only';

import { createClient } from '@/lib/supabase/server';
import type {
  CommissionRow,
  EnrollmentRow,
  StudentRow,
  ClassRow,
} from '@/lib/types/database';

import type { CommissionRowDto } from './types';

interface EnrolJoin extends EnrollmentRow {
  students: Pick<StudentRow, 'first_name' | 'last_name'> | null;
  classes: Pick<ClassRow, 'name'> | null;
}

interface CommissionJoinRow extends CommissionRow {
  enrollments: EnrolJoin | null;
}

async function totalPaidForEnrollments(
  enrollmentIds: string[],
): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (enrollmentIds.length === 0) return out;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('payments')
    .select('enrollment_id, amount, status')
    .in('enrollment_id', enrollmentIds);
  if (error || !data) {
    if (error) {
      console.error('[sales-consultant] totalPaid failed', { code: error.code });
    }
    return out;
  }
  for (const p of data) {
    if (p.status !== 'completed') continue;
    out.set(
      p.enrollment_id,
      (out.get(p.enrollment_id) ?? 0) + (p.amount ?? 0),
    );
  }
  return out;
}

export async function listCommissionsForConsultant(
  consultantId: string,
): Promise<CommissionRowDto[]> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('commissions')
      .select(
        `*,
         enrollments:enrollment_id (
           id, tuition_amount, student_id, class_id,
           students:student_id ( first_name, last_name ),
           classes:class_id ( name )
         )`,
      )
      .eq('user_id', consultantId)
      .order('created_at', { ascending: false });
    if (error) {
      console.error('[sales-consultant] listCommissions failed', {
        code: error.code,
      });
      return [];
    }
    const rows = (data ?? []) as unknown as CommissionJoinRow[];
    const enrollmentIds = rows
      .map((r) => r.enrollment_id)
      .filter((id): id is string => Boolean(id));
    const paidMap = await totalPaidForEnrollments(enrollmentIds);

    return rows.map((row): CommissionRowDto => {
      const enrol = row.enrollments;
      const student = enrol?.students ?? null;
      const klass = enrol?.classes ?? null;
      const studentName = student
        ? `${student.first_name} ${student.last_name}`.trim()
        : 'Unknown student';
      return {
        id: row.id,
        enrollment_id: row.enrollment_id,
        student_name: studentName,
        class_name: klass?.name ?? 'Unknown class',
        earned_amount: row.earned_amount,
        paid_amount: row.paid_amount,
        status: row.status,
        claw_back: row.claw_back,
        rate: Number(row.rate),
        rule_version: row.commission_rule_version,
        created_at: row.created_at,
        amount_paid_collected: paidMap.get(row.enrollment_id) ?? 0,
        tuition_amount: enrol?.tuition_amount ?? 0,
      };
    });
  } catch (err) {
    console.error('[sales-consultant] listCommissions threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return [];
  }
}

export interface CommissionTotals {
  earned: number;
  pending: number;
  payable: number;
  paid: number;
  clawed_back: number;
}

export function sumCommissionTotals(
  rows: CommissionRowDto[],
): CommissionTotals {
  const totals: CommissionTotals = {
    earned: 0,
    pending: 0,
    payable: 0,
    paid: 0,
    clawed_back: 0,
  };
  for (const r of rows) {
    totals.earned += r.earned_amount;
    if (r.claw_back || r.status === 'clawed_back') {
      totals.clawed_back += r.earned_amount;
      continue;
    }
    if (r.status === 'pending') totals.pending += r.earned_amount;
    else if (r.status === 'payable') totals.payable += r.earned_amount;
    else if (r.status === 'paid') totals.paid += r.paid_amount;
  }
  return totals;
}
