'use server';

/**
 * Chain-owner expense approval actions (US-CO.4).
 *
 * Approve / reject (with reason) / request more details. Every action
 * inserts a row into `expense_approval_log` so the audit trail survives
 * the expense row's later state changes.
 *
 * Issue: #18
 */

import { revalidatePath } from 'next/cache';

import { requireRole } from '@/lib/auth/require-role';
import { createClient } from '@/lib/supabase/server';
import type { ExpenseApprovalAction } from '@/lib/types/database';

export type ActionResult =
  | { ok: true; message?: string }
  | { ok: false; error: string; field?: string };

function parseString(value: FormDataEntryValue | null): string {
  return typeof value === 'string' ? value.trim() : '';
}

function isRedirect(err: unknown): boolean {
  return (
    typeof err === 'object'
    && err !== null
    && 'digest' in err
    && typeof (err as { digest?: unknown }).digest === 'string'
    && (err as { digest: string }).digest.startsWith('NEXT_REDIRECT')
  );
}

export async function recordExpenseDecision(
  formData: FormData,
): Promise<ActionResult> {
  try {
    const { userId, session } = await requireRole('chain_owner');
    const expenseId = parseString(formData.get('expense_id'));
    const action = parseString(formData.get('action')) as ExpenseApprovalAction;
    const reason = parseString(formData.get('reason'));

    if (!expenseId) return { ok: false, error: 'Missing expense id.' };
    if (
      action !== 'approve'
      && action !== 'reject'
      && action !== 'request_details'
    ) {
      return { ok: false, error: 'Invalid action.' };
    }
    if ((action === 'reject' || action === 'request_details') && !reason) {
      return {
        ok: false,
        error:
          action === 'reject'
            ? 'Rejection requires a reason.'
            : 'Add a note describing what details you need.',
        field: 'reason',
      };
    }

    const supabase = await createClient();

    // Log the decision first so the audit row exists even if the UPDATE
    // gets rolled back by a constraint failure downstream.
    const { error: logErr } = await supabase
      .from('expense_approval_log')
      .insert({
        chain_id: session.chainId,
        expense_id: expenseId,
        action,
        reason: reason || null,
        acted_by: userId,
      });

    if (logErr) {
      console.error('[chain-owner] expense log insert failed', {
        code: logErr.code,
      });
      return { ok: false, error: 'Could not log decision.' };
    }

    // Approve -> set expenses.status='approved' + approved_by.
    // Reject -> keep pending but the audit row reflects rejection so
    //           accountant resubmits with corrections.
    if (action === 'approve') {
      const { error: updErr } = await supabase
        .from('expenses')
        .update({
          status: 'approved',
          approved_by: userId,
        })
        .eq('id', expenseId)
        .eq('chain_id', session.chainId);

      if (updErr) {
        console.error('[chain-owner] expense approve update failed', {
          code: updErr.code,
        });
        return { ok: false, error: 'Could not approve expense.' };
      }
    }

    revalidatePath('/chain-owner/expenses');
    revalidatePath('/chain-owner/dashboard');

    const friendly =
      action === 'approve'
        ? 'Expense approved.'
        : action === 'reject'
          ? 'Expense rejected.'
          : 'Details requested from accountant.';
    return { ok: true, message: friendly };
  } catch (err) {
    if (isRedirect(err)) throw err;
    console.error('[chain-owner] recordExpenseDecision threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return { ok: false, error: 'Unexpected error.' };
  }
}
