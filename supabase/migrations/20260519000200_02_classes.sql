-- ============================================================================
-- 20260519000200_02_classes.sql
-- Class & schedule tier: classes, class_sessions.
-- ============================================================================
-- Source: .pms/knowledge/docs/data-model.md  §3.3
-- Issue:  #15
--
-- Note: data-model.md does NOT define a separate `curriculum` table —
--       curriculum is captured as the `curriculum_type` ENUM on `classes`.
--       If a curriculum library is later introduced, it ships in its own
--       migration referencing this one.
-- ============================================================================

CREATE TYPE curriculum_type AS ENUM ('group', 'private', 'ielts', 'business');

CREATE TYPE class_status AS ENUM ('planning', 'active', 'completed', 'cancelled');

-- ----------------------------------------------------------------------------
-- classes
-- ----------------------------------------------------------------------------
CREATE TABLE classes (
  id                   UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
  chain_id             UUID            NOT NULL,
  branch_id            UUID            NOT NULL,
  name                 VARCHAR(255)    NOT NULL,
  -- teacher_id is nullable during class setup; a class without a teacher
  -- cannot transition to status='active' (enforced at app/policy layer).
  teacher_id           UUID,
  curriculum_type      curriculum_type NOT NULL,
  tuition_per_student  BIGINT          NOT NULL,
  capacity             INT             NOT NULL,
  schedule             JSONB           NOT NULL,
  start_date           DATE            NOT NULL,
  end_date             DATE            NOT NULL,
  status               class_status    NOT NULL DEFAULT 'planning',
  created_at           TIMESTAMPTZ     NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ     NOT NULL DEFAULT now(),
  CONSTRAINT fk_classes_chain_id
    FOREIGN KEY (chain_id) REFERENCES chains(id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  -- Composite FK (branch_id, chain_id) -> branches(id, chain_id) added below
  -- as `fk_classes_branch_chain`. The single-column branch_id FK is omitted
  -- because the composite already enforces branch_id's referential integrity
  -- AND additionally guarantees chain_id consistency.
  CONSTRAINT fk_classes_teacher_id
    FOREIGN KEY (teacher_id) REFERENCES user_profiles(id)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT chk_classes_tuition_positive CHECK (tuition_per_student > 0),
  CONSTRAINT chk_classes_capacity_positive CHECK (capacity > 0),
  CONSTRAINT chk_classes_end_after_start CHECK (end_date >= start_date)
);

CREATE INDEX idx_classes_chain_id     ON classes(chain_id);
CREATE INDEX idx_classes_branch_id    ON classes(branch_id);
CREATE INDEX idx_classes_teacher_id   ON classes(teacher_id);
CREATE INDEX idx_classes_status       ON classes(status);
CREATE INDEX idx_classes_start_date   ON classes(start_date DESC);
-- Tenant-scoped composite for branch dashboards.
CREATE INDEX idx_classes_branch_status ON classes(branch_id, status);

-- Composite UNIQUE — child tables (enrollments, attendance, makeup_requests)
-- reference (class_id, branch_id, chain_id) so the FK guarantees a child
-- cannot point to a class in a different branch/chain.
ALTER TABLE classes
  ADD CONSTRAINT classes_id_branch_chain_uk UNIQUE (id, branch_id, chain_id);

-- Composite FK from classes -> branches enforces classes.branch_id and
-- classes.chain_id stay coherent with the parent branch.
ALTER TABLE classes
  ADD CONSTRAINT fk_classes_branch_chain
  FOREIGN KEY (branch_id, chain_id) REFERENCES branches(id, chain_id)
  ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TRIGGER trg_classes_touch_updated_at
  BEFORE UPDATE ON classes
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ----------------------------------------------------------------------------
-- class_sessions — instantiation of recurring classes
-- ----------------------------------------------------------------------------
CREATE TABLE class_sessions (
  id            UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id      UUID         NOT NULL,
  session_date  DATE         NOT NULL,
  session_time  TIME         NOT NULL,
  room          VARCHAR(100),
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),
  -- Sessions cascade-delete with their parent class (per spec §3.3).
  CONSTRAINT fk_class_sessions_class_id
    FOREIGN KEY (class_id) REFERENCES classes(id)
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX idx_class_sessions_class_id       ON class_sessions(class_id);
CREATE INDEX idx_class_sessions_session_date   ON class_sessions(session_date DESC);
CREATE INDEX idx_class_sessions_composite      ON class_sessions(class_id, session_date);

-- class_sessions does NOT carry chain_id / branch_id (it inherits them via
-- class_id). Children referencing class_sessions can use this UNIQUE
-- (id, class_id) pair to confirm the slot belongs to the expected class.
ALTER TABLE class_sessions
  ADD CONSTRAINT class_sessions_id_class_uk UNIQUE (id, class_id);
