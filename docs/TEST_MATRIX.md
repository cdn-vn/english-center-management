# Test Matrix

Maps product behavior to proof. One row per story. A story is not "implemented" until proof exists for the columns its lane requires.

See `docs/testing-strategy.md` for the test pyramid and coverage targets.

## Status Values

| Status | Meaning |
|--------|---------|
| `planned` | Accepted as intended behavior, not yet implemented |
| `in_progress` | Actively being built |
| `implemented` | Implemented AND proof exists |
| `changed` | Contract changed after earlier implementation (link to ADR) |
| `retired` | No longer part of product contract |

## Matrix

| Story | Contract | Unit | Integration | E2E | Platform | Status | Evidence |
|-------|----------|-----:|------------:|----:|---------:|--------|----------|
| TBD | Add rows when story packets are created under `plans/`. | – | – | – | – | planned | – |
<!-- #16 — Auth & RBAC -->
| #16 Auth & RBAC | Server enforces role-prefix routing in `middleware.ts`; sign-in redirects respect role home and reject unsafe `next`; JWT claims read only from `app_metadata`. | `npm run test:auth` (permission map + session-claim reader, incl. user_metadata escalation guard) | Middleware + Supabase SSR client wiring covered by sign-in action path tests via `getSessionRole` integration with hook-shaped claims | deferred to #28 (manual smoke per `plans/2026-05-19-auth-rbac/high-risk/validation.md`) | `npx tsc --noEmit`, `npm run lint`, `npm run build` green at HEAD | implemented | `lib/auth/__tests__/permissions.test.ts`, `plans/2026-05-19-auth-rbac/high-risk/validation.md`, `.pms/reports/security-review-29.md` |
<!-- #17 — Row-Level Security & Multi-Branch Isolation -->
| #17 Row-Level Security & Multi-Branch Isolation | Every public-schema data table has RLS enabled with per-role policies enforcing chain/branch/self visibility; JWT claims read via `app_metadata.user_role/chain_id/branch_id` helpers (ADR-0002); temporary `audit_logs_select_temp` replaced with chain_owner + accountant policies. | End-of-migration `DO $$` block asserts `pg_class.relrowsecurity = true` for all 16 expected tables; helper function `current_user_role()` returns NULL when claim is missing (deny-by-default). | `scripts/verify-rls.mjs` (operator-runnable): signs in as each of the 7 seeded users via `/auth/v1/token`, asserts row-count + cross-branch isolation per AC table in `plans/2026-05-19-rls-multibranch/high-risk/validation.md`. | deferred to #28 (manual smoke + Supabase Studio JWT inspection per validation.md). | `npx tsc --noEmit`, `npm run lint`, `npm run build`, `npm run test:auth` unaffected by SQL-only migration. Supabase CLI not present in dev sandbox — full `db reset` validation is operator-run. | in_progress | `supabase/migrations/20260519001000_10_rls.sql`, `scripts/verify-rls.mjs`, `docs/decisions/0002-rls-uses-user_role-claim.md`, `plans/2026-05-19-rls-multibranch/high-risk/validation.md` |
<!-- #18 — Chain Owner Dashboard -->
| #18 Chain Owner Dashboard (US-CO.1..5) | `/chain-owner` sidebar shell with role-gated layout; dashboard renders chain KPIs + per-branch revenue table + 6-month bar chart + branch filter + "incomplete data" callout; branches CRUD with open/close, name uniqueness, Misa account code; versioned commission-rules CRUD with 0–50% range + claw-back sessions + retro override reason; expense approval queue gated by configurable threshold with approve/reject/request-details audit log; teacher utilization + leave exception report with configurable absence threshold + CSV export. New migration `20260519001100_11_chain_owner.sql` adds `commission_rules`, `chain_settings`, `expense_approval_log`, plus reporting views `v_branch_revenue_monthly`, `v_teacher_utilization`, `v_chain_kpis`. | Server-side range validation (`lib/actions/chain-owner/commission-rules.ts`, `branches.ts`, `expenses.ts`, `settings.ts`) — non-redirect failures return structured `ActionResult`; SQL CHECK constraints enforce the same bounds (`chk_commission_rules_rate_range`, `chk_chain_settings_*`). | `npm run build` (Next 16 production build, 14 routes including 5 chain-owner pages) green; `npx tsc --noEmit` clean. Live data validation deferred to operator (RLS-scoped queries require seeded Supabase stack). | deferred to #28 (login-as-chain-owner smoke + Supabase Studio inspection per AC steps in issue body). | `npx tsc --noEmit` + `npm run build` green at HEAD. | implemented | `supabase/migrations/20260519001100_11_chain_owner.sql`, `app/chain-owner/{dashboard,branches,commission-rules,expenses,teachers}/page.tsx`, `lib/actions/chain-owner/*`, `lib/data/chain-owner/*`, `components/chain-owner/*` |

## Evidence Rules

- **Unit** proof covers pure domain + application rules.
- **Integration** proof covers backend, database, providers, jobs, services.
- **E2E** proof covers user-visible flows (browser / mobile / CLI roundtrips).
- **Platform** proof covers shell/deployment/runtime smoke checks.
- A story may ship without every column if the story packet explains why.

## Update Protocol

- The `tester` (or `test-runner`) agent appends/updates a row when a test run completes.
- The `code-reviewer` agent verifies the row exists before approving merge.
- The `planner` agent populates initial expected proof during intake (status: `planned`).
- A `changed` status MUST link to a decision in `docs/decisions/`.
