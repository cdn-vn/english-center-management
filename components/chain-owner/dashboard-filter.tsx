'use client';

/**
 * Date-range + branch filter for the chain-owner dashboard.
 *
 * Issue: #18
 */

import { useRouter, useSearchParams } from 'next/navigation';
import { useTransition } from 'react';

import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';

export function DashboardFilter({
  branches,
}: {
  branches: Array<{ id: string; name: string }>;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();

  function onSubmit(formData: FormData) {
    const next = new URLSearchParams();
    const branchId = String(formData.get('branch_id') ?? '');
    const from = String(formData.get('from') ?? '');
    if (branchId) next.set('branch', branchId);
    if (from) next.set('from', from);
    startTransition(() => {
      router.push(`/chain-owner/dashboard?${next.toString()}`);
    });
  }

  return (
    <form
      action={onSubmit}
      className="flex flex-wrap items-end gap-3 rounded-xl border border-border bg-card p-3"
    >
      <div className="min-w-44">
        <Label
          htmlFor="branch_id"
          className="text-[11px] uppercase tracking-wider text-muted-foreground"
        >
          Branch
        </Label>
        <select
          id="branch_id"
          name="branch_id"
          defaultValue={params.get('branch') ?? ''}
          className="mt-1 h-8 w-full rounded-md border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <option value="">All branches</option>
          {branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      </div>
      <div className="min-w-40">
        <Label
          htmlFor="from"
          className="text-[11px] uppercase tracking-wider text-muted-foreground"
        >
          From month
        </Label>
        <input
          type="date"
          id="from"
          name="from"
          defaultValue={params.get('from') ?? ''}
          className="mt-1 h-8 w-full rounded-md border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        />
      </div>
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? 'Filtering…' : 'Apply filter'}
      </Button>
    </form>
  );
}
