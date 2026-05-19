/**
 * /chain-owner/commission-rules — versioned commission rule CRUD (US-CO.2 + AC).
 *
 * Issue: #18
 */

import { Plus, Pencil } from 'lucide-react';

import { requireRole } from '@/lib/auth/require-role';
import { listCommissionRules } from '@/lib/data/chain-owner/commission-rules';
import { formatDate, formatPercent } from '@/lib/format';
import { PageHeader } from '@/components/chain-owner/page-header';
import { CommissionRuleDialog } from '@/components/chain-owner/commission-rule-dialog';
import { DeleteCommissionRule } from '@/components/chain-owner/delete-commission-rule';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

export const dynamic = 'force-dynamic';

const ROLE_LABEL: Record<string, string> = {
  sales_consultant: 'Sales consultant',
  teacher: 'Teacher',
  branch_manager: 'Branch manager',
};

export default async function ChainOwnerCommissionRulesPage() {
  const { session } = await requireRole('chain_owner');
  const rules = await listCommissionRules(session.chainId);

  // Group by role so the latest version sits on top, with history collapsed
  // below.
  const grouped = new Map<string, typeof rules>();
  for (const r of rules) {
    const list = grouped.get(r.role) ?? [];
    list.push(r);
    grouped.set(r.role, list);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Compensation"
        title="Commission rules"
        description="Version-tracked commission percentages and claw-back thresholds per role. New rules apply to future enrolments only."
        action={
          <CommissionRuleDialog
            trigger={
              <Button size="sm">
                <Plus className="size-3.5" aria-hidden /> New rule
              </Button>
            }
          />
        }
      />

      {rules.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-muted/30 p-10 text-center">
          <h2 className="font-heading text-base font-semibold">
            No commission rules yet
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            The schema falls back to the legacy 10% default trigger. Add an
            explicit rule per role to lock in your chain&apos;s policy.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {Array.from(grouped.entries()).map(([role, list]) => {
            const [latest, ...history] = list;
            if (!latest) return null;
            return (
              <section
                key={role}
                className="overflow-hidden rounded-xl border border-border bg-card"
              >
                <header className="flex items-center justify-between gap-3 border-b border-border bg-muted/30 px-4 py-3">
                  <div>
                    <h2 className="font-heading text-sm font-semibold">
                      {ROLE_LABEL[role] ?? role}
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      Currently active: v{latest.version} —{' '}
                      {formatPercent(latest.rate)} (claw-back &lt;
                      {latest.claw_back_sessions} sessions)
                    </p>
                  </div>
                  <CommissionRuleDialog
                    rule={latest}
                    trigger={
                      <Button variant="outline" size="sm">
                        <Pencil className="size-3.5" aria-hidden /> Edit current
                      </Button>
                    }
                  />
                </header>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Version</TableHead>
                      <TableHead className="text-right">Rate</TableHead>
                      <TableHead className="text-right">
                        Claw-back &lt; sessions
                      </TableHead>
                      <TableHead>Effective from</TableHead>
                      <TableHead>Notes</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {[latest, ...history].map((r) => (
                      <TableRow key={r.id}>
                        <TableCell>
                          <div className="flex items-center gap-2 font-medium">
                            v{r.version}
                            {r === latest ? (
                              <Badge className="bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                                Active
                              </Badge>
                            ) : null}
                            {r.is_retro_override ? (
                              <Badge variant="outline" className="text-amber-600">
                                Retro
                              </Badge>
                            ) : null}
                          </div>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatPercent(r.rate)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {r.claw_back_sessions}
                        </TableCell>
                        <TableCell className="text-sm">
                          {formatDate(r.effective_from)}
                        </TableCell>
                        <TableCell className="max-w-sm text-sm text-muted-foreground">
                          {r.notes ?? (r.override_reason ?? '—')}
                        </TableCell>
                        <TableCell className="text-right">
                          <DeleteCommissionRule id={r.id} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </section>
            );
          })}
        </div>
      )}

      <p className="text-xs text-muted-foreground">
        Commissions stay <strong>pending</strong> until the enrolment is fully
        paid. If the student drops below the claw-back threshold, the
        commission is reversed automatically.
      </p>
    </div>
  );
}
