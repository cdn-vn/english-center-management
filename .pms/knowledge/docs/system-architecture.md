# System Architecture: EduFlow

**Version:** 1.0  
**Status:** Design Phase  
**Last Updated:** 2026-05-19  
**Owner:** harrynggg (Harry)  
**Repository:** [harrynggg/english-center-management](https://github.com/harrynggg/english-center-management)

---

## 1. Executive Summary

EduFlow is a multi-branch English center chain management SaaS built on a **serverless architecture** that prioritizes data isolation, role-based access, and financial transaction integrity. The system is deployed across three tiers:

1. **Vercel Edge** — Next.js 14 App Router frontend
2. **Supabase Backend** — PostgreSQL with Row Level Security (RLS)
3. **Authentication Layer** — Supabase Auth with JWT custom claims

The architecture emphasizes **security-first design**: data isolation is enforced at the database layer (RLS policies), not the application layer. This prevents authorization bugs from compromising data.

**Key Architectural Decisions:**
- Shared PostgreSQL schema (all branches + chain) with RLS for multi-tenant isolation
- JWT custom claims (`role`, `branch_id`, `chain_id`) carried in every request
- Server Actions + Route Handlers for hybrid API model
- Audit logging on all financial transactions for compliance
- No application-level authorization checks required (RLS is the source of truth)

---

## 2. System Component Diagram

```
┌────────────────────────────────────────────────────────────────────────┐
│                      BROWSER TIER                                      │
│                                                                        │
│  ┌──────────────────────────────────────────────────────────────────┐ │
│  │  React Components (Client-side)                                 │ │
│  │  ├─ Chain Owner Dashboard (revenue, branches, commission rules) │ │
│  │  ├─ Branch Manager Dashboard (schedules, students, make-ups)    │ │
│  │  ├─ Accountant Dashboard (revenue ledger, commission tracking)  │ │
│  │  ├─ Sales Console (lead pipeline, commission tracker)           │ │
│  │  ├─ Teacher Portal (schedule, attendance, leave requests)       │ │
│  │  ├─ Parent Portal (child progress, tuition balance, make-up)    │ │
│  │  └─ Student Portal (self-view progress, credit balance)         │ │
│  └──────────────────────────────────────────────────────────────────┘ │
│                            ↓                                            │
│  ┌──────────────────────────────────────────────────────────────────┐ │
│  │  Authentication (Supabase Auth Client)                          │ │
│  │  ├─ Email + OTP (passwordless login)                            │ │
│  │  └─ Session management (JWT in httpOnly cookie)                 │ │
│  └──────────────────────────────────────────────────────────────────┘ │
└────────────────────────────────────────────────────────────────────────┘
                              ↓ (HTTPS)
┌────────────────────────────────────────────────────────────────────────┐
│                      VERCEL EDGE TIER                                  │
│                     (Next.js 14 App Router)                            │
│                                                                        │
│  ┌──────────────────────────────────────────────────────────────────┐ │
│  │  React Server Components (RSCs)                                 │ │
│  │  ├─ Fetch data from Supabase (on server)                        │ │
│  │  ├─ Check auth state (JWT from cookie)                          │ │
│  │  ├─ Render dashboard/form pages                                 │ │
│  │  └─ Pass role/branch_id to RLS layer                            │ │
│  └──────────────────────────────────────────────────────────────────┘ │
│                            ↓                                            │
│  ┌──────────────────────────────────────────────────────────────────┐ │
│  │  Server Actions (Form submissions, Mutations)                   │ │
│  │  ├─ createEnrollment() — validate + insert enrollment           │ │
│  │  ├─ recordAttendance() — validate + insert attendance           │ │
│  │  ├─ requestLeave() — validate + create leave request            │ │
│  │  ├─ approveCommission() — validate + update status              │ │
│  │  └─ recordPayment() — validate + update payment status          │ │
│  └──────────────────────────────────────────────────────────────────┘ │
│                            ↓                                            │
│  ┌──────────────────────────────────────────────────────────────────┐ │
│  │  Route Handlers (/api/...)                                      │ │
│  │  ├─ GET /api/export/misa → CSV with custom headers              │ │
│  │  ├─ GET /api/reports/attendance → PDF generation, streaming     │ │
│  │  ├─ POST /api/webhooks/zalo → receive Zalo messages (v2)        │ │
│  │  └─ GET /api/health → system status                             │ │
│  └──────────────────────────────────────────────────────────────────┘ │
│                            ↓                                            │
│  ┌──────────────────────────────────────────────────────────────────┐ │
│  │  Middleware                                                     │ │
│  │  ├─ Read JWT from cookie                                        │ │
│  │  ├─ Extract role, branch_id, chain_id                           │ │
│  │  ├─ Verify auth token with Supabase                             │ │
│  │  └─ Redirect unauthorized users to /login                       │ │
│  └──────────────────────────────────────────────────────────────────┘ │
└────────────────────────────────────────────────────────────────────────┘
                              ↓ (HTTPS)
┌────────────────────────────────────────────────────────────────────────┐
│                    SUPABASE BACKEND TIER                               │
│                    (PostgreSQL + Auth + Storage)                       │
│                                                                        │
│  ┌──────────────────────────────────────────────────────────────────┐ │
│  │  Authentication Service (Supabase Auth)                         │ │
│  │  ├─ User account creation + OTP verification                    │ │
│  │  ├─ JWT generation with custom claims                           │ │
│  │  └─ Session management (refresh tokens)                         │ │
│  └──────────────────────────────────────────────────────────────────┘ │
│                            ↓                                            │
│  ┌──────────────────────────────────────────────────────────────────┐ │
│  │  PostgreSQL Database (ap-southeast-1 region)                    │ │
│  │  ├─ Multi-tenant schema (chain_id + branch_id on every table)   │ │
│  │  ├─ Row Level Security (RLS) policies on all tables             │ │
│  │  ├─ Triggers for audit logging + status calculations            │ │
│  │  ├─ Materialized views for reporting                            │ │
│  │  │                                                               │ │
│  │  └─ Tables (organized by domain):                               │ │
│  │      [See Section 3.3: Data Model below]                        │ │
│  │                                                                  │ │
│  └──────────────────────────────────────────────────────────────────┘ │
│                            ↓                                            │
│  ┌──────────────────────────────────────────────────────────────────┐ │
│  │  S3-Compatible Storage                                          │ │
│  │  ├─ Student photos (profile images)                             │ │
│  │  ├─ Enrollment contracts (PDFs)                                 │ │
│  │  └─ Signed URLs (30-min expiry for secure access)               │ │
│  └──────────────────────────────────────────────────────────────────┘ │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Detailed Layer Descriptions

### 3.1 Vercel Edge Tier (Frontend + Server Actions)

**Purpose:** User interface, form submissions, custom API endpoints

**Components:**

**React Server Components (RSCs)**
- Fetch data on the server (no client-side bundle bloat)
- Check authentication and authorization
- Render pages with fresh data
- Example: Chain Owner Dashboard RSC fetches revenue by branch, filters by RLS, renders chart

**Advantages:**
- Smaller JavaScript bundle (data fetching stays server-side)
- Automatic caching (Vercel edge caches responses)
- No hydration mismatch (server HTML matches client expectation)

**Server Actions**
- Handle form submissions directly (no separate API route needed)
- Validate input with Zod schemas
- Call Supabase client to insert/update/delete
- Rely on RLS to enforce authorization
- Example: `createEnrollment()` validates form data, inserts into `enrollments` table, RLS blocks if user lacks branch access

**Route Handlers**
- Custom API endpoints for reads requiring special response formats
- Used for CSV/PDF export, streaming large datasets, webhooks
- Example: `GET /api/export/misa?branch_id=X&month=2026-05` returns CSV file with custom headers

**Middleware**
- Runs before every request
- Reads JWT from secure httpOnly cookie
- Verifies token with Supabase
- Extracts claims: `role`, `branch_id`, `chain_id`
- Redirects unauthenticated users to `/login`
- Populates `request.auth` for use in RSCs and Route Handlers

---

### 3.2 Authentication & Authorization

#### **Passwordless Auth Flow (Email + OTP)**

```
┌─────────────────────────────────────────────────────────────────┐
│  User enters email → Click "Sign In"                            │
└────────────────────────┬────────────────────────────────────────┘
                         ↓
┌─────────────────────────────────────────────────────────────────┐
│  Server Action: signInWithEmail(email)                          │
│  → Calls supabase.auth.signInWithOtp()                          │
│  → Supabase sends OTP to user email                             │
│  ← Returns { ok: true }                                         │
└────────────────────────┬────────────────────────────────────────┘
                         ↓
┌─────────────────────────────────────────────────────────────────┐
│  User receives email, enters OTP code                           │
└────────────────────────┬────────────────────────────────────────┘
                         ↓
┌─────────────────────────────────────────────────────────────────┐
│  Server Action: verifyOtp(email, token)                         │
│  → Calls supabase.auth.verifyOtp()                              │
│  ← Supabase returns JWT + refresh_token                         │
│  → Vercel sets secure httpOnly cookie with JWT                  │
└────────────────────────┬────────────────────────────────────────┘
                         ↓
┌─────────────────────────────────────────────────────────────────┐
│  Browser cookie now contains:                                   │
│  Cookie: sb-auth-token = JWT {                                 │
│    "sub": "user-uuid",                                          │
│    "role": "branch_manager",                                    │
│    "branch_id": "branch-uuid",                                  │
│    "chain_id": "chain-uuid"                                     │
│  }                                                              │
└────────────────────────┬────────────────────────────────────────┘
                         ↓
┌─────────────────────────────────────────────────────────────────┐
│  Middleware on next request:                                    │
│  ├─ Read JWT from cookie                                        │
│  ├─ Verify signature with Supabase public key                   │
│  ├─ Extract claims (role, branch_id, chain_id)                  │
│  ├─ Pass to RSC via request.auth                                │
│  └─ Redirect to role-specific dashboard                         │
└─────────────────────────────────────────────────────────────────┘
```

#### **JWT Custom Claims Structure**

Every JWT issued by Supabase Auth includes:

```json
{
  "sub": "550e8400-e29b-41d4-a716-446655440000",  // User ID (Supabase)
  "aud": "authenticated",
  "role": "branch_manager",  // One of 7 roles
  "branch_id": "f47ac10b-58cc-4372-a567-0e02b2c3d479",
  "chain_id": "550e8400-e29b-41d4-a716-446655440001",
  "email": "manager@englishcenter.vn",
  "iat": 1716207600,  // Issued at
  "exp": 1716294000   // Expires in 24 hours
}
```

**How claims are set:**
1. Admin creates user in Supabase Auth
2. Database trigger (on `auth.users` insert) reads user email, finds matching record in `user_profiles` table
3. Trigger writes to `auth.users.raw_user_meta_data`:
   ```json
   { "role": "branch_manager", "branch_id": "...", "chain_id": "..." }
   ```
4. Supabase automatically includes these in JWT at next token refresh

#### **Row Level Security (RLS) — Authorization at DB Layer**

RLS policies filter data **before** the application sees it. Every table has policies like:

```sql
-- Example: Branch Manager can only see data for their branch
CREATE POLICY "branch_manager_sees_own_branch"
  ON enrollments
  FOR SELECT
  USING (branch_id = auth.jwt() ->> 'branch_id');

-- Example: Chain Owner can see all branches
CREATE POLICY "chain_owner_sees_all_branches"
  ON enrollments
  FOR SELECT
  USING (
    (auth.jwt() ->> 'role' = 'chain_owner') OR
    (branch_id = auth.jwt() ->> 'branch_id')
  );

-- Example: Accountant can see all enrollments (for consolidation)
CREATE POLICY "accountant_sees_all_chains"
  ON enrollments
  FOR SELECT
  USING (auth.jwt() ->> 'role' = 'accountant');
```

**Applied to these tables:**
- `enrollments` — students signed up for classes
- `students` — student profile data
- `classes` — class definitions and schedules
- `attendance` — per-session attendance records
- `payments` — tuition payment transactions
- `commissions` — commission earnings and payouts
- `expenses` — operational expenses (salary, rent, etc.)
- `audit_logs` — financial transaction audit trail

**Key insight:** If a developer forgets to check `role` in application code, RLS still prevents unauthorized access. The database is the ultimate source of truth.

---

### 3.3 Multi-Branch Tenancy Model

**Design:** Single PostgreSQL database, multiple chains and branches, isolated via RLS.

```
EduFlow Database
│
├─ Chain A (CEO owns all branches in this chain)
│  ├─ Branch 1 (Hanoi, 500 students)
│  │  ├─ Class A1 (Group English, Mon/Wed/Fri)
│  │  ├─ Class A2 (IELTS Prep, Tue/Thu)
│  │  └─ Enrollments (50 students)
│  │
│  └─ Branch 2 (Ho Chi Minh, 300 students)
│     ├─ Class B1 (Private lessons)
│     └─ Enrollments (30 students)
│
└─ Chain B (different CEO, independent financials)
   ├─ Branch 3 (Da Nang, 100 students)
   └─ Branch 4 (Hue, 80 students)
```

**Every table has these columns:**

| Column | Type | Purpose |
|--------|------|---------|
| `id` | UUID | Unique identifier |
| `chain_id` | UUID | Which chain owns this data |
| `branch_id` | UUID | Which branch within the chain |
| `created_at` | TIMESTAMP | Audit trail |
| `updated_at` | TIMESTAMP | Audit trail |
| (domain-specific columns) | ... | e.g., `student_id`, `amount`, etc. |

**Example: `enrollments` table**

```sql
CREATE TABLE enrollments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  chain_id UUID NOT NULL REFERENCES chains(id),
  branch_id UUID NOT NULL REFERENCES branches(id),
  student_id UUID NOT NULL REFERENCES students(id),
  class_id UUID NOT NULL REFERENCES classes(id),
  tuition BIGINT NOT NULL,  -- in VND (cents)
  payment_terms JSONB,  -- { "upfront_pct": 50, "remainder_due_week": 4 }
  status TEXT DEFAULT 'active',  -- 'active', 'on_leave', 'dropped', 'graduated'
  created_at TIMESTAMP DEFAULT now(),
  updated_at TIMESTAMP DEFAULT now()
);

