/**
 * Role → route permission map for EduFlow.
 *
 * Single source of truth for which role can access which URL prefix. Both the
 * Edge middleware and the per-page server-component guards consume this
 * module so the authorisation rules stay consistent.
 *
 * Issue: #16
 * Plan:  plans/2026-05-19-auth-rbac/high-risk/design.md
 */

import type { UserRole } from '@/lib/types/database';

// ----------------------------------------------------------------------------
// Static maps — never mutated at runtime.
// ----------------------------------------------------------------------------

/**
 * Where each role lands after a successful sign-in.
 * Must stay aligned with the dashboard routes under `app/{prefix}/dashboard/`.
 */
export const ROLE_HOME: Record<UserRole, string> = {
  chain_owner: '/chain-owner/dashboard',
  branch_manager: '/branch-manager/dashboard',
  sales_consultant: '/sales-consultant/dashboard',
  teacher: '/teacher/dashboard',
  accountant: '/accountant/dashboard',
  parent: '/parent/dashboard',
  student: '/student/dashboard',
};

/**
 * Top-level path prefix each role owns. A request to any URL starting with
 * the prefix must be made by a user holding the matching role.
 */
export const ROLE_PREFIX: Record<UserRole, string> = {
  chain_owner: '/chain-owner',
  branch_manager: '/branch-manager',
  sales_consultant: '/sales-consultant',
  teacher: '/teacher',
  accountant: '/accountant',
  parent: '/parent',
  student: '/student',
};

/**
 * Human-readable role labels. Used in placeholders/dashboard headings.
 */
export const ROLE_LABEL: Record<UserRole, string> = {
  chain_owner: 'Chain Owner',
  branch_manager: 'Branch Manager',
  sales_consultant: 'Sales Consultant',
  teacher: 'Teacher',
  accountant: 'Accountant',
  parent: 'Parent',
  student: 'Student',
};

/**
 * Paths that are reachable regardless of role (still require authentication
 * unless explicitly in `PUBLIC_PATHS`).
 */
const SHARED_AUTHENTICATED_PATHS = new Set<string>([
  '/dashboard',
  '/403',
]);

/**
 * Paths that bypass the auth gate entirely (login screen, error pages,
 * platform endpoints used by uptime probes).
 */
const PUBLIC_EXACT_PATHS = new Set<string>([
  '/login',
  '/403',
  '/api/health',
]);

/**
 * Path prefixes that are always public (static assets, build artifacts).
 */
const PUBLIC_PREFIXES = [
  '/_next/',
  '/favicon.ico',
];

// ----------------------------------------------------------------------------
// Pure helpers (no I/O — safe for Edge runtime + unit tests).
// ----------------------------------------------------------------------------

/**
 * Returns the role's landing page after sign-in.
 */
export function roleHome(role: UserRole): string {
  return ROLE_HOME[role];
}

/**
 * Returns true when `pathname` does not require authentication at all.
 * Used by the middleware to short-circuit the cookie/session check.
 */
export function isPublicPath(pathname: string): boolean {
  if (PUBLIC_EXACT_PATHS.has(pathname)) return true;
  for (const prefix of PUBLIC_PREFIXES) {
    if (pathname === prefix || pathname.startsWith(prefix)) return true;
  }
  return false;
}

/**
 * Returns true when an authenticated user holding `role` may access
 * `pathname`. Same-prefix matches and shared authenticated paths return true;
 * everything else (including foreign role prefixes) returns false.
 *
 * Public paths also return true so callers can use `isAllowed` as a single
 * gate without first checking `isPublicPath`.
 */
export function isAllowed(role: UserRole, pathname: string): boolean {
  if (isPublicPath(pathname)) return true;
  if (SHARED_AUTHENTICATED_PATHS.has(pathname)) return true;

  const ownPrefix = ROLE_PREFIX[role];
  if (pathname === ownPrefix) return true;
  if (pathname.startsWith(`${ownPrefix}/`)) return true;

  return false;
}
