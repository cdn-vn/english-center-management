-- ============================================================================
-- 20260519001000_10_rls.sql
-- Row Level Security (RLS) policies for every public-schema data table.
-- ============================================================================
-- Source:  plans/2026-05-19-rls-multibranch/high-risk/{design,execplan,validation}.md
-- Spec:    .pms/knowledge/docs/security-spec.md §3 (canonical, but uses
--          auth.jwt()->>'role' in examples — see ADR-0002 for deviation)
-- Issue:   #17
-- Depends: 01_organization, 02_classes, 03_students_enrollment, 04_attendance,
--          05_finance, 06_teacher_makeup, 07_audit, 08_auth_hook
--
-- Design summary:
--   - 3 SQL helper functions read JWT claims out of `app_metadata`:
--       current_user_role()  -> public.user_role
--       current_chain_id()   -> uuid
--       current_branch_id()  -> uuid (nullable for chain-level roles)
--     (Supabase's built-in top-level `role` claim is reserved for
--     anon/authenticated/service_role — see ADR docs/decisions/0002-*.md.)
--   - Each table is `ENABLE ROW LEVEL SECURITY` + per-role policies named
--     `<table>_<role>_<op>`. `service_role` continues to bypass RLS (Supabase
--     contract; used by privileged server actions).
--   - Policies that mutate use `WITH CHECK`; SELECT-only policies use `USING`.
--   - The temporary `audit_logs_select_temp` policy from 07_audit.sql is
--     replaced with role-scoped policies for chain_owner + accountant.
--   - End-of-migration DO-block asserts `pg_class.relrowsecurity = true` on
--     every expected table — failure aborts the migration.
--
-- Re-run safety:
--   - `DROP POLICY IF EXISTS` precedes every `CREATE POLICY` so `supabase db
--     reset` reapplies cleanly.
--   - Helper functions use `CREATE OR REPLACE`.
--   - `ALTER TABLE ... ENABLE ROW LEVEL SECURITY` is idempotent in PG.
--
-- Note on FORCE ROW LEVEL SECURITY:
--   - We intentionally do NOT add `FORCE ROW LEVEL SECURITY`. The seed
--     (`supabase/seed.sql`) runs as `postgres` (the table owner) and must be
--     able to bulk-insert pre-RLS rows. FORCE would block that path. The
--     deferred hardening is captured in HARNESS_BACKLOG.md.
--   - Application clients connect as `authenticated` or `anon`, which are
--     NOT owners — RLS applies to them unconditionally.
--   - Privileged server code uses the `service_role` key, which BYPASSES RLS
--     by Supabase contract (this is documented and intended).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Helper functions — read JWT claims from app_metadata
-- ----------------------------------------------------------------------------
-- All three functions are SECURITY INVOKER + STABLE so Postgres can inline
-- them inside RLS USING/WITH CHECK predicates. NULLIF on the empty-string
-- guards against an unauthenticated JWT path returning '' instead of NULL
-- and the corresponding ::uuid cast failing.
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS public.user_role
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT NULLIF(
    (auth.jwt() -> 'app_metadata' ->> 'user_role'),
    ''
  )::public.user_role
$$;

CREATE OR REPLACE FUNCTION public.current_chain_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT NULLIF(
    (auth.jwt() -> 'app_metadata' ->> 'chain_id'),
    ''
  )::uuid
$$;

CREATE OR REPLACE FUNCTION public.current_branch_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT NULLIF(
    (auth.jwt() -> 'app_metadata' ->> 'branch_id'),
    ''
  )::uuid
$$;

-- These helpers only read the caller's own JWT — safe to expose to clients.
GRANT EXECUTE ON FUNCTION public.current_user_role()  TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.current_chain_id()   TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.current_branch_id()  TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 2. Enable RLS on every public-schema data table
-- ----------------------------------------------------------------------------
-- audit_logs already has RLS enabled (07_audit.sql). All others get it here.
ALTER TABLE public.chains                ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.branches              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_profiles         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.classes               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_sessions        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.students              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.enrollments           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_credits       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commissions           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teacher_availability  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leave_requests        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.makeup_requests       ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 3. Per-table policies
-- ============================================================================
--   Policy naming convention:  <table>_<role>_<op>
--   Op values: select | insert | update | delete | all
--   "self" used in place of <role> for auth.uid()-scoped baseline rows.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 3.1 chains — every authenticated role reads their own chain
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS chains_member_select ON public.chains;
CREATE POLICY chains_member_select
  ON public.chains
  FOR SELECT
  USING (current_chain_id() = id);

