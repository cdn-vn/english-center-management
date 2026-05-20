'use server';

/**
 * Sales-consultant enrollment-contract action (US-SC.2).
 *
 * Creates an `enrollments` row with sales_consultant_id = caller. The 05
 * + 14 finance triggers do the rest:
 *   - calc_initial_commission (14) creates the commission row with
 *     rate / claw_back_threshold / commission_rule_id / commission_rule_version
 *     snapshotted from the latest active commission_rules entry.
 *   - update_enrollment_payment_status updates payment_status as payments
 *     are posted.
 *   - unlock_commission_on_full_payment flips 'pending' -> 'payable' on
 *     full collection.
 *
 * The action also patches the originating lead (if `lead_id` provided) so
 * its stage becomes 'enrolled' and enrollment_id is filled.
 *
 * Server-side defences:
 *   - student_id, class_id MUST belong to caller's branch
 *   - tuition_amount must be > 0
 *   - non_refundable_acknowledged MUST be true
 *   - sales_consultant_id always sourced from session, NEVER from form
 *
 * Issue: #20
 */

import { revalidatePath } from 'next/cache';

import { requireRole } from '@/lib/auth/require-role';
import { createClient } from '@/lib/supabase/server';
import {
  ActionResult,
  isRedirect,
  parseInteger,
  parseString,
} from '@/lib/actions/shared';
import type {
  EnrollmentInsert,
  Json,
  LeadRow,
} from '@/lib/types/database';

const MIN_TUITION = 1;
const MAX_TUITION = 10_000_000_000;

function parsePaymentTermsFromForm(formData: FormData): Json {
  // Form passes a JSON string. Default to one-shot 100% upfront.
  const raw = parseString(formData.get('payment_terms'));
  if (!raw) return [{ pct: 100, due_offset_days: 0 }] as unknown as Json;
  try {
    const parsed = JSON.parse(raw);
    return parsed as Json;
  } catch {
    return [{ pct: 100, due_offset_days: 0 }] as unknown as Json;
  }
}

