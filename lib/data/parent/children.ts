/**
 * Parent → children lookup (US-P.6 multi-child support).
 *
 * RLS `students_parent_select` already restricts rows to students whose
 * `parent_id = auth.uid()`. We also pass the explicit filter for query
 * clarity / defence-in-depth.
 *
 * Issue: #22
 */
import 'server-only';

import { createClient } from '@/lib/supabase/server';
import type { ChildSummary } from '@/lib/data/portal/types';

/** Return all children visible to the calling parent, ordered by name. */
export async function listChildren(parentUserId: string): Promise<ChildSummary[]> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('students')
      .select('id, first_name, last_name, branch_id')
      .eq('parent_id', parentUserId)
      .order('first_name', { ascending: true });

    if (error) {
      console.error('[parent] listChildren failed', { code: error.code });
      return [];
    }
    return (data ?? []) as ChildSummary[];
  } catch (err) {
    console.error('[parent] listChildren threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return [];
  }
}

/**
 * Validate a `childId` belongs to the calling parent. Returns the child
 * row when valid, else null. Callers MUST treat null as 403.
 */
export async function getOwnChild(
  parentUserId: string,
  childId: string,
): Promise<ChildSummary | null> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('students')
      .select('id, first_name, last_name, branch_id')
      .eq('id', childId)
      .eq('parent_id', parentUserId)
      .maybeSingle();
    if (error) {
      console.error('[parent] getOwnChild failed', { code: error.code });
      return null;
    }
    return (data as ChildSummary | null) ?? null;
  } catch (err) {
    console.error('[parent] getOwnChild threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return null;
  }
}

/**
 * Pick the default child for a parent — first by name. Returns null when the
 * parent has no children linked yet.
 */
export async function getDefaultChild(
  parentUserId: string,
): Promise<ChildSummary | null> {
  const all = await listChildren(parentUserId);
  return all[0] ?? null;
}
