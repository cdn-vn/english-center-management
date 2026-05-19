# Validation report — #19 Branch Manager Module (post-review fixes)

Branch: `main` (pre-commit; changes staged)
Date: 2026-05-19
Scope: 4 blocking fixes from code-review of #19 plus high-value follow-ups.

## What was fixed

1. **RLS re-close silent-success bug** — added
   `daily_revenue_close_branch_manager_update` policy (USING `is_locked=false`
   + WITH CHECK `is_locked=true`) so branch_manager can only re-LOCK an
   unlocked row, never unlock; action layer now re-SELECTs after the UPDATE
   to confirm `is_locked=true` AND `closed_by=uid` — returns ok:false on
   mismatch.
2. **US-BM.5 daily-close CSV export** — new server data fetcher
   `lib/data/branch-manager/daily-close-export.ts`, route handler
   `app/branch-manager/revenue-close/export/route.ts`, client button
   `components/branch-manager/daily-close-csv-export.tsx`, wired into the
   revenue-close page header. Columns: transaction date, student name,
   amount (VND), payment method, class, notes. Filename
   `daily_close_<branch-slug>_<YYYY-MM-DD>.csv`. UTF-8 BOM + CRLF for Excel-VN.
3. **TEST_MATRIX.md** — appended rows for US-BM.1..5 with file:line evidence.
4. **Validation evidence** — this report.

High-value follow-ups also landed:
- Honest toast copy: `decideLeaveRequest` + `decideMakeupRequest` now say
  notification will be sent when Zalo OA is wired (#22).
- `closeDailyRevenue` now uses `formatVnd` from `lib/format.ts` instead of
  inline `.toLocaleString('vi-VN') + '₫'`.
- `/branch-manager/students` gained name/email/phone search (server-side,
  sanitized .or ilike).

## Commands run

### 1. `npx tsc --noEmit`

```
$ npx tsc --noEmit
(no output — clean)
```

### 2. `npm run build` (Next.js 16 Turbopack)

```
> next build
▲ Next.js 16.2.6 (Turbopack)
  Creating an optimized production build ...
✓ Compiled successfully in 2.0s
  Running TypeScript ...
  Finished TypeScript in 1665ms
  Generating static pages using 9 workers (13/13) in 79ms

Route (app)
┌ ○ /
├ ƒ /branch-manager/classes
├ ƒ /branch-manager/dashboard
├ ƒ /branch-manager/leave-requests
├ ƒ /branch-manager/makeup-requests
├ ƒ /branch-manager/revenue-close
├ ƒ /branch-manager/revenue-close/export      ← NEW (CSV route handler)
├ ƒ /branch-manager/schedule
├ ƒ /branch-manager/students
…
```

New route `ƒ /branch-manager/revenue-close/export` confirmed registered as
a dynamic server route.

### 3. Unit tests — permissions

```
$ node --test --experimental-strip-types --no-warnings \
    lib/auth/__tests__/permissions.test.ts
✔ roleHome returns each of the 7 mappings
✔ isAllowed returns true for paths under the role prefix
✔ isAllowed returns false for paths under another role prefix
✔ isAllowed returns true for shared authenticated paths regardless of role
✔ isAllowed rejects partial-prefix collisions
✔ isPublicPath bypasses auth for login, 403, health, and static assets
✔ getSessionRole reads claims from app_metadata
✔ getSessionRole rejects user_metadata as a source of claims (escalation guard)
✔ getSessionRole returns null when user is null
✔ getSessionRole returns null for missing or invalid claim shapes
ℹ tests 10
ℹ pass 10
ℹ fail 0
ℹ duration_ms 68.78
```

## Deferred to #28 (live smoke)

Live database validation requires a seeded Supabase stack (RLS-scoped
queries cannot be exercised from the dev sandbox without it):

- Re-close round-trip: chain_owner sets `is_locked=false`, branch_manager
  re-closes; verify the new UPDATE policy + re-SELECT guard fires.
- Export route: open `/branch-manager/revenue-close/export?date=YYYY-MM-DD`,
  confirm Excel renders Vietnamese names correctly thanks to UTF-8 BOM.
- Student search: `/branch-manager/students?q=trần` returns expected rows
  with ilike semantics, special characters (`%`, `_`, `,`, `(`) escaped.

## Files changed in this pass

- `supabase/migrations/20260519001200_12_branch_manager.sql` — added
  `daily_revenue_close_branch_manager_update` policy.
- `lib/actions/branch-manager/revenue-close.ts` — re-SELECT verification +
  `formatVnd` import.
- `lib/data/branch-manager/daily-close-export.ts` — NEW.
- `app/branch-manager/revenue-close/export/route.ts` — NEW.
- `components/branch-manager/daily-close-csv-export.tsx` — NEW.
- `components/branch-manager/student-filter-bar.tsx` — NEW (extracted from
  page to keep the page <200 lines after search input was added).
- `app/branch-manager/revenue-close/page.tsx` — wire CSV button.
- `app/branch-manager/students/page.tsx` — wire search + filter-bar.
- `lib/data/branch-manager/students.ts` — accept `query` arg; escape +
  apply `.or` ilike across first_name, last_name, email, phone.
- `lib/actions/branch-manager/leave-requests.ts` — honest Zalo copy.
- `lib/actions/branch-manager/makeup-requests.ts` — honest Zalo copy.
- `docs/TEST_MATRIX.md` — 5 new rows for US-BM.1..5.
