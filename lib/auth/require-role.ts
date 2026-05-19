/**
 * Server-only role guard used by chain-owner pages and server actions.
 *
 * The Edge middleware already gates URL prefixes (see middleware.ts), but
 * every server component and server action must ALSO verify the role
 * locally — defence in depth, and protection against direct action calls
 * that bypass middleware.
 *
 * Issue: #18
 */
import 'server-only';

import { redirect } from 'next/navigation';

import { createClient } from '@/lib/supabase/server';
import { getSessionRole, type SessionRole } from '@/lib/auth/session';
import type { UserRole } from '@/lib/types/database';

/**
 * Resolve the current user + session role and ensure the role matches the
 * `required` parameter. Redirects to /login or /403 on failure (never returns
 * a partial result).
 */
export async function requireRole(required: UserRole): Promise<{
  userId: string;
  session: SessionRole;
}> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  const session = getSessionRole(user);
  if (!session || session.role !== required) {
    redirect(`/403?from=%2F${required.replace(/_/g, '-')}`);
  }

  return { userId: user.id, session };
}
