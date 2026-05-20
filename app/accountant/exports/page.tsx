/**
 * /accountant/exports — Misa CSV export form (US-A.5).
 *
 * Issue: #23
 */

import { requireRole } from '@/lib/auth/require-role';
import { listChainBranches } from '@/lib/data/accountant/branches';
import { PageHeader } from '@/components/accountant/page-header';
import { MisaExportForm } from '@/components/accountant/misa-export-form';

export default async function ExportsPage() {
  const { session } = await requireRole('accountant');
  const branches = await listChainBranches(session.chainId);

  return (
    <div>
      <PageHeader
        eyebrow="Accountant"
        title="Misa export"
        description="Generate a Misa-compatible CSV of revenue and expenses for a branch / month. Import the file directly into Misa or Bravo."
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-border bg-card p-5">
          <h2 className="mb-1 text-sm font-semibold tracking-tight">
            Build export
          </h2>
          <p className="mb-4 text-xs text-muted-foreground">
            Filename will be{' '}
            <code>misa_export_&#123;branch-slug&#125;_&#123;YYYY-MM&#125;.csv</code>.
            Only completed payments and approved / paid expenses are included.
          </p>
          <MisaExportForm branches={branches} />
        </section>

        <section className="rounded-xl border border-border bg-card p-5">
          <h2 className="mb-2 text-sm font-semibold tracking-tight">
            Account-code map (v1)
          </h2>
          <p className="mb-3 text-xs text-muted-foreground">
            Hard-coded for v1. Per-branch overrides will land in a follow-up
            release.
          </p>
          <dl className="space-y-1.5 text-sm">
            <Row code="1000" label="Tuition revenue" />
            <Row code="1200" label="Teacher salary" />
            <Row code="1300" label="Rent" />
            <Row code="1400" label="Utilities" />
            <Row code="1500" label="Marketing / materials / other" />
          </dl>
        </section>
      </div>
    </div>
  );
}

function Row({ code, label }: { code: string; label: string }) {
  return (
    <div className="flex items-center justify-between border-b border-border/60 pb-1.5 last:border-b-0">
      <span className="font-mono text-xs">{code}</span>
      <span className="text-muted-foreground">{label}</span>
    </div>
  );
}
