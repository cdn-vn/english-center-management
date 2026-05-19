/**
 * Weekly schedule data for branch manager (US-BM.1 AC: weekly grid).
 *
 * Returns the set of class_sessions falling inside a date range with
 * denormalised class + teacher info, plus the class.schedule JSON so
 * recurring slots can be drawn even for weeks without materialised
 * sessions yet.
 *
 * Issue: #19
 */
import 'server-only';

import { createClient } from '@/lib/supabase/server';
import {
  parseClassSchedule,
  type ClassSchedule,
} from '@/lib/data/branch-manager/types';

export interface ScheduleEntry {
  class_id: string;
  class_name: string;
  teacher_id: string | null;
  teacher_full_name: string | null;
  curriculum_type: string;
  schedule: ClassSchedule;
  capacity: number;
  enrolled_count: number;
}

export async function getBranchWeeklySchedule(
  branchId: string,
): Promise<ScheduleEntry[]> {
  try {
    const supabase = await createClient();
    const { data: classes, error } = await supabase
      .from('classes')
      .select(
        'id, name, teacher_id, curriculum_type, schedule, capacity, status',
      )
      .eq('branch_id', branchId)
      .neq('status', 'cancelled');

    if (error) {
      console.error('[branch-manager] getBranchWeeklySchedule failed', {
        code: error.code,
      });
      return [];
    }

    const classRows = classes ?? [];
    if (classRows.length === 0) return [];

    const teacherIds = classRows
      .map((c) => c.teacher_id)
      .filter((v): v is string => Boolean(v));
    const teacherMap = new Map<string, string>();
    if (teacherIds.length > 0) {
      const { data: teachers } = await supabase
        .from('user_profiles')
        .select('id, full_name')
        .in('id', teacherIds);
      for (const t of teachers ?? []) teacherMap.set(t.id, t.full_name);
    }

    const classIds = classRows.map((c) => c.id);
    const enrolMap = new Map<string, number>();
    if (classIds.length > 0) {
      const { data: enrolments } = await supabase
        .from('enrollments')
        .select('class_id, status')
        .in('class_id', classIds)
        .eq('status', 'active');
      for (const e of enrolments ?? []) {
        enrolMap.set(e.class_id, (enrolMap.get(e.class_id) ?? 0) + 1);
      }
    }

    return classRows.map((c) => ({
      class_id: c.id,
      class_name: c.name,
      teacher_id: c.teacher_id,
      teacher_full_name: c.teacher_id
        ? (teacherMap.get(c.teacher_id) ?? null)
        : null,
      curriculum_type: c.curriculum_type,
      schedule: parseClassSchedule(c.schedule),
      capacity: c.capacity,
      enrolled_count: enrolMap.get(c.id) ?? 0,
    }));
  } catch (err) {
    console.error('[branch-manager] getBranchWeeklySchedule threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return [];
  }
}