-- RLS Policy: Branch managers see only their branch
CREATE POLICY "enrollments_branch_isolation"
  ON enrollments FOR SELECT
  USING (branch_id = auth.jwt() ->> 'branch_id');
```

**Data isolation strategy:**

1. **Branch Manager** (Branch 1, Hanoi) logs in
   - JWT claims: `{ role: "branch_manager", branch_id: "branch-1-uuid", chain_id: "chain-a-uuid" }`
   - Query: `SELECT * FROM enrollments`
   - RLS filters: `WHERE branch_id = 'branch-1-uuid'`
   - Result: Only sees 50 students enrolled in Branch 1

2. **Chain Owner** (Chain A) logs in
   - JWT claims: `{ role: "chain_owner", branch_id: null, chain_id: "chain-a-uuid" }`
   - Query: `SELECT * FROM enrollments`
   - RLS filters: `WHERE chain_id = 'chain-a-uuid'` (sees all branches in Chain A)
   - Result: Sees 50 + 30 = 80 students across both branches

3. **Accountant** (Chain A) logs in
   - JWT claims: `{ role: "accountant", branch_id: null, chain_id: "chain-a-uuid" }`
   - Query: `SELECT * FROM enrollments`
   - RLS filters: `WHERE chain_id = 'chain-a-uuid'`
   - Result: Sees all enrollments for consolidated accounting

---

## 4. Authentication & Authorization Flow for All 7 Roles

```
┌─────────────────────────────────────────────────────────────────────────┐
│  LOGIN STEP 1: Email + OTP                                              │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  User enters email → Supabase sends OTP → User enters OTP → JWT issued  │
│                                                                          │
└───────────────────────────────┬─────────────────────────────────────────┘
                                ↓
         ┌──────────────────────────────────────────────────────┐
         │  LOGIN STEP 2: Middleware reads JWT & extracts role  │
         └────────────────┬─────────────────────────────────────┘
                          ↓
    ┌─────────────────────────────────────────────────────────────────────┐
    │  ROLE-BASED ROUTING (Next.js middleware)                           │
    │                                                                     │
    │  if (role === 'chain_owner')        → /chain-owner/dashboard      │
    │  if (role === 'branch_manager')     → /branch-manager/dashboard   │
    │  if (role === 'sales')              → /sales/dashboard             │
    │  if (role === 'teacher')            → /teacher/dashboard           │
    │  if (role === 'accountant')         → /accountant/dashboard        │
    │  if (role === 'parent')             → /parent/dashboard            │
    │  if (role === 'student')            → /student/dashboard           │
    │                                                                     │
    └────────────┬─────────────────────────────────────────────────────┘
                 ↓
    ┌────────────────────────────────────────────────────────────────────┐
    │  DASHBOARD-SPECIFIC VIEWS (Authorized by RLS)                     │
    │                                                                    │
    │  CHAIN OWNER                       BRANCH MANAGER                 │
    │  ├─ Revenue by branch (P&L)        ├─ Branch dashboard           │
    │  ├─ Commission rules               ├─ Class schedule board       │
    │  ├─ Exception reports              ├─ Make-up requests           │
    │  ├─ Branch lifecycle (open/close)  ├─ Teacher leave approval     │
    │  └─ Consolidated reports           └─ Student lookup             │
    │                                                                    │
    │  SALES CONSULTANT                  TEACHER                        │
    │  ├─ Lead pipeline                  ├─ Schedule (next 4 weeks)    │
    │  ├─ Enrollment list                ├─ Attendance & feedback      │
    │  ├─ Commission tracker             ├─ Leave request form          │
    │  └─ Claw-back notices              ├─ Leave balance              │
    │                                    └─ Commission view (if appl.) │
    │                                                                    │
    │  ACCOUNTANT                        PARENT                         │
    │  ├─ Revenue ledger                 ├─ Child progress             │
    │  ├─ Commission calculator          ├─ Tuition balance            │
    │  ├─ Commission reconciliation      ├─ Schedule (4 weeks ahead)   │
    │  ├─ Expense tracker                ├─ Make-up request            │
    │  ├─ Payment status tracker         ├─ Zalo OA link (teacher)     │
    │  ├─ Misa export                    └─ Payment link               │
    │  ├─ VAT report                                                    │
    │  └─ Bank reconciliation            STUDENT (16+)                 │
    │                                    ├─ Progress dashboard          │
    │                                    ├─ Schedule (4 weeks)          │
    │                                    ├─ Credit balance              │
    │                                    ├─ Make-up request             │
    │                                    └─ Private lesson booking      │
    │                                                                    │
    └────────────┬─────────────────────────────────────────────────────┘
                 ↓
    ┌────────────────────────────────────────────────────────────────────┐
    │  ALL QUERIES FILTERED BY RLS (Database layer)                      │
    │                                                                    │
    │  Example: Branch Manager requests /branch-manager/students        │
    │  ├─ RSC queries: SELECT * FROM students                           │
    │  ├─ RLS filters: WHERE branch_id = 'branch-1-uuid'               │
    │  ├─ Result: Only sees 500 students in their branch                │
    │  └─ Even if query logic is wrong, RLS prevents data leak          │
    │                                                                    │
    └────────────────────────────────────────────────────────────────────┘
