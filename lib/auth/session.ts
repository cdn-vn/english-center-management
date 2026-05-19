/**
 * Session-claim reader.
 *
 * Parses the EduFlow JWT claims emitted by `custom_access_token_hook`
 * (see supabase/migrations/20260519000800_08_auth_hook.sql). The hook
 * mirrors the role/chain/branch claims into the top-level claims payload
 * AND `app_metadata`; the Supabase JS client exposes the latter on
 * `user.app_metadata`, which is server-controlled and therefore the
 * ONLY trusted source for authorization claims.
 *
 * SECURITY: We intentionally do NOT fall back to `user.user_metadata`.
 * `user_metadata` is writable by the authenticated client via
 * `supabase.auth.updateUser({ data: { ... } })`, so reading role claims
 * from it would let any logged-in user grant themselves an arbitrary
 * role. See review of #16 (privilege-escalation C1).
 *
 * Issue: #16
 */

import type { User } from '@supabase/supabase-js';

import type { UserRole } from '@/lib/types/database';

const VALID_ROLES: ReadonlySet<UserRole> = new Set<UserRole>([
  'chain_owner',
  'branch_manager',
  'sales_consultant',
  'teacher',
  'accountant',
  'parent',
  'student',
]);

export interface SessionRole {
  role: UserRole;
  chainId: string;
  branchId: string | null;
}

/**
 * Narrow check that a string is a known `UserRole` literal.
 */
export function isUserRole(value: unknown): value is UserRole {
  return typeof value === 'string' && VALID_ROLES.has(value as UserRole);
}

/**
 * Reads the EduFlow role claims off a Supabase `User`. Returns `null` when no
 * user was supplied OR when the JWT claim hook has not yet populated the
 * `user_role` claim in `app_metadata` (e.g. first sign-in before the profile
 * row exists).
 *
 * Claims are read ONLY from `user.app_metadata`. `user.user_metadata` is
 * client-writable and is NEVER consulted for authorization decisions.
 *
 * Logs a single structured warning to `console.error` for unexpected shapes
 * so observability does not depend on the caller (see design.md §
 * Observability). Never logs PII — only the user id.
 */
export function getSessionRole(user: User | null): SessionRole | null {
  if (!user) return null;

  const fromApp = readClaims(user.app_metadata);
  if (fromApp) return fromApp;

  console.error('[auth] session claims missing user_role in app_metadata', {
    user_id: user.id,
  });
  return null;
}

function readClaims(source: unknown): SessionRole | null {
  if (!source || typeof source !== 'object') return null;
  const bag = source as Record<string, unknown>;

  const role = bag.user_role;
  if (!isUserRole(role)) return null;

  const chainId = bag.chain_id;
  if (typeof chainId !== 'string' || chainId.length === 0) return null;

  const branchRaw = bag.branch_id;
  const branchId =
    branchRaw === null || branchRaw === undefined
      ? null
      : typeof branchRaw === 'string' && branchRaw.length > 0
        ? branchRaw
        : null;

  return { role, chainId, branchId };
}
