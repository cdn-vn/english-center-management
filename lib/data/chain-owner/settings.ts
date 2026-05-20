/**
 * Chain-settings reader (US-CO.3 / US-CO.4 / US-CO.5).
 *
 * Returns the singleton chain_settings row, creating defaults locally when
 * none exists yet (the row is materialised by the first server action that
 * mutates settings).
 *
 * Issue: #18
 */
import 'server-only';

import { createClient } from '@/lib/supabase/server';
import { DEFAULT_EXPENSE_APPROVAL_THRESHOLD_VND } from '@/lib/constants/finance';
import type { ChainSettingRow } from '@/lib/types/database';

export const DEFAULT_EXPENSE_APPROVAL_THRESHOLD =
  DEFAULT_EXPENSE_APPROVAL_THRESHOLD_VND;
export const DEFAULT_LEAVE_EXCEPTION_THRESHOLD = 10.0;
export const DEFAULT_MISA_SEQ_START = 1001;

export interface ChainSettings {
  chainId: string;
  expenseApprovalThreshold: number;
  leaveExceptionThreshold: number;
  nextMisaAccountSeq: number;
  isDefault: boolean;
}

export async function getChainSettings(
  chainId: string,
): Promise<ChainSettings> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('chain_settings')
      .select('*')
      .eq('chain_id', chainId)
      .maybeSingle();

    if (error) {
      console.error('[chain-owner] getChainSettings failed', {
        code: error.code,
      });
    }

    const row = (data ?? null) as ChainSettingRow | null;
    if (row) {
      return {
        chainId: row.chain_id,
        expenseApprovalThreshold: Number(row.expense_approval_threshold),
        leaveExceptionThreshold: Number(row.leave_exception_threshold),
        nextMisaAccountSeq: Number(row.next_misa_account_seq),
        isDefault: false,
      };
    }
  } catch (err) {
    console.error('[chain-owner] getChainSettings threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
  }

  return {
    chainId,
    expenseApprovalThreshold: DEFAULT_EXPENSE_APPROVAL_THRESHOLD,
    leaveExceptionThreshold: DEFAULT_LEAVE_EXCEPTION_THRESHOLD,
    nextMisaAccountSeq: DEFAULT_MISA_SEQ_START,
    isDefault: true,
  };
}
