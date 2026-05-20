# Supabase — Local Development

This directory contains the local Supabase configuration, database
migrations, and seed data for EduFlow.

> Source of truth for schema decisions: `.pms/knowledge/docs/data-model.md`.
> Tracking issue: [#15 Database Schema & Supabase Setup](https://github.com/harrynggg/english-center-management/issues/15).

---

## Layout

| Path | Purpose |
|------|---------|
| `config.toml` | Local Supabase stack config (ports, auth, hook registration). |
| `migrations/` | Versioned SQL migrations applied in filename order. |
| `seed.sql` | Deterministic seed data: 1 chain, 2 branches, 7 users (one per role). |

### Migration order

| File | Tier |
|------|------|
| `..._00_extensions.sql` | `pgcrypto`, `uuid-ossp` |
| `..._01_organization.sql` | `chains`, `branches`, `user_profiles` + role enum |
| `..._02_classes.sql` | `classes`, `class_sessions` |
| `..._03_students_enrollment.sql` | `students`, `enrollments`, `student_credits` |
| `..._04_attendance.sql` | `attendance` + present/absent triggers |
| `..._05_finance.sql` | `payments`, `commissions`, `expenses` + commission lifecycle triggers |
| `..._06_teacher_makeup.sql` | `teacher_availability`, `leave_requests`, `makeup_requests` |
| `..._07_audit.sql` | `audit_logs` + audit triggers on financial tables |
| `..._08_auth_hook.sql` | `custom_access_token_hook` JWT claim injection |
| `..._09_views.sql` | Reporting views (`commission_summary`, etc.) |

---

## Prerequisites

1. **Install Supabase CLI** (one-time):
   ```bash
   brew install supabase/tap/supabase
   ```
2. **Docker Desktop** running (Supabase local stack uses Docker).

---

## Common Commands

```bash
# Start the local stack (Postgres + Studio + Auth + Storage).
supabase start

# Apply migrations + seed (DESTRUCTIVE: drops local DB).
supabase db reset

# Open Studio: http://127.0.0.1:54323
# Postgres URL: postgresql://postgres:postgres@127.0.0.1:54322/postgres

# Generate fresh TS types from the live schema (overwrites lib/types/database.ts).
supabase gen types typescript --local > lib/types/database.ts

# Stop the stack.
supabase stop
```

---

## Seeded credentials

> **WARNING — local development only.** The seed file
> (`supabase/seed.sql`) inserts `auth.users` rows with a well-known shared
> password. It refuses to run unless the session GUC
> `app.allow_seed = 'true'` is set. **Never apply `seed.sql` to a production
> Supabase project** — `supabase db reset` is destructive and re-seeding a
> linked prod CLI would create known-credential accounts. See security
> review #29 (finding F-03) for context.

All seeded users share the password **`password123!`** (LOCAL DEV ONLY).

| Role | Email | Branch |
|------|-------|--------|
| chain_owner      | `owner@eduflow.local`           | — (chain-wide) |
| branch_manager   | `manager.hanoi@eduflow.local`   | EduFlow Hanoi |
| sales_consultant | `sales@eduflow.local`           | EduFlow Hanoi |
| teacher          | `teacher@eduflow.local`         | EduFlow Hanoi |
| accountant       | `accountant@eduflow.local`      | — (chain-wide) |
| parent           | `parent@eduflow.local`          | EduFlow Hanoi |
| student          | `student@eduflow.local`         | EduFlow Hanoi |

After sign-in, the JWT contains custom claims `user_role`, `chain_id`,
and `branch_id` populated by the `custom_access_token_hook` function.

---

## Row Level Security (RLS)

RLS policies are **not** enabled by this issue — they ship with **#17
Authorization & RLS**. Until then access control is enforced at the
application layer in the Next.js server routes.

---

## Verification (post-`supabase db reset`)

1. `select count(*) from chains;` → `1`
2. `select count(*) from branches;` → `2`
3. `select count(*) from user_profiles;` → `7`
4. Sign in as `manager.hanoi@eduflow.local` via Studio's Auth UI and
   inspect the decoded JWT — `user_role` should be `branch_manager`,
   `branch_id` should be `20000000-0000-0000-0000-000000000001`.
