/**
 * /chain-owner layout — sidebar shell + role gate.
 *
 * Defence-in-depth: middleware already gates the prefix, but this RSC
 * verifies the role itself before rendering any chain-owner page.
 *
 * Issue: #18
 */

import type { ReactNode } from 'react';

import { requireRole } from '@/lib/auth/require-role';
import { createClient } from '@/lib/supabase/server';
import { ChainOwnerSidebar } from '@/components/chain-owner/sidebar';
import { Toaster } from '@/components/ui/sonner';

export default async function ChainOwnerLayout({
  children,
}: {
  children: ReactNode;
}) {
  const { userId, session } = await requireRole('chain_owner');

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
      <ChainOwnerSidebar
        chainName={chain?.name ?? 'Chain'}
        ownerName={profile?.full_name ?? 'Chain owner'}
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
