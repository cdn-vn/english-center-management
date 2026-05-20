'use client';

/**
 * Inline interaction-log form on the lead detail page.
 *
 * Issue: #20
 */

import { useState, useTransition } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { logInteraction } from '@/lib/actions/sales-consultant/leads';

export function LogInteractionForm({ leadId }: { leadId: string }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function onSubmit(formData: FormData) {
    setError(null);
    start(async () => {
      const result = await logInteraction(formData);
      if (result.ok) {
        toast.success(result.message ?? 'Logged.');
        const form = document.getElementById(
          `log-interaction-${leadId}`,
        ) as HTMLFormElement | null;
        form?.reset();
      } else {
        setError(result.error);
        toast.error(result.error);
      }
    });
  }

  return (
    <form
      id={`log-interaction-${leadId}`}
      action={onSubmit}
      className="space-y-3 rounded-xl border border-border bg-card p-4"
    >
      <input type="hidden" name="lead_id" value={leadId} />
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor={`type-${leadId}`}>Interaction type</Label>
          <select
            id={`type-${leadId}`}
            name="type"
            defaultValue="call"
            className="h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <option value="call">Call</option>
            <option value="demo">Demo</option>
            <option value="meeting">Meeting</option>
            <option value="contract">Contract</option>
            <option value="note">Note</option>
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`next-${leadId}`}>Next follow-up</Label>
          <Input
            id={`next-${leadId}`}
            name="next_follow_up"
            type="date"
            min={new Date().toISOString().slice(0, 10)}
          />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`notes-${leadId}`}>Notes</Label>
        <Textarea
          id={`notes-${leadId}`}
          name="notes"
          required
          rows={3}
          maxLength={4000}
          placeholder="Inbound call. Interested in IELTS prep. Booking demo for next Tuesday."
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
          {pending ? 'Logging…' : 'Log interaction'}
        </Button>
      </div>
    </form>
  );
}
