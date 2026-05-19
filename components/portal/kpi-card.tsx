/**
 * KPI card for the Parent + Student portals. Mirrors the teacher KPI card
 * (#21) with an extra `danger` tone band for below-threshold attendance.
 *
 * Issue: #22
 */

import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

export type KpiTone = 'default' | 'positive' | 'warning' | 'danger';

export function PortalKpiCard({
  label,
  value,
  hint,
  icon,
  tone = 'default',
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  tone?: KpiTone;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-4 ring-1 ring-foreground/5">
      <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wider text-muted-foreground">
        <span>{label}</span>
        {icon ? (
          <span
            aria-hidden
            className={cn(
              'flex size-7 items-center justify-center rounded-md',
              tone === 'positive'
                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                : tone === 'warning'
                  ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                  : tone === 'danger'
                    ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                    : 'bg-muted text-foreground/70',
            )}
          >
            {icon}
          </span>
        ) : null}
      </div>
      <div className="mt-2 font-heading text-2xl font-semibold tracking-tight">
        {value}
      </div>
      {hint ? (
        <div className="mt-1 text-xs text-muted-foreground">{hint}</div>
      ) : null}
    </div>
  );
}
