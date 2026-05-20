/**
 * /accountant layout — sidebar shell + role gate.
 *
 * Defence-in-depth: middleware already gates the prefix, but this RSC verifies
 * the role itself before rendering any page.
 *
 * Issue: #23
 */

import type { ReactNode } from 'react';

import { requireRole } from '@/lib/auth/require-role';
import { createClient } from '@/lib/supabase/server';
import { AccountantSidebar } from '@/components/accountant/sidebar';
import { Toaster } from '@/components/ui/sonner';

export default async function AccountantLayout({
  children,
}: {
  children: ReactNode;
}) {
  const { userId, session } = await requireRole('accountant');

  const supabase = await createClient();
  const [{ data: profile }, { data: chain }] = await Promise.all([
    supabase
      .from('user_profiles')
      .select('full_name')
      .eq('id', userId)
      .maybeSingle(),
    supabase
      .from('chains')
      .select('name')
      .eq('id', session.chainId)
      .maybeSingle(),
  ]);

  return (
    <div className="flex min-h-svh bg-background">
      <AccountantSidebar
        chainName={chain?.name ?? 'Chain'}
        accountantName={profile?.full_name ?? 'Accountant'}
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
