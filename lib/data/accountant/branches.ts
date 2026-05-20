/**
 * Accountant — branch list helper. Used by filter selects + Misa export.
 *
 * Issue: #23
 */
import 'server-only';

import { createClient } from '@/lib/supabase/server';

export interface BranchOption {
  id: string;
  name: string;
}

export async function listChainBranches(
  chainId: string,
): Promise<BranchOption[]> {
  try {
    const supabase = await createClient();
    const { data } = await supabase
      .from('branches')
      .select('id, name, status')
      .eq('chain_id', chainId)
      .eq('status', 'active')
      .order('name');
    return (data ?? []).map((b) => ({ id: b.id, name: b.name }));
  } catch (err) {
    console.error('[accountant] listChainBranches threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return [];
  }
}

export async function getBranch(chainId: string, branchId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from('branches')
    .select('id, name, chain_id')
    .eq('chain_id', chainId)
    .eq('id', branchId)
    .maybeSingle();
  return data;
}
