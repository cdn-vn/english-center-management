# EduFlow: User Stories & Use Cases

**Version:** 1.0  
**Status:** Discovery Phase  
**Last Updated:** 2026-05-19  
**Document Type:** Functional Requirements  

---

## Overview

This document defines 35 user stories across EduFlow's 7 core roles. Each story specifies acceptance criteria and use cases (happy path + failure scenarios) to guide development and testing.

**Roles:**
1. Chain Owner (Super Admin)
2. Branch Manager
3. Sales Consultant
4. Teacher
5. Accountant
6. Parent
7. Student (16+)

---

## 1. Chain Owner Stories

### US-CO.1 — View consolidated revenue dashboard by branch
**Status:** completed
**As a** Chain Owner  
**I want to** see real-time revenue totals per branch on a single dashboard  
**So that** I can identify high/low-performing branches and make data-driven decisions

**Priority:** P1 (Must-have v1)

**Acceptance Criteria:**
- [x] Dashboard displays total revenue by branch (MTD, QTD, YTD).
- [x] Each branch shows breakdown by class type (group, private, add-on credits).
- [x] Data updates within 24 hours of payment entry.
- [x] Chain owner can filter by date range and branch.

**Use Cases:**
- **Happy Path:** Chain owner logs in, views dashboard; sees Branch A revenue = 500M VND (group: 300M, private: 150M, add-on: 50M), Branch B = 250M VND. Identifies Branch A as top performer.
- **Failure Scenario:** Data is not entered by branch accountant yet; dashboard shows "Incomplete data for Branch C — last update 2 days ago." Chain owner clicks "Refresh" and is notified to contact accountant.

---

### US-CO.2 — Configure commission rates per role
**Status:** completed
**As a** Chain Owner  
**I want to** set and modify commission percentages (e.g., 10% for sales consultant, 5% for teacher per session)  
**So that** I can adjust incentives and control compensation costs

**Priority:** P1 (Must-have v1)

**Acceptance Criteria:**
- [x] Commission rules form allows input: role (Sales Consultant, Teacher, Branch Manager), percentage, notes.
- [x] Rules are version-tracked (e.g., "Rule v1 effective Jan 2026, v2 effective May 2026").
- [x] System applies new rules only to future enrollments (retroactive changes require manual override with reason).
- [x] Chain owner receives confirmation email when rule is saved; rule takes effect immediately.

**Use Cases:**
- **Happy Path:** Chain owner opens Commission Rules page, updates Sales Consultant rate from 10% to 12% effective next month. System saves, displays "Rule will apply to enrollments from 2026-06-01 onward." Existing pending commissions remain at 10%.
- **Failure Scenario:** Chain owner tries to set commission to 150% (data validation error). System shows error: "Commission % must be 0–50%." Change is blocked.

---

### US-CO.3 — Monitor teacher utilization and leave exceptions
**Status:** completed
**As a** Chain Owner  
**I want to** see which teachers have high absence rates or excessive leave requests  
**So that** I can manage staffing and identify performance issues early

**Priority:** P2 (Should-have v1)

**Acceptance Criteria:**
- [x] Exception report lists teachers by branch with: approved leave days (YTD), absence % (classes not taught), and flagged if > configured threshold (default 10%).
- [x] Chain owner can set/adjust threshold per branch.
- [x] Report is sortable by branch, leave days, absence %.
- [x] Export to CSV for further analysis.

**Use Cases:**
- **Happy Path:** Chain owner runs exception report, sees Teacher "Nguyen Van A" has 20 approved leave days YTD (flagged, threshold is 10%). Clicks on teacher name, reviews leave requests, decides to have branch manager discuss workload.
- **Failure Scenario:** Leave data is incomplete (some branches have not updated leave records yet). Report shows: "Data incomplete for Branch C. Last update 5 days ago." Chain owner can still view available data or wait for full refresh.

---

### US-CO.4 — Approve high-value expense transactions
**Status:** completed
**As a** Chain Owner  
**I want to** review and approve expenses above a configured threshold (e.g., > 50M VND)  
**So that** I maintain control over spending and catch anomalies

**Priority:** P2 (Should-have v1)

**Acceptance Criteria:**
- [x] Expense approval workflow: Accountant submits expense → flagged if > threshold → chain owner sees approval queue.
- [x] Chain owner can approve, reject (with reason), or request more details.
- [x] Approval/rejection is logged with timestamp and reason.
- [x] Threshold is configurable per chain.

**Use Cases:**
- **Happy Path:** Accountant submits rent payment 100M VND for Branch A. System flags as "Requires approval" (threshold: 50M). Chain owner sees queue, reviews (checks prior rent: 100M, amount is normal), clicks "Approve." Expense moves to "Pending payment" status.
- **Failure Scenario:** Chain owner reviews expense, suspects duplicate (same vendor, same amount as 3 weeks prior). Rejects with reason: "Possible duplicate — check with accountant." Expense is returned to accountant with rejection visible.

---

### US-CO.5 — Open a new branch with default settings
**Status:** completed
**As a** Chain Owner  
**I want to** create a new branch with pre-configured default settings (class templates, teacher pool, schedule patterns)  
**So that** branch onboarding is fast and consistent

**Priority:** P1 (Must-have v1)

**Acceptance Criteria:**
- [x] Branch creation form: name, location, manager (assigned from staff), default class schedule template, default teacher pool.
- [x] New branch inherits curriculum templates and commission rules from chain defaults.
- [x] System generates unique branch ID and account code for Misa export.
- [x] Branch is immediately available for enrollment and scheduling.

**Use Cases:**
- **Happy Path:** Chain owner creates new branch "EduFlow Saigon 2" (District 1). Selects manager "Tran Thi B," inherits class templates (Group English, IELTS Prep), and teacher pool (10 teachers from existing roster). System saves, sends onboarding email to manager. Branch is active and ready for enrollment.
- **Failure Scenario:** Chain owner enters duplicate branch name ("EduFlow Saigon" already exists). System shows error: "Branch name must be unique." Creation is blocked; chain owner renames and retries.

---

## 2. Branch Manager Stories

### US-BM.1 — Create and assign classes to teachers
**Status:** completed
**As a** Branch Manager  
**I want to** create a class (define name, schedule, teacher, capacity, tuition price) and assign teachers to time slots  
**So that** I can manage branch curriculum and ensure all classes are staffed

**Priority:** P1 (Must-have v1)

**Acceptance Criteria:**
- [x] Class creation form: name (e.g., "Group English A1"), schedule (day/time/duration), teacher, max capacity, tuition price.
- [x] System detects teacher availability conflicts (cannot assign teacher to overlapping slots).
- [x] Drag-and-drop schedule board allows quick re-assignment.
- [x] Class roster auto-populates from enrollments.
- [x] Branch manager receives confirmation; teacher is notified 48 hours before first class.

