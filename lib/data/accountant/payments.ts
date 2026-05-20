/**
 * Accountant — payment list, detail, duplicate detection (US-A.1, US-A.3).
 *
 * Issue: #23
 */
import 'server-only';

import { createClient } from '@/lib/supabase/server';
import type { PaymentMethod, PaymentStatus } from '@/lib/types/database';

import type { DuplicatePayment, PaymentListRow } from './types';

interface PaymentJoin {
  id: string;
  enrollment_id: string;
  branch_id: string;
  amount: number;
  payment_method: PaymentMethod;
  payment_date: string;
  status: PaymentStatus;
  created_at: string;
  branches: { name: string } | null;
  enrollments: {
    tuition_amount: number;
    students: { first_name: string; last_name: string } | null;
  } | null;
}

export interface PaymentListFilters {
  branchId?: string;
  status?: PaymentStatus;
  dateFrom?: string;
  dateTo?: string;
}

export async function listPayments(
  chainId: string,
  filters: PaymentListFilters = {},
): Promise<PaymentListRow[]> {
  try {
    const supabase = await createClient();
    let q = supabase
      .from('payments')
      .select(
        `id, enrollment_id, branch_id, amount, payment_method,
         payment_date, status, created_at,
         branches:branch_id ( name ),
         enrollments:enrollment_id (
           tuition_amount,
           students:student_id ( first_name, last_name )
         )`,
      )
      .eq('chain_id', chainId)
      .order('payment_date', { ascending: false })
      .limit(200);

    if (filters.branchId) q = q.eq('branch_id', filters.branchId);
    if (filters.status) q = q.eq('status', filters.status);
    if (filters.dateFrom) q = q.gte('payment_date', filters.dateFrom);
    if (filters.dateTo) q = q.lte('payment_date', filters.dateTo);

    const { data } = await q;
    const rows = (data ?? []) as unknown as PaymentJoin[];

    // For each row, compute amount_paid_total per enrollment (single bulk
    // query would be nicer; for v1 the page-size cap keeps this cheap).
    const enrollmentIds = Array.from(new Set(rows.map((r) => r.enrollment_id)));
    const totalsMap = new Map<string, number>();
    if (enrollmentIds.length > 0) {
      const { data: totals } = await supabase
        .from('payments')
        .select('enrollment_id, amount, status')
        .in('enrollment_id', enrollmentIds)
        .eq('status', 'completed');
      for (const t of totals ?? []) {
        const prev = totalsMap.get(t.enrollment_id) ?? 0;
        totalsMap.set(t.enrollment_id, prev + (t.amount ?? 0));
      }
    }

    return rows.map((r) => {
      const student = r.enrollments?.students;
      return {
        id: r.id,
        enrollment_id: r.enrollment_id,
        student_name: student
          ? `${student.first_name} ${student.last_name}`.trim()
          : 'Unknown',
        branch_name: r.branches?.name ?? 'Branch',
        branch_id: r.branch_id,
        amount: r.amount,
        payment_method: r.payment_method,
        payment_date: r.payment_date,
        status: r.status,
        created_at: r.created_at,
        tuition_amount: r.enrollments?.tuition_amount ?? 0,
        amount_paid_total: totalsMap.get(r.enrollment_id) ?? 0,
      };
    });
  } catch (err) {
    console.error('[accountant] listPayments threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return [];
  }
}

export async function getPaymentDetail(id: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from('payments')
    .select(
      `id, enrollment_id, branch_id, chain_id, amount, payment_method,
       payment_date, status, created_at, receipt_file, recorded_by,
       branches:branch_id ( name ),
       enrollments:enrollment_id (
         tuition_amount, payment_status,
         students:student_id ( first_name, last_name )
       )`,
    )
    .eq('id', id)
    .maybeSingle();
  return data;
}

/**
 * Detect prior payments matching enrollment+amount within last 7 days.
 * Used by `logPayment` server action — caller passes the rows to the form
 * so the user can confirm a duplicate before insertion.
 */
export async function findDuplicatePayments(
  enrollmentId: string,
  amount: number,
  paymentDate: string,
): Promise<DuplicatePayment[]> {
  const supabase = await createClient();
  const target = new Date(paymentDate);
  if (Number.isNaN(target.getTime())) return [];
  const windowStart = new Date(target.getTime() - 7 * 86_400_000)
    .toISOString()
    .slice(0, 10);
  const windowEnd = new Date(target.getTime() + 7 * 86_400_000)
    .toISOString()
    .slice(0, 10);

  const { data } = await supabase
    .from('payments')
    .select('id, amount, payment_date, created_at')
    .eq('enrollment_id', enrollmentId)
    .eq('amount', amount)
    .eq('status', 'completed')
    .gte('payment_date', windowStart)
    .lte('payment_date', windowEnd)
    .order('payment_date', { ascending: false });

  return (data ?? []) as DuplicatePayment[];
}
