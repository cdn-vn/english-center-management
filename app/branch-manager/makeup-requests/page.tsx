/**
 * /branch-manager/makeup-requests — make-up approval queue (US-BM.2).
 *
 * Issue: #19
 */

import { Repeat } from 'lucide-react';

import { requireRole } from '@/lib/auth/require-role';
import { listBranchMakeupRequests } from '@/lib/data/branch-manager/makeup-requests';
import { formatDate } from '@/lib/format';
import { PageHeader } from '@/components/branch-manager/page-header';
import { MakeupDecisionForm } from '@/components/branch-manager/makeup-decision-form';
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
  used: 'default',
  approved: 'default',
  denied: 'destructive',
  pending: 'outline',
};

export default async function BranchManagerMakeupRequestsPage() {
  const { session } = await requireRole('branch_manager');
  if (!session.branchId) {
    return (
      <p className="text-sm text-muted-foreground">
        Branch assignment missing — ask your chain owner.
      </p>
    );
  }
  const [pending, used, denied] = await Promise.all([
    listBranchMakeupRequests(session.branchId, 'pending'),
    listBranchMakeupRequests(session.branchId, 'used'),
    listBranchMakeupRequests(session.branchId, 'denied'),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Student support"
        title="Make-up requests"
        description="Make-up sessions deduct 1 credit, not money. Capacity and credits are re-checked before approval."
      />

      <Tabs defaultValue="pending">
        <TabsList>
          <TabsTrigger value="pending">
            Pending{' '}
            <span className="ml-1 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
              {pending.length}
            </span>
          </TabsTrigger>
          <TabsTrigger value="used">
            Approved{' '}
            <span className="ml-1 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
              {used.length}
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
            <EmptyState message="No pending make-up requests." />
          ) : (
            <MakeupTable rows={pending} editable />
          )}
        </TabsContent>
        <TabsContent value="used">
          {used.length === 0 ? (
            <EmptyState message="No approved make-up requests." />
          ) : (
            <MakeupTable rows={used} />
          )}
        </TabsContent>
        <TabsContent value="denied">
          {denied.length === 0 ? (
            <EmptyState message="No denied make-up requests." />
          ) : (
            <MakeupTable rows={denied} />
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="rounded-xl border border-dashed border-border bg-muted/30 p-10 text-center">
      <Repeat className="mx-auto mb-3 size-8 text-muted-foreground" aria-hidden />
      <p className="text-sm text-muted-foreground">{message}</p>
    </div>
  );
}

function MakeupTable({
  rows,
  editable = false,
}: {
  rows: Awaited<ReturnType<typeof listBranchMakeupRequests>>;
  editable?: boolean;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <Table>
        <TableHeader className="bg-muted/40">
          <TableRow>
            <TableHead>Student</TableHead>
            <TableHead>Missed</TableHead>
            <TableHead>Requested slot</TableHead>
            <TableHead className="text-right">Credits</TableHead>
            <TableHead className="text-right">Roster</TableHead>
            <TableHead>Status</TableHead>
            {editable ? <TableHead className="text-right">Action</TableHead> : null}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => {
            const capacityFull =
              r.requested_class_capacity > 0
              && r.requested_class_enrolled >= r.requested_class_capacity;
            const noCredits = r.credit_balance < 1;
            const blocked = capacityFull || noCredits;
            const blockReason = noCredits
              ? 'No credits remaining'
              : capacityFull
                ? 'Requested class at capacity'
                : null;
            return (
              <TableRow key={r.id}>
                <TableCell className="font-medium">
                  {r.student_full_name}
                </TableCell>
                <TableCell className="text-sm tabular-nums text-muted-foreground">
                  {r.absent_session_date === '—'
                    ? '—'
                    : formatDate(r.absent_session_date)}
                </TableCell>
                <TableCell className="text-sm">
                  <div className="font-medium">{r.requested_class_name}</div>
                  <div className="text-xs tabular-nums text-muted-foreground">
                    {r.requested_session_date === '—'
                      ? '—'
                      : formatDate(r.requested_session_date)}
                    {' '}
                    {r.requested_session_time !== '—'
                      ? r.requested_session_time.slice(0, 5)
                      : ''}
                  </div>
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {r.credit_balance}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {r.requested_class_enrolled} / {r.requested_class_capacity}
                </TableCell>
                <TableCell>
                  <Badge variant={STATUS_TONE[r.status] ?? 'outline'}>
                    {STATUS_LABEL[r.status] ?? r.status}
                  </Badge>
                </TableCell>
                {editable ? (
                  <TableCell className="min-w-[260px]">
                    <MakeupDecisionForm
                      makeupId={r.id}
                      canApprove={!blocked}
                      blockReason={blockReason}
                    />
                  </TableCell>
                ) : null}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