export async function createEnrollmentFromLead(
  formData: FormData,
): Promise<ActionResult> {
  try {
    const { userId, session } = await requireRole('sales_consultant');
    if (!session.branchId) {
      return { ok: false, error: 'Branch not assigned to your account.' };
    }

    const studentId = parseString(formData.get('student_id'));
    const classId = parseString(formData.get('class_id'));
    const tuition = parseInteger(formData.get('tuition_amount'));
    const leadId = parseString(formData.get('lead_id'));
    const acknowledged = parseString(formData.get('non_refundable_ack')) === 'on'
      || parseString(formData.get('non_refundable_ack')) === 'true';
    const startDate = parseString(formData.get('start_date'));

    if (!studentId) {
      return { ok: false, error: 'Choose a student.', field: 'student_id' };
    }
    if (!classId) {
      return { ok: false, error: 'Choose a class.', field: 'class_id' };
    }
    if (!tuition || tuition < MIN_TUITION || tuition > MAX_TUITION) {
      return {
        ok: false,
        error: 'Tuition must be a positive VND amount.',
        field: 'tuition_amount',
      };
    }
    if (!acknowledged) {
      return {
        ok: false,
        error:
          'You must acknowledge the non-refundable tuition policy before signing.',
        field: 'non_refundable_ack',
      };
    }
    if (startDate && !/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
      return {
        ok: false,
        error: 'Start date must be YYYY-MM-DD.',
        field: 'start_date',
      };
    }

    const supabase = await createClient();

    // Verify student belongs to branch — defence-in-depth on top of RLS.
    const [studentRes, classRes] = await Promise.all([
      supabase
        .from('students')
        .select('id, branch_id')
        .eq('id', studentId)
        .maybeSingle(),
      supabase
        .from('classes')
        .select('id, branch_id, capacity, status')
        .eq('id', classId)
        .maybeSingle(),
    ]);
    if (studentRes.error) {
      console.error(
        '[sales-consultant] createEnrollmentFromLead student lookup failed',
        { code: studentRes.error.code },
      );
      return { ok: false, error: 'Could not verify student.', field: 'student_id' };
    }
    if (classRes.error) {
      console.error(
        '[sales-consultant] createEnrollmentFromLead class lookup failed',
        { code: classRes.error.code },
      );
      return { ok: false, error: 'Could not verify class.', field: 'class_id' };
    }
    const student = studentRes.data;
    const klass = classRes.data;
    if (!student) {
      return { ok: false, error: 'Student not found.', field: 'student_id' };
    }
    if (student.branch_id !== session.branchId) {
      return {
        ok: false,
        error: 'Student is not in your branch.',
        field: 'student_id',
      };
    }
    if (!klass) {
      return { ok: false, error: 'Class not found.', field: 'class_id' };
    }
    if (klass.branch_id !== session.branchId) {
      return {
        ok: false,
        error: 'Class is not in your branch.',
        field: 'class_id',
      };
    }
    if (klass.status === 'completed' || klass.status === 'cancelled') {
      return {
        ok: false,
        error: 'Class is not enrolling.',
        field: 'class_id',
      };
    }

    // Capacity check — count non-dropped enrollments.
    const { count: enrolledCount } = await supabase
      .from('enrollments')
      .select('id', { count: 'exact', head: true })
      .eq('class_id', classId)
      .neq('status', 'dropped');
    if ((enrolledCount ?? 0) >= klass.capacity) {
      return {
        ok: false,
        error: 'Class is at capacity.',
        field: 'class_id',
      };
    }

    // Duplicate-active-enrollment guard (DB has a unique partial index,
    // but surface the message cleanly).
    const { data: existing } = await supabase
      .from('enrollments')
      .select('id, status')
      .eq('student_id', studentId)
      .eq('class_id', classId)
      .neq('status', 'dropped')
      .maybeSingle();
    if (existing) {
      return {
        ok: false,
        error: 'Student is already enrolled in this class.',
        field: 'student_id',
      };
    }

    const insert: EnrollmentInsert = {
      chain_id: session.chainId,
      branch_id: session.branchId,
      student_id: studentId,
      class_id: classId,
      sales_consultant_id: userId,
      tuition_amount: tuition,
      payment_terms: parsePaymentTermsFromForm(formData),
      non_refundable_acknowledged: true,
      status: 'active',
      payment_status: 'unpaid',
    };

    const { data: created, error: insertErr } = await supabase
      .from('enrollments')
      .insert(insert)
      .select('id')
      .single();
    if (insertErr || !created) {
      console.error(
        '[sales-consultant] createEnrollmentFromLead insert failed',
        { code: insertErr?.code },
      );
      return { ok: false, error: 'Could not create enrollment.' };
    }

    // If the originating lead is provided + owned + in a signed-or-prior
    // state, flip it to 'enrolled' and stash enrollment_id.
    if (leadId) {
      const { data: leadRow } = await supabase
        .from('leads')
        .select('id, consultant_id, stage')
        .eq('id', leadId)
        .eq('consultant_id', userId)
        .maybeSingle();
      const stage = (leadRow as LeadRow | null)?.stage;
      if (leadRow && stage && stage !== 'enrolled' && stage !== 'dropped') {
        const { error: leadErr } = await supabase
          .from('leads')
          .update({
            stage: 'enrolled',
            enrollment_id: created.id,
          })
          .eq('id', leadId)
          .eq('consultant_id', userId);
        if (leadErr) {
          console.error(
            '[sales-consultant] lead-flip-to-enrolled failed',
            { code: leadErr.code },
          );
        }
      }
    }

    revalidatePath('/sales-consultant/leads');
    revalidatePath('/sales-consultant/commissions');
    revalidatePath('/sales-consultant/dashboard');
    return {
      ok: true,
      message:
        'Enrollment created. Commission has been calculated and is pending full payment.',
    };
  } catch (err) {
    if (isRedirect(err)) throw err;
    console.error('[sales-consultant] createEnrollmentFromLead threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return { ok: false, error: 'Unexpected error creating enrollment.' };
  }
}
