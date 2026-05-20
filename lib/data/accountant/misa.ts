/**
 * Misa CSV export — v1 hard-coded account-code map + row builder.
 *
 * Per-branch account-code configuration is on the backlog. For v1 every
 * branch in the chain uses the same code map below; the chain owner can
 * override the constants when the configurable table lands.
 *
 * VN-rule alignment:
 *   * `payments.status = 'completed'` only (refunds excluded).
 *   * `payment_method = 'credit'` (make-up credit purchase) excluded — they
 *     do NOT represent taxable tuition revenue.
 *   * Expense category maps to one of {1200,1300,1400,1500}.
 *
 * Issue: #23
 */
import 'server-only';

import { createClient } from '@/lib/supabase/server';
import type { ExpenseCategory } from '@/lib/types/database';

import type { MisaRow } from './types';

/**
 * Hard-coded account-code map (v1). When the per-branch lookup table lands,
 * this constant becomes a fallback. Document: see backlog item
 * "per-branch Misa account codes".
 */
export const MISA_ACCOUNTS = {
  TUITION: '1000',
  TEACHER_SALARY: '1200',
  RENT: '1300',
  UTILITIES: '1400',
  OTHER: '1500',
} as const;

const EXPENSE_TO_MISA: Record<ExpenseCategory, string> = {
  salary: MISA_ACCOUNTS.TEACHER_SALARY,
  rent: MISA_ACCOUNTS.RENT,
  utilities: MISA_ACCOUNTS.UTILITIES,
  marketing: MISA_ACCOUNTS.OTHER,
  materials: MISA_ACCOUNTS.OTHER,
  other: MISA_ACCOUNTS.OTHER,
};

interface MisaPaymentJoin {
  id: string;
  payment_date: string;
  amount: number;
  payment_method: string;
  status: string;
  enrollments: {
    students: { first_name: string; last_name: string } | null;
  } | null;
}

interface MisaExpenseRow {
  id: string;
  expense_date: string;
  amount: number;
  category: ExpenseCategory;
  description: string;
  status: string;
}

export interface MisaQueryOptions {
  includeTuition?: boolean;
  includeExpenses?: boolean;
}

/**
 * Build a flat array of Misa CSV rows for a given chain/branch/date range.
 * Rows are sorted by date ASC then debit-first.
 */
export async function getMisaRows(
  chainId: string,
  branchId: string,
  dateFrom: string,
  dateTo: string,
  opts: MisaQueryOptions = { includeTuition: true, includeExpenses: true },
): Promise<MisaRow[]> {
  const supabase = await createClient();
  const rows: MisaRow[] = [];

  if (opts.includeTuition !== false) {
    const { data: payments } = await supabase
      .from('payments')
      .select(
        `id, payment_date, amount, payment_method, status,
         enrollments:enrollment_id (
           students:student_id ( first_name, last_name )
         )`,
      )
      .eq('chain_id', chainId)
      .eq('branch_id', branchId)
      .eq('status', 'completed')
      .neq('payment_method', 'credit')
      .gte('payment_date', dateFrom)
      .lte('payment_date', dateTo)
      .order('payment_date', { ascending: true });

    for (const p of (payments ?? []) as unknown as MisaPaymentJoin[]) {
      const student = p.enrollments?.students;
      const studentName = student
        ? `${student.first_name} ${student.last_name}`.trim()
        : 'Unknown student';
      rows.push({
        date: p.payment_date,
        account_code: MISA_ACCOUNTS.TUITION,
        description: `Student tuition — ${studentName}`,
        debit: 0,
        credit: p.amount,
      });
    }
  }

  if (opts.includeExpenses !== false) {
    const { data: expenses } = await supabase
      .from('expenses')
      .select('id, expense_date, amount, category, description, status')
      .eq('chain_id', chainId)
      .eq('branch_id', branchId)
      .in('status', ['approved', 'paid'])
      .gte('expense_date', dateFrom)
      .lte('expense_date', dateTo)
      .order('expense_date', { ascending: true });

    for (const e of (expenses ?? []) as MisaExpenseRow[]) {
      rows.push({
        date: e.expense_date,
        account_code: EXPENSE_TO_MISA[e.category],
        description: `${e.category} — ${e.description}`,
        debit: e.amount,
        credit: 0,
      });
    }
  }

  rows.sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    if (a.debit !== b.debit) return b.debit - a.debit;
    return 0;
  });

  return rows;
}

/** RFC-4180 quoter — handles commas, quotes, and newlines. */
export function quoteCsvField(value: string | number): string {
  const s = String(value);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function rowsToCsv(rows: MisaRow[]): string {
  const header = ['date', 'account_code', 'description', 'debit', 'credit'];
  const lines = [header.join(',')];
  for (const r of rows) {
    lines.push(
      [
        quoteCsvField(r.date),
        quoteCsvField(r.account_code),
        quoteCsvField(r.description),
        quoteCsvField(r.debit),
        quoteCsvField(r.credit),
      ].join(','),
    );
  }
  return `${lines.join('\r\n')}\r\n`;
}

/** Slugify a branch name for filename use. */
export function slugifyBranchName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 64) || 'branch';
}