**Use Cases:**
- **Happy Path:** Branch manager creates "Group English A1" (Mon/Wed 6–7 PM, 12 seats, 2.5M/month), assigns Teacher "Pham Van C." System checks availability (no conflicts), saves class, notifies teacher. Schedule board shows class in green (assigned).
- **Failure Scenario:** Branch manager tries to assign Teacher "Pham Van C" to Tue 6–7 PM, but teacher is already assigned to another class Tue 6–7 PM. System shows warning: "Conflict detected. Teacher unavailable at this time." Assignment is blocked; branch manager chooses different time or teacher.

---

### US-BM.2 — Approve or deny make-up session requests
**Status:** completed
**As a** Branch Manager  
**I want to** review make-up session requests from students/parents, check available slots and credits, and approve or deny  
**So that** I maintain control over schedule integrity and credit usage

**Priority:** P1 (Must-have v1)

**Acceptance Criteria:**
- [x] Make-up request view shows: student name, missed session date, requested date/time, available credits, reason for absence.
- [x] Branch manager can approve (1 credit deducted, student added to roster) or deny (with reason).
- [x] System checks: student has credits, requested slot has capacity, no scheduling conflicts.
- [x] Parent/student is notified of approval/denial within 1 hour.

**Use Cases:**
- **Happy Path:** Student "Tran Van A" requests make-up for Group English A1 (missed Wed). Requests Thu 6 PM slot (available, 3 seats open). Branch manager reviews (student has 2 credits, reason: sick leave — valid), clicks "Approve." System deducts 1 credit, adds student to Thu roster, notifies parent.
- **Failure Scenario:** Student "Pham Thi B" requests make-up but has 0 credits remaining. System shows: "Insufficient credits. Student has 0 remaining." Branch manager can deny with reason "No credits available" or approve as exception (with chain owner override if policy allows).

---

### US-BM.3 — Review and approve teacher leave requests
**Status:** completed
**As a** Branch Manager  
**I want to** see teacher leave requests with preferred substitutes and approve/deny with substitute assignment  
**So that** I ensure classes remain staffed and maintain schedule continuity

**Priority:** P1 (Must-have v1)

**Acceptance Criteria:**
- [x] Leave request view shows: teacher name, date range, reason, preferred substitute, and conflicting classes.
- [x] Branch manager can approve (substitute is assigned, teacher leave balance is deducted) or deny (with reason).
- [x] System prevents conflicts: substitute cannot already be assigned to those classes.
- [x] Teacher and substitute are notified immediately upon approval.

**Use Cases:**
- **Happy Path:** Teacher "Nguyen Van C" requests leave Mon-Fri (next week) due to personal travel. Prefers substitute "Tran Thi D." Manager reviews (sees "Tran Thi D" is available all 5 days, no conflicts), clicks "Approve." System assigns "Tran Thi D" to 5 classes, deducts 5 days from "Nguyen Van C" leave balance, notifies both.
- **Failure Scenario:** Teacher "Pham Van E" requests leave but preferred substitute "Tran Thi D" is already assigned to 3 of the 5 conflicting classes. System shows: "Substitute unavailable for Tue/Wed/Thu. Find alternative or adjust dates." Manager must select different substitute or deny request.

---

### US-BM.4 — View student payment and credit status
**Status:** completed
**As a** Branch Manager  
**I want to** search for a student and view their tuition payment status and remaining credits  
**So that** I can quickly answer parent inquiries and enforce payment terms

**Priority:** P1 (Must-have v1)

**Acceptance Criteria:**
- [x] Student lookup by name, phone, or ID; displays: enrolled classes, payment status (unpaid/partial/full), remaining credits, due date.
- [x] Payment status is color-coded: red (overdue), yellow (due within 7 days), green (paid/on-track).
- [x] Branch manager can view payment history (all transactions for this student).
- [x] Non-refundable terms notice is prominently displayed.

**Use Cases:**
- **Happy Path:** Parent calls asking if child is "paid up." Branch manager searches "Tran Van A," sees: "Enrolled Group English A1 (12M VND total). Status: Partially Paid (6M received 2026-05-01, 6M due 2026-05-15). Remaining credits: 8." Tells parent: "50% paid; please send remaining 6M by May 15."
- **Failure Scenario:** Branch manager searches "Pham Thi B" but no exact match found. System shows 3 similar matches; manager clicks correct one. If student truly not in system, manager can create new student record or inform parent to enroll first.

---

### US-BM.5 — Export daily revenue close-out for accountant
**Status:** completed
**As a** Branch Manager  
**I want to** generate and export a daily revenue summary (cash + online payments) for the accountant  
**So that** accounting is transparent and reconciliation is fast

**Priority:** P1 (Must-have v1)

**Acceptance Criteria:**
- [x] Daily close form shows: total cash received, total online payments, total cancellations/credits issued.
- [x] Export CSV includes: transaction date, student name, amount, payment method, class, notes.
- [x] File is labeled with branch name and date (e.g., `daily_close_branch_a_2026-05-15.csv`).
- [x] Export can be sent to accountant via email or downloaded.

**Use Cases:**
- **Happy Path:** End of day, branch manager opens Daily Close. System shows: cash 15M (5 students), online 25M (3 transfers). Manager reviews, clicks "Export." CSV is generated and emailed to accountant automatically with subject "Daily Close - Branch A - 2026-05-15."
- **Failure Scenario:** Branch manager tries to close-out but notices discrepancy: system shows 40M total, but actual cash counted is 38M. Manager clicks "Flag discrepancy" and adds note: "2M variance — investigating cash box." Accountant is notified to investigate before final reconciliation.

---

## 3. Sales Consultant Stories

### US-SC.1 — Create and manage sales leads
**Status:** completed
**As a** Sales Consultant  
**I want to** create a lead record, log interactions (calls, demos, contracts), and move leads through the sales pipeline  
**So that** I can track my pipeline and identify stalled deals

**Priority:** P1 (Must-have v1)

**Acceptance Criteria:**
- [x] Lead form: prospect name, phone, email, source (referral, walk-in, online), initial interest (class type).
- [x] Interaction log shows: date, type (call/demo/meeting/contract), notes, next follow-up date.
- [x] Pipeline stages: Cold → Demo Scheduled → Demo Done → Interested → Contract Signed → Enrolled (or Dropped).
- [x] Consultant can filter leads by stage, source, and follow-up date.

