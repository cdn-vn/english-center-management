# EduFlow Codebase Summary

## Repository Overview

**EduFlow** is a multi-branch English center chain management SaaS built for Vietnamese education providers managing 3–15 branches.

**Stack:**
- **Frontend & API:** Next.js 16 (App Router, Turbopack, React Server Components 19, Server Actions)
- **Database:** Supabase (PostgreSQL) with per-role Row Level Security (RLS) policies
- **Auth:** Supabase Auth with custom JWT claim injection (chain_id, branch_id, user_role)
- **Styling:** Tailwind CSS v4 + shadcn/ui components
- **Language:** TypeScript (strict mode)

**Key roles:** Chain Owner · Branch Manager · Sales Consultant · Teacher · Accountant · Parent · Student

---

## Directory Structure

```
app/                          # Next.js App Router (roles + shared routes)
  chain-owner/                # Chain-wide P&L, branches, commission rules, expenses
  branch-manager/             # Branch scope: classes, schedules, leave approval, revenue close
  sales-consultant/           # Lead pipeline (cold → enrolled), enrollment contracts, commission view
  teacher/                    # Teaching schedule, attendance, leave requests, makeup management
  accountant/                 # Receipts, payments, commissions, expenses, VAT, Misa export, appeals
  parent/                     # Child's schedule, attendance, tuition balance, makeup requests
  student/                    # Personal progress, private booking, credit purchase, makeup
  portal/                     # Shared pages (portal entry point for parent/student role dispatch)
  login/                      # Authentication entry point
  dashboard/                  # Role-agnostic 302 redirect to role-specific home
  403/                        # Authorization error page
  api/                        # Route handlers (health check, webhooks)

components/                   # Reusable React components
  ui/                         # shadcn/ui primitives (button, input, dialog, table, etc.)
  chain-owner/                # Chain Owner role-specific components
  branch-manager/             # Branch Manager role-specific components
  accountant/                 # Accountant role-specific components
  sales-consultant/           # Sales Consultant role-specific components
  teacher/                    # Teacher role-specific components
  parent/                     # Parent role-specific components
  student/                    # Student role-specific components

lib/
  auth/
    permissions.ts            # ROLE_HOME, ROLE_PREFIX, ROLE_LABEL maps; isAllowed(role, path)
    require-role.ts           # RSC guard enforcing role + extracting session JWT claims
  actions/
    shared.ts                 # ActionResult type; parseString/parseInteger/isRedirect helpers
    audit-log.ts              # writeAuditLog helper (best-effort, non-blocking)
    accountant/               # Payments, commissions, expenses, exports, appeals, VAT
    branch-manager/           # Classes, schedules, leave/makeup queue, revenue close
    chain-owner/              # Branches, commission rules, expenses, settings
    sales-consultant/         # Leads (create/stage/interact), enrollments, appeals
    teacher/                  # Attendance, leave requests, makeup requests
    student/                  # Buy credits, book private slots, makeup requests
    parent/                   # Makeup requests
  data/                       # Read-only RSC fetchers (never imported by Client Components)
    accountant/               # Payment & commission views, expense records
    branch-manager/           # Class & session fetchers
    chain-owner/              # Branch, expense, commission-rule data
    sales-consultant/         # Lead, enrollment, appeal data
    teacher/                  # Class, session, attendance, student data
    parent/                   # Child's schedule & tuition data
    student/                  # Personal data (credits, bookings)
  supabase/
    server.ts                 # Supabase SSR client (cookie-based auth, server-only)
    browser.ts                # Browser-side client (rarely used; reads mostly via RSC)
    service-role.ts           # Service role client (bypasses RLS; server-only; seed scripts)
  types/database.ts           # Manually maintained Row/Insert/Update types from schema
  constants/finance.ts        # VOID_WINDOW_MS, DEFAULT_EXPENSE_APPROVAL_THRESHOLD_VND

supabase/
  migrations/
    00_extensions.sql         # pgcrypto, uuid-ossp
    01_organization.sql       # chains, branches, user_profiles, user_role enum
    02_classes.sql            # classes, class_sessions
    03_students_enrollment.sql # students, enrollments, student_credits
    04_attendance.sql         # attendance, present/absent auto-credit triggers
    05_finance.sql            # payments, commissions, commission_rules (versioned)
    06_teacher_makeup.sql     # teacher_availability, leave_requests, makeup_requests
    07_audit.sql              # audit_logs + triggers (payments, commissions, expenses, enrollments)
    08_auth_hook.sql          # custom_access_token_hook (JWT claim injection)
    09_views.sql              # Reporting views (commission_summary, etc.)
    10_rls.sql                # Row Level Security policies (83 policies, all 7 roles)
    11_chain_owner.sql        # Chain-specific tables (commission_rules, expense_approvals)
    12_branch_manager.sql     # Branch-specific tables (daily_close, leave_approval_queue)
    13_student_parent.sql     # Student & parent tables (credits, private_bookings)
    14_sales_pipeline.sql     # Leads, enrollments, claw-back triggers, appeals (NEW #20)
    15_finance_accountant.sql # commission_batches, payment reconciliation (NEW #23)
  seed.sql                    # Seeded: 1 chain, 2 branches, 7 users (one per role)
  config.toml                 # Local Docker stack config

docs/                         # Product documentation
  PRD.md                      # Product Requirements Document
  user-stories-and-use-cases.md
  TEST_MATRIX.md              # Story ↔ Validation proof table
  SOURCE_OF_TRUTH.md          # Conflict resolution order
  FEATURE_INTAKE.md           # Risk flag definitions, lane routing
  decisions/                  # Architecture Decision Records (ADRs)
  system-architecture.md
  code-standards.md

.pms/                         # Orchestrator state & knowledge
  knowledge/docs/
  plans/                      # Issue plans (tiny, normal, high-risk folders)
  logs/                       # Session logs
  reports/

plans/                        # Issue-specific planning folders
  2026-05-19-auth-rbac/
  2026-05-19-rls-multibranch/
  2026-05-19-sales-pipeline/
```

