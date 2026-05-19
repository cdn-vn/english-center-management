'use client';

/**
 * Delete-commission-rule confirmation button (US-CO.2 + AC).
 *
 * Issue: #18
 */

import { useTransition } from 'react';
import { toast } from 'sonner';
import { Trash2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { deleteCommissionRule } from '@/lib/actions/chain-owner/commission-rules';

export function DeleteCommissionRule({ id }: { id: string }) {
  const [pending, start] = useTransition();

  function onClick() {
    if (
      typeof window !== 'undefined'
      && !window.confirm('Delete this commission rule version?')
    ) {
      return;
    }
    const fd = new FormData();
    fd.set('id', id);
    start(async () => {
      const result = await deleteCommissionRule(fd);
      if (result.ok) toast.success(result.message ?? 'Rule deleted.');
      else toast.error(result.error);
    });
  }

  return (
    <Button
      type="button"
      variant="destructive"
      size="icon-sm"
      onClick={onClick}
      disabled={pending}
      aria-label="Delete rule"
    >
      <Trash2 aria-hidden />
    </Button>
  );
}