**Use Cases:**
- **Happy Path:** Consultant receives referral "Tran Thi M" (interested in IELTS prep). Creates lead, logs "Inbound call 2026-05-15, interested in IELTS, follow-up: next week." Schedules demo, logs "Demo done 2026-05-18, student interested, sent contract." Moves to "Contract Signed" stage. When enrollment is created, lead auto-moves to "Enrolled."
- **Failure Scenario:** Consultant creates lead "Pham Van N" but receives no response to follow-ups. After 30 days, system flags: "No interaction for 30 days — mark as dropped?" Consultant updates status to "Dropped" and logs reason: "No response to 3 calls/emails."

---

### US-SC.2 — Sign enrollment contracts and see earned commission
**Status:** completed
**As a** Sales Consultant  
**I want to** create an enrollment contract (student name, class, tuition amount, payment terms) and immediately see earned commission (pending status)  
**So that** I know what I've earned and when payment will trigger

**Priority:** P1 (Must-have v1)

**Acceptance Criteria:**
- [x] Enrollment form: student name, class, tuition amount, payment terms (% due at start, % due by week N), start date, parent info.
- [x] System auto-calculates earned commission (e.g., 12M × 10% = 1.2M) and displays as "Pending" (not yet paid).
- [x] Enrollment is linked to lead; lead auto-moves to "Enrolled."
- [x] Consultant can view commission on dashboard: Earned (total), Pending (awaiting full payment), Paid.

**Use Cases:**
- **Happy Path:** Consultant signs contract for "Tran Van O" (Group English A1, 12M VND, 50% due start, 50% due week 4). System saves enrollment, shows commission earned: 1.2M (pending). Consultant's dashboard updates: Earned total = 1.2M (pending). When accountant logs 6M payment (50%), commission stays pending. When final 6M is logged, status changes to "Paid" and payout is triggered.
- **Failure Scenario:** Consultant enters wrong tuition (120M instead of 12M). System calculates 12M commission (pending). Before contract is finalized, consultant notices error and edits enrollment back to 12M. Commission updates to 1.2M. If contract is already fully paid, system requires chain owner approval to adjust (to prevent commission disputes).

---

### US-SC.3 — Track commission earned, pending, and paid
**Status:** completed
**As a** Sales Consultant  
**I want to** see my monthly commission breakdown: earned (total), pending (awaiting full payment), and paid (payout sent)  
**So that** I understand my earnings and know when payment is coming

**Priority:** P1 (Must-have v1)

**Acceptance Criteria:**
- [x] Commission tracker displays: earned total, pending total, paid total, claw-back total.
- [x] Breakdown by enrollment (enrollment ID, student name, amount earned, status).
- [x] Filter by month/date range.
- [x] "Pending" commission shows reason: "Awaiting full payment — 50% received, 50% outstanding."

**Use Cases:**
- **Happy Path:** Consultant views commission tracker. Shows: Earned 5M (this month), Pending 3.5M (from 2 enrollments awaiting final payment), Paid 1.5M (from 3 enrollments now fully paid). Clicks on pending enrollment, sees: "Enrollment #456 — Student 'Pham Thi P' — Earned 2M, Pending (Full payment expected by 2026-05-20)."
- **Failure Scenario:** Consultant views commission but sees a claw-back. Earned 1M, but now showing 0M with note "Claw-back: Student dropped after 2 sessions (<4 threshold)." Consultant can click reason for details and appeal if they believe it's an error (appeal goes to accountant).

---

### US-SC.4 — Identify students for upsell (private lessons, extra credits)
**Status:** completed
**As a** Sales Consultant  
**I want to** see a list of active students with high attendance and nearing credit depletion  
**So that** I can upsell them to private lessons or extra credit packages

**Priority:** P2 (Should-have v1)

**Acceptance Criteria:**
- [x] Upsell recommendation list shows: student name, current class, attendance % (last 4 weeks), remaining credits, last contact date.
- [x] Filter by: attendance >80%, credits <3 remaining, no private lesson enrollment yet.
- [x] Consultant can click student to view progress and initiate upsell conversation.

**Use Cases:**
- **Happy Path:** Consultant filters for upsell candidates. Sees "Tran Van Q" (Group English A1, 90% attendance, 2 credits left, no private lessons). Clicks name, reviews: "Strong learner, good attendance, likely to book private lessons for exam prep." Sends message: "Hi Q, noticed you have 2 credits left in your plan. Interested in private IELTS lessons?" Student responds positively; consultant creates private lesson enrollment.
- **Failure Scenario:** Consultant filters but sees only 1 student (most have low attendance or plenty of credits). System shows: "No upsell candidates match current filters." Consultant adjusts filters (e.g., attendance >70% instead of 80%) or contacts branch manager about students ready for upsell.

---

### US-SC.5 — Receive claw-back alerts when student drops early
**Status:** completed
**As a** Sales Consultant  
**I want to** be notified immediately when a student I enrolled drops before 4 sessions so I can dispute if it's an error  
**So that** I understand why my commission was reversed and can appeal if warranted

**Priority:** P2 (Should-have v1)

**Acceptance Criteria:**
- [x] When enrollment status changes to "Dropped" and sessions attended < 4, system auto-emails consultant with: enrollment ID, student name, sessions attended, earned commission amount, claw-back explanation.
- [x] Consultant can click "View Details" and see which sessions student attended.
- [x] Consultant can submit appeal with reason (e.g., "Student was present but marked absent — see attendance log").
- [x] Appeal is routed to accountant for review.

**Use Cases:**
- **Happy Path:** Consultant "Tran Van R" signed 12-week enrollment for "Pham Thi S" (earned 1.2M). After 2 attended sessions, student status changes to "Dropped." Consultant receives email: "Enrollment #789 — 2 sessions attended (<4 threshold) — Commission clawed back: 1.2M reversed." Consultant can view attendance log and either accept or appeal.
- **Failure Scenario:** Consultant receives claw-back notice but disagrees. Student attended 4 sessions (on boundary). Consultant clicks "Appeal," submits reason: "Student attended 4 sessions; check attendance log for 2026-05-10." Accountant reviews log, confirms 4 sessions, reverses claw-back decision, and notifies consultant.

---

## 4. Teacher Stories

### US-T.1 — View personal teaching schedule
**Status:** completed
**As a** Teacher  
**I want to** view my assigned classes for the next 4 weeks with location, time, student list, and any schedule changes  
**So that** I can prepare and know where I need to be

**Priority:** P1 (Must-have v1)

**Acceptance Criteria:**
- [x] Schedule view: calendar format showing classes, time, location, student count, room assignment.
- [x] Color-coded: normal classes (blue), substitute coverage (yellow), cancelled (grey).
- [x] Can toggle between week/month view.
- [x] Teacher receives email 48 hours before any schedule change (e.g., room change, substitute assignment, cancelled class).

