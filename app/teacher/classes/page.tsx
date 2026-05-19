/**
 * /teacher/classes — own classes list (US-T.4 entry).
 *
 * Issue: #21
 */

import Link from 'next/link';
import { GraduationCap } from 'lucide-react';

import { requireRole } from '@/lib/auth/require-role';
import { listTeacherClasses } from '@/lib/data/teacher/classes';
import { formatDate } from '@/lib/format';
import { CURRICULUM_LABEL } from '@/lib/data/teacher/types';
import { PageHeader } from '@/components/teacher/page-header';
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

const STATUS_TONE: Record<string, 'default' | 'outline' | 'destructive'> = {
  active: 'default',
  planning: 'outline',
  completed: 'outline',
  cancelled: 'destructive',
};

export default async function TeacherClassesPage() {
  const { userId } = await requireRole('teacher');
  const classes = await listTeacherClasses(userId);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Roster"
        title="My classes"
        description="Classes where you are the primary teacher. Open any class to see per-student progress."
      />

      {classes.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-muted/30 p-10 text-center">
          <GraduationCap
            className="mx-auto mb-3 size-8 text-muted-foreground"
            aria-hidden
          />
          <p className="text-sm text-muted-foreground">
            No classes assigned. Ask your branch manager.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <Table>
            <TableHeader className="bg-muted/40">
              <TableRow>
                <TableHead>Class</TableHead>
                <TableHead>Curriculum</TableHead>
                <TableHead className="text-right">Students</TableHead>
                <TableHead>Schedule window</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {classes.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="font-medium">
                    <Link
                      href={`/teacher/classes/${c.id}`}
                      className="hover:underline"
                    >
                      {c.name}
                    </Link>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {CURRICULUM_LABEL[c.curriculum_type] ?? c.curriculum_type}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {c.enrolled_count} / {c.capacity}
                  </TableCell>
                  <TableCell className="text-sm tabular-nums text-muted-foreground">
                    {formatDate(c.start_date)} → {formatDate(c.end_date)}
                  </TableCell>
                  <TableCell>
                    <Badge variant={STATUS_TONE[c.status] ?? 'outline'}>
                      {c.status}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
