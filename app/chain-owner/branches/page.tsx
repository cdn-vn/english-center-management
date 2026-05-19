/**
 * /chain-owner/branches — open/close branches + create new (US-CO.5 + AC).
 *
 * Issue: #18
 */

import { Building2 } from 'lucide-react';

import { requireRole } from '@/lib/auth/require-role';
import {
  listBranches,
  listManagerCandidates,
} from '@/lib/data/chain-owner/branches';
import { formatDate } from '@/lib/format';
import { PageHeader } from '@/components/chain-owner/page-header';
import { CreateBranchDialog } from '@/components/chain-owner/create-branch-dialog';
import { BranchRowActions } from '@/components/chain-owner/branch-row-actions';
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

export default async function ChainOwnerBranchesPage() {
  const { session } = await requireRole('chain_owner');
  const [branches, managers] = await Promise.all([
    listBranches(session.chainId),
    listManagerCandidates(session.chainId),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Network"
        title="Branches"
        description="Open new branches, close existing ones, and reassign managers across the chain."
        action={<CreateBranchDialog managers={managers} />}
      />

      {branches.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-muted/30 p-10 text-center">
          <Building2
            className="mx-auto mb-3 size-8 text-muted-foreground"
            aria-hidden
          />
          <h2 className="font-heading text-base font-semibold">
            No branches yet
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            Use{' '}
            <span className="font-medium text-foreground">“New branch”</span> to
            open the first one. Each branch inherits curriculum templates and
            commission rules from chain defaults.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <Table>
            <TableHeader className="bg-muted/40">
              <TableRow>
                <TableHead>Branch</TableHead>
                <TableHead>Manager</TableHead>
                <TableHead className="text-right">Active students</TableHead>
                <TableHead className="text-right">Classes</TableHead>
                <TableHead>Opened</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {branches.map((b) => (
                <TableRow key={b.id}>
                  <TableCell>
                    <div className="font-medium">{b.name}</div>
                    {b.address ? (
                      <div className="text-xs text-muted-foreground">
                        {b.address}
                      </div>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-sm">
                    {b.manager_full_name ?? (
                      <span className="text-muted-foreground italic">
                        Unassigned
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {b.student_count}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {b.class_count}
                  </TableCell>
                  <TableCell className="text-sm">
                    {formatDate(b.created_at)}
                  </TableCell>
                  <TableCell>
                    {b.status === 'active' ? (
                      <Badge className="bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                        Active
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-muted-foreground">
                        Closed
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <BranchRowActions branchId={b.id} status={b.status} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <p className="text-xs text-muted-foreground">
        Closing a branch immediately hides its classes from new enrolments —
        existing students and the per-branch revenue report remain visible for
        historical accounting.
      </p>
    </div>
  );
}
