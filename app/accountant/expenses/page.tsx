/**
 * /accountant/expenses — expense ledger (US-A.4).
 *
 * Issue: #23
 */

import Link from 'next/link';

import { requireRole } from '@/lib/auth/require-role';
import {
  getExpenseApprovalThreshold,
  listExpenses,
} from '@/lib/data/accountant/expenses';
import { listChainBranches } from '@/lib/data/accountant/branches';
import { formatVnd, formatDate } from '@/lib/format';
import { PageHeader } from '@/components/accountant/page-header';
import { LogExpenseDialog } from '@/components/accountant/log-expense-dialog';
import { ExpenseStatusBadge } from '@/components/accountant/status-badges';
import { EXPENSE_CATEGORY_LABEL } from '@/lib/data/accountant/types';

export default async function ExpensesPage() {
  const { session } = await requireRole('accountant');
  const [expenses, branches, threshold] = await Promise.all([
    listExpenses(session.chainId),
    listChainBranches(session.chainId),
    getExpenseApprovalThreshold(session.chainId),
  ]);

  const pendingCount = expenses.filter((e) => e.status === 'pending').length;
  const monthSpend = expenses
    .filter((e) => e.status !== 'pending')
    .reduce((s, e) => s + e.amount, 0);

  return (
    <div>
      <PageHeader
        eyebrow="Accountant"
        title="Expenses"
        description={`Approval threshold: ${formatVnd(threshold)} — anything at or above routes to the chain owner.`}
        action={
          <LogExpenseDialog
            branches={branches}
            approvalThreshold={threshold}
          />
        }
      />

      <section
        className="mb-6 grid gap-3 sm:grid-cols-3"
        aria-label="Expense KPIs"
      >
        <Kpi label="Total" value={formatVnd(monthSpend)} />
        <Kpi label="Pending approval" value={pendingCount} />
        <Kpi label="Rows" value={expenses.length} />
      </section>

      <section className="rounded-xl border border-border bg-card">
        <header className="border-b border-border px-4 py-3">
          <h2 className="text-sm font-semibold tracking-tight">All expenses</h2>
        </header>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 text-left font-medium">Date</th>
                <th className="px-4 py-2.5 text-left font-medium">Branch</th>
                <th className="px-4 py-2.5 text-left font-medium">Category</th>
                <th className="px-4 py-2.5 text-left font-medium">
                  Description
                </th>
                <th className="px-4 py-2.5 text-right font-medium">Amount</th>
                <th className="px-4 py-2.5 text-left font-medium">Status</th>
                <th className="px-4 py-2.5"></th>
              </tr>
            </thead>
            <tbody>
              {expenses.map((e) => (
                <tr key={e.id} className="border-t border-border">
                  <td className="px-4 py-2.5">{formatDate(e.expense_date)}</td>
                  <td className="px-4 py-2.5 text-muted-foreground">
                    {e.branch_name}
                  </td>
                  <td className="px-4 py-2.5">
                    {EXPENSE_CATEGORY_LABEL[e.category]}
                  </td>
                  <td className="px-4 py-2.5 max-w-[24ch] truncate text-muted-foreground">
                    {e.description}
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums">
                    {formatVnd(e.amount)}
                  </td>
                  <td className="px-4 py-2.5">
                    <ExpenseStatusBadge status={e.status} />
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <Link
                      href={`/accountant/expenses/${e.id}`}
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
      </section>
    </div>
  );
}

function Kpi({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
        {label}
      </div>
      <div className="mt-1 font-heading text-xl font-semibold">{value}</div>
    </div>
  );
}
