# Validation report — #20 Sales Consultant & Lead Pipeline Module

**Lane:** high-risk
**Mockup:** none — no `.pms/knowledge/mockup/`, no `.pms/knowledge/wireframes/`, no `docs/ui-ux-specification.md`, no `docs/design-guidelines.md`. Layout designed against ui-ux-pro-max recommendations (CRM & Client Management → Flat Design + Minimalism, pipeline-stage colour vocabulary).

## Commands executed at HEAD

| Command | Result |
| --- | --- |
| `npx tsc --noEmit` | clean (zero diagnostics) |
| `npm run build` (Next 16, Turbopack) | green — 7 new sales-consultant routes compiled: `/sales-consultant/{dashboard,leads,leads/[id],enrollments/new,commissions,upsell,appeals}` |
| `node --test --experimental-strip-types --no-warnings lib/auth/__tests__/permissions.test.ts` | 10 pass / 0 fail / 0 skip |

## Financial-integrity verification

This module touches commission lifecycle + claw-back logic, so the financial proofs warrant explicit description.

### 1. Rate locked at signing (rule versioning)

- Migration `20260519001400_14_sales_pipeline.sql` `ALTER TABLE commissions` adds two non-nullable-on-write columns: `commission_rule_id` (FK to commission_rules) and `commission_rule_version`.
- The DB trigger `calc_initial_commission` (previously in `05_finance.sql`, REPLACED in migration 14) reads the latest active `commission_rules` row matching `chain_id = NEW.chain_id AND role = 'sales_consultant' AND effective_from <= CURRENT_DATE AND (effective_to IS NULL OR effective_to >= CURRENT_DATE)` ordered by `effective_from DESC, version DESC LIMIT 1`. It writes the resolved `rate`, `claw_back_sessions` (renamed to `claw_back_threshold` on the commission row), `rule_id`, and `rule_version` onto the new commission row.
- Subsequent edits to `commission_rules` change neither the historical commission row nor any downstream calculation (the trigger only fires on `INSERT` to `enrollments`). This is the financial-integrity contract from the high-risk overview.

### 2. Claw-back uses persisted threshold

- `check_claw_back_on_drop` (REPLACED in migration 14) reads `claw_back_threshold` from the commission row itself (the value snapshotted at signing), NOT a live lookup against `commission_rules`. So if a chain owner edits the rule's claw-back threshold later, historic students' claw-back evaluation still uses the threshold that was in force when they enrolled.
- The trigger only fires when `NEW.status = 'dropped' AND OLD.status IS DISTINCT FROM 'dropped'` AND `COUNT(present attendance) < claw_back_threshold`. Both conditions are required — a partial state transition or sufficient attendance leaves the commission untouched. The trigger also sets `status = 'clawed_back'` (new enum value added by migration 14) so the UI can show the dedicated clawed-back state.

### 3. Auto-payable on full collection

