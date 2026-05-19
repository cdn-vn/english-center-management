'use client';

/**
 * Per-branch revenue table — sortable by branch name, MTD, QTD, YTD, and
 * the per-class-type breakdown columns (US-CO.1 + AC).
 *
 * Client-side sort only; server reload would be needed for cross-month
 * sorting which is delivered via the date/branch filter form.
 *
 * Issue: #18
 */

import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, AlertTriangle } from 'lucide-react';

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { daysSince, formatDate, formatVnd } from '@/lib/format';
import type { BranchRevenueSummary } from '@/lib/data/chain-owner/revenue-types';

type SortKey =
  | 'branchName'
  | 'mtd'
  | 'qtd'
  | 'ytd'
  | 'group'
  | 'privateCls'
  | 'ielts'
  | 'business';

interface Props {
  rows: BranchRevenueSummary[];
}

const STALE_THRESHOLD_DAYS = 7;

export function BranchRevenueTable({ rows }: Props) {
  const [sortKey, setSortKey] = useState<SortKey>('ytd');
  const [direction, setDirection] = useState<'asc' | 'desc'>('desc');

  const sorted = useMemo(() => {
    const copy = [...rows];
    copy.sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      if (typeof av === 'string' && typeof bv === 'string') {
        return direction === 'asc'
          ? av.localeCompare(bv)
          : bv.localeCompare(av);
      }
      const an = Number(av ?? 0);
      const bn = Number(bv ?? 0);
      return direction === 'asc' ? an - bn : bn - an;
    });
    return copy;
  }, [rows, sortKey, direction]);

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setDirection((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setDirection('desc');
    }
  }

  if (rows.length === 0) {
    return (
      <div className="rounded-md border border-dashed border-border bg-muted/30 p-8 text-center text-sm text-muted-foreground">
        No branches yet. Create one from the Branches page.
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <Table>
        <TableHeader className="bg-muted/40">
          <TableRow>
            <SortHeader
              label="Branch"
              active={sortKey === 'branchName'}
              direction={direction}
              onClick={() => toggleSort('branchName')}
            />
            <SortHeader
              label="MTD"
              align="right"
              active={sortKey === 'mtd'}
              direction={direction}
              onClick={() => toggleSort('mtd')}
            />
            <SortHeader
              label="QTD"
              align="right"
              active={sortKey === 'qtd'}
              direction={direction}
              onClick={() => toggleSort('qtd')}
            />
            <SortHeader
              label="YTD"
              align="right"
              active={sortKey === 'ytd'}
              direction={direction}
              onClick={() => toggleSort('ytd')}
            />
            <SortHeader
              label="Group"
              align="right"
              active={sortKey === 'group'}
              direction={direction}
              onClick={() => toggleSort('group')}
            />
            <SortHeader
              label="Private"
              align="right"
              active={sortKey === 'privateCls'}
              direction={direction}
              onClick={() => toggleSort('privateCls')}
            />
            <SortHeader
              label="IELTS"
              align="right"
              active={sortKey === 'ielts'}
              direction={direction}
              onClick={() => toggleSort('ielts')}
            />
            <SortHeader
              label="Business"
              align="right"
              active={sortKey === 'business'}
              direction={direction}
              onClick={() => toggleSort('business')}
            />
            <TableHead className="text-right">Last payment</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sorted.map((r) => {
            const stale =
              r.lastPaymentDate
                ? (daysSince(r.lastPaymentDate) ?? 0) >= STALE_THRESHOLD_DAYS
                : true;
            return (
              <TableRow key={r.branchId}>
                <TableCell className="font-medium">
                  <div className="flex items-center gap-2">
                    {r.branchName}
                    {r.branchStatus === 'inactive' ? (
                      <Badge variant="outline" className="text-muted-foreground">
                        Closed
                      </Badge>
                    ) : null}
                  </div>
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatVnd(r.mtd)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatVnd(r.qtd)}
                </TableCell>
                <TableCell className="text-right font-semibold tabular-nums">
                  {formatVnd(r.ytd)}
                </TableCell>
                <TableCell className="text-right tabular-nums text-muted-foreground">
                  {formatVnd(r.group)}
                </TableCell>
                <TableCell className="text-right tabular-nums text-muted-foreground">
                  {formatVnd(r.privateCls)}
                </TableCell>
                <TableCell className="text-right tabular-nums text-muted-foreground">
                  {formatVnd(r.ielts)}
                </TableCell>
                <TableCell className="text-right tabular-nums text-muted-foreground">
                  {formatVnd(r.business)}
                </TableCell>
                <TableCell className="text-right text-xs">
                  {stale ? (
                    <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300">
                      <AlertTriangle className="size-3" aria-hidden />
                      {formatDate(r.lastPaymentDate)}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">
                      {formatDate(r.lastPaymentDate)}
                    </span>
                  )}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

function SortHeader({
  label,
  active,
  direction,
  onClick,
  align = 'left',
}: {
  label: string;
  active: boolean;
  direction: 'asc' | 'desc';
  onClick: () => void;
  align?: 'left' | 'right';
}) {
  const Icon = active ? (direction === 'asc' ? ArrowUp : ArrowDown) : ArrowUpDown;
  return (
    <TableHead className={cn(align === 'right' && 'text-right')}>
      <Button
        variant="ghost"
        size="sm"
        onClick={onClick}
        className={cn(
          '-ml-1 inline-flex h-7 items-center gap-1 font-medium text-muted-foreground',
          align === 'right' && '-mr-1 ml-auto',
        )}
      >
        {label}
        <Icon className="size-3" aria-hidden />
      </Button>
    </TableHead>
  );
}