-- ----------------------------------------------------------------------------
-- 3.2 branches
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS branches_chain_owner_all   ON public.branches;
DROP POLICY IF EXISTS branches_accountant_select ON public.branches;
DROP POLICY IF EXISTS branches_member_select     ON public.branches;

-- chain_owner: full control of every branch in own chain.
CREATE POLICY branches_chain_owner_all
  ON public.branches
  FOR ALL
  USING (
    current_user_role() = 'chain_owner'::public.user_role
    AND current_chain_id() = chain_id
  )
  WITH CHECK (
    current_user_role() = 'chain_owner'::public.user_role
    AND current_chain_id() = chain_id
  );

-- accountant: SELECT all branches in chain (consolidation).
CREATE POLICY branches_accountant_select
  ON public.branches
  FOR SELECT
  USING (
    current_user_role() = 'accountant'::public.user_role
    AND current_chain_id() = chain_id
  );

-- branch_manager / sales_consultant / teacher / parent / student: SELECT own branch.
CREATE POLICY branches_member_select
  ON public.branches
  FOR SELECT
  USING (
    current_user_role() IN (
      'branch_manager'::public.user_role,
      'sales_consultant'::public.user_role,
      'teacher'::public.user_role,
      'parent'::public.user_role,
      'student'::public.user_role
    )
    AND current_branch_id() = id
  );

-- ----------------------------------------------------------------------------
-- 3.3 user_profiles
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS user_profiles_self_select            ON public.user_profiles;
DROP POLICY IF EXISTS user_profiles_chain_owner_select     ON public.user_profiles;
DROP POLICY IF EXISTS user_profiles_accountant_select      ON public.user_profiles;
DROP POLICY IF EXISTS user_profiles_branch_member_select   ON public.user_profiles;

-- Baseline: every authenticated user can SELECT their OWN profile row.
-- The dashboard RSCs from #16 rely on this to look up full_name.
CREATE POLICY user_profiles_self_select
  ON public.user_profiles
  FOR SELECT
  USING (id = auth.uid());

-- chain_owner: see every profile in chain.
CREATE POLICY user_profiles_chain_owner_select
  ON public.user_profiles
  FOR SELECT
  USING (
    current_user_role() = 'chain_owner'::public.user_role
    AND current_chain_id() = chain_id
  );

-- accountant: see every profile in chain (commission reconciliation).
CREATE POLICY user_profiles_accountant_select
  ON public.user_profiles
  FOR SELECT
  USING (
    current_user_role() = 'accountant'::public.user_role
    AND current_chain_id() = chain_id
  );

-- branch_manager / sales_consultant / teacher: see profiles in own branch.
CREATE POLICY user_profiles_branch_member_select
  ON public.user_profiles
  FOR SELECT
  USING (
    current_user_role() IN (
      'branch_manager'::public.user_role,
      'sales_consultant'::public.user_role,
      'teacher'::public.user_role
    )
    AND current_branch_id() = branch_id
  );

-- ----------------------------------------------------------------------------
-- 3.4 classes
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS classes_chain_owner_all          ON public.classes;
DROP POLICY IF EXISTS classes_branch_manager_all       ON public.classes;
DROP POLICY IF EXISTS classes_sales_consultant_select  ON public.classes;
DROP POLICY IF EXISTS classes_teacher_select           ON public.classes;
DROP POLICY IF EXISTS classes_accountant_select        ON public.classes;
DROP POLICY IF EXISTS classes_parent_select            ON public.classes;
DROP POLICY IF EXISTS classes_student_select           ON public.classes;

-- chain_owner: full control within chain.
CREATE POLICY classes_chain_owner_all
  ON public.classes
  FOR ALL
  USING (
    current_user_role() = 'chain_owner'::public.user_role
    AND current_chain_id() = chain_id
  )
  WITH CHECK (
    current_user_role() = 'chain_owner'::public.user_role
    AND current_chain_id() = chain_id
  );

-- branch_manager: full control within own branch.
CREATE POLICY classes_branch_manager_all
  ON public.classes
  FOR ALL
  USING (
    current_user_role() = 'branch_manager'::public.user_role
    AND current_branch_id() = branch_id
  )
  WITH CHECK (
    current_user_role() = 'branch_manager'::public.user_role
    AND current_branch_id() = branch_id
  );

-- sales_consultant: SELECT in own branch.
CREATE POLICY classes_sales_consultant_select
  ON public.classes
  FOR SELECT
  USING (
    current_user_role() = 'sales_consultant'::public.user_role
    AND current_branch_id() = branch_id
  );

-- teacher: SELECT only own classes.
CREATE POLICY classes_teacher_select
  ON public.classes
  FOR SELECT
  USING (
    current_user_role() = 'teacher'::public.user_role
    AND teacher_id = auth.uid()
  );

