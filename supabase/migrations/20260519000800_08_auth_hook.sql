-- ============================================================================
-- 20260519000800_08_auth_hook.sql
-- Custom Access Token (JWT) Hook for Supabase Auth.
-- ============================================================================
-- Source: .pms/knowledge/docs/data-model.md  §8 Supabase Auth Integration
-- Docs:   https://supabase.com/docs/guides/auth/auth-hooks/custom-access-token-hook
-- Issue:  #15
--
-- This hook is registered in supabase/config.toml:
--   [auth.hook.custom_access_token]
--   enabled = true
--   uri = "pg-functions://postgres/public/custom_access_token_hook"
--
-- The hook receives a JSONB payload of the form:
--   { "user_id": "<uuid>", "claims": { ...default claims... } }
-- and must return JSONB containing a merged `claims` object. We attach the
-- user's role, chain_id, and branch_id from user_profiles.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.custom_access_token_hook(event JSONB)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  claims     JSONB;
  profile    RECORD;
  user_id    UUID;
BEGIN
  -- Extract caller identity from the event envelope.
  user_id := (event ->> 'user_id')::UUID;
  claims  := COALESCE(event -> 'claims', '{}'::JSONB);

  -- Look up the profile. If absent (new user before profile row exists),
  -- still return the unmodified event so sign-in does not fail.
  SELECT id, role, chain_id, branch_id
    INTO profile
    FROM public.user_profiles
   WHERE id = user_id;

  IF NOT FOUND THEN
    RETURN event;
  END IF;

  -- Inject claims into both the top-level claims and the nested app_metadata
  -- (so RLS policies can read jwt.app_metadata.role even when the client
  -- decodes only the standard JWT envelope).
  claims := jsonb_set(claims, '{user_role}', to_jsonb(profile.role::TEXT));
  claims := jsonb_set(claims, '{chain_id}',  to_jsonb(profile.chain_id::TEXT));
  claims := jsonb_set(
    claims,
    '{branch_id}',
    CASE WHEN profile.branch_id IS NULL
         THEN 'null'::JSONB
         ELSE to_jsonb(profile.branch_id::TEXT)
    END
  );

  -- Mirror into app_metadata.
  IF claims ? 'app_metadata' THEN
    claims := jsonb_set(
      claims,
      '{app_metadata,user_role}',
      to_jsonb(profile.role::TEXT)
    );
    claims := jsonb_set(
      claims,
      '{app_metadata,chain_id}',
      to_jsonb(profile.chain_id::TEXT)
    );
    claims := jsonb_set(
      claims,
      '{app_metadata,branch_id}',
      CASE WHEN profile.branch_id IS NULL
           THEN 'null'::JSONB
           ELSE to_jsonb(profile.branch_id::TEXT)
      END
    );
  ELSE
    claims := jsonb_set(
      claims,
      '{app_metadata}',
      jsonb_build_object(
        'user_role', profile.role::TEXT,
        'chain_id',  profile.chain_id::TEXT,
        'branch_id', profile.branch_id::TEXT
      )
    );
  END IF;

  -- Replace the claims in the event payload and return.
  event := jsonb_set(event, '{claims}', claims);
  RETURN event;
END;
$$;

-- Required grants per Supabase auth hook documentation:
-- The supabase_auth_admin role invokes the hook function. Restrict access to
-- the underlying user_profiles table to this role only.
GRANT USAGE ON SCHEMA public TO supabase_auth_admin;

GRANT EXECUTE
  ON FUNCTION public.custom_access_token_hook(JSONB)
  TO supabase_auth_admin;

REVOKE EXECUTE
  ON FUNCTION public.custom_access_token_hook(JSONB)
  FROM authenticated, anon, public;

GRANT SELECT ON TABLE public.user_profiles TO supabase_auth_admin;

-- A permissive policy will be added in #17 once RLS is enabled. Until then
-- user_profiles is unrestricted, so the GRANT above is sufficient.

-- ----------------------------------------------------------------------------
-- Function ownership
--
-- In Supabase production, the hook URI
--   pg-functions://postgres/public/custom_access_token_hook
-- is invoked by supabase_auth_admin. SECURITY DEFINER functions run as the
-- function OWNER, not the caller, so the owner must hold the privileges the
-- function needs (SELECT on public.user_profiles). The conventional owner in
-- production is `supabase_admin`.
--
-- Local Supabase already creates the function as `postgres` (which IS
-- supabase_admin in dev), so the ALTER is a defensive no-op in local
-- environments and a hard guarantee in prod.
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'supabase_admin') THEN
    EXECUTE 'ALTER FUNCTION public.custom_access_token_hook(JSONB) OWNER TO supabase_admin';
  END IF;
END
$$;
