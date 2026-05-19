/**
 * Shared helpers for branch-manager server actions.
 *
 * Issue: #19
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

export function isRedirect(err: unknown): boolean {
  return (
    typeof err === 'object'
    && err !== null
    && 'digest' in err
    && typeof (err as { digest?: unknown }).digest === 'string'
    && (err as { digest: string }).digest.startsWith('NEXT_REDIRECT')
  );
}