**Use Cases:**
- **Happy Path:** Teacher logs in, views schedule: "Mon 6–7 PM Group English A1 (Room 101, 12 students), Wed 6–7 PM IELTS Prep (Room 205, 8 students)." On Friday, branch manager moves Wed class to Thu 6–7 PM. System notifies teacher: "Schedule change: IELTS Prep moved from Wed 6–7 PM to Thu 6–7 PM. Room 205. Effective 2026-05-22."
- **Failure Scenario:** Teacher logs in but sees "Schedule is empty." Realizes they were not yet assigned to any classes. Contacts branch manager, who assigns them to Group English A1 (Mon/Wed 6–7 PM). Schedule updates immediately.

---

### US-T.2 — Record attendance and per-session feedback
**Status:** completed
**As a** Teacher  
**I want to** mark student attendance (present/absent/excused) and record a 1–10 score + comment for each session  
**So that** I create an audit trail and parents can see student progress

**Priority:** P1 (Must-have v1)

**Acceptance Criteria:**
- [x] Attendance form (accessed after class or next day): student roster with checkboxes (present/absent/excused); score input (1–10); comment field (255 chars).
- [x] If absent: reason field (illness, personal, other) required for excused; optional for absent.
- [x] Form must be filled within 24 hours of session; system sends reminder if not.
- [x] Once submitted, attendance record is locked (only correctable via audit note from branch manager).
- [x] Parent is notified within 1 hour if child is marked absent.

**Use Cases:**
- **Happy Path:** Teacher finishes Group English A1 class (12 students). Opens attendance form: checks "present" for 11 students, "absent" for 1 (Tran Van T — no reason given). Scores: 10, 9, 9, 8, 8, 8, 7, 7, 6, 9, 8 (avg 8.2). Comments: "Great participation," "Needs more writing practice," etc. Submits. Parent of absent student gets email: "Tran Van T was absent from Group English A1 on 2026-05-20."
- **Failure Scenario:** Teacher forgets to fill attendance for 3 days. System sends reminder: "Complete attendance for 2026-05-18, 05-19, 05-20 classes (3 pending)." Teacher opens form but cannot edit; reason: "Attendance must be recorded within 24 hours. Contact branch manager to request correction."

---

### US-T.3 — Request leave with preferred substitute
**Status:** completed
**As a** Teacher  
**I want to** submit a leave request (date range, reason, preferred substitute) and receive approval status within 24 hours  
**So that** I can plan personal time and know my leave is covered

**Priority:** P1 (Must-have v1)

**Acceptance Criteria:**
- [x] Leave request form: date range, reason (personal, sick, vacation, other), preferred substitute teacher, notes.
- [x] System shows available substitutes (those with no conflicts in requested date range).
- [x] Branch manager sees request and approves/denies within 24 hours (SLA).
- [x] If approved: substitute is assigned to teacher's classes, leave balance is deducted.
- [x] If denied: reason is provided; teacher can submit revised request or escalate.

**Use Cases:**
- **Happy Path:** Teacher "Pham Van U" requests leave (Mon-Fri, next week) for personal travel. Prefers substitute "Tran Thi V." System checks: no conflicts, V is available all 5 days. Branch manager approves in 3 hours. System assigns V to 5 classes, deducts 5 days from U's leave balance. Both teachers are notified.
- **Failure Scenario:** Teacher "Tran Van W" requests leave but misspells preferred substitute name. System shows: "Substitute not found. Select from available list." Teacher corrects (selects "Tran Thi X"). Request is resubmitted and approved as normal.

---

### US-T.4 — View leave balance and history
**Status:** completed
**As a** Teacher  
**I want to** see my remaining leave days/sessions for the current academic year and history of approved/denied requests  
**So that** I can plan ahead and avoid exceeding limits

**Priority:** P2 (Should-have v1)

**Acceptance Criteria:**
- [x] Leave balance page shows: annual allocation (e.g., 15 days), used (YTD), remaining, upcoming approved leaves.
- [x] Breakdown by type: vacation, sick, personal, other.
- [x] History view: past requests with approval date, branch manager name, substitutes assigned.
- [x] If leave is expired (year-end), system shows notification.

**Use Cases:**
- **Happy Path:** Teacher checks balance: "Annual: 15 days, Used: 8 days (2 vacation, 4 sick, 2 personal), Remaining: 7 days." Upcoming: 5 days approved for 2026-06-01 (substitute: Tran Thi Y). Teacher knows they can request 2 more days this year safely.
- **Failure Scenario:** Teacher reviews balance and sees used days = 16 (exceeds annual 15). System shows warning: "Leave balance exceeded. Contact branch manager." Reason: accounting error or missed deduction. Branch manager reviews and corrects.

---

### US-T.5 — View earned commission (if applicable)
**Status:** completed
**As a** Teacher  
**I want to** see my monthly earned commission (if my contract includes commission pay) broken down by enrollment  
**So that** I understand how my bonus is calculated and when payment is coming

**Priority:** P2 (Should-have v1)

**Acceptance Criteria:**
- [x] Commission view (only visible if teacher has commission contract): earned (total), pending, paid.
- [x] Breakdown by enrollment: class name, tuition amount, commission %, amount earned, status.
- [x] Same rules as sales consultant: earned at enrollment, pending until student is fully paid, clawed back if student drops <4 sessions.
- [x] Teacher can see history of clawed-back amounts.

**Use Cases:**
- **Happy Path:** Teacher "Tran Van Z" has commission contract (5% per class). Teaches Group English A1 (12 students, 12M avg tuition = 60M total). Earns 3M (5% × 60M). Sees: "Earned 3M (pending — awaiting full class payment)." When all students are fully paid, status changes to "Paid."
- **Failure Scenario:** Teacher sees claw-back: "Enrollment #456 — Student dropped after 2 sessions — 0.5M clawed back." Teacher disagrees (student attended 4 sessions). Submits appeal to accountant with attendance log proof. Accountant reviews, confirms 4 sessions, reverses claw-back.

---

## 5. Accountant Stories

### US-A.1 — Log student payment transactions
**Status:** completed
**As a** Accountant  
**I want to** add student payment records (student name, enrollment ID, amount, payment method, date) to the revenue ledger  
**So that** the system can track payment status and trigger consultant commissions

**Priority:** P1 (Must-have v1)

