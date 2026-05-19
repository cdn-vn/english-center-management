'use client';

/**
 * Approve / deny actions for a pending make-up request (US-BM.2).
 *
 * Issue: #19
 */

import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Check, X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { decideMakeupRequest } from '@/lib/actions/branch-manager/makeup-requests';

export function MakeupDecisionForm({
  makeupId,
  canApprove,
  blockReason,
}: {
  makeupId: string;
  canApprove: boolean;
  blockReason: string | null;
}) {
  const [mode, setMode] = useState<'deny' | null>(null);
  const [reason, setReason] = useState('');
  const [pending, start] = useTransition();

  function submit(action: 'approve' | 'deny') {
    const fd = new FormData();
    fd.set('makeup_id', makeupId);
    fd.set('action', action);
    if (action === 'deny') fd.set('reason', reason);
    start(async () => {
      const result = await decideMakeupRequest(fd);
      if (result.ok) {
        toast.success(result.message ?? 'Updated.');
        setMode(null);
        setReason('');
      } else {
        toast.error(result.error);
      }
    });
  }

  if (mode === 'deny') {
    return (
      <div className="space-y-2">
        <Label
          htmlFor={`reason-${makeupId}`}
          className="text-xs text-muted-foreground"
        >
          Reason
        </Label>
        <Textarea
          id={`reason-${makeupId}`}
          rows={2}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          required
          autoFocus
        />
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setMode(null)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            disabled={pending || !reason.trim()}
            onClick={() => submit('deny')}
          >
            {pending ? 'Working…' : 'Confirm deny'}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-end gap-1.5">
      {blockReason ? (
        <div className="text-[11px] text-amber-700 dark:text-amber-300">
          {blockReason}
        </div>
      ) : null}
      <div className="flex justify-end gap-1.5">
        <Button
          type="button"
          size="sm"
          onClick={() => submit('approve')}
          disabled={!canApprove || pending}
          aria-label="Approve make-up request"
        >
          <Check className="size-3.5" aria-hidden /> Approve
        </Button>
        <Button
          type="button"
          size="sm"
          variant="destructive"
          onClick={() => setMode('deny')}
        >
          <X className="size-3.5" aria-hidden /> Deny
        </Button>
      </div>
    </div>
  );
}
