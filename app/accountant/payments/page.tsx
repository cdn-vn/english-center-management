/**
 * /accountant/payments — payment ledger + outstanding tuition (US-A.1 + US-A.3).
 *
 * Issue: #23
 */

import Link from 'next/link';

import { requireRole } from '@/lib/auth/require-role';
import { listPayments } from '@/lib/data/accountant/payments';
import { listOutstandingEnrollments } from '@/lib/data/accountant/outstanding';
import { listChainBranches } from '@/lib/data/accountant/branches';
import { createClient } from '@/lib/supabase/server';
import { formatVnd, formatDate } from '@/lib/format';
import { PageHeader } from '@/components/accountant/page-header';
import { LogPaymentDialog } from '@/components/accountant/log-payment-dialog';
import {
  OutstandingBadge,
  PaymentStatusBadge,
} from '@/components/accountant/status-badges';
import {
  PAYMENT_METHOD_LABEL,
  type PaymentListRow,
} from '@/lib/data/accountant/types';

interface EnrollmentDropdownRow {
  id: string;
  tuition_amount: number;
  branches: { name: string } | null;
  classes: { name: string } | null;
  students: { first_name: string; last_name: string } | null;
}

async function loadEnrollmentOptions(chainId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from('enrollments')
    .select(
      `id, tuition_amount,
       branches:branch_id ( name ),
       classes:class_id ( name ),
       students:student_id ( first_name, last_name )`,
    )
    .eq('chain_id', chainId)
    .neq('status', 'dropped')
    .limit(200);
  return ((data ?? []) as unknown as EnrollmentDropdownRow[]).map((e) => ({
    id: e.id,
    student_name: e.students
      ? `${e.students.first_name} ${e.students.last_name}`.trim()
      : 'Unknown',
    class_name: e.classes?.name ?? 'Class',
    branch_name: e.branches?.name ?? 'Branch',
    tuition_amount: e.tuition_amount,
  }));
}

export default async function PaymentsPage() {
  const { session } = await requireRole('accountant');
  const [payments, outstanding, branches, enrollments] = await Promise.all([
    listPayments(session.chainId),
    listOutstandingEnrollments(session.chainId),
    listChainBranches(session.chainId),
    loadEnrollmentOptions(session.chainId),
  ]);

  return (
    <div>
      <PageHeader
        eyebrow="Accountant"
        title="Payments"
        description="Log tuition payments, track outstanding balances, and spot overdue enrollments."
        action={<LogPaymentDialog enrollments={enrollments} />}
      />

      <section
        aria-labelledby="recent-payments"
        className="mt-2 rounded-xl border border-border bg-card"
      >
        <header className="flex items-center justify-between border-b border-border px-4 py-3">
          <h2
            id="recent-payments"
            className="text-sm font-semibold tracking-tight"
          >
            Recent payments
          </h2>
          <span className="text-xs text-muted-foreground">
            {payments.length} rows · last 200
          </span>
        </header>
        <PaymentsTable rows={payments} />
      </section>

      <section
        aria-labelledby="outstanding"
        className="mt-8 rounded-xl border border-border bg-card"
      >
        <header className="flex items-center justify-between border-b border-border px-4 py-3">
          <h2 id="outstanding" className="text-sm font-semibold tracking-tight">
            Outstanding tuition
          </h2>
          <span className="text-xs text-muted-foreground">
            {outstanding.length} enrollments
          </span>
        </header>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 text-left font-medium">Student</th>
                <th className="px-4 py-2.5 text-left font-medium">Class</th>
                <th className="px-4 py-2.5 text-left font-medium">Branch</th>
                <th className="px-4 py-2.5 text-right font-medium">Tuition</th>
                <th className="px-4 py-2.5 text-right font-medium">Paid</th>
                <th className="px-4 py-2.5 text-right font-medium">
                  Outstanding
                </th>
                <th className="px-4 py-2.5 text-left font-medium">Due</th>
                <th className="px-4 py-2.5 text-left font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {outstanding.slice(0, 50).map((r) => (
                <tr key={r.enrollment_id} className="border-t border-border">
                  <td className="px-4 py-2.5">{r.student_name}</td>
                  <td className="px-4 py-2.5 text-muted-foreground">
                    {r.class_name}
                  </td>
                  <td className="px-4 py-2.5 text-muted-foreground">
                    {r.branch_name}
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums">
                    {formatVnd(r.tuition_amount)}
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums">
                    {formatVnd(r.amount_paid)}
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums font-medium">
                    {formatVnd(r.outstanding)}
                  </td>
                  <td className="px-4 py-2.5 text-muted-foreground">
                    {formatDate(r.next_due_date)}
                  </td>
                  <td className="px-4 py-2.5">
                    <OutstandingBadge
                      status={r.payment_status}
                      daysOverdue={r.days_overdue}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <p className="mt-4 text-xs text-muted-foreground">
        Showing top {Math.min(50, outstanding.length)} of {outstanding.length}{' '}
        outstanding enrollments · {branches.length} active branches in chain.
      </p>
    </div>
  );
}

function PaymentsTable({ rows }: { rows: PaymentListRow[] }) {
  if (rows.length === 0) {
    return (
      <p className="px-4 py-6 text-center text-sm text-muted-foreground">
        No payments yet — log one above.
      </p>
    );
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
          <tr>
            <th className="px-4 py-2.5 text-left font-medium">Date</th>
            <th className="px-4 py-2.5 text-left font-medium">Student</th>
            <th className="px-4 py-2.5 text-left font-medium">Branch</th>
            <th className="px-4 py-2.5 text-right font-medium">Amount</th>
            <th className="px-4 py-2.5 text-left font-medium">Method</th>
            <th className="px-4 py-2.5 text-left font-medium">Status</th>
            <th className="px-4 py-2.5"></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-t border-border">
              <td className="px-4 py-2.5">{formatDate(r.payment_date)}</td>
              <td className="px-4 py-2.5">{r.student_name}</td>
              <td className="px-4 py-2.5 text-muted-foreground">
                {r.branch_name}
              </td>
              <td className="px-4 py-2.5 text-right tabular-nums">
                {formatVnd(r.amount)}
              </td>
              <td className="px-4 py-2.5 text-muted-foreground">
                {PAYMENT_METHOD_LABEL[r.payment_method]}
              </td>
              <td className="px-4 py-2.5">
                <PaymentStatusBadge status={r.status} />
              </td>
              <td className="px-4 py-2.5 text-right">
                <Link
                  href={`/accountant/payments/${r.id}`}
                  className="text-xs underline"
                >
                  Details
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
