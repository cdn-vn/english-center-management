# Data Model Specification: EduFlow

**Version:** 1.0  
**Status:** Design Phase  
**Last Updated:** 2026-05-19  
**Owner:** harrynggg (Harry)  
**Repository:** [harrynggg/english-center-management](https://github.com/harrynggg/english-center-management)

---

## 1. Executive Summary

This document specifies the complete PostgreSQL data model for EduFlow, a multi-branch English center chain management SaaS. The model enforces Vietnam-specific business rules (non-refundable tuition, commission claw-back, credit deduction) at the database layer while maintaining data integrity through constraints, triggers, and audit logging.

**Design Principles:**

- **Multi-tenant isolation:** Single PostgreSQL database with `chain_id` and `branch_id` on every table, enforced via Row Level Security (RLS)
- **Financial integrity:** All monetary transactions logged with audit trails; immutable after session date
- **State machines:** Commission claw-back, credit balance, and payment status tracked as explicit states
- **Referential integrity:** Foreign keys + constraints prevent orphaned records
- **Performance:** Composite indexes on frequently-filtered columns (branch_id, student_id, created_at)

---

## 2. Entity Relationship Diagram (ERD)

```
┌─────────────────────────────────────────────────────────────────┐
│                    ORGANIZATION TIER                            │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  chains (chain_id) ──┐                                           │
│  ├─ id (PK)          │                                           │
│  ├─ name             │                                           │
│  ├─ owner_id (FK)    │                                           │
│  └─ created_at       │                                           │
│                      │                                           │
│  branches (branch_id)│←──┐                                       │
│  ├─ id (PK)         │   │                                       │
│  ├─ chain_id (FK) ──┘   │                                       │
│  ├─ name                │                                       │
│  ├─ status              │                                       │
│  └─ created_at          │                                       │
│                         │                                       │
│  user_profiles (user_id)│                                       │
│  ├─ id (PK, FK)        │                                       │
│  ├─ chain_id (FK) ─────┘                                       │
│  ├─ branch_id (FK) ─────┐                                      │
│  ├─ role               │                                       │
│  ├─ email              │                                       │
│  └─ created_at         │                                       │
│                        │                                       │
└────────────────────────┼───────────────────────────────────────┘
                         │
┌────────────────────────┼───────────────────────────────────────┐
│                  STUDENT & ENROLLMENT TIER                      │
├────────────────────────┼───────────────────────────────────────┤
│                        │                                       │
│  students                                                      │
│  ├─ id (PK)                                                    │
│  ├─ chain_id (FK) ────────────────────┐                       │
│  ├─ branch_id (FK) ────────────────┐  │                       │
│  ├─ first_name                     │  │                       │
│  ├─ parent_id (FK) ────┐           │  │                       │
│  └─ created_at         │           │  │                       │
│                        │           │  │                       │
│  enrollments           │           │  │                       │
│  ├─ id (PK)            │           │  │                       │
│  ├─ student_id (FK) ───────────┐   │  │                       │
│  ├─ class_id (FK) ──┐          │   │  │                       │
│  ├─ tuition         │          │   │  │                       │
│  ├─ payment_status  │          │   │  │                       │
│  ├─ sessions_attended           │   │  │                       │
│  ├─ chain_id (FK) ──┼──────────┼───┘  │                       │
│  ├─ branch_id (FK) ─┼──────────┼──────┘                       │
│  └─ created_at      │          │                               │
│                     │          │                               │
│  student_credits    │          │                               │
│  ├─ id (PK)         │          │                               │
│  ├─ student_id (FK) ├──────┐   │                               │
│  ├─ enrollment_id (FK)    │   │                               │
│  ├─ credit_balance        │   │                               │
│  └─ created_at            │   │                               │
│                           │   │                               │
└───────────────────────────┼───┼───────────────────────────────┘
                            │   │
┌───────────────────────────┼───┼───────────────────────────────┐
│               CLASS & SCHEDULE TIER                            │
├───────────────────────────┼───┼───────────────────────────────┤
│                           │   │                               │
│  classes                  │   │                               │
│  ├─ id (PK)               │   │                               │
│  ├─ branch_id (FK) ───────┘   │                               │
│  ├─ teacher_id (FK) ───┐      │                               │
│  ├─ curriculum_type    │      │                               │
│  ├─ capacity            │      │                               │
│  └─ created_at          │      │                               │
│                         │      │                               │
│  class_sessions         │      │                               │
│  ├─ id (PK)             │      │                               │
│  ├─ class_id (FK) ──────┐     │                               │
│  ├─ session_date        │     │                               │
│  └─ created_at          │     │                               │
│                         │     │                               │
│  attendance             │     │                               │
│  ├─ id (PK)             │     │                               │
│  ├─ class_id (FK) ──────┼─────┘                               │
│  ├─ student_id (FK) ────┼──────────┐                          │
│  ├─ enrollment_id (FK)  │          │                          │
│  ├─ status              │          │                          │
│  ├─ locked (BOOLEAN)    │          │                          │
│  └─ created_at          │          │                          │
│                         │          │                          │
└─────────────────────────┼──────────┼──────────────────────────┘
                          │          │
┌──────────────────────────────────────────────────────────────┐
│            PAYMENTS, COMMISSIONS & ACCOUNTING                │
├──────────────────────────────────────────────────────────────┤
│                                                              │
│  payments                                                    │
│  ├─ id (PK)                                                 │
│  ├─ enrollment_id (FK) ─────────┐                           │
│  ├─ amount                       │                           │
│  ├─ payment_method              │                           │
│  └─ created_at                  │                           │
│                                 │                           │
│  commissions                    │                           │
│  ├─ id (PK)                     │                           │
│  ├─ enrollment_id (FK) ─────────┘                           │
│  ├─ user_id (FK) ───────────────┐                           │
│  ├─ earned_amount               │                           │
│  ├─ paid_amount                 │                           │
│  ├─ status (pending|paid)        │                           │
│  ├─ claw_back (BOOLEAN)         │                           │
│  └─ created_at                  │                           │
│                                 │                           │
│  expenses                       │                           │
│  ├─ id (PK)                     │                           │
│  ├─ branch_id (FK) ─────────┐   │                           │
│  ├─ amount                   │   │                           │
│  ├─ category                 │   │                           │
│  └─ created_at               │   │                           │
│                              │   │                           │
│  audit_logs                  │   │                           │
│  ├─ id (PK)                  │   │                           │
│  ├─ table_name               │   │                           │
│  ├─ action                   │   │                           │
│  ├─ user_id (FK) ────────────┘   │                           │
│  ├─ old_data (JSONB)             │                           │
│  ├─ new_data (JSONB)             │                           │
│  └─ created_at (immutable)       │                           │
│                                  │                           │
└──────────────────────────────────┴───────────────────────────┘
```

---

## 3. Core Tables

### 3.1 Organization Tier

#### **chains** — Top-level organization

Represents a chain of English centers owned by a single entity.

| Column | Type | Null | Default | Constraint | Notes |
|--------|------|------|---------|-----------|-------|
| `id` | UUID | NO | `gen_random_uuid()` | PK | Chain identifier |
| `name` | VARCHAR(255) | NO | — | — | E.g., "EduFlow English Centers" |
| `owner_id` | UUID | NO | — | FK → `auth.users.id` | Chain owner (super admin) |
| `country_code` | VARCHAR(2) | NO | `'VN'` | — | ISO 3166-1 alpha-2; default Vietnam |
| `created_at` | TIMESTAMP | NO | `now()` | — | Immutable, audit trail |
| `updated_at` | TIMESTAMP | NO | `now()` | — | Auto-update on change |

**Indexes:**
```sql
CREATE UNIQUE INDEX idx_chains_owner_id ON chains(owner_id);
```

**RLS Policies:**
- Chain owner sees own chain
- Other roles see all chains they belong to (via branches + user_profiles)

---

#### **branches** — Physical or logical center location

Each branch in a chain operates independently for classes/students but shares brand and finance.

| Column | Type | Null | Default | Constraint | Notes |
|--------|------|------|---------|-----------|-------|
| `id` | UUID | NO | `gen_random_uuid()` | PK | Branch identifier |
| `chain_id` | UUID | NO | — | FK → `chains.id` | Which chain owns this branch |
| `name` | VARCHAR(255) | NO | — | — | E.g., "Hanoi Center" |
| `address` | VARCHAR(512) | YES | NULL | — | Physical address (optional) |
| `phone` | VARCHAR(20) | YES | NULL | — | Contact phone |
| `status` | ENUM | NO | `'active'` | CHECK: `'active', 'inactive'` | open/closed for enrollment |
| `manager_user_id` | UUID | YES | NULL | FK → `user_profiles.id` | Assigned branch manager (nullable during setup) |
| `created_at` | TIMESTAMP | NO | `now()` | — | Immutable |
| `updated_at` | TIMESTAMP | NO | `now()` | — | Auto-update |

**Indexes:**
```sql
CREATE INDEX idx_branches_chain_id ON branches(chain_id);
CREATE INDEX idx_branches_status ON branches(status);
```

**RLS Policies:**
- Chain owner sees all branches in their chain
- Branch manager sees only own branch
- Accountant sees all branches in their chain

---

#### **user_profiles** — User metadata (ties to Supabase Auth)

Extends `auth.users` with role, branch assignment, and chain affiliation.

| Column | Type | Null | Default | Constraint | Notes |
|--------|------|------|---------|-----------|-------|
| `id` | UUID | NO | — | PK, FK → `auth.users.id` | User ID from Supabase Auth |
| `chain_id` | UUID | NO | — | FK → `chains.id` | Which chain this user belongs to |
| `branch_id` | UUID | YES | NULL | FK → `branches.id` | Which branch (NULL for chain-level roles) |
| `role` | ENUM | NO | — | CHECK: 7 valid roles | Role determines access (see below) |
| `full_name` | VARCHAR(255) | NO | — | — | User display name |
| `email` | VARCHAR(255) | NO | — | UNIQUE | User email (indexed for passwordless login) |
| `phone` | VARCHAR(20) | YES | NULL | — | Contact phone |
| `created_at` | TIMESTAMP | NO | `now()` | — | Immutable |
| `updated_at` | TIMESTAMP | NO | `now()` | — | Auto-update |

**Role ENUM:**
```sql
CREATE TYPE user_role AS ENUM (
  'chain_owner',      -- Super admin, sees all branches in chain
  'branch_manager',   -- Manages single branch
  'sales_consultant', -- Builds lead pipeline, tracks commission
  'teacher',          -- Teaches classes, records attendance
  'accountant',       -- Reconciles revenue, exports Misa
  'parent',           -- Views child progress, tuition balance
  'student'           -- Self-service progress tracking (16+)
);
```

**Indexes:**
```sql
CREATE INDEX idx_user_profiles_chain_id ON user_profiles(chain_id);
CREATE INDEX idx_user_profiles_branch_id ON user_profiles(branch_id);
CREATE INDEX idx_user_profiles_role ON user_profiles(role);
CREATE UNIQUE INDEX idx_user_profiles_email ON user_profiles(email);
```

**RLS Policies:**
- Users see their own profile
- Branch managers see profiles of users in their branch
- Chain owner sees all user profiles in their chain
- Accountant sees all user profiles in their chain

**Trigger: `auth.users` → `user_profiles`**

When a user is created in Supabase Auth, a trigger creates the corresponding `user_profiles` record with custom JWT claims:

```sql
CREATE OR REPLACE FUNCTION create_user_profile()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO user_profiles (id, chain_id, branch_id, role, email, full_name)
  VALUES (
    NEW.id,
    (NEW.raw_user_meta_data->>'chain_id')::UUID,
    (NEW.raw_user_meta_data->>'branch_id')::UUID,
    (NEW.raw_user_meta_data->>'role')::user_role,
    NEW.email,
    NEW.raw_user_meta_data->>'full_name'
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION create_user_profile();
```

---

### 3.2 Student & Enrollment Tier

#### **students** — Student records

| Column | Type | Null | Default | Constraint | Notes |
|--------|------|------|---------|-----------|-------|
| `id` | UUID | NO | `gen_random_uuid()` | PK | Student identifier |
| `chain_id` | UUID | NO | — | FK → `chains.id` | Which chain |
| `branch_id` | UUID | NO | — | FK → `branches.id` | Primary branch enrollment |
| `first_name` | VARCHAR(100) | NO | — | — | Student first name |
| `last_name` | VARCHAR(100) | NO | — | — | Student last name |
| `email` | VARCHAR(255) | YES | NULL | — | Student email (for 16+) |
| `phone` | VARCHAR(20) | YES | NULL | — | Student phone (for 16+) |
| `date_of_birth` | DATE | YES | NULL | — | Student DOB (nullable for adult learners) |
| `parent_id` | UUID | YES | NULL | FK → `user_profiles.id` | Link to parent user (nullable for adult students) |
| `photo_url` | VARCHAR(512) | YES | NULL | — | S3 URL to student photo |
| `created_at` | TIMESTAMP | NO | `now()` | — | Immutable |
| `updated_at` | TIMESTAMP | NO | `now()` | — | Auto-update |

**Indexes:**
```sql
CREATE INDEX idx_students_chain_id ON students(chain_id);
CREATE INDEX idx_students_branch_id ON students(branch_id);
CREATE INDEX idx_students_parent_id ON students(parent_id);
```

**RLS Policies:**
- Branch managers see students in their branch
- Teachers see students in their assigned classes
- Parents see only their own child(ren)
- Students see only themselves
- Accountants see all students in their chain

---

#### **enrollments** — Tuition contracts linking students to classes

This is the core entity for tracking payment, commission, and attendance.

| Column | Type | Null | Default | Constraint | Notes |
|--------|------|------|---------|-----------|-------|
| `id` | UUID | NO | `gen_random_uuid()` | PK | Enrollment ID |
| `chain_id` | UUID | NO | — | FK → `chains.id` | Multi-tenant isolation |
| `branch_id` | UUID | NO | — | FK → `branches.id` | Which branch owns enrollment |
| `student_id` | UUID | NO | — | FK → `students.id` | Student enrolled |
| `class_id` | UUID | NO | — | FK → `classes.id` | Class enrolled in |
| `sales_consultant_id` | UUID | YES | NULL | FK → `user_profiles.id` | Sales consultant who signed them up |
| `tuition_amount` | BIGINT | NO | — | CHECK: > 0 | Total tuition in VND (cents, e.g., 12000000 = 120K VND) |
| `payment_terms` | JSONB | NO | — | — | Payment schedule, e.g., `{"upfront_pct": 50, "remainder_due_week": 4}` |
| `non_refundable_acknowledged` | BOOLEAN | NO | `false` | — | Parent/student explicitly acknowledged non-refundable policy |
| `status` | ENUM | NO | `'active'` | CHECK: `'active', 'on_leave', 'dropped', 'graduated'` | Enrollment lifecycle |
| `payment_status` | ENUM | NO | `'unpaid'` | CHECK: `'unpaid', 'partial', 'fully_paid'` | Payment completion status |
| `sessions_attended` | INT | NO | `0` | CHECK: >= 0 | Auto-calculated for claw-back check |
| `created_at` | TIMESTAMP | NO | `now()` | — | Immutable |
| `updated_at` | TIMESTAMP | NO | `now()` | — | Auto-update |

**Indexes:**
```sql
CREATE INDEX idx_enrollments_chain_id ON enrollments(chain_id);
CREATE INDEX idx_enrollments_branch_id ON enrollments(branch_id);
CREATE INDEX idx_enrollments_student_id ON enrollments(student_id);
CREATE INDEX idx_enrollments_class_id ON enrollments(class_id);
CREATE INDEX idx_enrollments_status ON enrollments(status);
CREATE INDEX idx_enrollments_payment_status ON enrollments(payment_status);
CREATE INDEX idx_enrollments_sales_consultant_id ON enrollments(sales_consultant_id);
```

**RLS Policies:**
- Branch managers see enrollments in their branch
- Sales consultants see own enrollments + all enrollments in their branch
- Teachers see enrollments for students in their classes
- Accountants see all enrollments in their chain
- Parents see own child's enrollments
- Students see own enrollments

**Trigger: Calculate initial commission on enrollment**

```sql
CREATE OR REPLACE FUNCTION calc_initial_commission()
RETURNS TRIGGER AS $$
DECLARE
  commission_rate DECIMAL;
BEGIN
  -- Assume commission_rate = 10% (configurable in v2)
  commission_rate := 0.1;
  
  INSERT INTO commissions (
    chain_id, branch_id, enrollment_id, user_id,
    earned_amount, paid_amount, status, claw_back
  )
  VALUES (
    NEW.chain_id, NEW.branch_id, NEW.id, NEW.sales_consultant_id,
    (NEW.tuition_amount * commission_rate)::BIGINT,
    0,
    'pending',  -- Not yet paid (awaiting full payment)
    false
  );
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER on_enrollment_created
AFTER INSERT ON enrollments
FOR EACH ROW
EXECUTE FUNCTION calc_initial_commission();
```

**Trigger: Update sessions_attended count**

When attendance is recorded, increment `sessions_attended`:

```sql
CREATE OR REPLACE FUNCTION increment_sessions_attended()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE enrollments
  SET sessions_attended = sessions_attended + 1
  WHERE id = NEW.enrollment_id AND NEW.status = 'present';
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER on_attendance_present
AFTER INSERT ON attendance
FOR EACH ROW
EXECUTE FUNCTION increment_sessions_attended();
```

---

#### **student_credits** — Credit balance for make-up sessions

| Column | Type | Null | Default | Constraint | Notes |
|--------|------|------|---------|-----------|-------|
| `id` | UUID | NO | `gen_random_uuid()` | PK | Credit transaction ID |
| `student_id` | UUID | NO | — | FK → `students.id` | Which student |
| `branch_id` | UUID | NO | — | FK → `branches.id` | Branch context |
| `enrollment_id` | UUID | YES | NULL | FK → `enrollments.id` | Which enrollment (nullable for promotional credits) |
| `credit_type` | ENUM | NO | — | CHECK: `'enrolled_allocation', 'makeup_from_absence', 'purchased', 'used_for_makeup', 'expired'` | Why credit changed |
| `amount_change` | INT | NO | — | CHECK: != 0 | +1 for earned, -1 for used |
| `credit_balance` | INT | NO | — | CHECK: >= 0 | Current balance after this transaction |
| `reason` | VARCHAR(255) | YES | NULL | — | Human-readable reason (e.g., "Absent on 2026-05-20") |
| `transaction_date` | DATE | NO | `now()` | — | When credit changed |
| `created_at` | TIMESTAMP | NO | `now()` | — | Immutable |

**Indexes:**
```sql
CREATE INDEX idx_student_credits_student_id ON student_credits(student_id);
CREATE INDEX idx_student_credits_enrollment_id ON student_credits(enrollment_id);
CREATE INDEX idx_student_credits_transaction_date ON student_credits(transaction_date DESC);
```

**RLS Policies:**
- Students see own credits
- Parents see own child's credits
- Teachers see credits for students in their classes
- Branch managers see credits in their branch
- Accountants see all credits in their chain

**Trigger: Add credit on absence**

```sql
CREATE OR REPLACE FUNCTION add_credit_on_absence()
RETURNS TRIGGER AS $$
DECLARE
  current_balance INT;
BEGIN
  IF NEW.status = 'absent' THEN
    -- Get current balance (latest record for this student + enrollment)
    SELECT COALESCE(credit_balance, 0) INTO current_balance
    FROM student_credits
    WHERE student_id = NEW.student_id AND enrollment_id = NEW.enrollment_id
    ORDER BY created_at DESC LIMIT 1;
    
    -- Add 1 credit
    INSERT INTO student_credits (
      student_id, branch_id, enrollment_id, credit_type,
      amount_change, credit_balance, reason
    )
    VALUES (
      NEW.student_id, NEW.branch_id, NEW.enrollment_id,
      'makeup_from_absence', 1, current_balance + 1,
      'Absent from ' || NEW.session_date::TEXT
    );
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER on_attendance_absent
AFTER INSERT ON attendance
FOR EACH ROW
EXECUTE FUNCTION add_credit_on_absence();
```

---

### 3.3 Class & Schedule Tier

#### **classes** — Class definitions

| Column | Type | Null | Default | Constraint | Notes |
|--------|------|------|---------|-----------|-------|
| `id` | UUID | NO | `gen_random_uuid()` | PK | Class identifier |
| `chain_id` | UUID | NO | — | FK → `chains.id` | Multi-tenant |
| `branch_id` | UUID | NO | — | FK → `branches.id` | Which branch offers this class |
| `name` | VARCHAR(255) | NO | — | — | E.g., "Group English A1" |
| `teacher_id` | UUID | YES | NULL | FK → `user_profiles.id` | Primary teacher (nullable during setup) |
| `curriculum_type` | ENUM | NO | — | CHECK: `'group', 'private', 'ielts', 'business'` | Class type |
| `tuition_per_student` | BIGINT | NO | — | CHECK: > 0 | Tuition per student in VND |
| `capacity` | INT | NO | — | CHECK: > 0 | Max students allowed |
| `schedule` | JSONB | NO | — | — | Recurring schedule, e.g., `{"days": ["MON", "WED", "FRI"], "time": "19:00", "duration_minutes": 60}` |
| `start_date` | DATE | NO | — | — | When class begins |
| `end_date` | DATE | NO | — | CHECK: `end_date >= start_date` | When class ends |
| `status` | ENUM | NO | `'planning'` | CHECK: `'planning', 'active', 'completed', 'cancelled'` | Class lifecycle |
| `created_at` | TIMESTAMP | NO | `now()` | — | Immutable |
| `updated_at` | TIMESTAMP | NO | `now()` | — | Auto-update |

**Indexes:**
```sql
CREATE INDEX idx_classes_branch_id ON classes(branch_id);
CREATE INDEX idx_classes_teacher_id ON classes(teacher_id);
CREATE INDEX idx_classes_status ON classes(status);
CREATE INDEX idx_classes_start_date ON classes(start_date DESC);
```

**RLS Policies:**
- Branch managers see classes in their branch
- Teachers see classes they teach
- Students see classes they're enrolled in
- Parents see classes their children are in

---

#### **class_sessions** — Instantiation of recurring classes

| Column | Type | Null | Default | Constraint | Notes |
|--------|------|------|---------|-----------|-------|
| `id` | UUID | NO | `gen_random_uuid()` | PK | Session ID |
| `class_id` | UUID | NO | — | FK → `classes.id` | Which recurring class |
| `session_date` | DATE | NO | — | — | Date of this session |
| `session_time` | TIME | NO | — | — | Start time |
| `room` | VARCHAR(100) | YES | NULL | — | Classroom/location (optional) |
| `created_at` | TIMESTAMP | NO | `now()` | — | Immutable |

**Indexes:**
```sql
CREATE INDEX idx_class_sessions_class_id ON class_sessions(class_id);
CREATE INDEX idx_class_sessions_session_date ON class_sessions(session_date DESC);
CREATE INDEX idx_class_sessions_composite ON class_sessions(class_id, session_date);
```

**Cascade Delete:**
```sql
ALTER TABLE class_sessions
ADD CONSTRAINT fk_class_sessions_class_id
FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE CASCADE;
```

---

#### **attendance** — Per-session attendance records

| Column | Type | Null | Default | Constraint | Notes |
|--------|------|------|---------|-----------|-------|
| `id` | UUID | NO | `gen_random_uuid()` | PK | Attendance record ID |
| `chain_id` | UUID | NO | — | FK → `chains.id` | Multi-tenant |
| `branch_id` | UUID | NO | — | FK → `branches.id` | Which branch |
| `enrollment_id` | UUID | NO | — | FK → `enrollments.id` | Which enrollment |
| `class_id` | UUID | NO | — | FK → `classes.id` | Which class |
| `student_id` | UUID | NO | — | FK → `students.id` | Which student |
| `session_date` | DATE | NO | — | — | Session date |
| `status` | ENUM | NO | — | CHECK: `'present', 'absent', 'excused', 'makeup'` | Attendance status |
| `feedback_score` | INT | YES | NULL | CHECK: 1 <= score <= 10 | Teacher's 1-10 score (nullable) |
| `feedback_comment` | TEXT | YES | NULL | — | Teacher's comment (max 255 chars) |
| `locked` | BOOLEAN | NO | `false` | — | True after session date (immutable) |
| `marked_by` | UUID | YES | NULL | FK → `user_profiles.id` | Teacher who recorded |
| `created_at` | TIMESTAMP | NO | `now()` | — | Immutable |
| `updated_at` | TIMESTAMP | NO | `now()` | — | Auto-update (until locked) |

**Indexes:**
```sql
CREATE INDEX idx_attendance_chain_id ON attendance(chain_id);
CREATE INDEX idx_attendance_branch_id ON attendance(branch_id);
CREATE INDEX idx_attendance_enrollment_id ON attendance(enrollment_id);
CREATE INDEX idx_attendance_student_id ON attendance(student_id);
CREATE INDEX idx_attendance_class_id ON attendance(class_id);
CREATE INDEX idx_attendance_session_date ON attendance(session_date DESC);
CREATE INDEX idx_attendance_status ON attendance(status);
CREATE INDEX idx_attendance_marked_by ON attendance(marked_by);
```

**Immutability Policy:**

After `session_date` passes, set `locked = true`:

```sql
CREATE OR REPLACE FUNCTION lock_attendance_after_session()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.session_date < CURRENT_DATE AND NEW.locked = false THEN
    NEW.locked := true;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER on_attendance_update
BEFORE UPDATE ON attendance
FOR EACH ROW
EXECUTE FUNCTION lock_attendance_after_session();
```

**RLS Policies:**
- Teachers see attendance for classes they teach
- Students see own attendance
- Parents see child's attendance
- Branch managers see attendance in their branch
- Accountants see all attendance in their chain

---

### 3.4 Payments & Commissions Tier

#### **payments** — Tuition payment transactions

| Column | Type | Null | Default | Constraint | Notes |
|--------|------|------|---------|-----------|-------|
| `id` | UUID | NO | `gen_random_uuid()` | PK | Payment ID |
| `chain_id` | UUID | NO | — | FK → `chains.id` | Multi-tenant |
| `branch_id` | UUID | NO | — | FK → `branches.id` | Which branch |
| `enrollment_id` | UUID | NO | — | FK → `enrollments.id` | Which enrollment |
| `amount` | BIGINT | NO | — | CHECK: > 0 | Amount in VND |
| `payment_method` | ENUM | NO | — | CHECK: `'cash', 'bank_transfer', 'ewallet', 'credit'` | How paid |
| `payment_date` | DATE | NO | `now()` | — | When payment received |
| `recorded_by` | UUID | YES | NULL | FK → `user_profiles.id` | Accountant who logged |
| `receipt_file` | VARCHAR(512) | YES | NULL | — | S3 URL to receipt (optional) |
| `status` | ENUM | NO | `'completed'` | CHECK: `'pending', 'completed', 'refunded'` | Payment status |
| `created_at` | TIMESTAMP | NO | `now()` | — | Immutable |
| `updated_at` | TIMESTAMP | NO | `now()` | — | Auto-update |

**Indexes:**
```sql
CREATE INDEX idx_payments_chain_id ON payments(chain_id);
CREATE INDEX idx_payments_branch_id ON payments(branch_id);
CREATE INDEX idx_payments_enrollment_id ON payments(enrollment_id);
CREATE INDEX idx_payments_payment_date ON payments(payment_date DESC);
CREATE INDEX idx_payments_recorded_by ON payments(recorded_by);
```

**RLS Policies:**
- Accountants see payments in their chain
- Branch managers see payments in their branch
- Students/parents can see own payment records
- Finance staff see all payments

**Trigger: Update enrollment payment_status**

When a payment is recorded, recalculate `payment_status` on enrollment:

```sql
CREATE OR REPLACE FUNCTION update_enrollment_payment_status()
RETURNS TRIGGER AS $$
DECLARE
  total_paid BIGINT;
  tuition_amount BIGINT;
  new_status TEXT;
BEGIN
  -- Get enrollment tuition
  SELECT e.tuition_amount INTO tuition_amount
  FROM enrollments e
  WHERE e.id = NEW.enrollment_id;
  
  -- Sum all payments
  SELECT COALESCE(SUM(p.amount), 0) INTO total_paid
  FROM payments p
  WHERE p.enrollment_id = NEW.enrollment_id AND p.status = 'completed';
  
  -- Determine status
  IF total_paid = 0 THEN
    new_status := 'unpaid';
  ELSIF total_paid >= tuition_amount THEN
    new_status := 'fully_paid';
  ELSE
    new_status := 'partial';
  END IF;
  
  -- Update enrollment
  UPDATE enrollments
  SET payment_status = new_status::payment_status
  WHERE id = NEW.enrollment_id;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER on_payment_insert
AFTER INSERT ON payments
FOR EACH ROW
EXECUTE FUNCTION update_enrollment_payment_status();
```

**Trigger: Unlock commission when fully_paid**

When `payment_status` becomes `fully_paid`, update commission status to `paid`:

```sql
CREATE OR REPLACE FUNCTION unlock_commission_on_full_payment()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.payment_status = 'fully_paid' AND OLD.payment_status != 'fully_paid' THEN
    UPDATE commissions
    SET status = 'paid',
        paid_amount = earned_amount,
        updated_at = now()
    WHERE enrollment_id = NEW.id AND status = 'pending';
    
    -- Log to audit
    INSERT INTO audit_logs (
      chain_id, table_name, action, new_data, user_id
    )
    VALUES (
      NEW.chain_id, 'commissions', 'UPDATE',
      jsonb_build_object('status', 'paid', 'enrollment_id', NEW.id),
      auth.uid()
    );
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER on_enrollment_payment_status_change
AFTER UPDATE ON enrollments
FOR EACH ROW
EXECUTE FUNCTION unlock_commission_on_full_payment();
```

---

#### **commissions** — Sales commission tracking

Tracks earned commission, payment status, and claw-back state.

| Column | Type | Null | Default | Constraint | Notes |
|--------|------|------|---------|-----------|-------|
| `id` | UUID | NO | `gen_random_uuid()` | PK | Commission ID |
| `chain_id` | UUID | NO | — | FK → `chains.id` | Multi-tenant |
| `branch_id` | UUID | NO | — | FK → `branches.id` | Which branch |
| `enrollment_id` | UUID | NO | — | FK → `enrollments.id` | Which enrollment |
| `user_id` | UUID | NO | — | FK → `user_profiles.id` | Sales consultant or teacher earning commission |
| `earned_amount` | BIGINT | NO | — | CHECK: >= 0 | Amount earned (in VND) |
| `paid_amount` | BIGINT | NO | `0` | CHECK: >= 0 | Amount actually paid out |
| `rate` | DECIMAL(5,2) | NO | — | CHECK: 0 < rate <= 100 | Commission percentage (e.g., 10.00 for 10%) |
| `status` | ENUM | NO | `'pending'` | CHECK: `'pending', 'paid', 'disputed'` | Commission state machine |
| `claw_back` | BOOLEAN | NO | `false` | — | True if clawed back (student dropped < 4 sessions) |
| `claw_back_reason` | VARCHAR(255) | YES | NULL | — | Why clawed back (e.g., "Student dropped after 2 sessions") |
| `claw_back_date` | DATE | YES | NULL | — | When claw-back occurred |
| `sessions_attended` | INT | NO | `0` | CHECK: >= 0 | Auto-tracked from attendance |
| `claw_back_threshold` | INT | NO | `4` | CHECK: > 0 | Min sessions to keep commission (configurable per chain) |
| `created_at` | TIMESTAMP | NO | `now()` | — | Immutable |
| `updated_at` | TIMESTAMP | NO | `now()` | — | Auto-update |

**Commission State Machine:**

```
PENDING → (enrollment status = fully_paid) → PAID → (student drops < 4 sessions) → CLAWED_BACK
         ↓
      (enrollment dropped immediately) → CLAWED_BACK

PENDING = Commission earned, awaiting full payment
PAID = Commission earned AND student fully paid (ready for payout)
CLAWED_BACK = Terminal state; commission reversed
```

**Indexes:**
```sql
CREATE INDEX idx_commissions_chain_id ON commissions(chain_id);
CREATE INDEX idx_commissions_branch_id ON commissions(branch_id);
CREATE INDEX idx_commissions_enrollment_id ON commissions(enrollment_id);
CREATE INDEX idx_commissions_user_id ON commissions(user_id);
CREATE INDEX idx_commissions_status ON commissions(status);
CREATE INDEX idx_commissions_claw_back ON commissions(claw_back);
```

**RLS Policies:**
- Sales consultants see own commissions
- Teachers see own commissions (if applicable)
- Accountants see all commissions in their chain
- Chain owner sees all commissions in their chain
- Branch managers see commissions in their branch

**Trigger: Check claw-back eligibility on enrollment status change**

```sql
CREATE OR REPLACE FUNCTION check_claw_back_on_drop()
RETURNS TRIGGER AS $$
DECLARE
  commission_rec RECORD;
  sessions_count INT;
  threshold INT;
BEGIN
  IF NEW.status = 'dropped' AND OLD.status != 'dropped' THEN
    -- Find commission for this enrollment
    SELECT * INTO commission_rec
    FROM commissions
    WHERE enrollment_id = NEW.id AND claw_back = false;
    
    -- Count sessions attended
    SELECT COUNT(*) INTO sessions_count
    FROM attendance
    WHERE enrollment_id = NEW.id AND status = 'present';
    
    -- Check threshold
    threshold := COALESCE(commission_rec.claw_back_threshold, 4);
    
    IF sessions_count < threshold THEN
      -- Claw back commission
      UPDATE commissions
      SET claw_back = true,
          claw_back_date = CURRENT_DATE,
          claw_back_reason = 'Student dropped after ' || sessions_count || ' sessions (< ' || threshold || ' threshold)',
          status = 'paid',  -- Mark as clawed back (terminal)
          paid_amount = 0,
          updated_at = now()
      WHERE enrollment_id = NEW.id AND claw_back = false;
      
      -- Log to audit
      INSERT INTO audit_logs (
        chain_id, table_name, action, new_data, user_id
      )
      VALUES (
        NEW.chain_id, 'commissions', 'UPDATE',
        jsonb_build_object(
          'claw_back', true,
          'reason', 'Student dropped after ' || sessions_count || ' sessions',
          'enrollment_id', NEW.id
        ),
        auth.uid()
      );
    END IF;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER on_enrollment_dropped
AFTER UPDATE ON enrollments
FOR EACH ROW
EXECUTE FUNCTION check_claw_back_on_drop();
```

---

#### **expenses** — Operational expenses

| Column | Type | Null | Default | Constraint | Notes |
|--------|------|------|---------|-----------|-------|
| `id` | UUID | NO | `gen_random_uuid()` | PK | Expense ID |
| `chain_id` | UUID | NO | — | FK → `chains.id` | Multi-tenant |
| `branch_id` | UUID | NO | — | FK → `branches.id` | Which branch |
| `amount` | BIGINT | NO | — | CHECK: > 0 | Expense in VND |
| `category` | ENUM | NO | — | CHECK: `'salary', 'rent', 'utilities', 'marketing', 'materials', 'other'` | Expense category |
| `description` | VARCHAR(512) | NO | — | — | Description |
| `status` | ENUM | NO | `'pending'` | CHECK: `'pending', 'approved', 'paid'` | Approval status |
| `invoice_file` | VARCHAR(512) | YES | NULL | — | S3 URL to invoice (optional) |
| `recorded_by` | UUID | YES | NULL | FK → `user_profiles.id` | Who recorded (accountant) |
| `approved_by` | UUID | YES | NULL | FK → `user_profiles.id` | Who approved (chain owner/manager) |
| `expense_date` | DATE | NO | `now()` | — | When expense occurred |
| `created_at` | TIMESTAMP | NO | `now()` | — | Immutable |
| `updated_at` | TIMESTAMP | NO | `now()` | — | Auto-update |

**Indexes:**
```sql
CREATE INDEX idx_expenses_branch_id ON expenses(branch_id);
CREATE INDEX idx_expenses_category ON expenses(category);
CREATE INDEX idx_expenses_status ON expenses(status);
CREATE INDEX idx_expenses_expense_date ON expenses(expense_date DESC);
```

**RLS Policies:**
- Accountants see expenses in their chain
- Branch managers see expenses in their branch
- Chain owner approves high-value expenses

---

#### **audit_logs** — Immutable transaction audit trail

Records every change to financial tables for compliance and dispute resolution.

| Column | Type | Null | Default | Constraint | Notes |
|--------|------|------|---------|-----------|-------|
| `id` | UUID | NO | `gen_random_uuid()` | PK | Log ID |
| `chain_id` | UUID | NO | — | FK → `chains.id` | Multi-tenant |
| `table_name` | VARCHAR(100) | NO | — | — | Which table changed (e.g., 'payments', 'commissions', 'enrollments') |
| `action` | VARCHAR(10) | NO | — | CHECK: `'INSERT', 'UPDATE', 'DELETE'` | What happened |
| `old_data` | JSONB | YES | NULL | — | Previous values (for UPDATE/DELETE) |
| `new_data` | JSONB | YES | NULL | — | New values (for INSERT/UPDATE) |
| `user_id` | UUID | YES | NULL | FK → `auth.users.id` | Who made the change |
| `ip_address` | VARCHAR(45) | YES | NULL | — | IP address of requester (IPv4 or IPv6) |
| `created_at` | TIMESTAMP | NO | `now()` | — | Immutable, server-side timestamp |

**IMMUTABLE:** No UPDATE or DELETE allowed on `audit_logs`. Only INSERT.

```sql
CREATE POLICY audit_logs_no_update ON audit_logs
  FOR UPDATE USING (false);

CREATE POLICY audit_logs_no_delete ON audit_logs
  FOR DELETE USING (false);

ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
```

**Indexes:**
```sql
CREATE INDEX idx_audit_logs_chain_id ON audit_logs(chain_id);
CREATE INDEX idx_audit_logs_table_name ON audit_logs(table_name);
CREATE INDEX idx_audit_logs_user_id ON audit_logs(user_id);
CREATE INDEX idx_audit_logs_action ON audit_logs(action);
CREATE INDEX idx_audit_logs_created_at ON audit_logs(created_at DESC);
CREATE INDEX idx_audit_logs_composite ON audit_logs(chain_id, table_name, created_at DESC);
```

**RLS Policies:**
- Accountants see audit logs in their chain
- Chain owner sees all audit logs in their chain
- Users see only audit logs that record changes they made

**Automatic trigger on all financial tables:**

```sql
CREATE OR REPLACE FUNCTION audit_log_change()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO audit_logs (
    chain_id, table_name, action,
    old_data, new_data, user_id, ip_address
  )
  VALUES (
    COALESCE(NEW.chain_id, OLD.chain_id),
    TG_TABLE_NAME,
    TG_OP,
    to_jsonb(OLD),
    to_jsonb(NEW),
    auth.uid(),
    inet_client_addr()::text
  );
  
  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

-- Apply to financial tables
CREATE TRIGGER audit_payments AFTER INSERT OR UPDATE OR DELETE ON payments
  FOR EACH ROW EXECUTE FUNCTION audit_log_change();

CREATE TRIGGER audit_commissions AFTER INSERT OR UPDATE OR DELETE ON commissions
  FOR EACH ROW EXECUTE FUNCTION audit_log_change();

CREATE TRIGGER audit_expenses AFTER INSERT OR UPDATE OR DELETE ON expenses
  FOR EACH ROW EXECUTE FUNCTION audit_log_change();

CREATE TRIGGER audit_enrollments AFTER INSERT OR UPDATE OR DELETE ON enrollments
  FOR EACH ROW EXECUTE FUNCTION audit_log_change();
```

---

### 3.5 Teacher Management Tier

#### **teacher_availability** — Teacher availability calendar

Teachers mark dates when they're unavailable.

| Column | Type | Null | Default | Constraint | Notes |
|--------|------|------|---------|-----------|-------|
| `id` | UUID | NO | `gen_random_uuid()` | PK | Availability record ID |
| `teacher_id` | UUID | NO | — | FK → `user_profiles.id` | Which teacher |
| `unavailable_from` | DATE | NO | — | — | Start date unavailable |
| `unavailable_to` | DATE | NO | — | CHECK: `unavailable_to >= unavailable_from` | End date unavailable |
| `reason` | VARCHAR(255) | YES | NULL | — | Reason for unavailability |
| `created_at` | TIMESTAMP | NO | `now()` | — | Immutable |

**Indexes:**
```sql
CREATE INDEX idx_teacher_availability_teacher_id ON teacher_availability(teacher_id);
CREATE INDEX idx_teacher_availability_date_range ON teacher_availability(unavailable_from, unavailable_to);
```

---

#### **leave_requests** — Teacher leave request workflow

| Column | Type | Null | Default | Constraint | Notes |
|--------|------|------|---------|-----------|-------|
| `id` | UUID | NO | `gen_random_uuid()` | PK | Leave request ID |
| `chain_id` | UUID | NO | — | FK → `chains.id` | Multi-tenant |
| `branch_id` | UUID | NO | — | FK → `branches.id` | Which branch |
| `teacher_id` | UUID | NO | — | FK → `user_profiles.id` | Teacher requesting leave |
| `from_date` | DATE | NO | — | — | Leave starts |
| `to_date` | DATE | NO | — | CHECK: `to_date >= from_date` | Leave ends |
| `substitute_teacher_id` | UUID | YES | NULL | FK → `user_profiles.id` | Preferred substitute (optional) |
| `reason` | VARCHAR(512) | NO | — | — | Reason for leave |
| `status` | ENUM | NO | `'pending'` | CHECK: `'pending', 'approved', 'denied', 'used'` | Request state |
| `denied_reason` | VARCHAR(255) | YES | NULL | — | Why denied (if denied) |
| `approved_by` | UUID | YES | NULL | FK → `user_profiles.id` | Manager who approved |
| `created_at` | TIMESTAMP | NO | `now()` | — | Immutable |
| `updated_at` | TIMESTAMP | NO | `now()` | — | Auto-update |

**Indexes:**
```sql
CREATE INDEX idx_leave_requests_teacher_id ON leave_requests(teacher_id);
CREATE INDEX idx_leave_requests_status ON leave_requests(status);
CREATE INDEX idx_leave_requests_date_range ON leave_requests(from_date, to_date);
```

**RLS Policies:**
- Teachers see own leave requests
- Branch managers see leave requests in their branch
- Only managers can approve/deny

---

### 3.6 Make-up Request Tier

#### **makeup_requests** — Student make-up session requests

| Column | Type | Null | Default | Constraint | Notes |
|--------|------|------|---------|-----------|-------|
| `id` | UUID | NO | `gen_random_uuid()` | PK | Make-up request ID |
| `chain_id` | UUID | NO | — | FK → `chains.id` | Multi-tenant |
| `branch_id` | UUID | NO | — | FK → `branches.id` | Which branch |
| `enrollment_id` | UUID | NO | — | FK → `enrollments.id` | Which enrollment |
| `absent_session_id` | UUID | NO | — | FK → `attendance.id` | Which absence triggered request |
| `requested_slot_id` | UUID | NO | — | FK → `class_sessions.id` | Desired make-up slot |
| `status` | ENUM | NO | `'pending'` | CHECK: `'pending', 'approved', 'denied', 'used'` | Request state |
| `requested_by` | ENUM | NO | — | CHECK: `'student', 'parent', 'manager'` | Who requested |
| `manager_response` | VARCHAR(255) | YES | NULL | — | Manager's reason (if denied) |
| `created_at` | TIMESTAMP | NO | `now()` | — | Immutable |
| `updated_at` | TIMESTAMP | NO | `now()` | — | Auto-update |

**Indexes:**
```sql
CREATE INDEX idx_makeup_requests_enrollment_id ON makeup_requests(enrollment_id);
CREATE INDEX idx_makeup_requests_status ON makeup_requests(status);
CREATE INDEX idx_makeup_requests_requested_by ON makeup_requests(requested_by);
```

**Validation on approval:**

- Student must have `credit_balance >= 1`
- Requested slot must have capacity available
- Student not already enrolled in requested slot
- Requested slot must be in future

```sql
CREATE OR REPLACE FUNCTION validate_makeup_approval()
RETURNS TRIGGER AS $$
DECLARE
  credit_balance INT;
  slot_capacity INT;
  current_enrollment INT;
  slot_date DATE;
BEGIN
  IF NEW.status = 'approved' AND OLD.status = 'pending' THEN
    -- Check credit balance
    SELECT COALESCE(sc.credit_balance, 0) INTO credit_balance
    FROM student_credits sc
    WHERE sc.enrollment_id = NEW.enrollment_id
    ORDER BY sc.created_at DESC LIMIT 1;
    
    IF credit_balance < 1 THEN
      RAISE EXCEPTION 'Student does not have makeup credit available';
    END IF;
    
    -- Check slot capacity and date
    SELECT c.capacity, cs.session_date INTO slot_capacity, slot_date
    FROM class_sessions cs
    JOIN classes c ON cs.class_id = c.id
    WHERE cs.id = NEW.requested_slot_id;
    
    IF slot_date <= CURRENT_DATE THEN
      RAISE EXCEPTION 'Cannot request makeup for past session';
    END IF;
    
    -- Check current enrollment in slot (future attendance for this student)
    SELECT COUNT(*) INTO current_enrollment
    FROM attendance a
    WHERE a.class_id IN (SELECT class_id FROM class_sessions WHERE id = NEW.requested_slot_id)
      AND a.session_date = slot_date
      AND a.student_id = (SELECT student_id FROM enrollments WHERE id = NEW.enrollment_id);
    
    IF current_enrollment > 0 THEN
      RAISE EXCEPTION 'Student already enrolled in this slot';
    END IF;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER validate_makeup_before_approve
BEFORE UPDATE ON makeup_requests
FOR EACH ROW
EXECUTE FUNCTION validate_makeup_approval();
```

**Trigger: Deduct credit when makeup used**

```sql
CREATE OR REPLACE FUNCTION deduct_credit_on_makeup_used()
RETURNS TRIGGER AS $$
DECLARE
  current_balance INT;
BEGIN
  IF NEW.status = 'used' THEN
    -- Get current balance
    SELECT COALESCE(credit_balance, 0) INTO current_balance
    FROM student_credits
    WHERE enrollment_id = NEW.enrollment_id
    ORDER BY created_at DESC LIMIT 1;
    
    -- Deduct 1 credit
    INSERT INTO student_credits (
      student_id, branch_id, enrollment_id, credit_type,
      amount_change, credit_balance, reason
    )
    SELECT
      e.student_id, e.branch_id, e.id,
      'used_for_makeup', -1, current_balance - 1,
      'Used for makeup of ' || a.session_date::TEXT
    FROM enrollments e
    JOIN attendance a ON a.id = NEW.absent_session_id
    WHERE e.id = NEW.enrollment_id;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER on_makeup_used
AFTER UPDATE ON makeup_requests
FOR EACH ROW
EXECUTE FUNCTION deduct_credit_on_makeup_used();
```

---

## 4. Views & Materialized Data

For performance, create views to pre-calculate common queries.

### 4.1 Commission Summary View

```sql
CREATE VIEW commission_summary AS
SELECT
  c.user_id,
  u.full_name,
  SUM(CASE WHEN c.status = 'pending' THEN c.earned_amount ELSE 0 END) as pending_earned,
  SUM(CASE WHEN c.status = 'paid' AND c.claw_back = false THEN c.paid_amount ELSE 0 END) as paid_amount,
  SUM(CASE WHEN c.claw_back = true THEN ABS(c.earned_amount) ELSE 0 END) as clawed_back_amount,
  COUNT(CASE WHEN c.status = 'pending' THEN 1 END) as pending_count,
  COUNT(CASE WHEN c.claw_back = true THEN 1 END) as claw_back_count
FROM commissions c
JOIN user_profiles u ON c.user_id = u.id
GROUP BY c.user_id, u.full_name;
```

### 4.2 Payment Status View

```sql
CREATE VIEW enrollment_payment_status AS
SELECT
  e.id as enrollment_id,
  e.student_id,
  e.tuition_amount,
  COALESCE(SUM(p.amount), 0) as amount_paid,
  (e.tuition_amount - COALESCE(SUM(p.amount), 0)) as outstanding_balance,
  e.payment_status,
  e.payment_terms
FROM enrollments e
LEFT JOIN payments p ON e.id = p.enrollment_id AND p.status = 'completed'
GROUP BY e.id, e.student_id, e.tuition_amount, e.payment_status, e.payment_terms;
```

### 4.3 Attendance Summary View

```sql
CREATE VIEW student_attendance_summary AS
SELECT
  e.student_id,
  e.enrollment_id,
  COUNT(CASE WHEN a.status = 'present' THEN 1 END) as sessions_present,
  COUNT(CASE WHEN a.status = 'absent' THEN 1 END) as sessions_absent,
  COUNT(CASE WHEN a.status = 'excused' THEN 1 END) as sessions_excused,
  COUNT(*) as total_sessions,
  ROUND(100.0 * COUNT(CASE WHEN a.status = 'present' THEN 1 END) / COUNT(*), 2) as attendance_percentage
FROM enrollments e
LEFT JOIN attendance a ON e.id = a.enrollment_id
GROUP BY e.student_id, e.enrollment_id;
```

---

## 5. State Machines

### 5.1 Commission Claw-Back State Machine

```
┌─────────────┐
│   PENDING   │  Initial state when enrollment created
│             │  earnings = tuition × commission_rate
│             │  payments = 0
└──────┬──────┘
       │
       │ enrollment.payment_status = fully_paid?
       ↓
┌──────────────┐
│    PAID      │  Commission unlocked for payout
│              │  payments = earned_amount
│              │  Ready to disburse to consultant
└──────┬───────┘
       │
       │ enrollment.status = dropped
       │ AND attendance.present < threshold (4)?
       ↓
┌────────────────────┐
│   CLAWED_BACK      │  Terminal state
│ (claw_back = true) │  payments = 0 (reversed)
│                    │  claw_back_reason logged
└────────────────────┘
```

**Transitions:**
1. `PENDING → PAID`: Automatic when `enrollment.payment_status` becomes `fully_paid`
2. `PAID → CLAWED_BACK`: Automatic when `enrollment.status` becomes `dropped` AND `sessions_attended < 4`
3. `PENDING → CLAWED_BACK`: If student drops before payment is complete

**Data Fields:**
- `status`: ENUM (pending, paid, disputed)
- `claw_back`: BOOLEAN (true = clawed back)
- `claw_back_date`: DATE (when claw-back occurred)
- `claw_back_reason`: TEXT (audit trail)

---

### 5.2 Enrollment Payment Status State Machine

```
┌─────────────────────────────────────────────────────┐
│ UNPAID (0% paid)                                    │
│ No payments recorded yet                            │
│ Commission = pending (not yet paid)                 │
└────────────────┬────────────────────────────────────┘
                 │
                 │ First payment received (< 100%)
                 ↓
┌─────────────────────────────────────────────────────┐
│ PARTIAL (>0%, <100% paid)                           │
│ Partial payment recorded                            │
│ Commission = still pending                          │
│ Parent notified of remaining balance                │
└────────────────┬────────────────────────────────────┘
                 │
                 │ Final payment received (= 100%)
                 ↓
┌─────────────────────────────────────────────────────┐
│ FULLY_PAID (100% paid)                              │
│ All payments received                               │
│ Commission = unlocked to paid status                │
│ Ready for consultant payout                         │
└─────────────────────────────────────────────────────┘
```

**Automatic trigger on payments:**

When a payment is recorded, the trigger recalculates `payment_status`:

```
total_paid = SUM(payments WHERE enrollment_id = X AND status = 'completed')

IF total_paid = 0:
  payment_status = 'unpaid'
ELIF total_paid >= tuition_amount:
  payment_status = 'fully_paid'
  → Unlock commission (status = paid)
ELSE:
  payment_status = 'partial'
```

---

### 5.3 Credit Balance State Machine

```
┌──────────────────────────────────────────┐
│ INITIAL (Enrollment with prepaid tuition)│
│ Student allocated N credits (based on    │
│ class duration: 12 weeks = 12 credits)   │
└───────────────┬──────────────────────────┘
                │
        ┌───────┴───────┐
        ↓               ↓
   ┌─────────┐   ┌──────────────┐
   │ EARNED  │   │ PURCHASED    │
   │ +1 for  │   │ +N credits   │
   │absence  │   │via promo/buy │
   └────┬────┘   └──────┬───────┘
        │                │
        └────────┬───────┘
                 ↓
         ┌──────────────────┐
         │ AVAILABLE        │
         │ balance >= 1     │
         │ Can request      │
         │ make-up session  │
         └────────┬─────────┘
                  │
    ┌─────────────┴─────────────┐
    │ Make-up approved?         │
    ↓                           │ Make-up denied?
┌──────────────────┐            ↓
│ APPROVED BUT     │     ┌─────────────────┐
│ NOT USED         │     │ DENIED          │
│ Awaiting session │     │ Credit remains  │
│ attendance       │     │ available       │
└────────┬─────────┘     └─────────────────┘
         │
         │ Student attends make-up session
         ↓
     ┌──────────┐
     │ USED     │
     │ -1       │
     │ balance  │
     └──────────┘
```

**Credit transaction types:**
- `enrolled_allocation`: Initial credits on enrollment
- `makeup_from_absence`: +1 when absence recorded
- `purchased`: +N when student buys credits
- `used_for_makeup`: -1 when makeup attended
- `expired`: -N at end of academic year (if applicable)

---

## 6. Constraints & Validations

### 6.1 Column Constraints

**Financial amounts must be positive:**
```sql
ALTER TABLE enrollments ADD CONSTRAINT check_tuition_positive CHECK (tuition_amount > 0);
ALTER TABLE payments ADD CONSTRAINT check_payment_positive CHECK (amount > 0);
ALTER TABLE commissions ADD CONSTRAINT check_earned_positive CHECK (earned_amount >= 0);
ALTER TABLE expenses ADD CONSTRAINT check_expense_positive CHECK (amount > 0);
```

**Dates must be valid:**
```sql
ALTER TABLE classes ADD CONSTRAINT check_end_after_start CHECK (end_date >= start_date);
ALTER TABLE leave_requests ADD CONSTRAINT check_leave_dates CHECK (to_date >= from_date);
ALTER TABLE teacher_availability ADD CONSTRAINT check_avail_dates CHECK (unavailable_to >= unavailable_from);
```

**Feedback scores 1-10:**
```sql
ALTER TABLE attendance ADD CONSTRAINT check_feedback_score CHECK (feedback_score IS NULL OR (feedback_score >= 1 AND feedback_score <= 10));
```

**Commission rate 0-100%:**
```sql
ALTER TABLE commissions ADD CONSTRAINT check_commission_rate CHECK (rate > 0 AND rate <= 100);
```

### 6.2 Foreign Key Constraints

All foreign keys with `ON DELETE` and `ON UPDATE` actions:

```sql
ALTER TABLE branches
ADD CONSTRAINT fk_branches_chain_id
FOREIGN KEY (chain_id) REFERENCES chains(id) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE enrollments
ADD CONSTRAINT fk_enrollments_student_id
FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE payments
ADD CONSTRAINT fk_payments_enrollment_id
FOREIGN KEY (enrollment_id) REFERENCES enrollments(id) ON DELETE RESTRICT ON UPDATE CASCADE;

-- And so on for all tables
```

### 6.3 Uniqueness Constraints

```sql
CREATE UNIQUE INDEX idx_user_profiles_email ON user_profiles(email);
CREATE UNIQUE INDEX idx_student_per_class ON enrollments(student_id, class_id) WHERE status != 'dropped';
```

---

## 7. Performance Indexes

### 7.1 Composite Indexes (Multi-column)

```sql
-- Common queries: enrollments by branch and student
CREATE INDEX idx_enrollments_branch_student ON enrollments(branch_id, student_id);

-- Attendance queries by class and date
CREATE INDEX idx_attendance_class_date ON attendance(class_id, session_date DESC);

-- Commission queries by user and status
CREATE INDEX idx_commissions_user_status ON commissions(user_id, status);

-- Payment queries by date range and branch
CREATE INDEX idx_payments_branch_date ON payments(branch_id, payment_date DESC);

-- Leave requests by teacher and date
CREATE INDEX idx_leave_requests_teacher_dates ON leave_requests(teacher_id, from_date, to_date);

-- Audit trail by table and date
CREATE INDEX idx_audit_logs_table_date ON audit_logs(table_name, created_at DESC);
```

### 7.2 Partial Indexes (Filtered)

```sql
-- Only active enrollments (speed up joins)
CREATE INDEX idx_enrollments_active ON enrollments(branch_id, student_id)
WHERE status = 'active';

-- Only pending commissions (finance queries)
CREATE INDEX idx_commissions_pending ON commissions(user_id, status)
WHERE status = 'pending';

-- Only approved leave requests (attendance)
CREATE INDEX idx_leave_requests_approved ON leave_requests(teacher_id, from_date, to_date)
WHERE status = 'approved';

-- Only completed payments (accounting)
CREATE INDEX idx_payments_completed ON payments(enrollment_id, payment_date)
WHERE status = 'completed';
```

---

## 8. Supabase Auth Integration

### 8.1 User Creation Flow

1. **Admin creates user in Supabase Auth:**
   ```
   POST /auth/v1/signup
   {
     "email": "manager@branch.vn",
     "password": "auto-generated",
     "data": {
       "chain_id": "chain-uuid",
       "branch_id": "branch-uuid",
       "role": "branch_manager",
       "full_name": "Manager Name"
     }
   }
   ```

2. **Supabase Auth stores in `auth.users`:**
   - `id` → UUID
   - `email` → manager@branch.vn
   - `raw_user_meta_data` → custom claims (chain_id, branch_id, role)

3. **Trigger creates `user_profiles` record:**
   ```sql
   INSERT INTO user_profiles (id, chain_id, branch_id, role, email, full_name)
   VALUES (auth.users.id, ..., ...)
   ```

4. **JWT issued with custom claims:**
   ```json
   {
     "sub": "user-uuid",
     "email": "manager@branch.vn",
     "role": "branch_manager",
     "branch_id": "branch-uuid",
     "chain_id": "chain-uuid"
   }
   ```

5. **RLS policies read JWT claims to filter data.**

---

## 9. Migration Strategy

### 9.1 Initial Schema (V1)

All tables created in single migration.

### 9.2 Future Breaking Changes (V2+)

```sql
-- V2: Add claw_back_reason column (rename from nullable field)
ALTER TABLE commissions
ADD COLUMN claw_back_reason_v2 VARCHAR(512),
RENAME COLUMN claw_back_reason TO claw_back_reason_v1;

-- Backfill
UPDATE commissions
SET claw_back_reason_v2 = claw_back_reason_v1
WHERE claw_back_reason_v1 IS NOT NULL;

-- Drop old column
ALTER TABLE commissions DROP COLUMN claw_back_reason_v1;
ALTER TABLE commissions RENAME COLUMN claw_back_reason_v2 TO claw_back_reason;

-- V2: Add credit_type enum to distinguish credit sources
ALTER TABLE student_credits
ADD COLUMN credit_type_v2 VARCHAR(50);

-- Backfill based on reason
UPDATE student_credits
SET credit_type_v2 = 
  CASE 
    WHEN reason LIKE 'Absent%' THEN 'makeup_from_absence'
    WHEN reason LIKE 'Used for%' THEN 'used_for_makeup'
    ELSE 'other'
  END;

-- V2: Add payment_proof to payments for receipt upload
ALTER TABLE payments
ADD COLUMN payment_proof JSONB;
```

---

## 10. SQL Utilities

### 10.1 Recalculate Commission Status (Batch Job)

```sql
-- Run monthly to ensure all commissions are in correct state
BEGIN;

-- Update commissions to PAID where enrollment is fully_paid
UPDATE commissions c
SET status = 'paid'::commission_status,
    paid_amount = earned_amount,
    updated_at = now()
WHERE c.status = 'pending'
  AND c.enrollment_id IN (
    SELECT id FROM enrollments WHERE payment_status = 'fully_paid'
  );

-- Claw back commissions where student dropped < 4 sessions
UPDATE commissions c
SET claw_back = true,
    claw_back_date = CURRENT_DATE,
    claw_back_reason = 'Student dropped after ' || e.sessions_attended || ' sessions',
    paid_amount = 0,
    updated_at = now()
WHERE c.claw_back = false
  AND c.enrollment_id IN (
    SELECT id FROM enrollments WHERE status = 'dropped' AND sessions_attended < 4
  );

COMMIT;
```

### 10.2 Enrollment Payment Status Report

```sql
SELECT
  e.id as enrollment_id,
  s.first_name || ' ' || s.last_name as student_name,
  e.tuition_amount,
  COALESCE(SUM(p.amount), 0) as total_paid,
  (e.tuition_amount - COALESCE(SUM(p.amount), 0)) as outstanding,
  e.payment_status,
  COUNT(a.id) as sessions_attended,
  MAX(a.session_date) as last_session_date
FROM enrollments e
JOIN students s ON e.student_id = s.id
LEFT JOIN payments p ON e.id = p.enrollment_id AND p.status = 'completed'
LEFT JOIN attendance a ON e.id = a.enrollment_id AND a.status = 'present'
WHERE e.status = 'active'
GROUP BY e.id, s.first_name, s.last_name, e.tuition_amount, e.payment_status
ORDER BY e.created_at DESC;
```

---

## 11. Document History

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 1.0 | 2026-05-19 | harrynggg | Initial data model specification for EduFlow V1 |

---

**End of Data Model Specification v1.0**
