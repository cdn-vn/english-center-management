# Harness Backlog

Capture friction without immediately changing the operating model.

When an agent or human discovers a missing harness capability — a confusing rule, a repeated manual step, an absent template, a recurring failure pattern — append a backlog item here. Do NOT silently change rules or agents to fix it; let the backlog accumulate and be reviewed.

## Append Policy

- Agents MAY append new items directly (status: `proposed`).
- Status changes (`accepted` / `implemented` / `rejected`) require human confirmation.
- See `.claude/rules/harness-change-policy.md` for the full rule.

## Template

```md
## {Title}

### Discovered While
Task, story, or session that exposed the gap.

### Current Pain
What was hard, repeated, ambiguous, or unsafe?

### Suggested Improvement
What should be added or changed?

### Risk
tiny | normal | high-risk

### Status
proposed | accepted | implemented | rejected
```

## Items

## Cross-tenant FK gap on `student_credits` and `makeup_requests.requested_slot_id`

### Discovered While
Code-reviewer cycle 2 for issue #15 (Database Schema). Composite `(id, branch_id, chain_id)` FKs were added across the tenant-scoped tables, but two paths remain single-column:

- `student_credits` still references `students(id)`, `enrollments(id)`, `branches(id)` individually — a direct INSERT with mismatched `(student_id, branch_id, enrollment_id)` would not be rejected at the DB layer (trigger path `add_credit_on_absence` is safe).
- `makeup_requests.requested_slot_id` references `class_sessions(id)` only, because `class_sessions` does not carry `chain_id`/`branch_id`. Intra-tenant cross-class drift is therefore possible.

### Current Pain
Both gaps require app-layer enforcement and rely on #17 RLS for practical mitigation. Defense-in-depth at the DB layer would be preferable.

### Suggested Improvement
- Retrofit `student_credits` with composite FKs once `students_id_branch_chain_uk` and `enrollments_id_branch_chain_uk` are in place (they are — but the change requires a fresh migration).
- Either add `chain_id`/`branch_id` columns to `class_sessions` (with `UNIQUE (id, branch_id, chain_id)`) and re-target the `makeup_requests` FK, or replace the FK with a CHECK function that joins to `classes`.

