/**
 * Branch-manager re-exports of the shared action helpers.
 *
 * The implementation lives in `lib/actions/shared.ts` (#21) so other role
 * modules can reuse the same `ActionResult` envelope. This file is kept as
 * a thin re-export to preserve the import paths used by #19's actions.
 *
 * Issue: #19 (relocated in #21)
 */

export {
  type ActionResult,
  parseString,
  parseInteger,
  isRedirect,
} from '@/lib/actions/shared';
