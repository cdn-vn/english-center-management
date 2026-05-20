'use server';

/**
 * Accountant — expense log + paid-mark (US-A.4).
 *
 * `pending` is the DB default. Expenses below the chain threshold are flipped
 * directly to `approved`. Expenses at or above the threshold stay `pending`
 * and write an `expense_approval_log` row (chain owner picks them up).
 *
 * `markExpensePaid` is the second-stage flip from `approved` -> `paid` once
 * the vendor has actually been reimbursed.
 *
 * Issue: #23
 */

import { revalidatePath } from 'next/cache';

import { requireRole } from '@/lib/auth/require-role';
import { createClient } from '@/lib/supabase/server';
import {
  type ActionResult,
  isRedirect,
  parseInteger,
  parseString,
} from '@/lib/actions/shared';
import { getExpenseApprovalThreshold } from '@/lib/data/accountant/expenses';
import type { ExpenseCategory, ExpenseInsert } from '@/lib/types/database';

const MIN_AMOUNT = 1;
const MAX_AMOUNT = 10_000_000_000;
const RECEIPT_REQUIRED_THRESHOLD = 10_000_000;

const VALID_CATEGORIES: ExpenseCategory[] = [
  'salary',
  'rent',
  'utilities',
  'marketing',
  'materials',
  'other',
];

function parseCategory(value: string): ExpenseCategory | null {
  return (VALID_CATEGORIES as string[]).includes(value)
    ? (value as ExpenseCategory)
    : null;
}

export async function logExpense(formData: FormData): Promise<ActionResult> {
  try {
    const { userId, session } = await requireRole('accountant');

    const branchId = parseString(formData.get('branch_id'));
    const amount = parseInteger(formData.get('amount'));
    const category = parseCategory(parseString(formData.get('category')));
    const description = parseString(formData.get('description'));
    const expenseDate = parseString(formData.get('expense_date'));
    const receiptFile = parseString(formData.get('invoice_file')) || null;

    if (!branchId) {
      return { ok: false, error: 'Choose a branch.', field: 'branch_id' };
    }
    if (!amount || amount < MIN_AMOUNT || amount > MAX_AMOUNT) {
      return {
        ok: false,
        error: 'Amount must be a positive VND value.',
        field: 'amount',
      };
    }
    if (!category) {
      return { ok: false, error: 'Pick a category.', field: 'category' };
    }
    if (!description || description.length < 3) {
      return {
        ok: false,
        error: 'Description must be at least 3 characters.',
        field: 'description',
      };
    }
    if (description.length > 500) {
      return { ok: false, error: 'Description too long.', field: 'description' };
    }
    if (!expenseDate || !/^\d{4}-\d{2}-\d{2}$/.test(expenseDate)) {
      return {
        ok: false,
        error: 'Expense date must be YYYY-MM-DD.',
        field: 'expense_date',
      };
    }
    if (amount >= RECEIPT_REQUIRED_THRESHOLD && !receiptFile) {
      return {
        ok: false,
        error: `Receipt required for expenses ≥ ${RECEIPT_REQUIRED_THRESHOLD} VND.`,
        field: 'invoice_file',
      };
    }

    const supabase = await createClient();
    const { data: branch } = await supabase
      .from('branches')
      .select('id, chain_id')
      .eq('id', branchId)
      .maybeSingle();
    if (!branch || branch.chain_id !== session.chainId) {
      return {
        ok: false,
        error: 'Branch is outside your chain.',
        field: 'branch_id',
      };
    }

    const threshold = await getExpenseApprovalThreshold(session.chainId);
    const needsApproval = amount >= threshold;

    const insert: ExpenseInsert = {
      chain_id: session.chainId,
      branch_id: branchId,
      amount,
      category,
      description,
      status: needsApproval ? 'pending' : 'approved',
      invoice_file: receiptFile,
      recorded_by: userId,
      approved_by: needsApproval ? null : userId,
      expense_date: expenseDate,
    };

    const { data: created, error: insErr } = await supabase
      .from('expenses')
      .insert(insert)
      .select('id')
      .single();
    if (insErr || !created) {
      console.error('[accountant] logExpense insert failed', {
        code: insErr?.code,
      });
      return { ok: false, error: 'Could not log expense.' };
    }

    if (needsApproval) {
      await supabase.from('expense_approval_log').insert({
        chain_id: session.chainId,
        expense_id: created.id,
        action: 'request_details',
        reason: 'Auto-routed: amount at or above approval threshold.',
        acted_by: userId,
      });
    }

    await supabase.from('audit_logs').insert({
      chain_id: session.chainId,
      table_name: 'expenses',
      action: 'INSERT',
      new_data: {
        expense_id: created.id,
        amount,
        category,
        needs_approval: needsApproval,
      },
      user_id: userId,
    });

    revalidatePath('/accountant/expenses');
    revalidatePath('/accountant/dashboard');
    return {
      ok: true,
      message: needsApproval
        ? 'Expense recorded — sent to chain owner for approval.'
        : 'Expense recorded and auto-approved.',
    };
  } catch (err) {
    if (isRedirect(err)) throw err;
    console.error('[accountant] logExpense threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return { ok: false, error: 'Unexpected error logging expense.' };
  }
}

export async function markExpensePaid(
  formData: FormData,
): Promise<ActionResult> {
  try {
    const { userId, session } = await requireRole('accountant');
    const expenseId = parseString(formData.get('expense_id'));
    if (!expenseId) return { ok: false, error: 'Missing expense id.' };

    const supabase = await createClient();
    const { data: row } = await supabase
      .from('expenses')
      .select('id, chain_id, status')
      .eq('id', expenseId)
      .maybeSingle();
    if (!row) return { ok: false, error: 'Expense not found.' };
    if (row.chain_id !== session.chainId) {
      return { ok: false, error: 'Expense is outside your chain.' };
    }
    if (row.status !== 'approved') {
      return {
        ok: false,
        error: 'Only approved expenses can be marked paid.',
      };
    }

    const { error: updErr } = await supabase
      .from('expenses')
      .update({ status: 'paid' })
      .eq('id', expenseId);
    if (updErr) {
      console.error('[accountant] markExpensePaid update failed', {
        code: updErr.code,
      });
      return { ok: false, error: 'Could not mark expense paid.' };
    }

    await supabase.from('audit_logs').insert({
      chain_id: session.chainId,
      table_name: 'expenses',
      action: 'UPDATE',
      new_data: { expense_id: expenseId, status: 'paid' },
      user_id: userId,
    });

    revalidatePath('/accountant/expenses');
    revalidatePath(`/accountant/expenses/${expenseId}`);
    return { ok: true, message: 'Expense marked paid.' };
  } catch (err) {
    if (isRedirect(err)) throw err;
    console.error('[accountant] markExpensePaid threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return { ok: false, error: 'Unexpected error marking expense paid.' };
  }
}
