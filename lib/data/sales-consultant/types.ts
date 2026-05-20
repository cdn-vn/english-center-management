/**
 * Shared sales-consultant DTOs used by data fetchers and pages.
 *
 * NOTE: This module is intentionally NOT marked `server-only` — the kanban
 * client component imports `LEAD_DRAGGABLE_STAGES` / `LEAD_STAGE_LABEL`. The
 * file contains pure constants + DTO shapes + one safe-parse helper, with no
 * server-side secrets.
 *
 * Issue: #20
 */

import type {
  CommissionAppealStatus,
  CommissionStatus,
  CurriculumType,
  LeadInteractionEntry,
  LeadSource,
  LeadStage,
} from '@/lib/types/database';

export const LEAD_STAGE_ORDER: LeadStage[] = [
  'cold',
  'demo_scheduled',
  'demo_done',
  'interested',
  'contract_signed',
  'enrolled',
  'dropped',
];

/** Stages that consultant can move a card TO via the kanban (no jumping to
 * 'enrolled' — that's set by the enrollment flow). */
export const LEAD_DRAGGABLE_STAGES: LeadStage[] = [
  'cold',
  'demo_scheduled',
  'demo_done',
  'interested',
  'contract_signed',
  'dropped',
];

export const LEAD_STAGE_LABEL: Record<LeadStage, string> = {
  cold: 'Cold',
  demo_scheduled: 'Demo scheduled',
  demo_done: 'Demo done',
  interested: 'Interested',
  contract_signed: 'Contract signed',
  enrolled: 'Enrolled',
  dropped: 'Dropped',
};

export const LEAD_STAGE_TONE: Record<
  LeadStage,
  'neutral' | 'info' | 'positive' | 'warning' | 'danger'
> = {
  cold: 'neutral',
  demo_scheduled: 'info',
  demo_done: 'info',
  interested: 'warning',
  contract_signed: 'positive',
  enrolled: 'positive',
  dropped: 'danger',
};

export const LEAD_SOURCE_LABEL: Record<LeadSource, string> = {
  referral: 'Referral',
  walk_in: 'Walk-in',
  online: 'Online',
  other: 'Other',
};

export const COMMISSION_STATUS_LABEL: Record<CommissionStatus, string> = {
  pending: 'Pending',
  payable: 'Payable',
  paid: 'Paid',
  clawed_back: 'Clawed back',
  disputed: 'Disputed',
};

export const APPEAL_STATUS_LABEL: Record<CommissionAppealStatus, string> = {
  open: 'Open',
  upheld: 'Upheld',
  rejected: 'Rejected',
};

export interface LeadCard {
  id: string;
  prospect_name: string;
  phone: string | null;
  email: string | null;
  source: LeadSource;
  interested_curriculum: CurriculumType | null;
  stage: LeadStage;
  last_interaction_at: string | null;
  next_follow_up: string | null;
  is_stale_30d: boolean;
}

export interface LeadDetail extends LeadCard {
  interactions: LeadInteractionEntry[];
  enrollment_id: string | null;
  dropped_reason: string | null;
  created_at: string;
}

export interface ConsultantKpis {
  leadsByStage: Record<LeadStage, number>;
  pendingCommissionTotal: number;
  payableCommissionTotal: number;
  paidMtdTotal: number;
  clawedBackTotal: number;
  recentClawBacks: Array<{
    commission_id: string;
    student_name: string;
    class_name: string;
    amount: number;
    sessions_attended: number;
    claw_back_threshold: number;
    claw_back_date: string;
  }>;
}

export interface CommissionRowDto {
  id: string;
  enrollment_id: string;
  student_name: string;
  class_name: string;
  earned_amount: number;
  paid_amount: number;
  status: CommissionStatus;
  claw_back: boolean;
  rate: number;
  rule_version: number | null;
  created_at: string;
  // Pending tooltip data — % collected of total tuition.
  amount_paid_collected: number;
  tuition_amount: number;
}

export interface UpsellCandidate {
  student_id: string;
  full_name: string;
  enrollment_id: string;
  class_id: string;
  class_name: string;
  attendance_pct: number;
  remaining_credits: number;
  has_private_lesson: boolean;
  last_contact_at: string | null;
}

export interface AppealRowDto {
  id: string;
  commission_id: string;
  reason: string;
  status: CommissionAppealStatus;
  decision_at: string | null;
  decision_reason: string | null;
  created_at: string;
}

/**
 * Reads an interactions JSONB blob safely.
 */
export function readInteractions(raw: unknown): LeadInteractionEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: LeadInteractionEntry[] = [];
  for (const entry of raw) {
    if (entry === null || typeof entry !== 'object') continue;
    const item = entry as Record<string, unknown>;
    const date = typeof item.date === 'string' ? item.date : null;
    const type = typeof item.type === 'string' ? item.type : null;
    const notes = typeof item.notes === 'string' ? item.notes : '';
    const next =
      typeof item.next_follow_up === 'string' ? item.next_follow_up : null;
    if (!date || !type) continue;
    if (
      type !== 'call'
      && type !== 'demo'
      && type !== 'meeting'
      && type !== 'contract'
      && type !== 'note'
    ) {
      continue;
    }
    out.push({ date, type, notes, next_follow_up: next });
  }
  return out;
}
