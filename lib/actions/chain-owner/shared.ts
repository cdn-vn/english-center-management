/**
 * Chain-owner re-exports of the shared action helpers.
 *
 * Mirrors `lib/actions/branch-manager/shared.ts` (#19) — the canonical
 * implementation lives in `lib/actions/shared.ts`. Re-exported here so the
 * four chain-owner action files (#18) stop redefining `parseString` /
 * `isRedirect` locally (#25 follow-up).
 *
 * Issue: #25
 */

export {
  type ActionResult,
  parseString,
  parseInteger,
  isRedirect,
} from '@/lib/actions/shared';
