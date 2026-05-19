'use client';

/**
 * Buy-credits package picker. Submits {package_id} to `buyCredits`.
 *
 * Issue: #22
 */

import { useState, useTransition } from 'react';
import { toast } from 'sonner';

import type { ActionResult } from '@/lib/actions/shared';
import type { CreditPackageView } from '@/lib/data/student/private-slots';
import { Button } from '@/components/ui/button';
import { formatVnd } from '@/lib/format';

export function BuyCreditsForm({
  packages,
  creditBalance,
  action,
}: {
  packages: CreditPackageView[];
  creditBalance: number;
  action: (form: FormData) => Promise<ActionResult>;
}) {
  const [pending, startTransition] = useTransition();
  const [selected, setSelected] = useState<string>('');

  function submit(formData: FormData) {
    startTransition(async () => {
      const res = await action(formData);
      if (res.ok) {
        toast.success(res.message ?? 'Credits added.');
        setSelected('');
      } else {
        toast.error(res.error);
      }
    });
  }

  if (packages.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-card p-6 text-sm text-muted-foreground">
        No credit packages available. Ask your branch manager to publish
        bundles for your chain.
      </div>
    );
  }

  // Reference unit price = the most-expensive (1-credit) per-credit price.
  const referenceUnit = Math.max(...packages.map((p) => p.unit_price_vnd));

  return (
    <form action={submit} className="space-y-4">
      <input type="hidden" name="package_id" value={selected} />
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {packages.map((p) => {
          const active = p.id === selected;
          const discountPct =
            referenceUnit > 0
              ? Math.round(((referenceUnit - p.unit_price_vnd) / referenceUnit) * 100)
              : 0;
          return (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => setSelected(p.id)}
                className={[
                  'flex h-full w-full flex-col gap-2 rounded-xl border p-4 text-left transition-colors',
                  active
                    ? 'border-foreground bg-foreground/[0.04] ring-1 ring-foreground/10'
                    : 'border-border bg-card hover:bg-muted/40',
                ].join(' ')}
              >
                <div className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  {p.credits_count} credit
                  {p.credits_count === 1 ? '' : 's'}
                </div>
                <div className="font-heading text-lg font-semibold">
                  {p.name}
                </div>
                <div className="text-xl font-bold tabular-nums">
                  {formatVnd(p.price_vnd)}
                </div>
                <div className="text-xs text-muted-foreground">
                  {formatVnd(p.unit_price_vnd)} / credit
                  {discountPct > 0 ? ` · −${discountPct}%` : ''}
                </div>
              </button>
            </li>
          );
        })}
      </ul>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          Current balance:{' '}
          <span className="font-semibold text-foreground">{creditBalance}</span>{' '}
          credit{creditBalance === 1 ? '' : 's'}.
        </p>
        <Button type="submit" disabled={pending || !selected}>
          {pending ? 'Processing…' : 'Buy credits'}
        </Button>
      </div>
    </form>
  );
}
