-- ============================================================================
-- 20260519000600_06_teacher_makeup.sql
-- Teacher management + make-up requests.
-- ============================================================================
-- Source: .pms/knowledge/docs/data-model.md  §3.5, §3.6
-- Issue:  #15
-- ============================================================================

CREATE TYPE leave_request_status   AS ENUM ('pending', 'approved', 'denied', 'used');
CREATE TYPE makeup_request_status  AS ENUM ('pending', 'approved', 'denied', 'used');
CREATE TYPE makeup_requested_by    AS ENUM ('student', 'parent', 'manager');

-- ----------------------------------------------------------------------------
-- teacher_availability
-- ----------------------------------------------------------------------------
CREATE TABLE teacher_availability (
  id                UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id        UUID         NOT NULL,
  unavailable_from  DATE         NOT NULL,
  unavailable_to    DATE         NOT NULL,
  reason            VARCHAR(255),
  created_at        TIMESTAMPTZ  NOT NULL DEFAULT now(),
  CONSTRAINT fk_teacher_availability_teacher_id
    FOREIGN KEY (teacher_id) REFERENCES user_profiles(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT chk_avail_dates CHECK (unavailable_to >= unavailable_from)
);

CREATE INDEX idx_teacher_availability_teacher_id
  ON teacher_availability(teacher_id);
CREATE INDEX idx_teacher_availability_date_range
  ON teacher_availability(unavailable_from, unavailable_to);

-- ----------------------------------------------------------------------------
-- leave_requests — teacher leave workflow
-- ----------------------------------------------------------------------------
CREATE TABLE leave_requests (
  id                       UUID                  PRIMARY KEY DEFAULT gen_random_uuid(),
  chain_id                 UUID                  NOT NULL,
  branch_id                UUID                  NOT NULL,
  teacher_id               UUID                  NOT NULL,
  from_date                DATE                  NOT NULL,
  to_date                  DATE                  NOT NULL,
  substitute_teacher_id    UUID,
  reason                   VARCHAR(512)          NOT NULL,
  status                   leave_request_status  NOT NULL DEFAULT 'pending',
  denied_reason            VARCHAR(255),
  approved_by              UUID,
  created_at               TIMESTAMPTZ           NOT NULL DEFAULT now(),
  updated_at               TIMESTAMPTZ           NOT NULL DEFAULT now(),
  CONSTRAINT fk_leave_requests_chain_id
    FOREIGN KEY (chain_id) REFERENCES chains(id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  -- Composite FK to branches enforces (branch_id, chain_id) coherence.
  CONSTRAINT fk_leave_requests_branch_chain
    FOREIGN KEY (branch_id, chain_id) REFERENCES branches(id, chain_id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_leave_requests_teacher_id
    FOREIGN KEY (teacher_id) REFERENCES user_profiles(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_leave_requests_substitute
    FOREIGN KEY (substitute_teacher_id) REFERENCES user_profiles(id)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_leave_requests_approved_by
    FOREIGN KEY (approved_by) REFERENCES user_profiles(id)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT chk_leave_dates CHECK (to_date >= from_date)
);

CREATE INDEX idx_leave_requests_teacher_id  ON leave_requests(teacher_id);
CREATE INDEX idx_leave_requests_status      ON leave_requests(status);
CREATE INDEX idx_leave_requests_date_range  ON leave_requests(from_date, to_date);
CREATE INDEX idx_leave_requests_teacher_dates
  ON leave_requests(teacher_id, from_date, to_date);
CREATE INDEX idx_leave_requests_approved
  ON leave_requests(teacher_id, from_date, to_date)
  WHERE status = 'approved';

CREATE TRIGGER trg_leave_requests_touch_updated_at
  BEFORE UPDATE ON leave_requests
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ----------------------------------------------------------------------------
-- makeup_requests — student make-up workflow
-- ----------------------------------------------------------------------------
CREATE TABLE makeup_requests (
  id                  UUID                    PRIMARY KEY DEFAULT gen_random_uuid(),
  chain_id            UUID                    NOT NULL,
  branch_id           UUID                    NOT NULL,
  enrollment_id       UUID                    NOT NULL,
  absent_session_id   UUID                    NOT NULL,
  requested_slot_id   UUID                    NOT NULL,
  status              makeup_request_status   NOT NULL DEFAULT 'pending',
  requested_by        makeup_requested_by     NOT NULL,
  manager_response    VARCHAR(255),
  created_at          TIMESTAMPTZ             NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ             NOT NULL DEFAULT now(),
  CONSTRAINT fk_makeup_requests_chain_id
    FOREIGN KEY (chain_id) REFERENCES chains(id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  -- Composite FK to branches.
  CONSTRAINT fk_makeup_requests_branch_chain
    FOREIGN KEY (branch_id, chain_id) REFERENCES branches(id, chain_id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  -- Composite FK to enrollments forces makeup_requests.branch_id and
  -- makeup_requests.chain_id to match the parent enrollment.
  CONSTRAINT fk_makeup_requests_enrollment_branch_chain
    FOREIGN KEY (enrollment_id, branch_id, chain_id)
    REFERENCES enrollments(id, branch_id, chain_id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  -- Composite FK to attendance — the absent session must belong to the same
  -- branch/chain as this makeup request.
  CONSTRAINT fk_makeup_requests_absent_session_branch_chain
    FOREIGN KEY (absent_session_id, branch_id, chain_id)
    REFERENCES attendance(id, branch_id, chain_id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  -- requested_slot_id stays a single-column FK because class_sessions does
  -- NOT carry chain_id / branch_id (it inherits them via class_id, see
  -- 02_classes.sql). Tenant coherence for the requested slot is enforced
  -- application-side: the API validates that class_sessions.class_id resolves
  -- to a class in the same (branch_id, chain_id) as the enrollment before
  -- creating the makeup_request row.
  CONSTRAINT fk_makeup_requests_requested_slot_id
    FOREIGN KEY (requested_slot_id) REFERENCES class_sessions(id)
    ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX idx_makeup_requests_enrollment_id  ON makeup_requests(enrollment_id);
CREATE INDEX idx_makeup_requests_status         ON makeup_requests(status);
CREATE INDEX idx_makeup_requests_requested_by   ON makeup_requests(requested_by);

CREATE TRIGGER trg_makeup_requests_touch_updated_at
  BEFORE UPDATE ON makeup_requests
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ----------------------------------------------------------------------------
-- Trigger: deduct credit when make-up status moves to 'used'
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.deduct_credit_on_makeup_used()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  current_balance INT;
BEGIN
  IF NEW.status = 'used' AND OLD.status IS DISTINCT FROM 'used' THEN
    SELECT COALESCE(credit_balance, 0) INTO current_balance
      FROM student_credits
     WHERE enrollment_id = NEW.enrollment_id
     ORDER BY created_at DESC
     LIMIT 1;

    IF current_balance IS NULL OR current_balance < 1 THEN
      RAISE EXCEPTION 'Student does not have makeup credit available for enrollment %', NEW.enrollment_id;
    END IF;

    INSERT INTO student_credits (
      student_id, branch_id, enrollment_id, credit_type,
      amount_change, credit_balance, reason
    )
    SELECT
      e.student_id, e.branch_id, e.id,
      'used_for_makeup', -1, current_balance - 1,
      'Used for makeup of ' || a.session_date::TEXT
      FROM enrollments e
      JOIN attendance  a ON a.id = NEW.absent_session_id
     WHERE e.id = NEW.enrollment_id;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_makeup_requests_deduct_credit
  AFTER UPDATE ON makeup_requests
  FOR EACH ROW EXECUTE FUNCTION public.deduct_credit_on_makeup_used();
