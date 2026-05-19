/**
 * /branch-manager layout — sidebar shell + role gate.
 *
 * Defence-in-depth: middleware already gates the prefix, but this RSC
 * verifies the role itself before rendering any branch-manager page.
 *
 * Issue: #19
 */

import type { ReactNode } from 'react';

import { requireRole } from '@/lib/auth/require-role';
import { createClient } from '@/lib/supabase/server';
import { BranchManagerSidebar } from '@/components/branch-manager/sidebar';
import { Toaster } from '@/components/ui/sonner';

export default async function BranchManagerLayout({
  children,
}: {
  children: ReactNode;
}) {
  const { userId, session } = await requireRole('branch_manager');

  const supabase = await createClient();
  const [{ data: profile }, branchRes] = await Promise.all([
    supabase
      .from('user_profiles')
      .select('full_name')
      .eq('id', userId)
      .maybeSingle(),
    session.branchId
      ? supabase
          .from('branches')
          .select('name')
          .eq('id', session.branchId)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const branchName =
    (branchRes as { data: { name: string } | null }).data?.name ?? 'Branch';

  return (
    <div className="flex min-h-svh bg-background">
      <BranchManagerSidebar
        branchName={branchName}
        managerName={profile?.full_name ?? 'Branch manager'}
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
