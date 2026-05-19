-- ============================================================================
-- 20260519000400_04_attendance.sql
-- Attendance + per-session feedback scores.
-- ============================================================================
-- Source: .pms/knowledge/docs/data-model.md  §3.3 (attendance)
-- Issue:  #15
--
-- Spec note: data-model.md folds per-session feedback into the `attendance`
-- table (feedback_score + feedback_comment). A separate `session_feedback`
-- table is NOT defined; this migration matches the spec.
--
-- Triggers added here:
--   - on_attendance_present:  ++ enrollment.sessions_attended
--   - on_attendance_absent:   add +1 to student_credits ledger
--   - on_attendance_update:   lock row after session_date < today
-- ============================================================================

CREATE TYPE attendance_status AS ENUM ('present', 'absent', 'excused', 'makeup');

CREATE TABLE attendance (
  id                UUID               PRIMARY KEY DEFAULT gen_random_uuid(),
  chain_id          UUID               NOT NULL,
  branch_id         UUID               NOT NULL,
  enrollment_id     UUID               NOT NULL,
  class_id          UUID               NOT NULL,
  student_id        UUID               NOT NULL,
  session_date      DATE               NOT NULL,
  status            attendance_status  NOT NULL,
  feedback_score    INT,
  feedback_comment  TEXT,
  -- Once the session_date passes, locked=true and row is effectively immutable.
  locked            BOOLEAN            NOT NULL DEFAULT false,
  marked_by         UUID,
  created_at        TIMESTAMPTZ        NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ        NOT NULL DEFAULT now(),
  CONSTRAINT fk_attendance_chain_id
    FOREIGN KEY (chain_id) REFERENCES chains(id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  -- Composite FK to branches enforces (branch_id, chain_id) consistency.
  CONSTRAINT fk_attendance_branch_chain
    FOREIGN KEY (branch_id, chain_id) REFERENCES branches(id, chain_id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  -- Composite FKs (each child column + branch_id + chain_id) prevent attaching
  -- attendance to enrollments / classes / students belonging to a different
  -- branch or chain.
  CONSTRAINT fk_attendance_enrollment_branch_chain
    FOREIGN KEY (enrollment_id, branch_id, chain_id)
    REFERENCES enrollments(id, branch_id, chain_id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_attendance_class_branch_chain
    FOREIGN KEY (class_id, branch_id, chain_id)
    REFERENCES classes(id, branch_id, chain_id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_attendance_student_branch_chain
    FOREIGN KEY (student_id, branch_id, chain_id)
    REFERENCES students(id, branch_id, chain_id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_attendance_marked_by
    FOREIGN KEY (marked_by) REFERENCES user_profiles(id)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT chk_attendance_feedback_score
    CHECK (feedback_score IS NULL OR (feedback_score >= 1 AND feedback_score <= 10))
);

CREATE INDEX idx_attendance_chain_id        ON attendance(chain_id);
CREATE INDEX idx_attendance_branch_id       ON attendance(branch_id);
CREATE INDEX idx_attendance_enrollment_id   ON attendance(enrollment_id);
CREATE INDEX idx_attendance_student_id      ON attendance(student_id);
CREATE INDEX idx_attendance_class_id        ON attendance(class_id);
CREATE INDEX idx_attendance_session_date    ON attendance(session_date DESC);
CREATE INDEX idx_attendance_status          ON attendance(status);
CREATE INDEX idx_attendance_marked_by       ON attendance(marked_by);
CREATE INDEX idx_attendance_class_date      ON attendance(class_id, session_date DESC);

-- Composite UNIQUE so makeup_requests.absent_session_id can FK on
-- (id, branch_id, chain_id) and enforce tenant coherence.
ALTER TABLE attendance
  ADD CONSTRAINT attendance_id_branch_chain_uk UNIQUE (id, branch_id, chain_id);

-- ----------------------------------------------------------------------------
-- Trigger: lock row after session_date passes
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.lock_attendance_after_session()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.session_date < CURRENT_DATE AND NEW.locked = false THEN
    NEW.locked := true;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_attendance_lock_after_session
  BEFORE UPDATE ON attendance
  FOR EACH ROW EXECUTE FUNCTION public.lock_attendance_after_session();

CREATE TRIGGER trg_attendance_touch_updated_at
  BEFORE UPDATE ON attendance
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ----------------------------------------------------------------------------
-- Trigger: increment enrollment.sessions_attended on a 'present' record
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.increment_sessions_attended()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.status = 'present' THEN
    UPDATE enrollments
       SET sessions_attended = sessions_attended + 1
     WHERE id = NEW.enrollment_id;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_attendance_increment_sessions
  AFTER INSERT ON attendance
  FOR EACH ROW EXECUTE FUNCTION public.increment_sessions_attended();

-- ----------------------------------------------------------------------------
-- Trigger: on absence, add +1 make-up credit to student_credits ledger
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.add_credit_on_absence()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  current_balance INT;
BEGIN
  IF NEW.status = 'absent' THEN
    SELECT COALESCE(credit_balance, 0) INTO current_balance
      FROM student_credits
     WHERE student_id = NEW.student_id
       AND enrollment_id = NEW.enrollment_id
     ORDER BY created_at DESC
     LIMIT 1;

    IF current_balance IS NULL THEN
      current_balance := 0;
    END IF;

    INSERT INTO student_credits (
      student_id, branch_id, enrollment_id, credit_type,
      amount_change, credit_balance, reason
    )
    VALUES (
      NEW.student_id, NEW.branch_id, NEW.enrollment_id,
      'makeup_from_absence', 1, current_balance + 1,
      'Absent on ' || NEW.session_date::TEXT
    );
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_attendance_add_credit_on_absence
  AFTER INSERT ON attendance
  FOR EACH ROW EXECUTE FUNCTION public.add_credit_on_absence();
