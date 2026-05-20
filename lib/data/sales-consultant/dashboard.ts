/**
 * Sales-consultant dashboard KPIs (US-SC.1, US-SC.3, US-SC.5 surface).
 *
 * Issue: #20
 */
import 'server-only';

import { createClient } from '@/lib/supabase/server';
import type { LeadRow, LeadStage } from '@/lib/types/database';

import { listCommissionsForConsultant, sumCommissionTotals } from './commissions';
import { LEAD_STAGE_ORDER, type ConsultantKpis } from './types';

function emptyStageMap(): Record<LeadStage, number> {
  return {
    cold: 0,
    demo_scheduled: 0,
    demo_done: 0,
    interested: 0,
    contract_signed: 0,
    enrolled: 0,
    dropped: 0,
  };
}

interface RecentClawJoin {
  id: string;
  enrollment_id: string;
  earned_amount: number;
  sessions_attended: number;
  claw_back_threshold: number;
  claw_back_date: string | null;
  enrollments: {
    students: { first_name: string; last_name: string } | null;
    classes: { name: string } | null;
  } | null;
}

export async function getConsultantKpis(
  consultantId: string,
): Promise<ConsultantKpis> {
  try {
    const supabase = await createClient();

    const [leadsRes, commissions, clawRes] = await Promise.all([
      supabase
        .from('leads')
        .select('stage')
        .eq('consultant_id', consultantId),
      listCommissionsForConsultant(consultantId),
      supabase
        .from('commissions')
        .select(
          `id, enrollment_id, earned_amount, sessions_attended,
           claw_back_threshold, claw_back_date,
           enrollments:enrollment_id (
             students:student_id ( first_name, last_name ),
             classes:class_id ( name )
           )`,
        )
        .eq('user_id', consultantId)
        .eq('claw_back', true)
        .order('claw_back_date', { ascending: false })
        .limit(5),
    ]);

    const leadsByStage = emptyStageMap();
    for (const lead of (leadsRes.data ?? []) as Pick<LeadRow, 'stage'>[]) {
      if (LEAD_STAGE_ORDER.includes(lead.stage)) {
        leadsByStage[lead.stage] += 1;
      }
    }

    const totals = sumCommissionTotals(commissions);

    // MTD paid: only commissions paid in current month, summing paid_amount.
    const firstOfMonthIso = new Date(
      Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1),
    ).toISOString();
    const paidMtd = commissions
      .filter(
        (c) =>
          c.status === 'paid'
          && new Date(c.created_at).toISOString() >= firstOfMonthIso,
      )
      .reduce((sum, c) => sum + c.paid_amount, 0);

    const recentClawBacks = ((clawRes.data ?? []) as unknown as RecentClawJoin[])
      .filter((row) => row.claw_back_date !== null)
      .map((row) => {
        const student = row.enrollments?.students;
        const klass = row.enrollments?.classes;
        return {
          commission_id: row.id,
          student_name: student
            ? `${student.first_name} ${student.last_name}`.trim()
            : 'Unknown student',
          class_name: klass?.name ?? 'Unknown class',
          amount: row.earned_amount,
          sessions_attended: row.sessions_attended,
          claw_back_threshold: row.claw_back_threshold,
          claw_back_date: row.claw_back_date as string,
        };
      });

    return {
      leadsByStage,
      pendingCommissionTotal: totals.pending,
      payableCommissionTotal: totals.payable,
      paidMtdTotal: paidMtd,
      clawedBackTotal: totals.clawed_back,
      recentClawBacks,
    };
  } catch (err) {
    console.error('[sales-consultant] getConsultantKpis threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return {
      leadsByStage: emptyStageMap(),
      pendingCommissionTotal: 0,
      payableCommissionTotal: 0,
      paidMtdTotal: 0,
      clawedBackTotal: 0,
      recentClawBacks: [],
    };
  }
}