-- accountant: SELECT in chain (revenue reporting needs class context).
CREATE POLICY classes_accountant_select
  ON public.classes
  FOR SELECT
  USING (
    current_user_role() = 'accountant'::public.user_role
    AND current_chain_id() = chain_id
  );

-- parent: SELECT classes that own children are enrolled in.
CREATE POLICY classes_parent_select
  ON public.classes
  FOR SELECT
  USING (
    current_user_role() = 'parent'::public.user_role
    AND id IN (
      SELECT e.class_id
      FROM public.enrollments e
      JOIN public.students s ON s.id = e.student_id
      WHERE s.parent_id = auth.uid()
    )
  );

-- student: SELECT classes self enrolled in.
CREATE POLICY classes_student_select
  ON public.classes
  FOR SELECT
  USING (
    current_user_role() = 'student'::public.user_role
    AND id IN (
      SELECT e.class_id
      FROM public.enrollments e
      WHERE e.student_id = auth.uid()
    )
  );

-- ----------------------------------------------------------------------------
-- 3.5 class_sessions — inherit visibility via class_id
-- ----------------------------------------------------------------------------
-- class_sessions has no chain_id / branch_id columns. Every policy joins
-- through `classes` so the same role-scoped predicates apply.
DROP POLICY IF EXISTS class_sessions_chain_owner_all       ON public.class_sessions;
DROP POLICY IF EXISTS class_sessions_branch_manager_all    ON public.class_sessions;
DROP POLICY IF EXISTS class_sessions_sales_consultant_select ON public.class_sessions;
DROP POLICY IF EXISTS class_sessions_teacher_select        ON public.class_sessions;
DROP POLICY IF EXISTS class_sessions_accountant_select     ON public.class_sessions;
DROP POLICY IF EXISTS class_sessions_parent_select         ON public.class_sessions;
DROP POLICY IF EXISTS class_sessions_student_select        ON public.class_sessions;

CREATE POLICY class_sessions_chain_owner_all
  ON public.class_sessions
  FOR ALL
  USING (
    current_user_role() = 'chain_owner'::public.user_role
    AND class_id IN (
      SELECT id FROM public.classes WHERE chain_id = current_chain_id()
    )
  )
  WITH CHECK (
    current_user_role() = 'chain_owner'::public.user_role
    AND class_id IN (
      SELECT id FROM public.classes WHERE chain_id = current_chain_id()
    )
  );

CREATE POLICY class_sessions_branch_manager_all
  ON public.class_sessions
  FOR ALL
  USING (
    current_user_role() = 'branch_manager'::public.user_role
    AND class_id IN (
      SELECT id FROM public.classes WHERE branch_id = current_branch_id()
    )
  )
  WITH CHECK (
    current_user_role() = 'branch_manager'::public.user_role
    AND class_id IN (
      SELECT id FROM public.classes WHERE branch_id = current_branch_id()
    )
  );

CREATE POLICY class_sessions_sales_consultant_select
  ON public.class_sessions
  FOR SELECT
  USING (
    current_user_role() = 'sales_consultant'::public.user_role
    AND class_id IN (
      SELECT id FROM public.classes WHERE branch_id = current_branch_id()
    )
  );

CREATE POLICY class_sessions_teacher_select
  ON public.class_sessions
  FOR SELECT
  USING (
    current_user_role() = 'teacher'::public.user_role
    AND class_id IN (
      SELECT id FROM public.classes WHERE teacher_id = auth.uid()
    )
  );

CREATE POLICY class_sessions_accountant_select
  ON public.class_sessions
  FOR SELECT
  USING (
    current_user_role() = 'accountant'::public.user_role
    AND class_id IN (
      SELECT id FROM public.classes WHERE chain_id = current_chain_id()
    )
  );

CREATE POLICY class_sessions_parent_select
  ON public.class_sessions
  FOR SELECT
  USING (
    current_user_role() = 'parent'::public.user_role
    AND class_id IN (
      SELECT e.class_id
      FROM public.enrollments e
      JOIN public.students s ON s.id = e.student_id
      WHERE s.parent_id = auth.uid()
    )
  );

CREATE POLICY class_sessions_student_select
  ON public.class_sessions
  FOR SELECT
  USING (
    current_user_role() = 'student'::public.user_role
    AND class_id IN (
      SELECT class_id FROM public.enrollments WHERE student_id = auth.uid()
    )
  );

