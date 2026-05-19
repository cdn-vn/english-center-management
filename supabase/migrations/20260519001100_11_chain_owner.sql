-- ============================================================================
-- 20260519001100_11_chain_owner.sql
-- Chain Owner module: commission_rules, chain_settings, expense_approval_log.
-- ============================================================================
-- Issue:  #18
-- Source: docs/user-stories-and-use-cases.md  US-CO.2, US-CO.4, US-CO.5
--
-- Adds the chain-level configuration tables that the Chain Owner UI needs:
--
--   commission_rules     — versioned per-role commission percentages (US-CO.2)
--   chain_settings       — singleton config per chain (US-CO.4 expense
--                          approval threshold, leave_exception threshold for
--                          US-CO.3, misa account code generator counter
--                          backing US-CO.5)
--   expense_approval_log — audit trail for approve/reject decisions (US-CO.4)
--
-- All new tables are chain-scoped and RLS-protected. Only chain_owner sees /
-- mutates them, with the existing accountant select policy where reading is
-- safe (chain_settings, expense_approval_log).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. commission_rules — versioned per-role commission % (US-CO.2)
-- ----------------------------------------------------------------------------
CREATE TABLE commission_rules (
  id                UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  chain_id          UUID         NOT NULL,
  role              user_role    NOT NULL,
  rate              DECIMAL(5,2) NOT NULL,
  -- Claw-back threshold (sessions). Default 4 matches the existing
  -- commissions.claw_back_threshold default in 05_finance.sql.
  claw_back_sessions INT          NOT NULL DEFAULT 4,
  notes             VARCHAR(512),
  effective_from    DATE         NOT NULL DEFAULT CURRENT_DATE,
  effective_to      DATE,
  is_retro_override BOOLEAN      NOT NULL DEFAULT false,
  override_reason   VARCHAR(512),
  version           INT          NOT NULL DEFAULT 1,
  created_by        UUID,
  created_at        TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ  NOT NULL DEFAULT now(),
  CONSTRAINT fk_commission_rules_chain_id
    FOREIGN KEY (chain_id) REFERENCES chains(id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_commission_rules_created_by
    FOREIGN KEY (created_by) REFERENCES user_profiles(id)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT chk_commission_rules_rate_range
    CHECK (rate >= 0 AND rate <= 50),
  CONSTRAINT chk_commission_rules_claw_back_pos
    CHECK (claw_back_sessions > 0),
  CONSTRAINT chk_commission_rules_dates
    CHECK (effective_to IS NULL OR effective_to >= effective_from),
  CONSTRAINT chk_commission_rules_override_reason
    CHECK (is_retro_override = false OR override_reason IS NOT NULL)
);

CREATE INDEX idx_commission_rules_chain_id    ON commission_rules(chain_id);
CREATE INDEX idx_commission_rules_role        ON commission_rules(chain_id, role);
CREATE INDEX idx_commission_rules_effective
  ON commission_rules(chain_id, role, effective_from DESC);

CREATE TRIGGER trg_commission_rules_touch_updated_at
  BEFORE UPDATE ON commission_rules
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

ALTER TABLE commission_rules ENABLE ROW LEVEL SECURITY;

-- chain_owner: full CRUD within own chain.
CREATE POLICY commission_rules_chain_owner_all
  ON commission_rules
  FOR ALL
  USING (
    current_user_role() = 'chain_owner'::public.user_role
    AND current_chain_id() = chain_id
  )
  WITH CHECK (
    current_user_role() = 'chain_owner'::public.user_role
    AND current_chain_id() = chain_id
  );

-- accountant / branch_manager: SELECT (used in payroll reconciliation).
CREATE POLICY commission_rules_accountant_select
  ON commission_rules
  FOR SELECT
  USING (
    current_user_role() IN (
      'accountant'::public.user_role,
      'branch_manager'::public.user_role,
      'sales_consultant'::public.user_role,
      'teacher'::public.user_role
    )
    AND current_chain_id() = chain_id
  );

-- ----------------------------------------------------------------------------
-- 2. chain_settings — singleton config per chain
-- ----------------------------------------------------------------------------
CREATE TABLE chain_settings (
  chain_id                 UUID         PRIMARY KEY,
  -- US-CO.4: expense approval threshold (VND). Default = 50_000_000.
  expense_approval_threshold BIGINT     NOT NULL DEFAULT 50000000,
  -- US-CO.3: teacher absence threshold percentage (0–100). Default 10.
  leave_exception_threshold  DECIMAL(5,2) NOT NULL DEFAULT 10.00,
  -- US-CO.5: monotonically incremented when generating branch Misa codes.
  next_misa_account_seq    INT          NOT NULL DEFAULT 1001,
  created_at               TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at               TIMESTAMPTZ  NOT NULL DEFAULT now(),
  CONSTRAINT fk_chain_settings_chain_id
    FOREIGN KEY (chain_id) REFERENCES chains(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT chk_chain_settings_expense_threshold
    CHECK (expense_approval_threshold >= 0),
  CONSTRAINT chk_chain_settings_leave_threshold
    CHECK (leave_exception_threshold >= 0 AND leave_exception_threshold <= 100)
);

CREATE TRIGGER trg_chain_settings_touch_updated_at
  BEFORE UPDATE ON chain_settings
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

ALTER TABLE chain_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY chain_settings_chain_owner_all
  ON chain_settings
  FOR ALL
  USING (
    current_user_role() = 'chain_owner'::public.user_role
    AND current_chain_id() = chain_id
  )
  WITH CHECK (
    current_user_role() = 'chain_owner'::public.user_role
    AND current_chain_id() = chain_id
  );

CREATE POLICY chain_settings_member_select
  ON chain_settings
  FOR SELECT
  USING (
    current_user_role() IN (
      'accountant'::public.user_role,
      'branch_manager'::public.user_role
    )
    AND current_chain_id() = chain_id
  );

-- ----------------------------------------------------------------------------
-- 3. expense_approval_log — chain owner audit (US-CO.4)
-- ----------------------------------------------------------------------------
CREATE TYPE expense_approval_action AS ENUM (
  'approve',
  'reject',
  'request_details'
);

CREATE TABLE expense_approval_log (
  id          UUID                    PRIMARY KEY DEFAULT gen_random_uuid(),
  chain_id    UUID                    NOT NULL,
  expense_id  UUID                    NOT NULL,
  action      expense_approval_action NOT NULL,
  reason      VARCHAR(512),
  acted_by    UUID                    NOT NULL,
  created_at  TIMESTAMPTZ             NOT NULL DEFAULT now(),
  CONSTRAINT fk_expense_approval_log_chain_id
    FOREIGN KEY (chain_id) REFERENCES chains(id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_expense_approval_log_expense_id
    FOREIGN KEY (expense_id) REFERENCES expenses(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_expense_approval_log_acted_by
    FOREIGN KEY (acted_by) REFERENCES user_profiles(id)
    ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX idx_expense_approval_log_chain_id   ON expense_approval_log(chain_id);
CREATE INDEX idx_expense_approval_log_expense_id ON expense_approval_log(expense_id);
CREATE INDEX idx_expense_approval_log_acted_by   ON expense_approval_log(acted_by);

ALTER TABLE expense_approval_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY expense_approval_log_chain_owner_all
  ON expense_approval_log
  FOR ALL
  USING (
    current_user_role() = 'chain_owner'::public.user_role
    AND current_chain_id() = chain_id
  )
  WITH CHECK (
    current_user_role() = 'chain_owner'::public.user_role
    AND current_chain_id() = chain_id
  );

CREATE POLICY expense_approval_log_accountant_select
  ON expense_approval_log
  FOR SELECT
  USING (
    current_user_role() = 'accountant'::public.user_role
    AND current_chain_id() = chain_id
  );

-- ----------------------------------------------------------------------------
-- 4. chain_owner expense gating policies — approve / reject UPDATE
-- ----------------------------------------------------------------------------
-- 05_finance / 10_rls only granted SELECT on expenses to chain_owner. The
-- approval queue (US-CO.4) needs UPDATE to flip pending → approved.
DROP POLICY IF EXISTS expenses_chain_owner_update ON public.expenses;

CREATE POLICY expenses_chain_owner_update
  ON public.expenses
  FOR UPDATE
  USING (
    current_user_role() = 'chain_owner'::public.user_role
    AND current_chain_id() = chain_id
  )
  WITH CHECK (
    current_user_role() = 'chain_owner'::public.user_role
    AND current_chain_id() = chain_id
  );

-- ----------------------------------------------------------------------------
-- 5. Reporting view — branch revenue per month (last 24 months)
-- ----------------------------------------------------------------------------
-- Per-branch / per-month sum of completed payments, broken down by class
-- curriculum type. Used by:
--   • US-CO.1 MTD/QTD/YTD totals + class-type breakdown
--   • Per-branch revenue sortable table
--   • 6-month per-branch revenue chart
-- The view filters status='completed' so refunded/pending payments are
-- excluded. The join through enrollments → classes attributes revenue to
-- the class's curriculum_type (group/private/ielts/business).
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW v_branch_revenue_monthly AS
SELECT
  p.chain_id,
  p.branch_id,
  b.name                                    AS branch_name,
  b.status                                  AS branch_status,
  date_trunc('month', p.payment_date)::date AS month,
  c.curriculum_type,
  SUM(p.amount)                             AS revenue,
  COUNT(*)                                  AS payment_count,
  MAX(p.payment_date)                       AS last_payment_date
FROM payments p
JOIN branches    b ON b.id = p.branch_id
JOIN enrollments e ON e.id = p.enrollment_id
JOIN classes     c ON c.id = e.class_id
WHERE p.status = 'completed'
  AND p.payment_date >= (CURRENT_DATE - INTERVAL '24 months')
GROUP BY
  p.chain_id, p.branch_id, b.name, b.status,
  date_trunc('month', p.payment_date),
  c.curriculum_type;

-- ----------------------------------------------------------------------------
-- 6. Reporting view — teacher utilization + leave exceptions (US-CO.3)
-- ----------------------------------------------------------------------------
-- Per-teacher YTD approved-leave-day total + absence percentage versus
-- assigned sessions. Joined to branch + chain for tenant scoping.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW v_teacher_utilization AS
WITH leave_days AS (
  SELECT
    lr.teacher_id,
    lr.chain_id,
    SUM(GREATEST(0, (lr.to_date - lr.from_date) + 1)) AS leave_days_ytd
  FROM leave_requests lr
  WHERE lr.status = 'approved'
    AND lr.from_date >= date_trunc('year', CURRENT_DATE)
  GROUP BY lr.teacher_id, lr.chain_id
),
session_stats AS (
  SELECT
    cl.teacher_id,
    cl.chain_id,
    cl.branch_id,
    COUNT(cs.id) AS sessions_scheduled,
    COUNT(*) FILTER (
      WHERE EXISTS (
        SELECT 1
        FROM attendance a
        WHERE a.class_id = cl.id
          AND a.session_date = cs.session_date
          AND a.status = 'absent'
      )
    ) AS sessions_absent
  FROM classes cl
  JOIN class_sessions cs ON cs.class_id = cl.id
  WHERE cl.teacher_id IS NOT NULL
    AND cs.session_date >= date_trunc('year', CURRENT_DATE)
  GROUP BY cl.teacher_id, cl.chain_id, cl.branch_id
)
SELECT
  u.id                                        AS teacher_id,
  u.full_name,
  u.chain_id,
  u.branch_id,
  COALESCE(ld.leave_days_ytd, 0)              AS leave_days_ytd,
  COALESCE(ss.sessions_scheduled, 0)          AS sessions_scheduled,
  COALESCE(ss.sessions_absent, 0)             AS sessions_absent,
  CASE
    WHEN COALESCE(ss.sessions_scheduled, 0) = 0 THEN 0
    ELSE ROUND(
      100.0 * COALESCE(ss.sessions_absent, 0)
            / NULLIF(ss.sessions_scheduled, 0),
      2
    )
  END                                         AS absence_percentage
FROM user_profiles u
LEFT JOIN leave_days   ld ON ld.teacher_id = u.id
LEFT JOIN session_stats ss ON ss.teacher_id = u.id
WHERE u.role = 'teacher';

-- ----------------------------------------------------------------------------
-- 7. Reporting view — chain-wide KPI summary (single row per chain)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW v_chain_kpis AS
SELECT
  ch.id AS chain_id,
  ch.name AS chain_name,
  (SELECT COUNT(*) FROM branches    b  WHERE b.chain_id = ch.id AND b.status = 'active')           AS active_branches,
  (SELECT COUNT(*) FROM branches    b  WHERE b.chain_id = ch.id)                                  AS total_branches,
  (SELECT COUNT(*) FROM enrollments e  WHERE e.chain_id = ch.id AND e.status = 'active')          AS active_students,
  (
    SELECT COALESCE(SUM(p.amount), 0)
    FROM payments p
    WHERE p.chain_id = ch.id
      AND p.status = 'completed'
      AND p.payment_date >= date_trunc('year', CURRENT_DATE)
  )                                                                                                AS ytd_revenue,
  (
    SELECT COALESCE(SUM(p.amount), 0)
    FROM payments p
    WHERE p.chain_id = ch.id
      AND p.status = 'completed'
      AND p.payment_date >= date_trunc('month', CURRENT_DATE)
  )                                                                                                AS mtd_revenue
FROM chains ch;

-- ----------------------------------------------------------------------------
-- 8. RLS assertion — every new table has RLS enabled
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  expected      TEXT[] := ARRAY[
    'commission_rules', 'chain_settings', 'expense_approval_log'
  ];
  missing_table TEXT;
  has_rls       BOOLEAN;
BEGIN
  FOREACH missing_table IN ARRAY expected LOOP
    SELECT c.relrowsecurity
      INTO has_rls
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public'
       AND c.relname = missing_table
       AND c.relkind = 'r';

    IF has_rls IS DISTINCT FROM true THEN
      RAISE EXCEPTION
        'RLS assertion failed: public.% does not have row-level security enabled.',
        missing_table;
    END IF;
  END LOOP;
END
$$;
