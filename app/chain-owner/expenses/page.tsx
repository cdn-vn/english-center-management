/**
 * /chain-owner/expenses — high-value expense approval queue (US-CO.4 + AC).
 *
 * Issue: #18
 */

import { ShieldCheck } from 'lucide-react';

import { requireRole } from '@/lib/auth/require-role';
import { getChainSettings } from '@/lib/data/chain-owner/settings';
import {
  listPendingApprovalExpenses,
  listRecentApprovalLog,
} from '@/lib/data/chain-owner/expenses';
import { formatVnd, formatDate } from '@/lib/format';
import { PageHeader } from '@/components/chain-owner/page-header';
import { ExpenseDecisionForm } from '@/components/chain-owner/expense-decision-form';
import { ExpenseThresholdForm } from '@/components/chain-owner/expense-threshold-form';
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

const CATEGORY_LABEL: Record<string, string> = {
  salary: 'Salary',
  rent: 'Rent',
  utilities: 'Utilities',
  marketing: 'Marketing',
  materials: 'Materials',
  other: 'Other',
};

const ACTION_LABEL: Record<string, string> = {
  approve: 'Approved',
  reject: 'Rejected',
  request_details: 'Details requested',
};

export default async function ChainOwnerExpensesPage() {
  const { session } = await requireRole('chain_owner');
  const settings = await getChainSettings(session.chainId);
  const [pending, log] = await Promise.all([
    listPendingApprovalExpenses(
      session.chainId,
      settings.expenseApprovalThreshold,
    ),
    listRecentApprovalLog(session.chainId, 25),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Finance"
        title="Expense approvals"
        description="Expenses above the chain threshold require your sign-off before payment."
        action={
          <ExpenseThresholdForm
            currentThreshold={settings.expenseApprovalThreshold}
          />
        }
      />

      <div className="rounded-xl border border-border bg-card">
        <header className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div>
            <h2 className="font-heading text-sm font-semibold">
              Pending approval{' '}
              <span className="ml-1 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                {pending.length}
              </span>
            </h2>
            <p className="text-xs text-muted-foreground">
              Threshold: {formatVnd(settings.expenseApprovalThreshold)}
              {settings.isDefault ? ' (default)' : ''}
            </p>
          </div>
          <ShieldCheck
            className="size-5 text-muted-foreground"
            aria-hidden
          />
        </header>
        {pending.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">
            No high-value expenses awaiting approval.
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Branch</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Description</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead>Submitted</TableHead>
                <TableHead>Recorded by</TableHead>
                <TableHead className="text-right">Decision</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pending.map((e) => (
                <TableRow key={e.id}>
                  <TableCell className="font-medium">{e.branch_name}</TableCell>
                  <TableCell>
                    <Badge variant="outline">
                      {CATEGORY_LABEL[e.category] ?? e.category}
                    </Badge>
                  </TableCell>
                  <TableCell className="max-w-md text-sm">
                    {e.description}
                  </TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">
                    {formatVnd(e.amount)}
                  </TableCell>
                  <TableCell className="text-sm">
                    {formatDate(e.expense_date)}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {e.recorded_by_name ?? '—'}
                  </TableCell>
                  <TableCell className="min-w-[260px]">
                    <ExpenseDecisionForm expenseId={e.id} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      <div className="rounded-xl border border-border bg-card">
        <header className="border-b border-border px-4 py-3">
          <h2 className="font-heading text-sm font-semibold">
            Recent decisions (audit log)
          </h2>
          <p className="text-xs text-muted-foreground">
            Every approve / reject / request-details action is logged
            permanently with timestamp + reason.
          </p>
        </header>
        {log.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">
            No decisions logged yet.
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>When</TableHead>
                <TableHead>Action</TableHead>
                <TableHead>Reason</TableHead>
                <TableHead>Expense</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {log.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="whitespace-nowrap text-sm">
                    {formatDate(row.created_at)}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        row.action === 'approve'
                          ? 'default'
                          : row.action === 'reject'
                            ? 'destructive'
                            : 'outline'
                      }
                    >
                      {ACTION_LABEL[row.action] ?? row.action}
                    </Badge>
                  </TableCell>
                  <TableCell className="max-w-md text-sm text-muted-foreground">
                    {row.reason ?? '—'}
                  </TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {row.expense_id.slice(0, 8)}…
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>
    </div>
  );
}
