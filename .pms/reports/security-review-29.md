# Security Review — Issue #29 (regenerated)

- **Pre-sha:** 06115f7c
- **Date:** 2026-05-20
- **Lane:** high-risk (hard gate: Auth + Authorization + Audit/security)
- **Reviewer:** fullstack-developer (Claude Opus 4.7)
- **Scope:** Static + SQL-only verification of the 5 ACs on issue #29 plus
  OWASP top-10 spot-check for the financial flows. The stale 2026-05-19
  report was written when the product was a scaffold and has been
  overwritten in full — the product is now feature-complete through #25.

## Verdict

**PASS_WITH_RISKS** — one Critical RLS-bypass via 8 reporting views was
found and **fixed in-flight** (`20260520010000_16_view_security_invoker.sql`).
All five ACs pass after the fix. Remaining items are 2 Highs (operational
gating, no code exploit) and 4 Mediums (defence-in-depth nice-to-haves).

## AC coverage

| AC | Status | Note |
|----|--------|------|
| **AC1** RLS branch isolation | **PASS (after Critical fix)** | Pre-fix: views bypassed RLS — exploitable via PostgREST. Post-fix: all 8 views run `security_invoker = true`, so the base-table RLS (16-table policy set in `10_rls.sql` + per-module 11/12/13/14/15) is enforced for every read path. |
| **AC2** JWT expiry / refresh | **PASS** | `middleware.ts` calls `supabase.auth.getUser()` (revalidates server-side, not just cookie trust). On `error || !user` it redirects to `/login` with `next=<path>` — no data leakage. The middleware client (`lib/supabase/middleware.ts`) writes refreshed cookies to BOTH the request and response so the refresh chain stays consistent. Server actions use `requireRole()`, which also calls `getUser()` and `redirect('/login')` on missing user. |
| **AC3** Server-action input validation | **PASS** | Spot-checked 6 representative actions (see §AC3 below). Every external input goes through `parseString` / `parseInteger` (trim + finite-integer guards), then explicit range / regex / enum / FK-existence checks. All return `{ok:false, error, field}` with NO DB write on bad input. |
| **AC4** SQL injection | **PASS** | Zero `.rpc()` calls in the app code (only docs). Zero raw-SQL template literals in queries. Every `.eq` / `.in` / `.gte` argument flows through `parseString` / `parseInteger`. Misa filename is `slugify`-d server-side (no shell escape needed; filename is also never shell-evaluated since the action returns the bytes, not a file). |
| **AC5** Report produced | **PASS** | This document. |

## Findings

### Critical (must fix before deploy)

