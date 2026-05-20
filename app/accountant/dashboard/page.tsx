/**
 * /accountant/dashboard — finance overview (US-A.1..A.6 + US-SC.5 surface).
 *
 * Issue: #23
 */

import Link from 'next/link';
import {
  AlertOctagon,
  Banknote,
  FileSpreadsheet,
  Receipt,
  TrendingUp,
  Wallet,
} from 'lucide-react';

import { requireRole } from '@/lib/auth/require-role';
import { getAccountantDashboard } from '@/lib/data/accountant/dashboard';
import { formatVnd } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { KpiCard } from '@/components/accountant/kpi-card';
import { PageHeader } from '@/components/accountant/page-header';

export default async function AccountantDashboardPage() {
  const { session } = await requireRole('accountant');
  const kpis = await getAccountantDashboard(session.chainId);

  return (
    <div>
      <PageHeader
        eyebrow="Accountant workspace"
        title="Finance overview"
        description="Revenue, outstanding tuition, expenses, commissions, and appeals at a glance."
        action={
          <Link href="/accountant/exports">
            <Button size="sm" variant="outline">
              <FileSpreadsheet className="size-3.5" aria-hidden />
              Misa export
            </Button>
          </Link>
        }
      />

      <section
        aria-label="Key indicators"
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
      >
        <KpiCard
          label="Revenue MTD"
          value={formatVnd(kpis.revenueMtd)}
          hint="Completed payments this month"
          icon={<TrendingUp className="size-4" aria-hidden />}
          tone="positive"
        />
        <KpiCard
          label="Outstanding tuition"
          value={kpis.outstandingCount}
          hint={`${kpis.overdueCount} enrollments need follow-up`}
          icon={<Receipt className="size-4" aria-hidden />}
          tone="warning"
        />
        <KpiCard
          label="Commission payable"
          value={formatVnd(kpis.commissionPayableTotal)}
          hint="Ready for monthly batch approval"
          icon={<Banknote className="size-4" aria-hidden />}
          tone="warning"
        />
        <KpiCard
          label="Pending expense approvals"
          value={kpis.pendingExpenseApprovals}
          hint="Awaiting chain-owner sign-off"
          icon={<Wallet className="size-4" aria-hidden />}
        />
        <KpiCard
          label="Open appeals"
          value={kpis.openAppeals}
          hint="Consultant claw-back disputes"
          icon={<AlertOctagon className="size-4" aria-hidden />}
          tone={kpis.openAppeals > 0 ? 'danger' : 'default'}
        />
      </section>

      <section
        aria-labelledby="quick-actions"
        className="mt-8 rounded-xl border border-border bg-card p-4"
      >
        <h2 id="quick-actions" className="text-sm font-semibold tracking-tight">
          Quick actions
        </h2>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {[
            { href: '/accountant/payments', label: 'Log a payment' },
            { href: '/accountant/expenses', label: 'Log an expense' },
            { href: '/accountant/commissions', label: 'Approve commission batch' },
            { href: '/accountant/vat', label: 'Generate VAT report' },
            { href: '/accountant/exports', label: 'Export Misa CSV' },
            { href: '/accountant/appeals', label: 'Resolve appeals' },
          ].map((a) => (
            <li key={a.href}>
              <Link
                href={a.href}
                className="block rounded-lg border border-border bg-background px-3 py-2.5 text-sm hover:bg-accent hover:text-accent-foreground"
              >
                {a.label}
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
