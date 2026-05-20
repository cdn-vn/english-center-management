# Sales Pipeline & Commission — High-Risk Overview

- **Issue:** #20 — Sales Consultant & Lead Pipeline Module
- **Lane:** high-risk (touches commission financial logic + claw-back rules)
- **PRE_SHA:** see `.pms/.pre-sha-20`
- **Risk flags triggered:**
  - Financial logic (commission earn → pending → payable → paid)
  - Claw-back (auto-reverse on drop < 4 sessions, requires audit log)
  - Cross-role visibility (sales sees own; accountant reviews appeals)
  - Versioned commission rules (already shipped in #18) — must consume the latest active rule per enrollment date

## Scope

7 new routes under `/sales-consultant`: dashboard, leads (kanban), enrollments, commissions, upsell, appeals. Plus migration `14_sales_pipeline.sql` adding:
- `leads` table: prospect info, source, stage, interactions JSONB array, consultant_id.
- `commission_ledger` table: enrollment_id, consultant_id, status (pending/payable/paid/clawed_back), amount, rule_version_at_signing, audit JSONB.
- `commission_appeals` table: ledger_id, consultant_id, reason, status (open/upheld/rejected), accountant_user_id, decision_at, decision_reason.
- Trigger: on enrollment status flip to 'dropped' AND `attended_sessions < 4` → set ledger status='clawed_back' + create audit row.
- Trigger: on payment row insert that completes the enrollment_total → set matching ledger status='payable'.
- Trigger: on lead.contract_signed → create enrollment row (via stored procedure).
- View: `v_consultant_commission_summary` (per-consultant earned/pending/paid/clawed totals by month).

## Non-negotiables

- **Financial integrity:** commission amount is locked in at signing using the active `commission_rules` row's `rate`. If chain owner edits the rule later, existing ledger rows MUST NOT change (versioning).
- **Claw-back must be reversible** via appeal → accountant approval (so we keep the audit trail in `commission_appeals`).
- **RLS:** consultant SELECT own leads + own commission rows + own appeals. Accountant SELECT all in chain + UPDATE appeals. Chain owner SELECT all.
- **Lead-to-enrollment promotion** is the only operation that creates a real `enrollments` row from sales-side. Must validate class exists + capacity + no double-enrollment.
- **No client-supplied consultant_id** — always read from session.userId.

## Out of scope (deferred)

- Real email/Zalo on claw-back — UI surfaces the notice; integration deferred to #22 (already deferred there too).
- Lead auto-flag for "no interaction 30 days" — needs a scheduled job; surface as a UI filter for now.
- Upsell-recommendation ML — UI implements the filter rules (attendance>80% AND credits<3 AND no_private_enrol) over existing data; no ML.

## Success criteria

1. Every US-SC.X has file:line evidence.
2. Code-reviewer score >= 8.
3. RLS assertions in the migration verify the policy set with explicit `EXECUTE` blocks at the bottom.
4. TEST_MATRIX rows added for US-SC.1..5 status `implemented`.
5. Validation report at `.pms/reports/validation-20.md` with tsc/build/test outputs.

## Assumptions changed during implementation

- The original plan called for a parallel `commission_ledger` table. After re-reading `05_finance.sql`, the existing `commissions` table already models the earned → pending → paid lifecycle and supports claw-back. Migration 14 EXTENDS `commissions` instead (new columns `commission_rule_id` + `commission_rule_version`; enum extension `payable` + `clawed_back`) and REPLACES the three relevant triggers (`calc_initial_commission`, `unlock_commission_on_full_payment`, `check_claw_back_on_drop`) so they (a) snapshot the rule at signing and (b) flow `pending → payable → paid` instead of `pending → paid` directly.
- No DnD library — HTML5 native draggable + a keyboard-accessible stage `<select>` on the detail page. Rationale recorded in `.pms/reports/validation-20.md`.

## Validation evidence

See `.pms/reports/validation-20.md`. Summary:

- `npx tsc --noEmit` clean
- `npm run build` green (7 new `/sales-consultant/*` routes)
- `node --test … permissions.test.ts` 10/10 pass
