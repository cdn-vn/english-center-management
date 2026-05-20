/**
 * /accountant/commissions/batches/[id] — batch detail with paid rows.
 *
 * Issue: #23
 */

import { notFound } from 'next/navigation';
import Link from 'next/link';

import { requireRole } from '@/lib/auth/require-role';
import { getBatchById } from '@/lib/data/accountant/commissions';
import { formatVnd, formatDate, formatMonthLabel } from '@/lib/format';
import { PageHeader } from '@/components/accountant/page-header';

interface BatchShape {
  id: string;
  chain_id: string;
  branch_id: string;
  month: string;
  approved_by: string;
  approved_at: string;
  total_amount: number;
  commission_count: number;
  notes: string | null;
  branches: { name: string } | null;
  user_profiles: { full_name: string } | null;
}

interface BatchCommissionRow {
  id: string;
  status: string;
  earned_amount: number;
  paid_amount: number;
  user_id: string;
  enrollment_id: string;
  user_profiles: { full_name: string } | null;
  enrollments: {
    students: { first_name: string; last_name: string } | null;
  } | null;
}

export default async function BatchDetailPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  const { session } = await requireRole('accountant');
  const { batch, commissions } = await getBatchById(id);
  const b = batch as unknown as BatchShape | null;
  if (!b || b.chain_id !== session.chainId) notFound();
  const rows = commissions as unknown as BatchCommissionRow[];

  return (
    <div>
      <PageHeader
        eyebrow="Commission batch"
        title={`${b.branches?.name ?? 'Branch'} · ${formatMonthLabel(b.month)}`}
        description={`${b.commission_count} commissions · ${formatVnd(b.total_amount)} paid.`}
        action={
          <Link
            href="/accountant/commissions"
            className="text-sm underline text-muted-foreground"
          >
            ← Back to ledger
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <Card label="Approved by">
          {b.user_profiles?.full_name ?? '—'}
        </Card>
        <Card label="Approved at">{formatDate(b.approved_at)}</Card>
        <Card label="Commissions">{b.commission_count}</Card>
        <Card label="Total amount">{formatVnd(b.total_amount)}</Card>
        {b.notes ? (
          <div className="sm:col-span-2 rounded-xl border border-border bg-card p-4">
            <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
              Notes
            </div>
            <p className="mt-1 text-sm">{b.notes}</p>
          </div>
        ) : null}
      </div>

      <section className="mt-6 rounded-xl border border-border bg-card">
        <header className="border-b border-border px-4 py-3">
          <h2 className="text-sm font-semibold tracking-tight">
            Commissions in this batch
          </h2>
        </header>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 text-left font-medium">Consultant</th>
                <th className="px-4 py-2.5 text-left font-medium">Student</th>
                <th className="px-4 py-2.5 text-right font-medium">Earned</th>
                <th className="px-4 py-2.5 text-right font-medium">Paid</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => {
                const student = c.enrollments?.students;
                return (
                  <tr key={c.id} className="border-t border-border">
                    <td className="px-4 py-2.5">
                      {c.user_profiles?.full_name ?? '—'}
                    </td>
                    <td className="px-4 py-2.5 text-muted-foreground">
                      {student
                        ? `${student.first_name} ${student.last_name}`.trim()
                        : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      {formatVnd(c.earned_amount)}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      {formatVnd(c.paid_amount)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function Card({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
        {label}
      </div>
      <div className="mt-1 text-sm font-medium">{children}</div>
    </div>
  );
}
