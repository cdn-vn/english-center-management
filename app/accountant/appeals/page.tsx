/**
 * /accountant/appeals — open / resolved tabs (US-SC.5 receiving side).
 *
 * Issue: #23
 */

import { requireRole } from '@/lib/auth/require-role';
import {
  listOpenAppeals,
  listResolvedAppeals,
} from '@/lib/data/accountant/appeals';
import { formatVnd, formatDate } from '@/lib/format';
import { PageHeader } from '@/components/accountant/page-header';
import { ResolveAppealForm } from '@/components/accountant/resolve-appeal-form';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { AppealDetailRow } from '@/lib/data/accountant/types';

export default async function AppealsPage() {
  const { session } = await requireRole('accountant');
  const [open, resolved] = await Promise.all([
    listOpenAppeals(session.chainId),
    listResolvedAppeals(session.chainId),
  ]);

  return (
    <div>
      <PageHeader
        eyebrow="Accountant"
        title="Commission appeals"
        description="Review consultant disputes of claw-back decisions. Upholding an appeal reverses the claw-back."
      />

      <Tabs defaultValue="open">
        <TabsList>
          <TabsTrigger value="open">
            Open <span className="ml-1 text-xs text-muted-foreground">({open.length})</span>
          </TabsTrigger>
          <TabsTrigger value="resolved">
            Resolved{' '}
            <span className="ml-1 text-xs text-muted-foreground">({resolved.length})</span>
          </TabsTrigger>
        </TabsList>
        <TabsContent value="open">
          <OpenAppeals rows={open} />
        </TabsContent>
        <TabsContent value="resolved">
          <ResolvedAppeals rows={resolved} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function OpenAppeals({ rows }: { rows: AppealDetailRow[] }) {
  if (rows.length === 0) {
    return (
      <p className="rounded-xl border border-border bg-card px-4 py-8 text-center text-sm text-muted-foreground">
        No open appeals — you&apos;re caught up.
      </p>
    );
  }
  return (
    <ul className="space-y-4">
      {rows.map((a) => (
        <li key={a.id} className="rounded-xl border border-border bg-card p-4">
          <header className="flex flex-wrap items-baseline justify-between gap-3">
            <div>
              <div className="text-sm font-semibold">
                {a.consultant_name}{' '}
                <span className="text-muted-foreground">
                  · {a.student_name} · {a.class_name}
                </span>
              </div>
              <div className="text-xs text-muted-foreground">
                Submitted {formatDate(a.created_at)} ·{' '}
                {a.sessions_attended}/{a.claw_back_threshold} sessions ·{' '}
                Claw-back: {formatVnd(a.commission_amount)}
              </div>
            </div>
          </header>
          <p className="mt-3 rounded-md bg-muted/40 px-3 py-2 text-sm">
            {a.reason}
          </p>
          <div className="mt-4">
            <ResolveAppealForm
              appealId={a.id}
              formId={`resolve-${a.id}`}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

function ResolvedAppeals({ rows }: { rows: AppealDetailRow[] }) {
  if (rows.length === 0) {
    return (
      <p className="rounded-xl border border-border bg-card px-4 py-8 text-center text-sm text-muted-foreground">
        No resolved appeals yet.
      </p>
    );
  }
  return (
    <ul className="space-y-3">
      {rows.map((a) => (
        <li key={a.id} className="rounded-xl border border-border bg-card p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <div>
              <div className="text-sm font-medium">
                {a.consultant_name}{' '}
                <span className="text-muted-foreground">
                  · {a.student_name}
                </span>
              </div>
              <div className="text-xs text-muted-foreground">
                Decision: <span className="font-semibold uppercase">{a.status}</span>{' '}
                · {formatDate(a.decision_at)} · {formatVnd(a.commission_amount)}
              </div>
            </div>
          </div>
          {a.decision_reason ? (
            <p className="mt-2 text-xs text-muted-foreground">
              {a.decision_reason}
            </p>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
