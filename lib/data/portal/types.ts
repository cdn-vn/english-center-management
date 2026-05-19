/**
 * Shared types + helpers for the Student & Parent portals (#22).
 *
 * The two portals show the same fundamental views (attendance log,
 * schedule, tuition + credits), only differing in WHOSE data is fetched.
 * Centralising the row shapes keeps the rendering components identical.
 */

import {
  type ClassSchedule,
  CURRICULUM_LABEL,
  parseClassSchedule,
  WEEKDAY_LABEL,
} from '@/lib/data/branch-manager/types';
import type {
  AttendanceStatus,
  EnrollmentPaymentStatus,
  EnrollmentStatus,
  MakeupRequestStatus,
} from '@/lib/types/database';

export { CURRICULUM_LABEL, parseClassSchedule, WEEKDAY_LABEL };
export type { ClassSchedule };

/** Minimal student descriptor used by the parent child-switcher. */
export interface ChildSummary {
  id: string;
  first_name: string;
  last_name: string;
  branch_id: string;
}

/** Per-enrollment tuition + credit view for the tuition page. */
export interface EnrollmentTuitionView {
  enrollment_id: string;
  class_id: string;
  class_name: string;
  curriculum_type: string;
  status: EnrollmentStatus;
  payment_status: EnrollmentPaymentStatus;
  tuition_amount: number;
  amount_paid: number;
  outstanding: number;
  credit_balance: number;
}

/** Attendance row joined with class metadata. */
export interface AttendanceRowView {
  id: string;
  session_date: string;
  status: AttendanceStatus;
  feedback_score: number | null;
  feedback_comment: string | null;
  class_id: string;
  class_name: string;
  enrollment_id: string;
}

/** Aggregate attendance KPIs across an enrollment / student. */
export interface AttendanceSummary {
  total: number;
  present: number;
  absent: number;
  excused: number;
  makeup: number;
  attendance_percentage: number; // 0..100
}

/** One materialised upcoming session. */
export interface UpcomingSessionView {
  session_id: string;
  class_id: string;
  class_name: string;
  curriculum_type: string;
  session_date: string;
  session_time: string;
  duration_minutes: number;
  room: string | null;
  teacher_name: string | null;
}

/** A make-up request as rendered in the parent/student list. */
export interface MakeupRequestView {
  id: string;
  status: MakeupRequestStatus;
  manager_response: string | null;
  created_at: string;
  enrollment_id: string;
  class_name: string;
  absent_session_date: string;
  requested_session_date: string;
  requested_session_time: string;
}

/** Payment history row for the tuition page. */
export interface PaymentRowView {
  id: string;
  amount: number;
  payment_date: string;
  payment_method: string;
  status: string;
  enrollment_id: string;
  class_name: string;
}

/** Aggregate over a list of {@link AttendanceRowView}. */
export function summariseAttendance(
  rows: ReadonlyArray<Pick<AttendanceRowView, 'status'>>,
): AttendanceSummary {
  let present = 0;
  let absent = 0;
  let excused = 0;
  let makeup = 0;
  for (const r of rows) {
    if (r.status === 'present') present += 1;
    else if (r.status === 'absent') absent += 1;
    else if (r.status === 'excused') excused += 1;
    else if (r.status === 'makeup') makeup += 1;
  }
  const total = present + absent + excused + makeup;
  // Conventional metric: present (+makeup) counted as attended;
  // excused does not count against the student.
  const denom = total - excused;
  const attended = present + makeup;
  const pct = denom === 0 ? 0 : (attended / denom) * 100;
  return {
    total,
    present,
    absent,
    excused,
    makeup,
    attendance_percentage: Number(pct.toFixed(1)),
  };
}

/** Tone band for an attendance % per US-P.1 (>85 green, 70..85 amber, <70 red). */
export function attendanceTone(pct: number): 'positive' | 'warning' | 'danger' {
  if (pct >= 85) return 'positive';
  if (pct >= 70) return 'warning';
  return 'danger';
}
