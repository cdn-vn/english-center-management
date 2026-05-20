/**
 * /sales-consultant/appeals — file + track claw-back appeals (US-SC.5).
 *
 * Issue: #20
 */

import { requireRole } from '@/lib/auth/require-role';
import {
  getClawedBackCommissionsForAppeal,
  listAppealsForConsultant,
} from '@/lib/data/sales-consultant/appeals';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { PageHeader } from '@/components/sales-consultant/page-header';
import { AppealForm } from '@/components/sales-consultant/appeal-form';
import { APPEAL_STATUS_LABEL } from '@/lib/data/sales-consultant/types';
import type { CommissionAppealStatus } from '@/lib/types/database';

const STATUS_CLASS: Record<CommissionAppealStatus, string> = {
  open:
    'bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-950/30 dark:text-amber-200',
  upheld:
    'bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-200',
  rejected:
    'bg-rose-50 text-rose-800 ring-rose-200 dark:bg-rose-950/30 dark:text-rose-200',
};

export default async function AppealsPage() {
  const { userId } = await requireRole('sales_consultant');
  const [appeals, candidates] = await Promise.all([
    listAppealsForConsultant(userId),
    getClawedBackCommissionsForAppeal(userId),
  ]);

  return (
    <div>
      <PageHeader
        eyebrow="Appeals"
        title="Claw-back disputes"
        description="If you believe a claw-back was incorrect, submit an appeal. The accountant reviews the attendance log and decides."
      />

      <section aria-labelledby="new-appeal" className="mb-8">
        <h2
          id="new-appeal"
          className="mb-2 text-sm font-semibold tracking-tight"
        >
          File a new appeal
        </h2>
        <AppealForm candidates={candidates} />
      </section>

      <section aria-labelledby="mailbox">
        <h2 id="mailbox" className="mb-2 text-sm font-semibold tracking-tight">
          Mailbox ({appeals.length})
        </h2>
        {appeals.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border bg-card px-4 py-6 text-center text-sm text-muted-foreground">
            You haven&apos;t filed any appeals.
          </p>
        ) : (
          <ul className="space-y-2">
            {appeals.map((appeal) => (
              <li
                key={appeal.id}
                className="rounded-xl border border-border bg-card p-4 text-sm"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <span className="text-xs text-muted-foreground">
                    Filed {formatDate(appeal.created_at)}
                  </span>
                  <span
                    className={cn(
                      'inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset',
                      STATUS_CLASS[appeal.status],
                    )}
                  >
                    {APPEAL_STATUS_LABEL[appeal.status]}
                  </span>
                </div>
                <p className="mt-2 whitespace-pre-wrap text-foreground/90">
                  {appeal.reason}
                </p>
                {appeal.status !== 'open' ? (
                  <div className="mt-3 rounded-md border border-border bg-muted/30 px-3 py-2 text-xs">
                    <div className="font-medium">
                      Decision · {formatDate(appeal.decision_at)}
                    </div>
                    {appeal.decision_reason ? (
                      <p className="mt-1 text-muted-foreground">
                        {appeal.decision_reason}
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
