'use client';

/**
 * Log-expense form (US-A.4) — threshold warning appears once amount crosses
 * the chain's approval threshold.
 *
 * Issue: #23
 */

import { useState, useTransition } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { logExpense } from '@/lib/actions/accountant/expenses';
import { formatVnd } from '@/lib/format';
import { EXPENSE_CATEGORY_LABEL } from '@/lib/data/accountant/types';

export interface BranchSelectOption {
  id: string;
  name: string;
}

const RECEIPT_REQUIRED_THRESHOLD = 10_000_000;

export function LogExpenseForm({
  branches,
  approvalThreshold,
  defaultBranchId,
}: {
  branches: BranchSelectOption[];
  approvalThreshold: number;
  defaultBranchId?: string;
}) {
  const [error, setError] = useState<string | null>(null);
  const [amount, setAmount] = useState(0);
  const [pending, start] = useTransition();

  const overThreshold = amount >= approvalThreshold;
  const receiptRequired = amount >= RECEIPT_REQUIRED_THRESHOLD;

  function submit(formData: FormData) {
    setError(null);
    start(async () => {
      const res = await logExpense(formData);
      if (res.ok) {
        toast.success(res.message ?? 'Expense recorded.');
        setAmount(0);
        const form = document.getElementById(
          'log-expense-form',
        ) as HTMLFormElement | null;
        form?.reset();
      } else {
        setError(res.error);
        toast.error(res.error);
      }
    });
  }

  return (
    <form id="log-expense-form" action={submit} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="branch_id">Branch</Label>
        <select
          id="branch_id"
          name="branch_id"
          required
          defaultValue={defaultBranchId ?? ''}
          className="h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <option value="" disabled>
            Select a branch…
          </option>
          {branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="category">Category</Label>
          <select
            id="category"
            name="category"
            required
            defaultValue=""
            className="h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <option value="" disabled>
              Pick a category…
            </option>
            {Object.entries(EXPENSE_CATEGORY_LABEL).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="amount">Amount (VND)</Label>
          <Input
            id="amount"
            name="amount"
            type="number"
            min={1}
            required
            inputMode="numeric"
            value={amount || ''}
            onChange={(e) => setAmount(Number(e.target.value) || 0)}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="description">Vendor / description</Label>
        <Textarea
          id="description"
          name="description"
          required
          rows={2}
          minLength={3}
          maxLength={500}
          placeholder="ABC Properties — May rent for Branch A"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="expense_date">Expense date</Label>
        <Input
          id="expense_date"
          name="expense_date"
          type="date"
          required
          defaultValue={new Date().toISOString().slice(0, 10)}
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="invoice_file">
          Receipt URL
          {receiptRequired ? <span className="text-rose-600"> *</span> : null}
        </Label>
        <Input
          id="invoice_file"
          name="invoice_file"
          type="url"
          placeholder="https://…"
          required={receiptRequired}
        />
        <p className="text-xs text-muted-foreground">
          Receipt required for expenses ≥ {formatVnd(RECEIPT_REQUIRED_THRESHOLD)}.
        </p>
      </div>

      {overThreshold ? (
        <p className="rounded-md bg-amber-50 px-3 py-2 text-sm dark:bg-amber-950/30">
          Amount ≥ {formatVnd(approvalThreshold)} — chain owner approval will be
          requested automatically.
        </p>
      ) : null}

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
          {pending ? 'Recording…' : 'Record expense'}
        </Button>
      </div>
    </form>
  );
}
