/**
 * Daily-close CSV export source (US-BM.5 AC: Export CSV).
 *
 * Returns the per-transaction rows that go into the daily close export:
 *   transaction_date, student_name, amount, payment_method, class_name, notes
 *
 * Queries `payments` (RLS-scoped to the branch_manager's branch) and
 * stitches student + class names via lookup tables. All rows are
 * `status = 'completed'` so refunded/pending payments don't leak in.
 *
 * Stays server-only so payment-row PII isn't pre-loaded into client JS.
 *
 * Issue: #19
 */
import 'server-only';

import { createClient } from '@/lib/supabase/server';
import type { PaymentMethod } from '@/lib/types/database';

export interface DailyClosePaymentRow {
  payment_date: string;
  student_name: string;
  amount: number;
  payment_method: PaymentMethod;
  class_name: string;
  notes: string;
}

interface PaymentLookupRow {
  id: string;
  enrollment_id: string;
  amount: number;
  payment_method: PaymentMethod;
  payment_date: string;
}

export async function getDailyClosePayments(
  branchId: string,
  isoDate: string,
): Promise<DailyClosePaymentRow[]> {
  try {
    const supabase = await createClient();

    const { data: paymentsData, error: paymentsErr } = await supabase
      .from('payments')
      .select('id, enrollment_id, amount, payment_method, payment_date')
      .eq('branch_id', branchId)
      .eq('payment_date', isoDate)
      .eq('status', 'completed')
      .order('payment_date', { ascending: true });

    if (paymentsErr) {
      console.error('[branch-manager] getDailyClosePayments failed', {
        code: paymentsErr.code,
      });
      return [];
    }

    const payments = (paymentsData ?? []) as PaymentLookupRow[];
    if (payments.length === 0) return [];

    const enrollmentIds = Array.from(
      new Set(payments.map((p) => p.enrollment_id)),
    );

    const { data: enrolments } = await supabase
      .from('enrollments')
      .select('id, student_id, class_id')
      .in('id', enrollmentIds);

    const studentIds = Array.from(
      new Set((enrolments ?? []).map((e) => e.student_id)),
    );
    const classIds = Array.from(
      new Set((enrolments ?? []).map((e) => e.class_id)),
    );

    const [studentsRes, classesRes] = await Promise.all([
      studentIds.length > 0
        ? supabase
            .from('students')
            .select('id, first_name, last_name')
            .in('id', studentIds)
        : Promise.resolve({ data: [] as Array<{
            id: string;
            first_name: string;
            last_name: string;
          }> }),
      classIds.length > 0
        ? supabase.from('classes').select('id, name').in('id', classIds)
        : Promise.resolve({ data: [] as Array<{ id: string; name: string }> }),
    ]);

    const studentNameMap = new Map<string, string>();
    for (const s of studentsRes.data ?? []) {
      studentNameMap.set(s.id, `${s.last_name} ${s.first_name}`.trim());
    }
    const classNameMap = new Map<string, string>();
    for (const c of classesRes.data ?? []) {
      classNameMap.set(c.id, c.name);
    }
    const enrolmentMap = new Map<string, { student_id: string; class_id: string }>();
    for (const e of enrolments ?? []) {
      enrolmentMap.set(e.id, { student_id: e.student_id, class_id: e.class_id });
    }

    return payments.map((p) => {
      const enrol = enrolmentMap.get(p.enrollment_id);
      return {
        payment_date: p.payment_date,
        student_name: enrol ? (studentNameMap.get(enrol.student_id) ?? '') : '',
        amount: p.amount,
        payment_method: p.payment_method,
        class_name: enrol ? (classNameMap.get(enrol.class_id) ?? '') : '',
        notes: '',
      };
    });
  } catch (err) {
    console.error('[branch-manager] getDailyClosePayments threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return [];
  }
}

const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  cash: 'Cash',
  bank_transfer: 'Bank transfer',
  ewallet: 'E-wallet',
  credit: 'Credit',
};

function escapeCsv(value: string): string {
  if (value.includes(',') || value.includes('"') || value.includes('\n')) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function slugifyBranch(name: string): string {
  return (
    name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'branch'
  );
}

export function buildDailyCloseCsv(rows: DailyClosePaymentRow[]): string {
  const header = [
    'Transaction date',
    'Student name',
    'Amount (VND)',
    'Payment method',
    'Class',
    'Notes',
  ];
  const body = rows.map((r) =>
    [
      escapeCsv(r.payment_date),
      escapeCsv(r.student_name),
      String(r.amount),
      escapeCsv(PAYMENT_METHOD_LABEL[r.payment_method] ?? r.payment_method),
      escapeCsv(r.class_name),
      escapeCsv(r.notes),
    ].join(','),
  );
  // CRLF + UTF-8 BOM so Excel (esp. on Windows) renders VN names correctly.
  return '﻿' + [header.join(','), ...body].join('\r\n') + '\r\n';
}

export function dailyCloseCsvFilename(
  branchName: string,
  isoDate: string,
): string {
  return `daily_close_${slugifyBranch(branchName)}_${isoDate}.csv`;
}
