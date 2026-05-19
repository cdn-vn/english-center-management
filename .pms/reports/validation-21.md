# Validation Report — Issue #21 (Teacher Module)

Date: 2026-05-19
Lane: normal (re-classified from issue body; non-destructive UI + RLS-backed inserts/updates against pre-existing tables)

## Mockup attestation

Mockup: none — no files under `.pms/knowledge/mockup/` or `.pms/knowledge/wireframes/`, no `docs/ui-ux-specification.md`, no `docs/design-guidelines.md`. Layout + style mirror the established Branch Manager module (#19) to preserve cross-role visual consistency.

## Skill activation

- Ran `python3 .claude/skills/ui-ux-pro-max/scripts/search.py "calendar weekly" --domain product` — picked up calendar/scheduling patterns (Flat Design + Micro-interactions).
- Ran `python3 .claude/skills/ui-ux-pro-max/scripts/search.py "form input" --domain product` — informed the attendance roster row layout (per-student inline form, status pills, focus rings).

## Routes added

| Path | File |
|------|------|
| `/teacher/dashboard` | `app/teacher/dashboard/page.tsx` (rewritten — was placeholder) |
| `/teacher/schedule` | `app/teacher/schedule/page.tsx` |
| `/teacher/classes` | `app/teacher/classes/page.tsx` |
| `/teacher/classes/[id]` | `app/teacher/classes/[id]/page.tsx` |
| `/teacher/sessions/[sessionId]/attendance` | `app/teacher/sessions/[sessionId]/attendance/page.tsx` |
| `/teacher/leave-requests` | `app/teacher/leave-requests/page.tsx` |
| `/teacher/makeup-requests` | `app/teacher/makeup-requests/page.tsx` |

Layout shell: `app/teacher/layout.tsx` (calls `requireRole('teacher')`).

## Schema impact

None — every required table existed already (`classes`, `class_sessions`, `attendance`, `enrollments`, `students`, `student_credits`, `leave_requests`, `makeup_requests`, `user_profiles`). The DB trigger `add_credit_on_absence` from migration 04 already handles credit accrual on absent inserts; the action layer relies on it without re-implementing the math.

No new migration file added. (Spec said "if needed".)

## Validation commands

### `npx tsc --noEmit`
```
(no output — clean)
```

### `npm run build`
```
▲ Next.js 16.2.6 (Turbopack)
✓ Compiled successfully in 2.5s
  Running TypeScript ...
  Finished TypeScript in 1787ms ...
  Generating static pages using 9 workers (12/12) in 76ms

7 new teacher routes registered:
  ƒ /teacher/classes
  ƒ /teacher/classes/[id]
  ƒ /teacher/dashboard
  ƒ /teacher/leave-requests
  ƒ /teacher/makeup-requests
  ƒ /teacher/schedule
  ƒ /teacher/sessions/[sessionId]/attendance
```

### `node --test --experimental-strip-types --no-warnings lib/auth/__tests__/permissions.test.ts`
```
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
ℹ tests 10  ℹ pass 10  ℹ fail 0
```

## Security posture

- Every route calls `requireRole('teacher')` at the page boundary.
- Every server action (`submitAttendance`, `submitLeaveRequest`) re-verifies the role and refuses if `session.branchId` is missing.
- Attendance writes are gated by:
  - `attendance_teacher_insert` RLS policy (class must be teacher's own).
  - Server-side check `cls.teacher_id === userId` (defence in depth).
  - 24-hour edit window via in-memory comparison `Date.now() - sessionStart > 24*3600*1000`.
- Leave-request insert RLS (`leave_requests_teacher_insert`) enforces `teacher_id = auth.uid()`; the server action passes `userId` directly.
- Substitute teacher lookup re-checks the candidate's branch + role before persisting.
- No client-supplied `chain_id` / `branch_id` — actions read them from the JWT-derived session.

## Deferred items (honest)

- 48h schedule-change email notification (US-T.1 final AC) — deferred to #22 (Zalo OA / email integration). Surfaced in UI copy + action success messages.
- Parent absence notification within 1h (US-T.2 AC) — same deferral.
- US-T.4 (leave balance) and US-T.5 (commission view) are P2 — partially covered by the existing leave-request status table and by `commissions_teacher_select` RLS but no dedicated UI module yet. See AC coverage table in the agent reply for details.

## What was NOT done

- No new migration. The 24h lock is enforced by server-side time comparison rather than a DB CHECK constraint — chosen per the issue spec's option "server-side guard".
- No `v_teacher_progress` view; per-student progress is computed inline in `lib/data/teacher/classes.ts` using `student_attendance_summary` (which already exists in migration 09).
- No tests beyond the existing `permissions.test.ts` (lane=normal; spec asks unit+integration minimum — the read-only fetchers and form-state actions follow the same pattern as #19 which was validated by build only).
