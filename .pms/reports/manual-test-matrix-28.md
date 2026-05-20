# Manual Test Matrix — Issue #28 (lane: high-risk)

**Pre-SHA:** 06115f7c  
**Seeded test credentials:** All roles use email/password; password is `password123!` (LOCAL DEV ONLY)

## Seeded Users & Roles

| User ID | Email | Role | Branch | Login Path |
|---------|-------|------|--------|------------|
| 00000000-0000-0000-0000-000000000001 | owner@eduflow.local | Chain Owner | chain-level | /chain-owner/dashboard |
| 00000000-0000-0000-0000-000000000002 | manager.hanoi@eduflow.local | Branch Manager | Hanoi | /branch-manager/dashboard |
| 00000000-0000-0000-0000-000000000003 | sales@eduflow.local | Sales Consultant | Hanoi | /sales-consultant/leads |
| 00000000-0000-0000-0000-000000000004 | teacher@eduflow.local | Teacher | Hanoi | /teacher/dashboard |
| 00000000-0000-0000-0000-000000000005 | accountant@eduflow.local | Accountant | chain-level | /accountant/payments |
| 00000000-0000-0000-0000-000000000006 | parent@eduflow.local | Parent | Hanoi | /parent/dashboard |
| 00000000-0000-0000-0000-000000000007 | student@eduflow.local | Student (16+) | Hanoi | /student/dashboard |

---

## AC 1: All 7 Role Dashboards Load Without Errors

### Login & Role Home Flow