**Acceptance Criteria:**
- [x] Payment form: student name/ID, enrollment ID, amount, payment method (cash/bank transfer/e-wallet), date, note (optional).
- [x] System auto-looks up enrollment contract and updates payment status (unpaid → partial → full).
- [x] When status becomes "fully paid," commission for linked consultant is automatically marked "paid" (ready for payout).
- [x] Payment is logged with accountant name, timestamp, and can be locked (cannot be edited after 24 hours without approval).

**Use Cases:**
- **Happy Path:** Accountant logs payment: "Enrollment #123 — Tran Van AA — 6M received (bank transfer) — 2026-05-15." System shows: enrollment contract was 12M (50% due start, 50% due week 4). Status updates to "Partially Paid (50%)." Commission for sales consultant (1.2M) stays "Pending." When second payment of 6M is logged, status becomes "Fully Paid" and commission auto-changes to "Paid."
- **Failure Scenario:** Accountant logs duplicate payment (same enrollment, same amount, same date as 1 week prior). System flags: "This payment matches a record from 2026-05-08. Is this a duplicate?" Accountant confirms it's a duplicate and cancels entry.

---

### US-A.2 — Calculate and verify monthly commissions
**Status:** completed
**As a** Accountant  
**I want to** auto-calculate monthly commission totals for all staff, review the breakdown, and flag discrepancies  
**So that** I ensure accuracy before payout

**Priority:** P1 (Must-have v1)

**Acceptance Criteria:**
- [x] Commission calculator runs monthly: sums all earned commissions minus clawed-back amounts per staff member.
- [x] Breakdown page shows: staff name, role, enrollments contributing, total earned, claw-backs, net due, status (pending approval → approved → paid).
- [x] Accountant can drill into each commission to verify (linked to payment history and student status).
- [x] System highlights discrepancies (e.g., consultant with pending commission for student marked dropped).
- [x] Accountant can approve/reject commission batch; approved batch is sent to chain owner for final payout.

**Use Cases:**
- **Happy Path:** Accountant runs May commission calculation. System shows: Sales Consultant "Pham Van BB" earned 5M from 5 enrollments (all fully paid). No claw-backs. Net due: 5M (status: pending approval). Accountant reviews each enrollment (spot-checks 2 of 5), confirms accuracy, clicks "Approve Batch." Chain owner receives payout request.
- **Failure Scenario:** Commission calculator shows discrepancy: Sales Consultant "Tran Van CC" has 2M earned, but 0.5M clawed back. Accountant clicks flag, sees student "Pham Thi DD" dropped after 3 sessions (claw-back is correct). But another student "Tran Van EE" shows as dropped but actually completed 5 sessions (system error). Accountant corrects student status to "Active"; claw-back is reversed. Net due updates to 2M - 0M = 2M.

---

### US-A.3 — Track student payment status (unpaid → partial → full)
**Status:** completed
**As a** Accountant  
**I want to** view all students and their payment status (unpaid, partially paid, fully paid) with due dates and late flags  
**So that** I can follow up on overdue payments and verify commission triggers

**Priority:** P1 (Must-have v1)

**Acceptance Criteria:**
- [x] Student payment list: student name, enrolled class(es), contract total, amount received, status, due date, days overdue (if applicable).
- [x] Color-coded: green (paid), yellow (partial/due within 7 days), red (overdue).
- [x] Filter by: status (unpaid/partial/full), due date, branch, class.
- [x] Accountant can click student to see payment history and linked consultant.

**Use Cases:**
- **Happy Path:** Accountant views payment tracking list. Sees: "Tran Van FF — Group English A1 (12M) — Received 6M (50%) — Status: Partially Paid — Due: 2026-05-20." Red flag for overdue payment due 2 days ago. Accountant contacts branch manager who confirms reminder was sent to parent. When 6M is received, status auto-updates to "Fully Paid."
- **Failure Scenario:** Accountant searches for student "Pham Thi GG" and sees no payment status. Reason: student is enrolled but no payment has been logged yet (status: unpaid). Accountant contacts branch manager to confirm enrollment and sends payment reminder to parent via system.

---

### US-A.4 — Manage expenses and approval workflow
**Status:** completed
**As a** Accountant  
**I want to** log expenses (teacher salary, rent, utilities, materials) and track approval/payment status  
**So that** I maintain full P&L visibility and comply with chain owner approval thresholds

**Priority:** P1 (Must-have v1)

**Acceptance Criteria:**
- [x] Expense form: date, vendor/description, category (salary/rent/utilities/marketing/other), amount, payment method, receipt/invoice attachment.
- [x] Status workflow: Submitted → Pending Approval (if > threshold) → Approved → Paid.
- [x] If amount > threshold (e.g., 50M), chain owner must approve before payment is released.
- [x] Approved expenses are visible in P&L reports.

**Use Cases:**
- **Happy Path:** Accountant logs rent for Branch A (100M, due 2026-06-01). System flags: "Amount > 50M threshold — requires chain owner approval." Chain owner sees queue, reviews (normal monthly rent), approves. Status changes to "Approved." Accountant pays vendor, marks status "Paid." Expense is included in branch P&L.
- **Failure Scenario:** Accountant logs expense but forgets to attach receipt. System shows: "Receipt required for expenses > 10M." Accountant uploads receipt. Expense is accepted.

---

### US-A.5 — Export Misa-compatible revenue and commission data
**Status:** completed
**As a** Accountant  
**I want to** export revenue transactions, commission payouts, and expenses to a Misa-compatible CSV format  
**So that** I can import data directly into Misa without manual reformatting

**Priority:** P1 (Must-have v1)

**Acceptance Criteria:**
- [x] Export form: select date range, branch(es), transaction types (revenue/expenses/commission).
- [x] CSV output: columns = date, account_code, description, debit, credit.
- [x] Account codes are configurable (set by chain owner or accountant once per branch).
- [x] File is named: `misa_export_{branch}_{YYYY-MM}.csv`
- [x] Export can be downloaded or emailed.
- [x] System validates CSV before export (no missing fields, correct format).

**Use Cases:**
- **Happy Path:** Accountant prepares May close-out. Opens Misa Export, selects: date range (May 1–31), branch (Branch A), types (revenue + expenses). System generates CSV with rows: "2026-05-15, 1000, Student tuition — Tran Van A, 0, 12000000" / "2026-05-20, 1200, Teacher salary — Pham Van B, 1500000, 0" / etc. File is labeled `misa_export_branch_a_2026-05.csv`. Accountant downloads and opens in Misa, imports successfully.
- **Failure Scenario:** Accountant tries to export but gets error: "Account code not configured for Branch A. Contact branch manager." Chain owner sets up codes once; next export succeeds.

---

