'use server';

/**
 * Server actions for sign-in and sign-out.
 *
 * `signInWithEmail` and `signOut` are the only entry points clients use to
 * mutate the session. They wrap the Supabase Auth SDK and centralise the
 * redirect-after-auth logic so callers cannot forget to validate the `next`
 * query param.
 *
 * Issue: #16
 */

import { redirect } from 'next/navigation';

import { createClient } from '@/lib/supabase/server';
import { isAllowed, roleHome } from '@/lib/auth/permissions';
import { getSessionRole } from '@/lib/auth/session';

export interface SignInResult {
  error?: string;
}

const GENERIC_CREDENTIAL_ERROR = 'Invalid email or password.';
const GENERIC_FAILURE = 'Unable to sign in right now. Please try again.';

/**
 * Sign in with email + password. On success this function never returns —
 * it always issues a `redirect`. On failure it returns a safe, user-facing
 * error string (Supabase's raw `message` is intentionally hidden so we do
 * not leak credential-stuffing signal).
 */
export async function signInWithEmail(
  formData: FormData
): Promise<SignInResult> {
  const email = String(formData.get('email') ?? '').trim();
  const password = String(formData.get('password') ?? '');
  const nextRaw = formData.get('next');
  const rawNext =
    typeof nextRaw === 'string' && nextRaw.length > 0 ? nextRaw : '';
  // Open-redirect hardening: only accept same-origin absolute paths. Anything
  // that does not start with `/`, or that starts with `//` (protocol-relative,
  // some parsers treat as external) is dropped to '' so we fall back to the
  // role's home.
  const next =
    rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '';

  if (!email || !password) {
    return { error: 'Email and password are required.' };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error || !data?.user) {
    if (error) {
      console.error('[auth] sign-in failed', {
        email_domain: email.split('@')[1] ?? 'unknown',
        code: error.status ?? error.code ?? 'unknown',
      });
    }
    // Most Supabase auth failures collapse to "Invalid login credentials".
    // Map anything that smells like a credential failure to a single
    // user-facing string; surface a generic retry message otherwise.
    const status = error?.status ?? 0;
    if (status === 400 || status === 401 || status === 422) {
      return { error: GENERIC_CREDENTIAL_ERROR };
    }
    return { error: GENERIC_FAILURE };
  }

  const session = getSessionRole(data.user);
  if (!session) {
    // The JWT hook should always emit user_role for seeded users. If it does
    // not, the user has no profile yet — bounce them to the generic dashboard
    // entry which will 403 cleanly rather than landing on an invalid route.
    redirect('/dashboard');
  }

  const target =
    next && isAllowed(session.role, next) ? next : roleHome(session.role);

  redirect(target);
}

/**
 * Sign the current user out and bounce to the login screen.
 * Always redirects — never returns.
 */
export async function signOut(): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut();
  if (error) {
    console.error('[auth] sign-out failed', {
      code: error.status ?? error.code ?? 'unknown',
    });
  }
  redirect('/login');
}
