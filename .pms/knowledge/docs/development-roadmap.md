# EduFlow — Development Roadmap

**Version:** 1.0  
**Status:** Active (post-v1 launch)  
**Last Updated:** 2026-05-20

---

## Context

EduFlow v1 is in production with seven core role modules (chain-owner, branch-manager, sales-consultant, accountant, teacher, parent, student) covering 35 P1/P2 user stories. This roadmap captures explicitly-deferred features (from validation reports #20, #23, #25) and prioritized v2+ candidates based on business value, user role impact, and competitive positioning.

---

## v1.x — Quick Wins (1–2 weeks each)

**S = ≤1 week · M = 1–2 weeks**

| Feature | Effort | Rationale | Notes |
|---------|--------|-----------|-------|
| Per-branch Misa account-code table | S | From #23 validation: v1 hard-codes account codes; needs UI to configure per-branch mapping | Backlog note in `/accountant/exports` page |
| Zod schema migration (`lib/data/policy-constants.ts`) | M | From #25 code review: install Zod, add ~24 action files with runtime validation schemas; consolidate hardcoded magic numbers (24h lock, 10M receipt threshold, 50M expense threshold) | DRY improvement; blocks follow-up lint work |
| Sales-consultant `leads.ts` module split | S | From #25: `leads.ts` exceeds 200 lines; split into `leads.ts` + `leads-interactions.ts` | Code quality gate |
| Mobile sidebar drawer (all role modules) | M | From #23 integration audit: sidebar is `lg:flex hidden` below 1024px; needs touch-friendly drawer | VN market: mobile-first parent/student access |
| Class-capacity DB guard (FOR UPDATE) | S | From #20 review: race condition in batch enrollment approval; add Postgres `FOR UPDATE` lock in `approveBatch` | Financial integrity (prevent overselling) |
| VAT `taxable` column schema | S | From #23: edge case for add-on credits; extend `enrollments` with nullable `vat_classification` boolean | v1.1 release prep |
| Lead audit-log rows | S | From #25 warning: `createLead` and `moveLeadStage` missing audit trail; add `audit_logs` INSERT after state change | Forensics for commission disputes |

---

## v2.0 — Roadmap Features (3–6 weeks each)

**L = 3–6 weeks**

### Zalo OA Parent Messaging Integration
**Effort:** L (4–6 weeks)  
**Why:** Parent chat (US-P.*) currently documented as future work. Zalo OA is Vietnam's dominant messaging app (>40M DAU, higher than WhatsApp in VN). Parents expect notifications in Zalo, not email. Without Zalo, parent engagement drops.

**Integration approach:**
- Zalo OA Open API: Webhook-based inbound messages, Push API for outbound notifications
- Per-chain `zalo_oa_config` table: store OAID, access token, callback whitelist
- Message templates: attendance alerts, payment reminders, schedule changes, commission payouts
- Fallback to in-app inbox if parent has not linked Zalo to their phone number
- RLS: parent can only receive messages for their own children; accountant cannot see parent conversations

**Acceptance criteria:**
- Attendance marked absent → parent receives Zalo notification within 5 min
- Payment due date reminder sent 7 days prior via Zalo
- Schedule change notified 48h in advance
- Message delivery log for audit

---

### Misa/Bravo Live Integration (SOAP/REST)
**Effort:** L (4–6 weeks)  
**Why:** Currently #23 ships CSV export with pre-aligned columns. Live Misa integration eliminates accountant's manual export-import cycle (~30 min/month per branch × 10 branches = 5 hrs/month). Misa's public API is limited; expect 2 weeks discovery + sandbox before code.

**Integration approach:**
- Misa eCabinet API or SOAP gateway (determine during discovery)
- EduFlow chart-of-accounts mapping to Misa account codes (per-branch config)
- Auto-sync monthly: revenue ledger, expense ledger, commission payouts to Misa on day 2 of next month
- Two-way reconciliation: flag if Misa totals don't match EduFlow (catch data drift)
- Audit log: each sync logs counts, timestamp, status

**Acceptance criteria:**
- Sync completes within 5 min for typical chain (10 branches, 500 enrollments/mo)
- Misa account balance matches EduFlow month-end close within VND 1000
- Accountant can re-sync if discovery error found

---

### Mobile App (React Native or Capacitor)
**Effort:** L+ (8–12 weeks)  
**Why:** Vietnamese parents use phones; desktop portal is insufficient. Phase 1: read-only parent dashboard + attendance push, student schedule view. Phase 2: teacher check-in.

**Phase 1 scope:**
- Parent: child attendance + scores + schedule + tuition balance + make-up requests
- Student (16+): personal schedule, book private slots, buy credits
- Push notifications (Firebase Cloud Messaging)
- Offline cache: read last sync snapshot if no connectivity

**Why React Native over native:** code sharing with web UI, faster iteration, VN-sized team can support

**Acceptance criteria:**
- <5 MB app size (Android APK)
- Parent dashboard loads within 2 sec (3G)
- Push delivery <30 sec from attendance submission

---

### Advanced Analytics Dashboard (Chain-Owner)
**Effort:** L (4–5 weeks)  
**Why:** Chain owners running 10+ branches need insights beyond per-branch P&L. Branch comparison, teacher utilisation deltas, lead conversion funnel, commission paid vs forecast are currently manual Excel work.

**Features:**
- Branch comparison: revenue, expense ratio, teacher utilisation %, student satisfaction score
- Lead funnel: cold → demo → contracted → enrolled, with drop-off by stage and source
- Teacher utilisation: scheduled hrs / available hrs per branch + heatmap (Mon/Tue/Wed busiest?)
- Forecast: commission payable vs cash runway at 12-week horizon
- Cohort analysis: retention rate by enrollment date, tuition amount, class type

**Acceptance criteria:**
- Load charts within 3 sec for 10-branch chain
- Export cohort table to CSV for further analysis
- Alert if utilisation drops >10% month-on-month

---

### SMS Fallback (Twilio or VinaPhone Integration)
**Effort:** M (2–3 weeks)  
**Why:** When Zalo OA is unavailable or parent has not linked Zalo, SMS is VN's secondary channel. Comply with Vietnam's anti-spam law (DM-only, opt-in).

**Integration approach:**
- Fallback: if Zalo delivery fails (timeout/invalid number), retry via SMS
- Opt-in UI: parent dashboard toggle "Receive SMS notifications"
- Message content: short version of Zalo template
- Gateway: Twilio or local VN provider (eSMS, BrandSMS — cheaper, lower latency)

---

### Bulk Operations
**Effort:** M (2–3 weeks)  
**Why:** Branch managers spend time on repetitive imports. CSV bulk lead import, bulk attendance for large classes, bulk SMS/Zalo broadcasts reduce manual data entry.

**Features:**
- **Bulk lead import:** CSV with columns (name, phone, email, source, interest). Validates duplicates. Creates leads in batch.
- **Bulk attendance:** for classes >20 students, import attendance JSON from teacher's spreadsheet instead of click-per-student
- **Bulk notify:** branch manager selects students/classes, composes one message, system broadcasts via Zalo/SMS/in-app to all parents simultaneously

**Acceptance criteria:**
- Import 100 leads in <10 sec
- Bulk notify reaches 50 parents within 30 sec
- All operations logged in audit_logs

---

### Audit-Log UI (Chain-Owner)
**Effort:** M (2–3 weeks)  
**Why:** Currently `audit_logs` table accumulates raw events; no interface to explore. Chain owner needs visibility into who changed what when (compliance, forensics).

**Features:**
- Audit table: date/time, user, action (create/update/delete), table name, old value, new value, reason
- Filters: date range, user, action type, table, student/enrollment ID
- Search: find which user marked a student dropped on a specific date
- Export audit trail to PDF (for compliance audits)

**Acceptance criteria:**
- Query 10K rows in <2 sec (index on date, user, table_name)
- User can toggle "before / after" view to see what changed

---

## v3.0+ — Long-Horizon Ideas

Brief mention; no sizing:

- **AI-powered demo scheduler:** match lead's interest + availability with teacher availability; propose optimal session time
- **Predictive churn model:** flag students at risk of dropout based on attendance trend, score decline, family payment delays
- **Automated VAT submission:** integrate with Vietnam's GDT e-tax gateway; auto-file monthly VAT
- **White-label support:** chains can resell EduFlow under their own branding (VUS, ILA, etc.)
- **i18n (Internationalization):** English/Chinese/Vietnamese UI variants for chains expanding regionally

---

## Priority Matrix

| Feature | Role Impact | Business Value (1–5) | Effort | Value/Effort | Order |
|---------|---|---|---|---|---|
| Per-branch Misa account codes | Accountant | 4 | S | 4.0 | 1 |
| Zod + magic-number consolidation | Engineering | 3 | M | 1.5 | 2 |
| Mobile sidebar drawer | Parent, Student | 4 | M | 2.0 | 3 |
| Class-capacity FOR UPDATE | Engineering, Sales | 4 | S | 4.0 | 4 |
| Lead audit rows | Sales, Accountant | 3 | S | 3.0 | 5 |
| **Zalo OA messaging** | **Parent, Chain-Owner** | **5** | **L** | **1.25** | **6** |
| **Misa live integration** | **Accountant** | **5** | **L** | **1.25** | **7** |
| **Mobile app (Phase 1)** | **Parent, Student** | **5** | **L+** | **0.62** | **8** |
| Advanced analytics | Chain-Owner | 4 | L | 0.67 | 9 |
| SMS fallback | Parent | 3 | M | 1.5 | 10 |
| Bulk operations | Branch-Manager | 3 | M | 1.5 | 11 |
| Audit-log UI | Chain-Owner | 3 | M | 1.5 | 12 |

**Top priorities (v1.1–v2.0):** Zalo OA + Misa live (non-negotiable for VN market) + mobile Phase 1 (parent retention).

---

## Out of Scope (Explicit)

- **Native iOS/Android apps** — use React Native or Capacitor instead (code sharing with web)
- **Multi-currency support** — single-country (Vietnam) product; VND only
- **Cryptocurrency payments** — non-compliant with Vietnam banking regulations
- **Public-facing student profiles** — privacy concerns for minors; internal portal only
- **Custom syllabus builder** — curriculum is partner responsibility; EduFlow does not teach
- **LMS (learning management system)** — integrate ClassIn or similar if needed; EduFlow is operations layer

---

## Competitive Advantages to Lock In (Ordered by Importance)

1. **Zalo OA + Misa integration** (v2.0) — no competitor has both; eliminates accountant's manual reconciliation and parent notification delays
2. **Multi-branch chain P&L + commission claw-back** (v1 ✓) — table-stake; blocks OpenEduCat expansion
3. **Credit-based make-up + lead pipeline end-to-end** (v1 ✓) — Teach 'n Go has scheduling; we have financial integrity
4. **Mobile app** (v2 Phase 1) — VN parents expect mobile-first; desktop-only = churn risk
5. **Bulk operations + audit log** (v2 Phase 2) — reduce branch-manager toil; increase product stickiness

---

## Known Technical Debt (from #25 code review)

Recommended for v1.1 cleanup:
- Consolidate `parseString` / `isRedirect` helper functions (4 chain-owner files redefine locally)
- Extract policy constants to `lib/data/policy-constants.ts` (24h lock, 10M receipt threshold, 50M expense threshold duplicated across 3+ files)
- Add `audit_logs` inserts to lead-stage mutations for forensics

ETA: 1 day (lane:tiny). Tracked separately; does not block roadmap.

---

## Success Metrics (Q3–Q4 2026)

- **Zalo OA adoption:** >60% of chains have Zalo linked by Oct 2026 (parent open rate for attendance alerts >80%)
- **Misa integration:** accountant reconciliation time drops from 30 min/mo to 5 min/mo per branch
- **Mobile app:** <2M students/parents in beta by Sept 2026; retention after 30 days >65%
- **Net churn:** <2% per quarter (vs. <5% target for SaaS)

