/**
 * /branch-manager/schedule — weekly schedule grid (US-BM.1 AC).
 *
 * Issue: #19
 */

import { CalendarRange } from 'lucide-react';

import { requireRole } from '@/lib/auth/require-role';
import { getBranchWeeklySchedule } from '@/lib/data/branch-manager/schedule';
import { PageHeader } from '@/components/branch-manager/page-header';
import { WeeklyGrid } from '@/components/branch-manager/weekly-grid';

export const dynamic = 'force-dynamic';

export default async function BranchManagerSchedulePage() {
  const { session } = await requireRole('branch_manager');
  if (!session.branchId) {
    return (
      <p className="text-sm text-muted-foreground">
        Branch assignment missing — ask your chain owner.
      </p>
    );
  }
  const entries = await getBranchWeeklySchedule(session.branchId);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Timetable"
        title="Weekly schedule"
        description="All branch classes plotted on a Mon–Sun grid. Click any block to jump to its class detail."
      />
      {entries.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-muted/30 p-10 text-center">
          <CalendarRange
            className="mx-auto mb-3 size-8 text-muted-foreground"
            aria-hidden
          />
          <h2 className="font-heading text-base font-semibold">
            No active classes
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            Create classes from the Classes page; their weekly slots will
            appear here automatically.
          </p>
        </div>
      ) : (
        <WeeklyGrid entries={entries} />
      )}
      <p className="text-xs text-muted-foreground">
        Time conflicts when assigning a teacher are surfaced at the class
        form. Make-up sessions are not drawn here — see the Make-up requests
        queue.
      </p>
    </div>
  );
}
