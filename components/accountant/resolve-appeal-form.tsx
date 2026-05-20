'use client';

/**
 * Resolve-appeal form (US-SC.5 receiving side) — accountant chooses upheld
 * or rejected + reason, then submits.
 *
 * Issue: #23
 */

import { useState, useTransition } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { resolveAppeal } from '@/lib/actions/accountant/appeals';

export function ResolveAppealForm({
  appealId,
  formId,
}: {
  appealId: string;
  formId: string;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function submit(formData: FormData) {
    setError(null);
    start(async () => {
      const res = await resolveAppeal(formData);
      if (res.ok) {
        toast.success(res.message ?? 'Appeal resolved.');
      } else {
        setError(res.error);
        toast.error(res.error);
      }
    });
  }

  return (
    <form
      id={formId}
      action={submit}
      className="space-y-3 rounded-lg border border-border bg-background p-3"
    >
      <input type="hidden" name="appeal_id" value={appealId} />
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Decision</legend>
        <label className="flex items-center gap-2 text-sm">
          <input type="radio" name="decision" value="upheld" required />
          Uphold — reverse the claw-back
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="radio" name="decision" value="rejected" />
          Reject — claw-back stands
        </label>
      </fieldset>
      <div className="space-y-1.5">
        <Label htmlFor={`reason-${appealId}`}>Reason</Label>
        <Textarea
          id={`reason-${appealId}`}
          name="reason"
          required
          rows={3}
          minLength={10}
          maxLength={2000}
          placeholder="Confirmed attendance log shows student was present on 2026-05-10 — reversing claw-back."
        />
      </div>
      {error ? (
        <p
          role="alert"
          className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {error}
        </p>
      ) : null}
      <div className="flex justify-end">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? 'Submitting…' : 'Resolve appeal'}
        </Button>
      </div>
    </form>
  );
}
