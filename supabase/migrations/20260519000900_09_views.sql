-- ============================================================================
-- 20260519000900_09_views.sql
-- Reporting / summary views per data-model §4.
-- ============================================================================
-- Source: .pms/knowledge/docs/data-model.md  §4 Views & Materialized Data
-- Issue:  #15
-- ============================================================================

-- ----------------------------------------------------------------------------
-- commission_summary — per-user roll-up of pending / paid / clawed-back amounts
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW commission_summary AS
SELECT
  c.user_id,
  u.full_name,
  SUM(CASE WHEN c.status = 'pending'                       THEN c.earned_amount ELSE 0 END) AS pending_earned,
  SUM(CASE WHEN c.status = 'paid' AND c.claw_back = false  THEN c.paid_amount   ELSE 0 END) AS paid_amount,
  SUM(CASE WHEN c.claw_back = true                         THEN ABS(c.earned_amount) ELSE 0 END) AS clawed_back_amount,
  COUNT(*) FILTER (WHERE c.status    = 'pending') AS pending_count,
  COUNT(*) FILTER (WHERE c.claw_back = true)      AS claw_back_count
FROM commissions c
JOIN user_profiles u ON u.id = c.user_id
GROUP BY c.user_id, u.full_name;

-- ----------------------------------------------------------------------------
-- enrollment_payment_status_view — per-enrollment outstanding balance
-- ----------------------------------------------------------------------------
-- Renamed from the spec's `enrollment_payment_status` to avoid the name
-- clashing with the enum type of the same identifier.
CREATE OR REPLACE VIEW enrollment_payment_status_view AS
SELECT
  e.id                                                       AS enrollment_id,
  e.student_id,
  e.tuition_amount,
  COALESCE(SUM(p.amount), 0)                                  AS amount_paid,
  (e.tuition_amount - COALESCE(SUM(p.amount), 0))             AS outstanding_balance,
  e.payment_status,
  e.payment_terms
FROM enrollments e
LEFT JOIN payments p
  ON p.enrollment_id = e.id
 AND p.status = 'completed'
GROUP BY e.id, e.student_id, e.tuition_amount, e.payment_status, e.payment_terms;

-- ----------------------------------------------------------------------------
-- student_attendance_summary — per-enrollment attendance roll-up
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW student_attendance_summary AS
SELECT
  e.student_id,
  e.id                                                       AS enrollment_id,
  COUNT(*) FILTER (WHERE a.status = 'present') AS sessions_present,
  COUNT(*) FILTER (WHERE a.status = 'absent')  AS sessions_absent,
  COUNT(*) FILTER (WHERE a.status = 'excused') AS sessions_excused,
  COUNT(a.id)                                  AS total_sessions,
  CASE
    WHEN COUNT(a.id) = 0 THEN 0
    ELSE ROUND(100.0
               * COUNT(*) FILTER (WHERE a.status = 'present')
               / COUNT(a.id), 2)
  END                                          AS attendance_percentage
FROM enrollments e
LEFT JOIN attendance a ON a.enrollment_id = e.id
GROUP BY e.student_id, e.id;
