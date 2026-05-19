'use client';

/**
 * Approve / reject / request-details actions for a pending expense
 * (US-CO.4).
 *
 * Issue: #18
 */

import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Check, X, MessageCircle } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { recordExpenseDecision } from '@/lib/actions/chain-owner/expenses';
import type { ExpenseApprovalAction } from '@/lib/types/database';

export function ExpenseDecisionForm({ expenseId }: { expenseId: string }) {
  const [open, setOpen] = useState<ExpenseApprovalAction | null>(null);
  const [pending, start] = useTransition();
  const [reason, setReason] = useState('');

  function submit(action: ExpenseApprovalAction) {
    const fd = new FormData();
    fd.set('expense_id', expenseId);
    fd.set('action', action);
    fd.set('reason', reason);
    start(async () => {
      const result = await recordExpenseDecision(fd);
      if (result.ok) {
        toast.success(result.message ?? 'Done.');
        setOpen(null);
        setReason('');
      } else {
        toast.error(result.error);
      }
    });
  }

  if (open) {
    const needsReason = open !== 'approve';
    return (
      <div className="space-y-2">
        {needsReason ? (
          <>
            <Label
              htmlFor={`reason-${expenseId}`}
              className="text-xs text-muted-foreground"
            >
              {open === 'reject'
                ? 'Rejection reason'
                : 'What details do you need?'}
            </Label>
            <Textarea
              id={`reason-${expenseId}`}
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
              autoFocus
            />
          </>
        ) : null}
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setOpen(null);
              setReason('');
            }}
          >
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={pending || (needsReason && !reason.trim())}
            onClick={() => submit(open)}
          >
            {pending
              ? 'Working…'
              : open === 'approve'
                ? 'Confirm approve'
                : open === 'reject'
                  ? 'Confirm reject'
                  : 'Send request'}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex justify-end gap-1.5">
      <Button
        type="button"
        size="sm"
        onClick={() => submit('approve')}
        disabled={pending}
      >
        <Check className="size-3.5" aria-hidden /> Approve
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setOpen('request_details')}
      >
        <MessageCircle className="size-3.5" aria-hidden /> Details
      </Button>
      <Button
        type="button"
        variant="destructive"
        size="sm"
        onClick={() => setOpen('reject')}
      >
        <X className="size-3.5" aria-hidden /> Reject
      </Button>
    </div>
  );
}
