'use server';

/**
 * Accountant — Misa CSV export (US-A.5).
 *
 * Returns the CSV body to the client (no S3 upload v1). The client component
 * builds a Blob + download link from the response.
 *
 * Issue: #23
 */

import { requireRole } from '@/lib/auth/require-role';
import { createClient } from '@/lib/supabase/server';
import {
  type ActionResult,
  isRedirect,
  parseString,
} from '@/lib/actions/shared';
import {
  getMisaRows,
  rowsToCsv,
  slugifyBranchName,
} from '@/lib/data/accountant/misa';

export type ExportResult =
  | { ok: true; filename: string; csv: string; rowCount: number }
  | { ok: false; error: string; field?: string };

function monthFirstAndLast(month: string): { start: string; end: string } | null {
  if (!/^\d{4}-\d{2}$/.test(month)) return null;
  const start = `${month}-01`;
  const next = new Date(`${month}-01T00:00:00Z`);
  next.setUTCMonth(next.getUTCMonth() + 1);
  next.setUTCDate(0); // last day of original month
  return { start, end: next.toISOString().slice(0, 10) };
}

export async function generateMisaCsv(
  formData: FormData,
): Promise<ExportResult> {
  try {
    const { session, userId } = await requireRole('accountant');
    const branchId = parseString(formData.get('branch_id'));
    const month = parseString(formData.get('month'));
    const includeTuition = parseString(formData.get('include_tuition')) !== 'false';
    const includeExpenses = parseString(formData.get('include_expenses')) !== 'false';

    if (!branchId) {
      return { ok: false, error: 'Choose a branch.', field: 'branch_id' };
    }
    const range = monthFirstAndLast(month);
    if (!range) {
      return { ok: false, error: 'Month must be YYYY-MM.', field: 'month' };
    }
    if (!includeTuition && !includeExpenses) {
      return { ok: false, error: 'Pick at least one export type.' };
    }

    const supabase = await createClient();
    const { data: branch } = await supabase
      .from('branches')
      .select('id, name, chain_id')
      .eq('id', branchId)
      .maybeSingle();
    if (!branch || branch.chain_id !== session.chainId) {
      return { ok: false, error: 'Branch is outside your chain.' };
    }

    const rows = await getMisaRows(
      session.chainId,
      branchId,
      range.start,
      range.end,
      { includeTuition, includeExpenses },
    );

    if (rows.length === 0) {
      return {
        ok: false,
        error: 'No matching transactions in this period.',
      };
    }

    const csv = rowsToCsv(rows);
    const filename = `misa_export_${slugifyBranchName(branch.name)}_${month}.csv`;

    await supabase.from('audit_logs').insert({
      chain_id: session.chainId,
      table_name: 'payments',
      action: 'INSERT',
      new_data: {
        kind: 'misa_export',
        branch_id: branchId,
        month,
        row_count: rows.length,
        filename,
      },
      user_id: userId,
    });

    return { ok: true, filename, csv, rowCount: rows.length };
  } catch (err) {
    if (isRedirect(err)) throw err;
    console.error('[accountant] generateMisaCsv threw', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return { ok: false, error: 'Unexpected error generating export.' };
  }
}

/** Thin wrapper used by useFormState / useActionState. */
export async function generateMisaCsvAction(
  _prev: ExportResult | null,
  formData: FormData,
): Promise<ExportResult> {
  return generateMisaCsv(formData);
}

/** Wrap server-action ActionResult shape for forms that don't need the CSV. */
export async function genericExportResult(
  result: ExportResult,
): Promise<ActionResult> {
  return result.ok
    ? { ok: true, message: `Exported ${result.rowCount} rows.` }
    : { ok: false, error: result.error, field: result.field };
}
