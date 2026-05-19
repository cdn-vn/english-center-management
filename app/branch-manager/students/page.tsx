/**
 * /branch-manager/students — branch-scoped student list (US-BM.5 + AC).
 *
 * Filter by payment status via the searchParams `?status=`. Server-side
 * filter so the rendered HTML is small. CSV export is client-side.
 *
 * Issue: #19
 */

import { Users } from 'lucide-react';

import { requireRole } from '@/lib/auth/require-role';
import {
  listBranchStudents,
  paymentStatusLabel,
} from '@/lib/data/branch-manager/students';
import { createClient } from '@/lib/supabase/server';
import { formatDate } from '@/lib/format';
import { PageHeader } from '@/components/branch-manager/page-header';
import { StudentCsvExport } from '@/components/branch-manager/student-csv-export';
import { StudentFilterBar } from '@/components/branch-manager/student-filter-bar';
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

const STATUS_TONE: Record<string, string> = {
  unpaid:
    'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300',
  partial:
    'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300',
  fully_paid:
    'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300',
};

interface PageProps {
  searchParams: Promise<{ status?: string; q?: string }>;
}

export default async function BranchManagerStudentsPage({
  searchParams,
}: PageProps) {
  const { session } = await requireRole('branch_manager');
  if (!session.branchId) {
    return (
      <p className="text-sm text-muted-foreground">
        Branch assignment missing — ask your chain owner.
      </p>
    );
  }
  const { status: statusParam, q: qParam } = await searchParams;
  const filter = statusParam ?? 'all';
  const query = (qParam ?? '').slice(0, 80);

  const [students, branchRes] = await Promise.all([
    listBranchStudents(session.branchId, query),
    (async () => {
      const supabase = await createClient();
      const { data } = await supabase
        .from('branches')
        .select('name')
        .eq('id', session.branchId as string)
        .maybeSingle();
      return data;
    })(),
  ]);

  const filtered =
    filter === 'all'
      ? students
      : students.filter((s) => s.worst_payment_status === filter);

  const csvRows = filtered.map((s) => ({
    full_name: `${s.last_name} ${s.first_name}`.trim(),
    email: s.email ?? '',
    phone: s.phone ?? '',
    parent_name: s.parent_name ?? '',
    credit_balance: s.credit_balance,
    active_enrollments: s.active_enrollments,
    payment_status: paymentStatusLabel(s.worst_payment_status),
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="People"
        title="Students"
        description="Every active student at this branch. Filter by payment status, then export for the accountant."
        action={
          <StudentCsvExport
            rows={csvRows}
            branchName={branchRes?.name ?? 'branch'}
          />
        }
      />

      <StudentFilterBar filter={filter} query={query} />

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-muted/30 p-10 text-center">
          <Users
            className="mx-auto mb-3 size-8 text-muted-foreground"
            aria-hidden
          />
          <p className="text-sm text-muted-foreground">
            {students.length === 0
              ? 'No students enrolled at this branch yet.'
              : 'No students match the current filter.'}
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <Table>
            <TableHeader className="bg-muted/40">
              <TableRow>
                <TableHead>Student</TableHead>
                <TableHead>Contact</TableHead>
                <TableHead>Parent</TableHead>
                <TableHead className="text-right">Credits</TableHead>
                <TableHead className="text-right">Enrolments</TableHead>
                <TableHead>Payment</TableHead>
                <TableHead>Added</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((s) => (
                <TableRow key={s.id}>
                  <TableCell>
                    <div className="font-medium">
                      {s.last_name} {s.first_name}
                    </div>
                    {s.date_of_birth ? (
                      <div className="text-xs text-muted-foreground">
                        DOB {formatDate(s.date_of_birth)}
                      </div>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    <div>{s.email ?? '—'}</div>
                    <div className="tabular-nums">{s.phone ?? '—'}</div>
                  </TableCell>
                  <TableCell className="text-sm">
                    {s.parent_name ?? (
                      <span className="italic text-muted-foreground">
                        Adult learner
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {s.credit_balance}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {s.active_enrollments}
                  </TableCell>
                  <TableCell>
                    {s.worst_payment_status ? (
                      <Badge
                        className={
                          STATUS_TONE[s.worst_payment_status] ?? undefined
                        }
                      >
                        {paymentStatusLabel(s.worst_payment_status)}
                      </Badge>
                    ) : (
                      <Badge variant="outline">No active enrolment</Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {formatDate(s.created_at)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        Tuition is prepaid 3–6 months and <strong>non-refundable</strong>.
        Make-up sessions deduct credits, not money.
      </p>
    </div>
  );
}
