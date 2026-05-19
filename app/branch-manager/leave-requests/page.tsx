/**
 * /branch-manager/leave-requests — teacher leave approval queue (US-BM.3).
 *
 * Issue: #19
 */

import { CalendarOff } from 'lucide-react';

import { requireRole } from '@/lib/auth/require-role';
import { listBranchTeachers } from '@/lib/data/branch-manager/classes';
import { listBranchLeaveRequests } from '@/lib/data/branch-manager/leave-requests';
import { formatDate } from '@/lib/format';
import { PageHeader } from '@/components/branch-manager/page-header';
import { LeaveDecisionForm } from '@/components/branch-manager/leave-decision-form';
import { Badge } from '@/components/ui/badge';
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

export const dynamic = 'force-dynamic';

const STATUS_LABEL: Record<string, string> = {
  pending: 'Pending',
  approved: 'Approved',
  denied: 'Denied',
  used: 'Used',
};

const STATUS_TONE: Record<string, 'default' | 'destructive' | 'outline'> = {
  approved: 'default',
  denied: 'destructive',
  pending: 'outline',
  used: 'outline',
};

export default async function BranchManagerLeaveRequestsPage() {
  const { session } = await requireRole('branch_manager');
  if (!session.branchId) {
    return (
      <p className="text-sm text-muted-foreground">
        Branch assignment missing — ask your chain owner.
      </p>
    );
  }
  const [pending, approved, denied, teachers] = await Promise.all([
    listBranchLeaveRequests(session.branchId, 'pending'),
    listBranchLeaveRequests(session.branchId, 'approved'),
    listBranchLeaveRequests(session.branchId, 'denied'),
    listBranchTeachers(session.branchId),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Staffing"
        title="Teacher leave requests"
        description="Approve with a substitute or deny with a reason. Conflicts with existing assignments are checked automatically."
      />

      <Tabs defaultValue="pending">
        <TabsList>
          <TabsTrigger value="pending">
            Pending{' '}
            <span className="ml-1 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
              {pending.length}
            </span>
          </TabsTrigger>
          <TabsTrigger value="approved">
            Approved{' '}
            <span className="ml-1 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
              {approved.length}
            </span>
          </TabsTrigger>
          <TabsTrigger value="denied">
            Denied{' '}
            <span className="ml-1 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
              {denied.length}
            </span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="pending">
          {pending.length === 0 ? (
            <EmptyState message="No pending leave requests." />
          ) : (
            <RequestTable rows={pending} teachers={teachers} editable />
          )}
        </TabsContent>
        <TabsContent value="approved">
          {approved.length === 0 ? (
            <EmptyState message="No approved leave requests." />
          ) : (
            <RequestTable rows={approved} teachers={teachers} />
          )}
        </TabsContent>
        <TabsContent value="denied">
          {denied.length === 0 ? (
            <EmptyState message="No denied leave requests." />
          ) : (
            <RequestTable rows={denied} teachers={teachers} />
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="rounded-xl border border-dashed border-border bg-muted/30 p-10 text-center">
      <CalendarOff
        className="mx-auto mb-3 size-8 text-muted-foreground"
        aria-hidden
      />
      <p className="text-sm text-muted-foreground">{message}</p>
    </div>
  );
}

function RequestTable({
  rows,
  teachers,
  editable = false,
}: {
  rows: Awaited<ReturnType<typeof listBranchLeaveRequests>>;
  teachers: Array<{ id: string; full_name: string }>;
  editable?: boolean;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <Table>
        <TableHeader className="bg-muted/40">
          <TableRow>
            <TableHead>Teacher</TableHead>
            <TableHead>Dates</TableHead>
            <TableHead>Reason</TableHead>
            <TableHead>Substitute</TableHead>
            <TableHead>Status</TableHead>
            {editable ? <TableHead className="text-right">Action</TableHead> : null}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.id}>
              <TableCell className="font-medium">
                {r.teacher_full_name}
              </TableCell>
              <TableCell className="text-sm tabular-nums">
                {formatDate(r.from_date)} → {formatDate(r.to_date)}
              </TableCell>
              <TableCell className="max-w-md text-sm text-muted-foreground">
                {r.reason}
                {r.denied_reason ? (
                  <div className="mt-1 text-xs text-destructive">
                    Denied: {r.denied_reason}
                  </div>
                ) : null}
              </TableCell>
              <TableCell className="text-sm">
                {r.substitute_full_name ?? (
                  <span className="italic text-muted-foreground">
                    No preference
                  </span>
                )}
              </TableCell>
              <TableCell>
                <Badge variant={STATUS_TONE[r.status] ?? 'outline'}>
                  {STATUS_LABEL[r.status] ?? r.status}
                </Badge>
              </TableCell>
              {editable ? (
                <TableCell className="min-w-[260px]">
                  <LeaveDecisionForm
                    leaveId={r.id}
                    preferredSubstituteId={r.substitute_teacher_id}
                    teachers={teachers.filter((t) => t.id !== r.teacher_id)}
                  />
                </TableCell>
              ) : null}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
