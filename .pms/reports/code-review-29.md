# Code Review — Issue #29 (Security Review)

- **Pre-sha:** 06115f7c
- **HEAD:** 06115f7c (uncommitted)
- **Lane:** high-risk
- **Reviewer:** code-reviewer (Claude Opus 4.7)
- **Scope:** docs + 1 migration; no app/lib code changes

## Scores
- **Security**: 9/10 — migration closes a real exploitable RLS bypass; assertion guarantees future failure-fast.
- **Error Handling**: 9/10 — DO-block raises explicitly with the offending view name + observed option value.
- **Readability**: 10/10 — header comment is exemplary (background, fix, BC, re-run safety).
- **Standards**: 9/10 — naming + ordering follow `NNNN_NN_<name>.sql` convention; idempotent ALTERs.
- **Overall**: 9/10

## Verification

- Migration covers exactly the 8 views grepped from migrations 09/11/12/14. No view missed.
- `ALTER VIEW ... SET (security_invoker = true)` is idempotent (PG accepts repeated SET).
- Assertion uses `pg_options_to_table(c.reloptions)` on `relkind='v'` — correct catalog path.
- Will NOT break legitimate reads: all callers (`lib/data/...`) use the RLS-honoring SSR/anon client, and the underlying tables already carry per-role RLS scoped by `current_chain_id()` / `current_branch_id()`. After invoker switch, the views simply enforce what was already enforced for direct table reads.
- `.env.example` + `.env.production.example`: NEXT_PUBLIC bundling rule and SERVICE_ROLE_KEY server-only warning are accurate per Next.js + Supabase docs. Mention of rotation flow is correct.
- `supabase/README.md`: seed.sql warning aligns with the GUC guard already in seed.sql.
- No code changes under `app/` or `lib/` — verified via git status.
- Pattern check: `qmd search 'security_invoker'` and `qmd search 'view_security'` returned no hits — first occurrence in the repo, nothing to mirror.

## AC Coverage (issue #29)

| AC | Report claim | Verdict |
|----|--------------|---------|
| AC1 RLS cross-branch | PASS after C-01 fix | Confirmed — migration genuinely closes the bypass. |
| AC2 JWT expiry/refresh | PASS via middleware getUser() | Plausible from report citations. |
| AC3 Server-action validation | PASS, 6 actions spot-checked | Table in report is concrete + matches lib structure. |
| AC4 No SQL injection | PASS, no .rpc / no template SQL | Defensible. |
| AC5 Report produced | PASS | This deliverable. |

## Done-Definition Check

- [x] Lane recorded (high-risk, hard gates: Auth + Authorization + Audit).
- [x] AC items each have evidence row in report.
- [x] Validation actually run (tsc / lint / test:auth pass per report).
- [x] Final response says what was NOT done (H-01/H-02/M-01..M-04 risk-accepted with tracking notes).
- [x] No silent harness changes — env + README edits are evidence, not rule rewrites.
- [ ] TEST_MATRIX row updated — not verified in this review; check before close.
- [ ] HARNESS_BACKLOG entries for the risk-accepted items — report references "follow-up" but does not show appended rows. Recommend appending H-01/H-02/M-01..M-04 as `proposed` before closing.

## Required Changes (blocking close)

1. Append risk-accepted items (H-01, H-02, M-01..M-04) to `docs/HARNESS_BACKLOG.md` with status `proposed`, OR open follow-up issues and link them in the report. Currently they are only narrated.
2. Update `docs/TEST_MATRIX.md` row for the security-review story (security column → `implemented` with this report path as evidence).

## Warnings (non-blocking)

- The migration only ALTERs existing views; if a future migration re-creates a view with `CREATE OR REPLACE VIEW` without the `WITH (security_invoker = true)` clause, the option is preserved by PG (good), but a brand-new view added later will default to `false` again. Consider a follow-up: add a CI lint that greps any new `CREATE VIEW` for the option, OR add a pg event trigger. Mention this in HARNESS_BACKLOG.
- L-02 (no CSP header) and I-02 (`enable_confirmations=false` is local-only) are noted in the report but no tracking action stated.

## Suggestions

- Add a comment block at the top of `09_views.sql`, `11_chain_owner.sql`, `12_branch_manager.sql`, `14_sales_pipeline.sql` pointing future authors to migration 16 so they know to add `WITH (security_invoker = true)` on any new view (no SQL change — just inline reminder).
- The migration filename uses timestamp `20260520010000` which sorts after the 15_finance file (`20260520000100`) — correct ordering.

## Files Reviewed (absolute paths)

- `/Users/rice/Workspace/BLENDED/english-center-management/.pms/reports/security-review-29.md`
- `/Users/rice/Workspace/BLENDED/english-center-management/supabase/migrations/20260520010000_16_view_security_invoker.sql`
- `/Users/rice/Workspace/BLENDED/english-center-management/.env.example`
- `/Users/rice/Workspace/BLENDED/english-center-management/.env.production.example`
- `/Users/rice/Workspace/BLENDED/english-center-management/supabase/README.md`

**Status:** DONE_WITH_CONCERNS
**Summary:** Migration is safe to apply and correctly addresses C-01; AC coverage is real. Two harness hygiene gaps before close: backlog entries for risk-accepted items + TEST_MATRIX row.
