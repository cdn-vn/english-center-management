/**
 * /branch-manager/classes — list + create branch classes (US-BM.1).
 *
 * Issue: #19
 */

import { GraduationCap } from 'lucide-react';

import { requireRole } from '@/lib/auth/require-role';
import {
  classStatusLabel,
  listBranchClasses,
  listBranchTeachers,
} from '@/lib/data/branch-manager/classes';
import {
  CURRICULUM_LABEL,
  WEEKDAY_LABEL,
} from '@/lib/data/branch-manager/types';
import { formatDate, formatVnd } from '@/lib/format';
import { PageHeader } from '@/components/branch-manager/page-header';
import { CreateClassDialog } from '@/components/branch-manager/create-class-dialog';
import { ReassignTeacherForm } from '@/components/branch-manager/reassign-teacher-form';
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

export default async function BranchManagerClassesPage() {
  const { session } = await requireRole('branch_manager');
  if (!session.branchId) {
    return (
      <p className="text-sm text-muted-foreground">
        Branch assignment missing — ask your chain owner.
      </p>
    );
  }
  const [classes, teachers] = await Promise.all([
    listBranchClasses(session.branchId),
    listBranchTeachers(session.branchId),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Curriculum"
        title="Classes"
        description="Create classes, assign teachers, and surface scheduling conflicts before they hit the timetable."
        action={<CreateClassDialog teachers={teachers} />}
      />

      {classes.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-muted/30 p-10 text-center">
          <GraduationCap
            className="mx-auto mb-3 size-8 text-muted-foreground"
            aria-hidden
          />
          <h2 className="font-heading text-base font-semibold">
            No classes yet
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            Use{' '}
            <span className="font-medium text-foreground">“New class”</span> to
            create the first one. Tuition is prepaid 3–6 months and{' '}
            <strong>non-refundable</strong> — communicate terms to parents at
            enrolment.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <Table>
            <TableHeader className="bg-muted/40">
              <TableRow>
                <TableHead>Class</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Schedule</TableHead>
                <TableHead>Teacher</TableHead>
                <TableHead className="text-right">Roster</TableHead>
                <TableHead className="text-right">Tuition</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {classes.map((c) => (
                <TableRow key={c.id} id={c.id}>
                  <TableCell>
                    <div className="font-medium">{c.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {formatDate(c.start_date)} → {formatDate(c.end_date)}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline">
                      {CURRICULUM_LABEL[c.curriculum_type] ?? c.curriculum_type}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs">
                    {c.parsed_schedule.length === 0 ? (
                      <span className="text-muted-foreground">—</span>
                    ) : (
                      c.parsed_schedule.map((s, i) => (
                        <div key={i} className="tabular-nums">
                          {WEEKDAY_LABEL[s.day_of_week]} {s.start_time}{' '}
                          <span className="text-muted-foreground">
                            ({s.duration_minutes}m)
                          </span>
                        </div>
                      ))
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col gap-1">
                      <span className="text-sm">
                        {c.teacher_full_name ?? (
                          <span className="italic text-muted-foreground">
                            Unassigned
                          </span>
                        )}
                      </span>
                      <ReassignTeacherForm
                        classId={c.id}
                        currentTeacherId={c.teacher_id}
                        teachers={teachers}
                      />
                    </div>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {c.enrolled_count} / {c.capacity}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatVnd(c.tuition_per_student)}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={c.status === 'active' ? 'default' : 'outline'}
                    >
                      {classStatusLabel(c.status)}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <p className="text-xs text-muted-foreground">
        Tuition values are per student per cycle. Private classes are priced
        differently from group classes; verify the rate matches the
        curriculum_type before saving.
      </p>
    </div>
  );
}
