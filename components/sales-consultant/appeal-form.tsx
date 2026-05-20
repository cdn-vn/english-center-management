'use client';

/**
 * Appeal-submission form (US-SC.5). Listed below the appeals mailbox.
 *
 * Issue: #20
 */

import { useState, useTransition } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { submitAppeal } from '@/lib/actions/sales-consultant/appeals';
import { formatVnd } from '@/lib/format';

export function AppealForm({
  candidates,
}: {
  candidates: Array<{
    id: string;
    label: string;
    earned_amount: number;
    date: string | null;
  }>;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function onSubmit(formData: FormData) {
    setError(null);
    start(async () => {
      const res = await submitAppeal(formData);
      if (res.ok) {
        toast.success(res.message ?? 'Appeal submitted.');
        const form = document.getElementById(
          'appeal-form',
        ) as HTMLFormElement | null;
        form?.reset();
      } else {
        setError(res.error);
        toast.error(res.error);
      }
    });
  }

  if (candidates.length === 0) {
    return (
      <p className="rounded-xl border border-border bg-card px-4 py-6 text-center text-sm text-muted-foreground">
        Nothing to appeal — you have no clawed-back commissions.
      </p>
    );
  }

  return (
    <form
      id="appeal-form"
      action={onSubmit}
      className="space-y-4 rounded-xl border border-border bg-card p-4"
    >
      <div className="space-y-1.5">
        <Label htmlFor="commission_id">Clawed-back commission</Label>
        <select
          id="commission_id"
          name="commission_id"
          required
          defaultValue=""
          className="h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <option value="" disabled>
            Select a clawed-back row…
          </option>
          {candidates.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label} · {formatVnd(c.earned_amount)}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="reason">Reason for appeal</Label>
        <Textarea
          id="reason"
          name="reason"
          required
          rows={4}
          minLength={10}
          maxLength={2000}
          placeholder="The attendance log shows the student was present on 2026-05-10 (marked absent by mistake)."
        />
        <p className="text-xs text-muted-foreground">
          The accountant will review your appeal and decide. You will see the
          decision and reason once it is closed.
        </p>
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
          {pending ? 'Submitting…' : 'Submit appeal'}
        </Button>
      </div>
    </form>
  );
}