```

---

## 5. Key Data Flows

### 5.1 Enrollment → Payment → Commission Flow

This flow demonstrates how data moves through the system and where business logic is enforced.

```
┌─────────────────────────────────────────────────────────────────────────┐
│  STEP 1: Sales Consultant creates enrollment                            │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  Form: Create Enrollment                                                │
│  ├─ Student: Tran Van A                                                 │
│  ├─ Class: Group English A1 (12 weeks, 12M VND tuition)                 │
│  ├─ Payment terms: 50% upfront, 50% by week 4                           │
│  └─ Consultant commission rate: 10% (configured by chain owner)         │
│                                                                          │
│  Server Action: createEnrollment(formData)                              │
│  ├─ Validate with Zod: student exists, class exists, tuition > 0        │
│  ├─ Insert into enrollments table:                                      │
│  │  {                                                                    │
│  │    id: 'enr-001',                                                    │
│  │    student_id: 'stu-a',                                              │
│  │    class_id: 'cls-a1',                                               │
│  │    tuition: 12000000,                                                │
│  │    payment_terms: { upfront_pct: 50, remainder_due_week: 4 },       │
│  │    status: 'active',                                                 │
│  │    branch_id: 'branch-1'  ← RLS: branch_manager can access          │
│  │  }                                                                    │
│  │                                                                       │
│  └─ Trigger: calc_initial_commission fires                              │
│     ├─ Calculates earned commission: 12M × 10% = 1.2M VND               │
│     ├─ Inserts into commissions table:                                  │
│     │  {                                                                │
│     │    id: 'com-001',                                                 │
│     │    enrollment_id: 'enr-001',                                      │
│     │    user_id: 'sales-consultant-uuid',                              │
│     │    earned_amount: 1200000,                                        │
│     │    paid_amount: 0,                                                │
│     │    status: 'pending',  ← Not yet paid (awaiting full payment)    │
│     │    claw_back: false                                               │
│     │  }                                                                │
│     │                                                                   │
│     └─ Sales consultant dashboard shows: "Earned: 1.2M (Pending)"       │
│                                                                          │
└─────────────────────────────────┬──────────────────────────────────────┘
                                  ↓
┌─────────────────────────────────────────────────────────────────────────┐
│  STEP 2: Parent/Student makes first payment (50% = 6M VND)              │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  Accountant records payment in Revenue Ledger                           │
│  ├─ Student: Tran Van A                                                 │
│  ├─ Enrollment: enr-001                                                 │
│  ├─ Amount: 6,000,000 VND                                               │
│  └─ Date: 2026-05-20                                                    │
│                                                                          │
│  Server Action: recordPayment(enrollmentId, amount)                     │
│  ├─ Validate: amount > 0, enrollment exists, outstanding balance OK     │
│  ├─ Insert into payments table:                                         │
│  │  {                                                                    │
│  │    id: 'pay-001',                                                    │
│  │    enrollment_id: 'enr-001',                                         │
│  │    amount: 6000000,                                                  │
│  │    method: 'bank_transfer',                                          │
│  │    status: 'completed'                                               │
│  │  }                                                                    │
│  │                                                                       │
│  └─ Update enrollments table:                                           │
│     payment_status = 'partially_paid' (50% received, 50% pending)       │
│                                                                          │
│  ✗ Commission is NOT yet paid (still pending full payment)              │
│    Sales consultant dashboard shows: "Earned: 1.2M (Pending)"           │
│                                                                          │
└─────────────────────────────────┬──────────────────────────────────────┘
                                  ↓
┌─────────────────────────────────────────────────────────────────────────┐
│  STEP 3: Parent makes final payment (50% = 6M VND) by week 4            │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  Accountant records second payment                                      │
│  ├─ Enrollment: enr-001                                                 │
│  ├─ Amount: 6,000,000 VND                                               │
│  └─ Date: 2026-05-27                                                    │
│                                                                          │
│  Server Action: recordPayment(enrollmentId, 6000000)                    │
│  ├─ Insert into payments table (second payment)                         │
│  └─ Update enrollments.payment_status = 'fully_paid' (100% received)    │
│                                                                          │
│  Trigger: update_commission_on_full_payment fires                       │
│  ├─ Query commissions table where enrollment_id = 'enr-001'             │
│  ├─ Update: status = 'paid' (now eligible for payout)                   │
│  ├─ Log to audit_logs: "Commission paid for enr-001, amount: 1.2M"      │
│  └─ Sales consultant dashboard shows: "Paid: 1.2M ✓"                    │
│                                                                          │
└─────────────────────────────────┬──────────────────────────────────────┘
                                  ↓
