/**
 * Shared types + client-safe helpers for teacher utilization view
 * (US-CO.3). Lives separately from `teachers.ts` so client components can
 * import the CSV helper without pulling the `server-only` data module.
 *
 * Issue: #18
 */

export interface TeacherUtilization {
  teacherId: string;
  fullName: string;
  branchId: string | null;
  branchName: string;
  leaveDaysYtd: number;
  sessionsScheduled: number;
  sessionsAbsent: number;
  absencePercentage: number;
  flagged: boolean;
}

export function utilizationToCsv(rows: TeacherUtilization[]): string {
  const header = [
    'Teacher',
    'Branch',
    'Leave Days YTD',
    'Sessions Scheduled',
    'Sessions Absent',
    'Absence %',
    'Flagged',
  ].join(',');
  const lines = rows.map((r) =>
    [
      csvEscape(r.fullName),
      csvEscape(r.branchName),
      r.leaveDaysYtd,
      r.sessionsScheduled,
      r.sessionsAbsent,
      r.absencePercentage,
      r.flagged ? 'YES' : 'no',
    ].join(','),
  );
  return [header, ...lines].join('\n');
}

function csvEscape(value: string): string {
  if (/[",\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}
