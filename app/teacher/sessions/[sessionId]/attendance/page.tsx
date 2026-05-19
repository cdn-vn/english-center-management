/**
 * /teacher/sessions/[sessionId]/attendance — attendance form (US-T.2).
 *
 * Server-renders the roster + existing attendance state and hands them to
 * the client form. The 24h lock decision is made server-side.
 *
 * Issue: #21
 */

import { notFound } from 'next/navigation';
import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';

import { requireRole } from '@/lib/auth/require-role';
import { getSessionForAttendance } from '@/lib/data/teacher/sessions';
import { formatDate } from '@/lib/format';
import { PageHeader } from '@/components/teacher/page-header';
import { AttendanceForm } from '@/components/teacher/attendance-form';

export const dynamic = 'force-dynamic';

export default async function TeacherAttendancePage({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const { userId } = await requireRole('teacher');
  const { sessionId } = await params;
  const bundle = await getSessionForAttendance(userId, sessionId);
  if (!bundle) notFound();

  return (
    <div className="space-y-6">
      <Link
        href="/teacher/schedule"
        className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
      >
        <ChevronLeft className="size-3.5" aria-hidden /> Back to schedule
      </Link>

      <PageHeader
        eyebrow="Attendance"
        title={bundle.class_name}
        description={`Session on ${formatDate(bundle.session_date)} at ${bundle.session_time.slice(0, 5)} · ${bundle.roster.length} students enrolled.`}
      />

      {bundle.is_locked ? (
        <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-200">
          This session is more than 24 hours old. Attendance is read-only —
          contact your branch manager to file an audit correction.
        </div>
      ) : null}

      <AttendanceForm
        sessionId={bundle.session_id}
        roster={bundle.roster}
        readOnly={bundle.is_locked}
      />
    </div>
  );
}
