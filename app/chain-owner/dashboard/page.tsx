/**
 * `/chain-owner/dashboard` — placeholder.
 *
 * Real chain-owner UI ships with issues #18–#23. For now this page only
 * verifies the role (defence in depth — middleware already gated the route)
 * and renders a Welcome card + sign-out form.
 *
 * Issue: #16
 */

import { redirect } from 'next/navigation';

import { signOut } from '@/lib/auth/actions';
import { ROLE_LABEL } from '@/lib/auth/permissions';
import { getSessionRole } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

const REQUIRED_ROLE = 'chain_owner' as const;

export default async function ChainOwnerDashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/login');

  const session = getSessionRole(user);
  if (!session || session.role !== REQUIRED_ROLE) {
    redirect('/403?from=%2Fchain-owner%2Fdashboard');
  }

  const { data: profile } = await supabase
    .from('user_profiles')
    .select('full_name')
    .eq('id', user.id)
    .maybeSingle();

  const fullName = profile?.full_name ?? user.email ?? 'there';

  return (
    <main className="flex min-h-svh flex-1 items-center justify-center bg-background px-4 py-12 sm:px-6">
      <Card className="w-full max-w-lg">
        <CardHeader>
          <CardTitle className="text-xl">Welcome, {fullName}</CardTitle>
          <CardDescription>
            {ROLE_LABEL[REQUIRED_ROLE]} workspace · full functionality coming
            in upcoming releases.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action={signOut}>
            <Button type="submit" variant="outline" size="lg" className="h-10">
              Sign out
            </Button>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}
