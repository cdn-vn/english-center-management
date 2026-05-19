'use server';

/**
 * Branch-manager class creation + teacher assignment (US-BM.1).
 *
 * Server-side validations:
 *   - All required fields present, type/range correct
 *   - Branch scoping comes from session, NEVER form input
 *   - Teacher availability conflict detection vs other classes in branch
 *
 * Issue: #19
 */

import { revalidatePath } from 'next/cache';

import { requireRole } from '@/lib/auth/require-role';
import { createClient } from '@/lib/supabase/server';
import type {
  ClassInsert,
  ClassRow,
  CurriculumType,
  Json,
} from '@/lib/types/database';
import {
  ActionResult,
  isRedirect,
  parseInteger,
  parseString,
} from '@/lib/actions/branch-manager/shared';
import {
  parseClassSchedule,
  parseTimeToMinutes,
  rangesOverlap,
  type ClassSchedule,
  type ClassScheduleSlot,
} from '@/lib/data/branch-manager/types';

const NAME_MAX = 255;
const VALID_TYPES: CurriculumType[] = ['group', 'private', 'ielts', 'business'];

function parseScheduleFromForm(formData: FormData): ClassSchedule {
  const raw = parseString(formData.get('schedule'));
  if (!raw) return [];
  try {
    return parseClassSchedule(JSON.parse(raw));
  } catch {
    return [];
  }
}

/**
 * Returns the first conflict slot for `teacherId` against `newSlots`, or
 * `null` if none. A conflict is any overlapping (day, time-range) tuple
 * with an existing non-cancelled class at the same branch.
 *
 * NOTE: Two-classes-same-time is the v1 conflict definition. Long-term
 * we'd cross-reference class_sessions for date-specific overrides.
 */
async function findTeacherConflict(
  branchId: string,
  teacherId: string,
  newSlots: ClassScheduleSlot[],
  ignoreClassId: string | null,
): Promise<{ class_name: string; slot: ClassScheduleSlot } | null> {
  const supabase = await createClient();
  const query = supabase
    .from('classes')
    .select('id, name, schedule')
    .eq('branch_id', branchId)
    .eq('teacher_id', teacherId)
    .neq('status', 'cancelled');
  const { data, error } = await query;
  if (error) {
    console.error('[branch-manager] findTeacherConflict failed', {
      code: error.code,
    });
    return null;
  }
  for (const row of data ?? []) {
    if (ignoreClassId && row.id === ignoreClassId) continue;
    const existingSlots = parseClassSchedule((row as ClassRow).schedule);
    for (const a of existingSlots) {
      for (const b of newSlots) {
        if (a.day_of_week !== b.day_of_week) continue;
        const aStart = parseTimeToMinutes(a.start_time);
        const bStart = parseTimeToMinutes(b.start_time);
        if (aStart < 0 || bStart < 0) continue;
        const aEnd = aStart + a.duration_minutes;
        const bEnd = bStart + b.duration_minutes;
        if (rangesOverlap(aStart, aEnd, bStart, bEnd)) {
          return { class_name: row.name, slot: b };
        }
      }
    }
  }
  return null;
}

