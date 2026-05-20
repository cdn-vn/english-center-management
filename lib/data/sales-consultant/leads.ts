/**
 * Sales-consultant lead pipeline data fetchers (US-SC.1).
 *
 * RLS guarantees that only the caller's own leads are returned, but every
 * query still explicitly filters by `consultant_id = userId` for
 * defence-in-depth.
 *
 * Issue: #20
 */
import 'server-only';

import { createClient } from '@/lib/supabase/server';
import type { LeadRow, LeadStage } from '@/lib/types/database';

import {
  LEAD_STAGE_ORDER,
  readInteractions,
  type LeadCard,
  type LeadDetail,
} from './types';

const STALE_DAYS = 30;
const MS_PER_DAY = 86_400_000;

function isStale(iso: string | null): boolean {
  if (!iso) return true;
  const ms = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(ms)) return false;
  return ms > STALE_DAYS * MS_PER_DAY;
}

function nextFollowUp(row: LeadRow): string | null {
  const list = readInteractions(row.interactions);
  if (list.length === 0) return null;
  // Find the most recent interaction with a next_follow_up date.
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const candidate = list[i]?.next_follow_up ?? null;
    if (candidate) return candidate;
  }
  return null;
}

function toCard(row: LeadRow): LeadCard {
  return {
    id: row.id,
    prospect_name: row.prospect_name,
    phone: row.phone,
    email: row.email,
    source: row.source,
    interested_curriculum: row.interested_curriculum,
    stage: row.stage,
    last_interaction_at: row.last_interaction_at,
    next_follow_up: nextFollowUp(row),
    is_stale_30d: isStale(row.last_interaction_at),
  };
}

export async function listLeadsForConsultant(
  consultantId: string,
): Promise<LeadCard[]> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('leads')
      .select('*')
      .eq('consultant_id', consultantId)
      .order('updated_at', { ascending: false });
    if (error) {
      console.error('[sales-consultant] listLeadsForConsultant failed', {
        code: error.code,
      });
      return [];
    }
    return (data ?? []).map((row) => toCard(row as LeadRow));
  } catch (err) {
    console.error('[sales-consultant] listLeadsForConsultant threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return [];
  }
}

export interface KanbanColumn {
  stage: LeadStage;
  cards: LeadCard[];
}

export async function getKanbanForConsultant(
  consultantId: string,
): Promise<KanbanColumn[]> {
  const leads = await listLeadsForConsultant(consultantId);
  const grouped: Record<LeadStage, LeadCard[]> = {
    cold: [],
    demo_scheduled: [],
    demo_done: [],
    interested: [],
    contract_signed: [],
    enrolled: [],
    dropped: [],
  };
  for (const lead of leads) grouped[lead.stage].push(lead);
  return LEAD_STAGE_ORDER.map((stage) => ({ stage, cards: grouped[stage] }));
}

export async function getLeadById(
  consultantId: string,
  leadId: string,
): Promise<LeadDetail | null> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('leads')
      .select('*')
      .eq('id', leadId)
      .eq('consultant_id', consultantId)
      .maybeSingle();
    if (error || !data) {
      if (error) {
        console.error('[sales-consultant] getLeadById failed', {
          code: error.code,
        });
      }
      return null;
    }
    const row = data as LeadRow;
    return {
      ...toCard(row),
      interactions: readInteractions(row.interactions),
      enrollment_id: row.enrollment_id,
      dropped_reason: row.dropped_reason,
      created_at: row.created_at,
    };
  } catch (err) {
    console.error('[sales-consultant] getLeadById threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return null;
  }
}