### Risk
normal — defense-in-depth hardening, not a fresh exposure (RLS in #17 already constrains the surface).

### Status
proposed

## Next.js 16 middleware → proxy rename

### Discovered While
Issue #16 (Auth & RBAC) build verification. `next build` emitted a deprecation log stating the `middleware.ts` convention will be renamed to `proxy.ts` in a future Next.js major (current usage still supported but flagged).

### Current Pain
Silent deprecation noise on every build; future Next.js upgrade will require a coordinated rename of `middleware.ts` plus any internal references and documentation. Without a tracked backlog item the rename will slip until a forced upgrade.

### Suggested Improvement
Track a single maintenance task to rename `middleware.ts` → `proxy.ts` (and update imports / docs / ADRs that mention the file by name) when the Next.js ecosystem flips the default. Verify Supabase SSR + role-prefix middleware behavior is preserved end-to-end.

### Risk
tiny — file rename + path updates, no semantic change.

### Status
proposed

## `test:auth` script is not wired into CI

### Discovered While
Issue #16 (Auth & RBAC) code review. `package.json` exposes `npm run test:auth` (uses `node --test --experimental-strip-types` against `lib/auth/__tests__/permissions.test.ts`), but no GitHub Action or pre-commit hook executes it. The script is the only automated guard on the permission map and the `getSessionRole` privilege-escalation fix.

### Current Pain
Regressions on the role-prefix routing table or the `user_metadata` escalation guard would only be caught by manual reviewer diligence. Future contributors editing `lib/auth/permissions.ts` or `lib/auth/session.ts` get no CI feedback.

### Suggested Improvement
Add `npm run test:auth` to the CI pipeline (e.g. as a step in the existing build/lint workflow) before #25 (Code Review issue) so the permission map and session-claim reader are continuously protected. Optionally fold into a future `npm test` aggregate once a broader test runner lands.

### Risk
tiny — additive CI step; failure surface is the existing node test runner.

### Status
proposed

## `FORCE ROW LEVEL SECURITY` deferred on all public tables (#17)

### Discovered While
Issue #17 implementation. The RLS migration enables RLS on every public-schema data table but does NOT add `FORCE ROW LEVEL SECURITY`. Without FORCE, the table owner (`postgres`) — which is the role that runs `supabase db reset` and applies `seed.sql` — bypasses RLS. Application clients connect as `authenticated`/`anon`, which are NOT owners, so RLS still applies to them; the gap is restricted to the bootstrap path. Adding FORCE today would break `supabase db reset` because `seed.sql` runs as `postgres` and bulk-inserts pre-RLS rows.

### Current Pain
Defense-in-depth would prefer FORCE so that operator slips (e.g. a maintenance script connecting as `postgres` to a production DB) cannot accidentally read across tenants. Today the boundary is "do not connect to prod as postgres", enforced by ops convention.

### Suggested Improvement
Either (a) split the seed into a service-role-bypass path so FORCE can be added globally, or (b) re-enable FORCE in a follow-up migration that runs after seeding completes (likely the simpler path for prod, since prod never runs `seed.sql`). Pair with a runtime test that connects as `postgres` and asserts SELECT on `payments` returns 0 rows.

### Risk
normal — touches every table; verify `supabase db reset` still completes after change.

### Status
proposed

## `security-spec.md §3.2` example policies use the wrong JWT claim (#17 / ADR-0002)

### Discovered While
Issue #17 implementation. Every example policy in `.pms/knowledge/docs/security-spec.md §3.2` reads `auth.jwt() ->> 'role'`, but Supabase's built-in `role` claim is reserved for `anon`/`authenticated`/`service_role` — never the EduFlow role. The custom_access_token_hook writes the EduFlow role to `app_metadata.user_role`. Following the spec text verbatim would silently deny every query. ADR-0002 records the deviation and the migration in #17 uses helper functions reading `app_metadata`.

### Current Pain
A future contributor copying the spec text into a new migration would re-introduce the broken pattern. The spec is canonical for the role-to-row visibility *matrix* but stale for the example policy *text*.

### Suggested Improvement
Edit `security-spec.md §3.2` to (a) replace every `auth.jwt() ->> 'role'` with `current_user_role()` (the helper from migration 10), (b) link to ADR-0002 from §3, and (c) cross-link to `supabase/migrations/20260519001000_10_rls.sql` as the in-tree template. Optionally add a lint check that scans new migrations for the `auth.jwt() ->> 'role'` antipattern.

### Risk
tiny — documentation-only edit; no behaviour change.

### Status
proposed

## CI does not run `supabase db reset` + `verify-rls.mjs` (#17)

### Discovered While
Issue #17 implementation. The RLS verification script (`scripts/verify-rls.mjs`) requires a running local Supabase stack. The script is operator-runnable but CI does not currently boot Supabase — same gap already noted for `npm run test:auth` (see "`test:auth` script is not wired into CI" item above for cross-reference). Recording here so that whoever wires `test:auth` into CI also considers booting Supabase + invoking `verify-rls.mjs`.

### Current Pain
RLS regressions (a wrong policy that opens cross-tenant reads, or a removed policy that breaks the dashboard) would only be caught by manual operator runs.

### Suggested Improvement
When `test:auth` is wired into CI, add a parallel job that: (a) installs Supabase CLI in the runner, (b) `supabase start && supabase db reset`, (c) `node scripts/verify-rls.mjs`. Use a matrix or a docker-compose to avoid bloating the existing fast-feedback workflow. Cross-link from the `test:auth` CI ticket.

### Risk
normal — adds CI infra (Supabase CLI, Docker layer) — non-trivial setup but high security value.

### Status
proposed

## DB-trigger audit on `public.leads` (#29 H-01)

### Discovered While
Security review #29, AC3 spot-check. Every other audited tenant table (`payments`, `commissions`, `expenses`, `enrollments`) has a `SECURITY DEFINER` trigger that mirrors INSERT/UPDATE/DELETE into `audit_logs`. The `leads` table is the exception — auditing happens only at the application boundary via `lib/actions/audit-log.ts::writeAuditLog`, which by design catches all errors and logs them (so a failed audit write never fails the primary mutation). If the audit write fails for any reason — connectivity, RLS denial, transient PostgREST error — the lead stage transition is lost from the audit trail. Same finding was already flagged by code-review #25.

### Current Pain
Sales pipeline stage history (cold → demo → signed → enrolled → dropped) is reconstructable only when app-side writes succeed. There is no DB-side guarantee. For commission disputes and claw-back appeals (US-SC.5) the lead history can be the load-bearing evidence.

### Suggested Improvement
Add a SECURITY DEFINER trigger on `public.leads` mirroring the `audit_log_change()` function used by other tenant tables — INSERT/UPDATE/DELETE → `audit_logs` with row diff. Pair with `verify-rls.mjs`-style assertion that a stage transition emits exactly one audit row.

### Risk
normal — additive DB trigger; needs RLS+role review so the trigger's INSERT to `audit_logs` succeeds for all caller roles.

### Status
proposed

## Auth-hook regression assertion for chain-scoped `branch_id` claim (#29 H-02)

### Discovered While
Security review #29, AC1 analysis. `supabase/migrations/20260519000800_08_auth_hook.sql:53-59` correctly omits `branch_id` from the JWT claim for `chain_owner` and `accountant` roles — those are chain-scoped. Every chain-scoped RLS policy filters on `current_chain_id() = chain_id` and never on `current_branch_id()`. If a future change to the hook were to inject `branch_id` for chain roles, the chain-owner policies would silently become branch-scoped — that is information *loss*, not leak, so it would not trip the existing AC1 negative tests. No code path currently triggers it, but the invariant has no regression guard.

### Current Pain
The "chain roles have NULL branch_id claim" invariant is load-bearing and untested. A naïve "make branch_id always present" cleanup pass would break chain-owner reads with no obvious failure signal.

### Suggested Improvement
Extend `lib/auth/__tests__/permissions.test.ts` (or add a new `auth-hook.test.ts`) with shaped-claim fixtures asserting `getSessionRole({app_metadata:{user_role:'chain_owner', chain_id:'...', branch_id: undefined}})` returns the role + chainId AND that `branchId` is `null`. Repeat for `accountant`. The test should fail loudly if a future change makes `branchId` non-null for these roles.

### Risk
tiny — additive unit test; no production change.

### Status
proposed

## Defence-in-depth nice-to-haves from security review #29 (M-01..M-04, L-01..L-03)

### Discovered While
Security review #29, AC2/AC3/A05 sections. Catalogued items that pass the AC but would improve defence-in-depth.

### Current Pain
Each individual gap is small-blast-radius:
- **M-01** — `voidPayment` computes the 24h cutoff via `Date.now()` (Node clock). The `gte('created_at', cutoff)` WHERE filter still rejects 25h-old rows even if Node clock drifts. Risk: minutes-scale boundary drift on a misconfigured app server. Replace with an `rpc('void_payment_atomic', ...)` if drift ever observed.
- **M-02** — No explicit `Origin`/`Referer` validation in middleware. Next 16 Server Actions ship with built-in CSRF mitigation; the explicit header check would be belt-and-braces.
- **M-03** — `enrollment.payment_terms` is free-form `Json` — the schedule shape is informational, not load-bearing for the auto-payable trigger, but a structural validator would prevent downstream consumers from mis-rendering bad data.
- **M-04** — `cookies.setAll` in `lib/supabase/server.ts:14-22` silently catches all errors (necessary pattern for Server Component cookie-mutation contexts). Add a `NODE_ENV !== 'production'` debug log so unexpected failures are visible during local dev.
- **L-01** — `/api/health` discloses server timestamp. Gate behind `HEALTH_CHECK_TOKEN`.
- **L-02** — No CSP header in `next.config.ts` (HSTS / X-Frame-Options / Referrer-Policy / Permissions-Policy already covered via `vercel.json`).
- **L-03** — `interactions[]` JSONB on `leads` is unconstrained at the DB layer (only the app-side `VALID_INTERACTION_TYPES` set gates input).

### Suggested Improvement
Track as v2 hardening pass. None blocks v1.0.0 release per the §"Risk-accepted" section of `.pms/reports/security-review-29.md`. Re-evaluate after first month of production traffic.

### Risk
tiny — each item is independently low-blast-radius and can be addressed in isolation.

### Status
proposed

## `supabase/seed.sql` lacks classroom-data fixtures (#17 verification gap)

### Discovered While
Code review of #17 RLS implementation. `scripts/verify-rls.mjs` asserts cross-branch isolation negatives (branch_manager sees 0 HCMC students, teacher sees only own classes, parent sees only own child), but `supabase/seed.sql` only inserts `chains`, `branches`, and 7 `user_profiles` — no `students`, `classes`, or `enrollments` rows. The negative assertions therefore pass *vacuously* against empty arrays without actually proving that RLS would have filtered cross-tenant rows. The migration itself is correct; the test fixtures are insufficient. `plans/2026-05-19-rls-multibranch/high-risk/validation.md` flagged this risk upfront and authorised this backlog entry as the acceptable resolution rather than blocking #17.

### Current Pain
A regression in any branch-scoped policy (e.g. accidentally dropping the WHERE clause on `students_branch_manager_all`) would not be caught by the current `verify-rls.mjs` run because there are no rows to leak across.

### Suggested Improvement
Extend `supabase/seed.sql` (or add a `supabase/seed-fixtures.sql` that runs after it) with at least: (a) 1 student in Hanoi branch with `parent_id = parent@eduflow.local`, (b) 1 student in HCMC branch (no parent link needed), (c) 1 class in Hanoi with `teacher_id = teacher@eduflow.local`, (d) 1 class in HCMC with a different teacher, (e) 1 enrollment for the Hanoi student in the Hanoi class. With these rows, the `verify-rls.mjs` negatives become meaningful (`branch_manager` sees 1 Hanoi student / 0 HCMC student; teacher sees 1 own class / 0 foreign class).

### Risk
tiny — additive seed rows; will trigger seed-guard re-evaluation but the existing `app.allow_seed` override handles that. No production-data impact (seed is local-only).

### Status
proposed

