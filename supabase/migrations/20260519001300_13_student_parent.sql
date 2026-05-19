-- ============================================================================
-- 20260519001300_13_student_parent.sql
-- Student & Parent portal: credit_packages catalog + supporting RLS.
-- ============================================================================
-- Issue:  #22
-- Source: docs/user-stories-and-use-cases.md US-ST.2, US-ST.5 (extra credit
--         purchase + private booking)
--
-- Adds a `credit_packages` table so chain owners can publish add-on credit
-- bundles (1/5/10/20 credit packs) with VND pricing. The student portal lists
-- active rows; purchases insert a `payments` row + a `student_credits` ledger
-- row that bumps the balance. No money is escrowed — the v1 flow records the
-- purchase as a completed payment with `payment_method='ewallet'` placeholder
-- (the gateway is not wired yet; accountant verifies offline).
--
-- RLS:
--   chain_owner — full CRUD on own chain's packages
--   anyone (any role) in chain — SELECT active=true packages (used by student
--   portal). Cheap to scope by `current_chain_id() = chain_id`.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- credit_packages — add-on credit bundles offered by a chain
-- ----------------------------------------------------------------------------
CREATE TABLE credit_packages (
  id              UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  chain_id        UUID         NOT NULL,
  name            VARCHAR(120) NOT NULL,
  credits_count   INT          NOT NULL,
  price_vnd       BIGINT       NOT NULL,
  is_active       BOOLEAN      NOT NULL DEFAULT true,
  sort_order      INT          NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ  NOT NULL DEFAULT now(),
  CONSTRAINT fk_credit_packages_chain_id
    FOREIGN KEY (chain_id) REFERENCES chains(id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT chk_credit_packages_credits_positive CHECK (credits_count > 0),
  CONSTRAINT chk_credit_packages_price_positive   CHECK (price_vnd > 0)
);

CREATE INDEX idx_credit_packages_chain_id  ON credit_packages(chain_id);
CREATE INDEX idx_credit_packages_active
  ON credit_packages(chain_id, sort_order)
  WHERE is_active = true;

CREATE TRIGGER trg_credit_packages_touch_updated_at
  BEFORE UPDATE ON credit_packages
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ----------------------------------------------------------------------------
-- RLS
-- ----------------------------------------------------------------------------
ALTER TABLE public.credit_packages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS credit_packages_chain_owner_all     ON public.credit_packages;
DROP POLICY IF EXISTS credit_packages_chain_scope_select  ON public.credit_packages;

-- Chain owner has full CRUD on packages within own chain.
CREATE POLICY credit_packages_chain_owner_all
  ON public.credit_packages
  FOR ALL
  USING (
    current_user_role() = 'chain_owner'::public.user_role
    AND current_chain_id() = chain_id
  )
  WITH CHECK (
    current_user_role() = 'chain_owner'::public.user_role
    AND current_chain_id() = chain_id
  );

-- Any authenticated user in the chain can SELECT active packages. The student
-- portal reads through this policy; non-student roles only see them via the
-- chain_owner policy or the catch-all chain scope here. We deliberately scope
-- by chain to avoid leaking pricing across chains.
CREATE POLICY credit_packages_chain_scope_select
  ON public.credit_packages
  FOR SELECT
  USING (
    current_chain_id() = chain_id
    AND is_active = true
  );

-- ----------------------------------------------------------------------------
-- RLS — student self-service writes (US-ST.4 private booking, US-ST.5 buy)
-- ----------------------------------------------------------------------------
-- Students need to insert their own `payments` row (buy-credits) and their
-- own `student_credits` ledger row (booking + buying). We scope strictly to
-- enrollments / students owned by auth.uid() so no cross-tenant injection
-- is possible. Both inserts already trigger downstream rules (e.g.
-- update_enrollment_payment_status) which run in SECURITY DEFINER and are
-- not gated by RLS — see migration 05_finance.sql.
-- ----------------------------------------------------------------------------

DROP POLICY IF EXISTS payments_student_insert       ON public.payments;
DROP POLICY IF EXISTS student_credits_student_insert ON public.student_credits;

CREATE POLICY payments_student_insert
  ON public.payments
  FOR INSERT
  WITH CHECK (
    current_user_role() = 'student'::public.user_role
    AND enrollment_id IN (
      SELECT id FROM public.enrollments WHERE student_id = auth.uid()
    )
  );

CREATE POLICY student_credits_student_insert
  ON public.student_credits
  FOR INSERT
  WITH CHECK (
    current_user_role() = 'student'::public.user_role
    AND student_id = auth.uid()
  );
