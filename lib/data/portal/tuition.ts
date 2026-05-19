/**
 * Tuition + credit balance summary for one student.
 *
 * Per-enrollment view: tuition, paid total, outstanding, credit balance
 * (derived from `student_credits` ledger latest row by enrollment).
 *
 * Issue: #22
 */
import 'server-only';

import { createClient } from '@/lib/supabase/server';
import type {
  EnrollmentTuitionView,
  PaymentRowView,
} from '@/lib/data/portal/types';
import type {
  EnrollmentPaymentStatus,
  EnrollmentStatus,
} from '@/lib/types/database';

interface EnrollmentRow {
  id: string;
  class_id: string;
  status: EnrollmentStatus;
  payment_status: EnrollmentPaymentStatus;
  tuition_amount: number;
  classes: { name: string; curriculum_type: string }
    | { name: string; curriculum_type: string }[]
    | null;
}

interface PaymentLite {
  enrollment_id: string;
  amount: number;
  status: string;
}

interface CreditLedgerRow {
  enrollment_id: string | null;
  credit_balance: number;
  created_at: string;
}

interface PaymentJoinRow {
  id: string;
  amount: number;
  payment_date: string;
  payment_method: string;
  status: string;
  enrollment_id: string;
  enrollments:
    | { classes: { name: string } | { name: string }[] | null }
    | { classes: { name: string } | { name: string }[] | null }[]
    | null;
}

/** Per-enrollment tuition + credits view for a student. */
export async function getTuitionView(
  studentId: string,
): Promise<EnrollmentTuitionView[]> {
  try {
    const supabase = await createClient();
    const { data: enrolData, error } = await supabase
      .from('enrollments')
      .select(
        'id, class_id, status, payment_status, tuition_amount, classes:class_id(name, curriculum_type)',
      )
      .eq('student_id', studentId)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('[portal] getTuitionView enrollments failed', {
        code: error.code,
      });
      return [];
    }

    const enrollments = (enrolData ?? []) as EnrollmentRow[];
    if (enrollments.length === 0) return [];

    const enrolIds = enrollments.map((e) => e.id);

    // Sum completed payments per enrollment.
    const { data: payData } = await supabase
      .from('payments')
      .select('enrollment_id, amount, status')
      .in('enrollment_id', enrolIds)
      .eq('status', 'completed');

    const paidByEnrol = new Map<string, number>();
    for (const p of ((payData ?? []) as PaymentLite[])) {
      paidByEnrol.set(
        p.enrollment_id,
        (paidByEnrol.get(p.enrollment_id) ?? 0) + p.amount,
      );
    }

    // Latest credit_balance per enrollment (ledger semantics: take newest row).
    const { data: credData } = await supabase
      .from('student_credits')
      .select('enrollment_id, credit_balance, created_at')
      .eq('student_id', studentId)
      .order('created_at', { ascending: false });

    const credByEnrol = new Map<string, number>();
    for (const c of ((credData ?? []) as CreditLedgerRow[])) {
      if (!c.enrollment_id) continue;
      if (!credByEnrol.has(c.enrollment_id)) {
        credByEnrol.set(c.enrollment_id, c.credit_balance);
      }
    }

    return enrollments.map((e) => {
      const cls = Array.isArray(e.classes) ? e.classes[0] : e.classes;
      const paid = paidByEnrol.get(e.id) ?? 0;
      const outstanding = Math.max(0, e.tuition_amount - paid);
      return {
        enrollment_id: e.id,
        class_id: e.class_id,
        class_name: cls?.name ?? 'Class',
        curriculum_type: cls?.curriculum_type ?? 'group',
        status: e.status,
        payment_status: e.payment_status,
        tuition_amount: e.tuition_amount,
        amount_paid: paid,
        outstanding,
        credit_balance: credByEnrol.get(e.id) ?? 0,
      };
    });
  } catch (err) {
    console.error('[portal] getTuitionView threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return [];
  }
}

/** Payment history rows joined with class.name. */
export async function listPaymentHistory(
  studentId: string,
): Promise<PaymentRowView[]> {
  try {
    const supabase = await createClient();
    // First fetch enrollment ids (RLS-scoped).
    const { data: enrols } = await supabase
      .from('enrollments')
      .select('id')
      .eq('student_id', studentId);

    const enrolIds = (enrols ?? []).map((e) => e.id as string);
    if (enrolIds.length === 0) return [];

    const { data: payData, error } = await supabase
      .from('payments')
      .select(
        'id, amount, payment_date, payment_method, status, enrollment_id, enrollments:enrollment_id(classes:class_id(name))',
      )
      .in('enrollment_id', enrolIds)
      .order('payment_date', { ascending: false })
      .limit(60);

    if (error) {
      console.error('[portal] listPaymentHistory failed', {
        code: error.code,
      });
      return [];
    }

    return ((payData ?? []) as PaymentJoinRow[]).map((p) => {
      const enrol = Array.isArray(p.enrollments) ? p.enrollments[0] : p.enrollments;
      const cls = enrol
        ? Array.isArray(enrol.classes)
          ? enrol.classes[0]
          : enrol.classes
        : null;
      return {
        id: p.id,
        amount: p.amount,
        payment_date: p.payment_date,
        payment_method: p.payment_method,
        status: p.status,
        enrollment_id: p.enrollment_id,
        class_name: cls?.name ?? 'Class',
      };
    });
  } catch (err) {
    console.error('[portal] listPaymentHistory threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return [];
  }
}
