/**
 * /teacher layout — sidebar shell + role gate.
 *
 * Defence-in-depth: the Edge middleware already restricts /teacher/** to
 * users holding the teacher role, but this RSC re-verifies the JWT claim
 * via `requireRole('teacher')` before rendering any child.
 *
 * Issue: #21
 */

import type { ReactNode } from 'react';

import { requireRole } from '@/lib/auth/require-role';
import { createClient } from '@/lib/supabase/server';
import { TeacherSidebar } from '@/components/teacher/sidebar';
import { Toaster } from '@/components/ui/sonner';

export default async function TeacherLayout({
  children,
}: {
  children: ReactNode;
}) {
  const { userId, session } = await requireRole('teacher');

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
      <TeacherSidebar
        branchName={branchName}
        teacherName={profile?.full_name ?? 'Teacher'}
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
