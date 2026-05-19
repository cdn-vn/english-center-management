'use server';

/**
 * Chain-owner settings actions: expense approval threshold + teacher
 * leave-exception threshold (US-CO.3 / US-CO.4).
 *
 * Issue: #18
 */

import { revalidatePath } from 'next/cache';

import { requireRole } from '@/lib/auth/require-role';
import { createClient } from '@/lib/supabase/server';
import { getChainSettings } from '@/lib/data/chain-owner/settings';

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

export async function updateExpenseThreshold(
  formData: FormData,
): Promise<ActionResult> {
  try {
    const { session } = await requireRole('chain_owner');
    const raw = parseString(formData.get('expense_approval_threshold'));
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 0) {
      return {
        ok: false,
        error: 'Threshold must be a non-negative number.',
        field: 'expense_approval_threshold',
      };
    }

    const current = await getChainSettings(session.chainId);
    const supabase = await createClient();
    const { error } = await supabase.from('chain_settings').upsert(
      {
        chain_id: session.chainId,
        expense_approval_threshold: Math.floor(n),
        leave_exception_threshold: current.leaveExceptionThreshold,
        next_misa_account_seq: current.nextMisaAccountSeq,
      },
      { onConflict: 'chain_id' },
    );

    if (error) {
      console.error('[chain-owner] updateExpenseThreshold failed', {
        code: error.code,
      });
      return { ok: false, error: 'Could not save threshold.' };
    }
    revalidatePath('/chain-owner/expenses');
    return { ok: true, message: 'Expense approval threshold updated.' };
  } catch (err) {
    if (isRedirect(err)) throw err;
    console.error('[chain-owner] updateExpenseThreshold threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return { ok: false, error: 'Unexpected error.' };
  }
}

export async function updateLeaveThreshold(
  formData: FormData,
): Promise<ActionResult> {
  try {
    const { session } = await requireRole('chain_owner');
    const raw = parseString(formData.get('leave_exception_threshold'));
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 0 || n > 100) {
      return {
        ok: false,
        error: 'Threshold must be 0–100.',
        field: 'leave_exception_threshold',
      };
    }

    const current = await getChainSettings(session.chainId);
    const supabase = await createClient();
    const { error } = await supabase.from('chain_settings').upsert(
      {
        chain_id: session.chainId,
        expense_approval_threshold: current.expenseApprovalThreshold,
        leave_exception_threshold: n,
        next_misa_account_seq: current.nextMisaAccountSeq,
      },
      { onConflict: 'chain_id' },
    );

    if (error) {
      console.error('[chain-owner] updateLeaveThreshold failed', {
        code: error.code,
      });
      return { ok: false, error: 'Could not save threshold.' };
    }
    revalidatePath('/chain-owner/teachers');
    return { ok: true, message: 'Leave-exception threshold updated.' };
  } catch (err) {
    if (isRedirect(err)) throw err;
    console.error('[chain-owner] updateLeaveThreshold threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return { ok: false, error: 'Unexpected error.' };
  }
}