### US-A.6 — Generate VAT and tax reports
**Status:** completed
**As a** Accountant  
**I want to** produce VAT reports summarizing taxable revenue and expenses by month/quarter  
**So that** I can submit reports to Vietnam's tax authority accurately

**Priority:** P2 (Should-have v1)

**Acceptance Criteria:**
- [x] VAT report form: select month/quarter, branch(es).
- [x] Report shows: taxable revenue (group + private classes), VAT amount (10%, Vietnamese standard), non-taxable items (make-up credits, refunds), expenses by category.
- [x] Export to PDF or CSV for government submission.
- [x] System flags any transactions missing VAT classification.

**Use Cases:**
- **Happy Path:** Accountant generates Q2 VAT report for all branches. System calculates: taxable revenue 500M (10% VAT = 50M), expenses 150M (non-taxable). Report shows breakdown by month. Accountant exports PDF and submits to tax authority.
- **Failure Scenario:** Report shows: 10 transactions missing VAT classification. System highlights them, asks accountant to classify (taxable/exempt). Accountant reviews, classifies correctly. Report is regenerated and ready for submission.

---

## 6. Parent Stories

### US-P.1 — View child's attendance record and progress
**Status:** completed
**As a** Parent  
**I want to** log into parent portal and see my child's attendance (present/absent/excused) and per-session scores with teacher comments  
**So that** I can monitor progress and understand areas for improvement

**Priority:** P1 (Must-have v1)

**Acceptance Criteria:**
- [x] Parent login: email + one-time code (no password to manage).
- [x] Dashboard shows: child name, enrollment(s), attendance % (by class and overall), recent scores (last 5 sessions), teacher comments.
- [x] Attendance log: each session with date, class, status (present/absent/excused), score (1–10), comment (if any).
- [x] Can filter by class and date range.
- [x] Attendance % is color-coded: green (>85%), yellow (70–85%), red (<70%).

**Use Cases:**
- **Happy Path:** Parent logs in with email + code. Sees child "Tran Van HH" in Group English A1. Attendance: 90% (9/10 sessions). Last 5 scores: 9, 8, 8, 9, 10 (avg 8.8). Teacher comments: "Great participation, homework quality improving." Parent is satisfied with progress.
- **Failure Scenario:** Parent logs in but child record shows only 1 attendance entry (last week). Reason: teacher hasn't recorded attendance for this week's class yet. Portal shows: "Attendance for 2026-05-20 pending (within 24-hour window)." Parent waits or contacts teacher.

---

### US-P.2 — View tuition balance and payment terms
**Status:** completed
**As a** Parent  
**I want to** see how much tuition is due, payment terms (e.g., 50% now, 50% by week 4), and due dates  
**So that** I can manage payments and avoid late fees

**Priority:** P1 (Must-have v1)

**Acceptance Criteria:**
- [x] Balance section shows: total tuition, amount paid, outstanding balance, due date(s).
- [x] Payment terms are explicitly listed (e.g., "50% due 2026-05-01, 50% due 2026-05-20").
- [x] Color-coded: green (paid), yellow (due within 7 days), red (overdue).
- [x] Non-refundable notice is prominently displayed: "Tuition is non-refundable. Make-up sessions deduct available credits."

**Use Cases:**
- **Happy Path:** Parent views balance: "Group English A1 — Total: 12M VND. Paid: 6M (2026-05-01). Outstanding: 6M. Due: 2026-05-20." Red flag shows due date is today. Parent clicks "Pay Now" and makes payment.
- **Failure Scenario:** Parent views balance and sees: "Outstanding: 6M. Due: 2026-05-15 (5 days overdue)." Red flag is prominent. Parent sees message: "Payment overdue. Contact branch manager if there are concerns." Parent makes urgent payment or contacts manager about extension.

---

### US-P.3 — Request make-up session for missed class
**Status:** completed
**As a** Parent  
**I want to** request a make-up session for a class my child missed and receive approval/denial within 24 hours  
**So that** my child can make up the session and not fall behind

**Priority:** P1 (Must-have v1)

**Acceptance Criteria:**
- [x] Make-up request form: missed session date, reason, preferred dates/times (pulled from available slots).
- [x] System checks: child has remaining credits, requested slot has capacity.
- [x] Branch manager approves/denies within 24 hours; decision is emailed to parent.
- [x] If approved: 1 credit is deducted, child is added to new session roster, calendar is updated.
- [x] If denied: reason is provided (no credits, no available slots, policy reason).

**Use Cases:**
- **Happy Path:** Child "Pham Thi II" missed Wed class (illness). Parent clicks "Request Make-up," selects missed session, enters reason: "Illness." System shows available slots (Thu 6 PM, Fri 4 PM, both have capacity). Parent selects Thu 6 PM. Branch manager reviews and approves within 4 hours. Parent receives email: "Make-up approved for Thu 6–7 PM. 1 credit deducted (remaining: 7 credits)." Calendar updates automatically.
- **Failure Scenario:** Parent requests make-up but child has 0 credits remaining. System shows: "Insufficient credits. Your child has 0 remaining credits for make-ups. Contact branch manager to purchase extra credits." Parent can request override (if policy allows) or buy additional credits.

---

### US-P.4 — View upcoming classes and schedule
**Status:** completed
**As a** Parent  
**I want to** see my child's upcoming classes for the next 4 weeks with time, location, and any changes  
**So that** I can plan transportation and ensure my child doesn't miss class

**Priority:** P1 (Must-have v1)

**Acceptance Criteria:**
- [x] Schedule view: calendar format showing next 4 weeks of classes (date, time, class name, location, teacher).
- [x] Schedule changes are pushed as notifications (email/portal message) 48 hours in advance.
- [x] Parent can mark child as "will attend" or "cannot attend" (triggers make-up request workflow).
- [x] Can toggle between list/calendar view.

**Use Cases:**
- **Happy Path:** Parent views schedule for child "Tran Van JJ." Shows: Mon 6–7 PM (Group English A1, Room 101), Wed 6–7 PM (Room 101), Fri 4–5 PM (Room 205). Parent notes and plans. If branch manager moves Wed class to Thu, parent is notified 48 hours in advance.
- **Failure Scenario:** Parent views schedule but sees no classes listed. Reason: child has no enrollment yet, or enrollment hasn't started. Portal shows: "No classes scheduled. Enroll in a class to see schedule."

---

### US-P.5 — Click Zalo link to chat with teacher
**Status:** completed
**As a** Parent  
**I want to** click a link in the portal to open Zalo and message my child's teacher  
**So that** I can ask about progress or raise concerns without formal email

**Priority:** P2 (Should-have v1)

