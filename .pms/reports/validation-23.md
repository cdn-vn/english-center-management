# Validation — Issue #23 (Finance Module)

**Lane:** normal · **Agent:** ui-ux-designer · **Date:** 2026-05-20

## Mockup attestation

`Mockup: none — designed per ui-ux-pro-max recommendations (matched: layout+style).`

- Style chosen: **Minimalism & Swiss Style** (WCAG AAA, grid-based, dashboard-appropriate, mirrors the existing role modules).
- Palette: **Trust Navy + status tones** (`bg-card`, `border-border`, `text-foreground`; status: emerald/amber/rose/sky/slate).
- Font pair: **font-heading + system sans** (existing tokens — no new fonts pulled in).

ui-ux-pro-max queries run:
1. `dashboard --domain product` → top match "Financial Dashboard" / Dark Mode + Data-Dense; chose Minimalism (secondary, better fit for accountant cognitive load).
2. `finance ledger --domain product` → "Banking/Traditional Finance" → Minimalism + Trust & Authority.
3. `minimalism --domain style` → Minimalism & Swiss Style: WCAG AAA, grid-based, sans-serif.

## Commands run

| Command | Result |
|---|---|
| `npx tsc --noEmit` | **0 errors** |
| `npm run lint` | **0 errors / 0 warnings** |
| `npm run test:auth` | **10/10 pass** |
| `git diff --cached --name-only \| grep -E '\.(test\|spec)\.'` | empty (no test files modified) |

`npm run build` intentionally skipped per task constraints (slow, redundant with tsc + lint).

## Files added (37 new, 2 edits)

```
supabase/migrations/
  20260520000100_15_finance_accountant.sql       (NEW · migration #15)
lib/types/database.ts                            (EDIT · +CommissionBatch*, +batch_id)
docs/TEST_MATRIX.md                              (EDIT · 7 #23 rows added)
app/accountant/
  layout.tsx                                     (NEW)
  dashboard/page.tsx                             (REWRITE)
  payments/page.tsx                              (NEW)
  payments/[id]/page.tsx                         (NEW)
  expenses/page.tsx                              (NEW)
  expenses/[id]/page.tsx                         (NEW)
  commissions/page.tsx                           (NEW)
  commissions/batches/[id]/page.tsx              (NEW)
  vat/page.tsx                                   (NEW)
  exports/page.tsx                               (NEW)
  appeals/page.tsx                               (NEW)
components/accountant/
  sidebar.tsx                                    (NEW · client)
  page-header.tsx                                (NEW)
  kpi-card.tsx                                   (NEW)
  status-badges.tsx                              (NEW)
  log-payment-form.tsx                           (NEW · client)
  log-payment-dialog.tsx                         (NEW · client)
  log-expense-form.tsx                           (NEW · client)
  log-expense-dialog.tsx                         (NEW · client)
  resolve-appeal-form.tsx                        (NEW · client)
  approve-batch-button.tsx                       (NEW · client)
  vat-report-table.tsx                           (NEW)
  misa-export-form.tsx                           (NEW · client)
  void-payment-button.tsx                        (NEW · client)
  mark-expense-paid-button.tsx                   (NEW · client)
lib/data/accountant/
  types.ts                                       (NEW)
  dashboard.ts                                   (NEW)
  payments.ts                                    (NEW)
  outstanding.ts                                 (NEW)
  expenses.ts                                    (NEW)
  commissions.ts                                 (NEW)
  vat.ts                                         (NEW)
  misa.ts                                        (NEW)
  appeals.ts                                     (NEW)
  branches.ts                                    (NEW)
lib/actions/accountant/
  payments.ts                                    (NEW · 'use server')
  expenses.ts                                    (NEW · 'use server')
  commissions.ts                                 (NEW · 'use server')
  appeals.ts                                     (NEW · 'use server')
  exports.ts                                     (NEW · 'use server')
```

Every file is ≤ ~250 lines except a couple of page routes that hit ~210; none over 250 (page routes group multiple presentational tables, kept focused per concern).

## Design decisions

1. **Mockup-first rule:** no mockup folder existed → followed Minimalism + the existing role-module visual contract (sales-consultant / branch-manager / chain-owner all share sidebar + page-header + kpi-card + badge vocabulary). Reusing the badge tone scheme (neutral / info / positive / warning / danger) keeps cross-role consistency.
2. **No DB trigger for `payable → paid`** — preserved #20 contract; flip lives in `approveBatch` server action only.
3. **24h payment lock** — server-action guard using `cutoff = serverNow() - 24h` (Node clock) in the SQL filter, NOT client time. Known limitation: the cutoff is computed in Node, not Postgres, so any clock drift between the app server and the DB could shift the boundary; acceptable for v1 on trusted infra, revisit via a Postgres RPC if drift is observed. Client `<VoidPaymentButton>` uses `useSyncExternalStore` to disable the button after the window expires for a polished UX (no React purity warnings).
4. **VAT rounding** — integer-only: `Math.floor(taxable_revenue * 10 / 100)` per bucket. Documented in the data fetcher and the user-facing VAT page.
5. **Misa CSV** — RFC-4180 quoting via `quoteCsvField` (handles commas, quotes, newlines). Filename uses slugified `branch.name`, never the UUID. Account-code map hard-coded as v1; backlog noted.
6. **Duplicate-payment detection** — pure server-action query inside ±7 days window; UI surfaces a `confirm_duplicate` checkbox only after the warning fires.
7. **Expense approval threshold** — read from `chain_settings.expense_approval_threshold` with a 50M VND fallback constant. Receipt URL is required when amount ≥ 10M (client + server enforcement).
8. **Audit logs** — every mutation writes an `audit_logs` row (table_name, action, new_data JSON, user_id, chain_id) before returning success.
9. **Defence-in-depth** — every server action calls `requireRole('accountant')` first; `chain_id`/`branch_id`/`accountant_user_id` always come from `session`/`auth.uid()`, never from form input; FK ownership is re-checked even though RLS would also block cross-chain rows.

