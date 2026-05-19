'use client';

/**
 * Inline form to update the chain-wide expense approval threshold
 * (US-CO.4).
 *
 * Issue: #18
 */

import { useTransition } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { updateExpenseThreshold } from '@/lib/actions/chain-owner/settings';

export function ExpenseThresholdForm({
  currentThreshold,
}: {
  currentThreshold: number;
}) {
  const [pending, start] = useTransition();

  function onSubmit(formData: FormData) {
    start(async () => {
      const result = await updateExpenseThreshold(formData);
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
          htmlFor="expense_approval_threshold"
          className="text-[11px] uppercase tracking-wider text-muted-foreground"
        >
          Approval threshold (VND)
        </Label>
        <Input
          id="expense_approval_threshold"
          name="expense_approval_threshold"
          type="number"
          min="0"
          step="1000000"
          defaultValue={currentThreshold}
          className="mt-1 w-44 tabular-nums"
        />
      </div>
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? 'Saving…' : 'Save threshold'}
      </Button>
    </form>
  );
}
