/**
 * Edge middleware — auth gate + role/route enforcement for EduFlow.
 *
 * Runs on every request that matches the matcher below. Refreshes the
 * Supabase session cookies (via `@supabase/ssr`), then applies the
 * permission map from `lib/auth/permissions.ts`.
 *
 * Behaviour:
 *  - Public path (login, 403, /api/health, static asset) → pass through.
 *  - No authenticated user → redirect to `/login?next=<encoded path>`.
 *  - Authenticated + on `/dashboard` → redirect to the role's home.
 *  - Authenticated + `isAllowed(role, path)` → pass through.
 *  - Authenticated + foreign route → redirect to `/403?from=<path>`.
 *
 * Issue: #16
 * Plan:  plans/2026-05-19-auth-rbac/high-risk/design.md
 */

import { NextResponse, type NextRequest } from 'next/server';

import { isAllowed, isPublicPath, roleHome } from '@/lib/auth/permissions';
import { getSessionRole } from '@/lib/auth/session';
import { createMiddlewareClient } from '@/lib/supabase/middleware';

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  // Always create the client so cookies refresh even on public paths — that
  // way a user who logs in elsewhere stays logged in here.
  const { supabase, response } = createMiddlewareClient(request);

  if (isPublicPath(pathname)) {
    return response;
  }

  // Per Supabase guidance, prefer `getUser()` (revalidates against the server)
  // over `getSession()` (trusts the cookie) when making authorisation
  // decisions.
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = '/login';
    loginUrl.search = '';
    loginUrl.searchParams.set('next', `${pathname}${search}`);
    return NextResponse.redirect(loginUrl);
  }

  const session = getSessionRole(user);
  if (!session) {
    // Authenticated but no role claim — treat as forbidden so we never serve
    // a role-scoped page without a verified role.
    const forbidden = request.nextUrl.clone();
    forbidden.pathname = '/403';
    forbidden.search = '';
    forbidden.searchParams.set('from', pathname);
    return NextResponse.redirect(forbidden);
  }

  if (pathname === '/dashboard') {
    const home = request.nextUrl.clone();
    home.pathname = roleHome(session.role);
    home.search = '';
    return NextResponse.redirect(home);
  }

  if (isAllowed(session.role, pathname)) {
    return response;
  }

  const forbidden = request.nextUrl.clone();
  forbidden.pathname = '/403';
  forbidden.search = '';
  forbidden.searchParams.set('from', pathname);
  return NextResponse.redirect(forbidden);
}

export const config = {
  matcher: [
    // Skip Next.js internals and common static asset extensions. The auth
    // gate still runs for every page + API route under the app router.
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
