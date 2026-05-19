/**
 * /parent layout — sidebar shell + role gate + child switcher.
 *
 * Defence-in-depth: middleware gates /parent/** to parent role; this RSC
 * re-verifies via `requireRole('parent')` before rendering anything.
 *
 * Issue: #22
 */

import type { ReactNode } from 'react';

import { requireRole } from '@/lib/auth/require-role';
import { createClient } from '@/lib/supabase/server';
import { listChildren } from '@/lib/data/parent/children';
import { ParentSidebar } from '@/components/parent/sidebar';
import { Toaster } from '@/components/ui/sonner';

export default async function ParentLayout({
  children,
}: {
  children: ReactNode;
}) {
  const { userId } = await requireRole('parent');

  const supabase = await createClient();
  const [{ data: profile }, childSummaries] = await Promise.all([
    supabase
      .from('user_profiles')
      .select('full_name')
      .eq('id', userId)
      .maybeSingle(),
    listChildren(userId),
  ]);

  return (
    <div className="flex min-h-svh bg-background">
      <ParentSidebar
        parentName={profile?.full_name ?? 'Parent'}
        childSummaries={childSummaries}
        selectedChildId={childSummaries[0]?.id ?? null}
      />
      <main className="flex min-w-0 flex-1 flex-col">
        <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
          {children}
        </div>
      </main>
      <Toaster richColors position="top-right" />
    </div>
  );
}