┌─────────────────────────────────────────────────────────────────────────┐
│  STEP 4: Student drops before 4 sessions (CLAW-BACK scenario)           │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  Teacher records attendance (student has attended 2 sessions)           │
│  Branch Manager marks enrollment: status = 'dropped'                    │
│                                                                          │
│  Trigger: check_claw_back_eligibility fires                             │
│  ├─ Count sessions attended: 2                                          │
│  ├─ Check: 2 < 4? Yes → trigger claw-back                               │
│  ├─ Update commissions table:                                           │
│  │  {                                                                    │
│  │    status: 'paid',                                                   │
│  │    claw_back: true,                                                  │
│  │    paid_amount: 0,  ← Reversal: was 1.2M, now 0                     │
│  │    claw_back_reason: 'Student dropped after 2 sessions'              │
│  │  }                                                                    │
│  │                                                                       │
│  └─ Notify sales consultant:                                            │
│     "Commission clawed back for enr-001 — student dropped after         │
│      2 sessions (< 4 threshold). Amount: 1.2M VND reversed."            │
│                                                                          │
│  Sales consultant dashboard shows: "Clawed Back: -1.2M"                 │
│                                                                          │
└─────────────────────────────────────────────────────────────────────────┘
```

### 5.2 Attendance → Credit Deduction Flow

```
┌─────────────────────────────────────────────────────────────────────────┐
│  STEP 1: Teacher marks student absent                                   │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  Teacher opens Attendance Form for Class A1 session (2026-05-20)         │
│  ├─ Student: Tran Van A                                                 │
│  ├─ Marks: ABSENT                                                        │
│  └─ Feedback: (optional comment)                                        │
│                                                                          │
│  Server Action: recordAttendance(classId, studentId, status)            │
│  ├─ Validate: class exists, student enrolled, session date is past      │
│  ├─ Insert into attendance table:                                       │
│  │  {                                                                    │
│  │    id: 'att-001',                                                    │
│  │    enrollment_id: 'enr-001',                                         │
│  │    class_id: 'cls-a1',                                               │
│  │    student_id: 'stu-a',                                              │
│  │    status: 'absent',                                                 │
│  │    feedback_score: null,                                             │
│  │    feedback_comment: '',                                             │
│  │    session_date: '2026-05-20',                                       │
│  │    locked: true  ← Can't edit after session date                     │
│  │  }                                                                    │
│  │                                                                       │
│  └─ Trigger: add_makeup_credit fires                                    │
│     ├─ Check: is_absence? Yes → add 1 credit                            │
│     ├─ Query or insert into student_credits table:                      │
│     │  {                                                                │
│     │    student_id: 'stu-a',                                           │
│     │    enrollment_id: 'enr-001',                                      │
│     │    credit_balance: 1,  ← Can be used for make-up session          │
│     │    reason: 'make_up_from_absence'                                 │
│     │  }                                                                │
│     │                                                                   │
│     └─ Notify parent: "Your child was marked absent on 2026-05-20.      │
│        1 make-up credit has been added. Request make-up via portal."    │
│                                                                          │
└─────────────────────────────────┬──────────────────────────────────────┘
                                  ↓
┌─────────────────────────────────────────────────────────────────────────┐
│  STEP 2: Parent/Student requests make-up session                        │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  Parent Portal → Make-up Request button                                 │
│  ├─ Missed session: 2026-05-20 (Group English A1)                       │
│  ├─ Available slots (next 2 weeks):                                     │
│  │  ├─ Mon 2026-05-27 (Group English A1) — 15/20 capacity               │
│  │  ├─ Wed 2026-05-29 (Group English A1) — 18/20 capacity               │
│  │  └─ Thu 2026-05-30 (IELTS Prep B2) — 8/15 capacity                   │
│  └─ Select: Wed 2026-05-29, Group English A1                            │
│                                                                          │
│  Server Action: requestMakeUp(enrollmentId, desiredSlot)                │
│  ├─ Validate:                                                            │
│  │  ├─ Student has credit_balance >= 1? Yes                             │
│  │  ├─ Desired slot has capacity? Yes (18 < 20)                         │
│  │  ├─ Desired slot not in past? Yes                                    │
│  │  └─ Student not already enrolled in that slot? Yes                   │
│  ├─ Insert into makeup_requests table:                                  │
│  │  {                                                                    │
│  │    id: 'mkup-001',                                                   │
│  │    enrollment_id: 'enr-001',                                         │
│  │    absent_session_id: 'att-001',                                     │
│  │    requested_slot_id: 'cls-a1-2026-05-29',                           │
│  │    status: 'pending',  ← Awaiting branch manager approval             │
│  │    requested_by: 'parent',                                           │
│  │    created_at: now()                                                 │
│  │  }                                                                    │
│  │                                                                       │
│  └─ Notify branch manager: "Make-up request for Tran Van A              │
│                             (Wed 2026-05-29, Group A1)"                 │
│                                                                          │
└─────────────────────────────────┬──────────────────────────────────────┘
                                  ↓
┌─────────────────────────────────────────────────────────────────────────┐
│  STEP 3: Branch manager approves make-up request                        │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  Branch Manager Dashboard → Make-up Requests                            │
│  ├─ Request: Tran Van A (Wed 2026-05-29)                                │
│  ├─ Credit balance: 1                                                    │
│  └─ Approve / Deny buttons                                              │
│                                                                          │
│  Branch Manager clicks: Approve                                         │
│                                                                          │
│  Server Action: approveMakeUp(makeupRequestId)                          │
│  ├─ Update makeup_requests: status = 'approved'                         │
│  ├─ Add student to roster for Wed 2026-05-29 session                    │
│  │  (Insert into attendance table for that future session)              │
│  ├─ ✗ Do NOT deduct credit yet (will deduct when session attended)      │
│  └─ Notify parent: "Make-up approved for Wed 2026-05-29!"               │
│                                                                          │
└─────────────────────────────────┬──────────────────────────────────────┘
                                  ↓
