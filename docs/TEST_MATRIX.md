# Test Matrix

Maps product behavior to proof. One row per story. A story is not "implemented" until proof exists for the columns its lane requires.

See `docs/testing-strategy.md` for the test pyramid and coverage targets.

## Status Values

| Status | Meaning |
|--------|---------|
| `planned` | Accepted as intended behavior, not yet implemented |
| `in_progress` | Actively being built |
| `implemented` | Implemented AND proof exists |
| `changed` | Contract changed after earlier implementation (link to ADR) |
| `retired` | No longer part of product contract |

## Matrix

| Story | Contract | Unit | Integration | E2E | Platform | Status | Evidence |
|-------|----------|-----:|------------:|----:|---------:|--------|----------|
| TBD | Add rows when story packets are created under `plans/`. | – | – | – | – | planned | – |
<!-- #16 — Auth & RBAC -->
| #16 Auth & RBAC | Server enforces role-prefix routing in `middleware.ts`; sign-in redirects respect role home and reject unsafe `next`; JWT claims read only from `app_metadata`. | `npm run test:auth` (permission map + session-claim reader, incl. user_metadata escalation guard) | Middleware + Supabase SSR client wiring covered by sign-in action path tests via `getSessionRole` integration with hook-shaped claims | deferred to #28 (manual smoke per `plans/2026-05-19-auth-rbac/high-risk/validation.md`) | `npx tsc --noEmit`, `npm run lint`, `npm run build` green at HEAD | implemented | `lib/auth/__tests__/permissions.test.ts`, `plans/2026-05-19-auth-rbac/high-risk/validation.md`, `.pms/reports/security-review-29.md` |

## Evidence Rules

- **Unit** proof covers pure domain + application rules.
- **Integration** proof covers backend, database, providers, jobs, services.
- **E2E** proof covers user-visible flows (browser / mobile / CLI roundtrips).
- **Platform** proof covers shell/deployment/runtime smoke checks.
- A story may ship without every column if the story packet explains why.

## Update Protocol

- The `tester` (or `test-runner`) agent appends/updates a row when a test run completes.
- The `code-reviewer` agent verifies the row exists before approving merge.
- The `planner` agent populates initial expected proof during intake (status: `planned`).
- A `changed` status MUST link to a decision in `docs/decisions/`.
