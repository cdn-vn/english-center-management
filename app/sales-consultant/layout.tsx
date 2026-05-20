/**
 * /sales-consultant layout — sidebar shell + role gate.
 *
 * Defence-in-depth: middleware already gates the prefix, but this RSC verifies
 * the role itself before rendering any page.
 *
 * Issue: #20
 */

import type { ReactNode } from 'react';

import { requireRole } from '@/lib/auth/require-role';
import { createClient } from '@/lib/supabase/server';
import { SalesConsultantSidebar } from '@/components/sales-consultant/sidebar';
import { Toaster } from '@/components/ui/sonner';

export default async function SalesConsultantLayout({
  children,
}: {
  children: ReactNode;
}) {
  const { userId, session } = await requireRole('sales_consultant');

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
      <SalesConsultantSidebar
        branchName={branchName}
        consultantName={profile?.full_name ?? 'Sales consultant'}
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
