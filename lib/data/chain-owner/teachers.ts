/**
 * Chain-owner teacher utilization (US-CO.3).
 *
 * Issue: #18
 */
import 'server-only';

import { createClient } from '@/lib/supabase/server';

import type { TeacherUtilization } from './teachers-types';
export type { TeacherUtilization } from './teachers-types';

export async function listTeacherUtilization(
  chainId: string,
  threshold: number,
): Promise<TeacherUtilization[]> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('v_teacher_utilization')
      .select('*')
      .eq('chain_id', chainId);

    if (error) {
      console.error('[chain-owner] listTeacherUtilization failed', {
        code: error.code,
      });
      return [];
    }

    const rows = data ?? [];
    const branchIds = Array.from(
      new Set(
        rows.map((r) => r.branch_id).filter((v): v is string => Boolean(v)),
      ),
    );
    const branchMap = new Map<string, string>();
    if (branchIds.length > 0) {
      const { data: branches } = await supabase
        .from('branches')
        .select('id, name')
        .in('id', branchIds);
      for (const b of branches ?? []) branchMap.set(b.id, b.name);
    }

    return rows
      .map((r) => ({
        teacherId: r.teacher_id,
        fullName: r.full_name,
        branchId: r.branch_id,
        branchName: r.branch_id
          ? (branchMap.get(r.branch_id) ?? '—')
          : '—',
        leaveDaysYtd: Number(r.leave_days_ytd),
        sessionsScheduled: Number(r.sessions_scheduled),
        sessionsAbsent: Number(r.sessions_absent),
        absencePercentage: Number(r.absence_percentage),
        flagged: Number(r.absence_percentage) > threshold,
      }))
      .sort((a, b) => b.absencePercentage - a.absencePercentage);
  } catch (err) {
    console.error('[chain-owner] listTeacherUtilization threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return [];
  }
}

