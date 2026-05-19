'use server';

/**
 * Chain-owner commission-rule actions (US-CO.2 + AC).
 *
 * Create, edit, delete versioned commission rules. Range validation
 * (0–50 %) is enforced both client- and server-side; the DB also has a
 * CHECK constraint as a final safety net.
 *
 * Issue: #18
 */

import { revalidatePath } from 'next/cache';

import { requireRole } from '@/lib/auth/require-role';
import { createClient } from '@/lib/supabase/server';
import type { UserRole } from '@/lib/types/database';

export type ActionResult =
  | { ok: true; message?: string }
  | { ok: false; error: string; field?: string };

const ELIGIBLE_ROLES: UserRole[] = [
  'sales_consultant',
  'teacher',
  'branch_manager',
];

function parseString(value: FormDataEntryValue | null): string {
  return typeof value === 'string' ? value.trim() : '';
}

function parseFloatOr(value: string, fallback: number | null = null) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function parseIntOr(value: string, fallback: number | null = null) {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) ? n : fallback;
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

export async function createCommissionRule(
  formData: FormData,
): Promise<ActionResult> {
  try {
    const { userId, session } = await requireRole('chain_owner');

    const role = parseString(formData.get('role')) as UserRole;
    const rate = parseFloatOr(parseString(formData.get('rate')));
    const clawBackSessions = parseIntOr(
      parseString(formData.get('claw_back_sessions')),
      4,
    );
    const effectiveFrom = parseString(formData.get('effective_from'));
    const notes = parseString(formData.get('notes'));
    const retroOverride =
      parseString(formData.get('is_retro_override')) === 'on';
    const overrideReason = parseString(formData.get('override_reason'));

    if (!ELIGIBLE_ROLES.includes(role)) {
      return { ok: false, error: 'Pick a role.', field: 'role' };
    }
    if (rate === null || rate < 0 || rate > 50) {
      return {
        ok: false,
        error: 'Commission percentage must be 0–50%.',
        field: 'rate',
      };
    }
    if (clawBackSessions === null || clawBackSessions <= 0) {
      return {
        ok: false,
        error: 'Claw-back sessions must be a positive integer.',
        field: 'claw_back_sessions',
      };
    }
    if (!effectiveFrom) {
      return {
        ok: false,
        error: 'Effective date is required.',
        field: 'effective_from',
      };
    }
    if (retroOverride && !overrideReason) {
      return {
        ok: false,
        error: 'Retro override requires a reason.',
        field: 'override_reason',
      };
    }

    const supabase = await createClient();

    // Determine the next version number for (chain_id, role).
    const { data: latest } = await supabase
      .from('commission_rules')
      .select('version')
      .eq('chain_id', session.chainId)
      .eq('role', role)
      .order('version', { ascending: false })
      .limit(1)
      .maybeSingle();

    const nextVersion = (latest?.version ?? 0) + 1;

    const { error } = await supabase.from('commission_rules').insert({
      chain_id: session.chainId,
      role,
      rate,
      claw_back_sessions: clawBackSessions,
      notes: notes || null,
      effective_from: effectiveFrom,
      is_retro_override: retroOverride,
      override_reason: retroOverride ? overrideReason : null,
      version: nextVersion,
      created_by: userId,
    });

    if (error) {
      console.error('[chain-owner] createCommissionRule failed', {
        code: error.code,
      });
      return { ok: false, error: 'Could not save commission rule.' };
    }

    revalidatePath('/chain-owner/commission-rules');
    return {
      ok: true,
      message: `Rule v${nextVersion} for ${role} saved — effective ${effectiveFrom}.`,
    };
  } catch (err) {
    if (isRedirect(err)) throw err;
    console.error('[chain-owner] createCommissionRule threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return { ok: false, error: 'Unexpected error.' };
  }
}

export async function updateCommissionRule(
  formData: FormData,
): Promise<ActionResult> {
  try {
    const { session } = await requireRole('chain_owner');
    const id = parseString(formData.get('id'));
    const rate = parseFloatOr(parseString(formData.get('rate')));
    const clawBackSessions = parseIntOr(
      parseString(formData.get('claw_back_sessions')),
    );
    const notes = parseString(formData.get('notes'));

    if (!id) return { ok: false, error: 'Missing rule id.' };
    if (rate === null || rate < 0 || rate > 50) {
      return {
        ok: false,
        error: 'Commission percentage must be 0–50%.',
        field: 'rate',
      };
    }
    if (clawBackSessions === null || clawBackSessions <= 0) {
      return {
        ok: false,
        error: 'Claw-back sessions must be positive.',
        field: 'claw_back_sessions',
      };
    }

    const supabase = await createClient();
    const { error } = await supabase
      .from('commission_rules')
      .update({
        rate,
        claw_back_sessions: clawBackSessions,
        notes: notes || null,
      })
      .eq('id', id)
      .eq('chain_id', session.chainId);

    if (error) {
      console.error('[chain-owner] updateCommissionRule failed', {
        code: error.code,
      });
      return { ok: false, error: 'Could not update commission rule.' };
    }

    revalidatePath('/chain-owner/commission-rules');
    return { ok: true, message: 'Commission rule updated.' };
  } catch (err) {
    if (isRedirect(err)) throw err;
    console.error('[chain-owner] updateCommissionRule threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return { ok: false, error: 'Unexpected error.' };
  }
}

export async function deleteCommissionRule(
  formData: FormData,
): Promise<ActionResult> {
  try {
    const { session } = await requireRole('chain_owner');
    const id = parseString(formData.get('id'));
    if (!id) return { ok: false, error: 'Missing rule id.' };

    const supabase = await createClient();
    const { error } = await supabase
      .from('commission_rules')
      .delete()
      .eq('id', id)
      .eq('chain_id', session.chainId);

    if (error) {
      console.error('[chain-owner] deleteCommissionRule failed', {
        code: error.code,
      });
      return { ok: false, error: 'Could not delete rule.' };
    }

    revalidatePath('/chain-owner/commission-rules');
    return { ok: true, message: 'Commission rule deleted.' };
  } catch (err) {
    if (isRedirect(err)) throw err;
    console.error('[chain-owner] deleteCommissionRule threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return { ok: false, error: 'Unexpected error.' };
  }
}
