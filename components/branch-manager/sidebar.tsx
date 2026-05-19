'use client';

/**
 * Branch-manager left sidebar. Renders the 7 module entries from the
 * /branch-manager route tree + a sign-out form.
 *
 * Issue: #19
 */

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  GraduationCap,
  CalendarRange,
  CalendarOff,
  Repeat,
  Users,
  Wallet,
  LogOut,
} from 'lucide-react';

import { signOut } from '@/lib/auth/actions';
import { cn } from '@/lib/utils';

type NavItem = {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
};

const NAV: NavItem[] = [
  {
    href: '/branch-manager/dashboard',
    label: 'Dashboard',
    icon: LayoutDashboard,
  },
  { href: '/branch-manager/classes', label: 'Classes', icon: GraduationCap },
  {
    href: '/branch-manager/schedule',
    label: 'Weekly schedule',
    icon: CalendarRange,
  },
  {
    href: '/branch-manager/leave-requests',
    label: 'Leave requests',
    icon: CalendarOff,
  },
  {
    href: '/branch-manager/makeup-requests',
    label: 'Make-up requests',
    icon: Repeat,
  },
  { href: '/branch-manager/students', label: 'Students', icon: Users },
  {
    href: '/branch-manager/revenue-close',
    label: 'Daily close',
    icon: Wallet,
  },
];

export function BranchManagerSidebar({
  branchName,
  managerName,
}: {
  branchName: string;
  managerName: string;
}) {
  const pathname = usePathname() ?? '';

  return (
    <aside className="hidden w-60 shrink-0 flex-col border-r border-border bg-sidebar text-sidebar-foreground lg:flex">
      <div className="px-4 py-5">
        <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
          Branch
        </div>
        <div className="mt-0.5 truncate text-sm font-semibold">
          {branchName}
        </div>
      </div>

      <nav className="flex-1 space-y-0.5 px-2">
        {NAV.map((item) => {
          const Icon = item.icon;
          const active =
            pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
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
        <div className="px-1 pb-2 text-xs text-muted-foreground">
          Signed in as{' '}
          <span className="font-medium text-foreground">{managerName}</span>
        </div>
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
