-- ============================================================================
-- 20260520010000_16_view_security_invoker.sql
-- Critical security fix — force all reporting views to honour caller RLS.
-- ============================================================================
-- Source:  .pms/reports/security-review-29.md  (Critical finding, AC1)
-- Issue:   #29
--
-- Background
-- ----------
-- Postgres 15+ defaults views to `security_invoker = false`, which means a
-- view runs as the view OWNER (postgres / supabase_admin) rather than the
-- caller. Because all `public.*` views in this project are owned by the
-- migration runner (a superuser) and Supabase exposes them via PostgREST to
-- the `anon` / `authenticated` roles, ANY authenticated user could SELECT
-- the views and read chain- and branch-wide aggregates regardless of their
-- own RLS scope. This was a complete branch-isolation bypass (AC1 of #29).
--
-- Affected views (all exposed via PostgREST):
--   * commission_summary                    (09_views.sql)
--   * enrollment_payment_status_view        (09_views.sql)
--   * student_attendance_summary            (09_views.sql)
--   * v_branch_revenue_monthly              (11_chain_owner.sql)
--   * v_teacher_utilization                 (11_chain_owner.sql)
--   * v_chain_kpis                          (11_chain_owner.sql)
--   * v_branch_daily_revenue                (12_branch_manager.sql)
--   * v_consultant_commission_summary       (14_sales_pipeline.sql)
--
-- Fix
-- ---
-- ALTER each view to `security_invoker = true`. The view now executes the
-- underlying SELECT with the caller's role + JWT claims, so the RLS policies
-- on the underlying tables (payments, commissions, enrollments, etc.) are
-- enforced normally.
--
-- Backwards compatibility
-- -----------------------
-- All callers (lib/data/...) issue role-scoped queries. The role guards in
-- requireRole + the RLS policies that already exist on the base tables make
-- the view returns identical for legitimate users; only the cross-tenant
-- leak path is closed.
--
-- Re-run safety
-- -------------
-- `ALTER VIEW ... SET (security_invoker = true)` is idempotent. The
-- end-of-migration DO block asserts that every expected view has the option
-- set to true and aborts otherwise.
-- ============================================================================

ALTER VIEW public.commission_summary               SET (security_invoker = true);
ALTER VIEW public.enrollment_payment_status_view   SET (security_invoker = true);
ALTER VIEW public.student_attendance_summary       SET (security_invoker = true);
ALTER VIEW public.v_branch_revenue_monthly         SET (security_invoker = true);
ALTER VIEW public.v_teacher_utilization            SET (security_invoker = true);
ALTER VIEW public.v_chain_kpis                     SET (security_invoker = true);
ALTER VIEW public.v_branch_daily_revenue           SET (security_invoker = true);
ALTER VIEW public.v_consultant_commission_summary  SET (security_invoker = true);

-- ----------------------------------------------------------------------------
-- Assertion: every expected view has security_invoker = true.
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  expected_views TEXT[] := ARRAY[
    'commission_summary',
    'enrollment_payment_status_view',
    'student_attendance_summary',
    'v_branch_revenue_monthly',
    'v_teacher_utilization',
    'v_chain_kpis',
    'v_branch_daily_revenue',
    'v_consultant_commission_summary'
  ];
  vname        TEXT;
  invoker_opt  TEXT;
BEGIN
  FOREACH vname IN ARRAY expected_views LOOP
    SELECT (
      SELECT option_value
        FROM pg_options_to_table(c.reloptions)
       WHERE option_name = 'security_invoker'
    )
      INTO invoker_opt
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public'
       AND c.relname = vname
       AND c.relkind = 'v';

    IF invoker_opt IS DISTINCT FROM 'true' THEN
      RAISE EXCEPTION
        'security_invoker assertion failed: public.% has security_invoker = % (expected true).',
        vname, COALESCE(invoker_opt, '<unset>');
    END IF;
  END LOOP;
END
$$;
