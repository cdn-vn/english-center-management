/**
 * Edge-runtime Supabase client wired to a `NextRequest` / `NextResponse`
 * pair so the access/refresh cookies stay synchronised across the request
 * lifecycle (per Supabase SSR guidance).
 *
 * Returns BOTH the configured `supabase` client and the `response` object
 * the caller must continue to use — any cookie mutation we perform here
 * MUST be propagated to the eventual response.
 *
 * Issue: #16
 * Plan:  plans/2026-05-19-auth-rbac/high-risk/design.md
 */

import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

export function createMiddlewareClient(request: NextRequest) {
  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          response = NextResponse.next({
            request: {
              headers: request.headers,
            },
          });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  return { supabase, response };
}
