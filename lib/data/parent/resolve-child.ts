/**
 * Helper used by every child-scoped Parent route. Resolves the `childId`
 * query param to an owned child or redirects.
 *
 * If the parent has no `?childId=` set, fall back to their first child. If
 * they pass a `childId` that is NOT theirs, redirect to /403 — this catches
 * IDOR attempts even before RLS would.
 *
 * Issue: #22
 */
import 'server-only';

import { redirect } from 'next/navigation';

import { getDefaultChild, getOwnChild } from '@/lib/data/parent/children';
import type { ChildSummary } from '@/lib/data/portal/types';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Returns the validated child for this parent. Caller passes the
 * `searchParams.childId` value (string | undefined) and the parent's
 * user id.
 *
 * Behaviour:
 *   - childId valid + belongs to parent → returns that child
 *   - childId missing → returns first child OR null (parent has none yet)
 *   - childId malformed OR foreign → `redirect('/403?from=...')` (never returns)
 */
export async function resolveChild(
  parentUserId: string,
  childIdParam: string | string[] | undefined,
): Promise<ChildSummary | null> {
  const raw = Array.isArray(childIdParam) ? childIdParam[0] : childIdParam;
  if (!raw) {
    return await getDefaultChild(parentUserId);
  }
  if (!UUID.test(raw)) {
    redirect('/403?from=%2Fparent');
  }
  const child = await getOwnChild(parentUserId, raw);
  if (!child) {
    redirect('/403?from=%2Fparent');
  }
  return child;
}