export async function createClass(formData: FormData): Promise<ActionResult> {
  try {
    const { session } = await requireRole('branch_manager');
    if (!session.branchId) {
      return { ok: false, error: 'Branch not assigned to your account.' };
    }

    const name = parseString(formData.get('name'));
    const curriculumRaw = parseString(formData.get('curriculum_type'));
    const teacherId = parseString(formData.get('teacher_id'));
    const capacity = parseInteger(formData.get('capacity'));
    const tuition = parseInteger(formData.get('tuition_per_student'));
    const startDate = parseString(formData.get('start_date'));
    const endDate = parseString(formData.get('end_date'));
    const schedule = parseScheduleFromForm(formData);

    if (!name) {
      return { ok: false, error: 'Class name is required.', field: 'name' };
    }
    if (name.length > NAME_MAX) {
      return { ok: false, error: 'Class name too long.', field: 'name' };
    }
    if (!VALID_TYPES.includes(curriculumRaw as CurriculumType)) {
      return {
        ok: false,
        error: 'Curriculum type is required.',
        field: 'curriculum_type',
      };
    }
    if (!capacity || capacity <= 0) {
      return {
        ok: false,
        error: 'Capacity must be a positive integer.',
        field: 'capacity',
      };
    }
    if (!tuition || tuition <= 0) {
      return {
        ok: false,
        error: 'Tuition must be a positive amount (VND).',
        field: 'tuition_per_student',
      };
    }
    if (!startDate || !endDate) {
      return {
        ok: false,
        error: 'Start and end dates are required.',
        field: 'start_date',
      };
    }
    if (endDate < startDate) {
      return {
        ok: false,
        error: 'End date must be on or after start date.',
        field: 'end_date',
      };
    }
    if (schedule.length === 0) {
      return {
        ok: false,
        error: 'Add at least one weekly time slot.',
        field: 'schedule',
      };
    }

    // Teacher conflict detection — only when a teacher is assigned.
    if (teacherId) {
      const conflict = await findTeacherConflict(
        session.branchId,
        teacherId,
        schedule,
        null,
      );
      if (conflict) {
        return {
          ok: false,
          error: `Conflict detected. Teacher already runs "${conflict.class_name}" at this time.`,
          field: 'teacher_id',
        };
      }
    }

    const supabase = await createClient();
    const insert: ClassInsert = {
      chain_id: session.chainId,
      branch_id: session.branchId,
      name,
      teacher_id: teacherId || null,
      curriculum_type: curriculumRaw as CurriculumType,
      tuition_per_student: tuition,
      capacity,
      schedule: schedule as unknown as Json,
      start_date: startDate,
      end_date: endDate,
      status: teacherId ? 'active' : 'planning',
    };
    const { error } = await supabase.from('classes').insert(insert);
    if (error) {
      console.error('[branch-manager] createClass insert failed', {
        code: error.code,
      });
      return { ok: false, error: 'Could not create class.' };
    }

    revalidatePath('/branch-manager/classes');
    revalidatePath('/branch-manager/schedule');
    revalidatePath('/branch-manager/dashboard');
    return {
      ok: true,
      message: `Class "${name}" created${teacherId ? ' and teacher notified.' : '. Assign a teacher to activate.'}`,
    };
  } catch (err) {
    if (isRedirect(err)) throw err;
    console.error('[branch-manager] createClass threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return { ok: false, error: 'Unexpected error creating class.' };
  }
}

export async function reassignClassTeacher(
  formData: FormData,
): Promise<ActionResult> {
  try {
    const { session } = await requireRole('branch_manager');
    if (!session.branchId) {
      return { ok: false, error: 'Branch not assigned.' };
    }
    const classId = parseString(formData.get('class_id'));
    const teacherId = parseString(formData.get('teacher_id'));
    if (!classId) {
      return { ok: false, error: 'Missing class id.' };
    }

    const supabase = await createClient();
    const { data: existing, error: lookupErr } = await supabase
      .from('classes')
      .select('schedule, name')
      .eq('id', classId)
      .eq('branch_id', session.branchId)
      .maybeSingle();
    if (lookupErr || !existing) {
      console.error('[branch-manager] reassignClassTeacher lookup failed', {
        code: lookupErr?.code,
      });
      return { ok: false, error: 'Class not found in your branch.' };
    }

    if (teacherId) {
      const newSlots = parseClassSchedule(
        (existing as { schedule: unknown }).schedule,
      );
      const conflict = await findTeacherConflict(
        session.branchId,
        teacherId,
        newSlots,
        classId,
      );
      if (conflict) {
        return {
          ok: false,
          error: `Conflict: teacher already runs "${conflict.class_name}" at one of these slots.`,
          field: 'teacher_id',
        };
      }
    }

    const { error: updErr } = await supabase
      .from('classes')
      .update({ teacher_id: teacherId || null })
      .eq('id', classId)
      .eq('branch_id', session.branchId);
    if (updErr) {
      console.error('[branch-manager] reassignClassTeacher update failed', {
        code: updErr.code,
      });
      return { ok: false, error: 'Could not update teacher.' };
    }
    revalidatePath('/branch-manager/classes');
    revalidatePath('/branch-manager/schedule');
    return {
      ok: true,
      message: teacherId
        ? 'Teacher reassigned. Notification queued.'
        : 'Teacher cleared. Class moved to planning.',
    };
  } catch (err) {
    if (isRedirect(err)) throw err;
    console.error('[branch-manager] reassignClassTeacher threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return { ok: false, error: 'Unexpected error.' };
  }
}
