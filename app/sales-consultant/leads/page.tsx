/**
 * /sales-consultant/leads — kanban pipeline view (US-SC.1).
 *
 * Issue: #20
 */

import { requireRole } from '@/lib/auth/require-role';
import { getKanbanForConsultant } from '@/lib/data/sales-consultant/leads';
import { PageHeader } from '@/components/sales-consultant/page-header';
import { LeadKanban } from '@/components/sales-consultant/lead-kanban';
import { CreateLeadDialog } from '@/components/sales-consultant/create-lead-dialog';

export default async function SalesLeadsKanbanPage() {
  const { userId } = await requireRole('sales_consultant');
  const columns = await getKanbanForConsultant(userId);

  return (
    <div>
      <PageHeader
        eyebrow="Pipeline"
        title="Lead kanban"
        description="Drag a card to move it between stages. Click any lead to see its history."
        action={<CreateLeadDialog />}
      />
      <LeadKanban columns={columns} />
    </div>
  );
}
