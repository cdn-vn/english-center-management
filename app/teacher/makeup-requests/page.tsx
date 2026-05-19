/**
 * /teacher/makeup-requests — read-only list of make-up requests touching
 * the teacher's classes (US-T.5). Approval lives with branch manager.
 *
 * Issue: #21
 */

import { Repeat } from 'lucide-react';

import { requireRole } from '@/lib/auth/require-role';
import { listTeacherMakeupRequests } from '@/lib/data/teacher/makeup-requests';
import { formatDate } from '@/lib/format';
import { PageHeader } from '@/components/teacher/page-header';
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

export default async function TeacherMakeupRequestsPage() {
  const { userId } = await requireRole('teacher');
  const rows = await listTeacherMakeupRequests(userId);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Make-up"
        title="Make-up requests"
        description="Read-only list of make-up requests for your classes. Approval lives with the branch manager. Make-ups deduct credits, not money."
      />

      {rows.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-muted/30 p-10 text-center">
          <Repeat
            className="mx-auto mb-3 size-8 text-muted-foreground"
            aria-hidden
          />
          <p className="text-sm text-muted-foreground">
            No make-up requests touching your classes.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <Table>
            <TableHeader className="bg-muted/40">
              <TableRow>
                <TableHead>Student</TableHead>
                <TableHead>Absent on</TableHead>
                <TableHead>Requested slot</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-medium">
                    {r.student_full_name}
                  </TableCell>
                  <TableCell className="text-sm tabular-nums text-muted-foreground">
                    {formatDate(r.absent_session_date)}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {r.requested_class_name}
                    {r.requested_session_date ? (
                      <span className="ml-1 tabular-nums">
                        ({formatDate(r.requested_session_date)})
                      </span>
                    ) : null}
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
        </div>
      )}
    </div>
  );
}
