'use client';

/**
 * Approve-batch button + confirm dialog (US-A.2).
 *
 * Issue: #23
 */

import { useState, useTransition } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { approveBatch } from '@/lib/actions/accountant/commissions';
import { formatVnd } from '@/lib/format';

export function ApproveBatchButton({
  branchId,
  branchName,
  month,
  payableTotal,
  payableCount,
  alreadyApproved,
}: {
  branchId: string;
  branchName: string;
  month: string;
  payableTotal: number;
  payableCount: number;
  alreadyApproved: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function submit(formData: FormData) {
    setError(null);
    start(async () => {
      const res = await approveBatch(formData);
      if (res.ok) {
        toast.success(res.message ?? 'Batch approved.');
        setOpen(false);
      } else {
        setError(res.error);
        toast.error(res.error);
      }
    });
  }

  if (alreadyApproved) {
    return (
      <Button size="sm" variant="outline" disabled>
        Already approved
      </Button>
    );
  }

  if (!open) {
    return (
      <Button
        size="sm"
        onClick={() => setOpen(true)}
        disabled={payableCount === 0}
      >
        Approve {payableCount} · {formatVnd(payableTotal)}
      </Button>
    );
  }

  return (
    <div className="rounded-lg border border-border bg-background p-3">
      <div className="mb-2 text-sm font-medium">
        Confirm — {branchName}, {month}
      </div>
      <p className="mb-3 text-xs text-muted-foreground">
        This will mark {payableCount} payable commissions as paid for{' '}
        {formatVnd(payableTotal)} total. Audit trail preserved.
      </p>
      <form action={submit} className="space-y-3">
        <input type="hidden" name="branch_id" value={branchId} />
        <input type="hidden" name="month" value={month} />
        <div className="space-y-1.5">
          <Label htmlFor={`notes-${branchId}`}>Notes (optional)</Label>
          <Textarea
            id={`notes-${branchId}`}
            name="notes"
            rows={2}
            maxLength={1000}
            placeholder="e.g. May payout, bank file ref #12345"
          />
        </div>
        {error ? (
          <p
            role="alert"
            className="rounded-md bg-destructive/10 px-2 py-1.5 text-xs text-destructive"
          >
            {error}
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <Button
            size="sm"
            type="button"
            variant="outline"
            onClick={() => setOpen(false)}
            disabled={pending}
          >
            Cancel
          </Button>
          <Button size="sm" type="submit" disabled={pending}>
            {pending ? 'Approving…' : 'Confirm approve'}
          </Button>
        </div>
      </form>
    </div>
  );
}
