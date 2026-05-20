/**
 * Accountant — outstanding-tuition tracker (US-A.3).
 *
 * Joins enrollments + payment view + students + classes + consultants. Used
 * by /accountant/payments tracking tab.
 *
 * Issue: #23
 */
import 'server-only';

import { createClient } from '@/lib/supabase/server';

import type { OutstandingEnrollmentRow } from './types';

interface OutstandingJoin {
  enrollment_id: string;
  tuition_amount: number;
  amount_paid: number;
  outstanding_balance: number;
  payment_status: 'unpaid' | 'partial' | 'fully_paid';
  payment_terms: unknown;
  enrollments: {
    branch_id: string;
    sales_consultant_id: string | null;
    start_date: string | null;
    branches: { name: string } | null;
    classes: { name: string } | null;
    students: { first_name: string; last_name: string } | null;
    consultant: { full_name: string } | null;
  } | null;
}

function deriveNextDueDate(
  startDate: string | null,
  paymentTerms: unknown,
  amountPaid: number,
  tuition: number,
): string | null {
  if (!startDate || amountPaid >= tuition) return null;
  if (!Array.isArray(paymentTerms)) return null;

  let cumulative = 0;
  for (const raw of paymentTerms) {
    if (raw === null || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    const pct = typeof item.pct === 'number' ? item.pct : 0;
    const offset =
      typeof item.due_offset_days === 'number' ? item.due_offset_days : 0;
    cumulative += Math.floor((tuition * pct) / 100);
    if (cumulative > amountPaid) {
      const due = new Date(startDate);
      due.setUTCDate(due.getUTCDate() + offset);
      return due.toISOString().slice(0, 10);
    }
  }
  return null;
}

export interface OutstandingFilters {
  branchId?: string;
  status?: 'unpaid' | 'partial' | 'fully_paid';
}

export async function listOutstandingEnrollments(
  chainId: string,
  filters: OutstandingFilters = {},
): Promise<OutstandingEnrollmentRow[]> {
  try {
    const supabase = await createClient();
    let q = supabase
      .from('enrollment_payment_status_view')
      .select(
        `enrollment_id, tuition_amount, amount_paid, outstanding_balance,
         payment_status, payment_terms,
         enrollments:enrollment_id (
           branch_id, sales_consultant_id, start_date,
           branches:branch_id ( name ),
           classes:class_id ( name ),
           students:student_id ( first_name, last_name ),
           consultant:sales_consultant_id ( full_name )
         )`,
      )
      .limit(300);

    if (filters.status) q = q.eq('payment_status', filters.status);
    else q = q.in('payment_status', ['unpaid', 'partial']);

    const { data } = await q;
    const rows = (data ?? []) as unknown as OutstandingJoin[];

    const today = new Date().toISOString().slice(0, 10);
    return rows
      .filter((r) => !filters.branchId
        || r.enrollments?.branch_id === filters.branchId)
      .map((r) => {
        const e = r.enrollments;
        const student = e?.students;
        const nextDue = deriveNextDueDate(
          e?.start_date ?? null,
          r.payment_terms,
          r.amount_paid,
          r.tuition_amount,
        );
        const daysOverdue = nextDue && nextDue < today
          ? Math.floor(
              (new Date(today).getTime() - new Date(nextDue).getTime())
                / 86_400_000,
            )
          : null;
        return {
          enrollment_id: r.enrollment_id,
          student_name: student
            ? `${student.first_name} ${student.last_name}`.trim()
            : 'Unknown',
          class_name: e?.classes?.name ?? 'Class',
          branch_name: e?.branches?.name ?? 'Branch',
          branch_id: e?.branch_id ?? '',
          tuition_amount: r.tuition_amount,
          amount_paid: r.amount_paid,
          outstanding: r.outstanding_balance,
          next_due_date: nextDue,
          payment_status: r.payment_status,
          consultant_name: e?.consultant?.full_name ?? null,
          days_overdue: daysOverdue,
        };
      })
      .sort((a, b) => (b.days_overdue ?? -1) - (a.days_overdue ?? -1));
  } catch (err) {
    console.error('[accountant] listOutstandingEnrollments threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return [];
  }
}
