# ADR-0002 — RLS reads role from `app_metadata.user_role`, not `auth.jwt() ->> 'role'`

- **Status:** Proposed
- **Date:** 2026-05-19
- **Deciders:** harrynggg (chain owner / engineering)
- **Issue:** #17 — Row-Level Security & Multi-Branch Isolation
- **Related:** #16 (auth & RBAC), [security-spec.md §3](../../.pms/knowledge/docs/security-spec.md), [data-model.md §8](../../.pms/knowledge/docs/data-model.md)
- **Migration:** [`supabase/migrations/20260519001000_10_rls.sql`](../../supabase/migrations/20260519001000_10_rls.sql)
- **Auth hook:** [`supabase/migrations/20260519000800_08_auth_hook.sql`](../../supabase/migrations/20260519000800_08_auth_hook.sql)

## Context

`.pms/knowledge/docs/security-spec.md §3.2` documents the canonical RLS
policy text for every table. Every example policy in that section reads
the user's role with:

```sql
USING ((auth.jwt() ->> 'role') = 'branch_manager' AND ...);
```

This pattern looks reasonable but is **incorrect for Supabase**:

1. Supabase's auth subsystem embeds a **built-in** top-level claim named
   `role` whose value is one of `anon`, `authenticated`, `service_role`.
   It is the *Postgres role* used to authorise the connection, **not** the
   EduFlow application role.
2. Reading `auth.jwt() ->> 'role'` on an authenticated client returns the
   literal string `'authenticated'` for every user — so every policy that
   compares against `'branch_manager'`, `'chain_owner'`, etc. silently
   evaluates to `false`. RLS would then deny every query, including a
   user reading their own data. The bug would look like "RLS is broken"
   rather than "policy text is wrong" and could easily be patched into
   permissive `USING (true)` while debugging.
3. The custom_access_token_hook installed in `08_auth_hook.sql` writes the
   EduFlow role to a different key: `user_role` at the top level **and**
   mirrored into `app_metadata.user_role`. The same hook mirrors
   `chain_id` and `branch_id`. The `app_metadata` mirror is the
   convention adopted in #16 because the SSR client deserialises only
   `app_metadata` cleanly across the boundary (and `user_metadata` is
   user-writable — a privilege-escalation hazard documented in the #16
   session-claim reader).

The spec text predates the hook implementation. Rather than propagating
the wrong pattern into 50+ policies, this ADR records the deviation and
the migration uses helper functions instead of inline JWT lookups.

## Decision

1. **All RLS policies read role + tenant claims via SQL helper
   functions** declared at the top of the migration:

   ```sql
   public.current_user_role()  -- returns public.user_role
   public.current_chain_id()   -- returns uuid
   public.current_branch_id()  -- returns uuid (nullable)
   ```

   Each helper is `STABLE SECURITY INVOKER`, reading from
   `auth.jwt() -> 'app_metadata' ->> '<key>'`. Empty-string claims are
   `NULLIF`-coerced to NULL so missing-claim states deny by default.

2. **The `app_metadata.<key>` path is canonical.** Policies do **NOT**
   read the top-level `user_role` mirror written by the hook, and they
   do **NOT** read `user_metadata` (user-writable; see #16). If the
   claim shape evolves, only the three helpers change.

3. **`security-spec.md §3.2` is a known-stale reference for the example
   policy *text* but remains canonical for the role-to-row visibility
   *matrix*.** A follow-up edit to the spec is captured in
   `docs/HARNESS_BACKLOG.md`. Future authors writing new policies should
   use the helpers shown in the #17 migration as the in-tree template.

## Consequences

### Positive

- Policies become readable: `USING (current_chain_id() = chain_id)`
  instead of `USING ((auth.jwt() ->> 'chain_id')::uuid = chain_id)`.
- Postgres can inline the `STABLE SQL` helpers inside the planner, so
  there is no per-row function-call overhead.
- Claim-shape evolution (e.g. moving `branch_id` into a list when a user
  joins multiple branches) becomes a one-file change to the helper, not
  a 50-policy migration.
- Default-deny is preserved: a missing claim → NULL → `NULL = …` →
  unknown → policy does not match → row invisible.

### Negative / Trade-offs

- **Drift between spec and implementation** until `security-spec.md` is
  updated. Mitigation: cross-link this ADR from the spec on next edit.
- New contributors who skim the spec may copy the `(auth.jwt() ->>
  'role')` pattern verbatim. Mitigation: the in-tree migration is the
  template; code-reviewer checklist (`done-definition.md`) should flag
  any RLS policy that does not use the helpers.
- Helper functions add three small objects to the public schema. Their
  names (`current_user_role`, `current_chain_id`, `current_branch_id`)
  may clash with future column / column-default names; we mitigate by
  namespacing under `public.` explicitly in every policy.

### Test impact

- `scripts/verify-rls.mjs` signs into the local Supabase auth endpoint
  as each seeded user, decodes the JWT to confirm the auth hook is
  populating `app_metadata.user_role`, and then issues authenticated
  REST queries to assert the expected per-role visibility. Failure of
  this script catches both broken hook population and broken policies.
- The Supabase `service_role` JWT continues to bypass RLS by Supabase
  contract; privileged server actions remain functional.

## Alternatives Considered

1. **Patch `security-spec.md` first, then implement policies that match the
   patched spec.** Rejected for sequencing: the spec edit is harness work
   and would block #17 unnecessarily. ADR + backlog entry captures the
   debt without blocking.
2. **Read claims directly inline (`(auth.jwt() -> 'app_metadata' ->>
   'user_role')::user_role`) without helpers.** Rejected for two reasons:
   (a) every policy becomes a dense one-liner that's hard to review,
   and (b) future claim-shape changes require a sweep of every policy.
3. **Use Postgres custom GUCs (`SET LOCAL request.jwt.claim.user_role =
   ...`) and read with `current_setting()`.** Rejected because Supabase
   does not automatically set per-claim GUCs — only `request.jwt.claims`
   (the whole envelope), so the helper-function approach is no more
   work and is more explicit about what is being read.
4. **Map `user_role` back onto Postgres roles** (e.g. set
   `set_config('role', 'app_branch_manager')` in a hook). Rejected
   because it requires creating real Postgres roles for every app role
   and re-architecting Supabase's authentication model — disproportionate
   to the gain.

## Follow-ups

- HARNESS_BACKLOG: update `security-spec.md §3.2` example policies to use
  the `current_user_role()` helper (logged in the backlog as a
  documentation-debt item, not a #17 blocker).
- When the Supabase team publishes an official `auth.user_role()` SDK
  helper (currently their docs reference `auth.jwt()` directly), revisit
  whether our helpers should delegate to the official one for portability.
