/**
 * /student layout — sidebar shell + role gate.
 *
 * Issue: #22
 */

import type { ReactNode } from 'react';

import { requireRole } from '@/lib/auth/require-role';
import { createClient } from '@/lib/supabase/server';
import { StudentSidebar } from '@/components/student/sidebar';
import { Toaster } from '@/components/ui/sonner';

export default async function StudentLayout({
  children,
}: {
  children: ReactNode;
}) {
  const { userId } = await requireRole('student');

  const supabase = await createClient();
  const { data: profile } = await supabase
    .from('user_profiles')
    .select('full_name')
    .eq('id', userId)
    .maybeSingle();

  return (
    <div className="flex min-h-svh bg-background">
      <StudentSidebar studentName={profile?.full_name ?? 'Student'} />
      <main className="flex min-w-0 flex-1 flex-col">
        <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
          {children}
        </div>
      </main>
      <Toaster richColors position="top-right" />
    </div>
  );
}