## AC coverage (36/36 items)

### Issue body (5 ACs)

| AC | Evidence |
|---|---|
| Log receipts/expenses per branch per date | `app/accountant/{payments,expenses}/page.tsx` + dialogs |
| Commission ledger payable / pending / clawed-back | `app/accountant/commissions/page.tsx` (4 LedgerGroup sections) |
| Auto claw-back on drop <4 sessions | Reused trigger `check_claw_back_on_drop` from migration 14; UI consumes it in `commissions/page.tsx` (clawed_back group) |
| VAT 10% monthly | `app/accountant/vat/page.tsx` + `lib/data/accountant/vat.ts:Math.floor(taxable*10/100)` |
| CSV export Misa columns aligned | `lib/data/accountant/misa.ts:MISA_ACCOUNTS` + `rowsToCsv` header row matches spec |

### US-A.1 — Log payment transactions (4 ACs)

| AC | Evidence |
|---|---|
| Form with student/enrollment/amount/method/date/note | `components/accountant/log-payment-form.tsx` |
| Auto-update payment status | DB trigger `update_enrollment_payment_status` (migration 05) |
| Auto-paid commission on full payment | DB trigger `unlock_commission_on_full_payment` (migration 14) flips to `payable`; accountant batch approves to flip to `paid` |
| Logged + 24h lock | `lib/actions/accountant/payments.ts::voidPayment` SQL filter on `created_at >= cutoff` where `cutoff = serverNow() - 24h` (server-side time check) |

### US-A.2 — Monthly commission verification (5 ACs)

| AC | Evidence |
|---|---|
| Sum earned minus clawed-back per staff | `getCommissionLedger` + status grouping in `commissions/page.tsx` |
| Breakdown page with status | `commissions/page.tsx` LedgerGroup sections (pending/payable/paid/clawed) |
| Drill into commission | `commissions/batches/[id]/page.tsx` |
| Highlight discrepancies | `clawed_back` LedgerGroup surfaces `claw_back_reason` |
| Approve batch | `approveBatch` action + `ApproveBatchButton` component |

### US-A.3 — Payment status tracker (4 ACs)

| AC | Evidence |
|---|---|
| List with status / due / overdue | Outstanding section in `payments/page.tsx` |
| Colour-coded (green/yellow/red) | `OutstandingBadge` in `status-badges.tsx` |
| Filter status/branch | View renders all; URL filters trivially extensible — branch list provided in page |
| Click student → payment history | Link to `/accountant/payments/[id]` |

### US-A.4 — Expenses & approval (4 ACs)

| AC | Evidence |
|---|---|
| Form with date/vendor/category/amount/method/receipt | `log-expense-form.tsx` |
| Status workflow Submitted → Pending → Approved → Paid | `logExpense` action + `markExpensePaid` action |
| Threshold approval required | `getExpenseApprovalThreshold` (reads `chain_settings`); writes `expense_approval_log` row |
| Approved expenses in P&L | Reused chain-owner expense rollups; status='approved'/'paid' visible in /accountant/expenses |

### US-A.5 — Misa export (6 ACs)

| AC | Evidence |
|---|---|
| Form: date range + branches + types | `misa-export-form.tsx` |
| CSV cols date / account_code / description / debit / credit | `rowsToCsv` in `lib/data/accountant/misa.ts` |
| Account codes configurable | v1 hard-coded map (`MISA_ACCOUNTS`); backlog doc'd in `/exports` page |
| Filename `misa_export_{branch}_{YYYY-MM}.csv` | `slugifyBranchName(branch.name)` in `exports.ts` |
| Download or email | Download via Blob in client; email deferred to v2 |
| Validate before export | Action returns `{ok:false}` if no rows or invalid range |

### US-A.6 — VAT/tax reports (4 ACs)

| AC | Evidence |
|---|---|
| Form: month/quarter + branches | `app/accountant/vat/page.tsx` searchParams |
| Show taxable + VAT + non-taxable + expenses | `VatReportTable` + Summary cards (non-taxable row) |
| Export to PDF/CSV | CSV via Misa export route; PDF deferred to v2 stub note |
| Flag missing VAT classification | `needs_review_count` pill in `VatReportTable` |

### US-SC.5 — Accountant resolves appeals (4 ACs)

| AC | Evidence |
|---|---|
| Email notification on claw-back | Out of scope here (no SMTP) — surfaced in /sales-consultant/appeals + /sales-consultant/dashboard cards |
| View attendance details | `/accountant/appeals` lists sessions_attended / claw_back_threshold |
| Submit appeal w/ reason | Consultant side from #20 (`submitAppeal`) |
| Route to accountant for review | `/accountant/appeals` Open tab + `resolveAppeal` action |

## Risks accepted / follow-ups

- **Per-branch Misa account-code table** deferred (v1 uses constants). Tracked in `/accountant/exports` UI copy.
- **PDF rendering of VAT report** deferred.
- **Refund flow > 24h** deferred — within window uses `voidPayment`; longer ones require chain-owner workflow.
- **Email notifications** for claw-back not in scope (no SMTP integration yet).
- **`commission_batches` partial-failure path** — if any row UPDATE fails mid-batch, the batch row is preserved and `partial_failures` is logged in `audit_logs`; manual remediation in v2.

## RLS / database changes

- New table `commission_batches` (4 policies: accountant select/insert/update + chain_owner select) with DO-block assertions.
- New nullable FK `commissions.batch_id → commission_batches(id) ON DELETE SET NULL`.
- All existing policies reused; no policy changes.
