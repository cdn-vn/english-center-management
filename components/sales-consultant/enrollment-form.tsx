'use client';

/**
 * Enrollment-contract form (US-SC.2).
 *
 * Shows the auto-calculated commission preview based on the currently active
 * commission_rules row (`ruleRate`) so the consultant sees what they'll earn
 * before submitting. The rate persisted on the commission row is determined
 * server-side by the DB trigger — the preview is informational.
 *
 * Issue: #20
 */

import { useMemo, useState, useTransition } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { createEnrollmentFromLead } from '@/lib/actions/sales-consultant/enrollments';
import { formatVnd } from '@/lib/format';
import type { ClassOption, StudentOption } from '@/lib/data/sales-consultant/enrollments';

export function EnrollmentForm({
  classes,
  students,
  leadId,
  ruleRate,
  ruleVersion,
  defaultStudentId,
}: {
  classes: ClassOption[];
  students: StudentOption[];
  leadId: string | null;
  ruleRate: number | null;
  ruleVersion: number | null;
  defaultStudentId?: string;
}) {
  const [classId, setClassId] = useState<string>(classes[0]?.id ?? '');
  const defaultTuitionForClass = useMemo(() => {
    const match = classes.find((c) => c.id === classId);
    return match?.tuition_per_student ?? 0;
  }, [classId, classes]);
  // `tuitionOverride` is null when the consultant has not edited the field;
  // the input then shows the class's default tuition. Once edited, the
  // override sticks until the consultant clears it or picks a new class.
  const [tuitionOverride, setTuitionOverride] = useState<{
    classId: string;
    value: number;
  } | null>(null);
  const tuition =
    tuitionOverride && tuitionOverride.classId === classId
      ? tuitionOverride.value
      : defaultTuitionForClass;
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const commissionPreview =
    ruleRate !== null ? Math.round((tuition * ruleRate) / 100) : null;

  function onSubmit(formData: FormData) {
    setError(null);
    start(async () => {
      const result = await createEnrollmentFromLead(formData);
      if (result.ok) {
        toast.success(result.message ?? 'Enrollment created.');
      } else {
        setError(result.error);
        toast.error(result.error);
      }
    });
  }

  return (
    <form action={onSubmit} className="space-y-5">
      {leadId ? (
        <input type="hidden" name="lead_id" value={leadId} />
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="student_id">Student</Label>
          <select
            id="student_id"
            name="student_id"
            required
            defaultValue={defaultStudentId ?? ''}
            className="h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <option value="" disabled>
              Select a student…
            </option>
            {students.map((s) => (
              <option key={s.id} value={s.id}>
                {s.full_name}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="class_id">Class</Label>
          <select
            id="class_id"
            name="class_id"
            required
            value={classId}
            onChange={(ev) => setClassId(ev.target.value)}
            className="h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <option value="" disabled>
              Select a class…
            </option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} · {c.curriculum_type}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="tuition_amount">Tuition (VND)</Label>
          <Input
            id="tuition_amount"
            name="tuition_amount"
            type="number"
            required
            min={1}
            step={1000}
            value={tuition || ''}
            onChange={(ev) =>
              setTuitionOverride({
                classId,
                value: Number(ev.target.value || 0),
              })
            }
          />
          <p className="text-xs text-muted-foreground">
            Defaulted from class price. Edit before signing if the parent
            negotiated a different amount.
          </p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="start_date">Start date</Label>
          <Input id="start_date" name="start_date" type="date" />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="payment_terms">Payment terms (JSON)</Label>
        <Input
          id="payment_terms"
          name="payment_terms"
          defaultValue='[{"pct":50,"due_offset_days":0},{"pct":50,"due_offset_days":28}]'
          placeholder='[{"pct":100,"due_offset_days":0}]'
        />
        <p className="text-xs text-muted-foreground">
          Default: 50% due at start, 50% due by week 4. Edit to match the
          contract.
        </p>
      </div>

      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm dark:border-emerald-900/40 dark:bg-emerald-950/30">
        <p className="font-medium text-emerald-900 dark:text-emerald-200">
          Commission preview
        </p>
        {ruleRate !== null && commissionPreview !== null ? (
          <p className="mt-1 text-emerald-900/90 dark:text-emerald-200/90">
            {ruleRate}% of tuition ={' '}
            <span className="font-semibold">{formatVnd(commissionPreview)}</span>
            . Status: <strong>Pending</strong> until full tuition is collected.
            {ruleVersion !== null
              ? ` (Rule v${ruleVersion} — locked at signing.)`
              : ''}
          </p>
        ) : (
          <p className="mt-1 text-emerald-900/90 dark:text-emerald-200/90">
            Chain has no active sales-consultant commission rule. A 10%
            fallback rate will apply until your chain owner configures one.
          </p>
        )}
      </div>

      <label
        htmlFor="non_refundable_ack"
        className="flex cursor-pointer items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-200"
      >
        <input
          id="non_refundable_ack"
          name="non_refundable_ack"
          type="checkbox"
          required
          value="on"
          className="mt-0.5 size-4 shrink-0 cursor-pointer"
        />
        <span>
          <span className="font-medium">Non-refundable tuition.</span> Tuition
          is prepaid 3–6 months and is <strong>non-refundable</strong>. Missed
          sessions deduct from the student&apos;s make-up credits, not money. I
          confirm the parent has been informed.
        </span>
      </label>

      {error ? (
        <p
          role="alert"
          className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {error}
        </p>
      ) : null}

      <div className="flex justify-end">
        <Button type="submit" disabled={pending}>
          {pending ? 'Signing…' : 'Sign contract'}
        </Button>
      </div>
    </form>
  );
}
