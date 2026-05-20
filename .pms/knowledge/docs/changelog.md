# Changelog

## v1.0.0 — 2026-05-20 (Initial production release)

### Chain Owner
- Dashboard with real-time revenue by branch, MTD/QTD/YTD breakdowns, and branch performance filter (#18)
- Branch CRUD with name uniqueness, account codes for Misa export, and open/close operations (#18)
- Versioned commission rule configuration (0–50% rate, claw-back threshold) with effective-date scoping (#18)
- High-value expense approval workflow with configurable threshold, approve/reject/request-details audit log (#18)
- Teacher utilization and leave exception reports with configurable absence threshold and CSV export (#18)

### Branch Manager
- Class management with teacher assignment, capacity enforcement, and schedule conflict detection (#19)
- Weekly schedule grid with drag-drop reassignment and color-coded class status (#19)
- Make-up request queue with student credit balance verification, slot-capacity check, and approve/deny workflow (#19)
- Teacher leave request approval with substitute conflict detection and availability scanning (#19)
- Daily revenue close snapshot (cash + online methods) with discrepancy flagging and CSV export for accountant (#19)
- Student roster with payment-status filter, name/email/phone search, and class roster CSV export (#19)

### Sales Consultant
- Lead pipeline kanban (cold → demo scheduled → demo done → interested → contract signed → enrolled → dropped) with drag-drop stage moves (#20)
- Interaction log per lead (calls, demos, meetings, contracts, notes) with next-follow-up scheduling (#20)
- Enrollment contract creation with prominent non-refundable acknowledgement and live commission preview (#20)
- Commission tracker: earned, pending (awaiting full payment), payable (fully paid, ready for payout), paid, clawed-back status by enrollment (#20)
- Claw-back alerts with sessions-attended ratio when enrollment drops before 4-session threshold (#20)
- Appeal submission for clawed-back commissions with reason ≥10 characters, routed to accountant (#20)
- Upsell candidate list filtered by attendance % (last 28 days), credit balance, and private-lesson enrollment status (#20)

### Teacher
- Personal 4-week teaching schedule (calendar/list) with color-coded normal/substitute/cancelled classes (#21)
- Per-session attendance marking (present/absent/excused) with 1–10 score and ≤255-char comment; absence auto-allocates make-up credit (#21)
- Leave request submission with date range, category (personal/sick/vacation/other), preferred substitute, and reason notes (#21)
- Leave balance view with annual allocation, used/remaining breakdown, and history of approved/denied requests (#21)
- Own class roster with student names, attendance %, average score, and recent teacher comments per student (#21)
- Make-up request visibility (read-only) for classes the teacher is assigned to (#21)
- Commission view (for commission-pay contracts): earned, pending, paid, clawed-back per enrollment (#21)

### Accountant
- Payment logging with duplicate detection (same enrollment + amount within ±7 days), method tracking (cash/bank/e-wallet/credit), and 24-hour void window (#23)
- Outstanding tuition tracker with next-due-date calculation from payment-terms schedule, color-coded overdue status (green/yellow/red) (#23)
- Monthly commission batch approval (payable → paid transition) with per-branch totals and audit trail (#23)
- Expense workflow: log with branch, category, amount, vendor, receipt (required ≥10M); auto-route ≥threshold to chain owner, mark paid when approved (#23)
- Misa CSV export (RFC-4180, UTF-8 BOM) for revenue + expenses; date-range and branch-selectable; account-code mappings seeded (#23)
- Monthly VAT report (10% on taxable revenue) with curriculum-type breakdown, non-taxable totals, and missing-classification alerts (#23)
- Claw-back appeal resolution (uphold reverses claw-back and flips commission back to payable; reject records decision) (#23)

### Parent
- Portal login via email + one-time code (no password to manage) with child-selection sidebar (#22)
- Child attendance view: summary % by class, recent 5 sessions with status pill, 1–10 score, and teacher comment (#22)
- Tuition balance view with per-enrollment cards (total/paid/outstanding), payment history, due dates, and prominent non-refundable notice (#22)
- Upcoming class schedule (next 4 weeks) with time, location, teacher name, and 48-hour change notifications (#22)
- Make-up request submission for missed classes with branch-manager approval workflow and 1-credit deduction on approval (#22)
- Payment portal: e-wallet link / bank QR / manual instructions with enrollment ID reference; auto-update within 1 hour of completion (#22)

### Student (16+)
- Portal login via email + one-time code with own attendance, scores, and progress visibility (#22)
- Enrollment(s) view with attendance %, recent 5 scores (avg + trend: improving/stable/declining) and teacher feedback (#22)
- Credit balance view with remaining credits, expiry date (if applicable), and credit-package price list (1, 5, 10, 20 units with progressive discount) (#22)
- Upcoming schedule (next 4 weeks) with intent marking ("will attend" / "cannot attend") and schedule-change notifications (#22)
- Make-up request submission for missed classes without parent involvement; same approval workflow and 1-credit deduction (#22)
- Private lesson booking from available teacher slots with credit or cash payment (credit balance deduction or purchase link) (#22)
- Credit purchase: 1/5/10/20-credit packs with discount tiers, payment link for cash; balance updates on completion (#22)

### Platform foundations
- **Authentication & RBAC (#16)**: Email/password sign-in via Supabase, JWT role claims scoped to `app_metadata`, role-prefix routing in middleware with unsafe `next` rejection, permission map with 7 roles × 5 visibility tiers, user_metadata escalation guard (#16)
- **Row-Level Security & multi-branch isolation (#17)**: 83 RLS policies on 17 public tables enforced per role (chain-scoped: chain_owner/accountant; branch-scoped: branch_manager/teacher/sales_consultant; self-scoped: parent/student); helper functions `current_chain_id()`, `current_branch_id()`, `current_user_role()` for policy composition; per-module RLS extensions (#11, #12, #13, #14, #15); migration-end assertions (#17)
- **Database schema & audit logging (#15)**: 17 public tables with composite (id, branch_id, chain_id) candidate keys, per-role views; `audit_logs` SECURITY DEFINER trigger on payments/commissions/expenses/enrollments with row-diff capture; credit allocation via `add_credit_on_absence` trigger; payment-status cascade via `update_enrollment_payment_status` trigger; commission unlock via `unlock_commission_on_full_payment` trigger (#15)
- **Security review with C-01 RLS-bypass fix (#29)**: Identified and fixed critical bypass on 8 reporting views (missing `security_invoker=true`); static analysis on server-action input validation; spot-check of 6 representative actions (all pass range/enum/FK checks); JWT expiry/refresh flow validated; zero raw-SQL templates, zero `.rpc()` in app code; OWASP A01–A05, A07–A08 pass; 2 High + 4 Medium risk-accepted items tracked on HARNESS_BACKLOG (#29)
- **Manual QA playbook (#28)**: 62-test matrix covering login/role-gating (T-1.1..1.10), RLS probes (T-2.1..2.4), e2e flows (T-3.1..3.19), parent portal (T-4.1..4.10), error states (T-5.1..5.10), browser-console (T-6.1..6.3); execution deferred to #31 production smoke (#28)

### Deferred (explicitly out of v1.0.0 scope)
- **Zalo OA notifications**: Portal UI copy honestly states that in-app messaging remains for v1. Teacher–parent async comms occur via manual Zalo link in parent portal or student portal. Live Zalo API webhook integration + bidirectional sync moved to v2 (tracked as #22 deferred work).
- **Misa live REST API export**: Current export is a CSV download in Misa-compatible format (account codes 1000–1500 seeded per branch). The live Misa REST integration with API key / rate-limiting / transaction sync is out of scope for v1 (tracked on HARNESS_BACKLOG as "Misa API v2 hardening").
- **Email notifications**: Portal links (payment, leave approval, make-up approval, schedule changes) are delivered in-app only. SMTP gateway + templated email dispatch moved to v2.

### Known limitations
- **L-01** — `/api/health` discloses server timestamp (unauthenticated). Recommend gating behind `HEALTH_CHECK_TOKEN` env var in v1.1 (#29 finding).
- **L-02** — No Content-Security-Policy header (HSTS, X-Frame-Options, Referrer-Policy, Permissions-Policy present via `vercel.json`). CSP recommended for v1.1 (#29 finding).
- **L-03** — `leads.interactions` JSONB unconstrained at DB layer; only app-side `VALID_INTERACTION_TYPES` enum gates input. Add CHECK constraint in v1.1 (#29 finding).
- **H-01** — `leads` table lacks DB-side audit trigger; app-side `writeAuditLog` is best-effort. Lead stage history loss on write failure is possible (low probability, high impact for commission disputes). Tracked on HARNESS_BACKLOG (#29 finding).
- **H-02** — Chain-scoped roles (`chain_owner`, `accountant`) have no `branch_id` JWT claim; chain-only policies are the contract. Add regression assertion in auth-hook tests to prevent accidental breakage (#29 finding).
- **M-01..M-04** — Defence-in-depth items (Node clock 24h boundary, explicit CSRF header, `payment_terms` JSON schema, cookie error logging). All risk-accepted; tracked on HARNESS_BACKLOG for v1.1 (#29 finding).

### Limits & scale
- Tested with 7 seeded user profiles (1 per role). Production scale validation deferred to #31 smoke test + monitoring.
- Misa account-code mappings are seeded per branch (1000–1500). Per-role overrides moved to v2 configuration panel.
- Make-up credit model: unlimited credits per student per enrollment. Credit expiry date optional (default: no expiry).
- Commission claw-back threshold: configurable per chain, default 4 sessions. No per-role variance in v1.

### Upgrade notes
No prior versions. This is the initial release. Future v1.x patch notes will document:
- Migration path for existing Excel/Misa CSV imports (planned for v1.0.x post-launch)
- Data consistency checks and re-indexing (if needed after production soak period)
- New role or feature toggles (if gated behind feature flags in later v1.x releases)

---

**Release Date:** 2026-05-20  
**Build:** Next.js 16, React 19, Supabase (PostgreSQL 15), Shadcn/UI  
**Deployment:** Vercel + Supabase.com (production region: ap-southeast-1)  
**Support & Issues:** github.com/harrynggg/english-center-management/issues
