-- ============================================================================
-- 20260519001200_12_branch_manager.sql
-- Branch Manager module: daily_revenue_close table + supporting views.
-- ============================================================================
-- Issue:  #19
-- Source: docs/user-stories-and-use-cases.md US-BM.1 .. US-BM.5
--
-- Adds:
--   daily_revenue_close — one immutable end-of-day close per (branch, date).
--                         Branch manager can close (insert one row); only
--                         chain_owner can re-open (set is_locked = false).
--   v_branch_daily_revenue — per (branch, date) aggregate of completed
--                            payments grouped by payment_method. Used by
--                            the close form to compute the expected total
--                            and by the audit/history page.
--
-- All new objects are branch-scoped and RLS-protected. Branch managers see
-- and mutate their own branch only; chain_owner sees all branches in chain;
-- accountant can SELECT.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. daily_revenue_close — one row per (branch, close_date)
-- ----------------------------------------------------------------------------
CREATE TABLE daily_revenue_close (
  id                 UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  chain_id           UUID         NOT NULL,
  branch_id          UUID         NOT NULL,
  close_date         DATE         NOT NULL,
  -- Totals are stored as BIGINT VND. Recorded by branch_manager at close
  -- time so the close survives later edits to payments.
  total_cash         BIGINT       NOT NULL DEFAULT 0,
  total_bank         BIGINT       NOT NULL DEFAULT 0,
  total_ewallet      BIGINT       NOT NULL DEFAULT 0,
  total_credit       BIGINT       NOT NULL DEFAULT 0,
  total_recorded     BIGINT       NOT NULL DEFAULT 0,
  -- expected_total snapshots sum(payments.amount) at close time so the
  -- discrepancy can be reproduced after the fact.
  expected_total     BIGINT       NOT NULL DEFAULT 0,
  discrepancy        BIGINT       NOT NULL DEFAULT 0,
  notes              VARCHAR(512),
  closed_by          UUID         NOT NULL,
  -- is_locked guards re-edits. Branch manager can never flip this to false;
  -- only chain_owner can re-open (separate policy below).
  is_locked          BOOLEAN      NOT NULL DEFAULT true,
  reopened_at        TIMESTAMPTZ,
  reopened_by        UUID,
  reopen_reason      VARCHAR(512),
  created_at         TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ  NOT NULL DEFAULT now(),
  CONSTRAINT fk_daily_revenue_close_chain_id
    FOREIGN KEY (chain_id) REFERENCES chains(id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_daily_revenue_close_branch_chain
    FOREIGN KEY (branch_id, chain_id) REFERENCES branches(id, chain_id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_daily_revenue_close_closed_by
    FOREIGN KEY (closed_by) REFERENCES user_profiles(id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_daily_revenue_close_reopened_by
    FOREIGN KEY (reopened_by) REFERENCES user_profiles(id)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT chk_daily_revenue_close_totals_nonneg CHECK (
    total_cash    >= 0 AND total_bank    >= 0
    AND total_ewallet >= 0 AND total_credit  >= 0
    AND total_recorded >= 0 AND expected_total >= 0
  )
);

-- One close per branch per day (re-opens flip is_locked=false; a fresh
-- close after re-open replaces the row via the action layer).
CREATE UNIQUE INDEX idx_daily_revenue_close_branch_date
  ON daily_revenue_close(branch_id, close_date);

CREATE INDEX idx_daily_revenue_close_chain_id  ON daily_revenue_close(chain_id);
CREATE INDEX idx_daily_revenue_close_branch_id ON daily_revenue_close(branch_id);
CREATE INDEX idx_daily_revenue_close_date      ON daily_revenue_close(close_date DESC);

CREATE TRIGGER trg_daily_revenue_close_touch_updated_at
  BEFORE UPDATE ON daily_revenue_close
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

ALTER TABLE daily_revenue_close ENABLE ROW LEVEL SECURITY;

-- chain_owner: full control across chain (only role that can re-open).
DROP POLICY IF EXISTS daily_revenue_close_chain_owner_all ON daily_revenue_close;
CREATE POLICY daily_revenue_close_chain_owner_all
  ON daily_revenue_close
  FOR ALL
  USING (
    current_user_role() = 'chain_owner'::public.user_role
    AND current_chain_id() = chain_id
  )
  WITH CHECK (
    current_user_role() = 'chain_owner'::public.user_role
    AND current_chain_id() = chain_id
  );

-- branch_manager: SELECT + INSERT in own branch only (re-open denied).
DROP POLICY IF EXISTS daily_revenue_close_branch_manager_select ON daily_revenue_close;
CREATE POLICY daily_revenue_close_branch_manager_select
  ON daily_revenue_close
  FOR SELECT
  USING (
    current_user_role() = 'branch_manager'::public.user_role
    AND current_branch_id() = branch_id
  );

DROP POLICY IF EXISTS daily_revenue_close_branch_manager_insert ON daily_revenue_close;
CREATE POLICY daily_revenue_close_branch_manager_insert
  ON daily_revenue_close
  FOR INSERT
  WITH CHECK (
    current_user_role() = 'branch_manager'::public.user_role
    AND current_branch_id() = branch_id
  );

-- branch_manager: re-close ONLY a previously re-opened row.
-- USING restricts the visible (pre-update) row to is_locked=false and
-- the manager's branch; WITH CHECK forces the post-update row back to
-- is_locked=true. Branch managers can therefore never unlock a row,
-- only re-lock one the chain_owner re-opened.
DROP POLICY IF EXISTS daily_revenue_close_branch_manager_update ON daily_revenue_close;
CREATE POLICY daily_revenue_close_branch_manager_update
  ON daily_revenue_close
  FOR UPDATE
  USING (
    current_user_role() = 'branch_manager'::public.user_role
    AND current_branch_id() = branch_id
    AND is_locked = false
  )
  WITH CHECK (
    current_user_role() = 'branch_manager'::public.user_role
    AND current_branch_id() = branch_id
    AND is_locked = true
  );

-- accountant: SELECT across chain (reconciliation).
DROP POLICY IF EXISTS daily_revenue_close_accountant_select ON daily_revenue_close;
CREATE POLICY daily_revenue_close_accountant_select
  ON daily_revenue_close
  FOR SELECT
  USING (
    current_user_role() = 'accountant'::public.user_role
    AND current_chain_id() = chain_id
  );

-- ----------------------------------------------------------------------------
-- 2. v_branch_daily_revenue — per (branch, date) revenue split by method
-- ----------------------------------------------------------------------------
-- Used by:
--   • Daily close form to compute expected_total + per-method breakdown
--   • Branch dashboard "today's revenue" tile
--
-- Filters payments.status='completed' so refunded/pending rows don't leak in.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW v_branch_daily_revenue AS
SELECT
  p.chain_id,
  p.branch_id,
  p.payment_date                                                  AS day,
  SUM(p.amount) FILTER (WHERE p.payment_method = 'cash')          AS cash_total,
  SUM(p.amount) FILTER (WHERE p.payment_method = 'bank_transfer') AS bank_total,
  SUM(p.amount) FILTER (WHERE p.payment_method = 'ewallet')       AS ewallet_total,
  SUM(p.amount) FILTER (WHERE p.payment_method = 'credit')        AS credit_total,
  SUM(p.amount)                                                   AS total,
  COUNT(*)                                                        AS payment_count
FROM payments p
WHERE p.status = 'completed'
GROUP BY p.chain_id, p.branch_id, p.payment_date;

-- ----------------------------------------------------------------------------
-- 3. RLS assertion — every new table has RLS enabled
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  expected      TEXT[] := ARRAY['daily_revenue_close'];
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
