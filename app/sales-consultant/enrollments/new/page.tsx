/**
 * /sales-consultant/enrollments/new — sign a new enrollment contract
 * (US-SC.2).
 *
 * Issue: #20
 */

import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

import { requireRole } from '@/lib/auth/require-role';
import {
  getActiveSalesConsultantRule,
  listAvailableClasses,
  listBranchStudents,
} from '@/lib/data/sales-consultant/enrollments';
import { getLeadById } from '@/lib/data/sales-consultant/leads';
import { PageHeader } from '@/components/sales-consultant/page-header';
import { NonRefundableBanner } from '@/components/portal/non-refundable-banner';
import { EnrollmentForm } from '@/components/sales-consultant/enrollment-form';

export default async function NewEnrollmentPage({
  searchParams,
}: {
  searchParams: Promise<{ leadId?: string }>;
}) {
  const { userId, session } = await requireRole('sales_consultant');
  const { leadId } = await searchParams;

  if (!session.branchId) {
    return (
      <div>
        <PageHeader title="Cannot create enrollment" />
        <p className="text-sm text-muted-foreground">
          Your account is not assigned to a branch. Contact your branch
          manager.
        </p>
      </div>
    );
  }

  const [classes, students, rule, lead] = await Promise.all([
    listAvailableClasses(session.branchId),
    listBranchStudents(session.branchId),
    getActiveSalesConsultantRule(session.chainId),
    leadId ? getLeadById(userId, leadId) : Promise.resolve(null),
  ]);

  return (
    <div>
      {lead ? (
        <Link
          href={`/sales-consultant/leads/${lead.id}`}
          className="mb-3 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" aria-hidden /> Back to {lead.prospect_name}
        </Link>
      ) : (
        <Link
          href="/sales-consultant/leads"
          className="mb-3 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" aria-hidden /> Back to pipeline
        </Link>
      )}

      <PageHeader
        eyebrow="Enrollment contract"
        title={
          lead ? `Sign contract for ${lead.prospect_name}` : 'New enrollment'
        }
        description="Choose the student and class. Tuition is prepaid 3–6 months and non-refundable."
      />

      <div className="mb-5">
        <NonRefundableBanner />
      </div>

      <div className="rounded-xl border border-border bg-card p-5">
        <EnrollmentForm
          classes={classes}
          students={students}
          leadId={lead?.id ?? null}
          ruleRate={rule?.rate ?? null}
          ruleVersion={rule?.version ?? null}
        />
      </div>
    </div>
  );
}
