/**
 * /teacher/leave-requests — submit leave + view history (US-T.3).
 *
 * Issue: #21
 */

import { CalendarOff } from 'lucide-react';

import { requireRole } from '@/lib/auth/require-role';
import {
  listOwnLeaveRequests,
  listBranchPeerTeachers,
} from '@/lib/data/teacher/leave-requests';
import { formatDate } from '@/lib/format';
import { PageHeader } from '@/components/teacher/page-header';
import { LeaveRequestForm } from '@/components/teacher/leave-request-form';
import { Badge } from '@/components/ui/badge';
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

export default async function TeacherLeaveRequestsPage() {
  const { userId, session } = await requireRole('teacher');
  if (!session.branchId) {
    return (
      <p className="text-sm text-muted-foreground">
        Branch assignment missing — ask your branch manager.
      </p>
    );
  }

  const [requests, peers] = await Promise.all([
    listOwnLeaveRequests(userId),
    listBranchPeerTeachers(session.branchId, userId),
  ]);

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Time off"
        title="Leave requests"
        description="Submit a leave request with a preferred substitute. Branch manager reviews within 24 hours."
      />

      <section className="grid gap-6 lg:grid-cols-2">
        <LeaveRequestForm teachers={peers} />

        <div className="rounded-xl border border-border bg-card">
          <header className="border-b border-border px-4 py-3">
            <h2 className="font-heading text-sm font-semibold">Status</h2>
            <p className="text-xs text-muted-foreground">
              Your last submissions and decisions.
            </p>
          </header>
          {requests.length === 0 ? (
            <div className="px-4 py-8 text-center">
              <CalendarOff
                className="mx-auto mb-2 size-6 text-muted-foreground"
                aria-hidden
              />
              <p className="text-sm text-muted-foreground">
                No leave requests yet.
              </p>
            </div>
          ) : (
            <Table>
              <TableHeader className="bg-muted/40">
                <TableRow>
                  <TableHead>Dates</TableHead>
                  <TableHead>Reason</TableHead>
                  <TableHead>Substitute</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {requests.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="text-sm tabular-nums">
                      {formatDate(r.from_date)} → {formatDate(r.to_date)}
                    </TableCell>
                    <TableCell className="max-w-sm text-xs text-muted-foreground">
                      {r.reason}
                      {r.denied_reason ? (
                        <div className="mt-1 text-destructive">
                          Denied: {r.denied_reason}
                        </div>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-sm">
                      {r.substitute_full_name ?? (
                        <span className="italic text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant={STATUS_TONE[r.status] ?? 'outline'}>
                        {STATUS_LABEL[r.status] ?? r.status}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      </section>
    </div>
  );
}
