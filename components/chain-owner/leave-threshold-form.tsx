'use client';

/**
 * Inline form to set leave-exception absence-% threshold (US-CO.3).
 *
 * Issue: #18
 */

import { useTransition } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { updateLeaveThreshold } from '@/lib/actions/chain-owner/settings';

export function LeaveThresholdForm({
  currentThreshold,
}: {
  currentThreshold: number;
}) {
  const [pending, start] = useTransition();

  function onSubmit(formData: FormData) {
    start(async () => {
      const result = await updateLeaveThreshold(formData);
      if (result.ok) toast.success(result.message ?? 'Saved.');
      else toast.error(result.error);
    });
  }

  return (
    <form
      action={onSubmit}
      className="flex flex-wrap items-end gap-3 rounded-xl border border-border bg-card p-3"
    >
      <div>
        <Label
          htmlFor="leave_exception_threshold"
          className="text-[11px] uppercase tracking-wider text-muted-foreground"
        >
          Absence % threshold
        </Label>
        <Input
          id="leave_exception_threshold"
          name="leave_exception_threshold"
          type="number"
          step="0.5"
          min="0"
          max="100"
          defaultValue={currentThreshold}
          className="mt-1 w-28 tabular-nums"
        />
      </div>
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? 'Saving…' : 'Save threshold'}
      </Button>
    </form>
  );
}
