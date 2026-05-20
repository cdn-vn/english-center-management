'use server';

/**
 * Accountant — payment logging + 24h void (US-A.1).
 *
 *   - logPayment   record a tuition payment; duplicate-warn within 7 days
 *   - voidPayment  flip status to 'refunded' (only within 24h of created_at)
 *
 * The 24h lock is enforced server-side (Node) — NEVER the client clock — so
 * timezone drift on the browser side can't bypass the rule.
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
import { VOID_WINDOW_MS } from '@/lib/constants/finance';
import { findDuplicatePayments } from '@/lib/data/accountant/payments';
import type {
  PaymentInsert,
  PaymentMethod,
} from '@/lib/types/database';

const MIN_AMOUNT = 1;
const MAX_AMOUNT = 10_000_000_000;
const VALID_METHODS: PaymentMethod[] = [
  'cash',
  'bank_transfer',
  'ewallet',
  'credit',
];

function parseMethod(value: string): PaymentMethod | null {
  return (VALID_METHODS as string[]).includes(value)
    ? (value as PaymentMethod)
    : null;
}

export async function logPayment(formData: FormData): Promise<ActionResult> {
  try {
    const { userId, session } = await requireRole('accountant');

    const enrollmentId = parseString(formData.get('enrollment_id'));
    const amount = parseInteger(formData.get('amount'));
    const method = parseMethod(parseString(formData.get('payment_method')));
    const paymentDate = parseString(formData.get('payment_date'));
    const confirmDuplicate =
      parseString(formData.get('confirm_duplicate')) === 'true'
      || parseString(formData.get('confirm_duplicate')) === 'on';

    if (!enrollmentId) {
      return { ok: false, error: 'Choose an enrollment.', field: 'enrollment_id' };
    }
    if (!amount || amount < MIN_AMOUNT || amount > MAX_AMOUNT) {
      return {
        ok: false,
        error: 'Amount must be a positive VND value.',
        field: 'amount',
      };
    }
    if (!method) {
      return {
        ok: false,
        error: 'Pick a valid payment method.',
        field: 'payment_method',
      };
    }
    if (!paymentDate || !/^\d{4}-\d{2}-\d{2}$/.test(paymentDate)) {
      return {
        ok: false,
        error: 'Payment date must be YYYY-MM-DD.',
        field: 'payment_date',
      };
    }

    const supabase = await createClient();

    // Verify enrollment belongs to caller's chain (defence on top of RLS).
    const { data: enr } = await supabase
      .from('enrollments')
      .select('id, branch_id, chain_id')
      .eq('id', enrollmentId)
      .maybeSingle();
    if (!enr) {
      return {
        ok: false,
        error: 'Enrollment not found.',
        field: 'enrollment_id',
      };
    }
    if (enr.chain_id !== session.chainId) {
      return {
        ok: false,
        error: 'Enrollment is outside your chain.',
        field: 'enrollment_id',
      };
    }

    // Duplicate detection — block unless user confirms.
    const duplicates = await findDuplicatePayments(
      enrollmentId,
      amount,
      paymentDate,
    );
    if (duplicates.length > 0 && !confirmDuplicate) {
      const first = duplicates[0]!;
      return {
        ok: false,
        error: `A matching payment was logged on ${first.payment_date}. Set "confirm_duplicate" to log anyway.`,
        field: 'confirm_duplicate',
      };
    }

    const insert: PaymentInsert = {
      chain_id: session.chainId,
      branch_id: enr.branch_id,
      enrollment_id: enrollmentId,
      amount,
      payment_method: method,
      payment_date: paymentDate,
      recorded_by: userId,
      status: 'completed',
    };

    const { data: created, error: insErr } = await supabase
      .from('payments')
      .insert(insert)
      .select('id')
      .single();
    if (insErr || !created) {
      console.error('[accountant] logPayment insert failed', {
        code: insErr?.code,
      });
      return { ok: false, error: 'Could not record payment.' };
    }

    await supabase.from('audit_logs').insert({
      chain_id: session.chainId,
      table_name: 'payments',
      action: 'INSERT',
      new_data: { payment_id: created.id, amount, enrollment_id: enrollmentId },
      user_id: userId,
    });

    revalidatePath('/accountant/payments');
    revalidatePath('/accountant/dashboard');
    revalidatePath('/accountant/commissions');
    return {
      ok: true,
      message: 'Payment recorded. Enrollment status updated automatically.',
    };
  } catch (err) {
    if (isRedirect(err)) throw err;
    console.error('[accountant] logPayment threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return { ok: false, error: 'Unexpected error recording payment.' };
  }
}

export async function voidPayment(formData: FormData): Promise<ActionResult> {
  try {
    const { userId, session } = await requireRole('accountant');
    const paymentId = parseString(formData.get('payment_id'));
    if (!paymentId) return { ok: false, error: 'Missing payment id.' };

    const supabase = await createClient();
    // Use server-side time comparison — NOT client clock. Filter the UPDATE
    // so it only succeeds inside the 24h lock window.
    const { data: row } = await supabase
      .from('payments')
      .select('id, chain_id, status, created_at')
      .eq('id', paymentId)
      .maybeSingle();
    if (!row) return { ok: false, error: 'Payment not found.' };
    if (row.chain_id !== session.chainId) {
      return { ok: false, error: 'Payment is outside your chain.' };
    }
    if (row.status === 'refunded') {
      return { ok: false, error: 'Payment is already voided.' };
    }

    const createdMs = new Date(row.created_at).getTime();
    // Fast-fail using server clock for a clear error message; the UPDATE
    // below does the authoritative enforcement via the WHERE clause.
    if (
      Number.isFinite(createdMs)
      && Date.now() - createdMs > VOID_WINDOW_MS * 2
    ) {
      return {
        ok: false,
        error: '24-hour edit window expired. Contact your chain owner.',
      };
    }

    // Cutoff computed from server (Node) clock — sufficient because trusted
    // infra; revisit with a Postgres RPC if drift becomes a concern.
    const cutoff = new Date(Date.now() - VOID_WINDOW_MS).toISOString();
    const { data: updated, error: updErr } = await supabase
      .from('payments')
      .update({ status: 'refunded' })
      .eq('id', paymentId)
      .gte('created_at', cutoff)
      .select('id')
      .maybeSingle();
    if (updErr) {
      console.error('[accountant] voidPayment update failed', {
        code: updErr.code,
      });
      return { ok: false, error: 'Could not void payment.' };
    }
    if (!updated) {
      return {
        ok: false,
        error: '24-hour edit window expired. Contact your chain owner.',
      };
    }

    await supabase.from('audit_logs').insert({
      chain_id: session.chainId,
      table_name: 'payments',
      action: 'UPDATE',
      new_data: { payment_id: paymentId, status: 'refunded' },
      user_id: userId,
    });

    revalidatePath('/accountant/payments');
    revalidatePath(`/accountant/payments/${paymentId}`);
    revalidatePath('/accountant/dashboard');
    return { ok: true, message: 'Payment voided.' };
  } catch (err) {
    if (isRedirect(err)) throw err;
    console.error('[accountant] voidPayment threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return { ok: false, error: 'Unexpected error voiding payment.' };
  }
}