┌─────────────────────────────────────────────────────────────────────────┐
│  STEP 4: Student attends make-up session                                │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  Teacher marks attendance for Wed 2026-05-29 session                    │
│  ├─ Student: Tran Van A                                                 │
│  ├─ Status: PRESENT                                                      │
│  └─ Feedback: "Good participation"                                      │
│                                                                          │
│  Server Action: recordAttendance(classId, studentId, 'present')         │
│  ├─ Insert into attendance table for this session                       │
│  ├─ Trigger: deduct_makeup_credit fires                                 │
│  │  ├─ Check: is this attendance for a make-up slot? Yes                │
│  │  ├─ Deduct 1 credit from student_credits:                            │
│  │  │  {                                                                │
│  │  │    student_id: 'stu-a',                                           │
│  │  │    credit_balance: 0,  ← Was 1, now 0                            │
│  │  │    reason: 'used_for_makeup'                                      │
│  │  │  }                                                                │
│  │  │                                                                   │
│  │  └─ Update makeup_requests: status = 'used'                          │
│  │                                                                       │
│  └─ Notify parent: "Make-up session attended! Credit deducted."         │
│                                                                          │
│  ✓ Flow complete: absence → +1 credit → approve → use → -1 credit      │
│                                                                          │
└─────────────────────────────────────────────────────────────────────────┘
```

### 5.3 Teacher Leave Request Flow

```
┌─────────────────────────────────────────────────────────────────────────┐
│  STEP 1: Teacher submits leave request                                  │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  Teacher Portal → Leave Request Form                                    │
│  ├─ Leave type: Vacation                                                │
│  ├─ From: 2026-06-10                                                    │
│  ├─ To: 2026-06-14 (5 days)                                              │
│  ├─ Reason: Family trip                                                 │
│  ├─ Preferred substitute: Nguyen Van B (available?)                      │
│  └─ Submit                                                              │
│                                                                          │
│  Server Action: createLeaveRequest(formData)                            │
│  ├─ Validate:                                                            │
│  │  ├─ Teacher exists, has leave balance > 5? Check policy              │
│  │  ├─ From/To dates valid? Yes                                         │
│  │  ├─ Substitute available for entire period? Check substitute's       │
│  │  │  availability calendar                                            │
│  │  └─ No conflicting classes? Query classes table for teacher's        │
│  │     assigned classes on those dates                                  │
│  │                                                                       │
│  ├─ If substitute unavailable for any date:                             │
│  │  ├─ Return error: "Substitute unavailable on 2026-06-11"             │
│  │  └─ Teacher must select different dates or substitute                │
│  │                                                                       │
│  ├─ If all validation passes, insert leave_requests table:              │
│  │  {                                                                    │
│  │    id: 'lr-001',                                                     │
│  │    teacher_id: 'teacher-uuid',                                       │
│  │    from_date: '2026-06-10',                                          │
│  │    to_date: '2026-06-14',                                            │
│  │    substitute_teacher_id: 'substitute-uuid',                         │
│  │    reason: 'Family trip',                                            │
│  │    status: 'pending',  ← Awaiting branch manager approval             │
│  │    created_at: now()                                                 │
│  │  }                                                                    │
│  │                                                                       │
│  └─ Trigger: check_conflicts fires                                      │
│     ├─ Find all classes assigned to teacher during 2026-06-10 to 14     │
│     ├─ Expected: [Class A1 (Mon), Class B1 (Tue), Class A2 (Thu)]       │
│     └─ Attach to leave_requests as conflict list (for manager preview)  │
│                                                                          │
│  ✓ Notify branch manager: "Leave request from Teacher A (June 10-14)    │
│                           Substitute: Teacher B. 3 classes affected."    │
│                                                                          │
└─────────────────────────────────┬──────────────────────────────────────┘
                                  ↓
┌─────────────────────────────────────────────────────────────────────────┐
│  STEP 2: Branch manager approves/denies leave request                   │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  Branch Manager Dashboard → Leave Requests                              │
│  ├─ Request: Teacher A (June 10-14)                                     │
│  ├─ Substitute: Teacher B                                               │
│  ├─ Affected classes: 3                                                 │
│  └─ Approve / Deny buttons                                              │
│                                                                          │
│  Branch Manager clicks: Approve                                         │
│                                                                          │
│  Server Action: approveLeaveRequest(leaveRequestId)                     │
│  ├─ Update leave_requests: status = 'approved'                          │
│  ├─ For each affected class during the leave period:                    │
│  │  ├─ Update class roster: change teacher from A → substitute B        │
│  │  ├─ Notify students + parents: "Your class (Mon Jun 10) will be      │
│  │  │                              taught by substitute Teacher B"       │
│  │  └─ Update class schedule display                                    │
│  │                                                                       │
│  ├─ Deduct leave days from teacher's leave_balance:                     │
│  │  leave_balance = leave_balance - 5                                   │
│  │                                                                       │
│  └─ Notify teacher: "Leave request approved (June 10-14).               │
│                      Substitute: Teacher B. 5 days deducted."           │
│                                                                          │
│  Alternative: Manager denies leave                                      │
│  ├─ Update leave_requests: status = 'denied'                            │
│  ├─ Reason: (manager must provide)                                      │
│  └─ Notify teacher: "Leave request denied. Reason: Insufficient         │
│                      substitute coverage."                              │
│                                                                          │
└─────────────────────────────────┬──────────────────────────────────────┘
                                  ↓
┌─────────────────────────────────────────────────────────────────────────┐
│  STEP 3: During leave period, substitute teaches the classes            │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  Monday 2026-06-10, Class A1                                            │
│  ├─ Teacher assigned: Teacher B (substitute)                            │
│  ├─ Students see in schedule: "Teacher B will lead this session"        │
│  ├─ After class, Teacher B records attendance + feedback                │
│  └─ Data logged normally (no special flag for substitute)               │
│                                                                          │
│  Teacher A's leave_balance:                                             │
│  ├─ Started with: 10 days                                               │
│  ├─ Leave request: -5 days                                              │
│  └─ Current balance: 5 days                                             │
│                                                                          │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 6. Data Model Overview

**Organized by domain:**

### Organization & Users

```
chains
├─ id (UUID, PK)
├─ name (VARCHAR)
├─ owner_id (UUID, FK to auth.users)
├─ created_at

branches
├─ id (UUID, PK)
├─ chain_id (UUID, FK to chains)
├─ name (VARCHAR)
├─ address (VARCHAR)
├─ phone (VARCHAR)
├─ status (ENUM: 'active', 'inactive')
├─ created_at

user_profiles
├─ id (UUID, PK, FK to auth.users)
├─ chain_id (UUID, FK to chains)
├─ branch_id (UUID, FK to branches, nullable for chain-level roles)
├─ role (ENUM: 'chain_owner', 'branch_manager', 'sales', 'teacher', 'accountant', 'parent', 'student')
├─ full_name (VARCHAR)
├─ email (VARCHAR, unique)
├─ phone (VARCHAR, nullable)
├─ created_at
```

### Students & Enrollment

```
students
├─ id (UUID, PK)
├─ chain_id (UUID, FK to chains)
├─ branch_id (UUID, FK to branches)
├─ first_name (VARCHAR)
├─ last_name (VARCHAR)
├─ email (VARCHAR, nullable)
├─ phone (VARCHAR, nullable)
├─ date_of_birth (DATE, nullable)
├─ parent_id (UUID, FK to user_profiles, nullable)
├─ created_at

enrollments
├─ id (UUID, PK)
├─ chain_id (UUID, FK to chains)
├─ branch_id (UUID, FK to branches)
├─ student_id (UUID, FK to students)
├─ class_id (UUID, FK to classes)
├─ tuition (BIGINT) — in VND, cents
├─ payment_terms (JSONB) — { upfront_pct: 50, remainder_due_week: 4 }
├─ status (ENUM: 'active', 'on_leave', 'dropped', 'graduated')
├─ payment_status (ENUM: 'unpaid', 'partial', 'fully_paid')
├─ sessions_attended (INT) — auto-calculated, used for claw-back check
├─ created_at
├─ updated_at
```

### Classes & Schedules

```
classes
├─ id (UUID, PK)
├─ chain_id (UUID, FK to chains)
├─ branch_id (UUID, FK to branches)
├─ name (VARCHAR) — e.g., "Group English A1"
├─ teacher_id (UUID, FK to user_profiles, nullable for unassigned)
├─ curriculum_type (ENUM: 'group', 'private', 'ielts', 'business')
├─ tuition_per_student (BIGINT) — in VND
├─ capacity (INT)
├─ schedule (JSONB) — { days: ['MON', 'WED', 'FRI'], time: '19:00', duration_minutes: 60 }
├─ start_date (DATE)
├─ end_date (DATE)
├─ status (ENUM: 'planning', 'active', 'completed', 'cancelled')
├─ created_at
├─ updated_at

class_sessions
├─ id (UUID, PK)
├─ class_id (UUID, FK to classes)
├─ session_date (DATE)
├─ session_time (TIME)
├─ room (VARCHAR, nullable)
├─ created_at
```

### Attendance & Progress

