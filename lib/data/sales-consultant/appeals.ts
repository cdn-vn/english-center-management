/**
 * Commission appeal mailbox (US-SC.5).
 *
 * Issue: #20
 */
import 'server-only';

import { createClient } from '@/lib/supabase/server';
import type { CommissionAppealRow } from '@/lib/types/database';

import type { AppealRowDto } from './types';

export async function listAppealsForConsultant(
  consultantId: string,
): Promise<AppealRowDto[]> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('commission_appeals')
      .select(
        'id, commission_id, reason, status, decision_at, decision_reason, created_at',
      )
      .eq('consultant_id', consultantId)
      .order('created_at', { ascending: false });
    if (error || !data) {
      if (error) {
        console.error('[sales-consultant] listAppeals failed', {
          code: error.code,
        });
      }
      return [];
    }
    return (data as Array<Pick<
      CommissionAppealRow,
      | 'id'
      | 'commission_id'
      | 'reason'
      | 'status'
      | 'decision_at'
      | 'decision_reason'
      | 'created_at'
    >>).map((row) => ({
      id: row.id,
      commission_id: row.commission_id,
      reason: row.reason,
      status: row.status,
      decision_at: row.decision_at,
      decision_reason: row.decision_reason,
      created_at: row.created_at,
    }));
  } catch (err) {
    console.error('[sales-consultant] listAppeals threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return [];
  }
}

export async function getClawedBackCommissionsForAppeal(
  consultantId: string,
): Promise<
  Array<{ id: string; label: string; earned_amount: number; date: string | null }>
> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('commissions')
      .select(
        `id, earned_amount, claw_back_date,
         enrollments:enrollment_id (
           students:student_id ( first_name, last_name )
         )`,
      )
      .eq('user_id', consultantId)
      .eq('claw_back', true)
      .order('claw_back_date', { ascending: false });
    if (error || !data) {
      if (error) {
        console.error('[sales-consultant] getClawed failed', {
          code: error.code,
        });
      }
      return [];
    }
    type Row = {
      id: string;
      earned_amount: number;
      claw_back_date: string | null;
      enrollments: {
        students: { first_name: string; last_name: string } | null;
      } | null;
    };
    return (data as unknown as Row[]).map((row) => {
      const s = row.enrollments?.students;
      const name = s ? `${s.first_name} ${s.last_name}`.trim() : 'Student';
      return {
        id: row.id,
        label: `${name} · ${row.claw_back_date ?? '—'}`,
        earned_amount: row.earned_amount,
        date: row.claw_back_date,
      };
    });
  } catch (err) {
    console.error('[sales-consultant] getClawed threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return [];
  }
}
