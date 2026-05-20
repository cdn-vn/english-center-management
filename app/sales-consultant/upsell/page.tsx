/**
 * /sales-consultant/upsell — candidate filter (US-SC.4).
 *
 * Filters surfaced as URL search params so the consultant can bookmark a
 * preferred view. Defaults align with the use-case: attendance ≥ 70%,
 * remaining credits ≤ 5, no existing private lesson.
 *
 * Issue: #20
 */

import { requireRole } from '@/lib/auth/require-role';
import { listUpsellCandidates } from '@/lib/data/sales-consultant/upsell';
import { PageHeader } from '@/components/sales-consultant/page-header';

const MIN_ATT_DEFAULT = 70;
const MAX_CREDIT_DEFAULT = 5;

function clampInt(raw: string | undefined, def: number, min: number, max: number) {
  if (!raw) return def;
  const n = Number(raw);
  if (!Number.isFinite(n)) return def;
  return Math.max(min, Math.min(max, Math.round(n)));
}

export default async function UpsellPage({
  searchParams,
}: {
  searchParams: Promise<{
    min_att?: string;
    max_credit?: string;
    only_no_private?: string;
  }>;
}) {
  const { session } = await requireRole('sales_consultant');
  const sp = await searchParams;
  const minAtt = clampInt(sp.min_att, MIN_ATT_DEFAULT, 0, 100);
  const maxCredit = clampInt(sp.max_credit, MAX_CREDIT_DEFAULT, 0, 999);
  const onlyNoPrivate = sp.only_no_private !== 'false';

  if (!session.branchId) {
    return (
      <div>
        <PageHeader title="Upsell candidates" />
        <p className="text-sm text-muted-foreground">
          Your account is not assigned to a branch.
        </p>
      </div>
    );
  }

  const all = await listUpsellCandidates(session.branchId);
  const filtered = all.filter(
    (c) =>
      c.attendance_pct >= minAtt
      && c.remaining_credits <= maxCredit
      && (!onlyNoPrivate || !c.has_private_lesson),
  );

  return (
    <div>
      <PageHeader
        eyebrow="Upsell"
        title="Candidates ready to upgrade"
        description="Active students whose attendance and credit balance suggest they're ready for private lessons or extra credits."
      />

      <form
        method="get"
        className="mb-5 grid gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-4"
      >
        <label className="space-y-1 text-sm">
          <span className="text-xs uppercase tracking-wider text-muted-foreground">
            Min attendance (%)
          </span>
          <input
            type="number"
            name="min_att"
            min={0}
            max={100}
            step={5}
            defaultValue={minAtt}
            className="h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          />
        </label>
        <label className="space-y-1 text-sm">
          <span className="text-xs uppercase tracking-wider text-muted-foreground">
            Max remaining credits
          </span>
          <input
            type="number"
            name="max_credit"
            min={0}
            max={999}
            defaultValue={maxCredit}
            className="h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          />
        </label>
        <label className="flex items-end gap-2 text-sm">
          <input
            type="checkbox"
            name="only_no_private"
            value="true"
            defaultChecked={onlyNoPrivate}
            className="size-4"
          />
          <span>Only students without a private lesson</span>
        </label>
        <div className="flex items-end">
          <button
            type="submit"
            className="inline-flex h-9 w-full items-center justify-center rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            Apply filters
          </button>
        </div>
      </form>

      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        {filtered.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-muted-foreground">
            No upsell candidates match the current filters.
          </p>
        ) : (
          <table className="min-w-full text-sm">
            <thead className="bg-muted/40 text-left text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-3 py-2.5">Student</th>
                <th className="px-3 py-2.5">Class</th>
                <th className="px-3 py-2.5 text-right">Attendance (4w)</th>
                <th className="px-3 py-2.5 text-right">Credits left</th>
                <th className="px-3 py-2.5">Has private?</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map((c) => (
                <tr key={c.enrollment_id} className="hover:bg-muted/30">
                  <td className="px-3 py-2.5 font-medium">{c.full_name}</td>
                  <td className="px-3 py-2.5 text-muted-foreground">
                    {c.class_name}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    {c.attendance_pct}%
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    {c.remaining_credits}
                  </td>
                  <td className="px-3 py-2.5">
                    {c.has_private_lesson ? 'Yes' : 'No'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