-- ----------------------------------------------------------------------------
-- 3.6 students
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS students_chain_owner_select       ON public.students;
DROP POLICY IF EXISTS students_branch_manager_all       ON public.students;
DROP POLICY IF EXISTS students_sales_consultant_select  ON public.students;
DROP POLICY IF EXISTS students_teacher_select           ON public.students;
DROP POLICY IF EXISTS students_accountant_select        ON public.students;
DROP POLICY IF EXISTS students_parent_select            ON public.students;
DROP POLICY IF EXISTS students_student_select           ON public.students;

CREATE POLICY students_chain_owner_select
  ON public.students
  FOR SELECT
  USING (
    current_user_role() = 'chain_owner'::public.user_role
    AND current_chain_id() = chain_id
  );

CREATE POLICY students_branch_manager_all
  ON public.students
  FOR ALL
  USING (
    current_user_role() = 'branch_manager'::public.user_role
    AND current_branch_id() = branch_id
  )
  WITH CHECK (
    current_user_role() = 'branch_manager'::public.user_role
    AND current_branch_id() = branch_id
  );

CREATE POLICY students_sales_consultant_select
  ON public.students
  FOR SELECT
  USING (
    current_user_role() = 'sales_consultant'::public.user_role
    AND current_branch_id() = branch_id
  );

-- teacher: see students enrolled in classes they teach.
CREATE POLICY students_teacher_select
  ON public.students
  FOR SELECT
  USING (
    current_user_role() = 'teacher'::public.user_role
    AND id IN (
      SELECT e.student_id
      FROM public.enrollments e
      JOIN public.classes c ON c.id = e.class_id
      WHERE c.teacher_id = auth.uid()
    )
  );

CREATE POLICY students_accountant_select
  ON public.students
  FOR SELECT
  USING (
    current_user_role() = 'accountant'::public.user_role
    AND current_chain_id() = chain_id
  );

CREATE POLICY students_parent_select
  ON public.students
  FOR SELECT
  USING (
    current_user_role() = 'parent'::public.user_role
    AND parent_id = auth.uid()
  );

CREATE POLICY students_student_select
  ON public.students
  FOR SELECT
  USING (
    current_user_role() = 'student'::public.user_role
    AND id = auth.uid()
  );

-- ----------------------------------------------------------------------------
-- 3.7 enrollments
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS enrollments_chain_owner_select      ON public.enrollments;
DROP POLICY IF EXISTS enrollments_branch_manager_all      ON public.enrollments;
DROP POLICY IF EXISTS enrollments_sales_consultant_all    ON public.enrollments;
DROP POLICY IF EXISTS enrollments_teacher_select          ON public.enrollments;
DROP POLICY IF EXISTS enrollments_accountant_select       ON public.enrollments;
DROP POLICY IF EXISTS enrollments_parent_select           ON public.enrollments;
DROP POLICY IF EXISTS enrollments_student_select          ON public.enrollments;

CREATE POLICY enrollments_chain_owner_select
  ON public.enrollments
  FOR SELECT
  USING (
    current_user_role() = 'chain_owner'::public.user_role
    AND current_chain_id() = chain_id
  );

CREATE POLICY enrollments_branch_manager_all
  ON public.enrollments
  FOR ALL
  USING (
    current_user_role() = 'branch_manager'::public.user_role
    AND current_branch_id() = branch_id
  )
  WITH CHECK (
    current_user_role() = 'branch_manager'::public.user_role
    AND current_branch_id() = branch_id
  );

CREATE POLICY enrollments_sales_consultant_all
  ON public.enrollments
  FOR ALL
  USING (
    current_user_role() = 'sales_consultant'::public.user_role
    AND current_branch_id() = branch_id
  )
  WITH CHECK (
    current_user_role() = 'sales_consultant'::public.user_role
    AND current_branch_id() = branch_id
  );

CREATE POLICY enrollments_teacher_select
  ON public.enrollments
  FOR SELECT
  USING (
    current_user_role() = 'teacher'::public.user_role
    AND class_id IN (
      SELECT id FROM public.classes WHERE teacher_id = auth.uid()
    )
  );

CREATE POLICY enrollments_accountant_select
  ON public.enrollments
  FOR SELECT
  USING (
    current_user_role() = 'accountant'::public.user_role
    AND current_chain_id() = chain_id
  );

CREATE POLICY enrollments_parent_select
  ON public.enrollments
  FOR SELECT
  USING (
    current_user_role() = 'parent'::public.user_role
    AND student_id IN (
      SELECT id FROM public.students WHERE parent_id = auth.uid()
    )
  );

CREATE POLICY enrollments_student_select
  ON public.enrollments
  FOR SELECT
  USING (
    current_user_role() = 'student'::public.user_role
    AND student_id = auth.uid()
  );

