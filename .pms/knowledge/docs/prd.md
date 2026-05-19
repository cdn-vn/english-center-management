# Product Requirements Document: EduFlow
**Version:** 1.0  
**Status:** Discovery Phase  
**Last Updated:** 2026-05-19  
**Owner:** harrynggg (Harry)  
**Repository:** [harrynggg/english-center-management](https://github.com/harrynggg/english-center-management)

---

## 1. Executive Summary

**EduFlow** is a multi-branch English center chain management SaaS designed specifically for Vietnamese English centers operating 3–15 branches. EduFlow solves the coordination problem for growing English education chains: each branch maintains independent class schedules, student rosters, and revenue streams while sharing brand identity, curriculum standards, and consolidated financial reporting.

Unlike generic school management systems, EduFlow bakes in Vietnam-specific business practices (non-refundable tuition, sales commission claw-back rules, make-up credit mechanics) and integrates with tools Vietnamese accountants already use (Misa/Bravo format exports, Zalo OA messaging).

**Target Launch:** v1 covers core operations across all 7 roles. Live Zalo OA and Misa API integrations are explicitly deferred to v2.

---

## 2. Problem Statement

**Current Pain Points:**

Vietnamese English center chains operating multiple branches face fragmentation:

- **No unified view**: Each branch uses spreadsheets, WhatsApp groups, or fragmented tools; chain leadership has no real-time visibility into per-branch revenue, class occupancy, or teacher utilization.
- **Manual reconciliation**: Commission calculations happen monthly in Excel; sales staff wait weeks for payments because accountants can't track when students became "paid in full."
- **Lost students**: No automatic tracking of student drop-out patterns or make-up session credits; parents don't know their balance or child's attendance record without calling.
- **Teacher chaos**: Teachers manage schedules via paper or Zalo; no standardized process for leave requests, substitutes, or per-session feedback.
- **Accounting nightmare**: Revenue consolidation across branches requires manual entry into Misa; VAT and commission reconciliation is error-prone.
- **Parent darkness**: Parents receive ad-hoc messages via Zalo; no single place to see tuition balance, attendance, or upcoming classes.

**Who Suffers Most:**

1. **Chain Owners** — Can't make data-driven decisions about branch profitability or resource allocation.
2. **Branch Managers** — Spend 8+ hours/week on manual scheduling and staff coordination.
3. **Sales Consultants** — Lose commissions due to unclear payment rules and delayed full-payment tracking.
4. **Accountants** — Spend 4+ days/month reconciling sales data and exporting to Misa.

---

## 3. Product Vision

**Vision Statement:**  
EduFlow unifies English education chain operations in one platform, enabling chain leadership to scale profitably while teachers and parents experience seamless, transparent communication.

**Guiding Principles:**

- **VN-First Design**: Business rules (non-refundable tuition, commission claw-back, make-up credits) are baked in, not bolted on.
- **Role Clarity**: Each of the 7 roles sees only what they need to do their job; no permission confusion.
- **Audit Trail**: Every financial transaction (payment, commission, credit deduction) is logged for compliance and accountability.
- **Mobile-Light**: Parents use Zalo OA; teachers use web. Mobile app deferred to v2+.
- **Integration Ready**: Data exports to Misa-compatible formats; live API integrations come later.

---

## 4. User Roles, Goals & Pain Points

### 4.1 Chain Owner (Super Admin)

**Goal:** Oversee P&L across all branches, make portfolio decisions, and enforce brand/curriculum standards.

**Primary Responsibilities:**
- View consolidated revenue by branch and product (group classes, private lessons, add-on credits).
- Monitor teacher utilization and branch profitability metrics.
- Set and update commission rules (% of tuition, claw-back thresholds).
- Open and close branch operations.
- Review exception reports (teachers with excess leaves, students with > 2 missed classes).
- Approve high-value expense transactions flagged by accountant.

**Pain Points:**
- Currently has no real-time dashboard; relies on monthly reports compiled from branch files.
- Can't correlate teacher turnover with branch revenue drop.
- Commission rules change yearly but are hard-coded in multiple Excel sheets; enforcement is inconsistent.

**Key Features:**
- **Unified Dashboard**: Real-time revenue by branch, class occupancy %, teacher headcount.
- **Commission Rules Manager**: Define % of tuition for each role (teacher, sales consultant, branch manager commission).
- **Exception Reports**: Flag branches with declining revenue, high teacher leave, or anomalous student dropouts.
- **Branch Lifecycle**: Create new branches, assign default settings (class schedule template, teacher pool, curriculum).
- **Consolidated P&L**: Monthly report with per-branch cost center and revenue stream breakdown.

**Success Metrics:**
- Dashboard reflects true state within 24 hours (no manual refresh needed).
- Commission disputes resolve in 1 business day (system shows payment reasoning).
- New branch onboarding takes < 1 week (vs. 3 weeks in spreadsheets).

---

### 4.2 Branch Manager

**Goal:** Operate own branch efficiently — schedule classes, manage staff, close daily revenue, and resolve student/teacher issues.

**Primary Responsibilities:**
- Assign teachers to classes and time slots.
- Approve or deny student make-up session requests (deduct credits).
- Approve teacher leave requests; find and assign substitutes.
- View branch-level revenue and enrollment metrics.
- Resolve disputes (student claims they attended but marked absent; teacher disputes attendance record).
- Export daily revenue close-out for accountant reconciliation.

**Pain Points:**
- Manual scheduling in spreadsheets; conflicts with teacher availability happen weekly and require rework.
- No visibility into teacher leave approval process; scrambling for substitutes is chaotic.
- Can't quickly answer "Is this student paid in full?" or "What's their credit balance?"
- Make-up session requests pile up; no audit trail of who approved what.

**Key Features:**
- **Class Schedule Board**: Drag-and-drop teacher assignment; color-coded conflicts and teacher availability overlays.
- **Make-up Request Workflow**: Student/parent requests make-up → system checks credits → manager approves or denies with reason.
- **Teacher Leave Management**: Request form with substitute finder; manager approves; system blocks conflicting classes.
- **Branch Dashboard**: Real-time enrollment, revenue, teacher utilization, student attendance rate by class.
- **Student Lookup**: Search by name/ID; view paid balance, remaining credits, attendance record, next class date.
- **Daily Close**: Tally cash/online payments, export summary for accountant.

**Success Metrics:**
- Scheduling conflicts reduced by 80% (vs. manual sheets).
- Teacher leave requests resolved in < 24 hours (clear approval workflow).
- Make-up sessions tracked 100% (no lost requests).

---

### 4.3 Sales Consultant

**Goal:** Build enrollment pipeline and close student contracts; track commission earned and received.

**Primary Responsibilities:**
- Create and manage sales leads (cold prospects → demo → contracted student).
- Sign enrollment contracts (document tuition amount, payment terms, start date).
- View personal commission earned (% of tuition amount) and payment status (pending → paid).
- Escalate disputes if student marked as "dropped" before 4 sessions (potential claw-back).
- Upsell add-on services (private lessons, extra credits).

**Pain Points:**
- No lead pipeline tracking; relies on WhatsApp follow-ups.
- Doesn't know when a student becomes "fully paid" (determines when commission is unlocked); waits weeks for accountant to tell them.
- Commission claw-back rules are unclear; disputes arise when students are marked dropped.
- Can't see which students are ready to upsell (had good attendance, nearly out of credits).

**Key Features:**
- **Lead Pipeline**: Create lead → log interactions (call, demo, contract signed) → move through stages.
- **Contract Manager**: Define tuition, payment terms (e.g., 50% upfront, 50% by week 4), lock in start date.
- **Commission Tracker**: Display personal earned commission (pending vs. paid); show when "fully paid" status triggers payment.
- **Upsell Recommendations**: Flag students nearing credit depletion or with high attendance (good fit for private lessons).
- **Claw-back Notice**: Alert if a student they signed is marked dropped before 4 sessions (explains why commission was reversed).

**Success Metrics:**
- Lead-to-enrollment conversion tracked; no lost leads.
- Commission clarity: consultants know reason for every earned/clawed-back amount within 24 hours.
- Monthly commission accuracy: 99% (no payment disputes).

---

### 4.4 Teacher

**Goal:** Manage own teaching schedule, record attendance/feedback, and request leave with confidence.

**Primary Responsibilities:**
- View assigned classes and schedule.
- Record student attendance + per-session feedback/score (1–10 scale).
- Request leave with preferred substitute teacher; receive approval status.
- View personal leave balance (days/sessions remaining).
- Chat with parents (via Zalo OA) to address attendance or progress concerns.
- View earned commission if applicable (for teacher commission rate).

**Pain Points:**
- Scheduling is chaotic (often learns about changes via WhatsApp).
- No standardized feedback format; parents don't know if attendance record is accurate.
- Leave requests go unanswered; doesn't know if absence is covered.
- Can't proactively chat with parents about a struggling student; must wait for parent to message.
- Commission tracking is opaque.

**Key Features:**
- **Schedule View**: Personal calendar with assigned classes, time, location, student roster.
- **Attendance & Feedback Form**: Mark student present/absent; record 1–10 score and comment per session.
- **Leave Request Form**: Select date range, preferred substitute (with availability check), submit; receive approval/denial in 24 hours.
- **Leave Balance**: Display remaining leave days/sessions for current academic year.
- **Parent Chat** (V2 integration with Zalo OA; V1 manual outreach via link): Template for common messages (congratulations on progress, attend next class, etc.).
- **Commission View**: If applicable, display monthly earned commission (pending vs. paid).

**Success Metrics:**
- 100% of sessions recorded with attendance and feedback within 24 hours.
- Leave requests resolved in 24 hours (no ambiguity about approval).
- No schedule change surprises (teachers notified 48 hours in advance).

---

### 4.5 Accountant

**Goal:** Reconcile revenue across branches, track expenses, calculate commissions, and produce Misa-compatible reports.

**Primary Responsibilities:**
- Log revenue transactions (cash/online payments, class cancellations, credit refunds).
- Log expense transactions (teacher salary, rent, utilities, materials).
- Reconcile branch revenue (bank deposits) with system records.
- Calculate monthly commission for teachers and sales consultants (per configured rules).
- Track student payment status (unpaid → partially paid → fully paid) to unlock consultant commissions.
- Generate VAT and expense reports.
- Export revenue and commission data to Misa-compatible CSV format.
- Flag discrepancies (system says student is paid; bank shows no deposit).

**Pain Points:**
- Manually enters branch data into Misa each month (3–4 hours/month per branch).
- Commission calculation is error-prone; rules are embedded in Excel formulas.
- Payment status tracking is ad-hoc; consultants claim payment before student is fully paid.
- No audit trail for discrepancies; disputes with branch managers take days to resolve.
- Expense reconciliation is manual; no way to tie an invoice to a transaction in the system.

**Key Features:**
- **Revenue Ledger**: Add payment transactions (student name, amount, payment method, date); system flags as "partially paid" or "fully paid" based on enrollment contract.
- **Commission Calculator**: System auto-calculates based on configured rules; shows breakdown (who earned what, claw-back deductions).
- **Commission Reconciliation**: Verify total commission to be paid; flag discrepancies with proof.
- **Expense Tracker**: Log invoices, categorize (salary, rent, materials, etc.), track payment status.
- **Payment Status Tracker**: List all students; show their payment status (unpaid, partial, full); trigger consultant commission only when "fully paid."
- **Misa Export**: Export revenue by branch/account code in Misa-compatible CSV format (columns: date, account code, description, debit, credit).
- **VAT Report**: Summarize taxable revenue and expenses by quarter/month; ready for government submission.
- **Reconciliation Report**: Flag transactions in system not yet matched to bank deposits; help identify missing entries.

**Success Metrics:**
- Commission accuracy: 99.5% (no more than 1 dispute per 200 transactions).
- Misa export ready in < 2 hours (vs. 4+ hours manual entry).
- Payment status disputes resolve in 24 hours (audit trail is clear).

---

### 4.6 Parent

**Goal:** Monitor child's progress (attendance, scores, upcoming classes) and manage tuition payments.

**Primary Responsibilities:**
- View child's attendance record (classes attended vs. scheduled).
- View child's session scores and teacher feedback.
- View upcoming classes and schedule.
- Check tuition balance and payment due dates.
- Initiate one-on-one chat with teacher (via Zalo OA) about progress or concerns.

**Pain Points:**
- Currently receives ad-hoc messages via Zalo; no single source of truth for attendance or balance.
- Doesn't know if a missed class was marked as absence or excused.
- Tuition balance is opaque; dunning messages are unclear (how much is owed? when is it due?).
- Can't easily request make-up class; must call or message and wait for response.
- No feedback on child's progress beyond "doing well" — no detailed scores or suggestions.

**Key Features:**
- **Child Progress Portal** (Login via parent email + code): Attendance record (present/absent/excused), per-session scores (1–10) and teacher comment, next 4 weeks of classes.
- **Tuition Balance**: Display paid amount, outstanding balance, due date, payment terms (e.g., "50% due by start, 50% by week 4").
- **Make-up Request** (if student is forfeiting a class): Student or parent clicks "Request Make-up" → system checks available credits and slots → branch manager approves/denies.
- **Zalo OA Chat Link** (V1): Parent clicks link in portal; connects to teacher via existing Zalo OA. V2 will embed live chat in portal.
- **Payment Link**: Click "Pay Now" → generate payment link (e-wallet, bank transfer) or show payment instructions.
- **Non-Refundable Terms Notice**: Clearly display on portal: "Tuition is non-refundable unless student is dropped within 4 sessions" (specific policy per enrollment contract).

**Success Metrics:**
- 90% parent satisfaction (portal is easier than WhatsApp spam).
- 50% reduction in "Is my child paid up?" inquiries (balance is visible).
- 100% of make-up requests logged (no lost requests).

---

### 4.7 Student (16+)

**Goal:** Track own progress, view schedule, and book extra private lessons or credits.

**Primary Responsibilities:**
- View own attendance record and per-session scores.
- View upcoming classes in next 4 weeks.
- Check remaining credits (for private lessons or make-up sessions).
- Request make-up class if absent.
- Buy additional credits or book private lesson slot.

**Pain Points:**
- Has no way to check progress or schedule without asking parent or calling center.
- Doesn't know how many credits are left or when to buy more.
- Make-up class requests go through parent; no autonomy.
- No way to see what teachers think of their progress (feedback is hidden).

**Key Features:**
- **Progress Dashboard**: Attendance (past 8 weeks), per-session scores, teacher comments, overall progress trend.
- **Schedule View**: Upcoming 4 weeks of classes; mark as "will attend" or "cannot attend" (triggers make-up request).
- **Credit Balance**: Display remaining credits; show prices to buy more (e.g., "1 credit = 200 KVD").
- **Private Lesson Booking**: View available teachers and time slots; book and pay (or use credits to offset).
- **Make-up Request**: Request new date/time for missed class (deducts 1 credit).
- **Progress Insights**: Simple trend (attendance %, score trend, teacher feedback tags like "Good listening" or "Needs more writing practice").

**Success Metrics:**
- Students proactively book 20% of private lessons (vs. parent-mediated today).
- 80% student satisfaction (can manage own progress without parent help).

---

## 5. Core Feature Set by Module

### 5.1 Organization & Branch Management

**Included in V1:**

- Chain-wide organization setup (multiple branches, independent schedules and staffing).
- Branch lifecycle: create, activate, deactivate, set branch defaults (schedule templates, teacher pool, class templates).
- Curriculum and class type templates (Group English, IELTS prep, Private lesson, etc.).
- Staff roster per branch (teachers, sales consultants, managers, accountant views).
- Role assignment: define which staff have which permissions per branch.

**Deferred to V2+:**
- Multi-level hierarchy (region → branch → sub-branch).
- Bulk staff import/export.

---

### 5.2 Class & Schedule Management

**Included in V1:**

- Class creation: Define class (name, teacher, curriculum, start/end date, schedule pattern, capacity, tuition price).
- Drag-and-drop schedule board: Assign teachers to time slots; conflict detection (teacher already assigned, room overlap).
- Teacher availability calendar: Teachers mark when they are/are not available (blocks scheduling).
- Class roster: Auto-populated from enrollments; show attendance status per session.
- Schedule notifications: Teachers and parents get 48-hour notice of schedule changes.

**Deferred to V2+:**
- Room/resource management (classroom, whiteboard, etc.).
- Bi-weekly or custom schedule patterns (v1 only: weekly or one-off classes).

---

### 5.3 Enrollment & Student Management

**Included in V1:**

- Create student record: First/last name, email, phone, date of birth, branch, emergency contact.
- Create parent record: Link to student; email, phone, Zalo ID.
- Create enrollment: Link student to class; set start date, tuition amount, payment terms (upfront %, remainder due by week N).
- Student status tracking: Active, on-leave, dropped, graduated.
- Bulk enrollment import: CSV upload (name, phone, class, tuition).

**Deferred to V2+:**
- Student contract e-signature.
- Flexible payment plans (e.g., weekly installments vs. monthly).

---

### 5.4 Attendance & Academic Progress

**Included in V1:**

- Per-session attendance: Teachers mark present, absent, or excused (with reason).
- Per-session feedback: Teacher records score (1–10) and comment (255 chars).
- Attendance report: By student, by class, by date range.
- Student progress dashboard: Shows attendance %, recent scores, trends.
- Absence notifications: Parent is notified within 1 hour if child marked absent.

**Deferred to V2+:**
- AI-powered early warning (predictive dropouts based on attendance trend).
- Automatic SMS/Zalo absence notifications (V1: email only).

---

### 5.5 Make-Up Classes & Credit System

**Included in V1:**

**Make-up session mechanics (VN-specific):**
- Student forfeits a class (absence, illness, travel) → parent/student or branch manager initiates make-up request.
- System checks: Does student have remaining credits? Are there available time slots? (check schedule board for slots with capacity).
- Branch manager approves or denies with reason.
- If approved: 1 credit deducted (not money refunded); student added to new session's roster.

**Credit mechanics:**
- At enrollment, student gets credit allocation based on class type and enrollment contract (e.g., 12-week group class = 12 credits; 1 private lesson = 1 credit).
- Private lesson booking: Student books available slot; system deducts 1 credit (or they pay out-of-pocket at private lesson rate).
- Add-on credits: Student can buy extra credits in bulk (e.g., pack of 5 credits = 1M VND); transaction tracked in accounting module.

**Deferred to V2+:**
- Credit transfer between students (sibling, friend).
- Credit expiry policies (e.g., credits expire after 6 months unused).

---

### 5.6 Teacher Management

**Included in V1:**

- Teacher profile: Name, email, phone, contract type (full-time, part-time, freelance), specialties (IELTS, Business, etc.).
- Teacher availability calendar: Block out unavailable dates (vacation, other commitments).
- Leave request workflow: Teacher submits request → includes preferred substitute → manager approves/denies.
- Leave balance tracking: Days/sessions remaining per academic year.
- Attendance record: Classes taught, sessions, no-shows (if applicable).
- Commission view: If applicable, teacher can see earned commission (pending vs. paid).

**Deferred to V2+:**
- Performance ratings (from parents/students).
- Certification tracking (TOEFL, CELTA, etc.).

---

### 5.7 Sales & Commission Management

**Included in V1:**

**Commission mechanics (VN-specific):**
- Commission rate defined by role: % of tuition (configured by chain owner).
- Example: Sales consultant earns 10% of tuition; teacher earns 5% per class taught.
- Commission is earned only when student payment is "fully paid" (not at enrollment or first payment).
- Example: Enrollment tuition = 12M VND, 50% due at start (6M), 50% due by week 4 (6M). Consultant sees "earned 1.2M" after first payment, but payment is "pending." Only when second payment arrives is commission marked "paid."

**Claw-back rule (VN-specific):**
- If student drops within 4 sessions, commission is clawed back (reversed).
- Example: Consultant earned 1M for 12-week enrollment. Student dropped after 2 sessions. Commission is reversed to 0.

**Sales pipeline:**
- Create lead with status (Cold → Demo → Interested → Contract signed → Dropped).
- Log interactions (date, type: call/demo/meeting, notes).
- Move lead to enrollment once contract is signed.
- Commission is earned at enrollment; marked paid when student is fully paid.

**Deferred to V2+:**
- Leads scoring (lead quality prediction).
- Commission payout via e-wallet or bank transfer (V1: manual payout, accountant tracks).

---

### 5.8 Accounting & Revenue

**Included in V1:**

**Revenue ledger:**
- Log student payment transactions: Student name, enrollment ID, amount, payment method (cash, bank transfer, e-wallet), date, note.
- System auto-calculates enrollment status: Unpaid (0%) → Partially Paid (>0%, <100%) → Fully Paid (100%).
- Enrollment contract tracks "% due at start" and "% due by week N"; system flags if payment is late.

**Commission calculation:**
- Auto-calculate monthly: Sum all earnings for each role; apply claw-backs for dropped students (<4 sessions).
- Show breakdown per person with transaction detail (enrollment ID, amount, reason if clawed back).
- Commission status: Pending (earned, awaiting approval) → Approved (ready to pay) → Paid (sent to bank).

**Expense tracking:**
- Log expenses: Teacher salary, rent, utilities, materials, supplies.
- Categorize: Salary, Rent, Utilities, Marketing, Other.
- Expense status: Pending → Approved → Paid.

**Misa export:**
- Export data in Misa-compatible CSV: Date, Account Code, Description, Debit Amount, Credit Amount.
- Columns: date, account_code, description, debit, credit.
- Example row: `2026-05-15, 1000, Student tuition - Class A1, 0, 10000000`

**VAT & tax reporting:**
- Summarize taxable revenue (group classes, private lessons) and expenses by month/quarter.
- Flag non-taxable transactions (credit refunds, make-ups).
- Ready for government submission (accounting department can print).

**Bank reconciliation:**
- Upload bank statement (CSV from bank).
- System matches transactions: revenue in ledger vs. deposits in statement.
- Flag unmatched: Transaction in system but not in bank (possible missing deposit or timing issue).
- Flag unmatched: Transaction in bank but not in system (possible missing entry).

**Deferred to V2+:**
- Live Misa/Bravo API integration (CSV export only in V1).
- Automatic bank import (API from major VN banks).
- Multi-currency support (USD tuition for international students).

---

### 5.9 Parent & Student Portals

**Included in V1:**

**Parent Portal:**
- Login via email + one-time code (no password to manage).
- View child profile: Photo, name, current classes.
- View attendance: % attendance by class, per-session attendance log (date, class, present/absent/excused).
- View progress: Per-session score (1–10) and teacher comment.
- View schedule: Next 4 weeks of classes; calendar view.
- View tuition balance: Amount paid, outstanding, due date, payment terms.
- Request make-up: Click "Request Make-up" for a missed session.
- Zalo OA link: Click to open Zalo and chat with teacher (V1: manual link; V2: embedded chat).
- Payment link: Click "Pay Now" to generate e-wallet or bank transfer link.
- **Non-refundable notice**: Prominently display terms: "Tuition is non-refundable. Make-up sessions deduct available credits."

**Student Portal (16+):**
- Login via email + code.
- View own attendance, scores, feedback.
- View own schedule (next 4 weeks).
- View credit balance (remaining credits, price to buy more).
- Request make-up session (1 credit deducted if approved).
- Book private lesson (available slots, pricing, pay via credit or cash).

**Deferred to V2+:**
- Mobile-optimized student/parent app.
- Push notifications (class reminder, score posted, etc.).

---

### 5.10 Reporting & Dashboards

**Included in V1:**

**Chain Owner Dashboard:**
- Real-time revenue by branch (month-to-date, % of target).
- Class occupancy % by branch.
- Teacher utilization (classes per teacher, utilization %).
- Top-performing classes (enrollment, revenue, student retention).
- Exception report: Branches with declining revenue, high leave, high dropouts.
- Commission summary: Total commission owed, by role.

**Branch Manager Dashboard:**
- Revenue (day, week, month-to-date).
- Class enrollment and occupancy (target vs. actual).
- Teacher utilization (% classes filled, substitution rate).
- Student attendance rate (by class, by week).
- Make-up requests (pending, approved, denied).
- Leave requests (pending, approved, denied).

**Accountant Dashboard:**
- Revenue ledger: Transactions by date, balance by status (unpaid/partial/full).
- Commission summary: By role, by status (pending/approved/paid).
- Expense summary: By category, budget vs. actual.
- Bank reconciliation: Unmatched transactions (flagged for investigation).
- Misa export status (ready to export, last export date).

**Sales Console:**
- Personal lead pipeline: By status, conversion rate.
- Enrollment list: Active, recently paid, claw-back risk (dropped <4 sessions).
- Commission tracker: Earned, pending, paid, clawed back.

**Teacher Dashboard:**
- Schedule (next 4 weeks, substitutes assigned if on leave).
- Attendance record (classes taught, no-shows).
- Leave balance (remaining days/sessions).
- Commission (if applicable): Earned, pending, paid.

**Deferred to V2+:**
- Custom report builder (chain owner can create ad-hoc reports).
- Predictive analytics (which students are at risk of dropping).

---

## 6. Vietnam-Specific Business Rules (Non-Negotiable)

These rules are **not optional** and must be enforced by the system:

### 6.1 Tuition Prepayment & Non-Refundability

**Rule:**
- Tuition is prepaid (3–6 months in advance for group classes; per-session or package for private).
- Tuition is **non-refundable** under all circumstances except:
  - Student is dropped within 4 sessions by the center (not by student choice).
  - In such case, the center may offer a credit (usable for future classes) but is not obligated to refund cash.

**System enforcement:**
- At enrollment, explicitly display payment terms: "Tuition is non-refundable. Make-up sessions use available credits only."
- Enrollment contract must include specific amount, payment schedule (% due at start, % due by week N), and non-refundable acknowledgment.
- Block refund transactions unless approved by chain owner (with reason logged).
- If student is dropped, automatically calculate remaining sessions and offer credit option (not cash refund).

### 6.2 Make-Up Sessions & Credit Deduction (Not Money Refund)

**Rule:**
- If student misses a session, they do not get a money refund.
- Instead, one "make-up credit" is added to their account.
- To use the credit, student must schedule a future session from available slots (manager approves or denies).
- When make-up is attended, the credit is consumed.

**System enforcement:**
- Absence does not trigger automatic refund; instead, add 1 credit.
- Make-up request checks: (1) Does student have credits? (2) Are there available slots at requested time? (3) Does manager approve?
- When make-up session is attended, credit is deducted.
- If student drops before using make-up credits, credits are forfeited (non-refundable).

### 6.3 Sales Commission: % of Tuition, Paid Only After Full Payment

**Rule:**
- Commission rate is a percentage of total tuition amount (e.g., 10% for sales consultant, 5% for teacher per session).
- Commission is **earned** at enrollment (student is signed up for class).
- Commission is **paid** only when student payment status becomes "fully paid" (100% of tuition received).
- Commission is tracked as "earned but not yet paid" (pending status) until full payment is received.

**System enforcement:**
- At enrollment, calculate earned commission (e.g., 12-week class @ 12M VND, 10% = 1.2M earned).
- Display commission as "pending" (not "paid") in consultant's dashboard.
- Only when final payment is received, change status to "paid" and trigger payout workflow (accountant approves, executes payment).
- If interim payment is received (e.g., 50% upfront, 50% later), earned commission remains in "pending" until 100% is paid.

### 6.4 Commission Claw-Back for Early Dropout (<4 Sessions)

**Rule:**
- If a student drops out within 4 sessions, the commission earned by the sales consultant is **reversed** (clawed back).
- "Dropped" means: student has not attended >= 4 sessions AND has not re-enrolled in another class.
- Example: Enrollment is 12 sessions. After 2 sessions attended, student is marked dropped. Consultant's 1.2M earned commission is reversed to 0.

**System enforcement:**
- When student is marked "dropped" in enrollment status, system checks session count.
- If sessions attended < 4, auto-calculate commission clawed back and reverse the payment.
- Log the claw-back in commission history with reason: "Student dropped after N sessions (< 4 threshold)."
- Notify consultant via email/dashboard: "Commission clawed back for enrollment [ID] — student dropped after N sessions."
- Prevent consultant from re-earning commission on same enrollment (status is locked as "dropped").

### 6.5 Revenue Reporting in Misa Format

**Rule:**
- All revenue transactions (student tuition, add-on credits, make-ups) must be exportable to a format compatible with Misa/Bravo accounting software.
- CSV export must include: Date, Account Code, Description, Debit, Credit amounts.
- Accountant must be able to import this CSV directly into Misa without manual reformatting.

**System enforcement:**
- Export feature in Accountant dashboard: Click "Export to Misa CSV" → generates file with columns: date, account_code, description, debit, credit.
- Account codes are configurable (chain owner or accountant sets them up once).
- Debit/Credit logic: Revenue increases credit balance (credit column); refunds/adjustments are debit column.
- File naming convention: `misa_export_{branch}_{YYYY-MM}.csv`
- Example export:
  ```
  date,account_code,description,debit,credit
  2026-05-15,1000,Student tuition - Tran Van A - Class A1,0,12000000
  2026-05-20,1200,Teacher salary - Nguyen Van B,1500000,0
  2026-05-22,1000,Make-up credit refund - Pham Van C,500000,0
  ```

---

## 7. V1 Scope Boundary

### 7.1 In-Scope (Included in V1)

**Core Modules:**
- Organization & branch management (multi-branch setup, staffing).
- Class & schedule (creation, drag-and-drop assignment, conflict detection).
- Enrollment & student management (create student/parent/enrollment, bulk import).
- Attendance & academic progress (per-session attendance, feedback, score tracking).
- Make-up classes & credits (request, approval, credit deduction).
- Teacher management (profile, availability, leave request workflow).
- Sales & commission (pipeline, earned/pending/paid tracking, claw-back enforcement).
- Accounting & revenue (ledger, commission calculation, expense tracking, Misa CSV export).
- Parent & student portals (progress view, balance, schedule, make-up request, Zalo OA link).
- Reporting & dashboards (chain owner, branch manager, accountant, sales, teacher views).

**Data Integration:**
- CSV import/export (student roster, transaction logs, Misa-compatible revenue export).

**Notifications:**
- Email-based (absence notifications, commission alerts, leave approval, schedule changes).

---

### 7.2 Out-of-Scope (Deferred to V2+)

**Live Integrations:**
- **Zalo OA API integration**: V1 provides a link parent can click to open Zalo and message teacher. V2 will embed live chat in the portal.
- **Misa/Bravo live API**: V1 exports CSV. V2 will push data directly to accountant's Misa account.
- **Bank auto-import**: V1 requires manual upload of bank statement CSV. V2 will connect to major VN banks (VietcomBank, BIDV, etc.) for automatic daily import.

**Mobile & Advanced UX:**
- Student/parent mobile app (responsive web only in V1).
- Mobile optimizations (app-like UI, offline mode, push notifications).

**Advanced Features:**
- Multi-level hierarchy (region → branch → sub-branch).
- Predictive analytics (student dropout risk prediction).
- Custom report builder (chain owner ad-hoc reporting).
- Credit transfer/gifting (sibling, friend-to-friend).
- Certification tracking (teacher TOEFL, CELTA, etc.).
- Performance ratings (parent/student feedback on teacher).

**Advanced Commission:**
- Complex commission tiers (e.g., 8% for first 100 enrollments, 10% for next 100, 12% thereafter).
- Commission payout via e-wallet API (V1: manual, accountant initiates payout).

**Payment Processing:**
- Built-in payment gateway (Stripe, Momo, Zalo Pay). V1: generates payment link; parent pays via external provider.
- Subscription billing (auto-charge monthly).

---

## 8. Success Metrics & KPIs

### 8.1 Product-Level Metrics

| Metric | Target (V1) | Measurement |
|--------|------------|-------------|
| **User adoption rate** | 80% staff login in first 30 days | Google Analytics / system login logs |
| **Task completion time** | 40% reduction in manual admin tasks | Before/after survey + task timing logs |
| **Accuracy** | Commission disputes resolve in < 24 hours; zero payment errors | Dispute log + payment reconciliation audit |
| **Data integrity** | 100% of sessions recorded with attendance/feedback within 24 hours | Automated audit report |
| **Parent satisfaction** | 85% satisfaction with progress visibility | Survey (post-login, 1-2 questions) |
| **Accountant efficiency** | Misa export < 2 hours/month (vs. 4+ hours manual) | Time tracking on export process |

### 8.2 Business-Level Metrics

| Metric | Target (V1+) | Motivation |
|--------|------------|------------|
| **Revenue visibility** | Real-time per-branch P&L (within 24 hours) | Chain owner can make data-driven decisions |
| **Teacher utilization** | Increase from 65% to 78% (fewer scheduling conflicts) | Higher class occupancy, better revenue |
| **Commission accuracy** | 99.5%+ (disputes < 1 per 200 transactions) | Consultant retention, reduced disputes |
| **Student retention** | Increase from 72% to 80% (better visibility/feedback) | Higher LTV, better unit economics |
| **Enrollment pipeline** | 30% increase in lead-to-enrollment conversion | Sales visibility and upsell tracking |

---

## 9. Non-Functional Requirements

### 9.1 Performance

- **Page load time**: < 3 seconds (99th percentile).
- **Report generation**: < 30 seconds for monthly reports (10K+ transactions).
- **Concurrent users**: Support 200+ concurrent users per branch (peak hours).
- **API response time**: < 500ms for 95th percentile (core operations: enrollment, attendance, payment).

### 9.2 Security & Privacy

- **Data protection**: All data encrypted in transit (TLS 1.2+) and at rest (AES-256).
- **Authentication**: Email + one-time code (no passwords); OAuth2 for future integrations.
- **Authorization**: Role-based access control (RBAC); users see only data relevant to their role and branch.
- **Audit trail**: All financial transactions (payment, commission, refund, claw-back) logged with user, timestamp, and reason.
- **PII protection**: Student names, phone, email encrypted. Accountant has access; teachers/parents do not.
- **Compliance**: GDPR-ready (data export, deletion requests); Vietnam's Law on Information Technology (data localization if required).

### 9.3 Scalability & Availability

- **Uptime**: 99.5% monthly uptime SLA (< 3.6 hours downtime/month).
- **Scaling**: Horizontal scaling for web tier; read replicas for database (support 10x growth in users/data).
- **Backup & recovery**: Daily backups, RPO < 1 hour, RTO < 2 hours.
- **Disaster recovery**: Geo-redundant backup (different data center if feasible).

### 9.4 Compliance & Regulatory

- **Tax compliance**: VAT reporting compatible with Vietnam's tax authority format.
- **Labor compliance**: Teacher leave tracking for Vietnamese labor law (annual leave, sick leave, etc.).
- **Data residency**: Data stored in Vietnam (if regulated); consider GDPR if EU parents exist.
- **Payment compliance**: PCI DSS readiness (no sensitive payment data stored; payment link generation only).

### 9.5 Usability

- **Accessibility**: WCAG 2.1 AA compliant (color contrast, keyboard navigation, screen reader support).
- **Localization**: Vietnamese language primary; English UI for international staff.
- **Mobile responsiveness**: 100% responsive design (no mobile app; responsive web).
- **Offline readiness**: Critical views (schedule, attendance) cached for offline view (edit syncs when online).

---

## 10. Assumptions & Dependencies

### 10.1 Assumptions

1. **Target users are comfortable with web-based tools**: No legacy software lock-in (e.g., no Sakai or Banner migration needed).
2. **Zalo is available to all parents**: Parents have Zalo account; teacher has Zalo OA account (v1: manual linking; v2: API integration).
3. **Bank integration is feasible**: Major VN banks (VietcomBank, BIDV, Agribank) support CSV/API export of transaction history.
4. **Misa/Bravo is standard**: Most accounting departments already use Misa or compatible software (no legacy QuickBooks, etc.).
5. **English-language UI is acceptable**: Staff have basic English literacy; Vietnamese translations can come post-launch if needed.

### 10.2 Dependencies

| Dependency | Status | Owner | Due |
|------------|--------|-------|-----|
| **Misa format specification** | Needed | Accountant to provide sample export | Pre-dev |
| **Zalo OA account setup** | Needed | Chain owner to provision | Pre-launch |
| **Payment provider API** (e.g., Momo, Stripe) | Needed | Finance to select & contract | Before payment flow dev |
| **Vietnamese labor law review** | Needed | Legal to confirm leave policies | Pre-launch |
| **Bank CSV format samples** | Needed | Accountant to provide | Pre-dev |

---

## 11. Acceptance Criteria (Engineering)

### 11.1 Feature Completeness

- [ ] All 7 user roles can log in and access role-specific views.
- [ ] Chain owner can view consolidated revenue by branch (within 24 hours of transaction).
- [ ] Branch manager can create/assign classes and approve make-up requests.
- [ ] Sales consultant can track earned commission and see when payment is triggered (full payment status).
- [ ] Teacher can record attendance, feedback, and request leave with substitute.
- [ ] Accountant can export Misa-compatible CSV with zero manual reformatting.
- [ ] Parent can view child's attendance, schedule, balance, and request make-up.
- [ ] Student (16+) can view own progress, book private lesson, and check credit balance.

### 11.2 Business Logic Correctness

- [ ] **Make-up credits**: Absence → +1 credit; make-up approval → -1 credit; no money refund.
- [ ] **Commission**: Earned at enrollment; marked paid only when student is fully paid (100%); clawed back if dropped < 4 sessions.
- [ ] **Tuition non-refundability**: No cash refund; credit option only (logged with reason).
- [ ] **Misa export**: CSV with date, account_code, description, debit, credit; importable into Misa without error.

### 11.3 Data Integrity

- [ ] All financial transactions logged with user, timestamp, amount, reason (audit trail).
- [ ] Payment status accurately reflects contract terms and received amounts.
- [ ] Commission calculations verified against enrollment records (no discrepancies).
- [ ] Attendance records locked after session date (cannot be changed; only corrected via audit note).

### 11.4 Security & Authorization

- [ ] Users can only see data for branches they are assigned to.
- [ ] Chain owner can see all branches; branch manager sees only own branch; accountant sees all (for consolidation).
- [ ] PII (student names, phone) encrypted; accessible to accountant, branch manager, teacher (for teaching); hidden from parent/other roles.
- [ ] All login attempts logged (failed attempts flagged after 5 attempts).

---

## 12. Go-to-Market & Launch Plan

### 12.1 Phased Rollout (V1)

**Phase 1: Pilot (Month 1)**
- Select 1–2 friendly pilot branches (known to be tech-savvy).
- Full feature set; intense support (daily check-ins).
- Feedback loop: daily standup to capture issues, feature requests.
- Success metric: zero data loss, commissions calculated correctly, no staff churn.

**Phase 2: Early Adoption (Month 2–3)**
- Roll out to all interested branches (typically larger chains with 5+ branches).
- Phased onboarding: 1–2 branches per week.
- Dedicated onboarding call per branch (manager, 1–2 key staff).
- Success metric: 80% feature adoption, 90% data accuracy.

**Phase 3: General Availability (Month 4+)**
- Open to all Vietnamese English centers (3–15 branches).
- Self-serve onboarding (guided tutorial, email support).
- Community Slack/Discord for peer support.

### 12.2 Success Criteria for V1 Launch

- Zero data loss (100% integrity audit pass).
- Commission accuracy 99.5% (disputes resolved within 24 hours).
- 85% user satisfaction (post-launch survey).
- 50+ paying customers (active monthly).
- 99.5% uptime SLA achieved for 30 consecutive days.

---

## 13. Document History

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 1.0 | 2026-05-19 | harrynggg | Initial PRD for EduFlow V1 launch. |

---

## 14. Appendix: Glossary

| Term | Definition |
|------|-----------|
| **Chain Owner** | Super admin; oversight of all branches. |
| **Branch Manager** | Manages single branch (scheduling, staff, local revenue close). |
| **Sales Consultant** | Builds lead pipeline, signs enrollment contracts, tracks commission. |
| **Make-up Credit** | 1 credit = 1 session forfeit due to absence; redeemed at future session; not a cash refund. |
| **Fully Paid** | Student payment status = 100% of contract tuition received. Commission is paid only at this status. |
| **Claw-back** | Commission reversal if student drops < 4 sessions after enrollment. |
| **Non-refundable Tuition** | No cash refund on tuition. Center may offer credit (future session) in exception cases. |
| **Misa Export** | CSV file with date, account code, description, debit, credit; imported into Misa accounting software. |
| **Zalo OA** | Zalo Official Account; used for 1-1 parent-teacher communication. |
| **IELTS** | International English Language Testing System; exam preparation course type. |

---

## 15. Questions for Stakeholder Review

1. **Commission tiers**: Should there be different % rates for different student cohorts (e.g., IELTS vs. group English)?
2. **Make-up session scheduling**: Can make-up sessions be scheduled across branches (student takes make-up at different branch)?
3. **Teacher commission models**: Do teachers earn commission? Or is it salary only? (Currently assumed: some centers may pay commission; configurable per chain.)
4. **Student age boundary**: Is 16+ the correct age for student self-service, or should it be 18+?
5. **Payment deadline enforcement**: Should the system auto-suspend class access if tuition is overdue? (Currently: flagged but not enforced in V1.)

---

**End of PRD v1.0**