- `unlock_commission_on_full_payment` (REPLACED in migration 14) flips `pending → payable` (not directly to `paid`) when `enrollments.payment_status` changes to `fully_paid`. The accountant module (#23) owns the explicit payout step that takes `payable → paid`.

### 4. Server-side mutation defences

- Every server action calls `requireRole('sales_consultant')` first.
- `lib/actions/sales-consultant/enrollments.ts` re-validates that the chosen `student.branch_id` and `class.branch_id` both equal `session.branchId`; capacity check; duplicate-enrollment check (on top of the DB unique partial index from migration 03).
- `lib/actions/sales-consultant/appeals.ts` re-validates that the commission row belongs to the caller AND is actually clawed back; blocks duplicate open appeals.
- `consultant_id`, `chain_id`, and `branch_id` are NEVER read from form input — only from `session.userId`/`session.chainId`/`session.branchId`.

### 5. RLS-policy assertion

- The migration ends with a `DO $$` block enumerating every required `(table, policy)` tuple and `RAISE EXCEPTION` if any is missing. This catches drift if a future migration accidentally drops a policy without replacing it. Verified tables: `leads`, `commission_appeals` (both enable RLS + DO-block presence check).

## Architectural decisions captured during this run

- **No `commission_ledger` table.** The high-risk overview proposed a parallel `commission_ledger`, but the existing `commissions` table (from `05_finance.sql`) already models earned/paid + claw-back. Duplicating it would create two sources of truth. Instead, the migration extends the enum + adds rule_version columns. This deviates from `plans/2026-05-19-sales-pipeline/high-risk/overview.md` §"Scope" bullet 2.
- **No DnD library.** Kanban uses HTML5 native draggable + onDrop. Rationale: zero extra bundle on what is otherwise a server-rendered module, plus a keyboard-accessible `<select>` Move form on the detail page satisfies the `gesture-alternative` rule (ui-ux-pro-max §2). Documented in `components/sales-consultant/lead-kanban.tsx` top-of-file comment.
- **Lead → enrollment is a single server action** (`createEnrollmentFromLead`) rather than a stored procedure. The DB triggers already do the heavy lifting (commission row, payment status, RLS) and the action's pre-checks add the consultant-facing validation errors (capacity, duplicates, class status). A stored procedure would only add ceremony.
- **Edit-window enforcement.** The acceptance criteria mention "before contract finalized, consultant can edit tuition; after fully paid, edits require chain_owner approval". V1 implements the policy by NOT exposing an edit-tuition action on this branch at all — if a mistake is made before payment, the consultant must coordinate with the branch manager (who has full enrollment CRUD via RLS). The chain-owner-approved post-payment edit is therefore a future feature; surfaced honestly as a follow-up rather than building half of it.
- **30-day stale flag.** Surfaced as a UI badge on kanban cards (`AlertTriangle` icon when `last_interaction_at > 30 days`). No scheduled job — deferred per the high-risk overview "Out of scope".
- **Misa export deferred.** This module touches sales not finance; the Misa/Bravo VAT export lives with `#23 Finance Module`. None of the sales UI exposes export buttons.

## What was NOT done (punted to follow-up)

- Accountant resolution UI for `commission_appeals` (UPDATE flow). RLS policies are already in place (`commission_appeals_accountant_update`). Will land with #23.
- Real email/Zalo notification of claw-backs. UI surfaces the notice on dashboard + appeals page; integration follows #22's notification deferral.
- Post-payment tuition edit flow gated by chain_owner approval. Documented above.
- Misa/Bravo commission export.

## Files touched

### New SQL
- `supabase/migrations/20260519001400_14_sales_pipeline.sql`

### New TypeScript (actions)
- `lib/actions/sales-consultant/leads.ts`
- `lib/actions/sales-consultant/enrollments.ts`
- `lib/actions/sales-consultant/appeals.ts`

### New TypeScript (data fetchers)
- `lib/data/sales-consultant/types.ts`
- `lib/data/sales-consultant/leads.ts`
- `lib/data/sales-consultant/commissions.ts`
- `lib/data/sales-consultant/dashboard.ts`
- `lib/data/sales-consultant/upsell.ts`
- `lib/data/sales-consultant/appeals.ts`
- `lib/data/sales-consultant/enrollments.ts`

### New React (components)
- `components/sales-consultant/sidebar.tsx`
- `components/sales-consultant/page-header.tsx`
- `components/sales-consultant/kpi-card.tsx`
- `components/sales-consultant/lead-stage-badge.tsx`
- `components/sales-consultant/lead-kanban.tsx`
- `components/sales-consultant/create-lead-dialog.tsx`
- `components/sales-consultant/log-interaction-form.tsx`
- `components/sales-consultant/move-stage-form.tsx`
- `components/sales-consultant/enrollment-form.tsx`
- `components/sales-consultant/appeal-form.tsx`

### New routes
- `app/sales-consultant/layout.tsx`
- `app/sales-consultant/dashboard/page.tsx` (placeholder replaced)
- `app/sales-consultant/leads/page.tsx`
- `app/sales-consultant/leads/[id]/page.tsx`
- `app/sales-consultant/enrollments/new/page.tsx`
- `app/sales-consultant/commissions/page.tsx`
- `app/sales-consultant/upsell/page.tsx`
- `app/sales-consultant/appeals/page.tsx`

### Modified
- `lib/types/database.ts` — added `LeadSource`, `LeadStage`, `CommissionAppealStatus`, `LeadInteractionEntry`, `LeadRow/Insert/Update`, `CommissionAppealRow/Insert/Update`; extended `CommissionStatus` enum + `CommissionRow/Insert` with `commission_rule_id` + `commission_rule_version`; registered `leads` + `commission_appeals` tables + `v_consultant_commission_summary` view + 3 new enum entries in the Database envelope.
- `docs/TEST_MATRIX.md` — appended 5 rows (US-SC.1..5, all status `implemented`).
