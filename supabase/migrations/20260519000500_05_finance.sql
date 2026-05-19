-- ============================================================================
-- 20260519000500_05_finance.sql
-- Finance tier: payments, commissions, expenses.
-- ============================================================================
-- Source: .pms/knowledge/docs/data-model.md  §3.4
-- Issue:  #15
--
-- Spec note: data-model.md does NOT define separate `leads`, `contracts`, or
-- `vat_reports` tables. Lead pipeline tracking is currently captured by the
-- `sales_consultant_id` FK on `enrollments` and the commission lifecycle.
-- VAT-format export is a reporting concern (Misa/Bravo) over `payments` and
-- `expenses`; no dedicated table is required at V1.
--
-- VN-specific rules enforced:
--   - Commission stays 'pending' until enrollment.payment_status = fully_paid.
--   - Commission claw_back triggers if student drops with sessions_attended < 4.
-- ============================================================================

CREATE TYPE payment_method   AS ENUM ('cash', 'bank_transfer', 'ewallet', 'credit');
CREATE TYPE payment_status   AS ENUM ('pending', 'completed', 'refunded');
CREATE TYPE commission_status AS ENUM ('pending', 'paid', 'disputed');
CREATE TYPE expense_category AS ENUM ('salary', 'rent', 'utilities', 'marketing', 'materials', 'other');
CREATE TYPE expense_status   AS ENUM ('pending', 'approved', 'paid');

