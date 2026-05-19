/**
 * Shared helpers for server actions across all role modules.
 *
 * Lifted from `lib/actions/branch-manager/shared.ts` (#19) so the teacher
 * (and later sales-consultant / accountant / parent / student) modules can
 * reuse the same `ActionResult` envelope without duplicating the helpers.
 *
 * The original branch-manager file now re-exports from here for back-compat.
 *
 * Issue: #21
 */

export type ActionResult =
  | { ok: true; message?: string }
  | { ok: false; error: string; field?: string };

export function parseString(value: FormDataEntryValue | null): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function parseInteger(
  value: FormDataEntryValue | null,
): number | null {
  const str = parseString(value);
  if (!str) return null;
  const n = Number(str);
  if (!Number.isFinite(n) || !Number.isInteger(n)) return null;
  return n;
}

/**
 * Next.js `redirect()` throws a special error; callers that swallow generic
 * exceptions must rethrow this one so navigation still happens.
 */
export function isRedirect(err: unknown): boolean {
  return (
    typeof err === 'object'
    && err !== null
    && 'digest' in err
    && typeof (err as { digest?: unknown }).digest === 'string'
    && (err as { digest: string }).digest.startsWith('NEXT_REDIRECT')
  );
}
