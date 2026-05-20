'use client';

/**
 * Mark-expense-paid button (US-A.4) — only rendered when status='approved'.
 *
 * Issue: #23
 */

import { useTransition } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { markExpensePaid } from '@/lib/actions/accountant/expenses';

export function MarkExpensePaidButton({ expenseId }: { expenseId: string }) {
  const [pending, start] = useTransition();
  function submit(formData: FormData) {
    start(async () => {
      const res = await markExpensePaid(formData);
      if (res.ok) toast.success(res.message ?? 'Marked paid.');
      else toast.error(res.error);
    });
  }
  return (
    <form action={submit}>
      <input type="hidden" name="expense_id" value={expenseId} />
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? 'Marking…' : 'Mark paid'}
      </Button>
    </form>
  );
}
