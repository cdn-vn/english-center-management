'use client';

/**
 * Parent left sidebar. Mirrors the teacher pattern (#21) plus a child
 * switcher at the top so the parent can pivot child-scoped pages with
 * a single click.
 *
 * Issue: #22
 */

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import {
  LayoutDashboard,
  ClipboardList,
  CalendarRange,
  Wallet,
  Repeat,
  LogOut,
} from 'lucide-react';

import { signOut } from '@/lib/auth/actions';
import type { ChildSummary } from '@/lib/data/portal/types';
import { cn } from '@/lib/utils';

type NavItem = {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  /** When true the link gets the selected childId appended as ?childId=… */
  needsChild?: boolean;
};

const NAV: NavItem[] = [
  { href: '/parent/dashboard', label: 'Overview', icon: LayoutDashboard },
  {
    href: '/parent/attendance',
    label: 'Attendance',
    icon: ClipboardList,
    needsChild: true,
  },
  {
    href: '/parent/schedule',
    label: 'Schedule',
    icon: CalendarRange,
    needsChild: true,
  },
  {
    href: '/parent/tuition',
    label: 'Tuition',
    icon: Wallet,
    needsChild: true,
  },
  { href: '/parent/makeup-requests', label: 'Make-up requests', icon: Repeat },
];

export function ParentSidebar({
  parentName,
  childSummaries,
  selectedChildId,
}: {
  parentName: string;
  childSummaries: ChildSummary[];
  selectedChildId: string | null;
}) {
  const pathname = usePathname() ?? '';
  const params = useSearchParams();
  const currentChild = params?.get('childId') ?? selectedChildId ?? '';

  const childHref = (base: string): string =>
    currentChild ? `${base}?childId=${currentChild}` : base;

  return (
    <aside className="hidden w-60 shrink-0 flex-col border-r border-border bg-sidebar text-sidebar-foreground lg:flex">
      <div className="px-4 py-5">
        <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
          Parent portal
        </div>
        <div className="mt-0.5 truncate text-sm font-semibold">
          {parentName}
        </div>
      </div>

      {childSummaries.length > 0 ? (
        <div className="px-3 pb-3">
          <div className="px-1 pb-1.5 text-[11px] uppercase tracking-wider text-muted-foreground">
            Viewing child
          </div>
          <ul className="space-y-0.5">
            {childSummaries.map((c) => {
              const selected = c.id === currentChild;
              const target = `${pathname}?childId=${c.id}`;
              return (
                <li key={c.id}>
                  <Link
                    href={target}
                    className={cn(
                      'flex items-center justify-between rounded-md px-2.5 py-1.5 text-xs transition-colors',
                      selected
                        ? 'bg-sidebar-accent text-sidebar-accent-foreground font-medium'
                        : 'text-sidebar-foreground/70 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground',
                    )}
                  >
                    <span className="truncate">
                      {c.first_name} {c.last_name}
                    </span>
                    {selected ? (
                      <span aria-hidden className="size-1.5 rounded-full bg-current" />
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      <nav className="flex-1 space-y-0.5 px-2">
        {NAV.map((item) => {
          const Icon = item.icon;
          const target = item.needsChild ? childHref(item.href) : item.href;
          const active =
            pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={target}
              className={cn(
                'flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors',
                active
                  ? 'bg-sidebar-accent text-sidebar-accent-foreground font-medium'
                  : 'text-sidebar-foreground/70 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground',
              )}
            >
              <Icon className="size-4" aria-hidden />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-sidebar-border px-3 py-3">
        <form action={signOut}>
          <button
            type="submit"
            className="inline-flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
          >
            <LogOut className="size-4" aria-hidden /> Sign out
          </button>
        </form>
      </div>
    </aside>
  );
}
