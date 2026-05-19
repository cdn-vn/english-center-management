/**
 * `/403` — public "Forbidden" page.
 *
 * Reached when an authenticated user attempts a route outside their role
 * scope (the middleware redirects here with `?from=<path>`). Renders the
 * offending path verbatim (Next.js escapes — no markup injection), a link
 * back to the role dashboard router, and a sign-out form.
 *
 * Issue: #16
 */

import Link from 'next/link';

import { signOut } from '@/lib/auth/actions';
import { Button, buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export const metadata = {
  title: 'Forbidden · EduFlow',
};

interface ForbiddenPageProps {
  searchParams: Promise<{ from?: string }>;
}

export default async function ForbiddenPage({ searchParams }: ForbiddenPageProps) {
  const params = await searchParams;
  const from = typeof params.from === 'string' ? params.from : '';

  return (
    <main className="flex min-h-svh flex-1 items-center justify-center bg-background px-4 py-12 sm:px-6">
      <div className="grid w-full max-w-md gap-6 text-center">
        <p className="font-mono text-xs uppercase tracking-[0.18em] text-muted-foreground">
          Error 403
        </p>
        <div className="flex flex-col gap-2">
          <h1 className="font-heading text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            Forbidden
          </h1>
          <p className="text-sm text-muted-foreground">
            This page isn&rsquo;t available for your role.
          </p>
          {from ? (
            <p className="text-xs text-muted-foreground">
              Requested path:{' '}
              <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[0.7rem] text-foreground">
                {from}
              </code>
            </p>
          ) : null}
        </div>

        <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
          <Link
            href="/dashboard"
            className={cn(
              buttonVariants({ size: 'lg' }),
              'h-10 w-full px-4 sm:w-auto'
            )}
          >
            Return to dashboard
          </Link>
          <form action={signOut} className="w-full sm:w-auto">
            <Button
              type="submit"
              variant="outline"
              size="lg"
              className="h-10 w-full px-4 sm:w-auto"
            >
              Sign out
            </Button>
          </form>
        </div>
      </div>
    </main>
  );
}