---

## Key Server Actions & Business Rules

### Accountant — Payments & Commissions

**`lib/actions/accountant/payments.ts`**
- `logPayment` — Records a tuition payment. Searches prior 7 days for duplicate-warning. Requires `confirm_duplicate` checkbox to override.
- `voidPayment` — Flips payment status to `refunded` (only within 24h of creation). Enforced server-side via `VOID_WINDOW_MS` constant; client clock cannot bypass.

**`lib/actions/accountant/commissions.ts`**
- `approveBatch` — Flips all `payable` commissions in (chain, branch, month) to `paid` as a single audit-trailed batch. **No DB trigger does this flip** — by design, accountants explicitly sign off before payout. Reconciles `commission_batch` row count to actual commission rows in the period.

**`lib/actions/accountant/appeals.ts`**
- `resolveAppeal` — On `upheld`, reverses claw-back on linked commission via `.eq('claw_back', true)` idempotency guard. Restores commission status to `payable` (not `paid`; accountant batches it next month). On `rejected`, records decision; commission stays clawed back.

### Sales Consultant — Leads & Enrollments

**`lib/actions/sales-consultant/leads.ts`**
- `createLead` — Inserts new lead in own branch. Stage `cold`. Ownership verified server-side; consultant_id always sourced from session.
- `moveLeadStage` — Updates lead stage with allowed-transition guard (e.g., `cold` → `demo_scheduled` | `interested` | `dropped`). Audit-logged.
- `logInteraction` — Appends typed entry (call/demo/meeting/contract/note) to lead.interactions JSONB. Audit-logged.

**`lib/actions/sales-consultant/enrollments.ts`**
- `createEnrollmentFromLead` — Snapshots `commission_rule_id`/`version` and `claw_back_threshold` from latest active rule at signing time. Links to originating lead, patches lead.stage → `enrolled`. Tuition amount locked by DB trigger (migration 14). Non-refundable terms required via `non_refundable_acknowledged` flag.

### Teacher — Attendance & Leave

**`lib/actions/teacher/attendance.ts`**
- `submitAttendance` — Marks students present/absent/excused for a session. Enforces 24h edit window (server-clock cutoff via `VOID_WINDOW_MS`). Auto-deducts make-up credit on `absent` via DB trigger `add_credit_on_absence` (migration 04). Teacher re-verified as class owner (defence in depth).

### Branch Manager — Schedule & Revenue

**`lib/actions/branch-manager/revenue-close.ts`**
- `dailyClose` — Locks all payments/receipts/commissions for the day. Prevents backdated entries after close.

### Chain Owner — Commission Rules & Settings

**`lib/actions/chain-owner/commission-rules.ts`**
- `createCommissionRule` — Versioned rule creation. Old rules immutable. New `calc_initial_commission` trigger (migration 14) snapshots the active rule on every enrollment.

### Cross-Role Audit Logging

**`lib/actions/audit-log.ts`**
- `writeAuditLog` — Best-effort async writer. Never throws; logs errors to console if insert fails. Used by leads, enrollments, payments, commissions, expenses. Failure does not block the primary action.

