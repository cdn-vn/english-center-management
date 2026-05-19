'use client';

/**
 * Sortable teacher-utilization table + CSV export (US-CO.3).
 *
 * Issue: #18
 */

import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Download,
  AlertTriangle,
} from 'lucide-react';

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
import {
  utilizationToCsv,
  type TeacherUtilization,
} from '@/lib/data/chain-owner/teachers-types';

type SortKey =
  | 'fullName'
  | 'branchName'
  | 'leaveDaysYtd'
  | 'absencePercentage';

export function TeacherUtilizationTable({
  rows,
  threshold,
}: {
  rows: TeacherUtilization[];
  threshold: number;
}) {
  const [sortKey, setSortKey] = useState<SortKey>('absencePercentage');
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

  function onExportCsv() {
    const csv = utilizationToCsv(sorted);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `teacher-utilization-${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-end">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onExportCsv}
          disabled={sorted.length === 0}
        >
          <Download className="size-3.5" aria-hidden /> Export CSV
        </Button>
      </div>
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <Table>
          <TableHeader className="bg-muted/40">
            <TableRow>
              <SortHeader
                label="Teacher"
                active={sortKey === 'fullName'}
                direction={direction}
                onClick={() => toggle('fullName')}
              />
              <SortHeader
                label="Branch"
                active={sortKey === 'branchName'}
                direction={direction}
                onClick={() => toggle('branchName')}
              />
              <SortHeader
                label="Leave days YTD"
                align="right"
                active={sortKey === 'leaveDaysYtd'}
                direction={direction}
                onClick={() => toggle('leaveDaysYtd')}
              />
              <TableHead className="text-right">Sessions absent</TableHead>
              <SortHeader
                label="Absence %"
                align="right"
                active={sortKey === 'absencePercentage'}
                direction={direction}
                onClick={() => toggle('absencePercentage')}
              />
              <TableHead className="text-right">Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sorted.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={6}
                  className="py-8 text-center text-sm text-muted-foreground"
                >
                  No teachers in this chain yet.
                </TableCell>
              </TableRow>
            ) : (
              sorted.map((r) => (
                <TableRow key={r.teacherId}>
                  <TableCell className="font-medium">{r.fullName}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {r.branchName}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {r.leaveDaysYtd}
                  </TableCell>
                  <TableCell className="text-right tabular-nums text-muted-foreground">
                    {r.sessionsAbsent} / {r.sessionsScheduled}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {r.absencePercentage.toFixed(1)}%
                  </TableCell>
                  <TableCell className="text-right">
                    {r.flagged ? (
                      <Badge
                        variant="destructive"
                        className="inline-flex items-center gap-1"
                      >
                        <AlertTriangle className="size-3" aria-hidden /> Above
                        threshold
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-muted-foreground">
                        OK
                      </Badge>
                    )}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
      <p className="text-xs text-muted-foreground">
        Threshold: {threshold.toFixed(1)}% — change it on the right.
      </p>
    </div>
  );

  function toggle(key: SortKey) {
    if (sortKey === key) {
      setDirection((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setDirection('desc');
    }
  }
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
