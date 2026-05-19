'use client';

/**
 * Open / close action button on a branches table row.
 *
 * Issue: #18
 */

import { useTransition } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { setBranchStatus } from '@/lib/actions/chain-owner/branches';
import type { BranchStatus } from '@/lib/types/database';

export function BranchRowActions({
  branchId,
  status,
}: {
  branchId: string;
  status: BranchStatus;
}) {
  const [pending, start] = useTransition();

  function onClick() {
    const fd = new FormData();
    fd.set('branch_id', branchId);
    fd.set('next_status', status === 'active' ? 'inactive' : 'active');
    start(async () => {
      const result = await setBranchStatus(fd);
      if (result.ok) toast.success(result.message ?? 'Updated.');
      else toast.error(result.error);
    });
  }

  return (
    <Button
      type="button"
      variant={status === 'active' ? 'outline' : 'default'}
      size="sm"
      onClick={onClick}
      disabled={pending}
    >
      {pending
        ? 'Updating…'
        : status === 'active'
          ? 'Close branch'
          : 'Reopen branch'}
    </Button>
  );
}