```
attendance
├─ id (UUID, PK)
├─ chain_id (UUID, FK to chains)
├─ branch_id (UUID, FK to branches)
├─ enrollment_id (UUID, FK to enrollments)
├─ class_id (UUID, FK to classes)
├─ student_id (UUID, FK to students)
├─ session_date (DATE)
├─ status (ENUM: 'present', 'absent', 'excused', 'makeup')
├─ feedback_score (INT, nullable) — 1-10 scale
├─ feedback_comment (TEXT, nullable)
├─ locked (BOOLEAN) — true after session date (immutable)
├─ created_at
├─ updated_at

student_credits
├─ id (UUID, PK)
├─ student_id (UUID, FK to students)
├─ branch_id (UUID, FK to branches)
├─ enrollment_id (UUID, FK to enrollments)
├─ credit_balance (INT)
├─ reason (ENUM: 'enrolled_allocation', 'makeup_from_absence', 'purchased', 'used_for_makeup', 'expired')
├─ transaction_date (DATE)
├─ created_at
```

### Payments & Commissions

```
payments
├─ id (UUID, PK)
├─ chain_id (UUID, FK to chains)
├─ branch_id (UUID, FK to branches)
├─ enrollment_id (UUID, FK to enrollments)
├─ amount (BIGINT) — in VND
├─ payment_method (ENUM: 'cash', 'bank_transfer', 'ewallet', 'credit')
├─ payment_date (DATE)
├─ recorded_by (UUID, FK to user_profiles) — accountant who logged it
├─ status (ENUM: 'pending', 'completed', 'refunded')
├─ receipt_file (VARCHAR, nullable) — S3 URL to receipt PDF
├─ created_at

commissions
├─ id (UUID, PK)
├─ chain_id (UUID, FK to chains)
├─ branch_id (UUID, FK to branches)
├─ enrollment_id (UUID, FK to enrollments)
├─ user_id (UUID, FK to user_profiles) — sales consultant or teacher
├─ earned_amount (BIGINT) — calculated at enrollment
├─ paid_amount (BIGINT) — set when fully_paid status achieved
├─ status (ENUM: 'pending', 'paid', 'disputed')
├─ claw_back (BOOLEAN) — true if student dropped < 4 sessions
├─ claw_back_reason (VARCHAR, nullable)
├─ claw_back_date (DATE, nullable)
├─ created_at
├─ updated_at
```

### Teacher Management

```
teachers
├─ id (UUID, PK, FK to user_profiles)
├─ chain_id (UUID, FK to chains)
├─ branch_id (UUID, FK to branches)
├─ contract_type (ENUM: 'fulltime', 'parttime', 'freelance')
├─ specialties (TEXT[]) — e.g., ['IELTS', 'Business English']
├─ leave_balance (INT) — remaining days/sessions in academic year
├─ created_at

teacher_availability
├─ id (UUID, PK)
├─ teacher_id (UUID, FK to teachers)
├─ unavailable_from (DATE)
├─ unavailable_to (DATE)
├─ reason (VARCHAR, nullable)
├─ created_at

leave_requests
├─ id (UUID, PK)
├─ chain_id (UUID, FK to chains)
├─ branch_id (UUID, FK to branches)
├─ teacher_id (UUID, FK to teachers)
├─ from_date (DATE)
├─ to_date (DATE)
├─ substitute_teacher_id (UUID, FK to teachers)
├─ reason (VARCHAR)
├─ status (ENUM: 'pending', 'approved', 'denied', 'used')
├─ denied_reason (VARCHAR, nullable)
├─ created_at
```

### Make-up Requests

```
makeup_requests
├─ id (UUID, PK)
├─ chain_id (UUID, FK to chains)
├─ branch_id (UUID, FK to branches)
├─ enrollment_id (UUID, FK to enrollments)
├─ absent_session_id (UUID, FK to attendance)
├─ requested_slot_id (UUID, FK to class_sessions)
├─ status (ENUM: 'pending', 'approved', 'denied', 'used')
├─ requested_by (ENUM: 'student', 'parent', 'manager')
├─ manager_response (VARCHAR, nullable)
├─ created_at
```

### Accounting & Expenses

```
expenses
├─ id (UUID, PK)
├─ chain_id (UUID, FK to chains)
├─ branch_id (UUID, FK to branches)
├─ amount (BIGINT) — in VND
├─ category (ENUM: 'salary', 'rent', 'utilities', 'marketing', 'materials', 'other')
├─ description (VARCHAR)
├─ status (ENUM: 'pending', 'approved', 'paid')
├─ invoice_file (VARCHAR, nullable) — S3 URL
├─ created_at
├─ updated_at

audit_logs
├─ id (UUID, PK)
├─ chain_id (UUID, FK to chains)
├─ table_name (VARCHAR) — which table was changed
├─ action (VARCHAR) — 'INSERT', 'UPDATE', 'DELETE'
├─ old_data (JSONB) — previous values (for updates/deletes)
├─ new_data (JSONB) — new values (for inserts/updates)
├─ user_id (UUID, FK to auth.users)
├─ ip_address (VARCHAR, nullable)
├─ created_at — immutable, indexed for compliance
```

---

## 7. API Boundary Decisions

### Server Actions vs Route Handlers

**Server Actions (for mutations):**
- Form submission: enrollment, payment, attendance, leave request
- Validation with Zod, insert/update/delete via Supabase
- Automatic RLS enforcement
- Response: JSON or error

**Route Handlers (for custom reads/exports):**
- CSV export (Misa-compatible): `GET /api/export/misa?branch_id=X&month=2026-05`
- PDF generation (attendance report): `GET /api/reports/attendance?class_id=X&month=2026-05`
- Streaming large datasets: `GET /api/transactions/list?skip=0&limit=100`
- Webhooks (v2): `POST /api/webhooks/zalo` for Zalo OA messages

**RSC vs Client Component:**
- RSC: Dashboard pages, data fetching (server-rendered)
- Client Component: Modal dialogs, form state, interactive elements (client-rendered)

---

## 8. Security Architecture

### 8.1 Authentication & Secrets

**Secrets management:**
- Environment variables only (`.env.local`, Vercel dashboard)
- Never hardcoded in code or committed to git
- Required secrets:
  - `NEXT_PUBLIC_SUPABASE_URL` — public, safe in code
  - `NEXT_PUBLIC_SUPABASE_ANON_KEY` — public (limited by RLS)
  - `SUPABASE_SERVICE_KEY` — secret, server-only (bypasses RLS for migrations)

**JWT Verification:**
- Middleware reads JWT from httpOnly cookie
- Verifies signature with Supabase public key
- Extracts claims: `role`, `branch_id`, `chain_id`
- Invalid tokens → redirect to `/login`

**Rate Limiting:**
- Supabase Auth rate limits OTP: 3 per hour per email
- Prevents brute-force attempts on passwordless auth

### 8.2 Authorization (RLS Policies)

**Principle:** Data is inaccessible unless RLS policy explicitly allows it.

**Example policies:**

```sql
-- Branch Manager can only see enrollments in their branch
CREATE POLICY "branch_manager_enrollments"
  ON enrollments
  FOR SELECT
  USING (branch_id = auth.jwt() ->> 'branch_id');

-- Chain Owner can see all enrollments in their chain
CREATE POLICY "chain_owner_enrollments"
  ON enrollments
  FOR SELECT
  USING (
    (auth.jwt() ->> 'role' = 'chain_owner') AND
    (chain_id = auth.jwt() ->> 'chain_id')
  );

-- Accountant can see all enrollments (for consolidation)
CREATE POLICY "accountant_enrollments"
  ON enrollments
  FOR SELECT
  USING (auth.jwt() ->> 'role' = 'accountant' AND chain_id = auth.jwt() ->> 'chain_id');

-- Teacher can only see students in their assigned classes
CREATE POLICY "teacher_students"
  ON students
  FOR SELECT
  USING (
    id IN (
      SELECT student_id FROM enrollments
      WHERE class_id IN (
        SELECT id FROM classes WHERE teacher_id = auth.uid()
      )
    )
  );

-- Parent can only see their own child's data
CREATE POLICY "parent_own_child"
  ON students
  FOR SELECT
  USING (parent_id = auth.uid());

-- Student can only see their own data
CREATE POLICY "student_own_data"
  ON students
  FOR SELECT
  USING (id = auth.uid());
```

