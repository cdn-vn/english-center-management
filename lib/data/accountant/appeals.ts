/**
 * Accountant — commission-appeal queue (US-SC.5 receiving side).
 *
 * Issue: #23
 */
import 'server-only';

import { createClient } from '@/lib/supabase/server';

import type { AppealDetailRow } from './types';

interface AppealJoin {
  id: string;
  reason: string;
  status: 'open' | 'upheld' | 'rejected';
  decision_at: string | null;
  decision_reason: string | null;
  created_at: string;
  commission_id: string;
  commissions: {
    earned_amount: number;
    sessions_attended: number;
    claw_back_threshold: number;
    claw_back_date: string | null;
    user_profiles: { full_name: string } | null;
    enrollments: {
      students: { first_name: string; last_name: string } | null;
      classes: { name: string } | null;
    } | null;
  } | null;
}

function shape(rows: AppealJoin[]): AppealDetailRow[] {
  return rows.map((r) => {
    const c = r.commissions;
    const student = c?.enrollments?.students;
    return {
      id: r.id,
      reason: r.reason,
      status: r.status,
      decision_at: r.decision_at,
      decision_reason: r.decision_reason,
      created_at: r.created_at,
      commission_id: r.commission_id,
      commission_amount: c?.earned_amount ?? 0,
      consultant_name: c?.user_profiles?.full_name ?? 'Consultant',
      student_name: student
        ? `${student.first_name} ${student.last_name}`.trim()
        : 'Unknown',
      class_name: c?.enrollments?.classes?.name ?? 'Class',
      sessions_attended: c?.sessions_attended ?? 0,
      claw_back_threshold: c?.claw_back_threshold ?? 4,
      claw_back_date: c?.claw_back_date ?? null,
    };
  });
}

const SELECT_BLOCK = `id, reason, status, decision_at, decision_reason,
       created_at, commission_id,
       commissions:commission_id (
         earned_amount, sessions_attended, claw_back_threshold,
         claw_back_date,
         user_profiles:user_id ( full_name ),
         enrollments:enrollment_id (
           students:student_id ( first_name, last_name ),
           classes:class_id ( name )
         )
       )`;

export async function listOpenAppeals(
  chainId: string,
): Promise<AppealDetailRow[]> {
  try {
    const supabase = await createClient();
    const { data } = await supabase
      .from('commission_appeals')
      .select(SELECT_BLOCK)
      .eq('chain_id', chainId)
      .eq('status', 'open')
      .order('created_at', { ascending: false });
    return shape(((data ?? []) as unknown) as AppealJoin[]);
  } catch (err) {
    console.error('[accountant] listOpenAppeals threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return [];
  }
}

export async function listResolvedAppeals(
  chainId: string,
): Promise<AppealDetailRow[]> {
  try {
    const supabase = await createClient();
    const { data } = await supabase
      .from('commission_appeals')
      .select(SELECT_BLOCK)
      .eq('chain_id', chainId)
      .in('status', ['upheld', 'rejected'])
      .order('decision_at', { ascending: false })
      .limit(100);
    return shape(((data ?? []) as unknown) as AppealJoin[]);
  } catch (err) {
    console.error('[accountant] listResolvedAppeals threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return [];
  }
}

export async function getAppealDetail(
  id: string,
): Promise<AppealDetailRow | null> {
  try {
    const supabase = await createClient();
    const { data } = await supabase
      .from('commission_appeals')
      .select(SELECT_BLOCK)
      .eq('id', id)
      .maybeSingle();
    if (!data) return null;
    return shape([data as unknown as AppealJoin])[0] ?? null;
  } catch (err) {
    console.error('[accountant] getAppealDetail threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return null;
  }
}
