/**
 * `/dashboard` — generic dashboard entry that fans out to the role home.
 *
 * The middleware already handles the redirect for authenticated users, but
 * this server component is a defence-in-depth fallback for any request that
 * somehow bypasses the matcher (e.g. direct RSC navigation).
 *
 * Issue: #16
 */

import { redirect } from 'next/navigation';

import { roleHome } from '@/lib/auth/permissions';
import { getSessionRole } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';

export default async function DashboardIndex() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  const session = getSessionRole(user);
  if (!session) {
    redirect('/403?from=%2Fdashboard');
  }

  redirect(roleHome(session.role));
}
