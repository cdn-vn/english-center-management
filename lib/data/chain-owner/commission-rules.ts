/**
 * Chain-owner commission-rule data access (US-CO.2).
 *
 * The rules are versioned: each (chain_id, role) line in the UI shows the
 * latest version + a history of past versions.
 *
 * Issue: #18
 */
import 'server-only';

import { createClient } from '@/lib/supabase/server';
import type { CommissionRuleRow } from '@/lib/types/database';

export async function listCommissionRules(
  chainId: string,
): Promise<CommissionRuleRow[]> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('commission_rules')
      .select('*')
      .eq('chain_id', chainId)
      .order('role', { ascending: true })
      .order('version', { ascending: false });

    if (error) {
      console.error('[chain-owner] listCommissionRules failed', {
        code: error.code,
      });
      return [];
    }
    return (data ?? []) as CommissionRuleRow[];
  } catch (err) {
    console.error('[chain-owner] listCommissionRules threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return [];
  }
}