---

## Supabase Client & RLS Pattern

### Server Client (Authenticated)

```typescript
// lib/supabase/server.ts
const supabase = await createClient();
// Returns SupabaseClient with cookie-based auth.
// Used in Server Actions and RSC fetchers.
// User identity flows from HTTP cookies → JWT → auth.uid().
```

### RLS Context Functions (SQL)

```sql
-- Defined in migration 08_auth_hook.sql
CREATE FUNCTION current_user_role()     → public.user_role
CREATE FUNCTION current_chain_id()      → uuid (from JWT claim)
CREATE FUNCTION current_branch_id()     → uuid | NULL (from JWT claim)
```

**JWT Claim Injection:** The `custom_access_token_hook` (migration 08) fires on every session creation/refresh:
- Reads `user_role`, `chain_id`, `branch_id` from `user_profiles` row
- Injects them into `auth.jwt()` app_metadata
- SQL policies use `auth.jwt() ->> 'chain_id'` to enforce tenant isolation

### Defense-in-Depth Pattern

Every Server Action **also verifies ownership** even though RLS enforces it:
```typescript
const { data: branch } = await supabase.from('branches').select('...').eq('id', branchId);
if (branch.chain_id !== session.chainId) {
  return { ok: false, error: 'Outside your chain.' };
}
```

**Why?** RLS is mandatory at DB layer, but server-side checks fail fast and provide better error context.

### Service Role (Privileged Only)

```typescript
// lib/supabase/service-role.ts — BYPASSES RLS
// Server-only; never import from client code.
// Used only for: seed scripts, admin migrations, special async jobs.
```

---

## RLS Migration Order (01 → 15)

