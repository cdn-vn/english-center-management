/**
 * Stage badge used on lead cards. Pure presentational; uses LEAD_STAGE_TONE
 * so the kanban + tables share the same colour vocabulary.
 *
 * Issue: #20
 */

import type { LeadStage } from '@/lib/types/database';

import { cn } from '@/lib/utils';
import {
  LEAD_STAGE_LABEL,
  LEAD_STAGE_TONE,
} from '@/lib/data/sales-consultant/types';

const TONE_CLASS: Record<
  ReturnType<typeof toneFor>,
  string
> = {
  neutral:
    'bg-slate-100 text-slate-700 ring-slate-200 dark:bg-slate-900 dark:text-slate-200 dark:ring-slate-700',
  info: 'bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-950/30 dark:text-sky-200 dark:ring-sky-800',
  positive:
    'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-200 dark:ring-emerald-800',
  warning:
    'bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-950/30 dark:text-amber-200 dark:ring-amber-800',
  danger:
    'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-950/30 dark:text-rose-200 dark:ring-rose-800',
};

function toneFor(stage: LeadStage) {
  return LEAD_STAGE_TONE[stage];
}

export function LeadStageBadge({ stage }: { stage: LeadStage }) {
  const tone = toneFor(stage);
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset',
        TONE_CLASS[tone],
      )}
    >
      {LEAD_STAGE_LABEL[stage]}
    </span>
  );
}
