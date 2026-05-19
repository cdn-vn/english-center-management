/**
 * Shared formatters — VND money, percentages, dates.
 *
 * VN rule: VND has no decimals. All amounts are stored as BIGINT VND in
 * the database, so we render with `Intl.NumberFormat('vi-VN')` and a
 * trailing ₫ for currency.
 *
 * Issue: #18
 */

const VND_FORMATTER = new Intl.NumberFormat('vi-VN', {
  style: 'currency',
  currency: 'VND',
  maximumFractionDigits: 0,
});

const COMPACT_VND_FORMATTER = new Intl.NumberFormat('vi-VN', {
  style: 'currency',
  currency: 'VND',
  notation: 'compact',
  compactDisplay: 'short',
  maximumFractionDigits: 1,
});

const NUMBER_FORMATTER = new Intl.NumberFormat('vi-VN');

const MONTH_FORMATTER = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  year: '2-digit',
});

const DATE_FORMATTER = new Intl.DateTimeFormat('en-CA');

export function formatVnd(amount: number | null | undefined): string {
  if (amount === null || amount === undefined) return '—';
  return VND_FORMATTER.format(amount);
}

export function formatVndCompact(amount: number | null | undefined): string {
  if (amount === null || amount === undefined) return '—';
  return COMPACT_VND_FORMATTER.format(amount);
}

export function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  return NUMBER_FORMATTER.format(value);
}

export function formatPercent(
  value: number | null | undefined,
  digits = 1,
): string {
  if (value === null || value === undefined) return '—';
  return `${value.toFixed(digits)}%`;
}

export function formatMonthLabel(monthIso: string): string {
  return MONTH_FORMATTER.format(new Date(monthIso));
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  return DATE_FORMATTER.format(new Date(iso));
}

/** Days elapsed since `iso` (positive = past). Returns null on invalid. */
export function daysSince(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const ms = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(ms)) return null;
  return Math.floor(ms / 86_400_000);
}
