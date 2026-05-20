/**
 * Best-effort audit_logs writer (#25 follow-up).
 *
 * The accountant module fires `supabase.from('audit_logs').insert(...)` after
 * payments / commissions / expenses mutations without awaiting via a guarded
 * try/catch. We use the same pattern but newly cover the `leads` table —
 * DB triggers exist for payments / commissions / expenses / enrollments only,
 * leaving lead-stage transitions (the substrate for commission claw-back
 * disputes) without a forensic record.
 *
 * Failure mode: this helper NEVER throws. If the audit row write fails we
 * log a structured error and swallow — the parent action's primary mutation
 * has already succeeded.
 *
 * Issue: #25
 */
import 'server-only';

import { createClient } from '@/lib/supabase/server';
import type { AuditAction, Json } from '@/lib/types/database';

interface AuditEntry {
  chainId: string;
  userId: string | null;
  tableName: string;
  action: AuditAction;
  recordId?: string;
  /** Free-form JSON payload describing the change. */
  newData?: Record<string, unknown>;
  /** Optional prior state for UPDATE / DELETE rows. */
  oldData?: Record<string, unknown>;
  /** Label used in console.error so the call site is identifiable. */
  source: string;
}

export async function writeAuditLog(entry: AuditEntry): Promise<void> {
  try {
    const supabase = await createClient();
    const { error } = await supabase.from('audit_logs').insert({
      chain_id: entry.chainId,
      table_name: entry.tableName,
      action: entry.action,
      old_data: entry.oldData
        ? (entry.oldData as unknown as Json)
        : null,
      new_data: entry.newData
        ? (entry.newData as unknown as Json)
        : null,
      user_id: entry.userId,
    });
    if (error) {
      console.error(`[audit] ${entry.source} audit_log failed`, {
        code: error.code,
      });
    }
  } catch (err) {
    console.error(`[audit] ${entry.source} audit_log threw`, {
      message: err instanceof Error ? err.message : 'unknown',
    });
  }
}