-- ----------------------------------------------------------------------------
-- 3.8 student_credits
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS student_credits_chain_owner_select      ON public.student_credits;
DROP POLICY IF EXISTS student_credits_branch_manager_all      ON public.student_credits;
DROP POLICY IF EXISTS student_credits_sales_consultant_select ON public.student_credits;
DROP POLICY IF EXISTS student_credits_accountant_select       ON public.student_credits;
DROP POLICY IF EXISTS student_credits_parent_select           ON public.student_credits;
DROP POLICY IF EXISTS student_credits_student_select          ON public.student_credits;

CREATE POLICY student_credits_chain_owner_select
  ON public.student_credits
  FOR SELECT
  USING (
    current_user_role() = 'chain_owner'::public.user_role
    AND branch_id IN (
      SELECT id FROM public.branches WHERE chain_id = current_chain_id()
    )
  );

CREATE POLICY student_credits_branch_manager_all
  ON public.student_credits
  FOR ALL
  USING (
    current_user_role() = 'branch_manager'::public.user_role
    AND current_branch_id() = branch_id
  )
  WITH CHECK (
    current_user_role() = 'branch_manager'::public.user_role
    AND current_branch_id() = branch_id
  );

CREATE POLICY student_credits_sales_consultant_select
  ON public.student_credits
  FOR SELECT
  USING (
    current_user_role() = 'sales_consultant'::public.user_role
    AND current_branch_id() = branch_id
  );

CREATE POLICY student_credits_accountant_select
  ON public.student_credits
  FOR SELECT
  USING (
    current_user_role() = 'accountant'::public.user_role
    AND branch_id IN (
      SELECT id FROM public.branches WHERE chain_id = current_chain_id()
    )
  );

CREATE POLICY student_credits_parent_select
  ON public.student_credits
  FOR SELECT
  USING (
    current_user_role() = 'parent'::public.user_role
    AND student_id IN (
      SELECT id FROM public.students WHERE parent_id = auth.uid()
    )
  );

CREATE POLICY student_credits_student_select
  ON public.student_credits
  FOR SELECT
  USING (
    current_user_role() = 'student'::public.user_role
    AND student_id = auth.uid()
  );

-- ----------------------------------------------------------------------------
-- 3.9 attendance
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS attendance_chain_owner_select    ON public.attendance;
DROP POLICY IF EXISTS attendance_branch_manager_select ON public.attendance;
DROP POLICY IF EXISTS attendance_teacher_select        ON public.attendance;
DROP POLICY IF EXISTS attendance_teacher_insert        ON public.attendance;
DROP POLICY IF EXISTS attendance_teacher_update        ON public.attendance;
DROP POLICY IF EXISTS attendance_accountant_select     ON public.attendance;
DROP POLICY IF EXISTS attendance_parent_select         ON public.attendance;
DROP POLICY IF EXISTS attendance_student_select        ON public.attendance;

CREATE POLICY attendance_chain_owner_select
  ON public.attendance
  FOR SELECT
  USING (
    current_user_role() = 'chain_owner'::public.user_role
    AND current_chain_id() = chain_id
  );

CREATE POLICY attendance_branch_manager_select
  ON public.attendance
  FOR SELECT
  USING (
    current_user_role() = 'branch_manager'::public.user_role
    AND current_branch_id() = branch_id
  );

-- Teacher: SELECT + INSERT + UPDATE for own classes' attendance.
CREATE POLICY attendance_teacher_select
  ON public.attendance
  FOR SELECT
  USING (
    current_user_role() = 'teacher'::public.user_role
    AND class_id IN (
      SELECT id FROM public.classes WHERE teacher_id = auth.uid()
    )
  );

CREATE POLICY attendance_teacher_insert
  ON public.attendance
  FOR INSERT
  WITH CHECK (
    current_user_role() = 'teacher'::public.user_role
    AND class_id IN (
      SELECT id FROM public.classes WHERE teacher_id = auth.uid()
    )
  );

CREATE POLICY attendance_teacher_update
  ON public.attendance
  FOR UPDATE
  USING (
    current_user_role() = 'teacher'::public.user_role
    AND class_id IN (
      SELECT id FROM public.classes WHERE teacher_id = auth.uid()
    )
  )
  WITH CHECK (
    current_user_role() = 'teacher'::public.user_role
    AND class_id IN (
      SELECT id FROM public.classes WHERE teacher_id = auth.uid()
    )
  );

CREATE POLICY attendance_accountant_select
  ON public.attendance
  FOR SELECT
  USING (
    current_user_role() = 'accountant'::public.user_role
    AND current_chain_id() = chain_id
  );

CREATE POLICY attendance_parent_select
  ON public.attendance
  FOR SELECT
  USING (
    current_user_role() = 'parent'::public.user_role
    AND student_id IN (
      SELECT id FROM public.students WHERE parent_id = auth.uid()
    )
  );