**Applied to all sensitive tables:**
- `enrollments`, `students`, `classes`, `attendance`, `payments`, `commissions`, `expenses`, `audit_logs`

### 8.3 Input Validation (Zod)

**Every Server Action validates input:**

```typescript
import { z } from 'zod';

const createEnrollmentSchema = z.object({
  studentId: z.string().uuid('Invalid student ID'),
  classId: z.string().uuid('Invalid class ID'),
  tuition: z.number().int().positive('Tuition must be positive'),
  paymentTerms: z.object({
    upfrontPct: z.number().int().min(0).max(100),
    remainderDueWeek: z.number().int().positive(),
  }),
});

export async function createEnrollment(data: unknown) {
  const validated = createEnrollmentSchema.parse(data); // Throws on invalid input
  const { data: result } = await supabase.from('enrollments').insert(validated);
  return result;
}
```

**Prevents:**
- SQL injection (Supabase client uses parameterized queries)
- Type coercion attacks (Zod enforces strict types)
- Missing required fields
- Out-of-range values (e.g., tuition = 0)

### 8.4 Data Encryption

**In Transit (TLS):**
- All HTTPS (http → https redirect)
- TLS 1.2+ enforced
- Secure httpOnly cookies (never accessible to JavaScript)

**At Rest (Supabase):**
- PostgreSQL: Supabase manages encryption (AES-256)
- Storage: S3-compatible, server-side encryption
- Backups: Daily, encrypted, 7-day retention

**Sensitive Fields:**
- Student names, phone, email — encrypted in Supabase
- Payment info — never stored (only transaction records stored)
- Commission amounts — logged with user who approved

### 8.5 Audit Trail (Compliance)

**Every financial transaction logged:**

```sql
-- Trigger on payments table
CREATE TRIGGER log_payment_change
  AFTER INSERT OR UPDATE OR DELETE ON payments
  FOR EACH ROW
  EXECUTE FUNCTION audit_log('payments');

-- Audit table stores immutable log
CREATE TABLE audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  table_name TEXT,
  action TEXT, -- 'INSERT', 'UPDATE', 'DELETE'
  old_data JSONB,
  new_data JSONB,
  user_id UUID REFERENCES auth.users(id),
  ip_address VARCHAR,
  created_at TIMESTAMP DEFAULT now()
);

-- Example query: all changes to a student's tuition
SELECT * FROM audit_logs
WHERE table_name = 'enrollments'
  AND new_data->>'student_id' = 'stu-a'
ORDER BY created_at DESC;
```

