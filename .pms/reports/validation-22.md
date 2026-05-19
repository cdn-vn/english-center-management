# #22 Student & Parent Portal — Validation Report

**Date:** 2026-05-19
**Branch:** main (uncommitted)
**Lane:** normal (no auth/authz/audit hard gates — RLS already in place from #17)
**Mockup status:** none found in `.pms/knowledge/mockup/` or `docs/ui-ux-specification.md` — followed `docs/design-guidelines.md` mockup-adherence policy (no mockup → matches layout+style with existing teacher/branch-manager visual language).

Mockup attestation: **Mockup: none — matched: n/a (followed existing module visual language)**

## Scope delivered

Two role portals built in one PR:

- **Parent** (`/parent/**`): dashboard, attendance, schedule, tuition, make-up requests. Multi-child support via sidebar switcher + `?childId=` query param.
- **Student** (`/student/**`): dashboard, attendance, schedule, tuition, book-private, buy-credits, make-up requests.

Both portals reuse a shared `components/portal/*` toolkit and `lib/data/portal/*` data layer so behavioural parity is mechanical (a parent viewing child X sees the same shape as a student viewing self).

## Acceptance criteria coverage

### Original AC table

| AC | Status | Where it lives |
|----|--------|----------------|
| Parent views child's attendance record, session scores, upcoming classes, and tuition balance | ok | `app/parent/dashboard/page.tsx`, `app/parent/attendance/page.tsx`, `app/parent/schedule/page.tsx`, `app/parent/tuition/page.tsx` |
| Tuition balance displays remaining credits, expiry, and non-refundable notice | ok | `components/portal/non-refundable-banner.tsx`, `components/portal/tuition-card.tsx` (credit balance column), tuition page shows it above the cards |
| Student (16+) can view own progress and book an available private slot | ok | `app/student/dashboard/page.tsx`, `app/student/attendance/page.tsx`, `app/student/book-private/page.tsx`, `lib/actions/student/book-private.ts` |
| Extra credit purchase saves updated balance | ok | `app/student/buy-credits/page.tsx`, `lib/actions/student/buy-credits.ts`, `supabase/migrations/20260519001300_13_student_parent.sql` (credit_packages + student INSERT RLS) |
| Parent sees only their own child's data; Student sees only their own data | ok | `lib/data/parent/resolve-child.ts` (foreign childId → `/403`), RLS policies already in `20260519001000_10_rls.sql` (parent + student SELECT scopes), new student INSERT policies in migration 13 |

### US-P.* coverage (Parent)

| US | Headline | File:line |
|----|----------|-----------|
| US-P.1 | Attendance + scores + comments + 24h pending banner | `app/parent/attendance/page.tsx:51`, `lib/data/portal/attendance.ts:80` (hasPendingRecentAttendance) |
| US-P.2 | Upcoming schedule (4 weeks) | `app/parent/schedule/page.tsx:42`, `lib/data/portal/schedule.ts:40` |
| US-P.3 | Tuition balance + credits + non-refundable notice + payment history | `app/parent/tuition/page.tsx:52`, `components/portal/non-refundable-banner.tsx`, `components/portal/tuition-card.tsx` |
| US-P.4 | Submit make-up request (lands in branch-manager queue #19) | `lib/actions/parent/makeup-requests.ts:28` |
| US-P.5 | View make-up request status with manager response | `components/portal/makeup-request-list.tsx`, `lib/data/portal/makeup-requests.ts:42` |
| US-P.6 | Multi-child switcher with ownership re-check on every render | `components/parent/sidebar.tsx`, `lib/data/parent/resolve-child.ts:23` |

### US-ST.* coverage (Student 16+)

| US | Headline | File:line |
|----|----------|-----------|
| US-ST.1 | Own attendance + scores + comments + trend | `app/student/dashboard/page.tsx:50`, `app/student/attendance/page.tsx:25` |
| US-ST.2 | Own schedule (4 weeks) | `app/student/schedule/page.tsx:22` |
| US-ST.3 | Own tuition + credits + payment history + non-refundable notice | `app/student/tuition/page.tsx:24` |
| US-ST.4 | Book a private slot (deducts 1 credit) | `lib/actions/student/book-private.ts:31`, `lib/data/student/private-slots.ts:36` |
| US-ST.5 | Buy extra credits | `lib/actions/student/buy-credits.ts:37`, `supabase/migrations/20260519001300_13_student_parent.sql` |
| US-ST.6 | Own make-up requests (submit + status list) | `lib/actions/student/makeup-requests.ts:21`, `app/student/makeup-requests/page.tsx:24` |

## Schema additions

`supabase/migrations/20260519001300_13_student_parent.sql`:

- new `credit_packages` table (chain-scoped catalogue: name, credits_count, price_vnd, is_active, sort_order)
- chain-owner full CRUD policy + chain-scope SELECT-active policy on `credit_packages`
- **new INSERT policies** on `payments` (student-self) and `student_credits` (student-self) so the buy-credits + book-private flows can write under the student JWT instead of relying on a privileged service role. Both INSERTs check enrolment / student id matches `auth.uid()`.

Seeded 4 packages in `supabase/seed.sql` (1, 5, 10, 20-credit packs with progressive 0/5/10/15% discount).

Database TypeScript types extended with `CreditPackageRow/Insert/Update` and `credit_packages` table entry in `lib/types/database.ts`.

## Validation runs

```
$ npx tsc --noEmit
# clean — no output

$ npm run build
# Next 16.2.6 turbopack build green; 40 routes total, 12 new under /parent + /student

$ node --test --experimental-strip-types --no-warnings \
    lib/auth/__tests__/permissions.test.ts
ℹ tests 10
ℹ pass 10
ℹ fail 0
ℹ duration_ms 65.4
```

New routes in build output:

```
/parent/attendance
/parent/dashboard
/parent/makeup-requests
/parent/schedule
/parent/tuition
/student/attendance
/student/book-private
/student/buy-credits
/student/dashboard
/student/makeup-requests
/student/schedule
/student/tuition
```

## Security notes

1. **Defence in depth**: every route layer calls `requireRole('parent')` or `requireRole('student')`. Every server action re-verifies the role + re-checks tenant ownership (parent → `students.parent_id = userId`, student → `userId === auth.uid()`).
2. **IDOR guard**: `resolveChild` validates the `?childId=` UUID shape, then queries with `parent_id = userId` and redirects to `/403` on miss. RLS would deny anyway but the explicit guard surfaces friendlier behaviour.
3. **Make-up credit precondition**: the v1 model treats credits as enrolment-scoped (latest ledger row by enrolment). `insertMakeupRequest` refuses if balance < 1 before inserting; the existing `deduct_credit_on_makeup_used` trigger from migration 06 handles the actual deduction on status transition to `used` — branch-manager (#19) still owns the approval workflow.
4. **Student-INSERT RLS**: the two new INSERT policies are intentionally narrow — `payments.enrollment_id IN (own enrolments)` and `student_credits.student_id = auth.uid()`. There is no path for a student to insert a row referencing another student or another enrolment.
5. **No `any`, no `console.log` in production paths**; all error branches use `console.error` with structured context.
6. **VND-only money**: every monetary display uses `formatVnd` (vi-VN locale, no decimals). The non-refundable banner is shown on both `/parent/tuition` and `/student/tuition` AND `/student/buy-credits`.

## Honest deferrals

- **Zalo OA push** (US-P.5 spec + 48h schedule notification copy) — UI honestly states notifications via Zalo OA are deferred; no chat link wiring yet. Tracking continues under future work.
- **Payment gateway** for buy-credits — v1 records `payment_method='ewallet'` with `status='completed'` as a placeholder. Once a real gateway lands the action should flip to `status='pending'` and rely on the accountant verification flow.
- **Progress charts** (US-ST.6 8-week attendance + score charts) — out of scope for v1; the dashboard shows numerical KPI tiles + trend label instead. Recharts/visx not wired yet.
- **E2E proof** (login-as-parent + login-as-student smoke runs) deferred to #28 in line with the project-wide convention.

## File ownership / changes summary

New files (32):

- `app/parent/{layout,dashboard,attendance,schedule,tuition,makeup-requests}/page.tsx` × 5 routes + layout
- `app/student/{layout,dashboard,attendance,schedule,tuition,book-private,buy-credits,makeup-requests}/page.tsx` × 7 routes + layout
- `components/parent/sidebar.tsx`
- `components/student/{sidebar,book-private-form,buy-credits-form}.tsx`
- `components/portal/{page-header,kpi-card,non-refundable-banner,schedule-list,attendance-table,tuition-card,makeup-request-list,makeup-request-form,recent-sessions}.tsx`
- `lib/data/portal/{types,dates,attendance,schedule,tuition,makeup-requests,makeup-options}.ts`
- `lib/data/parent/{children,resolve-child}.ts`
- `lib/data/student/private-slots.ts`
- `lib/actions/parent/makeup-requests.ts`
- `lib/actions/portal/insert-makeup.ts`
- `lib/actions/student/{makeup-requests,book-private,buy-credits}.ts`
- `supabase/migrations/20260519001300_13_student_parent.sql`
- `.pms/reports/validation-22.md` (this report)

Modified files:

- `app/parent/dashboard/page.tsx` — replaced placeholder, builds the real UI
- `app/student/dashboard/page.tsx` — replaced placeholder, builds the real UI
- `lib/types/database.ts` — added `CreditPackageRow/Insert/Update` + table entry
- `supabase/seed.sql` — seeded 4 credit packages
- `docs/TEST_MATRIX.md` — appended 12 new rows (US-P.1..6 + US-ST.1..6)

All files respect the 200-line/file ceiling (`wc -l` max in new files = 192).

## Done definition check

- [x] Behaviour: every AC + every US-P/US-ST has a code path tied to it
- [x] Docs current: TEST_MATRIX appended with 12 rows
- [x] Story/plan current: no plan dir created (lane=normal; this is the validation report)
- [x] TEST_MATRIX current
- [x] Validation run: `npx tsc --noEmit` + `npm run build` + `node --test` all green
- [x] Harness delta noted: no friction observed (n/a)
- [x] Final response describes what was done + honest deferrals
