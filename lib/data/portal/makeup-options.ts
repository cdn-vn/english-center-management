/**
 * Pre-load data for the make-up request form:
 *   - recent absent sessions a student can choose from
 *   - upcoming class_sessions usable as a make-up slot
 *
 * Sibling of `makeup-requests.ts` to keep each file under the 200-line
 * coding standard.
 *
 * Issue: #22
 */
import 'server-only';

import { createClient } from '@/lib/supabase/server';

export interface AbsentSession {
  attendance_id: string;
  session_date: string;
  enrollment_id: string;
  class_id: string;
  class_name: string;
}

interface AbsentJoin {
  id: string;
  session_date: string;
  enrollment_id: string;
  class_id: string;
  classes: { name: string } | { name: string }[] | null;
}

/** Recent absent attendance rows for a student. */
export async function listAbsentSessions(
  studentId: string,
): Promise<AbsentSession[]> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('attendance')
      .select('id, session_date, enrollment_id, class_id, classes:class_id(name)')
      .eq('student_id', studentId)
      .eq('status', 'absent')
      .order('session_date', { ascending: false })
      .limit(20);

    if (error) {
      console.error('[portal] listAbsentSessions failed', { code: error.code });
      return [];
    }

    return ((data ?? []) as unknown as AbsentJoin[]).map((a) => {
      const cls = Array.isArray(a.classes) ? a.classes[0] : a.classes;
      return {
        attendance_id: a.id,
        session_date: a.session_date,
        enrollment_id: a.enrollment_id,
        class_id: a.class_id,
        class_name: cls?.name ?? 'Class',
      };
    });
  } catch (err) {
    console.error('[portal] listAbsentSessions threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return [];
  }
}

export interface AvailableSlot {
  session_id: string;
  session_date: string;
  session_time: string;
  class_id: string;
}

/** Future class_sessions for `classId`, excluding `excludeSessionId`. */
export async function listAvailableSlots(
  classId: string,
  excludeSessionId: string,
): Promise<AvailableSlot[]> {
  try {
    const supabase = await createClient();
    const today = new Date().toISOString().slice(0, 10);
    const { data, error } = await supabase
      .from('class_sessions')
      .select('id, session_date, session_time, class_id')
      .eq('class_id', classId)
      .gte('session_date', today)
      .order('session_date', { ascending: true })
      .limit(30);
    if (error) {
      console.error('[portal] listAvailableSlots failed', { code: error.code });
      return [];
    }
    return (data ?? [])
      .filter((s) => s.id !== excludeSessionId)
      .map((s) => ({
        session_id: s.id,
        session_date: s.session_date,
        session_time: s.session_time,
        class_id: s.class_id,
      }));
  } catch (err) {
    console.error('[portal] listAvailableSlots threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return [];
  }
}
