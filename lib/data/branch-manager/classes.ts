/**
 * Branch-manager class data access (US-BM.1).
 *
 * Returns classes scoped to the manager's branch with denormalised teacher
 * name + enrolment counts for the list/schedule pages.
 *
 * Issue: #19
 */
import 'server-only';

import { createClient } from '@/lib/supabase/server';
import type { ClassRow, ClassStatus } from '@/lib/types/database';
import {
  parseClassSchedule,
  type ClassSchedule,
} from '@/lib/data/branch-manager/types';

export interface ClassWithTeacher extends ClassRow {
  teacher_full_name: string | null;
  enrolled_count: number;
  parsed_schedule: ClassSchedule;
}

export async function listBranchClasses(
  branchId: string,
): Promise<ClassWithTeacher[]> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('classes')
      .select('*')
      .eq('branch_id', branchId)
      .order('start_date', { ascending: false });

    if (error) {
      console.error('[branch-manager] listBranchClasses failed', {
        code: error.code,
      });
      return [];
    }
    const classes = (data ?? []) as ClassRow[];
    if (classes.length === 0) return [];

    const teacherIds = classes
      .map((c) => c.teacher_id)
      .filter((v): v is string => Boolean(v));
    const classIds = classes.map((c) => c.id);

    const teacherMap = new Map<string, string>();
    if (teacherIds.length > 0) {
      const { data: teachers } = await supabase
        .from('user_profiles')
        .select('id, full_name')
        .in('id', teacherIds);
      for (const t of teachers ?? []) teacherMap.set(t.id, t.full_name);
    }

    const enrolCounts = new Map<string, number>();
    if (classIds.length > 0) {
      const { data: enrolments } = await supabase
        .from('enrollments')
        .select('class_id, status')
        .in('class_id', classIds)
        .eq('status', 'active');
      for (const e of enrolments ?? []) {
        enrolCounts.set(e.class_id, (enrolCounts.get(e.class_id) ?? 0) + 1);
      }
    }

    return classes.map((c) => ({
      ...c,
      teacher_full_name: c.teacher_id
        ? (teacherMap.get(c.teacher_id) ?? null)
        : null,
      enrolled_count: enrolCounts.get(c.id) ?? 0,
      parsed_schedule: parseClassSchedule(c.schedule),
    }));
  } catch (err) {
    console.error('[branch-manager] listBranchClasses threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return [];
  }
}

export async function listBranchTeachers(
  branchId: string,
): Promise<Array<{ id: string; full_name: string }>> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('user_profiles')
      .select('id, full_name')
      .eq('branch_id', branchId)
      .eq('role', 'teacher')
      .order('full_name', { ascending: true });

    if (error) {
      console.error('[branch-manager] listBranchTeachers failed', {
        code: error.code,
      });
      return [];
    }
    return data ?? [];
  } catch (err) {
    console.error('[branch-manager] listBranchTeachers threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return [];
  }
}

export function classStatusLabel(status: ClassStatus): string {
  switch (status) {
    case 'planning':
      return 'Planning';
    case 'active':
      return 'Active';
    case 'completed':
      return 'Completed';
    case 'cancelled':
      return 'Cancelled';
    default:
      return status;
  }
}