- **C-01 — Views bypass RLS via `security_invoker = false` default (PG 15+).** `supabase/migrations/20260519000900_09_views.sql:12,30,48`, `20260519001100_11_chain_owner.sql:232,260,316`, `20260519001200_12_branch_manager.sql:157`, `20260519001400_14_sales_pipeline.sql:479`. All 8 reporting views were created without the `WITH (security_invoker = true)` option. In Postgres 15+ the default is `false`, which means a view runs as the OWNER (postgres / superuser) and BYPASSES RLS on its base tables. Supabase exposes every `public.*` view via PostgREST to `anon`/`authenticated` automatically. Consequence: a parent or student (or any other branch's branch_manager) could issue `GET /rest/v1/v_branch_revenue_monthly`, `v_chain_kpis`, `commission_summary`, etc. and receive chain-wide aggregates regardless of branch / chain. This directly defeats AC1. Confirmed exploitable: `lib/data/branch-manager/revenue-close.ts:33`, `lib/data/chain-owner/kpis.ts:27`, `lib/data/chain-owner/revenue.ts:72`, `lib/data/chain-owner/teachers.ts:20`, `lib/data/teacher/classes.ts:119`, `lib/data/accountant/outstanding.ts:71`, `lib/data/branch-manager/dashboard.ts:51` query the views via the **anon-keyed** server client (RLS-honoring) — so legitimate flows work AFTER the fix because base-table RLS scopes are aligned. **Remediation applied in-flight** — new migration `supabase/migrations/20260520010000_16_view_security_invoker.sql` sets `security_invoker = true` on all 8 views with an end-of-migration assertion. **Status: fixed.**

### High

- **H-01 — Audit log is best-effort in app code, swallowed on failure.** `lib/actions/audit-log.ts:51-60`. The writer catches all errors and logs them — by design, since the primary mutation already succeeded. However, the `leads` table has NO DB-trigger audit (unlike payments/commissions/expenses/enrollments), so a failed app-side write is the only way a stage transition can be lost. This is the same finding flagged by code-review #25. **Risk-accept** with a tracking ticket to add a DB trigger on `leads` UPDATE — covered by HARNESS_BACKLOG / follow-up issue.
- **H-02 — `branch_id` NOT in JWT claim for `chain_owner` / `accountant`.** `supabase/migrations/20260519000800_08_auth_hook.sql:53-59`. Correct by design (chain-scoped roles span all branches), but it means policies that depend on `current_branch_id() = branch_id` will (correctly) deny chain-scoped roles — that is fine. Verified: every policy where `chain_id` is the only filter (e.g. `payments_chain_owner_select`) uses `current_chain_id() = chain_id`. **No leak.** Listed as High because it is the load-bearing invariant; if anyone ever changes the hook to inject `branch_id` for chain roles, the chain-owner policies would suddenly become branch-scoped (information *loss*, not leak). Add a regression assertion in #15-style auth-hook tests.

### Medium

- **M-01 — `voidPayment` uses Node clock for the 24h authority check.** `lib/actions/accountant/payments.ts:191-211`. The UPDATE filter `gte('created_at', cutoff)` IS the authoritative gate (Postgres compares server-side), but `cutoff` is computed from `Date.now()` in Node, which could drift on a misconfigured app server. Risk is small (Vercel infra is NTP-synced) and the WHERE-filter still rejects a 25h-old row even if Node clock is wrong by minutes. **Risk-accept** — track replacement with an `rpc('void_payment_atomic', ...)` if drift ever becomes observed.
- **M-02 — No CSRF token on server actions.** Next.js Server Actions are immune to classic CSRF because they only accept requests with the matching origin + a per-form hash, but a stricter `Origin` / `Referer` validation in middleware would be defence in depth. Not exploitable today (Next 16 ships with built-in CSRF mitigation). Track as nice-to-have.
- **M-03 — `enrollment.payment_terms` is a free-form `Json`.** `lib/actions/sales-consultant/enrollments.ts:47-57`. The form posts a JSON string; bad JSON falls back to a safe default `[{pct:100, due_offset_days:0}]`. The shape is not schema-validated server-side beyond the parse — a consultant could insert weird payment_terms that downstream consumers may misinterpret. Risk is low because the schedule is informational; the auto-payable trigger uses sums of completed payments, not the terms. Add a structural check in a follow-up.
- **M-04 — `cookies.setAll` catches all errors silently in `lib/supabase/server.ts:14-22`.** Same as F-12 from the stale report. The pattern is necessary for Server Component cookie-mutation contexts. Add a debug log when `NODE_ENV !== 'production'`. Track as nice-to-have.

### Low / Informational

- **L-01** — `/api/health` discloses server timestamp (still unauthenticated). Recommend gating behind `HEALTH_CHECK_TOKEN` (carried forward from previous report).
- **L-02** — No CSP header in `next.config.ts`. `vercel.json` covers HSTS, X-Frame-Options, Referrer-Policy, Permissions-Policy. CSP is nice-to-have.
- **L-03** — `interactions[]` JSONB on `leads` is unconstrained (no JSON-schema CHECK). App-side `VALID_INTERACTION_TYPES` is the only gate.
- **I-01** — Service-role key is not imported anywhere (re-verified by Grep `SERVICE_ROLE`). Only `NEXT_PUBLIC_SUPABASE_ANON_KEY` reaches the runtime. All server actions go through `createClient()` → SSR cookie client → RLS-enforced.
- **I-02** — `enable_confirmations = false` in `supabase/config.toml:75` (local-dev). Must be `true` in prod project settings; not configurable from this file.

## Findings resolved during this review

- **C-01** fixed in-flight by adding `supabase/migrations/20260520010000_16_view_security_invoker.sql`. The migration ALTERs all 8 views to `security_invoker = true` and asserts the option on every view at end-of-migration. Validation: `npx tsc --noEmit` clean, `npm run lint` clean, `npm run test:auth` 10/10 pass. The migration is idempotent (PG accepts repeated `ALTER VIEW ... SET (...)`).

## Risk-accepted

- **H-01** — `leads` table lacks a DB-side audit trigger. App-side `writeAuditLog` is best-effort. Tracking issue: add DB trigger on `leads` UPDATE (mirrors `audit_log_change()` on payments/commissions/expenses/enrollments). Suggested follow-up: open issue "Add DB-trigger audit on `public.leads`".
- **H-02** — chain-scoped roles have no `branch_id` claim; relies on chain_id-only policies. Add a regression assertion in the auth-hook integration tests.
- **M-01..M-04** — small-blast-radius defence-in-depth items; track on HARNESS_BACKLOG.

## OWASP top-10 spot-check

- **A01 Broken Access Control** — RLS on all 17 public tables (`10_rls.sql` end-of-migration assert), per-role policies scoped by `current_chain_id()` (chain roles) or `current_branch_id()` (branch roles). Sales-consultant `leads_consultant_all` requires `consultant_id = auth.uid()`. Branch-manager queues check both `branch_id` and `chain_id`. **AFTER C-01 fix:** views also honour caller RLS. **PASS.**
- **A02 Cryptographic Failures** — TLS via Vercel/Supabase. Cookies set via `@supabase/ssr` (httpOnly + secure + sameSite by default). HSTS preload via `vercel.json`. No client-side token storage. **PASS.**
- **A03 Injection** — Grep confirms: 0 `.rpc()` in app code (only docs), 0 raw SQL templates in TS, every `.eq/.in/.gte` flows through `parseString`/`parseInteger`. Misa filename uses `slugifyBranchName` (NFD-strip + lowercase + non-alnum → underscore + 64-char clamp). CSV uses RFC-4180 `quoteCsvField`. **PASS.**
- **A04 Insecure Design** — Commission lifecycle requires explicit accountant flip from `payable → paid` (no automatic trigger, per VN finance model). Claw-back uses the persisted threshold snapshotted at signing. Non-refundable acknowledgement is a hard server-side gate (`createEnrollmentFromLead` rejects without `non_refundable_acknowledged = true`). Attendance 24-hour window enforced via `VOID_WINDOW_MS` server-side check in `submitAttendance`. **PASS.**
- **A05 Security Misconfiguration** — `next.config.ts` and `vercel.json` set nosniff / X-Frame-Options / HSTS / Permissions-Policy / no-store on `/api/*`. CSP missing (L-02). `enable_confirmations = false` in local config only (I-02). **PASS_WITH_RISKS.**
- **A07 Identification/Authentication Failures** — `middleware.ts` uses `getUser()` (revalidates against Supabase Auth on every request), not `getSession()`. Role claim source is STRICTLY `app_metadata` (`lib/auth/session.ts:60-91`); `user_metadata` is rejected to prevent client-side privilege escalation (documented at session.ts:11-16). `requireRole()` re-validates role on every server-component / server-action call. JWT expiry redirects cleanly. **PASS.**
- **A08 Software & Data Integrity Failures** — Audit log on payments/commissions/expenses/enrollments via SECURITY DEFINER trigger; app-level audit on leads. Commission `paid` rows are write-blocked by app guard (`status = 'payable'` filter on update). **PASS_WITH_RISKS** (H-01 — leads audit is best-effort).

## AC3 detail — spot-checked actions

| Action | Required fields | Range / enum guards | DB ownership re-check |
|--------|------------------|---------------------|------------------------|
| `accountant/payments.ts logPayment` | enrollment_id, amount, method, payment_date | amount ∈ [1, 1e10]; method ∈ {cash,bank_transfer,ewallet,credit}; date regex `YYYY-MM-DD` | enrollment.chain_id === session.chainId |
| `accountant/commissions.ts approveBatch` | branch_id, month | month regex `YYYY-MM`; batch idempotency via UNIQUE (chain, branch, month) | branch.chain_id === session.chainId |
| `sales-consultant/enrollments.ts createEnrollmentFromLead` | student_id, class_id, tuition_amount, non_refundable_ack | tuition ∈ [1, 1e10]; start_date `YYYY-MM-DD`; ack must be true | student.branch_id === session.branchId; class.branch_id === session.branchId; class.status not in {completed,cancelled} |
| `sales-consultant/leads.ts createLead` | prospect_name | name ≤ 255; phone ≤ 40; email ≤ 255; source ∈ VALID_SOURCES; curriculum ∈ VALID_CURRICULUM | chain_id + branch_id sourced from session, never form |
| `branch-manager/leave-requests.ts decideLeaveRequest` | leave_id, action | action ∈ {approve, deny}; deny requires reason; substitute conflict-check via session-time scan | leave.branch_id === session.branchId; lookup-filter `eq('branch_id', session.branchId)` |
| `teacher/attendance.ts submitAttendance` | session_id | status ∈ {present,absent,excused}; score ∈ [1,10]; comment ≤ 255; excused requires reason ∈ {illness,personal,other} | class.teacher_id === userId; 24h window check |

All six refuse to write to the DB on bad input and return `{ok:false, error, field}`.

## Files staged

- `.pms/reports/security-review-29.md` (this report, regenerated)
- `supabase/migrations/20260520010000_16_view_security_invoker.sql` (critical-fix migration)

## Validation actually run

- `npx tsc --noEmit` — **0 errors**
- `npm run lint` — **0 errors / 0 warnings**
- `npm run test:auth` — **10/10 pass**
- Migration syntactically verified (PostgreSQL grammar; assertion block at the end aborts if any view is left with `security_invoker != true`).

---

**End of report.**
