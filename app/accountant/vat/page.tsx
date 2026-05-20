/**
 * /accountant/vat — monthly VAT report (US-A.6).
 *
 * Issue: #23
 */

import { requireRole } from '@/lib/auth/require-role';
import { getMonthlyVatReport } from '@/lib/data/accountant/vat';
import { listChainBranches } from '@/lib/data/accountant/branches';
import { formatMonthLabel, formatVnd } from '@/lib/format';
import { PageHeader } from '@/components/accountant/page-header';
import { VatReportTable } from '@/components/accountant/vat-report-table';

function defaultMonth(): string {
  const d = new Date();
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

interface PageProps {
  searchParams: Promise<{ month?: string; branch?: string }>;
}

export default async function VatPage(props: PageProps) {
  const sp = await props.searchParams;
  const month = sp.month ?? defaultMonth();
  const branchId = sp.branch && sp.branch !== 'all' ? sp.branch : null;
  const { session } = await requireRole('accountant');

  const [report, branches] = await Promise.all([
    getMonthlyVatReport(session.chainId, month, branchId),
    listChainBranches(session.chainId),
  ]);

  return (
    <div>
      <PageHeader
        eyebrow="Accountant"
        title="VAT report"
        description="10% VAT on tuition revenue (group / private / IELTS / business). Make-up credit purchases and refunded payments excluded."
        action={
          <form className="flex flex-wrap items-center gap-2">
            <label htmlFor="month" className="text-xs text-muted-foreground">
              Month
            </label>
            <input
              type="month"
              id="month"
              name="month"
              defaultValue={month}
              className="h-8 rounded-md border border-input bg-transparent px-2 text-sm"
            />
            <label htmlFor="branch" className="text-xs text-muted-foreground">
              Branch
            </label>
            <select
              id="branch"
              name="branch"
              defaultValue={branchId ?? 'all'}
              className="h-8 rounded-md border border-input bg-transparent px-2 text-sm"
            >
              <option value="all">All branches</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="h-8 rounded-md border border-input bg-transparent px-3 text-sm hover:bg-accent"
            >
              Generate
            </button>
          </form>
        }
      />

      <p className="mb-4 text-sm text-muted-foreground">
        Period: <span className="font-medium text-foreground">{formatMonthLabel(`${month}-01`)}</span>
        {branchId ? null : <span> · All branches</span>}
      </p>

      <VatReportTable report={report} />

      <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
        <Summary label="Taxable revenue" value={formatVnd(report.taxable_total)} />
        <Summary label="VAT (10%)" value={formatVnd(report.vat_total)} tone="warning" />
        <Summary
          label="Non-taxable revenue"
          value={formatVnd(report.non_taxable_total)}
          tone="neutral"
        />
        <Summary
          label={`Needs classification (${report.needs_review_count} txn)`}
          value={formatVnd(report.needs_review_total)}
          tone="review"
        />
      </div>

      <p className="mt-3 text-xs text-muted-foreground">
        Gross revenue check: taxable + non-taxable + needs-classification ={' '}
        <span className="font-medium text-foreground">
          {formatVnd(
            report.taxable_total
              + report.non_taxable_total
              + report.needs_review_total,
          )}
        </span>
      </p>

      <p className="mt-4 text-xs text-muted-foreground">
        VND uses integer math: <code>vat = floor(taxable × 10 / 100)</code>. Submit
        the printable CSV (Misa export) to the tax authority. PDF rendering is on
        the roadmap.
      </p>
    </div>
  );
}

function Summary({
  label,
  value,
  tone = 'default',
}: {
  label: string;
  value: React.ReactNode;
  tone?: 'default' | 'warning' | 'neutral' | 'review';
}) {
  const borderClass =
    tone === 'review'
      ? 'border-amber-300 bg-amber-50/60 dark:border-amber-900/60 dark:bg-amber-950/20'
      : 'border-border bg-card';
  const valueClass =
    tone === 'warning' || tone === 'review'
      ? 'text-amber-700 dark:text-amber-300'
      : '';
  return (
    <div className={`rounded-xl border p-4 ${borderClass}`}>
      <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
        {label}
      </div>
      <div className={`mt-1 font-heading text-xl font-semibold ${valueClass}`}>
        {value}
      </div>
    </div>
  );
}
