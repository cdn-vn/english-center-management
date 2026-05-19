# Harness Backlog

Capture friction without immediately changing the operating model.

When an agent or human discovers a missing harness capability — a confusing rule, a repeated manual step, an absent template, a recurring failure pattern — append a backlog item here. Do NOT silently change rules or agents to fix it; let the backlog accumulate and be reviewed.

## Append Policy

- Agents MAY append new items directly (status: `proposed`).
- Status changes (`accepted` / `implemented` / `rejected`) require human confirmation.
- See `.claude/rules/harness-change-policy.md` for the full rule.

## Template

```md
## {Title}

### Discovered While
Task, story, or session that exposed the gap.

### Current Pain
What was hard, repeated, ambiguous, or unsafe?

### Suggested Improvement
What should be added or changed?

### Risk
tiny | normal | high-risk

### Status
proposed | accepted | implemented | rejected
```

## Items

## Cross-tenant FK gap on `student_credits` and `makeup_requests.requested_slot_id`

### Discovered While
Code-reviewer cycle 2 for issue #15 (Database Schema). Composite `(id, branch_id, chain_id)` FKs were added across the tenant-scoped tables, but two paths remain single-column:

- `student_credits` still references `students(id)`, `enrollments(id)`, `branches(id)` individually — a direct INSERT with mismatched `(student_id, branch_id, enrollment_id)` would not be rejected at the DB layer (trigger path `add_credit_on_absence` is safe).
- `makeup_requests.requested_slot_id` references `class_sessions(id)` only, because `class_sessions` does not carry `chain_id`/`branch_id`. Intra-tenant cross-class drift is therefore possible.

### Current Pain
Both gaps require app-layer enforcement and rely on #17 RLS for practical mitigation. Defense-in-depth at the DB layer would be preferable.

### Suggested Improvement
- Retrofit `student_credits` with composite FKs once `students_id_branch_chain_uk` and `enrollments_id_branch_chain_uk` are in place (they are — but the change requires a fresh migration).
- Either add `chain_id`/`branch_id` columns to `class_sessions` (with `UNIQUE (id, branch_id, chain_id)`) and re-target the `makeup_requests` FK, or replace the FK with a CHECK function that joins to `classes`.

### Risk
normal — defense-in-depth hardening, not a fresh exposure (RLS in #17 already constrains the surface).

### Status
proposed

## Next.js 16 middleware → proxy rename

### Discovered While
Issue #16 (Auth & RBAC) build verification. `next build` emitted a deprecation log stating the `middleware.ts` convention will be renamed to `proxy.ts` in a future Next.js major (current usage still supported but flagged).

### Current Pain
Silent deprecation noise on every build; future Next.js upgrade will require a coordinated rename of `middleware.ts` plus any internal references and documentation. Without a tracked backlog item the rename will slip until a forced upgrade.

### Suggested Improvement
Track a single maintenance task to rename `middleware.ts` → `proxy.ts` (and update imports / docs / ADRs that mention the file by name) when the Next.js ecosystem flips the default. Verify Supabase SSR + role-prefix middleware behavior is preserved end-to-end.

### Risk
tiny — file rename + path updates, no semantic change.

### Status
proposed

## `test:auth` script is not wired into CI

### Discovered While
Issue #16 (Auth & RBAC) code review. `package.json` exposes `npm run test:auth` (uses `node --test --experimental-strip-types` against `lib/auth/__tests__/permissions.test.ts`), but no GitHub Action or pre-commit hook executes it. The script is the only automated guard on the permission map and the `getSessionRole` privilege-escalation fix.

### Current Pain
Regressions on the role-prefix routing table or the `user_metadata` escalation guard would only be caught by manual reviewer diligence. Future contributors editing `lib/auth/permissions.ts` or `lib/auth/session.ts` get no CI feedback.

### Suggested Improvement
Add `npm run test:auth` to the CI pipeline (e.g. as a step in the existing build/lint workflow) before #25 (Code Review issue) so the permission map and session-claim reader are continuously protected. Optionally fold into a future `npm test` aggregate once a broader test runner lands.

### Risk
tiny — additive CI step; failure surface is the existing node test runner.

### Status
proposed
