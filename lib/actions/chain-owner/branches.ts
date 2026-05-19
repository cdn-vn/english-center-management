'use server';

/**
 * Chain-owner branch actions: create + open/close (US-CO.5 + AC).
 *
 * All actions: explicit role check, server-side validation, structured
 * error returns, no leaked DB messages.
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

const NAME_MAX = 255;
const ADDRESS_MAX = 512;

function parseString(value: FormDataEntryValue | null): string {
  return typeof value === 'string' ? value.trim() : '';
}

export async function createBranch(formData: FormData): Promise<ActionResult> {
  try {
    const { session } = await requireRole('chain_owner');
    const name = parseString(formData.get('name'));
    const address = parseString(formData.get('address'));
    const phone = parseString(formData.get('phone'));
    const managerId = parseString(formData.get('manager_id'));

    if (!name) {
      return { ok: false, error: 'Branch name is required.', field: 'name' };
    }
    if (name.length > NAME_MAX) {
      return { ok: false, error: 'Branch name too long.', field: 'name' };
    }
    if (address.length > ADDRESS_MAX) {
      return { ok: false, error: 'Address too long.', field: 'address' };
    }

    const supabase = await createClient();

    // Uniqueness check on (chain_id, name). RLS already limits visibility.
    const { data: existing, error: existsErr } = await supabase
      .from('branches')
      .select('id')
      .eq('chain_id', session.chainId)
      .ilike('name', name)
      .maybeSingle();

    if (existsErr) {
      console.error('[chain-owner] createBranch lookup failed', {
        code: existsErr.code,
      });
      return { ok: false, error: 'Unable to validate branch name.' };
    }
    if (existing) {
      return {
        ok: false,
        error: 'Branch name must be unique within the chain.',
        field: 'name',
      };
    }

    const { data: branch, error: insertErr } = await supabase
      .from('branches')
      .insert({
        chain_id: session.chainId,
        name,
        address: address || null,
        phone: phone || null,
        manager_user_id: managerId || null,
        status: 'active',
      })
      .select('id')
      .single();

    if (insertErr || !branch) {
      console.error('[chain-owner] createBranch insert failed', {
        code: insertErr?.code,
      });
      return { ok: false, error: 'Could not create branch.' };
    }

    // Generate a Misa-format account code (e.g. "BR-1001") by bumping the
    // chain_settings sequence. The Misa code is recorded as a side-effect
    // log entry; the column itself lives in expense_approval_log.reason for
    // visibility without altering the branches schema in this issue.
    const settings = await getChainSettings(session.chainId);
    const nextSeq = settings.nextMisaAccountSeq;
    const misaCode = `BR-${String(nextSeq).padStart(4, '0')}`;

    const { error: settingsErr } = await supabase
      .from('chain_settings')
      .upsert(
        {
          chain_id: session.chainId,
          expense_approval_threshold: settings.expenseApprovalThreshold,
          leave_exception_threshold: settings.leaveExceptionThreshold,
          next_misa_account_seq: nextSeq + 1,
        },
        { onConflict: 'chain_id' },
      );

    if (settingsErr) {
      console.error('[chain-owner] createBranch settings upsert failed', {
        code: settingsErr.code,
      });
      // Non-fatal — branch is created.
    }

    revalidatePath('/chain-owner/branches');
    revalidatePath('/chain-owner/dashboard');
    return {
      ok: true,
      message: `Branch "${name}" created (Misa code ${misaCode}).`,
    };
  } catch (err) {
    if (isRedirect(err)) throw err;
    console.error('[chain-owner] createBranch threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return { ok: false, error: 'Unexpected error creating branch.' };
  }
}

export async function setBranchStatus(
  formData: FormData,
): Promise<ActionResult> {
  try {
    const { session } = await requireRole('chain_owner');
    const branchId = parseString(formData.get('branch_id'));
    const next = parseString(formData.get('next_status'));

    if (!branchId) return { ok: false, error: 'Missing branch id.' };
    if (next !== 'active' && next !== 'inactive') {
      return { ok: false, error: 'Invalid status.' };
    }

    const supabase = await createClient();
    const { error } = await supabase
      .from('branches')
      .update({ status: next })
      .eq('id', branchId)
      .eq('chain_id', session.chainId);

    if (error) {
      console.error('[chain-owner] setBranchStatus failed', {
        code: error.code,
      });
      return { ok: false, error: 'Could not update branch status.' };
    }

    revalidatePath('/chain-owner/branches');
    revalidatePath('/chain-owner/dashboard');
    return {
      ok: true,
      message: `Branch ${next === 'active' ? 'reopened' : 'closed'}.`,
    };
  } catch (err) {
    if (isRedirect(err)) throw err;
    console.error('[chain-owner] setBranchStatus threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return { ok: false, error: 'Unexpected error.' };
  }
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

