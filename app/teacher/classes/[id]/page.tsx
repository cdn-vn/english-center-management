/**
 * /teacher/classes/[id] — per-class roster + student progress (US-T.4).
 *
 * Read-only. Attendance %, average score, and last comment per student.
 *
 * Issue: #21
 */

import { notFound } from 'next/navigation';
import { Users } from 'lucide-react';

import { requireRole } from '@/lib/auth/require-role';
import { getTeacherClassDetail } from '@/lib/data/teacher/classes';
import { formatDate } from '@/lib/format';
import { PageHeader } from '@/components/teacher/page-header';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

export const dynamic = 'force-dynamic';

export default async function TeacherClassDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { userId } = await requireRole('teacher');
  const { id } = await params;
  const detail = await getTeacherClassDetail(userId, id);
  if (!detail) notFound();

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Class detail"
        title={detail.class_name}
        description="Per-student progress for this class. Attendance percentage and average score are computed from sessions you have already marked."
      />

      {detail.students.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-muted/30 p-10 text-center">
          <Users
            className="mx-auto mb-3 size-8 text-muted-foreground"
            aria-hidden
          />
          <p className="text-sm text-muted-foreground">
            No active students in this class yet.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <Table>
            <TableHeader className="bg-muted/40">
              <TableRow>
                <TableHead>Student</TableHead>
                <TableHead className="text-right">Attendance</TableHead>
                <TableHead className="text-right">Sessions</TableHead>
                <TableHead className="text-right">Avg score</TableHead>
                <TableHead>Last comment</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {detail.students.map((s) => (
                <TableRow key={s.student_id}>
                  <TableCell className="font-medium">{s.full_name}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {s.attendance_percentage.toFixed(0)}%
                  </TableCell>
                  <TableCell className="text-right tabular-nums text-muted-foreground">
                    {s.sessions_present} P · {s.sessions_absent} A
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {s.average_score === null ? '—' : s.average_score.toFixed(1)}
                  </TableCell>
                  <TableCell className="max-w-sm text-sm text-muted-foreground">
                    {s.last_comment ? (
                      <span>
                        <span className="italic">“{s.last_comment}”</span>
                        {s.last_session_date ? (
                          <span className="ml-1 text-xs">
                            ({formatDate(s.last_session_date)})
                          </span>
                        ) : null}
                      </span>
                    ) : (
                      <span className="italic">No comments yet</span>
                    )}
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