CREATE POLICY attendance_student_select
  ON public.attendance
  FOR SELECT
  USING (
    current_user_role() = 'student'::public.user_role
    AND student_id = auth.uid()
  );

-- ----------------------------------------------------------------------------
-- 3.10 payments
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS payments_chain_owner_select       ON public.payments;
DROP POLICY IF EXISTS payments_branch_manager_select    ON public.payments;
DROP POLICY IF EXISTS payments_accountant_select        ON public.payments;
DROP POLICY IF EXISTS payments_accountant_insert        ON public.payments;
DROP POLICY IF EXISTS payments_parent_select            ON public.payments;
DROP POLICY IF EXISTS payments_student_select           ON public.payments;

CREATE POLICY payments_chain_owner_select
  ON public.payments
  FOR SELECT
  USING (
    current_user_role() = 'chain_owner'::public.user_role
    AND current_chain_id() = chain_id
  );

CREATE POLICY payments_branch_manager_select
  ON public.payments
  FOR SELECT
  USING (
    current_user_role() = 'branch_manager'::public.user_role
    AND current_branch_id() = branch_id
  );

CREATE POLICY payments_accountant_select
  ON public.payments
  FOR SELECT
  USING (
    current_user_role() = 'accountant'::public.user_role
    AND current_chain_id() = chain_id
  );

CREATE POLICY payments_accountant_insert
  ON public.payments
  FOR INSERT
  WITH CHECK (
    current_user_role() = 'accountant'::public.user_role
    AND current_chain_id() = chain_id
  );

CREATE POLICY payments_parent_select
  ON public.payments
  FOR SELECT
  USING (
    current_user_role() = 'parent'::public.user_role
    AND enrollment_id IN (
      SELECT e.id
      FROM public.enrollments e
      JOIN public.students s ON s.id = e.student_id
      WHERE s.parent_id = auth.uid()
    )
  );

CREATE POLICY payments_student_select
  ON public.payments
  FOR SELECT
  USING (
    current_user_role() = 'student'::public.user_role
    AND enrollment_id IN (
      SELECT id FROM public.enrollments WHERE student_id = auth.uid()
    )
  );

-- ----------------------------------------------------------------------------
-- 3.11 commissions
-- ----------------------------------------------------------------------------
-- Per data-model.md the commission state machine is pending -> paid; the
-- trigger from 05_finance.sql enforces immutability after paid. UPDATE is
-- granted to accountant only (chain_owner is SELECT-only here).
DROP POLICY IF EXISTS commissions_chain_owner_select      ON public.commissions;
DROP POLICY IF EXISTS commissions_branch_manager_select   ON public.commissions;
DROP POLICY IF EXISTS commissions_sales_consultant_select ON public.commissions;
DROP POLICY IF EXISTS commissions_teacher_select          ON public.commissions;
DROP POLICY IF EXISTS commissions_accountant_select       ON public.commissions;
DROP POLICY IF EXISTS commissions_accountant_update       ON public.commissions;

CREATE POLICY commissions_chain_owner_select
  ON public.commissions
  FOR SELECT
  USING (
    current_user_role() = 'chain_owner'::public.user_role
    AND current_chain_id() = chain_id
  );

CREATE POLICY commissions_branch_manager_select
  ON public.commissions
  FOR SELECT
  USING (
    current_user_role() = 'branch_manager'::public.user_role
    AND current_branch_id() = branch_id
  );

CREATE POLICY commissions_sales_consultant_select
  ON public.commissions
  FOR SELECT
  USING (
    current_user_role() = 'sales_consultant'::public.user_role
    AND user_id = auth.uid()
  );

CREATE POLICY commissions_teacher_select
  ON public.commissions
  FOR SELECT
  USING (
    current_user_role() = 'teacher'::public.user_role
    AND user_id = auth.uid()
  );

CREATE POLICY commissions_accountant_select
  ON public.commissions
  FOR SELECT
  USING (
    current_user_role() = 'accountant'::public.user_role
    AND current_chain_id() = chain_id
  );

CREATE POLICY commissions_accountant_update
  ON public.commissions
  FOR UPDATE
  USING (
    current_user_role() = 'accountant'::public.user_role
    AND current_chain_id() = chain_id
  )
  WITH CHECK (
    current_user_role() = 'accountant'::public.user_role
    AND current_chain_id() = chain_id
  );

-- ----------------------------------------------------------------------------
-- 3.12 expenses
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS expenses_chain_owner_select    ON public.expenses;
DROP POLICY IF EXISTS expenses_branch_manager_all    ON public.expenses;
DROP POLICY IF EXISTS expenses_accountant_all        ON public.expenses;

