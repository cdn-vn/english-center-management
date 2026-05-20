'use client';

/**
 * Dialog wrapper around <LogPaymentForm>. Triggered from /payments and
 * /payments/[id] pages.
 *
 * Issue: #23
 */

import { useState } from 'react';
import { Plus } from 'lucide-react';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

import {
  LogPaymentForm,
  type EnrollmentOption,
} from './log-payment-form';

export function LogPaymentDialog({
  enrollments,
}: {
  enrollments: EnrollmentOption[];
}) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button size="sm" />}>
        <Plus className="size-3.5" aria-hidden /> Log payment
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Log a payment</DialogTitle>
          <DialogDescription>
            Tuition is prepaid 3–6 months and non-refundable. Recording a
            payment auto-updates the enrollment payment status and unlocks
            the linked consultant&apos;s commission once fully paid.
          </DialogDescription>
        </DialogHeader>
        <LogPaymentForm
          enrollments={enrollments}
          onSuccess={() => setOpen(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