**Why immutable:**
- Locked after session date (attendance records can't be altered)
- Audit logs can only be read (no delete/update)
- Timestamp recorded server-side (not client-controlled)

### 8.6 OWASP Compliance

| OWASP Top 10 | Mitigation |
|--------------|-----------|
| **A01: Broken Access Control** | RLS policies on every table; no client-side auth checks |
| **A02: Cryptographic Failures** | TLS in transit, AES-256 at rest, no secrets in code |
| **A03: Injection** | Parameterized queries (Supabase client), Zod validation |
| **A04: Insecure Design** | Role-based access, JWT claims, audit logs by design |
| **A05: Security Misconfiguration** | Managed Supabase (no server config), environment vars for secrets |
| **A06: Vulnerable Components** | npm audit, pinned versions, regular updates |
| **A07: Authentication Failure** | Passwordless OTP, JWT verification in middleware |
| **A08: Software/Data Integrity** | git history, code review, signed commits |
| **A09: Logging/Monitoring** | Audit logs, Sentry (v2), structured logging |
| **A10: SSRF** | Only internal Supabase calls, no user-controlled URLs |

---

## 9. Observability & Monitoring

### 9.1 Server-Side Logging

**Structured logging with context:**

```typescript
import winston from 'winston';

const logger = winston.createLogger({
  format: winston.format.json(),
  transports: [
    new winston.transports.Console(),
    new winston.transports.File({ filename: 'error.log', level: 'error' }),
    new winston.transports.File({ filename: 'combined.log' }),
  ],
});

// Usage in Server Action
export async function recordPayment(enrollmentId: string, amount: number) {
  logger.info('Recording payment', { enrollmentId, amount, timestamp: new Date().toISOString() });
  
  try {
    const { data, error } = await supabase
      .from('payments')
      .insert({ enrollment_id: enrollmentId, amount });
    
    if (error) {
      logger.error('Payment recording failed', { error, enrollmentId, amount });
      throw new Error('Payment recording failed');
    }
    
    logger.info('Payment recorded successfully', { paymentId: data.id, amount });
    return data;
  } catch (err) {
    logger.error('Unexpected error in recordPayment', { err, enrollmentId });
    throw err;
  }
}
```

**Logs contain:**
- User ID (from JWT)
- Action (recordPayment, approveCommission, etc.)
- Data affected (amounts, IDs)
- Timestamp (server-side)
- Error details (if applicable)

### 9.2 Error Tracking (Sentry, v2+)

**Planned integrations:**
- JavaScript errors (client-side crashes)
- Server exceptions (Node.js/Next.js errors)
- Slow transactions (> 5s API calls)
- Rate limiting hits

### 9.3 Health Checks

**Endpoint: `GET /api/health`**

```typescript
export async function GET() {
  try {
    const { count, error } = await supabase
      .from('students')
      .select('id', { count: 'exact', head: true });
    
    if (error) throw error;
    
    return NextResponse.json({
      status: 'healthy',
      database: 'connected',
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json(
      { status: 'unhealthy', error: err.message },
      { status: 503 }
    );
  }
}
```

### 9.4 Database Monitoring (Supabase Dashboard)

**Available metrics:**
- Query performance (slow queries)
- Auth logins (OTP attempts, failures)
- Storage usage (S3-compatible bucket)
- Connection count (connection pool utilization)
- Backup status (daily, latest)

---

## 10. Scalability & Performance

### 10.1 Database Scaling

**Vercel Edge:**
- Automatic horizontal scaling (serverless)
- Cold starts < 100ms (Next.js 14 optimized)
- Edge caching (ISR, revalidatePath)

**Supabase PostgreSQL:**
- Managed service (Supabase handles backups, replication)
- Connection pooling (PgBouncer) — no connection storms
- Read replicas (v2+) — scale read-heavy queries
- Indexes on frequently-filtered columns (branch_id, chain_id, student_id)

### 10.2 Query Optimization

**Index Strategy:**

```sql
-- Frequently filtered columns
CREATE INDEX idx_enrollments_branch_id ON enrollments(branch_id);
CREATE INDEX idx_enrollments_student_id ON enrollments(student_id);
CREATE INDEX idx_enrollments_status ON enrollments(status);

-- Composite index for common queries
CREATE INDEX idx_enrollments_branch_student ON enrollments(branch_id, student_id);

-- Time-based indexes (for date range queries)
CREATE INDEX idx_payments_created_at ON payments(created_at DESC);
CREATE INDEX idx_attendance_session_date ON attendance(session_date DESC);

-- Audit trail
CREATE INDEX idx_audit_logs_user_id ON audit_logs(user_id);
CREATE INDEX idx_audit_logs_created_at ON audit_logs(created_at DESC);
```

**N+1 Query Prevention:**

```typescript
// Bad: N+1 query
const enrollments = await supabase.from('enrollments').select();
for (const e of enrollments) {
  const student = await supabase.from('students').select().eq('id', e.student_id).single();
  // N queries for N enrollments
}

// Good: Joined query
const enrollments = await supabase
  .from('enrollments')
  .select('*, students(name, email)'); // 1 query with joins
```

### 10.3 Caching Strategy

**ISR (Incremental Static Regeneration):**
- Dashboard pages cached for 5 minutes
- Revalidate on form submission: `revalidatePath('/chain-owner/dashboard')`

**HTTP Caching:**
```typescript
// Route Handler with cache headers
export async function GET(request: NextRequest) {
  const data = await fetchRevenue();
  
  return NextResponse.json(data, {
    headers: {
      'Cache-Control': 'public, max-age=300', // 5 min
    },
  });
}
```

### 10.4 Data Retention & Archival

**Sensitive data retention:**
- Audit logs: 3 years (compliance requirement)
- Payment records: 3 years (tax/accounting)
- Attendance: 1 year (educational)
- Sensitive PII: Delete on request (GDPR)

---

## 11. Deployment Architecture

### Vercel (Frontend)

**Deployment flow:**
1. Push to `main` branch
2. Vercel webhook triggered
3. Build: `next build` (TypeScript compile, bundle)
4. Test: ESLint, Playwright E2E (optional)
5. Deploy to Vercel edge (automatic on success)
6. Route to vercel.app domain (custom domain optional)

**Preview environments:**
- Each PR gets preview URL
- Environment variables copied from production
- Manual rollback available

### Supabase (Backend)

**Managed PostgreSQL:**
- Region: `ap-southeast-1` (Singapore, SEA latency)
- Auto-backups: Daily, 7-day retention
- Disaster recovery: Geo-redundant backup (if enabled)

**Database migrations:**
```bash
# Create migration
supabase migration new add_commission_column

# Apply locally
supabase db push

# Apply to production
supabase db push --db-url <production-connection-string>
```

**Auth configuration:**
- Email provider: Supabase managed
- OTP rate limit: 3 per hour per email
- Session duration: 24 hours (configurable)

---

## 12. Error Handling & Resilience

### Error Handling Patterns

**Server Actions:**
```typescript
export async function createEnrollment(data: FormData) {
  try {
    const validated = enrollmentSchema.parse(Object.fromEntries(data));
    const { data: result, error } = await supabase.from('enrollments').insert(validated);
    
    if (error) {
      logger.error('Supabase insert error', { error, data: validated });
      throw new Error('Failed to create enrollment. Please try again.');
    }
    
    revalidatePath('/branch-manager/enrollments');
    return { success: true, data: result };
  } catch (err) {
    logger.error('Unexpected error in createEnrollment', { err, data });
    return { success: false, error: err.message };
  }
}
```

**Client-side error boundary:**
```typescript
'use client';

import { ReactNode } from 'react';

export function ErrorBoundary({ error, children }: { error: Error; children: ReactNode }) {
  return (
    <div className="p-4 bg-red-50 border border-red-200 rounded">
      <h2 className="font-bold text-red-800">Something went wrong</h2>
      <p className="text-red-700">{error.message}</p>
    </div>
  );
}
```

**Business logic validation errors:**
```typescript
const paymentSchema = z.object({
  amount: z.number().positive(),
  enrollmentId: z.string().uuid(),
}).superRefine(async (data, ctx) => {
  const enrollment = await supabase
    .from('enrollments')
    .select('tuition, payments(amount)')
    .eq('id', data.enrollmentId)
    .single();
  
  const paid = enrollment.payments.reduce((sum, p) => sum + p.amount, 0);
  const outstanding = enrollment.tuition - paid;
  
  if (data.amount > outstanding) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: `Cannot pay ${data.amount}; outstanding is ${outstanding}`,
    });
  }
});
```

---

## 13. Development Workflow

### Code Standards

**File structure:**
```
app/
├─ (auth)/
│  ├─ login/
│  │  ├─ page.tsx
│  │  └─ actions.ts
│  └─ otp/
│     └─ page.tsx
├─ (dashboard)/
│  ├─ chain-owner/
│  ├─ branch-manager/
│  ├─ accountant/
│  └─ ...
├─ api/
│  ├─ export/
│  │  └─ misa/
│  │     └─ route.ts
│  └─ health/
│     └─ route.ts
├─ actions/
│  ├─ enrollment.ts
│  ├─ attendance.ts
│  ├─ payment.ts
│  └─ commission.ts
├─ components/
│  ├─ ui/ (shadcn/ui)
│  ├─ forms/
│  └─ dashboards/
├─ lib/
│  ├─ supabase.ts
│  ├─ commission.ts
│  ├─ credit.ts
│  ├─ zod-schemas.ts
│  └─ logger.ts
├─ __tests__/
│  ├─ commission.test.ts
│  └─ credit.test.ts
└─ e2e/
   ├─ enrollment.spec.ts
   └─ attendance.spec.ts
```

**Naming conventions:**
- Components: PascalCase (EnrollmentForm, DashboardHeader)
- Functions: camelCase (calculateCommission, recordPayment)
- Database tables: snake_case (enrollments, attendance_records)
- API routes: kebab-case (/api/export/misa, /api/health)

**No magic numbers:**
```typescript
// Bad
if (sessionsAttended < 4) { /* claw back */ }

// Good
const MIN_SESSIONS_FOR_COMMISSION = 4;
if (sessionsAttended < MIN_SESSIONS_FOR_COMMISSION) { /* claw back */ }
```

### Testing Strategy

**Vitest (unit tests):**
```typescript
import { describe, it, expect } from 'vitest';
import { calculateCommission } from '@/lib/commission';

describe('Commission Calculation', () => {
  it('should calculate 10% when fully paid', () => {
    expect(calculateCommission(1000000, 1.0)).toBe(100000);
  });

  it('should claw back if < 4 sessions', () => {
    expect(calculateCommission(1000000, 1.0, { sessionsAttended: 2 })).toBe(0);
  });
});
```

**Playwright (E2E tests):**
```typescript
import { test, expect } from '@playwright/test';

test('enrollment flow creates commission tracking', async ({ page }) => {
  await page.goto('http://localhost:3000/sales/enrollments/new');
  await page.fill('input[name="studentName"]', 'Tran Van A');
  await page.fill('input[name="tuition"]', '12000000');
  await page.click('button:has-text("Create Enrollment")');
  
  await expect(page.locator('text=Pending')).toBeVisible();
});
```

---

## 14. Roadmap & Future Architecture Changes

### V2+ Infrastructure

1. **Zalo OA API integration** — Currently manual link; v2 embeds live chat
2. **Misa API integration** — Currently CSV export; v2 pushes directly
3. **Bank auto-import** — Currently manual CSV; v2 syncs with VietcomBank, BIDV APIs
4. **Payment processing** — Currently links generated; v2 embeds payment form
5. **Sentry error tracking** — v1 uses logs only; v2 adds error aggregation
6. **Mobile app** — v1 responsive web only; v2+ ships native iOS/Android

### Breaking Database Changes

**Planned migrations (inform API contracts):**
- Add `claw_back_reason` enum to commissions (audit trail)
- Add `credit_type` enum to credits (class vs. private vs. promo)
- Add `payment_proof` jsonb to payments (receipt upload)

---

## 15. Summary: Key Architectural Principles

1. **Security-first:** RLS enforces authorization at database layer, not application
2. **Multi-tenant:** Shared schema with `chain_id` + `branch_id` on every table
3. **Immutable audit trail:** All financial transactions logged, locked after session date
4. **Role-based access:** JWT claims carry role, branch_id, chain_id; routed to role-specific dashboards
5. **Serverless:** Vercel Edge + Supabase managed service = zero DevOps overhead
6. **Type-safe:** TypeScript strict mode + Zod validation prevents runtime bugs
7. **Compliance-ready:** Audit logs, encryption, GDPR-ready (data export, deletion)
8. **VN-specific:** Business rules baked in: non-refundable tuition, commission claw-back, credit deduction
9. **Scalable:** Connection pooling, indexes, ISR caching, read replicas (v2+)
10. **Observable:** Structured logging, health checks, error tracking (v2+), audit trail

---

## 16. Document History

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 1.0 | 2026-05-19 | harrynggg | Initial system architecture document for EduFlow V1 |

---

**End of System Architecture v1.0**