CREATE POLICY expenses_chain_owner_select
  ON public.expenses
  FOR SELECT
  USING (
    current_user_role() = 'chain_owner'::public.user_role
    AND current_chain_id() = chain_id
  );

CREATE POLICY expenses_branch_manager_all
  ON public.expenses
  FOR ALL
  USING (
    current_user_role() = 'branch_manager'::public.user_role
    AND current_branch_id() = branch_id
  )
  WITH CHECK (
    current_user_role() = 'branch_manager'::public.user_role
    AND current_branch_id() = branch_id
  );

CREATE POLICY expenses_accountant_all
  ON public.expenses
  FOR ALL
  USING (
    current_user_role() = 'accountant'::public.user_role
    AND current_chain_id() = chain_id
  )
  WITH CHECK (
    current_user_role() = 'accountant'::public.user_role
    AND current_chain_id() = chain_id
  );

-- ----------------------------------------------------------------------------
-- 3.13 teacher_availability
-- ----------------------------------------------------------------------------
-- teacher_availability has no chain_id / branch_id column. Visibility joins
-- through user_profiles.
DROP POLICY IF EXISTS teacher_availability_chain_owner_select    ON public.teacher_availability;
DROP POLICY IF EXISTS teacher_availability_branch_manager_select ON public.teacher_availability;
DROP POLICY IF EXISTS teacher_availability_teacher_all           ON public.teacher_availability;

CREATE POLICY teacher_availability_chain_owner_select
  ON public.teacher_availability
  FOR SELECT
  USING (
    current_user_role() = 'chain_owner'::public.user_role
    AND teacher_id IN (
      SELECT id FROM public.user_profiles WHERE chain_id = current_chain_id()
    )
  );

CREATE POLICY teacher_availability_branch_manager_select
  ON public.teacher_availability
  FOR SELECT
  USING (
    current_user_role() = 'branch_manager'::public.user_role
    AND teacher_id IN (
      SELECT id FROM public.user_profiles WHERE branch_id = current_branch_id()
    )
  );

CREATE POLICY teacher_availability_teacher_all
  ON public.teacher_availability
  FOR ALL
  USING (
    current_user_role() = 'teacher'::public.user_role
    AND teacher_id = auth.uid()
  )
  WITH CHECK (
    current_user_role() = 'teacher'::public.user_role
    AND teacher_id = auth.uid()
  );

-- ----------------------------------------------------------------------------
-- 3.14 leave_requests
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS leave_requests_chain_owner_select    ON public.leave_requests;
DROP POLICY IF EXISTS leave_requests_branch_manager_all    ON public.leave_requests;
DROP POLICY IF EXISTS leave_requests_teacher_select        ON public.leave_requests;
DROP POLICY IF EXISTS leave_requests_teacher_insert        ON public.leave_requests;
DROP POLICY IF EXISTS leave_requests_teacher_update        ON public.leave_requests;

CREATE POLICY leave_requests_chain_owner_select
  ON public.leave_requests
  FOR SELECT
  USING (
    current_user_role() = 'chain_owner'::public.user_role
    AND current_chain_id() = chain_id
  );

CREATE POLICY leave_requests_branch_manager_all
  ON public.leave_requests
  FOR ALL
  USING (
    current_user_role() = 'branch_manager'::public.user_role
    AND current_branch_id() = branch_id
  )
  WITH CHECK (
    current_user_role() = 'branch_manager'::public.user_role
    AND current_branch_id() = branch_id
  );

CREATE POLICY leave_requests_teacher_select
  ON public.leave_requests
  FOR SELECT
  USING (
    current_user_role() = 'teacher'::public.user_role
    AND teacher_id = auth.uid()
  );

CREATE POLICY leave_requests_teacher_insert
  ON public.leave_requests
  FOR INSERT
  WITH CHECK (
    current_user_role() = 'teacher'::public.user_role
    AND teacher_id = auth.uid()
  );

CREATE POLICY leave_requests_teacher_update
  ON public.leave_requests
  FOR UPDATE
  USING (
    current_user_role() = 'teacher'::public.user_role
    AND teacher_id = auth.uid()
  )
  WITH CHECK (
    current_user_role() = 'teacher'::public.user_role
    AND teacher_id = auth.uid()
  );

