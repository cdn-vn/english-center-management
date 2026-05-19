-- ============================================================================
-- 20260519000300_03_students_enrollment.sql
-- Student & enrollment tier: students, enrollments, student_credits.
-- ============================================================================
-- Source: .pms/knowledge/docs/data-model.md  §3.2
-- Issue:  #15
--
-- VN-specific rules enforced here:
--   - Tuition non-refundable: surfaced via non_refundable_acknowledged BOOLEAN
--     (UI must collect explicit acknowledgement before INSERT).
--   - Per-class single active enrollment: partial unique index on
--     (student_id, class_id) WHERE status != 'dropped'.
--   - sessions_attended cached on enrollments for claw-back evaluation
--     (incremented by trigger in §04_attendance_scores).
-- ============================================================================

CREATE TYPE enrollment_status      AS ENUM ('active', 'on_leave', 'dropped', 'graduated');
CREATE TYPE enrollment_payment_status AS ENUM ('unpaid', 'partial', 'fully_paid');
CREATE TYPE student_credit_type   AS ENUM (
  'enrolled_allocation',
  'makeup_from_absence',
  'purchased',
  'used_for_makeup',
  'expired'
);

-- ----------------------------------------------------------------------------
-- students
-- ----------------------------------------------------------------------------
CREATE TABLE students (
  id             UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  chain_id       UUID         NOT NULL,
  branch_id      UUID         NOT NULL,
  first_name     VARCHAR(100) NOT NULL,
  last_name      VARCHAR(100) NOT NULL,
  email          VARCHAR(255),
  phone          VARCHAR(20),
  date_of_birth  DATE,
  -- parent_id is nullable: adult learners (16+) self-manage their account.
  parent_id      UUID,
  photo_url      VARCHAR(512),
  created_at     TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ  NOT NULL DEFAULT now(),
  CONSTRAINT fk_students_chain_id
    FOREIGN KEY (chain_id) REFERENCES chains(id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  -- Composite FK (branch_id, chain_id) -> branches(id, chain_id) is added
  -- AFTER the table is created (`fk_students_branch_chain`). It supersedes
  -- the single-column branch_id FK by enforcing tenant coherence too.
  CONSTRAINT fk_students_parent_id
    FOREIGN KEY (parent_id) REFERENCES user_profiles(id)
    ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX idx_students_chain_id    ON students(chain_id);
CREATE INDEX idx_students_branch_id   ON students(branch_id);
CREATE INDEX idx_students_parent_id   ON students(parent_id);
-- Tenant-scoped composite for branch student lists.
CREATE INDEX idx_students_branch_created ON students(branch_id, created_at DESC);

-- Composite UNIQUE — children (enrollments, attendance) reference students by
-- (id, branch_id, chain_id) to enforce tenant coherence at FK level.
ALTER TABLE students
  ADD CONSTRAINT students_id_branch_chain_uk UNIQUE (id, branch_id, chain_id);

-- Composite FK from students -> branches keeps students.branch_id and
-- students.chain_id consistent with the parent branch.
ALTER TABLE students
  ADD CONSTRAINT fk_students_branch_chain
  FOREIGN KEY (branch_id, chain_id) REFERENCES branches(id, chain_id)
  ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TRIGGER trg_students_touch_updated_at
  BEFORE UPDATE ON students
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ----------------------------------------------------------------------------
-- enrollments — tuition contracts linking students to classes
-- ----------------------------------------------------------------------------
CREATE TABLE enrollments (
  id                            UUID                      PRIMARY KEY DEFAULT gen_random_uuid(),
  chain_id                      UUID                      NOT NULL,
  branch_id                     UUID                      NOT NULL,
  student_id                    UUID                      NOT NULL,
  class_id                      UUID                      NOT NULL,
  sales_consultant_id           UUID,
  -- Tuition stored in VND (integer dong). Stored as BIGINT to handle multi-
  -- year tuition packages without overflow.
  tuition_amount                BIGINT                    NOT NULL,
  payment_terms                 JSONB                     NOT NULL,
  non_refundable_acknowledged   BOOLEAN                   NOT NULL DEFAULT false,
  status                        enrollment_status         NOT NULL DEFAULT 'active',
  payment_status                enrollment_payment_status NOT NULL DEFAULT 'unpaid',
  -- Cached count of present-status attendance for fast claw-back evaluation.
  sessions_attended             INT                       NOT NULL DEFAULT 0,
  created_at                    TIMESTAMPTZ               NOT NULL DEFAULT now(),
  updated_at                    TIMESTAMPTZ               NOT NULL DEFAULT now(),
  CONSTRAINT fk_enrollments_chain_id
    FOREIGN KEY (chain_id) REFERENCES chains(id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  -- Composite FK to branches enforces (branch_id, chain_id) coherence.
  CONSTRAINT fk_enrollments_branch_chain
    FOREIGN KEY (branch_id, chain_id) REFERENCES branches(id, chain_id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  -- Composite FK to students forces the enrollment's tenant tuple to match
  -- the student's tenant tuple — prevents cross-tenant student attachment.
  CONSTRAINT fk_enrollments_student_branch_chain
    FOREIGN KEY (student_id, branch_id, chain_id)
    REFERENCES students(id, branch_id, chain_id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  -- Composite FK to classes forces the enrollment's tenant tuple to match
  -- the class's tenant tuple — prevents enrolling into a class in another
  -- branch/chain.
  CONSTRAINT fk_enrollments_class_branch_chain
    FOREIGN KEY (class_id, branch_id, chain_id)
    REFERENCES classes(id, branch_id, chain_id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_enrollments_sales_consultant_id
    FOREIGN KEY (sales_consultant_id) REFERENCES user_profiles(id)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT chk_enrollments_tuition_positive    CHECK (tuition_amount > 0),
  CONSTRAINT chk_enrollments_sessions_nonneg     CHECK (sessions_attended >= 0)
);

CREATE INDEX idx_enrollments_chain_id              ON enrollments(chain_id);
CREATE INDEX idx_enrollments_branch_id             ON enrollments(branch_id);
CREATE INDEX idx_enrollments_student_id            ON enrollments(student_id);
CREATE INDEX idx_enrollments_class_id              ON enrollments(class_id);
CREATE INDEX idx_enrollments_status                ON enrollments(status);
CREATE INDEX idx_enrollments_payment_status        ON enrollments(payment_status);
CREATE INDEX idx_enrollments_sales_consultant_id   ON enrollments(sales_consultant_id);
-- Composite: branch-scoped student lookup (common query pattern).
CREATE INDEX idx_enrollments_branch_student        ON enrollments(branch_id, student_id);
-- Partial: only active enrollments accelerate dashboard joins.
CREATE INDEX idx_enrollments_active
  ON enrollments(branch_id, student_id)
  WHERE status = 'active';
-- Uniqueness: a student can only have one non-dropped enrollment per class.
CREATE UNIQUE INDEX idx_student_per_class
  ON enrollments(student_id, class_id)
  WHERE status != 'dropped';

-- Composite UNIQUE so children (attendance, payments, commissions,
-- makeup_requests) can FK on (enrollment_id, branch_id, chain_id).
ALTER TABLE enrollments
  ADD CONSTRAINT enrollments_id_branch_chain_uk UNIQUE (id, branch_id, chain_id);

CREATE TRIGGER trg_enrollments_touch_updated_at
  BEFORE UPDATE ON enrollments
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ----------------------------------------------------------------------------
-- student_credits — credit balance ledger for make-up sessions
-- ----------------------------------------------------------------------------
CREATE TABLE student_credits (
  id                 UUID                 PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id         UUID                 NOT NULL,
  branch_id          UUID                 NOT NULL,
  -- Promotional / system credits can exist without an enrollment context.
  enrollment_id      UUID,
  credit_type        student_credit_type  NOT NULL,
  amount_change      INT                  NOT NULL,
  credit_balance     INT                  NOT NULL,
  reason             VARCHAR(255),
  transaction_date   DATE                 NOT NULL DEFAULT CURRENT_DATE,
  created_at         TIMESTAMPTZ          NOT NULL DEFAULT now(),
  CONSTRAINT fk_student_credits_student_id
    FOREIGN KEY (student_id) REFERENCES students(id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_student_credits_branch_id
    FOREIGN KEY (branch_id) REFERENCES branches(id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_student_credits_enrollment_id
    FOREIGN KEY (enrollment_id) REFERENCES enrollments(id)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT chk_student_credits_amount_nonzero   CHECK (amount_change <> 0),
  CONSTRAINT chk_student_credits_balance_nonneg   CHECK (credit_balance >= 0)
);

CREATE INDEX idx_student_credits_student_id        ON student_credits(student_id);
CREATE INDEX idx_student_credits_enrollment_id     ON student_credits(enrollment_id);
CREATE INDEX idx_student_credits_transaction_date  ON student_credits(transaction_date DESC);
