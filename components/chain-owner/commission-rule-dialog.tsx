'use client';

/**
 * Commission-rule dialog — handles both create (no rule prop) and edit
 * (rule prop set) flows (US-CO.2).
 *
 * Issue: #18
 */

import { useState, useTransition } from 'react';
import { toast } from 'sonner';

import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  createCommissionRule,
  updateCommissionRule,
} from '@/lib/actions/chain-owner/commission-rules';
import type { CommissionRuleRow } from '@/lib/types/database';

interface Props {
  rule?: CommissionRuleRow;
  trigger: React.ReactNode;
}

const ROLE_OPTIONS = [
  { value: 'sales_consultant', label: 'Sales consultant' },
  { value: 'teacher', label: 'Teacher' },
  { value: 'branch_manager', label: 'Branch manager' },
];

export function CommissionRuleDialog({ rule, trigger }: Props) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retroOverride, setRetroOverride] = useState(
    rule?.is_retro_override ?? false,
  );
  const [pending, start] = useTransition();
  const isEdit = Boolean(rule);

  function onSubmit(formData: FormData) {
    setError(null);
    start(async () => {
      const result = isEdit
        ? await updateCommissionRule(formData)
        : await createCommissionRule(formData);
      if (result.ok) {
        toast.success(result.message ?? 'Rule saved.');
        setOpen(false);
      } else {
        setError(result.error);
        toast.error(result.error);
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={trigger as React.ReactElement} />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {isEdit ? 'Edit commission rule' : 'New commission rule'}
          </DialogTitle>
          <DialogDescription>
            Percentage must be 0–50%. New versions apply to future enrolments
            only; toggle “retroactive override” to apply to existing pending
            commissions.
          </DialogDescription>
        </DialogHeader>
        <form action={onSubmit} className="space-y-4">
          {isEdit ? <input type="hidden" name="id" value={rule!.id} /> : null}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="role">Role</Label>
              {isEdit ? (
                <Input
                  id="role"
                  name="role"
                  defaultValue={rule!.role}
                  disabled
                  readOnly
                />
              ) : (
                <select
                  id="role"
                  name="role"
                  required
                  defaultValue=""
                  className="h-8 w-full rounded-md border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <option value="" disabled>
                    Select role…
                  </option>
                  {ROLE_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rate">Rate (%)</Label>
              <Input
                id="rate"
                name="rate"
                type="number"
                inputMode="decimal"
                step="0.1"
                min="0"
                max="50"
                required
                defaultValue={rule?.rate ?? '10'}
              />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="claw_back_sessions">
                Claw-back threshold (sessions)
              </Label>
              <Input
                id="claw_back_sessions"
                name="claw_back_sessions"
                type="number"
                step="1"
                min="1"
                required
                defaultValue={rule?.claw_back_sessions ?? 4}
              />
            </div>
            {!isEdit ? (
              <div className="space-y-1.5">
                <Label htmlFor="effective_from">Effective from</Label>
                <Input
                  id="effective_from"
                  name="effective_from"
                  type="date"
                  required
                  defaultValue={new Date().toISOString().slice(0, 10)}
                />
              </div>
            ) : null}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="notes">Notes</Label>
            <Textarea
              id="notes"
              name="notes"
              rows={2}
              maxLength={512}
              defaultValue={rule?.notes ?? ''}
              placeholder="Version 2 — uplift after Q1 review."
            />
          </div>
          {!isEdit ? (
            <div className="space-y-2 rounded-md border border-border bg-muted/30 p-3">
              <Label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  name="is_retro_override"
                  checked={retroOverride}
                  onChange={(e) => setRetroOverride(e.target.checked)}
                  className="size-3.5"
                />
                <span>Retroactive override (applies to pending commissions)</span>
              </Label>
              {retroOverride ? (
                <div className="space-y-1.5">
                  <Label
                    htmlFor="override_reason"
                    className="text-xs text-muted-foreground"
                  >
                    Reason (required)
                  </Label>
                  <Textarea
                    id="override_reason"
                    name="override_reason"
                    rows={2}
                    required={retroOverride}
                    maxLength={512}
                  />
                </div>
              ) : null}
            </div>
          ) : null}
          {error ? (
            <p
              role="alert"
              className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {error}
            </p>
          ) : null}
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" />}>
              Cancel
            </DialogClose>
            <Button type="submit" disabled={pending}>
              {pending ? 'Saving…' : isEdit ? 'Save changes' : 'Create rule'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
