-- ============================================================================
-- 20260520000100_15_finance_accountant.sql
-- Finance Module — Accountant payout batches.
-- ============================================================================
-- Source:  .pms/plans/issue-23/plan.md
-- Issue:   #23
-- Depends: 05_finance (commissions), 10_rls, 11_chain_owner (chain_settings,
--          expense_approval_log), 14_sales_pipeline (commission_appeals,
--          v_consultant_commission_summary).
--
-- Goals
-- -----
-- This migration introduces ONE new table — `commission_batches` — plus a
-- nullable FK column on `commissions.batch_id`. The table records each
-- accountant-approved monthly payout group (one row per chain/branch/month).
-- It is the audit trail behind the US-A.2 "Approve Batch" action: when the
-- accountant flips `payable -> paid` for an entire branch month, every
-- commission row gets `batch_id` set, and a single batch row captures
-- approver + timestamp + totals.
--
-- NO trigger writes `payable -> paid` automatically. That transition is
-- exclusively a manual server-action (lib/actions/accountant/commissions.ts)
-- because the VN finance model requires explicit accountant sign-off before
-- payout. Adding a trigger here would regress #20.
--
-- Re-run safety
-- -------------
--   * CREATE TABLE / CREATE INDEX / ADD COLUMN guarded by IF NOT EXISTS.
--   * Every CREATE POLICY preceded by DROP POLICY IF EXISTS.
--   * RLS-assertion + policy-presence assertion at the end abort the
--     migration if anything is missing.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. commission_batches — one row per (chain, branch, month) payout batch.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS commission_batches (
  id               UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  chain_id         UUID         NOT NULL,
  branch_id        UUID         NOT NULL,
  -- Always first-of-month so unique-per-month works cleanly.
  month            DATE         NOT NULL,
  approved_by      UUID         NOT NULL,
  approved_at      TIMESTAMPTZ  NOT NULL DEFAULT now(),
  total_amount     BIGINT       NOT NULL DEFAULT 0,
  commission_count INTEGER      NOT NULL DEFAULT 0,
  notes            TEXT,
  created_at       TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ  NOT NULL DEFAULT now(),
  CONSTRAINT fk_commission_batches_chain_id
    FOREIGN KEY (chain_id) REFERENCES chains(id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_commission_batches_branch_chain
    FOREIGN KEY (branch_id, chain_id) REFERENCES branches(id, chain_id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_commission_batches_approved_by
    FOREIGN KEY (approved_by) REFERENCES user_profiles(id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT chk_commission_batches_month_first_of_month
    CHECK (EXTRACT(DAY FROM month) = 1),
  CONSTRAINT chk_commission_batches_total_nonneg
    CHECK (total_amount >= 0),
  CONSTRAINT chk_commission_batches_count_nonneg
    CHECK (commission_count >= 0),
  CONSTRAINT uq_commission_batches_chain_branch_month
    UNIQUE (chain_id, branch_id, month)
);

CREATE INDEX IF NOT EXISTS idx_commission_batches_chain_month
  ON commission_batches(chain_id, month DESC);
CREATE INDEX IF NOT EXISTS idx_commission_batches_branch_month
  ON commission_batches(branch_id, month DESC);
CREATE INDEX IF NOT EXISTS idx_commission_batches_approved_by
  ON commission_batches(approved_by);

DROP TRIGGER IF EXISTS trg_commission_batches_touch_updated_at
  ON commission_batches;
CREATE TRIGGER trg_commission_batches_touch_updated_at
  BEFORE UPDATE ON commission_batches
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ----------------------------------------------------------------------------
-- 2. commissions.batch_id — nullable FK; set on approve, NULLed on cascade.
-- ----------------------------------------------------------------------------
ALTER TABLE commissions
  ADD COLUMN IF NOT EXISTS batch_id UUID;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_commissions_batch_id'
  ) THEN
    ALTER TABLE commissions
      ADD CONSTRAINT fk_commissions_batch_id
      FOREIGN KEY (batch_id)
      REFERENCES commission_batches(id)
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END
$$;

CREATE INDEX IF NOT EXISTS idx_commissions_batch_id
  ON commissions(batch_id);

-- ----------------------------------------------------------------------------
-- 3. RLS — accountant CRUD-ish, chain_owner read-only.
-- ----------------------------------------------------------------------------
ALTER TABLE commission_batches ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS commission_batches_accountant_select
  ON public.commission_batches;
CREATE POLICY commission_batches_accountant_select
  ON public.commission_batches
  FOR SELECT
  USING (
    current_user_role() = 'accountant'::public.user_role
    AND current_chain_id() = chain_id
  );

DROP POLICY IF EXISTS commission_batches_accountant_insert
  ON public.commission_batches;
CREATE POLICY commission_batches_accountant_insert
  ON public.commission_batches
  FOR INSERT
  WITH CHECK (
    current_user_role() = 'accountant'::public.user_role
    AND current_chain_id() = chain_id
    AND approved_by = auth.uid()
  );

-- Limit UPDATE to notes / total recompute for the original approver.
DROP POLICY IF EXISTS commission_batches_accountant_update
  ON public.commission_batches;
CREATE POLICY commission_batches_accountant_update
  ON public.commission_batches
  FOR UPDATE
  USING (
    current_user_role() = 'accountant'::public.user_role
    AND current_chain_id() = chain_id
    AND approved_by = auth.uid()
  )
  WITH CHECK (
    current_user_role() = 'accountant'::public.user_role
    AND current_chain_id() = chain_id
    AND approved_by = auth.uid()
  );

DROP POLICY IF EXISTS commission_batches_chain_owner_select
  ON public.commission_batches;
CREATE POLICY commission_batches_chain_owner_select
  ON public.commission_batches
  FOR SELECT
  USING (
    current_user_role() = 'chain_owner'::public.user_role
    AND current_chain_id() = chain_id
  );

-- ----------------------------------------------------------------------------
-- 4. RLS assertion — verify the new table has RLS enabled.
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  has_rls BOOLEAN;
BEGIN
  SELECT c.relrowsecurity INTO has_rls
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = 'public'
     AND c.relname = 'commission_batches'
     AND c.relkind = 'r';
  IF has_rls IS DISTINCT FROM true THEN
    RAISE EXCEPTION
      'RLS assertion failed: public.commission_batches missing relrowsecurity.';
  END IF;
END
$$;

-- ----------------------------------------------------------------------------
-- 5. Policy-presence assertion — every expected policy exists.
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  required_policies TEXT[][] := ARRAY[
    ARRAY['commission_batches', 'commission_batches_accountant_select'],
    ARRAY['commission_batches', 'commission_batches_accountant_insert'],
    ARRAY['commission_batches', 'commission_batches_accountant_update'],
    ARRAY['commission_batches', 'commission_batches_chain_owner_select']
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