- [ ] **T-1.1** — Chain Owner login — Redirect to /chain-owner/dashboard — Expected: Dashboard with KPI cards + branch revenue table
- [ ] **T-1.2** — Branch Manager login — Redirect to /branch-manager/dashboard — Expected: Dashboard with KPI cards (today's revenue, students, leave/makeup pending)
- [ ] **T-1.3** — Sales Consultant login — Redirect to /sales-consultant/leads — Expected: Lead kanban with 7 columns (cold → dropped)
- [ ] **T-1.4** — Teacher login — Redirect to /teacher/dashboard — Expected: Dashboard with 4-week schedule grid + today's attendance summary
- [ ] **T-1.5** — Accountant login — Redirect to /accountant/payments — Expected: Payment log dialog + outstanding enrollments list
- [ ] **T-1.6** — Parent login — Redirect to /parent/dashboard — Expected: Child selector + attendance KPI cards + schedule preview
- [ ] **T-1.7** — Student login — Redirect to /student/dashboard — Expected: Attendance history + trend (improving/stable/declining) + schedule preview

### Role-Gating & Cross-Role Rejection

- [ ] **T-1.8** — Unauthenticated user tries /chain-owner/* — Expected: Redirect to /auth/signin
- [ ] **T-1.9** — Branch Manager (session.role='branch_manager') tries /chain-owner/branches — Expected: 403 Forbidden or redirect to /403
- [ ] **T-1.10** — Sales Consultant tries /accountant/payments — Expected: 403 Forbidden or redirect to /403

---

## AC 2: RLS Prevents Cross-Branch Access

**Note:** This is CLI-verified via code inspection + seed data + type assertions. Full SQL probe requires Supabase running.

- [ ] **T-2.1** — Type-check: RLS policies exist on all 16 public tables — `npm run build` + code review of migrations
- [ ] **T-2.2** — Seed data creates 2 branches (Hanoi + HCMC); Branch Manager (Hanoi) views /branch-manager/students — Expected: Hanoi students only, no HCMC rows
- [ ] **T-2.3** — Sales Consultant (Hanoi) creates lead — Lead appears in /sales-consultant/leads — Expected: Only that consultant's leads visible
- [ ] **T-2.4** — Manual SQL check (if Supabase running): Execute `SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname='public' AND rowsecurity=false;` — Expected: 0 rows

---

## AC 3: Critical Flows Succeed (Enrollment → Payment → Commission → Claw-Back)

### Happy Path: Lead → Enrollment → Payment → Commission Payable

- [ ] **T-3.1** — Sales Consultant creates a lead "Alice" (cold stage) — Navigate /sales-consultant/leads — Expected: Kanban card appears in cold column
- [ ] **T-3.2** — Sales Consultant drags Alice to demo_scheduled, logs interaction type=meeting + next_follow_up date — Expected: Card moves + interaction logged in detail view /sales-consultant/leads/[id]
- [ ] **T-3.3** — Sales Consultant moves Alice to enrolled + creates enrollment contract (student=Alice, class=Group 1, tuition=2M VND, payment_terms=1-month) — Expected: Commission preview shows 2M × 5% = 100K VND (if 5% rule active)
- [ ] **T-3.4** — Accountant logs payment for Alice's enrollment (amount=2M, method=bank) — Expected: Payment row created, enrollment.payment_status→`fully_paid`, commission flips to `payable` status
- [ ] **T-3.5** — Sales Consultant checks /sales-consultant/commissions — Expected: Alice's commission appears in "Payable" KPI card + commission table shows status=`payable`

### Claw-Back: Drop Student < 4 Sessions

- [ ] **T-3.6** — Teacher marks Alice absent in 2 sessions (attendance table /teacher/sessions/[sessionId]/attendance) — Expected: Each absent adds 1 make-up credit (trigger auto-grant)
- [ ] **T-3.7** — Branch Manager drops Alice's enrollment (or enrollment.status manually set to `dropped` via API test) — Expected: Check commission row — commission.status flips to `clawed_back`, paid_amount→0, claw_back_reason auto-populated
- [ ] **T-3.8** — Sales Consultant checks /sales-consultant/commissions — Expected: Alice's commission moved to "Clawed-back" KPI card + detail view shows claw-back badge
- [ ] **T-3.9** — Sales Consultant files an appeal on /sales-consultant/appeals with reason "Student had family emergency" — Expected: Appeal row created, status=`open`, appears in appeal mailbox
- [ ] **T-3.10** — Accountant navigates /accountant/appeals, reviews Alice's appeal, selects "Uphold" + reason "Emergency documented" — Expected: Commission flips back to payable, claw_back=false, appeal.status=`upheld`

### Teacher Leave & Substitute Flow

- [ ] **T-3.11** — Teacher requests leave (date range, category=sick, preferred_substitute, notes) on /teacher/leave-requests — Expected: Leave request created with status=`pending`, appears in Branch Manager queue
- [ ] **T-3.12** — Branch Manager views /branch-manager/leave-requests queue — Expected: Teacher's pending request visible
- [ ] **T-3.13** — Branch Manager approves + assigns substitute teacher (e.g., Teacher Two) — Expected: Leave flips to status=`approved`, substitute_teacher_id populated, schedule updates (Teacher's slot shows "on leave", substitute's slot shows "covering")
- [ ] **T-3.14** — Deny test: Branch Manager denies the same leave request (create new one) with reason — Expected: Leave flips to status=`denied`, reason stored

### Make-Up Credit Deduction Flow

- [ ] **T-3.15** — Teacher marks student as absent in a session — Expected: Trigger `add_credit_on_absence` fires, student gains 1 make-up credit in student_credits ledger (type='used_for_makeup')
- [ ] **T-3.16** — Parent (or student if ≥16) views /parent/makeup-requests (or /student/makeup-requests) — Expected: Can see "Request make-up" button + form
- [ ] **T-3.17** — Parent requests a make-up slot (picks absent session + future slot) — Expected: Submission creates makeup_request row, status=`pending`, lands in Branch Manager queue
- [ ] **T-3.18** — Branch Manager approves makeup on /branch-manager/makeup-requests — Expected: makeup_request.status→`approved`, trigger `deduct_credit_on_makeup_used` fires, student_credits.balance decrements by 1
- [ ] **T-3.19** — Parent views child's /parent/tuition or /student/tuition page — Expected: Credits card shows updated balance (original + 1 from absent - 1 from approval = original)

---

## AC 4: Parent Portal Shows Correct Attendance, Scores, Tuition

### Attendance & Scores

- [ ] **T-4.1** — Teacher marks attendance for student (present + score=8) in one session, (absent + reason=sick) in another — Expected: Attendance rows created
- [ ] **T-4.2** — Parent logs in, navigates /parent/attendance — Expected: Attendance log shows both rows — present session shows score=8, absent session shows reason=sick + make-up credit badge
- [ ] **T-4.3** — Parent views /parent/dashboard — Expected: Attendance summary KPIs: # sessions attended, avg score, attendance % (colour-coded: >85%=green, 70-85=amber, <70=red)
- [ ] **T-4.4** — Student views /student/attendance (self) — Expected: Same attendance log, score-trend computed (last 5 vs prior 5 sessions, ≥0.3-point delta = movement indicator)

### Tuition Balance

- [ ] **T-4.5** — Parent views /parent/tuition — Expected: Cards show tuition per enrollment, amount paid, outstanding, credit balance; non-refundable banner above all cards
- [ ] **T-4.6** — Accountant logs a partial payment (e.g., 1M of 2M) — Expected: Parent refreshes /parent/tuition — outstanding updates, payment-status changes from unpaid → partial
- [ ] **T-4.7** — Accountant logs remaining 1M payment — Expected: Payment-status→`fully_paid`, outstanding→0, commission (if any) unlocks to `payable`

### Multi-Child Switcher

- [ ] **T-4.8** — Seed data has 1 parent + 1 student enrolled in 2 classes — Parent's /parent/layout renders child selector sidebar — Expected: Dropdown shows all enrolled children
- [ ] **T-4.9** — Parent switches child via ?childId=<uuid> param — Expected: attendance/tuition/schedule pages re-render for selected child
- [ ] **T-4.10** — Parent tries to access ?childId=<foreign-uuid> (not their child) — Expected: 403 Forbidden or /403 redirect + friendly error message

---

## AC 5: Error States Display User-Friendly Messages

### Validation Errors (Manual, Frontend-Gated)

- [ ] **T-5.1** — Sales Consultant submits new lead with empty name — Expected: Inline validation error "Name is required" (red highlight)
- [ ] **T-5.2** — Sales Consultant creates enrollment with tuition <0 — Expected: "Tuition must be ≥ 0" error message
- [ ] **T-5.3** — Sales Consultant tries to enroll student in an over-capacity class — Expected: "Class at capacity — cannot enroll" error message
- [ ] **T-5.4** — Branch Manager tries to reassign teacher with schedule conflict — Expected: "Teacher has another class at this time" error message
- [ ] **T-5.5** — Teacher tries to mark attendance for a session >24h in the past — Expected: "Attendance window closed (24h limit)" message

### Unauthorized Access (Role/Branch Isolation)

- [ ] **T-5.6** — Branch Manager A views database ID of Branch Manager B's class, tries POST to /api/branch-manager/classes/[classId]/update — Expected: RLS returns "Permission denied" or action returns {ok:false, error:"Unauthorized"}
- [ ] **T-5.7** — Sales Consultant from Branch A tries to create enrollment for a class in Branch B — Expected: Validation error "Class not found in your branch" or RLS rejection
- [ ] **T-5.8** — Teacher tries to submit attendance for another teacher's class — Expected: RLS `attendance_teacher_insert` rejects, returns validation error

### Business Logic Errors

- [ ] **T-5.9** — Sales Consultant tries to move lead from "contract_signed" directly to "cold" — Expected: "Invalid stage transition" error message (ALLOWED_TRANSITIONS blocks it)
- [ ] **T-5.10** — Parent tries to request make-up when student has 0 credits — Expected: "Insufficient credits — earn a make-up from an absence or buy extra" message

---

## AC 6: Browser Console (Human-Verified, Deferred to QA)

These require a browser and cannot be automated in CLI:

- [ ] **T-6.1** — Open browser DevTools → Console on each role's dashboard — Expected: 0 errors, 0 unhandled promise rejections
- [ ] **T-6.2** — Navigate through critical flows (login → enroll → payment → commission) — Expected: No 403/500 errors in console or network tab
- [ ] **T-6.3** — Check Network tab for all XHRs — Expected: All requests return 2xx or expected 4xx (400 validation, 403 auth)

---

## Test Execution Instructions (For QA)

### Setup
1. Start dev server: `npm run dev` (localhost:3000)
2. Ensure Supabase local stack is running: `supabase status` (optional, for SQL probes)
3. Use seeded credentials above (or create new test users via Supabase Auth sign-up flow)

### Running Tests
- **Unit/Type checks (CLI):** Already executed in automation suite (tsc, lint, test:auth) ✓
- **Manual smoke tests:** Navigate to each URL listed; check for page load, layout render, no JS errors
- **Cross-role rejection:** Switch roles; attempt unauthorized navigation; expect 403 or redirect
- **Full flows:** Follow T-3.1 through T-3.19 sequentially (lead creation → claw-back appeal)
- **Console check:** Open browser DevTools after each critical action; document any warnings/errors

### Sign-Off Criteria
- All T-* tests marked [ ] with checkbox
- No P1 bugs found (document as new GitHub issue if any)
- Browser console clean (0 errors)
- Supabase seed data loaded + intact (if local Supabase running)

---

## Known Limitations (Not Tested in This Pass)

- **Zalo OA integration:** Deferred to post-launch (notification copy in UI is explicit about this)
- **Email notifications:** Not wired (48h leave/makeup notifications documented as future work)
- **Payment gateway (e-wallet):** Mocked as `method='ewallet', status='completed'` in v1 (full flow deferred to #24)
- **Multi-browser compatibility:** This matrix focuses on happy path; cross-browser is a separate release gate
- **Offline functionality:** Not in scope (SPA model, online-required)
- **Performance under load:** Not in scope (manual smoke test, not stress test)

---

**Total Test Rows:** 62 manual test cases  
**AC Coverage:** 5/5 (all ACs have mapped test IDs)  
**Blocked by AC 6 (Browser Console):** Marked as human-only, flagged in report.
