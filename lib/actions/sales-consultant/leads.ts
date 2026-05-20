'use server';

/**
 * Sales-consultant lead actions (US-SC.1).
 *
 *   - createLead          insert a new lead in own branch
 *   - logInteraction      append a typed entry to lead.interactions JSONB
 *   - moveLeadStage       update lead.stage with allowed-transition guard
 *
 * Every action re-checks the role and ownership server-side. Never trusts a
 * form-supplied consultant_id, branch_id, or chain_id — pulls them from the
 * session token.
 *
 * Issue: #20
 */

import { revalidatePath } from 'next/cache';

import { requireRole } from '@/lib/auth/require-role';
import { createClient } from '@/lib/supabase/server';
import {
  ActionResult,
  isRedirect,
  parseString,
} from '@/lib/actions/shared';
import { writeAuditLog } from '@/lib/actions/audit-log';
import type {
  CurriculumType,
  Json,
  LeadInsert,
  LeadInteractionEntry,
  LeadRow,
  LeadSource,
  LeadStage,
} from '@/lib/types/database';
import { readInteractions } from '@/lib/data/sales-consultant/types';

const NAME_MAX = 255;
const NOTES_MAX = 4000;
const PHONE_MAX = 40;
const EMAIL_MAX = 255;

const VALID_SOURCES: LeadSource[] = ['referral', 'walk_in', 'online', 'other'];
const VALID_CURRICULUM: CurriculumType[] = [
  'group',
  'private',
  'ielts',
  'business',
];
const VALID_INTERACTION_TYPES = new Set<LeadInteractionEntry['type']>([
  'call',
  'demo',
  'meeting',
  'contract',
  'note',
]);

const ALLOWED_TRANSITIONS: Record<LeadStage, LeadStage[]> = {
  cold: ['demo_scheduled', 'interested', 'dropped'],
  demo_scheduled: ['demo_done', 'dropped', 'cold'],
  demo_done: ['interested', 'contract_signed', 'dropped'],
  interested: ['contract_signed', 'demo_scheduled', 'dropped'],
  contract_signed: ['enrolled', 'dropped'],
  // 'enrolled' is a terminal state the enrollment flow assigns; the
  // consultant can however mark an enrolled student as dropped if their
  // contract is later cancelled (audit trail kept by the enrollment trigger).
  enrolled: ['dropped'],
  dropped: ['cold'],
};

function isValidStage(value: string): value is LeadStage {
  return (
    value === 'cold'
    || value === 'demo_scheduled'
    || value === 'demo_done'
    || value === 'interested'
    || value === 'contract_signed'
    || value === 'enrolled'
    || value === 'dropped'
  );
}