-- ----------------------------------------------------------------------------
-- 3.15 makeup_requests
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS makeup_requests_chain_owner_select   ON public.makeup_requests;
DROP POLICY IF EXISTS makeup_requests_branch_manager_all   ON public.makeup_requests;
DROP POLICY IF EXISTS makeup_requests_teacher_select       ON public.makeup_requests;
DROP POLICY IF EXISTS makeup_requests_parent_select        ON public.makeup_requests;
DROP POLICY IF EXISTS makeup_requests_parent_insert        ON public.makeup_requests;
DROP POLICY IF EXISTS makeup_requests_student_select       ON public.makeup_requests;
DROP POLICY IF EXISTS makeup_requests_student_insert       ON public.makeup_requests;

CREATE POLICY makeup_requests_chain_owner_select
  ON public.makeup_requests
  FOR SELECT
  USING (
    current_user_role() = 'chain_owner'::public.user_role
    AND current_chain_id() = chain_id
  );

CREATE POLICY makeup_requests_branch_manager_all
  ON public.makeup_requests
  FOR ALL
  USING (
    current_user_role() = 'branch_manager'::public.user_role
    AND current_branch_id() = branch_id
  )
  WITH CHECK (
    current_user_role() = 'branch_manager'::public.user_role
    AND current_branch_id() = branch_id
  );

CREATE POLICY makeup_requests_teacher_select
  ON public.makeup_requests
  FOR SELECT
  USING (
    current_user_role() = 'teacher'::public.user_role
    AND enrollment_id IN (
      SELECT e.id
      FROM public.enrollments e
      JOIN public.classes c ON c.id = e.class_id
      WHERE c.teacher_id = auth.uid()
    )
  );

CREATE POLICY makeup_requests_parent_select
  ON public.makeup_requests
  FOR SELECT
  USING (
    current_user_role() = 'parent'::public.user_role
    AND enrollment_id IN (
      SELECT e.id
      FROM public.enrollments e
      JOIN public.students s ON s.id = e.student_id
      WHERE s.parent_id = auth.uid()
    )
  );

CREATE POLICY makeup_requests_parent_insert
  ON public.makeup_requests
  FOR INSERT
  WITH CHECK (
    current_user_role() = 'parent'::public.user_role
    AND enrollment_id IN (
      SELECT e.id
      FROM public.enrollments e
      JOIN public.students s ON s.id = e.student_id
      WHERE s.parent_id = auth.uid()
    )
  );

CREATE POLICY makeup_requests_student_select
  ON public.makeup_requests
  FOR SELECT
  USING (
    current_user_role() = 'student'::public.user_role
    AND enrollment_id IN (
      SELECT id FROM public.enrollments WHERE student_id = auth.uid()
    )
  );

CREATE POLICY makeup_requests_student_insert
  ON public.makeup_requests
  FOR INSERT
  WITH CHECK (
    current_user_role() = 'student'::public.user_role
    AND enrollment_id IN (
      SELECT id FROM public.enrollments WHERE student_id = auth.uid()
    )
  );

-- ----------------------------------------------------------------------------
-- 3.16 audit_logs — replace temporary permissive policy
-- ----------------------------------------------------------------------------
-- 07_audit.sql installed `audit_logs_select_temp` with `USING (true)` and a
-- TODO(#17) marker. Replace with role-scoped SELECT policies.
DROP POLICY IF EXISTS audit_logs_select_temp        ON public.audit_logs;
DROP POLICY IF EXISTS audit_logs_chain_owner_select ON public.audit_logs;
DROP POLICY IF EXISTS audit_logs_accountant_select  ON public.audit_logs;

CREATE POLICY audit_logs_chain_owner_select
  ON public.audit_logs
  FOR SELECT
  USING (
    current_user_role() = 'chain_owner'::public.user_role
    AND current_chain_id() = chain_id
  );

CREATE POLICY audit_logs_accountant_select
  ON public.audit_logs
  FOR SELECT
  USING (
    current_user_role() = 'accountant'::public.user_role
    AND current_chain_id() = chain_id
  );

-- No INSERT/UPDATE/DELETE policies: rows are written by SECURITY DEFINER
-- triggers and are immutable thereafter (see 07_audit.sql §IMMUTABILITY).

-- ============================================================================
-- 4. End-of-migration assertion — every expected table has RLS enabled
-- ============================================================================
-- If any expected public table is missing relrowsecurity = true, raise an
-- explicit error so the migration aborts (transactional => no partial state).
-- ============================================================================
DO $$
DECLARE
  expected      TEXT[] := ARRAY[
    'chains', 'branches', 'user_profiles', 'classes', 'class_sessions',
    'students', 'enrollments', 'student_credits', 'attendance', 'payments',
    'commissions', 'expenses', 'teacher_availability', 'leave_requests',
    'makeup_requests', 'audit_logs'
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
        'RLS assertion failed: public.% does not have row-level security enabled. '
        'Expected relrowsecurity = true.',
        missing_table;
    END IF;
  END LOOP;
END
$$;
