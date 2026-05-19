'use client';

/**
 * Approve / deny actions for a pending teacher leave request (US-BM.3).
 *
 * Issue: #19
 */

import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Check, X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { decideLeaveRequest } from '@/lib/actions/branch-manager/leave-requests';

export function LeaveDecisionForm({
  leaveId,
  preferredSubstituteId,
  teachers,
}: {
  leaveId: string;
  preferredSubstituteId: string | null;
  teachers: Array<{ id: string; full_name: string }>;
}) {
  const [mode, setMode] = useState<'approve' | 'deny' | null>(null);
  const [substituteId, setSubstituteId] = useState<string>(
    preferredSubstituteId ?? '',
  );
  const [reason, setReason] = useState('');
  const [pending, start] = useTransition();

  function submit(action: 'approve' | 'deny') {
    const fd = new FormData();
    fd.set('leave_id', leaveId);
    fd.set('action', action);
    if (action === 'approve') fd.set('substitute_id', substituteId);
    if (action === 'deny') fd.set('reason', reason);
    start(async () => {
      const result = await decideLeaveRequest(fd);
      if (result.ok) {
        toast.success(result.message ?? 'Updated.');
        setMode(null);
        setReason('');
      } else {
        toast.error(result.error);
      }
    });
  }

  if (mode === 'approve') {
    return (
      <div className="space-y-2">
        <Label
          htmlFor={`sub-${leaveId}`}
          className="text-xs text-muted-foreground"
        >
          Assign substitute
        </Label>
        <select
          id={`sub-${leaveId}`}
          value={substituteId}
          onChange={(e) => setSubstituteId(e.target.value)}
          autoFocus
          className="h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <option value="">Pick a substitute…</option>
          {teachers.map((t) => (
            <option key={t.id} value={t.id}>
              {t.full_name}
              {t.id === preferredSubstituteId ? ' (preferred)' : ''}
            </option>
          ))}
        </select>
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
            size="sm"
            disabled={pending || !substituteId}
            onClick={() => submit('approve')}
          >
            {pending ? 'Working…' : 'Confirm approve'}
          </Button>
        </div>
      </div>
    );
  }

  if (mode === 'deny') {
    return (
      <div className="space-y-2">
        <Label
          htmlFor={`reason-${leaveId}`}
          className="text-xs text-muted-foreground"
        >
          Denial reason
        </Label>
        <Textarea
          id={`reason-${leaveId}`}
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
    <div className="flex justify-end gap-1.5">
      <Button
        type="button"
        size="sm"
        onClick={() => setMode('approve')}
        disabled={pending}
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
  );
}
