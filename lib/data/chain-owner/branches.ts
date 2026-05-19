/**
 * Chain-owner branches data access (US-CO.5 + open/close action).
 *
 * Issue: #18
 */
import 'server-only';

import { createClient } from '@/lib/supabase/server';
import type { BranchRow, BranchStatus } from '@/lib/types/database';

export interface BranchSummary extends BranchRow {
  manager_full_name: string | null;
  student_count: number;
  class_count: number;
}

export async function listBranches(
  chainId: string,
): Promise<BranchSummary[]> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('branches')
      .select('*')
      .eq('chain_id', chainId)
      .order('created_at', { ascending: true });

    if (error) {
      console.error('[chain-owner] listBranches failed', { code: error.code });
      return [];
    }

    const branches = (data ?? []) as BranchRow[];
    if (branches.length === 0) return [];

    // Manager names (chain_owner SELECTs all user_profiles in chain).
    const managerIds = branches
      .map((b) => b.manager_user_id)
      .filter((v): v is string => Boolean(v));

    const managerMap = new Map<string, string>();
    if (managerIds.length > 0) {
      const { data: managers } = await supabase
        .from('user_profiles')
        .select('id, full_name')
        .in('id', managerIds);
      for (const m of managers ?? []) {
        managerMap.set(m.id, m.full_name);
      }
    }

    // Per-branch enrollment + class counts (single round-trip each — RLS
    // covers chain scoping). Could be denormalised later if needed.
    const { data: enrollments } = await supabase
      .from('enrollments')
      .select('branch_id, status')
      .eq('chain_id', chainId)
      .eq('status', 'active');

    const studentCounts = new Map<string, number>();
    for (const e of enrollments ?? []) {
      studentCounts.set(
        e.branch_id,
        (studentCounts.get(e.branch_id) ?? 0) + 1,
      );
    }

    const { data: classes } = await supabase
      .from('classes')
      .select('branch_id, status')
      .eq('chain_id', chainId);

    const classCounts = new Map<string, number>();
    for (const c of classes ?? []) {
      classCounts.set(c.branch_id, (classCounts.get(c.branch_id) ?? 0) + 1);
    }

    return branches.map((b) => ({
      ...b,
      manager_full_name: b.manager_user_id
        ? (managerMap.get(b.manager_user_id) ?? null)
        : null,
      student_count: studentCounts.get(b.id) ?? 0,
      class_count: classCounts.get(b.id) ?? 0,
    }));
  } catch (err) {
    console.error('[chain-owner] listBranches threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return [];
  }
}

export async function listManagerCandidates(
  chainId: string,
): Promise<Array<{ id: string; full_name: string; branch_id: string | null }>> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('user_profiles')
      .select('id, full_name, branch_id')
      .eq('chain_id', chainId)
      .eq('role', 'branch_manager')
      .order('full_name', { ascending: true });

    if (error) {
      console.error('[chain-owner] listManagerCandidates failed', {
        code: error.code,
      });
      return [];
    }
    return data ?? [];
  } catch (err) {
    console.error('[chain-owner] listManagerCandidates threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return [];
  }
}

export function branchStatusLabel(status: BranchStatus): string {
  return status === 'active' ? 'Active' : 'Closed';
}
