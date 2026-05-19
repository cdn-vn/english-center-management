/**
 * Chain-owner KPI summary data access (US-CO.1).
 *
 * Reads the `v_chain_kpis` view, which returns one row per chain. RLS
 * limits the visible row to the caller's own chain.
 *
 * Issue: #18
 */
import 'server-only';

import { createClient } from '@/lib/supabase/server';

export interface ChainKpis {
  chainId: string;
  chainName: string;
  activeBranches: number;
  totalBranches: number;
  activeStudents: number;
  ytdRevenue: number;
  mtdRevenue: number;
}

export async function getChainKpis(chainId: string): Promise<ChainKpis | null> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('v_chain_kpis')
      .select('*')
      .eq('chain_id', chainId)
      .maybeSingle();

    if (error) {
      console.error('[chain-owner] getChainKpis failed', {
        chain_id: chainId,
        code: error.code,
      });
      return null;
    }
    if (!data) return null;

    return {
      chainId: data.chain_id,
      chainName: data.chain_name,
      activeBranches: Number(data.active_branches),
      totalBranches: Number(data.total_branches),
      activeStudents: Number(data.active_students),
      ytdRevenue: Number(data.ytd_revenue),
      mtdRevenue: Number(data.mtd_revenue),
    };
  } catch (err) {
    console.error('[chain-owner] getChainKpis threw', {
      chain_id: chainId,
      message: err instanceof Error ? err.message : 'unknown',
    });
    return null;
  }
}
