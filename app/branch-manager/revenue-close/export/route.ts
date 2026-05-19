/**
 * GET /branch-manager/revenue-close/export?date=YYYY-MM-DD
 *
 * Streams the daily-close CSV for the branch manager's branch (US-BM.5).
 * RLS already restricts payment rows to the manager's branch; this route
 * additionally re-checks the role via `requireRole` so direct fetch from a
 * non-branch-manager account redirects to /403.
 *
 * Filename: `daily_close_<branch-slug>_<YYYY-MM-DD>.csv`
 *
 * Issue: #19
 */

import { NextResponse } from 'next/server';

import { requireRole } from '@/lib/auth/require-role';
import { createClient } from '@/lib/supabase/server';
import {
  buildDailyCloseCsv,
  dailyCloseCsvFilename,
  getDailyClosePayments,
} from '@/lib/data/branch-manager/daily-close-export';

export const dynamic = 'force-dynamic';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(request: Request): Promise<Response> {
  const { session } = await requireRole('branch_manager');
  if (!session.branchId) {
    return NextResponse.json(
      { error: 'Branch not assigned.' },
      { status: 400 },
    );
  }

  const url = new URL(request.url);
  const dateParam = url.searchParams.get('date') ?? '';
  const isoDate = DATE_PATTERN.test(dateParam)
    ? dateParam
    : new Date().toISOString().slice(0, 10);

  const supabase = await createClient();
  const { data: branch } = await supabase
    .from('branches')
    .select('name')
    .eq('id', session.branchId)
    .maybeSingle();

  const rows = await getDailyClosePayments(session.branchId, isoDate);
  const csv = buildDailyCloseCsv(rows);
  const filename = dailyCloseCsvFilename(branch?.name ?? 'branch', isoDate);

  return new NextResponse(csv, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    },
  });
}
