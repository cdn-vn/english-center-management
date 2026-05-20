'use client';

/**
 * Stage <select> + Move button used on the lead detail page. Keyboard-
 * accessible alternative to the kanban drag interaction (per ui-ux-pro-max
 * accessibility rule `gesture-alternative`).
 *
 * Issue: #20
 */

import { useState, useTransition } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { moveLeadStage } from '@/lib/actions/sales-consultant/leads';
import {
  LEAD_DRAGGABLE_STAGES,
  LEAD_STAGE_LABEL,
} from '@/lib/data/sales-consultant/types';
import type { LeadStage } from '@/lib/types/database';

export function MoveStageForm({
  leadId,
  current,
}: {
  leadId: string;
  current: LeadStage;
}) {
  const [value, setValue] = useState<LeadStage>(current);
  const [pending, start] = useTransition();

  function onSubmit(formData: FormData) {
    start(async () => {
      const res = await moveLeadStage(formData);
      if (res.ok) toast.success(res.message ?? 'Stage updated.');
      else toast.error(res.error);
    });
  }

  return (
    <form action={onSubmit} className="space-y-2">
      <input type="hidden" name="lead_id" value={leadId} />
      <Label htmlFor={`stage-${leadId}`}>Move to stage</Label>
      <div className="flex gap-2">
        <select
          id={`stage-${leadId}`}
          name="to_stage"
          value={value}
          onChange={(ev) => setValue(ev.target.value as LeadStage)}
          className="h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          {LEAD_DRAGGABLE_STAGES.map((stage) => (
            <option key={stage} value={stage}>
              {LEAD_STAGE_LABEL[stage]}
            </option>
          ))}
        </select>
        <Button
          type="submit"
          size="sm"
          disabled={pending || value === current}
        >
          {pending ? 'Moving…' : 'Move'}
        </Button>
      </div>
    </form>
  );
}