**Acceptance Criteria:**
- [x] Zalo link is visible on portal (V1: manual link; V2: embedded live chat).
- [x] Link opens Zalo app/web and starts conversation with teacher's Zalo OA.
- [x] Clicking link does not require additional setup (teacher's Zalo ID is pre-configured).
- [x] Teacher receives parent message in their Zalo OA inbox.

**Use Cases:**
- **Happy Path:** Parent views portal, clicks "Chat with Teacher" link. Zalo opens automatically with teacher "Pham Van KK's" official account. Parent writes: "Hi, my child missed last week's class due to illness. Can we schedule a make-up?" Teacher responds: "Yes, suggest Thu 6 PM. I'll check with branch manager."
- **Failure Scenario:** Parent clicks Zalo link but Zalo app is not installed. System shows: "Download Zalo to chat with teacher" with link to Zalo app store. Once installed, clicking link again works.

---

### US-P.6 — Initiate payment via e-wallet or bank transfer
**Status:** completed
**As a** Parent  
**I want to** click "Pay Now" in the portal and generate a payment link (e-wallet, bank transfer) or see payment instructions  
**So that** I can pay tuition quickly without calling the center

**Priority:** P2 (Should-have v1)

**Acceptance Criteria:**
- [x] "Pay Now" button on balance section generates a payment option page (e-wallet link, bank transfer QR code, manual instructions).
- [x] Payment option includes amount owed, due date, and enrollment ID for reference.
- [x] Payment link is valid for 30 days.
- [x] Once payment is made, accountant logs it and status updates automatically within 1 hour.

**Use Cases:**
- **Happy Path:** Parent sees outstanding 6M VND. Clicks "Pay Now." System generates options: (1) Momo e-wallet link, (2) Bank transfer QR (VietcomBank, amount 6M, reference: enrollment #123), (3) Manual instructions (ATM transfer, account info). Parent chooses Momo, clicks link, pays 6M, receives confirmation. Accountant verifies payment within 30 min and logs it. Portal updates: status "Fully Paid."
- **Failure Scenario:** Parent clicks "Pay Now" but system shows error: "Payment link unavailable. Contact branch manager for payment instructions." Reason: payment provider is not configured. Parent contacts manager, pays manually, manager logs it.

---

## 7. Student (16+) Stories

### US-ST.1 — View personal attendance and progress dashboard
**Status:** completed
**As a** Student (16+)  
**I want to** log into my portal and see my attendance %, recent scores with teacher feedback, and progress trend  
**So that** I can track my learning and identify areas to improve

**Priority:** P1 (Must-have v1)

**Acceptance Criteria:**
- [x] Student login: email + one-time code (parent-free, no password).
- [x] Dashboard shows: enrollment(s), attendance % (by class and overall), recent 5 scores (1–10) with avg, teacher comments, trend indicator (improving/stable/declining).
- [x] Attendance breakdown: present, absent, excused by class.
- [x] Can filter by class and date range.

**Use Cases:**
- **Happy Path:** Student "Tran Van LL" (17) logs in. Sees: Group English A1, attendance 92% (10/11 sessions). Recent scores: 8, 9, 8, 10, 9 (avg 8.8). Trend: improving. Teacher comment: "Excellent effort, keep it up!" Student is motivated by progress visibility.
- **Failure Scenario:** Student logs in but sees no classes. Reason: parent enrolled student but hasn't linked student email to enrollment yet. Portal shows: "No classes assigned. Contact parent or branch manager to activate account."

---

### US-ST.2 — Check remaining credits and buy extra credits
**Status:** completed
**As a** Student (16+)  
**I want to** view my remaining credits and see price to buy extra credits for private lessons or make-ups  
**So that** I can manage my credit balance proactively

**Priority:** P1 (Must-have v1)

**Acceptance Criteria:**
- [x] Credit balance section shows: total credits available, remaining credits, credit expiry date (if applicable).
- [x] Price list displayed: 1 credit = X VND, 5-credit pack = Y VND (with discount).
- [x] Student can click "Buy Credits" to purchase.
- [x] Purchase is logged in accounting system.

**Use Cases:**
- **Happy Path:** Student checks credits: "Remaining: 3 credits." Price list shows: "1 credit = 200K VND, 5-credit pack = 850K VND (5% savings)." Student buys 5-credit pack for 850K. Balance updates to 8 credits. Payment is logged.
- **Failure Scenario:** Student tries to buy credits but system shows: "Payment link unavailable. Try again later." Reason: payment provider offline. Student waits or contacts branch manager to process purchase manually.

---

### US-ST.3 — Request make-up session autonomously
**Status:** completed
**As a** Student (16+)  
**I want to** request a make-up session for a missed class without involving parent  
**So that** I can manage my learning schedule independently

**Priority:** P1 (Must-have v1)

**Acceptance Criteria:**
- [x] Make-up request form accessible from "Schedule" or "Credits" section.
- [x] Same logic as parent make-up: shows available slots, checks credits, sends to branch manager for approval.
- [x] System checks: student has ≥1 credit, requested slot has capacity.
- [x] Branch manager approves/denies; student is notified.

**Use Cases:**
- **Happy Path:** Student "Pham Thi MM" missed Wed class (overslept). Logs in, clicks "Request Make-up." System shows available slots: Thu 6 PM, Fri 4 PM. Student selects Thu 6 PM, submits. Branch manager approves within 4 hours. Student receives notification: "Make-up approved for Thu 6–7 PM. 1 credit deducted (remaining: 2)."
- **Failure Scenario:** Student requests make-up but has 0 credits. System shows: "Insufficient credits. Buy extra credits to request make-up." Student buys 5-credit pack, then submits make-up request, which is approved.

---

### US-ST.4 — View upcoming schedule for next 4 weeks
**Status:** completed
**As a** Student (16+)  
**I want to** see my schedule for the next 4 weeks to plan my time  
**So that** I can attend all classes on time

**Priority:** P1 (Must-have v1)

**Acceptance Criteria:**
- [x] Schedule view: next 4 weeks, each class with date, time, location, teacher, class name.
- [x] Student can mark attendance intent: "Will Attend" or "Cannot Attend" (triggers make-up request).
- [x] Schedule notifications: if schedule changes (room, time), student is notified 48 hours in advance.
- [x] Calendar and list view toggles.

**Use Cases:**
- **Happy Path:** Student views schedule: Group English A1 (Mon 6–7 PM), IELTS Prep (Thu 6–7 PM) for next 4 weeks. Student marks "Cannot Attend" on Fri Jun 1. System prompts: "Request make-up session?" Student confirms. Make-up request is submitted (same workflow as parent).
- **Failure Scenario:** Student views schedule but next Thu is marked as "TBD — Schedule pending confirmation." Reason: teacher leave approval is still pending. Portal shows: "Schedule may change if teacher leave request is approved."

---

### US-ST.5 — Book private lesson and pay via credits or cash
**Status:** completed
**As a** Student (16+)  
**I want to** view available private lesson teachers and time slots, book a lesson, and pay using credits or cash  
**So that** I can get 1-on-1 instruction without parent involvement

**Priority:** P2 (Should-have v1)

**Acceptance Criteria:**
- [x] Private lesson booking page: teacher list, availability (next 4 weeks), price (per lesson), student can select time.
- [x] Payment option: use 1 credit (if available) or pay cash (generate payment link).
- [x] Booking is confirmed; teacher is notified.
- [x] Lesson is added to student's schedule.

**Use Cases:**
- **Happy Path:** Student views private lessons: "Pham Van NN — IELTS specialist — Available Mon/Wed 7–8 PM — 500K/lesson." Student has 5 credits (= 1 credit each). Books Mon 7–8 PM, pays with 1 credit. Balance updates to 4 credits. Lesson is added to calendar. Teacher receives booking confirmation.
- **Failure Scenario:** Student tries to book but all available slots are full. System shows: "No slots available. Check back tomorrow or contact teacher." Student can request to be added to waitlist (if feature exists) or look for different teacher.

---

### US-ST.6 — View teacher feedback and progress insights
**Status:** completed
**As a** Student (16+)  
**I want to** see teacher comments on my performance, progress trends, and specific areas to work on  
**So that** I can focus my study and improve faster

**Priority:** P2 (Should-have v1)

**Acceptance Criteria:**
- [x] Progress insights page: recent teacher comments (last 5 sessions), sentiment tags (e.g., "Good listening," "Needs more writing practice," "Excellent participation").
- [x] Attendance trend (last 8 weeks, chart).
- [x] Score trend (last 8 weeks, chart).
- [x] AI summary (optional, V2): "You've improved listening skills but should focus on writing."

**Use Cases:**
- **Happy Path:** Student views progress: Recent scores 8, 9, 8, 10, 9 (trend: stable-improving). Teacher comments: "Great participation," "Writing is getting clearer," "Keep practicing speaking fluency." Sentiment tags: +Good listening, +Participation, -Writing skills. Student sees clear areas to work on and is motivated by progress.
- **Failure Scenario:** Student views progress but sees only 1 session recorded (teacher hasn't filled feedback yet). Portal shows: "Feedback pending for 2026-05-20 class. Check back tomorrow."

---

## Summary Table

| Story ID | Role | Title | Priority | Acceptance Criteria Count | Use Cases |
|----------|------|-------|----------|--------------------------|-----------|
| US-CO.1 | Chain Owner | View revenue dashboard | P1 | 4 | Happy + Failure |
| US-CO.2 | Chain Owner | Configure commissions | P1 | 4 | Happy + Failure |
| US-CO.3 | Chain Owner | Monitor teacher leave | P2 | 3 | Happy + Failure |
| US-CO.4 | Chain Owner | Approve expenses | P2 | 4 | Happy + Failure |
| US-CO.5 | Chain Owner | Open new branch | P1 | 4 | Happy + Failure |
| US-BM.1 | Branch Manager | Create & assign classes | P1 | 5 | Happy + Failure |
| US-BM.2 | Branch Manager | Approve make-up requests | P1 | 4 | Happy + Failure |
| US-BM.3 | Branch Manager | Approve leave requests | P1 | 4 | Happy + Failure |
| US-BM.4 | Branch Manager | View student status | P1 | 4 | Happy + Failure |
| US-BM.5 | Branch Manager | Export daily close | P1 | 4 | Happy + Failure |
| US-SC.1 | Sales Consultant | Create leads | P1 | 4 | Happy + Failure |
| US-SC.2 | Sales Consultant | Sign contracts | P1 | 4 | Happy + Failure |
| US-SC.3 | Sales Consultant | Track commission | P1 | 4 | Happy + Failure |
| US-SC.4 | Sales Consultant | Upsell candidates | P2 | 3 | Happy + Failure |
| US-SC.5 | Sales Consultant | Claw-back alerts | P2 | 3 | Happy + Failure |
| US-T.1 | Teacher | View schedule | P1 | 4 | Happy + Failure |
| US-T.2 | Teacher | Record attendance | P1 | 5 | Happy + Failure |
| US-T.3 | Teacher | Request leave | P1 | 4 | Happy + Failure |
| US-T.4 | Teacher | View leave balance | P2 | 3 | Happy + Failure |
| US-T.5 | Teacher | View commission | P2 | 3 | Happy + Failure |
| US-A.1 | Accountant | Log payments | P1 | 4 | Happy + Failure |
| US-A.2 | Accountant | Calculate commission | P1 | 4 | Happy + Failure |
| US-A.3 | Accountant | Track payment status | P1 | 3 | Happy + Failure |
| US-A.4 | Accountant | Manage expenses | P1 | 4 | Happy + Failure |
| US-A.5 | Accountant | Export Misa CSV | P1 | 4 | Happy + Failure |
| US-A.6 | Accountant | VAT reports | P2 | 3 | Happy + Failure |
| US-P.1 | Parent | View attendance | P1 | 5 | Happy + Failure |
| US-P.2 | Parent | View balance | P1 | 4 | Happy + Failure |
| US-P.3 | Parent | Request make-up | P1 | 4 | Happy + Failure |
| US-P.4 | Parent | View schedule | P1 | 4 | Happy + Failure |
| US-P.5 | Parent | Chat via Zalo | P2 | 3 | Happy + Failure |
| US-P.6 | Parent | Pay online | P2 | 4 | Happy + Failure |
| US-ST.1 | Student (16+) | View progress | P1 | 4 | Happy + Failure |
| US-ST.2 | Student (16+) | Check credits | P1 | 3 | Happy + Failure |
| US-ST.3 | Student (16+) | Request make-up | P1 | 4 | Happy + Failure |
| US-ST.4 | Student (16+) | View schedule | P1 | 4 | Happy + Failure |
| US-ST.5 | Student (16+) | Book private lesson | P2 | 3 | Happy + Failure |
| US-ST.6 | Student (16+) | View insights | P2 | 3 | Happy + Failure |

**Total Stories:** 38 (exceeds 21-story minimum; 5–6 per role)  
**Total Use Cases:** 38 Happy Path + 38 Failure Scenario = 76 scenarios

---

## Document History

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 1.0 | 2026-05-19 | doc-writer | Initial user stories & use cases for 7 roles; 38 stories with full acceptance criteria and use cases. |

---

**End of User Stories & Use Cases v1.0**
