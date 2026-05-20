/**
 * /sales-consultant/leads/[id] — detail view with interaction log + stage
 * picker (US-SC.1).
 *
 * Issue: #20
 */

import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ArrowRight } from 'lucide-react';

import { requireRole } from '@/lib/auth/require-role';
import { getLeadById } from '@/lib/data/sales-consultant/leads';
import { formatDate } from '@/lib/format';
import { PageHeader } from '@/components/sales-consultant/page-header';
import { LeadStageBadge } from '@/components/sales-consultant/lead-stage-badge';
import { LogInteractionForm } from '@/components/sales-consultant/log-interaction-form';
import { MoveStageForm } from '@/components/sales-consultant/move-stage-form';
import { Button } from '@/components/ui/button';
import {
  LEAD_SOURCE_LABEL,
} from '@/lib/data/sales-consultant/types';

export default async function LeadDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { userId } = await requireRole('sales_consultant');
  const lead = await getLeadById(userId, id);
  if (!lead) notFound();

  const canEnroll = lead.stage === 'contract_signed' || lead.stage === 'interested';

  return (
    <div>
      <Link
        href="/sales-consultant/leads"
        className="mb-3 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-3.5" aria-hidden /> Back to pipeline
      </Link>
      <PageHeader
        eyebrow="Lead"
        title={lead.prospect_name}
        description={`${LEAD_SOURCE_LABEL[lead.source]} · added ${formatDate(lead.created_at)}`}
        action={
          canEnroll ? (
            <Link
              href={`/sales-consultant/enrollments/new?leadId=${lead.id}`}
            >
              <Button size="sm">
                Sign contract <ArrowRight className="size-3.5" aria-hidden />
              </Button>
            </Link>
          ) : null
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="space-y-4 lg:col-span-2">
          <div className="rounded-xl border border-border bg-card p-4">
            <h2 className="text-sm font-semibold tracking-tight">Contact</h2>
            <dl className="mt-2 grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs uppercase text-muted-foreground">
                  Phone
                </dt>
                <dd className="font-medium">{lead.phone ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase text-muted-foreground">
                  Email
                </dt>
                <dd className="font-medium">{lead.email ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase text-muted-foreground">
                  Source
                </dt>
                <dd className="font-medium">
                  {LEAD_SOURCE_LABEL[lead.source]}
                </dd>
              </div>
              <div>
                <dt className="text-xs uppercase text-muted-foreground">
                  Interested in
                </dt>
                <dd className="font-medium">
                  {lead.interested_curriculum ?? '—'}
                </dd>
              </div>
            </dl>
          </div>

          <div>
            <h2 className="mb-2 text-sm font-semibold tracking-tight">
              Log an interaction
            </h2>
            <LogInteractionForm leadId={lead.id} />
          </div>

          <div>
            <h2 className="mb-2 text-sm font-semibold tracking-tight">
              History ({lead.interactions.length})
            </h2>
            {lead.interactions.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border bg-card px-4 py-6 text-center text-sm text-muted-foreground">
                No interactions logged yet. Log the first call or demo above.
              </p>
            ) : (
              <ol className="space-y-2">
                {[...lead.interactions].reverse().map((entry, idx) => (
                  <li
                    key={`${entry.date}-${idx}`}
                    className="rounded-xl border border-border bg-card p-3 text-sm"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                      <span className="font-medium capitalize">
                        {entry.type}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {formatDate(entry.date)}
                      </span>
                    </div>
                    <p className="mt-1 whitespace-pre-wrap text-foreground/90">
                      {entry.notes || '(no notes)'}
                    </p>
                    {entry.next_follow_up ? (
                      <p className="mt-1 text-xs text-muted-foreground">
                        Next follow-up: {formatDate(entry.next_follow_up)}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ol>
            )}
          </div>
        </section>

        <aside className="space-y-4">
          <div className="rounded-xl border border-border bg-card p-4">
            <div className="mb-2 text-xs uppercase text-muted-foreground">
              Current stage
            </div>
            <LeadStageBadge stage={lead.stage} />
            <div className="mt-4">
              <MoveStageForm leadId={lead.id} current={lead.stage} />
            </div>
          </div>
          {lead.enrollment_id ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm dark:border-emerald-900/40 dark:bg-emerald-950/30">
              <p className="font-medium text-emerald-900 dark:text-emerald-200">
                Enrolled
              </p>
              <p className="mt-1 text-emerald-900/80 dark:text-emerald-200/80">
                Commission accrued — see the Commissions tab.
              </p>
            </div>
          ) : null}
          {lead.dropped_reason ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm dark:border-rose-900/40 dark:bg-rose-950/30">
              <p className="font-medium">Dropped</p>
              <p className="mt-1 text-muted-foreground">{lead.dropped_reason}</p>
            </div>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
