'use client';

/**
 * Dialog wrapper around <LogExpenseForm>.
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
  LogExpenseForm,
  type BranchSelectOption,
} from './log-expense-form';

export function LogExpenseDialog({
  branches,
  approvalThreshold,
}: {
  branches: BranchSelectOption[];
  approvalThreshold: number;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button size="sm" />}>
        <Plus className="size-3.5" aria-hidden /> Log expense
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Log an expense</DialogTitle>
          <DialogDescription>
            Expenses at or above the chain threshold route to the chain
            owner for approval before they can be marked paid.
          </DialogDescription>
        </DialogHeader>
        <LogExpenseForm
          branches={branches}
          approvalThreshold={approvalThreshold}
        />
      </DialogContent>
    </Dialog>
  );
}
