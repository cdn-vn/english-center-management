-- ============================================================================
-- 20260519001400_14_sales_pipeline.sql
-- Sales Consultant module — leads pipeline, commission versioning, appeals.
-- ============================================================================
-- Source:  plans/2026-05-19-sales-pipeline/high-risk/overview.md
-- Issue:   #20
-- Depends: 03_students_enrollment, 04_attendance, 05_finance, 10_rls,
--          11_chain_owner (commission_rules)
--
-- Goals
-- -----
-- This migration adds the sales-pipeline data tier on top of the existing
-- finance schema. The `commissions` table from 05_finance already models the
-- earned/paid lifecycle; we EXTEND it (we do NOT duplicate it):
--
--   * ADD COLUMN rule_version, rule_id  -> versioning snapshot at signing
--     so subsequent commission_rules edits NEVER mutate historical rows.
--   * EXTEND commission_status enum with two new states: 'payable' (full
--     tuition received but payout not yet executed) and 'clawed_back'
--     (student dropped before threshold).
--   * Replace the simplistic 10% trigger in 05_finance with a rule-aware
--     trigger that LOOKS UP the latest active `commission_rules` row for
--     the sales_consultant_id's role at enrollment time and PERSISTS rate
--     + threshold + rule_id on the commission row.
--   * Replace the existing claw-back trigger with one that reads the
--     PERSISTED threshold (not the rule table) — historic correctness.
--   * Replace the unlock-on-full-payment trigger so 'pending' becomes
--     'payable' (the accountant flips 'payable' -> 'paid' explicitly when
--     the payout is executed, lining up with US-SC.3 + US-A.* flows).
--
-- New tables added by this migration:
--
--   * leads               — prospect pipeline (cold .. enrolled/dropped)
--   * commission_appeals  — consultant disputes of claw-back decisions
--
-- VN-rule contracts enforced
-- --------------------------
--   * Commission rate is locked at SIGNING. The trigger snapshots:
--       commissions.rate                      = rule.rate
--       commissions.claw_back_threshold       = rule.claw_back_sessions
--       commissions.commission_rule_id        = rule.id
--       commissions.commission_rule_version   = rule.version
--     Later edits to commission_rules MUST NOT touch existing commissions.
--   * Claw-back fires only when:
--       enrollment.status flips to 'dropped'
--       AND COUNT(present attendance) < commissions.claw_back_threshold
--   * Auto-payable fires when SUM(completed payments) >= enrollment.tuition.
--
-- RLS
-- ---
--   * leads               : consultant owns own rows; branch_manager sees
--                           own branch; chain_owner sees chain; accountant
--                           sees chain SELECT only.
--   * commission_appeals  : consultant INSERT + SELECT own; accountant
--                           SELECT + UPDATE all in chain; chain_owner
--                           SELECT all in chain.
--
-- Re-run safety
-- -------------
--   * Every CREATE POLICY is preceded by DROP POLICY IF EXISTS.
--   * Every CREATE TRIGGER is preceded by DROP TRIGGER IF EXISTS.
--   * Enum extension is idempotent via ALTER TYPE ... ADD VALUE IF NOT EXISTS.
--   * RLS-assertion DO-block at the end aborts the migration if any new
--     table is missing relrowsecurity = true.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Enum extension — commission_status: add 'payable' and 'clawed_back'
-- ----------------------------------------------------------------------------
ALTER TYPE commission_status ADD VALUE IF NOT EXISTS 'payable';
ALTER TYPE commission_status ADD VALUE IF NOT EXISTS 'clawed_back';

-- ----------------------------------------------------------------------------
-- 2. Lead pipeline enums
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'lead_source') THEN
    CREATE TYPE lead_source AS ENUM (
      'referral', 'walk_in', 'online', 'other'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'lead_stage') THEN
    CREATE TYPE lead_stage AS ENUM (
      'cold',
      'demo_scheduled',
      'demo_done',
      'interested',
      'contract_signed',
      'enrolled',
      'dropped'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'commission_appeal_status') THEN
    CREATE TYPE commission_appeal_status AS ENUM (
      'open', 'upheld', 'rejected'
    );
  END IF;
