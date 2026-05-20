/**
 * Centralised finance / time-window constants.
 *
 * Lifted out of individual action and data modules (#25 follow-up) so VN
 * business-rule changes (VND inflation, edit-window policy) only need to be
 * updated in one place.
 *
 * Issue: #25
 */

/**
 * 24-hour edit / void / attendance-edit window in milliseconds.
 *
 * Used by:
 *   - accountant/payments.ts            voidPayment lock
 *   - components/accountant/void-payment-button.tsx
 *   - teacher/attendance.ts             24h attendance edit window
 *   - data/teacher/sessions.ts          isLocked flag
 */
export const VOID_WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * Default expense-approval threshold (VND) when chain_settings row is
 * missing or unset.
 *
 * Used by:
 *   - data/chain-owner/settings.ts      DEFAULT_EXPENSE_APPROVAL_THRESHOLD
 *   - data/accountant/types.ts          NEEDS_APPROVAL_FALLBACK_THRESHOLD
 *
 * 50,000,000 VND ≈ a single mid-size expense; below this accountants can
 * record without owner sign-off.
 */
export const DEFAULT_EXPENSE_APPROVAL_THRESHOLD_VND = 50_000_000;
