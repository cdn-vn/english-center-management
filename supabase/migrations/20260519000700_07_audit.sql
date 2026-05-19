-- ============================================================================
-- 20260519000700_07_audit.sql
-- Immutable audit log + financial-table audit triggers.
-- ============================================================================
-- Source: .pms/knowledge/docs/data-model.md  §3.4 audit_logs
-- Issue:  #15
--
-- IMPORTANT: audit_logs is INSERT-only. No UPDATE/DELETE policies are added
-- here — they belong in #17 with the rest of the RLS layer. The trigger
-- inserts using server-side data; rows are written via SECURITY DEFINER on
-- the trigger function so application policies cannot block audit writes.
-- ============================================================================

CREATE TYPE audit_action AS ENUM ('INSERT', 'UPDATE', 'DELETE');

CREATE TABLE audit_logs (
  id          UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  chain_id    UUID         NOT NULL,
  table_name  VARCHAR(100) NOT NULL,
  action      audit_action NOT NULL,
  old_data    JSONB,
  new_data    JSONB,
  -- user_id references auth.users.id directly so we still capture writes by
  -- service-role or hook contexts where user_profiles may not be loaded.
  user_id     UUID,
  ip_address  VARCHAR(45),
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
  CONSTRAINT fk_audit_logs_chain_id
    FOREIGN KEY (chain_id) REFERENCES chains(id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_audit_logs_user_id
    FOREIGN KEY (user_id) REFERENCES auth.users(id)
    ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX idx_audit_logs_chain_id     ON audit_logs(chain_id);
CREATE INDEX idx_audit_logs_table_name   ON audit_logs(table_name);
CREATE INDEX idx_audit_logs_user_id      ON audit_logs(user_id);
CREATE INDEX idx_audit_logs_action       ON audit_logs(action);
CREATE INDEX idx_audit_logs_created_at   ON audit_logs(created_at DESC);
CREATE INDEX idx_audit_logs_composite    ON audit_logs(chain_id, table_name, created_at DESC);
CREATE INDEX idx_audit_logs_table_date   ON audit_logs(table_name, created_at DESC);

-- ----------------------------------------------------------------------------
-- audit trigger function
--
-- Uses SECURITY DEFINER so that audit rows are insertable irrespective of the
-- caller's row-level permissions. Function owner is the postgres superuser by
-- default in Supabase local; tighten in production via `ALTER FUNCTION ... OWNER TO ...`.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.audit_log_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  ip            TEXT;
  resolved_chain UUID;
BEGIN
  -- inet_client_addr() can be NULL (e.g., local socket); cast safely.
  BEGIN
    ip := inet_client_addr()::text;
  EXCEPTION WHEN OTHERS THEN
    ip := NULL;
  END;

  -- Resolve chain_id from whichever record exists for the current op.
  -- (Accessing fields on a NULL composite raises in PL/pgSQL — branch first.)
  IF TG_OP = 'DELETE' THEN
    resolved_chain := OLD.chain_id;
  ELSE
    resolved_chain := NEW.chain_id;
  END IF;

  INSERT INTO audit_logs (
    chain_id, table_name, action,
    old_data, new_data, user_id, ip_address
  )
  VALUES (
    resolved_chain,
    TG_TABLE_NAME,
    TG_OP::audit_action,
    CASE WHEN TG_OP IN ('UPDATE', 'DELETE') THEN to_jsonb(OLD) ELSE NULL END,
    CASE WHEN TG_OP IN ('INSERT', 'UPDATE') THEN to_jsonb(NEW) ELSE NULL END,
    auth.uid(),
    ip
  );

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  ELSE
    RETURN NEW;
  END IF;
END;
$$;

-- Attach audit triggers to all financial-impact tables.
CREATE TRIGGER trg_audit_payments
  AFTER INSERT OR UPDATE OR DELETE ON payments
  FOR EACH ROW EXECUTE FUNCTION public.audit_log_change();

CREATE TRIGGER trg_audit_commissions
  AFTER INSERT OR UPDATE OR DELETE ON commissions
  FOR EACH ROW EXECUTE FUNCTION public.audit_log_change();

CREATE TRIGGER trg_audit_expenses
  AFTER INSERT OR UPDATE OR DELETE ON expenses
  FOR EACH ROW EXECUTE FUNCTION public.audit_log_change();

CREATE TRIGGER trg_audit_enrollments
  AFTER INSERT OR UPDATE OR DELETE ON enrollments
  FOR EACH ROW EXECUTE FUNCTION public.audit_log_change();

-- ============================================================================
-- IMMUTABILITY ENFORCEMENT (data-model.md §3.4 lines 893–903)
--
-- audit_logs is append-only. Even though row-visibility policies are deferred
-- to #17, the immutability guarantee (no UPDATE, no DELETE) ships now so that
-- accidental application writes between #15 and #17 cannot mutate or erase
-- audit history.
--
-- Strategy:
--   1. Enable RLS on the table.
--   2. Define a permissive SELECT policy (placeholder; #17 will tighten this
--      to "admin role only").
--   3. Define NO policies for INSERT/UPDATE/DELETE. With RLS enabled and no
--      matching policy, those operations are denied for everyone.
--   4. Revoke explicit INSERT/UPDATE/DELETE privileges from app roles so the
--      denial is enforced at both the GRANT layer and the policy layer.
--
-- The audit trigger function `public.audit_log_change()` runs as
-- SECURITY DEFINER (function owner = postgres/supabase_admin), so it bypasses
-- RLS when inserting rows. Direct INSERTs by application code are
-- intentionally rejected.
--
-- TODO(#17): replace the permissive SELECT policy with the role-scoped
--            visibility rules from data-model.md §3.4 RLS Policies section
--            (accountants + chain_owner see chain-scoped logs; users see only
--            their own audit rows).
-- ============================================================================
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY audit_logs_select_temp ON public.audit_logs
  FOR SELECT USING (true);

-- No INSERT policy: SECURITY DEFINER trigger bypasses RLS; app code is denied.
-- No UPDATE policy: rows are immutable.
-- No DELETE policy: rows are immutable.

REVOKE INSERT, UPDATE, DELETE ON public.audit_logs FROM anon, authenticated;
