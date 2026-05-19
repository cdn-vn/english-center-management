/**
 * /chain-owner/teachers — teacher utilization + leave exception report
 * (US-CO.3).
 *
 * Issue: #18
 */

import { requireRole } from '@/lib/auth/require-role';
import { getChainSettings } from '@/lib/data/chain-owner/settings';
import { listTeacherUtilization } from '@/lib/data/chain-owner/teachers';
import { PageHeader } from '@/components/chain-owner/page-header';
import { LeaveThresholdForm } from '@/components/chain-owner/leave-threshold-form';
import { TeacherUtilizationTable } from '@/components/chain-owner/teacher-utilization-table';

export const dynamic = 'force-dynamic';

export default async function ChainOwnerTeachersPage() {
  const { session } = await requireRole('chain_owner');
  const settings = await getChainSettings(session.chainId);
  const rows = await listTeacherUtilization(
    session.chainId,
    settings.leaveExceptionThreshold,
  );

  const flaggedCount = rows.filter((r) => r.flagged).length;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Operations"
        title="Teachers & leave"
        description={`YTD approved leave + absence percentage per teacher. ${flaggedCount} flagged above the ${settings.leaveExceptionThreshold.toFixed(
          1,
        )}% threshold.`}
        action={
          <LeaveThresholdForm
            currentThreshold={settings.leaveExceptionThreshold}
          />
        }
      />
      <TeacherUtilizationTable
        rows={rows}
        threshold={settings.leaveExceptionThreshold}
      />
    </div>
  );
}
