/**
 * /accountant/expenses/[id] — detail + approval-log timeline + mark-paid.
 *
 * Issue: #23
 */

import { notFound } from 'next/navigation';
import Link from 'next/link';

import { requireRole } from '@/lib/auth/require-role';
import { getExpenseDetail } from '@/lib/data/accountant/expenses';
import { formatVnd, formatDate } from '@/lib/format';
import { PageHeader } from '@/components/accountant/page-header';
import { ExpenseStatusBadge } from '@/components/accountant/status-badges';
import { MarkExpensePaidButton } from '@/components/accountant/mark-expense-paid-button';
import { EXPENSE_CATEGORY_LABEL } from '@/lib/data/accountant/types';

interface ExpenseDetailShape {
  id: string;
  chain_id: string;
  branch_id: string;
  amount: number;
  category: 'salary' | 'rent' | 'utilities' | 'marketing' | 'materials' | 'other';
  description: string;
  status: 'pending' | 'approved' | 'paid';
  expense_date: string;
  invoice_file: string | null;
  branches: { name: string } | null;
}

interface ApprovalLogRow {
  id: string;
  action: string;
  reason: string | null;
  acted_by: string;
  created_at: string;
  user_profiles: { full_name: string } | null;
}

export default async function ExpenseDetailPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  const { session } = await requireRole('accountant');
  const { expense, log } = await getExpenseDetail(id);
  const e = expense as unknown as ExpenseDetailShape | null;
  if (!e || e.chain_id !== session.chainId) notFound();

  return (
    <div>
      <PageHeader
        eyebrow="Expense"
        title={`${formatVnd(e.amount)} · ${EXPENSE_CATEGORY_LABEL[e.category]}`}
        description={e.description}
        action={
          <Link
            href="/accountant/expenses"
            className="text-sm underline text-muted-foreground"
          >
            ← Back
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <Card label="Status">
          <ExpenseStatusBadge status={e.status} />
        </Card>
        <Card label="Branch">{e.branches?.name ?? '—'}</Card>
        <Card label="Expense date">{formatDate(e.expense_date)}</Card>
        <Card label="Receipt">
          {e.invoice_file ? (
            <a href={e.invoice_file} className="underline">
              View
            </a>
          ) : (
            '—'
          )}
        </Card>
      </div>

      {e.status === 'approved' ? (
        <section className="mt-6 rounded-xl border border-border bg-card p-4">
          <h2 className="mb-1 text-sm font-semibold">Ready to pay</h2>
          <p className="mb-3 text-xs text-muted-foreground">
            Mark this expense paid once you have actually disbursed funds to
            the vendor.
          </p>
          <MarkExpensePaidButton expenseId={e.id} />
        </section>
      ) : null}

      <section className="mt-6 rounded-xl border border-border bg-card">
        <header className="border-b border-border px-4 py-3">
          <h2 className="text-sm font-semibold tracking-tight">
            Approval audit trail
          </h2>
        </header>
        {((log as unknown) as ApprovalLogRow[]).length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-muted-foreground">
            No approval activity yet.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {((log as unknown) as ApprovalLogRow[]).map((l) => (
              <li
                key={l.id}
                className="flex items-start justify-between gap-4 px-4 py-3 text-sm"
              >
                <div>
                  <div className="font-medium capitalize">
                    {l.action.replace('_', ' ')}
                  </div>
                  {l.reason ? (
                    <p className="text-xs text-muted-foreground">{l.reason}</p>
                  ) : null}
                </div>
                <div className="shrink-0 text-right text-xs text-muted-foreground">
                  <div>{l.user_profiles?.full_name ?? 'User'}</div>
                  <div>{formatDate(l.created_at)}</div>
                </div>
              </li>
            ))}
          </ul>
        )}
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