END
$$;

-- ----------------------------------------------------------------------------
-- 3. commissions extension — snapshot rule_id + rule_version on row
-- ----------------------------------------------------------------------------
ALTER TABLE commissions
  ADD COLUMN IF NOT EXISTS commission_rule_id     UUID,
  ADD COLUMN IF NOT EXISTS commission_rule_version INT;

-- Best-effort FK (does NOT cascade — rule deletion blocked while referenced)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_commissions_rule_id'
  ) THEN
    ALTER TABLE commissions
      ADD CONSTRAINT fk_commissions_rule_id
      FOREIGN KEY (commission_rule_id)
      REFERENCES commission_rules(id)
      ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END
$$;

CREATE INDEX IF NOT EXISTS idx_commissions_rule_id
  ON commissions(commission_rule_id);

-- ----------------------------------------------------------------------------
-- 4. leads — sales pipeline (US-SC.1)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS leads (
  id                      UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  chain_id                UUID         NOT NULL,
  branch_id               UUID         NOT NULL,
  consultant_id           UUID         NOT NULL,
  prospect_name           VARCHAR(255) NOT NULL,
  phone                   VARCHAR(40),
  email                   VARCHAR(255),
  source                  lead_source  NOT NULL DEFAULT 'other',
  interested_curriculum   curriculum_type,
  stage                   lead_stage   NOT NULL DEFAULT 'cold',
  -- Interactions: append-only JSONB array of
  --   { date: ISO8601, type: 'call'|'demo'|'meeting'|'contract'|'note',
  --     notes: string, next_follow_up: 'YYYY-MM-DD' | null }
  interactions            JSONB        NOT NULL DEFAULT '[]'::jsonb,
  -- Set when the lead is promoted to an enrollment contract.
  enrollment_id           UUID,
  dropped_reason          VARCHAR(512),
  -- Cached extracted timestamp from interactions[-1].date so we can index
  -- the "30-day stale" filter without scanning JSONB.
  last_interaction_at     TIMESTAMPTZ,
  created_at              TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at              TIMESTAMPTZ  NOT NULL DEFAULT now(),
  CONSTRAINT fk_leads_chain_id
    FOREIGN KEY (chain_id) REFERENCES chains(id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_leads_branch_chain
    FOREIGN KEY (branch_id, chain_id) REFERENCES branches(id, chain_id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_leads_consultant_id
    FOREIGN KEY (consultant_id) REFERENCES user_profiles(id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_leads_enrollment_id
    FOREIGN KEY (enrollment_id) REFERENCES enrollments(id)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT chk_leads_prospect_name_nonempty CHECK (char_length(prospect_name) > 0)
);

CREATE INDEX IF NOT EXISTS idx_leads_chain_id            ON leads(chain_id);
CREATE INDEX IF NOT EXISTS idx_leads_branch_id           ON leads(branch_id);
CREATE INDEX IF NOT EXISTS idx_leads_consultant_id       ON leads(consultant_id);
CREATE INDEX IF NOT EXISTS idx_leads_stage               ON leads(stage);
CREATE INDEX IF NOT EXISTS idx_leads_consultant_stage    ON leads(consultant_id, stage);
CREATE INDEX IF NOT EXISTS idx_leads_last_interaction_at ON leads(last_interaction_at DESC NULLS LAST);

DROP TRIGGER IF EXISTS trg_leads_touch_updated_at ON leads;
CREATE TRIGGER trg_leads_touch_updated_at
  BEFORE UPDATE ON leads
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

ALTER TABLE leads ENABLE ROW LEVEL SECURITY;

-- consultant: full CRUD on own leads.
DROP POLICY IF EXISTS leads_consultant_all ON public.leads;
CREATE POLICY leads_consultant_all
  ON public.leads
  FOR ALL
  USING (
    current_user_role() = 'sales_consultant'::public.user_role
    AND consultant_id = auth.uid()
    AND current_branch_id() = branch_id
  )
  WITH CHECK (
    current_user_role() = 'sales_consultant'::public.user_role
    AND consultant_id = auth.uid()
    AND current_branch_id() = branch_id
  );

-- branch_manager: SELECT own branch (oversight).
DROP POLICY IF EXISTS leads_branch_manager_select ON public.leads;
CREATE POLICY leads_branch_manager_select
  ON public.leads
  FOR SELECT
  USING (
    current_user_role() = 'branch_manager'::public.user_role
    AND current_branch_id() = branch_id
  );

-- chain_owner: SELECT chain-wide.
DROP POLICY IF EXISTS leads_chain_owner_select ON public.leads;
CREATE POLICY leads_chain_owner_select
  ON public.leads
  FOR SELECT
  USING (
    current_user_role() = 'chain_owner'::public.user_role
    AND current_chain_id() = chain_id
  );

-- accountant: SELECT chain-wide (commission audit needs lead context).
DROP POLICY IF EXISTS leads_accountant_select ON public.leads;
CREATE POLICY leads_accountant_select
  ON public.leads
  FOR SELECT
  USING (
    current_user_role() = 'accountant'::public.user_role
    AND current_chain_id() = chain_id
  );

-- ----------------------------------------------------------------------------
-- 5. commission_appeals — consultant dispute mailbox (US-SC.5)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS commission_appeals (
  id                   UUID                      PRIMARY KEY DEFAULT gen_random_uuid(),
  chain_id             UUID                      NOT NULL,
  commission_id        UUID                      NOT NULL,
  consultant_id        UUID                      NOT NULL,
  reason               TEXT                      NOT NULL,
  status               commission_appeal_status  NOT NULL DEFAULT 'open',
  -- When an accountant resolves the appeal, both columns get filled.
  accountant_user_id   UUID,
  decision_at          TIMESTAMPTZ,
  decision_reason      TEXT,
  created_at           TIMESTAMPTZ               NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ               NOT NULL DEFAULT now(),
  CONSTRAINT fk_commission_appeals_chain_id
    FOREIGN KEY (chain_id) REFERENCES chains(id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_commission_appeals_commission_id
    FOREIGN KEY (commission_id) REFERENCES commissions(id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_commission_appeals_consultant_id
    FOREIGN KEY (consultant_id) REFERENCES user_profiles(id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_commission_appeals_accountant_user_id
    FOREIGN KEY (accountant_user_id) REFERENCES user_profiles(id)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT chk_commission_appeals_reason_nonempty CHECK (char_length(reason) > 0),
  CONSTRAINT chk_commission_appeals_decision_consistency
    CHECK (
      (status = 'open' AND accountant_user_id IS NULL AND decision_at IS NULL)
      OR
      (status IN ('upheld', 'rejected') AND accountant_user_id IS NOT NULL AND decision_at IS NOT NULL)
    )
);

CREATE INDEX IF NOT EXISTS idx_commission_appeals_chain_id      ON commission_appeals(chain_id);
CREATE INDEX IF NOT EXISTS idx_commission_appeals_commission_id ON commission_appeals(commission_id);
CREATE INDEX IF NOT EXISTS idx_commission_appeals_consultant_id ON commission_appeals(consultant_id);
CREATE INDEX IF NOT EXISTS idx_commission_appeals_status        ON commission_appeals(status);
CREATE INDEX IF NOT EXISTS idx_commission_appeals_open
  ON commission_appeals(chain_id, created_at DESC)
  WHERE status = 'open';

DROP TRIGGER IF EXISTS trg_commission_appeals_touch_updated_at ON commission_appeals;
CREATE TRIGGER trg_commission_appeals_touch_updated_at
  BEFORE UPDATE ON commission_appeals
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

ALTER TABLE commission_appeals ENABLE ROW LEVEL SECURITY;

-- consultant: SELECT + INSERT own appeals. (UPDATE blocked — only accountant decides.)
DROP POLICY IF EXISTS commission_appeals_consultant_select ON public.commission_appeals;
CREATE POLICY commission_appeals_consultant_select
  ON public.commission_appeals
  FOR SELECT
  USING (
    current_user_role() = 'sales_consultant'::public.user_role
    AND consultant_id = auth.uid()
  );

DROP POLICY IF EXISTS commission_appeals_consultant_insert ON public.commission_appeals;
CREATE POLICY commission_appeals_consultant_insert
  ON public.commission_appeals
  FOR INSERT
  WITH CHECK (
    current_user_role() = 'sales_consultant'::public.user_role
    AND consultant_id = auth.uid()
    AND current_chain_id() = chain_id
  );

-- accountant: SELECT + UPDATE in chain.
DROP POLICY IF EXISTS commission_appeals_accountant_select ON public.commission_appeals;
CREATE POLICY commission_appeals_accountant_select
  ON public.commission_appeals
  FOR SELECT
  USING (
    current_user_role() = 'accountant'::public.user_role
    AND current_chain_id() = chain_id
  );

DROP POLICY IF EXISTS commission_appeals_accountant_update ON public.commission_appeals;
CREATE POLICY commission_appeals_accountant_update
  ON public.commission_appeals
  FOR UPDATE
  USING (
    current_user_role() = 'accountant'::public.user_role
    AND current_chain_id() = chain_id
  )
  WITH CHECK (
    current_user_role() = 'accountant'::public.user_role
    AND current_chain_id() = chain_id
  );

-- chain_owner: SELECT chain-wide.
DROP POLICY IF EXISTS commission_appeals_chain_owner_select ON public.commission_appeals;
CREATE POLICY commission_appeals_chain_owner_select
  ON public.commission_appeals
  FOR SELECT
  USING (
    current_user_role() = 'chain_owner'::public.user_role
    AND current_chain_id() = chain_id
  );

-- ----------------------------------------------------------------------------
-- 6. Replacement trigger — rule-versioned commission row on enrollment INSERT
-- ----------------------------------------------------------------------------
-- 05_finance.sql installed `calc_initial_commission` with a hard-coded 10%.
-- Replace it with a rule-aware version that snapshots rate + threshold +
-- rule id/version on the commission row.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.calc_initial_commission()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  rule_rec      RECORD;
  picked_rate   DECIMAL(5,2);
  picked_thr    INT;
  earned        BIGINT;
BEGIN
  IF NEW.sales_consultant_id IS NULL THEN
    RETURN NEW;
  END IF;

  -- Latest active rule for the sales_consultant role on enrollment date.
  -- effective_from <= today AND (effective_to IS NULL OR effective_to >= today)
  SELECT id, rate, claw_back_sessions, version
    INTO rule_rec
    FROM commission_rules
   WHERE chain_id = NEW.chain_id
     AND role = 'sales_consultant'::user_role
     AND effective_from <= CURRENT_DATE
     AND (effective_to IS NULL OR effective_to >= CURRENT_DATE)
   ORDER BY effective_from DESC, version DESC
   LIMIT 1;

  IF FOUND THEN
    picked_rate := rule_rec.rate;
    picked_thr  := rule_rec.claw_back_sessions;
  ELSE
    -- Fallback (no rule configured) — keep historical default to avoid
    -- silently producing zero-commission rows on a fresh DB.
    picked_rate := 10.00;
    picked_thr  := 4;
  END IF;

  earned := (NEW.tuition_amount * picked_rate / 100)::BIGINT;

  INSERT INTO commissions (
    chain_id, branch_id, enrollment_id, user_id,
    earned_amount, paid_amount, rate, status, claw_back,
    claw_back_threshold,
    commission_rule_id, commission_rule_version
  )
  VALUES (
    NEW.chain_id, NEW.branch_id, NEW.id, NEW.sales_consultant_id,
    earned, 0, picked_rate, 'pending', false,
    picked_thr,
    rule_rec.id, rule_rec.version
  );

  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 7. Replacement trigger — auto-payable when full tuition collected
-- ----------------------------------------------------------------------------
-- 05_finance.sql jumped 'pending' -> 'paid' directly. The pipeline spec
-- (US-SC.3) requires an intermediate 'payable' state that the accountant
-- flips to 'paid' when the actual payout is executed. Adjust here.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.unlock_commission_on_full_payment()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.payment_status = 'fully_paid'
     AND OLD.payment_status IS DISTINCT FROM 'fully_paid' THEN
    UPDATE commissions
       SET status     = 'payable',
           updated_at = now()
     WHERE enrollment_id = NEW.id
       AND status        = 'pending'
       AND claw_back     = false;
  END IF;
  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 8. Replacement trigger — claw-back uses PERSISTED threshold
-- ----------------------------------------------------------------------------
-- The historical claw-back trigger from 05_finance reads
-- commissions.claw_back_threshold, which is what we want — but only if it
-- was actually set from the rule at signing. The rewritten
-- calc_initial_commission above guarantees that. We also set
-- status='clawed_back' (new enum value) for clarity in the UI.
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
             status           = 'clawed_back',
             updated_at       = now()
       WHERE id = commission_rec.id;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 9. View — v_consultant_commission_summary (per consultant per month)
-- ----------------------------------------------------------------------------
-- One row per (consultant, month). Totals broken down by lifecycle bucket.
-- 'earned_total' is the sum of all rows for the month regardless of status
-- (lifetime accrual view for the consultant).
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW v_consultant_commission_summary AS
SELECT
  c.user_id                                       AS consultant_id,
  c.chain_id,
  date_trunc('month', c.created_at)::date         AS month,
  SUM(c.earned_amount)                            AS earned_total,
  SUM(c.earned_amount)
    FILTER (WHERE c.status = 'pending'
            AND c.claw_back = false)              AS pending_total,
  SUM(c.earned_amount)
    FILTER (WHERE c.status = 'payable'
            AND c.claw_back = false)              AS payable_total,
  SUM(c.paid_amount)
    FILTER (WHERE c.status = 'paid')              AS paid_total,
  SUM(c.earned_amount)
    FILTER (WHERE c.claw_back = true
                  OR c.status = 'clawed_back')    AS clawed_back_total,
  COUNT(*)                                        AS row_count
FROM commissions c
GROUP BY c.user_id, c.chain_id, date_trunc('month', c.created_at);

-- ----------------------------------------------------------------------------
-- 10. RLS assertion — verify the new tables have RLS enabled
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  expected      TEXT[] := ARRAY['leads', 'commission_appeals'];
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

-- ----------------------------------------------------------------------------
-- 11. Policy-presence assertion — every expected policy exists
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  required_policies TEXT[][] := ARRAY[
    ARRAY['leads',              'leads_consultant_all'],
    ARRAY['leads',              'leads_branch_manager_select'],
    ARRAY['leads',              'leads_chain_owner_select'],
    ARRAY['leads',              'leads_accountant_select'],
    ARRAY['commission_appeals', 'commission_appeals_consultant_select'],
    ARRAY['commission_appeals', 'commission_appeals_consultant_insert'],
    ARRAY['commission_appeals', 'commission_appeals_accountant_select'],
    ARRAY['commission_appeals', 'commission_appeals_accountant_update'],
    ARRAY['commission_appeals', 'commission_appeals_chain_owner_select']
  ];
  pair        TEXT[];
  policy_hit  INT;
BEGIN
  FOREACH pair SLICE 1 IN ARRAY required_policies LOOP
    SELECT COUNT(*) INTO policy_hit
      FROM pg_policies
     WHERE schemaname = 'public'
       AND tablename  = pair[1]
       AND policyname = pair[2];
    IF policy_hit = 0 THEN
      RAISE EXCEPTION
        'Policy assertion failed: %.% missing.', pair[1], pair[2];
    END IF;
  END LOOP;
END
$$;
