/**
 * Lookup helpers backing the enrollment-contract form (US-SC.2).
 *
 * Issue: #20
 */
import 'server-only';

import { createClient } from '@/lib/supabase/server';

export interface ClassOption {
  id: string;
  name: string;
  curriculum_type: 'group' | 'private' | 'ielts' | 'business';
  tuition_per_student: number;
  capacity: number;
}

export interface StudentOption {
  id: string;
  full_name: string;
}

export async function listAvailableClasses(
  branchId: string,
): Promise<ClassOption[]> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('classes')
      .select('id, name, curriculum_type, tuition_per_student, capacity, status')
      .eq('branch_id', branchId)
      .in('status', ['planning', 'active'])
      .order('name', { ascending: true });
    if (error || !data) {
      if (error) {
        console.error('[sales-consultant] listAvailableClasses failed', {
          code: error.code,
        });
      }
      return [];
    }
    return data.map((c) => ({
      id: c.id,
      name: c.name,
      curriculum_type: c.curriculum_type,
      tuition_per_student: c.tuition_per_student,
      capacity: c.capacity,
    }));
  } catch (err) {
    console.error('[sales-consultant] listAvailableClasses threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return [];
  }
}

export async function listBranchStudents(
  branchId: string,
): Promise<StudentOption[]> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('students')
      .select('id, first_name, last_name')
      .eq('branch_id', branchId)
      .order('last_name', { ascending: true });
    if (error || !data) {
      if (error) {
        console.error('[sales-consultant] listBranchStudents failed', {
          code: error.code,
        });
      }
      return [];
    }
    return data.map((s) => ({
      id: s.id,
      full_name: `${s.first_name} ${s.last_name}`.trim(),
    }));
  } catch (err) {
    console.error('[sales-consultant] listBranchStudents threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return [];
  }
}

export interface ActiveCommissionRule {
  id: string;
  rate: number;
  claw_back_sessions: number;
  version: number;
  effective_from: string;
}

export async function getActiveSalesConsultantRule(
  chainId: string,
): Promise<ActiveCommissionRule | null> {
  try {
    const supabase = await createClient();
    const today = new Date().toISOString().slice(0, 10);
    const { data, error } = await supabase
      .from('commission_rules')
      .select(
        'id, rate, claw_back_sessions, version, effective_from, effective_to',
      )
      .eq('chain_id', chainId)
      .eq('role', 'sales_consultant')
      .lte('effective_from', today)
      .order('effective_from', { ascending: false })
      .order('version', { ascending: false });
    if (error || !data) {
      if (error) {
        console.error('[sales-consultant] getActiveSCRule failed', {
          code: error.code,
        });
      }
      return null;
    }
    // The first row whose effective_to is null or >= today.
    for (const row of data) {
      if (
        row.effective_to === null
        || (typeof row.effective_to === 'string' && row.effective_to >= today)
      ) {
        return {
          id: row.id,
          rate: Number(row.rate),
          claw_back_sessions: row.claw_back_sessions,
          version: row.version,
          effective_from: row.effective_from,
        };
      }
    }
    return null;
  } catch (err) {
    console.error('[sales-consultant] getActiveSCRule threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return null;
  }
}