export async function createLead(formData: FormData): Promise<ActionResult> {
  try {
    const { userId, session } = await requireRole('sales_consultant');
    if (!session.branchId) {
      return { ok: false, error: 'Branch not assigned to your account.' };
    }

    const name = parseString(formData.get('prospect_name'));
    const phone = parseString(formData.get('phone'));
    const email = parseString(formData.get('email'));
    const sourceRaw = parseString(formData.get('source')) || 'other';
    const curriculumRaw = parseString(formData.get('interested_curriculum'));

    if (!name) {
      return {
        ok: false,
        error: 'Prospect name is required.',
        field: 'prospect_name',
      };
    }
    if (name.length > NAME_MAX) {
      return {
        ok: false,
        error: 'Prospect name too long.',
        field: 'prospect_name',
      };
    }
    if (phone && phone.length > PHONE_MAX) {
      return { ok: false, error: 'Phone too long.', field: 'phone' };
    }
    if (email && email.length > EMAIL_MAX) {
      return { ok: false, error: 'Email too long.', field: 'email' };
    }
    if (!VALID_SOURCES.includes(sourceRaw as LeadSource)) {
      return { ok: false, error: 'Invalid source.', field: 'source' };
    }
    if (
      curriculumRaw
      && !VALID_CURRICULUM.includes(curriculumRaw as CurriculumType)
    ) {
      return {
        ok: false,
        error: 'Invalid curriculum.',
        field: 'interested_curriculum',
      };
    }

    const supabase = await createClient();
    const insert: LeadInsert = {
      chain_id: session.chainId,
      branch_id: session.branchId,
      consultant_id: userId,
      prospect_name: name,
      phone: phone || null,
      email: email || null,
      source: sourceRaw as LeadSource,
      interested_curriculum: curriculumRaw
        ? (curriculumRaw as CurriculumType)
        : null,
      stage: 'cold',
      interactions: [] as unknown as Json,
      last_interaction_at: new Date().toISOString(),
    };
    const { data: created, error } = await supabase
      .from('leads')
      .insert(insert)
      .select('id')
      .single();
    if (error || !created) {
      console.error('[sales-consultant] createLead failed', {
        code: error?.code,
      });
      return { ok: false, error: 'Could not create lead.' };
    }

    await writeAuditLog({
      source: 'sales-consultant/createLead',
      chainId: session.chainId,
      userId,
      tableName: 'leads',
      action: 'INSERT',
      newData: {
        lead_id: created.id,
        prospect_name: name,
        source: sourceRaw,
        stage: 'cold',
      },
    });

    revalidatePath('/sales-consultant/leads');
    revalidatePath('/sales-consultant/dashboard');
    return { ok: true, message: `Lead "${name}" added.` };
  } catch (err) {
    if (isRedirect(err)) throw err;
    console.error('[sales-consultant] createLead threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return { ok: false, error: 'Unexpected error creating lead.' };
  }
}

export async function logInteraction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    const { userId, session } = await requireRole('sales_consultant');
    const leadId = parseString(formData.get('lead_id'));
    const typeRaw = parseString(formData.get('type'));
    const notes = parseString(formData.get('notes'));
    const nextFollowUp = parseString(formData.get('next_follow_up'));

    if (!leadId) {
      return { ok: false, error: 'Missing lead.', field: 'lead_id' };
    }
    if (!VALID_INTERACTION_TYPES.has(typeRaw as LeadInteractionEntry['type'])) {
      return { ok: false, error: 'Invalid interaction type.', field: 'type' };
    }
    if (notes.length > NOTES_MAX) {
      return { ok: false, error: 'Notes too long.', field: 'notes' };
    }
    if (nextFollowUp && !/^\d{4}-\d{2}-\d{2}$/.test(nextFollowUp)) {
      return {
        ok: false,
        error: 'Follow-up must be a YYYY-MM-DD date.',
        field: 'next_follow_up',
      };
    }

    const supabase = await createClient();
    // Reload + ownership check.
    const { data: row, error: lookupErr } = await supabase
      .from('leads')
      .select('id, consultant_id, interactions')
      .eq('id', leadId)
      .eq('consultant_id', userId)
      .maybeSingle();
    if (lookupErr || !row) {
      if (lookupErr) {
        console.error('[sales-consultant] logInteraction lookup failed', {
          code: lookupErr.code,
        });
      }
      return { ok: false, error: 'Lead not found.' };
    }

    const list = readInteractions((row as LeadRow).interactions);
    const entry: LeadInteractionEntry = {
      date: new Date().toISOString(),
      type: typeRaw as LeadInteractionEntry['type'],
      notes,
      next_follow_up: nextFollowUp || null,
    };
    list.push(entry);

    const { error: updErr } = await supabase
      .from('leads')
      .update({
        interactions: list as unknown as Json,
        last_interaction_at: entry.date,
      })
      .eq('id', leadId)
      .eq('consultant_id', userId);
    if (updErr) {
      console.error('[sales-consultant] logInteraction update failed', {
        code: updErr.code,
      });
      return { ok: false, error: 'Could not log interaction.' };
    }

    await writeAuditLog({
      source: 'sales-consultant/logInteraction',
      chainId: session.chainId,
      userId,
      tableName: 'leads',
      action: 'UPDATE',
      newData: {
        lead_id: leadId,
        interaction_type: entry.type,
        interaction_date: entry.date,
        next_follow_up: entry.next_follow_up,
      },
    });

    revalidatePath('/sales-consultant/leads');
    revalidatePath(`/sales-consultant/leads/${leadId}`);
    return { ok: true, message: 'Interaction logged.' };
  } catch (err) {
    if (isRedirect(err)) throw err;
    console.error('[sales-consultant] logInteraction threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return { ok: false, error: 'Unexpected error.' };
  }
}

export async function moveLeadStage(
  formData: FormData,
): Promise<ActionResult> {
  try {
    const { userId, session } = await requireRole('sales_consultant');
    const leadId = parseString(formData.get('lead_id'));
    const toRaw = parseString(formData.get('to_stage'));

    if (!leadId) return { ok: false, error: 'Missing lead.' };
    if (!isValidStage(toRaw)) {
      return { ok: false, error: 'Invalid stage.' };
    }

    const supabase = await createClient();
    const { data: row, error: lookupErr } = await supabase
      .from('leads')
      .select('id, stage, consultant_id')
      .eq('id', leadId)
      .eq('consultant_id', userId)
      .maybeSingle();
    if (lookupErr || !row) {
      return { ok: false, error: 'Lead not found.' };
    }
    const current = (row as LeadRow).stage;
    if (current === toRaw) {
      return { ok: true, message: 'No change.' };
    }
    const allowed = ALLOWED_TRANSITIONS[current] ?? [];
    if (!allowed.includes(toRaw)) {
      return {
        ok: false,
        error: `Cannot move from "${current}" to "${toRaw}".`,
      };
    }

    const { error: updErr } = await supabase
      .from('leads')
      .update({ stage: toRaw })
      .eq('id', leadId)
      .eq('consultant_id', userId);
    if (updErr) {
      console.error('[sales-consultant] moveLeadStage failed', {
        code: updErr.code,
      });
      return { ok: false, error: 'Could not move lead.' };
    }

    // Stage transitions are the load-bearing forensic record for
    // commission claw-back disputes (see code-review #25). DB triggers
    // do NOT cover the `leads` table — this is the only audit hop.
    await writeAuditLog({
      source: 'sales-consultant/moveLeadStage',
      chainId: session.chainId,
      userId,
      tableName: 'leads',
      action: 'UPDATE',
      oldData: { lead_id: leadId, stage: current },
      newData: { lead_id: leadId, stage: toRaw },
    });

    revalidatePath('/sales-consultant/leads');
    return { ok: true, message: `Moved to ${toRaw.replace('_', ' ')}.` };
  } catch (err) {
    if (isRedirect(err)) throw err;
    console.error('[sales-consultant] moveLeadStage threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return { ok: false, error: 'Unexpected error.' };
  }
}
