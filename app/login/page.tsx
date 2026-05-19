/**
 * `/login` — public sign-in page.
 *
 * Server component shell that renders the client `LoginForm`. Reads the
 * optional `?next=` query and forwards it through a hidden input so a
 * deep-linked unauthenticated visit returns to its original destination
 * after sign-in (subject to `isAllowed`).
 *
 * Visual direction: Minimalism & Swiss Style — recommended by
 * `ui-ux-pro-max` for SaaS sign-in. Generous whitespace, single accent
 * (the primary token), no decorative shadows. WCAG AA contrast preserved
 * via the shadcn token system.
 *
 * Issue: #16
 */

import Link from 'next/link';

import { LoginForm } from './login-form';

export const metadata = {
  title: 'Sign in · EduFlow',
  description:
    'EduFlow management console for Vietnamese English center chains.',
};

interface LoginPageProps {
  searchParams: Promise<{ next?: string }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const next = typeof params.next === 'string' ? params.next : '';

  return (
    <main className="relative flex min-h-svh flex-1 items-center justify-center bg-background px-4 py-12 sm:px-6">
      {/* Subtle decorative gradient — single accent, no shadows, Swiss style. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top,theme(colors.muted/40),transparent_70%)]"
      />

      <div className="grid w-full max-w-md gap-10">
        <header className="flex flex-col items-center gap-3 text-center">
          <Link
            href="/login"
            className="inline-flex items-center gap-2 text-base font-semibold tracking-tight text-foreground"
            aria-label="EduFlow home"
          >
            <span
              aria-hidden
              className="inline-flex size-7 items-center justify-center rounded-md bg-primary text-primary-foreground"
            >
              <span className="text-sm font-bold leading-none">E</span>
            </span>
            <span>EduFlow</span>
          </Link>
          <div className="flex flex-col gap-1">
            <h1 className="font-heading text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              Sign in to your center
            </h1>
            <p className="text-sm text-muted-foreground">
              English center management for multi-branch chains.
            </p>
          </div>
        </header>

        <section
          aria-labelledby="login-heading"
          className="rounded-2xl border border-border bg-card p-6 sm:p-8"
        >
          <h2 id="login-heading" className="sr-only">
            Email and password
          </h2>
          <LoginForm next={next} />
        </section>

        <footer className="flex flex-col items-center gap-1 text-center text-xs text-muted-foreground">
          <p>
            Trouble signing in? Contact your chain owner or branch manager.
          </p>
          <p>
            EduFlow · For internal staff and registered families only.
          </p>
        </footer>
      </div>
    </main>
  );
}
