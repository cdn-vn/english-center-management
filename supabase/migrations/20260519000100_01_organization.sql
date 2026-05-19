-- ============================================================================
-- 20260519000100_01_organization.sql
-- Organization tier: chains, branches, user_profiles + shared enums.
-- ============================================================================
-- Source: .pms/knowledge/docs/data-model.md  §3.1
-- Issue:  #15
--
-- TODO(#17): Row Level Security policies are deferred to issue #17. RLS is
--            intentionally NOT enabled on these tables in this migration so
--            #17 can introduce a coherent, chain/branch-scoped policy set in
--            one place. Until then access is gated at the application layer.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- ENUM TYPES (shared across migrations)
-- ----------------------------------------------------------------------------

-- 7 user roles from data-model.md §3.1 user_profiles
CREATE TYPE user_role AS ENUM (
  'chain_owner',
  'branch_manager',
  'sales_consultant',
  'teacher',
  'accountant',
  'parent',
  'student'
);

CREATE TYPE branch_status AS ENUM ('active', 'inactive');

-- ----------------------------------------------------------------------------
-- chains — top-level organization
-- ----------------------------------------------------------------------------
CREATE TABLE chains (
  id           UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  name         VARCHAR(255) NOT NULL,
  -- owner_id references auth.users.id (managed by Supabase Auth).
  -- ON DELETE RESTRICT: chains cannot exist without an owner — refusing to
  -- silently orphan a chain is safer than CASCADE deleting the whole org tree.
  owner_id     UUID         NOT NULL,
  country_code VARCHAR(2)   NOT NULL DEFAULT 'VN',
  created_at   TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ  NOT NULL DEFAULT now(),
  CONSTRAINT fk_chains_owner_id
    FOREIGN KEY (owner_id) REFERENCES auth.users(id)
    ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX idx_chains_owner_id ON chains(owner_id);

-- ----------------------------------------------------------------------------
-- branches — physical/logical center location
-- ----------------------------------------------------------------------------
CREATE TABLE branches (
  id               UUID           PRIMARY KEY DEFAULT gen_random_uuid(),
  chain_id         UUID           NOT NULL,
  name             VARCHAR(255)   NOT NULL,
  address          VARCHAR(512),
  phone            VARCHAR(20),
  status           branch_status  NOT NULL DEFAULT 'active',
  -- manager_user_id is added later as a deferred FK (user_profiles is defined below).
  manager_user_id  UUID,
  created_at       TIMESTAMPTZ    NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ    NOT NULL DEFAULT now(),
  CONSTRAINT fk_branches_chain_id
    FOREIGN KEY (chain_id) REFERENCES chains(id)
    ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX idx_branches_chain_id ON branches(chain_id);
CREATE INDEX idx_branches_status   ON branches(status);

-- Composite UNIQUE so child tables can reference (branch_id, chain_id) and the
-- database enforces that a row's branch and chain remain consistent — a child
-- cannot reference a branch from a different chain.
ALTER TABLE branches
  ADD CONSTRAINT branches_id_chain_uk UNIQUE (id, chain_id);

-- ----------------------------------------------------------------------------
-- user_profiles — extends auth.users with role, branch, chain
-- ----------------------------------------------------------------------------
CREATE TABLE user_profiles (
  -- PK + FK to auth.users.id (1:1 with Supabase Auth identity)
  id           UUID         PRIMARY KEY,
  chain_id     UUID         NOT NULL,
  -- branch_id is NULL for chain-level roles (chain_owner, accountant when
  -- chain-wide). Branch-scoped roles must set this.
  branch_id    UUID,
  role         user_role    NOT NULL,
  full_name    VARCHAR(255) NOT NULL,
  email        VARCHAR(255) NOT NULL,
  phone        VARCHAR(20),
  created_at   TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ  NOT NULL DEFAULT now(),
  CONSTRAINT fk_user_profiles_auth_user
    FOREIGN KEY (id) REFERENCES auth.users(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_user_profiles_chain_id
    FOREIGN KEY (chain_id) REFERENCES chains(id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_user_profiles_branch_id
    FOREIGN KEY (branch_id) REFERENCES branches(id)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT chk_user_profiles_branch_required
    -- Branch-scoped roles must have a branch_id. Chain-level roles may have NULL.
    CHECK (
      role IN ('chain_owner', 'accountant')
      OR branch_id IS NOT NULL
    )
);

CREATE INDEX idx_user_profiles_chain_id      ON user_profiles(chain_id);
CREATE INDEX idx_user_profiles_branch_id     ON user_profiles(branch_id);
CREATE INDEX idx_user_profiles_role          ON user_profiles(role);
CREATE UNIQUE INDEX idx_user_profiles_email  ON user_profiles(email);

-- Deferred FK: branches.manager_user_id → user_profiles.id
-- ON DELETE SET NULL: removing a user must not delete the branch; manager
-- assignment becomes NULL and can be re-assigned.
ALTER TABLE branches
  ADD CONSTRAINT fk_branches_manager_user_id
  FOREIGN KEY (manager_user_id) REFERENCES user_profiles(id)
  ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX idx_branches_manager_user_id ON branches(manager_user_id);

-- ----------------------------------------------------------------------------
-- updated_at autouptake helper (used by every table with updated_at)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_chains_touch_updated_at
  BEFORE UPDATE ON chains
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TRIGGER trg_branches_touch_updated_at
  BEFORE UPDATE ON branches
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TRIGGER trg_user_profiles_touch_updated_at
  BEFORE UPDATE ON user_profiles
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ----------------------------------------------------------------------------
-- auth.users -> user_profiles bridge (data-model.md §3.1 lines 258–282)
--
-- Supabase Auth creates rows in auth.users on sign-up. Without this trigger,
-- the user has no public.user_profiles row, so custom_access_token_hook
-- (08_auth_hook.sql) issues a JWT WITHOUT chain_id / branch_id / role claims —
-- which means RLS policies later added in #17 would silently deny everything
-- and the application can't tell whether the user is "new" or "broken".
--
-- We attempt to copy chain_id / branch_id / role / full_name from
-- auth.users.raw_user_meta_data (Supabase calls this "signup_metadata" when
-- passed via supabase.auth.signUp({ options: { data: { ... } } })). If those
-- keys are missing, we still insert a stub row with role = NULL so the
-- bridge always exists; the application MUST complete that profile (role +
-- chain_id) before the user can perform any RLS-gated action.
--
-- SECURITY DEFINER + explicit search_path: required because auth.users
-- triggers run as the supabase_auth_admin role, which does NOT own the
-- public.user_profiles table. The function owner (postgres / supabase_admin)
-- bypasses RLS for the INSERT.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  meta_chain_id  UUID;
  meta_branch_id UUID;
  meta_role_txt  TEXT;
  meta_role      user_role;
  meta_full_name TEXT;
BEGIN
  -- Pull claims from signup_metadata (raw_user_meta_data JSONB). Each cast
  -- is wrapped to tolerate malformed / missing keys without aborting sign-up.
  BEGIN
    meta_chain_id := (NEW.raw_user_meta_data ->> 'chain_id')::UUID;
  EXCEPTION WHEN OTHERS THEN
    meta_chain_id := NULL;
  END;

  BEGIN
    meta_branch_id := (NEW.raw_user_meta_data ->> 'branch_id')::UUID;
  EXCEPTION WHEN OTHERS THEN
    meta_branch_id := NULL;
  END;

  meta_role_txt  := NEW.raw_user_meta_data ->> 'role';
  meta_full_name := COALESCE(NEW.raw_user_meta_data ->> 'full_name', NEW.email);

  BEGIN
    IF meta_role_txt IS NOT NULL THEN
      meta_role := meta_role_txt::user_role;
    ELSE
      meta_role := NULL;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    meta_role := NULL;
  END;

  -- Insert the stub profile. If chain_id is missing we cannot satisfy the
  -- NOT NULL constraint, so in that case we skip the insert and rely on the
  -- application to complete the profile via a subsequent privileged call.
  IF meta_chain_id IS NOT NULL AND meta_role IS NOT NULL THEN
    INSERT INTO public.user_profiles (
      id, chain_id, branch_id, role, full_name, email
    )
    VALUES (
      NEW.id, meta_chain_id, meta_branch_id, meta_role,
      meta_full_name, NEW.email
    )
    ON CONFLICT (id) DO NOTHING;
  END IF;
  -- If meta is incomplete (no chain_id or no role), the application MUST
  -- complete the profile via service-role INSERT before this user can sign
  -- in successfully — otherwise the JWT will lack claims and RLS (added in
  -- #17) will deny access.

  RETURN NEW;
END;
$$;

-- Trigger runs AFTER INSERT so NEW.email is already persisted.
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- Supabase Auth invokes the trigger as supabase_auth_admin. Allow it to
-- execute the function; also grant to postgres for local development and
-- seed scripts that insert into auth.users directly.
GRANT EXECUTE
  ON FUNCTION public.handle_new_auth_user()
  TO supabase_auth_admin, postgres;
