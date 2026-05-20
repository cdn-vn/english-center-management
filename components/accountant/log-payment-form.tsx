'use client';

/**
 * Log-payment form (US-A.1) — opens in a dialog.
 *
 * Duplicate-confirm checkbox appears only after the server returns the
 * duplicate-warning error path.
 *
 * Issue: #23
 */

import { useState, useTransition } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { logPayment } from '@/lib/actions/accountant/payments';

export interface EnrollmentOption {
  id: string;
  student_name: string;
  class_name: string;
  branch_name: string;
  tuition_amount: number;
}

export function LogPaymentForm({
  enrollments,
  onSuccess,
}: {
  enrollments: EnrollmentOption[];
  onSuccess?: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [needsConfirm, setNeedsConfirm] = useState(false);
  const [pending, start] = useTransition();

  function submit(formData: FormData) {
    setError(null);
    start(async () => {
      const res = await logPayment(formData);
      if (res.ok) {
        toast.success(res.message ?? 'Payment recorded.');
        setNeedsConfirm(false);
        const form = document.getElementById(
          'log-payment-form',
        ) as HTMLFormElement | null;
        form?.reset();
        onSuccess?.();
      } else {
        if (res.field === 'confirm_duplicate') {
          setNeedsConfirm(true);
        }
        setError(res.error);
        toast.error(res.error);
      }
    });
  }

  return (
    <form id="log-payment-form" action={submit} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="enrollment_id">Enrollment</Label>
        <select
          id="enrollment_id"
          name="enrollment_id"
          required
          defaultValue=""
          className="h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <option value="" disabled>
            Select an enrollment…
          </option>
          {enrollments.map((e) => (
            <option key={e.id} value={e.id}>
              {e.student_name} · {e.class_name} ({e.branch_name})
            </option>
          ))}
        </select>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="amount">Amount (VND)</Label>
          <Input
            id="amount"
            name="amount"
            type="number"
            min={1}
            required
            inputMode="numeric"
            placeholder="6000000"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="payment_method">Method</Label>
          <select
            id="payment_method"
            name="payment_method"
            required
            defaultValue="bank_transfer"
            className="h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <option value="cash">Cash</option>
            <option value="bank_transfer">Bank transfer</option>
            <option value="ewallet">E-wallet</option>
            <option value="credit">Make-up credit</option>
          </select>
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="payment_date">Payment date</Label>
        <Input
          id="payment_date"
          name="payment_date"
          type="date"
          required
          defaultValue={new Date().toISOString().slice(0, 10)}
        />
      </div>

      {needsConfirm ? (
        <label className="flex items-start gap-2 rounded-md bg-amber-50 px-3 py-2 text-sm dark:bg-amber-950/30">
          <input
            type="checkbox"
            name="confirm_duplicate"
            value="true"
            className="mt-0.5"
          />
          <span>
            Yes, this is a separate payment even though a matching record
            exists in the last 7 days.
          </span>
        </label>
      ) : null}

      {error ? (
        <p
          role="alert"
          className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {error}
        </p>
      ) : null}

      <div className="flex justify-end gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? 'Recording…' : 'Record payment'}
        </Button>
      </div>
    </form>
  );
}
