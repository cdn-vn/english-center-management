'use client';

/**
 * Client-side make-up request form. Used by Parent (with child selector)
 * and Student (no child selector).
 *
 * On absent-session change, the form re-renders the available-slot list
 * filtered to the same class — keeping the work in one place.
 *
 * Issue: #22
 */

import { useMemo, useState, useTransition } from 'react';
import { toast } from 'sonner';

import type { ActionResult } from '@/lib/actions/shared';
import type {
  AbsentSession,
  AvailableSlot,
} from '@/lib/data/portal/makeup-options';
import type { ChildSummary } from '@/lib/data/portal/types';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface Props {
  /** Parent variant only — list of the parent's children. */
  childSummaries?: ChildSummary[];
  /** Pre-loaded absent sessions for the active student. */
  absents: AbsentSession[];
  /** Pre-loaded slot map keyed by class_id. */
  slotsByClass: Record<string, AvailableSlot[]>;
  /** Server action (parent or student variant). */
  action: (form: FormData) => Promise<ActionResult>;
  /** Initial selected child for parent variant. */
  defaultChildId?: string;
}

export function MakeupRequestForm({
  childSummaries,
  absents,
  slotsByClass,
  action,
  defaultChildId,
}: Props) {
  const isParent = Boolean(childSummaries);
  const [pending, startTransition] = useTransition();
  const [absentId, setAbsentId] = useState<string>(absents[0]?.attendance_id ?? '');
  const [slotId, setSlotId] = useState<string>('');

  const selectedAbsent = useMemo(
    () => absents.find((a) => a.attendance_id === absentId) ?? null,
    [absents, absentId],
  );

  const slots = useMemo<AvailableSlot[]>(() => {
    if (!selectedAbsent) return [];
    return slotsByClass[selectedAbsent.class_id] ?? [];
  }, [selectedAbsent, slotsByClass]);

  function submit(formData: FormData) {
    startTransition(async () => {
      const res = await action(formData);
      if (res.ok) {
        toast.success(res.message ?? 'Request submitted.');
        setSlotId('');
      } else {
        toast.error(res.error);
      }
    });
  }

  if (absents.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-card p-6 text-sm text-muted-foreground">
        No absent sessions on record. Make-up requests can be filed once the
        teacher marks a missed session as absent.
      </div>
    );
  }

  return (
    <form
      action={submit}
      className="grid gap-4 rounded-xl border border-border bg-card p-4 sm:grid-cols-2"
    >
      {isParent && childSummaries ? (
        <div className="sm:col-span-2">
          <Label htmlFor="child_id">Child</Label>
          <Select name="child_id" defaultValue={defaultChildId ?? childSummaries[0]?.id}>
            <SelectTrigger id="child_id">
              <SelectValue placeholder="Pick a child" />
            </SelectTrigger>
            <SelectContent>
              {childSummaries.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.first_name} {c.last_name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : null}

      <div>
        <Label htmlFor="absent_attendance_id">Missed session</Label>
        <Select
          name="absent_attendance_id"
          value={absentId}
          onValueChange={(v) => {
            setAbsentId(v ?? '');
            setSlotId('');
          }}
        >
          <SelectTrigger id="absent_attendance_id">
            <SelectValue placeholder="Pick a missed session" />
          </SelectTrigger>
          <SelectContent>
            {absents.map((a) => (
              <SelectItem key={a.attendance_id} value={a.attendance_id}>
                {a.session_date} · {a.class_name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div>
        <Label htmlFor="requested_slot_id">Make-up slot</Label>
        <Select
          name="requested_slot_id"
          value={slotId}
          onValueChange={(v) => setSlotId(v ?? '')}
          disabled={!selectedAbsent}
        >
          <SelectTrigger id="requested_slot_id">
            <SelectValue
              placeholder={
                selectedAbsent ? 'Pick an available slot' : 'Pick a session first'
              }
            />
          </SelectTrigger>
          <SelectContent>
            {slots.length === 0 ? (
              <div className="px-2 py-1.5 text-xs text-muted-foreground">
                No upcoming sessions in this class.
              </div>
            ) : (
              slots.map((s) => (
                <SelectItem key={s.session_id} value={s.session_id}>
                  {s.session_date} · {s.session_time.slice(0, 5)}
                </SelectItem>
              ))
            )}
          </SelectContent>
        </Select>
      </div>

      <p className="sm:col-span-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-200">
        Make-up sessions deduct one credit on use (no refund). Branch manager
        will approve or deny within 24h.
      </p>

      <div className="sm:col-span-2 flex justify-end">
        <Button type="submit" disabled={pending || !absentId || !slotId}>
          {pending ? 'Submitting…' : 'Submit make-up request'}
        </Button>
      </div>
    </form>
  );
}
