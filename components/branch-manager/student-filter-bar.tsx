/**
 * Combined payment-status filter + name/phone search bar for the branch
 * student list (US-BM.5). Server component — submits as plain GET so the
 * route stays cacheable per searchParams.
 *
 * Issue: #19
 */

import Link from 'next/link';

import { cn } from '@/lib/utils';

const STATUS_FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'unpaid', label: 'Unpaid' },
  { value: 'partial', label: 'Partial' },
  { value: 'fully_paid', label: 'Paid' },
];

export function StudentFilterBar({
  filter,
  query,
}: {
  filter: string;
  query: string;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <nav
        className="flex flex-wrap gap-1.5"
        aria-label="Payment status filter"
      >
        {STATUS_FILTERS.map((f) => {
          const params = new URLSearchParams();
          if (f.value !== 'all') params.set('status', f.value);
          if (query) params.set('q', query);
          const qs = params.toString();
          return (
            <Link
              key={f.value}
              href={
                qs
                  ? `/branch-manager/students?${qs}`
                  : '/branch-manager/students'
              }
              className={cn(
                'rounded-full border px-3 py-1 text-xs font-medium',
                filter === f.value
                  ? 'border-foreground bg-foreground text-background'
                  : 'border-border text-muted-foreground hover:bg-muted/60',
              )}
            >
              {f.label}
            </Link>
          );
        })}
      </nav>

      <form
        method="GET"
        action="/branch-manager/students"
        role="search"
        className="flex w-full max-w-sm items-center gap-2"
      >
        {filter !== 'all' ? (
          <input type="hidden" name="status" value={filter} />
        ) : null}
        <label htmlFor="student-search" className="sr-only">
          Search students
        </label>
        <input
          id="student-search"
          name="q"
          type="search"
          inputMode="search"
          defaultValue={query}
          placeholder="Search name, email, or phone…"
          maxLength={80}
          className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        />
        <button
          type="submit"
          className="h-9 rounded-md border border-border bg-card px-3 text-xs font-medium hover:bg-muted/60"
        >
          Search
        </button>
      </form>
    </div>
  );
}