-- ----------------------------------------------------------------------------
-- payments — tuition payment transactions
-- ----------------------------------------------------------------------------
CREATE TABLE payments (
  id              UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
  chain_id        UUID            NOT NULL,
  branch_id       UUID            NOT NULL,
  enrollment_id   UUID            NOT NULL,
  amount          BIGINT          NOT NULL,
  payment_method  payment_method  NOT NULL,
  payment_date    DATE            NOT NULL DEFAULT CURRENT_DATE,
  recorded_by     UUID,
  receipt_file    VARCHAR(512),
  status          payment_status  NOT NULL DEFAULT 'completed',
  created_at      TIMESTAMPTZ     NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ     NOT NULL DEFAULT now(),
  CONSTRAINT fk_payments_chain_id
    FOREIGN KEY (chain_id) REFERENCES chains(id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  -- Composite FK to branches.
  CONSTRAINT fk_payments_branch_chain
    FOREIGN KEY (branch_id, chain_id) REFERENCES branches(id, chain_id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  -- Composite FK to enrollments — payment cannot post against an enrollment
  -- from a different branch/chain.
  CONSTRAINT fk_payments_enrollment_branch_chain
    FOREIGN KEY (enrollment_id, branch_id, chain_id)
    REFERENCES enrollments(id, branch_id, chain_id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_payments_recorded_by
    FOREIGN KEY (recorded_by) REFERENCES user_profiles(id)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT chk_payments_amount_positive CHECK (amount > 0)
);

CREATE INDEX idx_payments_chain_id        ON payments(chain_id);
CREATE INDEX idx_payments_branch_id       ON payments(branch_id);
CREATE INDEX idx_payments_enrollment_id   ON payments(enrollment_id);
CREATE INDEX idx_payments_payment_date    ON payments(payment_date DESC);
CREATE INDEX idx_payments_recorded_by     ON payments(recorded_by);
CREATE INDEX idx_payments_branch_date     ON payments(branch_id, payment_date DESC);
CREATE INDEX idx_payments_completed
  ON payments(enrollment_id, payment_date)
  WHERE status = 'completed';

CREATE TRIGGER trg_payments_touch_updated_at
  BEFORE UPDATE ON payments
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ----------------------------------------------------------------------------
-- commissions — sales commission tracking
-- ----------------------------------------------------------------------------
CREATE TABLE commissions (
  id                    UUID               PRIMARY KEY DEFAULT gen_random_uuid(),
  chain_id              UUID               NOT NULL,
  branch_id             UUID               NOT NULL,
  enrollment_id         UUID               NOT NULL,
  user_id               UUID               NOT NULL,
  earned_amount         BIGINT             NOT NULL,
  paid_amount           BIGINT             NOT NULL DEFAULT 0,
  rate                  DECIMAL(5,2)       NOT NULL,
  status                commission_status  NOT NULL DEFAULT 'pending',
  claw_back             BOOLEAN            NOT NULL DEFAULT false,
  claw_back_reason      VARCHAR(255),
  claw_back_date        DATE,
  sessions_attended     INT                NOT NULL DEFAULT 0,
  -- VN rule: claw back if student drops before this many sessions.
  claw_back_threshold   INT                NOT NULL DEFAULT 4,
  created_at            TIMESTAMPTZ        NOT NULL DEFAULT now(),
  updated_at            TIMESTAMPTZ        NOT NULL DEFAULT now(),
  CONSTRAINT fk_commissions_chain_id
    FOREIGN KEY (chain_id) REFERENCES chains(id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  -- Composite FK to branches.
  CONSTRAINT fk_commissions_branch_chain
    FOREIGN KEY (branch_id, chain_id) REFERENCES branches(id, chain_id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  -- Composite FK to enrollments — commission cannot belong to an enrollment
  -- from a different branch/chain.
  CONSTRAINT fk_commissions_enrollment_branch_chain
    FOREIGN KEY (enrollment_id, branch_id, chain_id)
    REFERENCES enrollments(id, branch_id, chain_id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_commissions_user_id
    FOREIGN KEY (user_id) REFERENCES user_profiles(id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT chk_commissions_earned_nonneg    CHECK (earned_amount >= 0),
  CONSTRAINT chk_commissions_paid_nonneg      CHECK (paid_amount >= 0),
  CONSTRAINT chk_commissions_rate             CHECK (rate > 0 AND rate <= 100),
  CONSTRAINT chk_commissions_sessions_nonneg  CHECK (sessions_attended >= 0),
  CONSTRAINT chk_commissions_threshold_pos    CHECK (claw_back_threshold > 0)
);

CREATE INDEX idx_commissions_chain_id       ON commissions(chain_id);
CREATE INDEX idx_commissions_branch_id      ON commissions(branch_id);
CREATE INDEX idx_commissions_enrollment_id  ON commissions(enrollment_id);
CREATE INDEX idx_commissions_user_id        ON commissions(user_id);
CREATE INDEX idx_commissions_status         ON commissions(status);
CREATE INDEX idx_commissions_claw_back      ON commissions(claw_back);
CREATE INDEX idx_commissions_user_status    ON commissions(user_id, status);
CREATE INDEX idx_commissions_pending
  ON commissions(user_id, status)
  WHERE status = 'pending';

CREATE TRIGGER trg_commissions_touch_updated_at
  BEFORE UPDATE ON commissions
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ----------------------------------------------------------------------------
-- expenses — operational expenses
-- ----------------------------------------------------------------------------
CREATE TABLE expenses (
  id            UUID              PRIMARY KEY DEFAULT gen_random_uuid(),
  chain_id      UUID              NOT NULL,
  branch_id     UUID              NOT NULL,
  amount        BIGINT            NOT NULL,
  category      expense_category  NOT NULL,
  description   VARCHAR(512)      NOT NULL,
  status        expense_status    NOT NULL DEFAULT 'pending',
  invoice_file  VARCHAR(512),
  recorded_by   UUID,
  approved_by   UUID,
  expense_date  DATE              NOT NULL DEFAULT CURRENT_DATE,
  created_at    TIMESTAMPTZ       NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ       NOT NULL DEFAULT now(),
  CONSTRAINT fk_expenses_chain_id
    FOREIGN KEY (chain_id) REFERENCES chains(id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  -- Composite FK to branches enforces (branch_id, chain_id) coherence.
  CONSTRAINT fk_expenses_branch_chain
    FOREIGN KEY (branch_id, chain_id) REFERENCES branches(id, chain_id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_expenses_recorded_by
    FOREIGN KEY (recorded_by) REFERENCES user_profiles(id)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_expenses_approved_by
    FOREIGN KEY (approved_by) REFERENCES user_profiles(id)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT chk_expenses_amount_positive CHECK (amount > 0)
);

CREATE INDEX idx_expenses_chain_id     ON expenses(chain_id);
CREATE INDEX idx_expenses_branch_id    ON expenses(branch_id);
CREATE INDEX idx_expenses_category     ON expenses(category);
CREATE INDEX idx_expenses_status       ON expenses(status);
CREATE INDEX idx_expenses_expense_date ON expenses(expense_date DESC);

CREATE TRIGGER trg_expenses_touch_updated_at
  BEFORE UPDATE ON expenses
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ============================================================================
-- BUSINESS-LOGIC TRIGGERS
-- ============================================================================

-- ----------------------------------------------------------------------------
-- On enrollment create: insert initial commission row (status=pending)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.calc_initial_commission()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  commission_rate DECIMAL(5,2) := 10.00;  -- 10% default; configurable in v2
BEGIN
  -- Only create a commission row when a sales consultant is recorded.
  IF NEW.sales_consultant_id IS NOT NULL THEN
    INSERT INTO commissions (
      chain_id, branch_id, enrollment_id, user_id,
      earned_amount, paid_amount, rate, status, claw_back
    )
    VALUES (
      NEW.chain_id, NEW.branch_id, NEW.id, NEW.sales_consultant_id,
      (NEW.tuition_amount * commission_rate / 100)::BIGINT,
      0,
      commission_rate,
      'pending',
      false
    );
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_enrollments_create_commission
  AFTER INSERT ON enrollments
  FOR EACH ROW EXECUTE FUNCTION public.calc_initial_commission();

-- ----------------------------------------------------------------------------
-- On payment insert: recalc enrollment.payment_status
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.update_enrollment_payment_status()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  total_paid       BIGINT;
  tuition_amount   BIGINT;
  new_status       enrollment_payment_status;
BEGIN
  SELECT e.tuition_amount INTO tuition_amount
    FROM enrollments e
   WHERE e.id = NEW.enrollment_id;

  SELECT COALESCE(SUM(p.amount), 0) INTO total_paid
    FROM payments p
   WHERE p.enrollment_id = NEW.enrollment_id
     AND p.status = 'completed';

  IF total_paid = 0 THEN
    new_status := 'unpaid';
  ELSIF total_paid >= tuition_amount THEN
    new_status := 'fully_paid';
  ELSE
    new_status := 'partial';
  END IF;

  UPDATE enrollments
     SET payment_status = new_status
   WHERE id = NEW.enrollment_id;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_payments_update_enrollment_status
  AFTER INSERT ON payments
  FOR EACH ROW EXECUTE FUNCTION public.update_enrollment_payment_status();

-- ----------------------------------------------------------------------------
-- On enrollment payment_status -> fully_paid: unlock commission to 'paid'
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.unlock_commission_on_full_payment()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.payment_status = 'fully_paid'
     AND OLD.payment_status IS DISTINCT FROM 'fully_paid' THEN
    UPDATE commissions
       SET status      = 'paid',
           paid_amount = earned_amount,
           updated_at  = now()
     WHERE enrollment_id = NEW.id
       AND status        = 'pending'
       AND claw_back     = false;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_enrollments_unlock_commission
  AFTER UPDATE ON enrollments
  FOR EACH ROW EXECUTE FUNCTION public.unlock_commission_on_full_payment();

-- ----------------------------------------------------------------------------
-- On enrollment dropped: evaluate claw-back (sessions_attended < threshold)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.check_claw_back_on_drop()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  commission_rec  RECORD;
  sessions_count  INT;
  threshold       INT;
BEGIN
  IF NEW.status = 'dropped' AND OLD.status IS DISTINCT FROM 'dropped' THEN
    SELECT * INTO commission_rec
      FROM commissions
     WHERE enrollment_id = NEW.id AND claw_back = false
     LIMIT 1;

    IF NOT FOUND THEN
      RETURN NEW;
    END IF;

    SELECT COUNT(*) INTO sessions_count
      FROM attendance
     WHERE enrollment_id = NEW.id AND status = 'present';

    threshold := COALESCE(commission_rec.claw_back_threshold, 4);

    IF sessions_count < threshold THEN
      UPDATE commissions
         SET claw_back        = true,
             claw_back_date   = CURRENT_DATE,
             claw_back_reason = 'Student dropped after ' || sessions_count
                                || ' sessions (< ' || threshold || ' threshold)',
             paid_amount      = 0,
             updated_at       = now()
       WHERE id = commission_rec.id;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_enrollments_check_claw_back
  AFTER UPDATE ON enrollments
  FOR EACH ROW EXECUTE FUNCTION public.check_claw_back_on_drop();