| # | File | Tier | Purpose |
|---|------|------|---------|
| 00 | extensions.sql | Infra | pgcrypto, uuid-ossp |
| 01 | organization.sql | Schema | chains, branches, user_profiles, user_role enum |
| 02 | classes.sql | Schema | classes, class_sessions |
| 03 | students_enrollment.sql | Schema | students, enrollments, student_credits |
| 04 | attendance.sql | Schema | attendance, absent→makeup-credit trigger |
| 05 | finance.sql | Schema | payments, commissions, expenses, commission_rules (versioned) |
| 06 | teacher_makeup.sql | Schema | teacher_availability, leave_requests, makeup_requests |
| 07 | audit.sql | Schema | audit_logs + triggers (financial mutations) |
| 08 | auth_hook.sql | Auth | custom_access_token_hook (JWT claim injection) |
| 09 | views.sql | Reporting | commission_summary, enrollment_status views |
| 10 | rls.sql | **Security** | 83 RLS policies; 7 roles × 3 tables each + shared |
| 11 | chain_owner.sql | Schema | Chain-wide commission, expenses, settings |
| 12 | branch_manager.sql | Schema | Branch daily close, leave approval queue |
| 13 | student_parent.sql | Schema | Private bookings, credit ledger, student-parent links |
| 14 | sales_pipeline.sql | **Schema** | Leads, enrollments, claw-back on drop <4 sessions, appeals (Issue #20) |
| 15 | finance_accountant.sql | **Schema** | commission_batches, batch approval, reconciliation (Issue #23) |

**Highlights:**
- Migration 14 adds `check_claw_back_on_drop` trigger: when student drops after <4 sessions, commission `claw_back` flag set to true automatically.
- Migration 15 adds `commission_batches` table: accountant approves a month's payable commissions as a single batch, triggering audit trail.

---

## Onboarding (Target: <15 min)

### Prerequisites
1. Node.js 20+
2. Docker Desktop running (Supabase uses Docker)
3. Supabase CLI: `brew install supabase/tap/supabase`

### Setup Steps

```bash
# 1. Clone & install (2 min)
git clone https://github.com/harrynggg/english-center-management.git
cd english-center-management
npm install

# 2. Configure env (1 min)
cp .env.example .env.local
# Update with anon key + service key from Supabase dashboard
# (For local dev, `supabase start` prints these; copy into .env.local)

# 3. Start local DB (3 min on first run; caches after)
npx supabase start
# Wait for "Local development started" message.
# Docker will pull Postgres, Auth, Storage images.

# 4. Apply migrations + seed (1 min)
npx supabase db reset
# Destructive: drops local DB, runs all 15 migrations in order, inserts seed data.

# 5. Start dev server (1 min)
npm run dev
# Open http://localhost:3000
```

### Seeded Test Accounts

All users share password: **`password123!`** (LOCAL DEV ONLY)

| Role | Email | Branch |
|------|-------|--------|
| Chain Owner | `owner@eduflow.local` | — (chain-wide) |
| Branch Manager | `manager.hanoi@eduflow.local` | EduFlow Hanoi |
| Sales Consultant | `sales@eduflow.local` | EduFlow Hanoi |
| Teacher | `teacher@eduflow.local` | EduFlow Hanoi |
| Accountant | `accountant@eduflow.local` | — (chain-wide) |
| Parent | `parent@eduflow.local` | EduFlow Hanoi |
| Student | `student@eduflow.local` | EduFlow Hanoi |

### Verification

After `supabase db reset`:
```bash
# Confirm seeded data
select count(*) from chains;       -- should be 1
select count(*) from branches;     -- should be 2
select count(*) from user_profiles; -- should be 7
```

---

## Common Development Tasks

### Add a New Server Action

1. **Mirror existing pattern** in `lib/actions/<role>/<resource>.ts`
2. **Mark as `'use server'`** at file top
3. **Call `requireRole(role)`** to verify identity and extract session
4. **Parse form inputs** via `parseString`/`parseInteger` helpers
5. **Verify ownership server-side** even though RLS enforces it
6. **Write audit log** via `writeAuditLog({ chainId, userId, tableName, action, ... })`
7. **Return `ActionResult`** (`{ ok: true }` or `{ ok: false, error: '...' }`)

**Example:**
```typescript
export async function myAction(formData: FormData): Promise<ActionResult> {
  try {
    const { userId, session } = await requireRole('branch_manager');
    const value = parseString(formData.get('field'));
    
    const supabase = await createClient();
    // Verify ownership
    const { data } = await supabase.from('resources').select('chain_id').eq('id', id);
    if (data?.chain_id !== session.chainId) return { ok: false, error: '...' };
    
    // Mutate
    const { error } = await supabase.from('resources').insert({ ... });
    
    // Audit (fire-and-forget)
    await writeAuditLog({ chainId: session.chainId, userId, tableName: 'resources', action: 'INSERT', ... });
    
    return { ok: true, message: 'Success' };
  } catch (err) {
    console.error('myAction failed', err);
    return { ok: false, error: 'Server error' };
  }
}
```

### Add a New RLS Policy

1. **Create migration** in `supabase/migrations/` with name `{date}_{n}_{slug}.sql`
2. **Naming convention:** `<table>_<role>_<verb>` (e.g., `payments_accountant_select`)
3. **Include policy-existence assertion** in a DO-block at end of migration (see migration 10)
4. **Test locally:** `supabase db reset` → verify access/denial in Studio

**Example:**
```sql
CREATE POLICY "branches_chain_owner_select" ON branches
  FOR SELECT
  USING (chain_id = current_chain_id());

CREATE POLICY "branches_chain_owner_update" ON branches
  FOR UPDATE
  USING (chain_id = current_chain_id())
  WITH CHECK (chain_id = current_chain_id());
```

### Add a New Role

1. **Update `lib/auth/permissions.ts`:**
   - Add to `ROLE_HOME`, `ROLE_PREFIX`, `ROLE_LABEL` maps
2. **Create role directory:**
   - `app/<role>/layout.tsx` (call `requireRole(<role>)`)
   - `app/<role>/dashboard/page.tsx`
   - `components/<role>/` (sidebar, forms, cards)
   - `lib/data/<role>/` (RSC fetchers)
   - `lib/actions/<role>/` (server actions)
3. **Add user_role enum variant** in `supabase/migrations/01_organization.sql`
4. **Add RLS policies** for all tables the role touches (migration 10+)
5. **Update `supabase/seed.sql`** to insert test user
6. **Test locally:** `supabase db reset` → sign in as new role

---

## Notes for New Engineers

- **Server vs Client:** Next.js App Router prioritizes Server Components & Server Actions. Client Components are exceptions, not defaults. If you don't use `'use client'`, it's a Server Component.
- **No console.log in production:** Use structured logging via a logger (TODO: add structured logger once usage grows).
- **Secrets:** Use `.env.local` for dev, `.env.production` for prod. Never commit `.env` files.
- **Supabase TypeScript types:** Auto-generated from schema via `supabase gen types typescript --local > lib/types/database.ts`. Regenerate after schema changes.
- **Row count caching:** RLS is evaluated per-query; filtering at query-level prevents large data leaks but can be slow. Profile large queries with `EXPLAIN ANALYZE`.
